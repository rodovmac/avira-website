import {
  conversations,
  dispute,
  queueCall,
  startCall,
  finishCall,
} from '../../../lib/privacy.mjs'
import { getDb } from '../../../db'
import { getAviraUser, isSameOriginWrite } from '../../auth'
import { readPrivateFile } from '../../../lib/private-files'
import {
  migrate,
  relayOnline,
  period,
  editPeriod,
  limit,
  config,
  configure,
  issue,
  ticket,
  connect,
  route,
  inbound,
  digest,
  token,
  clean,
  screened,
  requireValue as check,
} from '../../../lib/launch.mjs'
import { renderClip } from '../../../lib/studio.mjs'
import sharp from 'sharp'
export const dynamic = 'force-dynamic'
const headers = {
  'Cache-Control': 'private, no-store',
  'X-Content-Type-Options': 'nosniff',
}
const json = (x, status = 200) => Response.json(x, { headers, status })
const bad = () => json({ error: 'unavailable' }, 400)
function service(req, key) {
  const value = process.env[key]
  return (
    !!value &&
    value.length >= 32 &&
    req.headers.get('authorization') === 'Bearer ' + value
  )
}
export async function GET(req) {
  const db = migrate(getDb()),
    q = new URL(req.url).searchParams,
    id = q.get('id')
  const owner = (await getAviraUser())?.userId || ''
  if (id) {
    const moderator = service(req, 'AVIRA_ADMIN_BRIDGE')
    const row = db
      .prepare(
        `SELECT ${q.has('preview') ? 'preview' : 'full'} AS bytes FROM clips c LEFT JOIN objects o ON o.id=c.work WHERE c.id=? AND (c.owner=? OR ? OR (c.state='approved' AND o.state='approved' AND (c.price IS NULL OR c.price=o.price)))`,
      )
      .get(id, owner, +moderator)
    if (!row?.bytes) return bad()
    return new Response(row.bytes, {
      headers: { ...headers, 'Content-Type': 'video/mp4' },
    })
  }
  if (q.has('art')) {
    const obj = db
      .prepare(
        "SELECT owner,id FROM objects WHERE id=? AND kind='listing' AND (state='approved' OR owner=? OR ?)",
      )
      .get(q.get('art'), owner, +service(req, 'AVIRA_ADMIN_BRIDGE'))
    if (!obj) return bad()
    const bytes = await readPrivateFile(obj.owner, obj.id)
    if (!bytes) return bad()
    return new Response(
      await sharp(bytes)
        .rotate()
        .resize(1600, 1600, { fit: 'inside' })
        .jpeg()
        .toBuffer(),
      { headers: { ...headers, 'Content-Type': 'image/jpeg' } },
    )
  }
  const registration = db
    .prepare('SELECT * FROM artist_registration WHERE owner=?')
    .get(owner)
  const benefit = registration
    ? period(db, registration.artist, registration.registered)
    : null
  const { promo, today, email, wa, auto, max, templates } = config(db)
  const online = relayOnline(db, wa)
  return json({
    online,
    benefit,
    promo: promo && (!benefit || benefit.active),
    email,
    wa,
    auto,
    max,
    templates,
    logged: !!owner,
    callback: db
      .prepare(
        'SELECT id,until,pin IS NOT NULL AS ready,tries FROM calls WHERE owner=? AND until>?',
      )
      .get(owner, Date.now()),
    mobile: db
      .prepare('SELECT phone,verified,reachable FROM mobiles WHERE owner=?')
      .get(owner),
    objects: db
      .prepare(
        `SELECT o.id,o.kind,o.title,o.alias,o.price,d.width,d.height,(SELECT id FROM clips WHERE work=o.id AND state='approved' AND (price IS NULL OR price=o.price) ORDER BY created DESC LIMIT 1) clip FROM objects o LEFT JOIN dimensions d ON d.work=o.id WHERE state='approved' AND kind!='profile'`,
      )
      .all(),
    mine: db
      .prepare('SELECT id,state,reason FROM objects WHERE owner=?')
      .all(owner),
    clips: db
      .prepare(
        'SELECT id,work,state,settings,reason FROM clips WHERE owner=? ORDER BY created DESC',
      )
      .all(owner),
    threads: db
      .prepare(
        "SELECT code,title,object,EXISTS(SELECT 1 FROM holds WHERE kind='chat' AND ref=code) AS held FROM threads JOIN objects ON object=id WHERE ? IN (a,b)",
      )
      .all(owner),
  })
}
export async function POST(req) {
  try {
    const db = migrate(getDb()),
      now = Date.now(),
      cfg = config(db)
    const admin = service(req, 'AVIRA_ADMIN_BRIDGE'),
      bridge = service(req, 'AVIRA_WA_BRIDGE'),
      mail = service(req, 'AVIRA_MAIL_BRIDGE')
    if (
      !admin &&
      !bridge &&
      !mail &&
      (!isSameOriginWrite(req) || req.headers.get('x-avira') !== '1')
    )
      return bad()
    const photo = req.headers.get('content-type') === 'image/jpeg'
    const audio = req.headers
      .get('content-type')
      ?.startsWith('multipart/form-data;')
    let form
    if (audio) {
      check(!admin && !bridge && !mail && (await getAviraUser())?.userId)
      const size = Number(req.headers.get('content-length'))
      check(size > 0 && size <= 5400000)
      form = await req.formData()
      check(
        typeof form.get('options') === 'string' &&
          form.get('options').length <= 32000,
      )
    } else
      check(+req.headers.get('content-length') <= (photo ? 5000000 : 32000))
    const x = photo
      ? { op: 'upload', key: req.headers.get('x-room') }
      : audio
        ? JSON.parse(form.get('options'))
        : await req.json()
    if (audio) check(x.op === 'render')
    const { op, id, code } = x
    if (admin) {
      if (op === 'startCall') {
        check(x.phones)
        return json(startCall(db, id, x.actor))
      }
      if (op === 'dispute') {
        check(x.support)
        dispute(db, x.kind, id, x.open, x.actor)
      }
      if (op === 'lookup' && x.phones) {
        const user = db
          .prepare('SELECT phone FROM mobiles WHERE owner=?')
          .get(id)
        check(user)
        db.prepare('INSERT INTO phone_audit VALUES(?,?,?)').run(
          x.actor,
          id,
          now,
        )
        return json(user)
      }
      if (op === 'period') editPeriod(db, x)
      else if (op === 'config') configure(db, x, x.actor)
      else if (op === 'review') {
        check(['approved', 'rejected', 'hidden'].includes(x.state))
        const reason = x.state === 'approved' ? '' : clean(x.reason)
        const table = x.video ? 'clips' : 'objects'
        check(
          db
            .prepare(
              'UPDATE ' +
                table +
                " SET state=?,reason=? WHERE id=? AND state IN ('pending','approved')",
            )
            .run(x.state, reason, id).changes,
        )
      } else if (op === 'close')
        db.prepare('UPDATE tickets SET closed=1 WHERE id=?').run(id)
      else if (op === 'reply') {
        check(x.support)
        const updated = db
          .prepare(
            "UPDATE tickets SET reply=?,status='queued' WHERE id=? AND closed=0",
          )
          .run(clean(x.reply, 3000), id)
        if (updated.changes)
          db.prepare('INSERT OR REPLACE INTO support_activity VALUES(?,?)').run(
            id,
            now,
          )
      }
      return json({
        cfg: config(db),
        conversations: x.support ? conversations(db) : [],
        calls: x.phones
          ? db
              .prepare(
                'SELECT id,created,until,pin IS NOT NULL AS ready,tries FROM calls WHERE until>? ORDER BY created',
              )
              .all(now)
          : [],
        periods: [
          ...db
            .prepare(
              "SELECT r.owner,r.artist,r.registered,(SELECT alias FROM objects WHERE owner=r.owner AND kind='listing' LIMIT 1) alias FROM artist_registration r WHERE artist LIKE 'account:%'",
            )
            .all()
            .map((r) => ({
              ...period(db, r.artist, r.registered),
              name: r.alias || r.owner.slice(0, 8),
            })),
          ...(x.profiles || []).map((p) => ({
            ...period(db, 'profile:' + p.id, p.created),
            name: p.name,
          })),
        ],
        periodLog: db
          .prepare('SELECT * FROM period_changes ORDER BY rowid DESC LIMIT 30')
          .all(),
        history: db
          .prepare(
            'SELECT actor,changed FROM launch ORDER BY rowid DESC LIMIT 10',
          )
          .all(),
        tickets: x.support
          ? db
              .prepare(
                'SELECT id,channel,name,subject,body,created,closed,reply,status FROM tickets ORDER BY created DESC LIMIT 200',
              )
              .all()
          : [],
        messages: x.support
          ? db
              .prepare(
                'SELECT code,object,body,created,status FROM exchanges JOIN threads USING(code) ORDER BY created DESC LIMIT 200',
              )
              .all()
          : [],
        objects: db
          .prepare(
            "SELECT id,kind,title,alias,price,state FROM objects WHERE kind!='profile'",
          )
          .all(),
        clips: db
          .prepare('SELECT id,work,state,rights,created FROM clips')
          .all(),
        health: db.prepare('SELECT * FROM health').all(),
      })
    }
    if (bridge) check(cfg.wa && req.headers.get('x-avira-business') === cfg.wa)
    if (mail || bridge) {
      if (op === 'heartbeat') {
        db.prepare(
          'INSERT INTO health(channel,success) VALUES(?,?) ON CONFLICT(channel) DO UPDATE SET success=excluded.success',
        ).run(bridge ? 'wa' : 'email', now)
        return json({})
      }
      if (op === 'outbox')
        return json(
          db
            .prepare(
              "UPDATE tickets SET status='sending' WHERE id=(SELECT id FROM tickets WHERE status='queued' AND (channel='wa')=? LIMIT 1) RETURNING id,address,reply",
            )
            .get(+bridge) || {},
        )
      if (op === 'receipt') {
        db.prepare(
          "UPDATE tickets SET status=? WHERE id=? AND status='sending' AND (channel='wa')=?",
        ).run(x.ok ? 'sent' : 'error', id, +bridge)
        return json({})
      }
      if (mail) {
        const result = ticket(db, x, clean(id, 400), 'email')
        db.prepare(
          "INSERT INTO health(channel,success) VALUES('email',?) ON CONFLICT(channel) DO UPDATE SET success=excluded.success",
        ).run(now)
        return json(result)
      }
      if (op === 'ack') {
        if (x.check && x.external)
          db.prepare(
            'UPDATE mobiles SET reachable=1 WHERE verified=1 AND phone=? AND expires=?',
          ).run(x.number, x.version)
        if (id)
          db.prepare(
            "UPDATE exchanges SET status=?,external=? WHERE id=? AND status='received'",
          ).run(
            x.external ? 'sent' : 'error',
            x.external ? digest(x.external) : null,
            id,
          )
        return json({})
      }
      if (op === 'delivered') {
        db.prepare(
          "UPDATE exchanges SET status='delivered' WHERE external=? AND status='sent'",
        ).run(digest(x.external))
        return json({})
      }
      check(op === 'inbound' || !op)
      return json(inbound(db, x))
    }
    db.prepare('DELETE FROM rooms WHERE expires<=?').run(now)
    if (op === 'ticket') {
      limit(db, 'support', 60, 60000)
      return json(ticket(db, x, clean(id, 100), 'web'))
    }
    if (op === 'room') {
      limit(db, 'rooms', 60, 60000)
      if (x.reader)
        db.prepare('DELETE FROM rooms WHERE reader=?').run(digest(x.reader))
      const key = token(),
        reader = token()
      db.prepare('INSERT INTO rooms VALUES(?,?,?,NULL)').run(
        digest(key),
        digest(reader),
        now + 600000,
      )
      return json({ key, reader })
    }
    if (op === 'upload') {
      const key = digest(x.key)
      check(
        db.prepare('SELECT 1 FROM rooms WHERE k=? AND image IS NULL').get(key),
      )
      const bytes = Buffer.from(await req.arrayBuffer())
      check(bytes.length <= 5000000 && bytes[0] === 255 && bytes[1] === 216)
      const image = await sharp(bytes, { limitInputPixels: 26000000 })
        .rotate()
        .resize(1800, 1800, { fit: 'inside', withoutEnlargement: true })
        .jpeg()
        .toBuffer()
      check(
        db
          .prepare(
            'UPDATE rooms SET image=? WHERE k=? AND expires>? AND image IS NULL',
          )
          .run(image, key, Date.now()).changes,
      )
      return json({ ok: true })
    }
    if (op === 'poll' || op === 'received') {
      const key = digest(x.reader)
      if (op === 'received') {
        db.prepare('DELETE FROM rooms WHERE reader=?').run(key)
        return json({})
      }
      const r = db.prepare('SELECT image FROM rooms WHERE reader=?').get(key)
      check(r)
      return r.image
        ? new Response(r.image, {
            headers: { ...headers, 'Content-Type': 'image/jpeg' },
          })
        : json({})
    }
    const owner = (await getAviraUser())?.userId
    if (!owner) return json({}, 401)
    if (op === 'phone') {
      const challenge = issue(db, owner, x.phone)
      return json(
        relayOnline(db, cfg.wa, now) ? { challenge, business: cfg.wa } : {},
      )
    }
    const me = db.prepare('SELECT * FROM mobiles WHERE owner=?').get(owner)
    check(me)
    if (op === 'callback') {
      limit(db, 'callback:' + owner, 4, 86400000)
      queueCall(db, owner)
      return json({ ok: true })
    }
    if (op === 'confirmCall') {
      finishCall(db, owner, id, x.pin)
      return json({ ok: true })
    }
    if (op === 'flag') {
      check(
        db
          .prepare('SELECT 1 FROM threads WHERE code=? AND ? IN (a,b)')
          .get(code, owner),
      )
      dispute(db, 'chat', code, true, owner)
      return json({ ok: true })
    }
    if (op === 'registerArtist') {
      if (
        db.prepare('SELECT 1 FROM artist_registration WHERE owner=?').get(owner)
      )
        return json({ ok: true })
      let registered = now,
        artist = 'account:' + owner
      if (me.verified && process.env.AVIRA_ADMIN_BRIDGE) {
        const result = await fetch('http://127.0.0.1:3011/admin/api/resolve', {
          method: 'POST',
          headers: {
            Authorization: 'Bearer ' + process.env.AVIRA_ADMIN_BRIDGE,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ lookup: me.phone }),
        })
        check(result.ok)
        const prior = await result.json()
        if (prior.id) {
          registered = prior.created
          artist = 'profile:' + prior.id
        }
      }
      db.prepare('INSERT OR IGNORE INTO artist_registration VALUES(?,?,?)').run(
        owner,
        registered,
        artist,
      )
      return json({ ok: true })
    }
    if (['send', 'open', 'connect'].includes(op)) check(me.verified)
    if (op === 'connect') {
      if (id === 'demo-4' || id.startsWith('profile-')) {
        const slug = id === 'demo-4' ? 'rodov-grigory' : id.slice(8)
        check(/^[a-z0-9-]{1,80}$/.test(slug))
        const res = await fetch('http://127.0.0.1:3011/admin/api/resolve', {
          method: 'POST',
          headers: {
            Authorization: 'Bearer ' + process.env.AVIRA_ADMIN_BRIDGE,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ slug }),
        })
        check(res.ok)
        const user = db
          .prepare('SELECT owner FROM mobiles WHERE phone=? AND verified=1')
          .get((await res.json()).phone)
        check(user)
        db.prepare(
          "INSERT INTO objects VALUES(?,?,'profile',?,'AVIRA',NULL,'approved','') ON CONFLICT(id) DO UPDATE SET owner=excluded.owner",
        ).run(id, user.owner, id === 'demo-4' ? 'Берег солнца' : 'AVIRA')
      }
      return json(connect(db, owner, id))
    }
    if (op === 'read' || op === 'send' || op === 'open') {
      const r = route(db, owner, code)
      if (op === 'send') {
        limit(db, 'send' + owner, 30, 60000)
        db.prepare(
          "INSERT OR IGNORE INTO exchanges VALUES(?,?,?,?,?,'site',NULL)",
        ).run(
          digest(owner + clean(id, 100)),
          code,
          owner,
          screened(x.text),
          now,
        )
      }
      if (op === 'open') {
        check(
          relayOnline(db, cfg.wa, now) &&
            me.verified &&
            me.reachable &&
            db
              .prepare(
                'SELECT 1 FROM mobiles WHERE owner=? AND reachable=1 AND verified=1',
              )
              .get(r.peer),
        )
        return json({
          url:
            'https://wa.me/' +
            cfg.wa.slice(1) +
            '?text=' +
            encodeURIComponent('AVIRA ' + code + '\n' + screened(x.text)),
        })
      }
      return json(
        db
          .prepare(
            'SELECT author=? AS mine,body,status,created FROM exchanges WHERE code=? ORDER BY created',
          )
          .all(owner, code),
      )
    }
    if (op === 'delete') {
      db.prepare('DELETE FROM clips WHERE id=? AND owner=?').run(id, owner)
      return json({})
    }
    if (op === 'submit') {
      check(
        db
          .prepare(
            "UPDATE clips SET state='pending',rights=? WHERE id=? AND owner=? AND state IN ('draft','rejected') AND full IS NOT NULL",
          )
          .run(+!!x.rights, id, owner).changes,
      )
      return json({})
    }
    const record = db
      .prepare(
        "SELECT kind,payload FROM records WHERE id=? AND owner=? AND kind IN ('listing','order')",
      )
      .get(id, owner)
    check(record)
    const [a] = JSON.parse(record.payload),
      price = a.price ? +a.price : null
    check(price === null || (Number.isFinite(price) && price >= 0))
    if (op === 'hide') {
      db.prepare(
        "UPDATE objects SET state='hidden' WHERE id=? AND owner=?",
      ).run(id, owner)
      return json({})
    }
    const title = screened(x.title || a.title || a.description?.slice(0, 80)),
      alias = screened(x.alias || 'AVIRA')
    check(title.length <= 100 && alias.length <= 50)
    if (op === 'publish') {
      if (record.kind === 'listing')
        check(
          db
            .prepare('SELECT 1 FROM artist_registration WHERE owner=?')
            .get(owner),
        )
      if (record.kind === 'listing') {
        const bytes = await readPrivateFile(owner, id)
        const dims = String(a.size).match(
          /^\s*(\d{1,3}(?:[.,]\d+)?)\s*[×xх*]\s*(\d{1,3}(?:[.,]\d+)?)/i,
        )
        if (dims)
          db.prepare('INSERT OR REPLACE INTO dimensions VALUES(?,?,?)').run(
            id,
            ...dims.slice(1).map((n) => Number(n.replace(',', '.'))),
          )
        check(
          bytes &&
            (await sharp(bytes, { limitInputPixels: 24000000 }).metadata())
              .format === 'jpeg',
        )
      }

      db.prepare(
        "INSERT INTO objects VALUES(?,?,?,?,?,?,'pending','') ON CONFLICT(id) DO UPDATE SET title=excluded.title,alias=excluded.alias,price=excluded.price,state='pending',reason='' WHERE owner=excluded.owner",
      ).run(id, owner, record.kind, title, alias, price)
      return json({})
    }
    check(
      op === 'render' &&
        record.kind === 'listing' &&
        cfg.templates.includes(x.template) &&
        +x.seconds <= cfg.max,
    )
    const tracks = {},
      hashes = {}
    for (const name of ['music', 'voice']) {
      const file = form?.get(name)
      if (file != null) {
        check(
          file.size > 0 &&
            file.size % 2 === 0 &&
            file.size <= 44100 * Math.min(60, +x.seconds),
        )
        tracks[name] = Buffer.from(await file.arrayBuffer())
        hashes[name] = digest(tracks[name])
      }
    }
    const volume = Number(x.volume ?? 0.3),
      voiceVolume = Number(x.voiceVolume ?? 1)
    check([volume, voiceVolume].every((n) => n >= 0 && n <= 1))
    const settings = JSON.stringify({
      title,
      alias,
      template: x.template,
      lang: x.lang,
      format: x.format,
      seconds: +x.seconds,
      price: !!x.price,
      volume,
      voiceVolume,
      ...(x.captions ? { captions: screened(x.captions, 1200) } : {}),
      tracks: hashes,
      extra: x.extra || [],
    })
    const key = digest(id + settings)
    db.prepare(
      "UPDATE clips SET state='error' WHERE state='rendering' AND created<?",
    ).run(now - 400000)
    if (
      db.prepare("SELECT id FROM clips WHERE id=? AND state!='error'").get(key)
    )
      return json({ id: key })
    check(!db.prepare("SELECT 1 FROM clips WHERE state='rendering'").get())
    limit(db, 'render' + owner, 12, 3600000)
    db.prepare(
      "INSERT OR REPLACE INTO clips VALUES(?,?,?,?,'rendering',?,'',?,0,NULL,NULL)",
    ).run(key, owner, id, settings, now, x.price ? price : null)
    try {
      const ids = [id, ...(x.extra || [])]
      check(ids.length <= 5)
      const photos = await Promise.all(
        ids.map(async (k) => {
          check(
            db
              .prepare(
                "SELECT 1 FROM records WHERE owner=? AND id=? AND kind='listing'",
              )
              .get(owner, k),
          )
          return readPrivateFile(owner, k)
        }),
      )
      check(photos.every(Boolean))
      const [full, preview] = await renderClip(
        photos,
        {
          title,
          alias,
          size: a.size,
          price,
          medium: ['Oil', 'Acrylic', 'Digital'][a.medium],
        },
        JSON.parse(settings),
        tracks,
      )
      db.prepare(
        "UPDATE clips SET state='draft',full=?,preview=? WHERE id=?",
      ).run(full, preview, key)
      return json({ id: key })
    } catch {
      db.prepare("UPDATE clips SET state='error' WHERE id=?").run(key)
      return bad()
    }
  } catch {
    return bad()
  }
}
