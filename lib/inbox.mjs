import { business, whatsappNumber } from './whatsapp-number.mjs'
import { randomBytes, createHash } from 'node:crypto'
export const digest = (x) => createHash('sha256').update(x).digest('hex')
export function requireValue(ok) {
  if (!ok) throw new RangeError('invalid')
}
export function clean(x, max = 500) {
  requireValue(typeof x === 'string' && x.trim().length && x.length <= max)
  return x
    .normalize('NFKC')
    .replace(/[\p{Cf}\p{Cc}]/gu, ' ')
    .trim()
}
const check = requireValue
export function limit(db, k, max, ttl, now = Date.now()) {
  db.prepare('DELETE FROM limits WHERE until<=?').run(now)
  requireValue(
    db
      .prepare(
        'INSERT INTO limits VALUES (?,1,?) ON CONFLICT(k) DO UPDATE SET n=n+1 RETURNING n',
      )
      .get(k, now + ttl).n <= max,
  )
}
export function ticket(db, x, source, channel) {
  const id = randomBytes(8).toString('hex')
  const address = clean(x.address, 254)
  requireValue(
    channel === 'wa' ||
      channel === 'site' ||
      /^[^\s@]+@[^\s@]+\.\w+$/.test(address),
  )
  db.prepare(
    'INSERT OR IGNORE INTO tickets(id,source,channel,name,address,subject,body,created) VALUES(?,?,?,?,?,?,?,?)',
  ).run(
    id,
    channel + ':' + source,
    channel,
    clean(x.name, 100),
    address,
    clean(x.subject, 150),
    messageText(x.body, 4000),
    Date.now(),
  )
  return db
    .prepare('SELECT id FROM tickets WHERE source=?')
    .get(channel + ':' + source)
}
export function messageText(text, max) {
  check(
    typeof text === 'string' &&
      text.length <= max &&
      text.trim() &&
      !text.includes('\0'),
  )
  return text.trim()
}
export function setupInbox(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS limits(k TEXT PRIMARY KEY,n INTEGER,until INTEGER);
 CREATE TABLE IF NOT EXISTS tickets(id TEXT PRIMARY KEY,source TEXT UNIQUE,channel TEXT,name TEXT,address TEXT,subject TEXT,body TEXT,created INTEGER,closed INTEGER DEFAULT 0,reply TEXT,status TEXT DEFAULT 'new');

 CREATE TABLE IF NOT EXISTS artist_notes(
 id TEXT PRIMARY KEY, guest TEXT, slug TEXT, address TEXT, phone TEXT, body TEXT, created INTEGER, status TEXT DEFAULT 'queued');
 CREATE INDEX IF NOT EXISTS artist_guest ON artist_notes(guest,slug,created);
 CREATE TABLE IF NOT EXISTS site_notices(
 ticket TEXT PRIMARY KEY, guest TEXT NOT NULL, status TEXT DEFAULT 'queued',
 attempts INTEGER DEFAULT 0, next_try INTEGER DEFAULT 0);
 CREATE INDEX IF NOT EXISTS notice_guest ON site_notices(guest);
 CREATE TRIGGER IF NOT EXISTS erase_notice AFTER DELETE ON tickets BEGIN
 DELETE FROM site_notices WHERE ticket=OLD.id; END;
 CREATE TABLE IF NOT EXISTS support_activity(ticket TEXT PRIMARY KEY,updated INTEGER);
 CREATE TABLE IF NOT EXISTS health(channel TEXT PRIMARY KEY,success INTEGER);
 CREATE TABLE IF NOT EXISTS support_replies(
 id TEXT PRIMARY KEY, ticket TEXT NOT NULL, actor TEXT, draft TEXT, lang TEXT,
 reply TEXT NOT NULL, created INTEGER, status TEXT, external TEXT);
 CREATE INDEX IF NOT EXISTS support_parent ON support_replies(ticket);
 CREATE INDEX IF NOT EXISTS support_queue ON support_replies(status,created);
 CREATE INDEX IF NOT EXISTS support_sender ON tickets(channel,address,created);
 CREATE TRIGGER IF NOT EXISTS erase_support AFTER DELETE ON tickets BEGIN
 DELETE FROM support_replies WHERE ticket=OLD.id; END;`)
}
function history(db, rows, guest = false) {
  const query = db.prepare(
    'SELECT reply,created,status' +
      (guest ? '' : ',draft,lang') +
      ' FROM support_replies WHERE ticket=? ORDER BY created,rowid',
  )
  return rows.map((r) => ({
    ...r,
    answers: query.all(r.id),
  }))
}
export function inbox(db, x) {
  check(x.support)
  const rows = db
    .prepare(
      `SELECT id,channel,name,subject,body,created,closed,reply,status,(SELECT first.id FROM tickets first WHERE first.channel=t.channel AND first.address=t.address AND (first.source LIKE 'wa:site:%')=(t.source LIKE 'wa:site:%') ORDER BY first.created,first.rowid LIMIT 1) AS thread FROM tickets t WHERE rowid<? ORDER BY rowid DESC LIMIT 100`,
    )
    .all(x.before || Number.MAX_SAFE_INTEGER)
  return {
    tickets: history(db, rows),
    before:
      rows.length === 100
        ? db.prepare('SELECT rowid FROM tickets WHERE id=?').get(rows.at(-1).id)
            .rowid
        : null,
    health: db.prepare('SELECT * FROM health').all(),
  }
}
export function artistChat(db, x, storedPhone) {
  check(typeof x.key === 'string' && /^[a-f0-9]{64}$/.test(x.key))
  const guest = digest(x.key),
    slug = clean(x.slug, 100)
  if (x.op === 'artistSend') {
    const phone = whatsappNumber(x.phone),
      address = whatsappNumber(storedPhone) || whatsappNumber('+' + storedPhone)
    check(phone && address && x.share === true)
    const id = digest(JSON.stringify([guest, slug, clean(x.id, 80)]))
    if (!db.prepare('SELECT 1 FROM artist_notes WHERE id=?').get(id)) {
      limit(db, 'direct:' + guest, 6, 60000)
      limit(db, 'recipient:' + digest(address), 12, 60000)
      limit(db, 'artistChat', 60, 60000)
      db.prepare(
        'INSERT INTO artist_notes(id,guest,slug,address,phone,body,created) VALUES(?,?,?,?,?,?,?)',
      ).run(
        id,
        guest,
        slug,
        address,
        phone,
        messageText(x.body, 4000),
        Date.now(),
      )
    }
  }
  return db
    .prepare(
      'SELECT id,body,created,status AS notice FROM artist_notes WHERE guest=? AND slug=? ORDER BY created DESC LIMIT 30',
    )
    .all(guest, slug)
    .reverse()
    .map((r) => ({ ...r, answers: [] }))
}
export function siteChat(db, x) {
  check(typeof x.key === 'string' && /^[a-f0-9]{64}$/.test(x.key))
  const address = digest(x.key)
  if (x.op === 'siteSend') {
    limit(db, 'chat:' + address, 12, 60000)
    limit(db, 'siteChat', 120, 60000)
    const phone = whatsappNumber(x.phone)
    check(phone)
    limit(db, 'callback:' + digest(phone), 12, 60000)
    const source = 'site:' + address + ':' + clean(x.id, 80)
    db.exec('BEGIN IMMEDIATE')
    try {
      const { id } = ticket(
        db,
        {
          address: phone,
          name: 'Сайт · ' + phone,
          subject: 'Номер указан посетителем',
          body: x.body,
        },
        source,
        'wa',
      )
      db.prepare(
        'INSERT OR IGNORE INTO site_notices(ticket,guest) VALUES (?,?)',
      ).run(id, address)
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  const rows = db
    .prepare(
      `
    SELECT id,body,created,channel,(SELECT status FROM site_notices WHERE ticket=tickets.id) AS notice FROM tickets WHERE (channel='site' AND address=?)
      OR id IN (SELECT ticket FROM site_notices WHERE guest=?)
    ORDER BY rowid DESC LIMIT 100`,
    )
    .all(address, address)
    .reverse()
  // A typed phone number does not prove ownership. WhatsApp replies stay on WhatsApp.
  return rows.map(({ channel, ...row }) =>
    channel === 'site'
      ? history(db, [row], true)[0]
      : { ...row, answers: [], whatsapp: true },
  )
}
export function answer(db, x) {
  check(x.support && /^[a-f0-9-]{36}$/.test(x.nonce))
  const r = db
    .prepare('SELECT channel FROM tickets WHERE id=? AND closed=0')
    .get(x.id)
  check(r)
  const status = r.channel === 'site' ? 'sent' : 'queued',
    now = Date.now()
  const id = digest(x.id + ':' + x.nonce)
  const result = db
    .prepare(
      'INSERT OR IGNORE INTO support_replies VALUES(?,?,?,?,?,?,?,?,NULL)',
    )
    .run(
      id,
      x.id,
      x.actor,
      messageText(x.draft, 3000),
      clean(x.lang, 12),
      messageText(x.reply, 3000),
      now,
      status,
    )
  if (result.changes)
    db.prepare('INSERT OR REPLACE INTO support_activity VALUES(?,?)').run(
      x.id,
      now,
    )
  return { status }
}
export function claim(db, wa) {
  const item = db
    .prepare(
      `UPDATE support_replies SET status='sending' WHERE id=(
 SELECT a.id FROM support_replies a JOIN tickets t ON a.ticket=t.id
 WHERE a.status='queued' AND t.channel IN (${wa ? "'wa'" : "'web','email'"}) ORDER BY a.created,a.rowid LIMIT 1)
 RETURNING id,reply,ticket`,
    )
    .get()
  if (item)
    return {
      ...item,
      ...db
        .prepare('SELECT address,subject FROM tickets WHERE id=?')
        .get(item.ticket),
    }
  if (wa) {
    const notice = db
      .prepare(
        `UPDATE site_notices SET status='sending',attempts=attempts+1
      WHERE ticket=(SELECT ticket FROM site_notices WHERE status='queued' AND next_try<=? ORDER BY rowid LIMIT 1)
      RETURNING ticket`,
      )
      .get(Date.now())
    if (notice) {
      const t = db
        .prepare('SELECT id,address,body,channel FROM tickets WHERE id=?')
        .get(notice.ticket)
      return {
        id: 'notice:' + t.id,
        address: business,
        subject: 'AVIRA',
        reply: [
          'AVIRA · Обращение с сайта № ' + t.id,
          t.channel==='site'?'Кабинет художника':'WhatsApp посетителя: ' + t.address,
          'Ответьте в панели https://avira-art.com/admin/',
          '',
          t.body,
        ].join('\n'),
      }
    }
    const note = db
      .prepare(
        "UPDATE artist_notes SET status='sending' WHERE id=(SELECT id FROM artist_notes WHERE status='queued' ORDER BY created LIMIT 1) RETURNING id,address,phone,body",
      )
      .get()
    if (note)
      return {
        id: 'artist:' + note.id,
        address: note.address,
        subject: 'AVIRA',
        reply: !note.phone ? note.body : [
          'AVIRA · Сообщение художнику / הודעה לאמן',
          'WhatsApp посетителя для ответа / למענה: ' + note.phone,
          '',
          note.body,
        ].join('\n'),
      }
  }
  // Drain outstanding jobs created before the inbox upgrade.
  return (
    db
      .prepare(
        "UPDATE tickets SET status='sending' WHERE id=(SELECT id FROM tickets WHERE status='queued' AND channel!='site' AND (channel='wa')=? LIMIT 1) RETURNING id,address,reply,subject",
      )
      .get(+wa) || {}
  )
}
export function receipt(db, wa, x) {
  if (wa && typeof x.id === 'string' && x.id.startsWith('artist:')) {
    db.prepare(
      "UPDATE artist_notes SET status=? WHERE id=? AND status='sending'",
    ).run(x.ok ? 'sent' : 'error', x.id.slice(7))
    return
  }
  if (wa && typeof x.id === 'string' && x.id.startsWith('notice:')) {
    db.prepare(
      `UPDATE site_notices SET status=CASE WHEN ? THEN 'sent' WHEN attempts<3 THEN 'queued' ELSE 'error' END,
      next_try=? WHERE ticket=? AND status='sending'`,
    ).run(+!!x.ok, Date.now() + 60000, x.id.slice(7))
    return
  }
  const status = x.ok ? 'sent' : 'error'
  db.prepare(
    "UPDATE support_replies SET status=?,external=? WHERE id=? AND status='sending' AND ticket IN (SELECT id FROM tickets WHERE (channel='wa')=?)",
  ).run(status, wa && x.external ? digest(x.external) : null, x.id, +wa)
  db.prepare(
    "UPDATE tickets SET status=? WHERE id=? AND status='sending' AND (channel='wa')=?",
  ).run(status, x.id, +wa)
}
