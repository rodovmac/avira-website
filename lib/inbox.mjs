import {
  clean,
  digest,
  limit,
  requireValue as check,
  ticket,
} from './launch.mjs'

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
  db.exec(`CREATE TABLE IF NOT EXISTS support_replies(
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
      'SELECT id,channel,name,subject,body,created,closed,reply,status,(SELECT first.id FROM tickets first WHERE first.channel=t.channel AND first.address=t.address ORDER BY first.created,first.rowid LIMIT 1) AS thread FROM tickets t WHERE rowid<? ORDER BY rowid DESC LIMIT 100',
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
export function siteChat(db, x) {
  check(typeof x.key === 'string' && /^[a-f0-9]{64}$/.test(x.key))
  const address = digest(x.key)
  if (x.op === 'siteSend') {
    limit(db, 'chat:' + address, 12, 60000)
    limit(db, 'siteChat', 120, 60000)
    ticket(
      db,
      { address, name: 'Гость', subject: 'Чат сайта', body: x.body },
      address + ':' + clean(x.id, 80),
      'site',
    )
  }
  return history(
    db,
    db
      .prepare(
        "SELECT id,body,created FROM tickets WHERE channel='site' AND address=? ORDER BY rowid DESC LIMIT 100",
      )
      .all(address)
      .reverse(),
    true,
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
  const status = x.ok ? 'sent' : 'error'
  db.prepare(
    "UPDATE support_replies SET status=?,external=? WHERE id=? AND status='sending' AND ticket IN (SELECT id FROM tickets WHERE (channel='wa')=?)",
  ).run(status, wa && x.external ? digest(x.external) : null, x.id, +wa)
  db.prepare(
    "UPDATE tickets SET status=? WHERE id=? AND status='sending' AND (channel='wa')=?",
  ).run(status, x.id, +wa)
}
