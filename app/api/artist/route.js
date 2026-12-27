import { interiorOwner, isSameOriginWrite } from '../../auth'
export const dynamic = 'force-dynamic'
const fail = (status) =>
  new Response(null, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  })
async function handle(req) {
  const post = req.method === 'POST'
  if (post && (!isSameOriginWrite(req) || req.headers.get('x-avira') !== '1'))
    return fail(403)
  const owner = await interiorOwner()
  if (!owner) return fail(401)
  const key = process.env.AVIRA_ADMIN_BRIDGE
  if (!key || key.length < 32) return fail(503)
  const target = new URL(
    '/internal/artist',
    'http://127.0.0.1:' + (process.env.AVIRA_ARTIST_PORT || '3011'),
  )
  const params = new URL(req.url).searchParams
  const media = params.get('media')
  const lang = params.get('lang')
  if (['ru', 'he', 'ar', 'en'].includes(lang))
    target.searchParams.set('lang', lang)
  if (
    media &&
    (!['video', 'image'].includes(req.headers.get('sec-fetch-dest')) ||
      req.headers.get('sec-fetch-site') !== 'same-origin')
  )
    return fail(403)
  if (media) target.searchParams.set('media', media)
  const headers = { authorization: 'Bearer ' + key, 'x-owner': owner }
  if (req.headers.has('range')) headers.range = req.headers.get('range')
  if (post) {
    if (
      !(
        Number(req.headers.get('content-length')) > 0 &&
        Number(req.headers.get('content-length')) < 6000000
      )
    )
      return fail(413)
    headers['content-type'] = req.headers.get('content-type') || ''
  }
  const reply = await fetch(target, {
    method: req.method,
    headers,
    body: post ? await req.arrayBuffer() : undefined,
    cache: 'no-store',
    redirect: 'error',
  })
  const out = new Headers({
    'Cache-Control': 'private, no-store',
    'X-Content-Type-Options': 'nosniff',
    'Cross-Origin-Resource-Policy': 'same-origin',
  })
  for (const k of [
    'content-type',
    'accept-ranges',
    'content-range',
    'content-length',
  ])
    if (reply.headers.has(k)) out.set(k, reply.headers.get(k))
  return new Response(reply.body, { status: reply.status, headers: out })
}
export { handle as GET, handle as POST }
