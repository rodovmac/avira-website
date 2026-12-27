import { getDb } from '../../../db'
import { isSameOriginWrite } from '../../auth'
import {
  setupInbox,
  artistChat,
  siteChat,
  inbox,
  answer,
  claim,
  receipt,
  ticket,
  clean,
  digest,
} from '../../../lib/inbox.mjs'

const json = (value, status = 200) =>
  Response.json(value, {
    status,
    headers: { 'Cache-Control': 'private, no-store' },
  })
const denied = () => json({ error: 'unavailable' }, 403)
let cleanup = 0
export async function POST(req) {
  try {
    const service = (name) => {
      const key = process.env[name]
      return (
        !!key &&
        key.length >= 32 &&
        req.headers.get('authorization') === 'Bearer ' + key
      )
    }
    const admin = service('AVIRA_ADMIN_BRIDGE'),
      wa = service('AVIRA_WA_BRIDGE'),
      mail = service('AVIRA_MAIL_BRIDGE')
    if (
      !admin &&
      !wa &&
      !mail &&
      (!isSameOriginWrite(req) || req.headers.get('x-avira') !== '1')
    )
      return denied()
    if (wa && req.headers.get('x-avira-business') !== '+972552988733')
      return denied()
    if (Number(req.headers.get('content-length')) > 32000) return denied()
    const x = await req.json(),
      db = getDb(),
      now = Date.now()
    if (now >= cleanup) {
      setupInbox(db)
      db.prepare('DELETE FROM artist_notes WHERE created<?').run(
        now - 7 * 86400000,
      )
      db.prepare(
        "UPDATE artist_notes SET status='error' WHERE status IN ('queued','sending') AND created<?",
      ).run(now - 86400000)
      db.prepare(
        "DELETE FROM tickets WHERE max(created,coalesce((SELECT updated FROM support_activity WHERE ticket=tickets.id),0))<=? AND NOT EXISTS(SELECT 1 FROM support_replies WHERE ticket=tickets.id AND status IN ('queued','sending'))",
      ).run(now - 90 * 86400000)
      db.exec(
        'DELETE FROM support_activity WHERE ticket NOT IN (SELECT id FROM tickets)',
      )
      cleanup = now + 3600000
    }
    if (admin) {
      if (x.op === 'inbox') return json(inbox(db, x))
      if (x.op === 'reply') return json(answer(db, x))
      return denied()
    }
    if (wa || mail) {
      if (x.op === 'heartbeat') {
        db.prepare('INSERT OR REPLACE INTO health VALUES(?,?)').run(
          wa ? 'wa' : 'email',
          now,
        )
        return json({})
      }
      if (x.op === 'outbox') return json(claim(db, wa))
      if (x.op === 'receipt') {
        receipt(db, wa, x)
        return json({})
      }
      if (mail && x.op === 'incoming')
        return json(ticket(db, x, clean(x.id, 400), 'email'))
      if (wa) {
        if (['delivered', 'ack'].includes(x.op)) return json({})
        if (x.type !== 'chat' || !x.body || /^AVIRA VERIFY/i.test(x.body))
          return json({})
        if (!/^\+[1-9]\d{7,14}$/.test(x.sender)) return denied()
        ticket(
          db,
          {
            address: x.sender,
            name: 'WhatsApp',
            subject: 'AVIRA',
            body: x.body,
          },
          digest(clean(x.id, 400)),
          'wa',
        )
        return json({})
      }
      return denied()
    }
    if (x.op === 'artistRead' || x.op === 'artistSend') {
      const key = process.env.AVIRA_ADMIN_BRIDGE
      if (!key || key.length < 32) return denied()
      const r = await fetch(
        'http://127.0.0.1:' +
          (process.env.AVIRA_ARTIST_PORT || '3011') +
          '/internal/artist-contact?slug=' +
          encodeURIComponent(clean(x.slug, 100)),
        {
          headers: { authorization: 'Bearer ' + key },
          cache: 'no-store',
          redirect: 'error',
          signal: AbortSignal.timeout(5000),
        },
      )
      if (!r.ok) return denied()
      const contact = await r.json()
      return json({
        artist: contact.artist,
        rows: artistChat(
          db,
          x.op === 'artistSend' && x.slug.startsWith('resale-')
            ? {
                ...x,
                body:
                  typeof x.body === 'string' && x.body.trim()
                    ? '«' + contact.artist + '» — ' + x.body
                    : '',
              }
            : x,
          contact.phone,
        ),
      })
    }
    if (x.op === 'siteSend' || x.op === 'siteRead') return json(siteChat(db, x))
    return denied()
  } catch {
    return json({ error: 'unavailable' }, 400)
  }
}
