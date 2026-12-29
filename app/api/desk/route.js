import { interiorOwner, isSameOriginWrite } from '../../auth'
import { getDb } from '../../../db'
import { paintingScript } from '../../../lib/painting-script.mjs'
import { deskChat } from '../../../lib/desk-chat.mjs'
import { limit, digest, setupInbox } from '../../../lib/inbox.mjs'
export const dynamic = 'force-dynamic'
const base = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
  'Cross-Origin-Resource-Policy': 'same-origin',
}
const reply = (x, status = 200) => Response.json(x, { status, headers: base })
async function handle(req) {
  const post = req.method === 'POST',
    q = new URL(req.url).searchParams
  if (post && (!isSameOriginWrite(req) || req.headers.get('x-avira') !== '1'))
    return reply(null, 403)
  const owner = await interiorOwner(),
    key = process.env.AVIRA_ADMIN_BRIDGE
  if (!key || key.length < 32) return reply(null, 503)
  const headers = {
    authorization: 'Bearer ' + key,
    ...(owner ? { 'x-owner': owner } : {}),
  }
  const internal = (params, opts = {}) =>
    fetch(
      'http://127.0.0.1:' +
        (process.env.AVIRA_ARTIST_PORT || '3011') +
        '/internal/desk?' +
        new URLSearchParams(params),
      { headers, cache: 'no-store', redirect: 'error', ...opts },
    )
  try {
    if (
      post &&
      !(
        +req.headers.get('content-length') > 0 &&
        +req.headers.get('content-length') < 6000000
      )
    )
      return reply(null, 413)
    if (post && q.has('script')) {
      if (!owner) return reply(null, 401)
      if (q.has('dictate')) {
        if (req.headers.get('content-type') !== 'application/octet-stream')
          return reply(null, 415)
        if (+req.headers.get('content-length') > 1920000)
          return reply(null, 413)
        const pcm = Buffer.from(await req.arrayBuffer())
        return await paintingScript(
          getDb(),
          internal,
          {
            op: 'dictate',
            id: q.get('id'),
            photo: q.get('photo'),
            lang: q.get('lang'),
            pcm,
          },
          reply,
        )
      }
      if (+req.headers.get('content-length') > 42000) return reply(null, 413)
      const data = await req.json()
      if (data?.op === 'dictate') return reply(null, 400)
      return await paintingScript(getDb(), internal, data, reply)
    }
    if (post && q.has('chat')) {
      if (+req.headers.get('content-length') > 20000) return reply(null, 413)
      const x = await req.json()
      const user =
        owner || (/^[a-f0-9]{64}$/.test(x.guest) ? 'guest:' + x.guest : null)
      if (!user) return reply(null, 401)
      const db = getDb()
      setupInbox(db)
      if (x.op === 'translate') {
        if (!owner) return reply(null, 401)
        limit(db, 'deskTranslate:' + digest(owner), 60, 3600000)
        const response = await internal(
          { text: 1 },
          { method: 'POST', body: JSON.stringify({ text: x.text, to: x.to }) },
        )
        return reply(await response.json(), response.status)
      }
      const artist = owner
        ? (await (await internal({ identity: 1 })).json()).artist
        : null
      if (x.thread && x.op === 'send') {
        const existing = db
          .prepare(
            'SELECT card FROM desk_threads WHERE id=? AND buyer=? AND artist IS NOT ?',
          )
          .get(x.thread, digest(user), artist)
        if (existing) x.card = existing.card
      }
      const route = x.card
        ? await internal({ route: x.card, lang: x.lang || 'ru' })
        : null
      if (route && !route.ok) return reply(null, 404)
      return reply(
        deskChat(db, x, user, artist, route ? await route.json() : null),
      )
    }
    if (!owner && !(!post && q.has('file') && q.has('card')))
      return reply(null, 401)
    const params = {}
    if (!post && q.has('file')) {
      params.file = q.get('file')
      if (q.has('card')) params.card = q.get('card')
      if (req.headers.has('range')) headers.range = req.headers.get('range')
    }
    if (post) headers['content-type'] = req.headers.get('content-type') || ''
    const r = await internal(params, {
      method: req.method,
      body: post ? await req.arrayBuffer() : undefined,
    })
    const out = new Headers(base)
    for (const h of [
      'content-type',
      'content-length',
      'accept-ranges',
      'content-range',
    ])
      if (r.headers.has(h)) out.set(h, r.headers.get(h))
    return new Response(r.body, { headers: out, status: r.status })
  } catch {
    return reply(null, 400)
  }
}
export { handle as GET, handle as POST }
