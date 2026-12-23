import { randomInt, randomUUID, createHash } from 'node:crypto'

export const lifetime = 90 * 86400000
const pinHash = (id, pin) =>
  createHash('sha256')
    .update(id + ':' + pin)
    .digest('hex')
function expect(value) {
  if (!value) throw new RangeError('Unavailable')
}
function hasLegacy(db) {
  return !!db
    .prepare(
      "SELECT 1 FROM sqlite_master WHERE type='table' AND name='chat_messages'",
    )
    .get()
}
export function setupPrivacy(db) {
  db.exec(`
 CREATE TABLE IF NOT EXISTS holds(kind TEXT,ref TEXT,opened INTEGER,PRIMARY KEY(kind,ref));
 CREATE TABLE IF NOT EXISTS privacy_log(action TEXT,actor TEXT,ref TEXT,created INTEGER);
 CREATE TABLE IF NOT EXISTS calls(id TEXT PRIMARY KEY,owner TEXT UNIQUE,created INTEGER,until INTEGER,pin TEXT,tries INTEGER DEFAULT 0,issued INTEGER DEFAULT 0);
 CREATE TABLE IF NOT EXISTS support_activity(ticket TEXT PRIMARY KEY,updated INTEGER);
 CREATE TRIGGER IF NOT EXISTS invalidate_call AFTER UPDATE OF phone,verified ON mobiles
 BEGIN DELETE FROM calls WHERE owner=NEW.owner; END;
 CREATE INDEX IF NOT EXISTS exchange_time ON exchanges(code,created);
 CREATE INDEX IF NOT EXISTS expiry_events ON events(created);
 `)
}
function atomic(db, fn) {
  db.exec('BEGIN IMMEDIATE')
  try {
    const result = fn()
    db.exec('COMMIT')
    return result
  } catch (error) {
    db.exec('ROLLBACK')
    throw error
  }
}
export function purge(db, now = Date.now()) {
  const cutoff = now - lifetime
  return atomic(db, () => {
    const cleared = {}
    for (const [kind, table, col] of [
      ['chat', 'exchanges', 'code'],
      ['legacy', 'chat_messages', 'thread_id'],
    ]) {
      if (kind === 'legacy' && !hasLegacy(db)) continue
      cleared[kind] = db
        .prepare(
          `DELETE FROM ${table} WHERE ${col} IN (
    SELECT ${col} FROM ${table} WHERE ${col} NOT IN (SELECT ref FROM holds WHERE kind=?)
    GROUP BY ${col} HAVING max(created)<=?)`,
        )
        .run(kind, cutoff).changes
    }
    cleared.support = db
      .prepare(
        `DELETE FROM tickets WHERE id NOT IN (SELECT ref FROM holds WHERE kind='support')
    AND max(created,coalesce((SELECT updated FROM support_activity WHERE ticket=tickets.id),0))<=?`,
      )
      .run(cutoff).changes
    db.exec(
      'DELETE FROM support_activity WHERE ticket NOT IN (SELECT id FROM tickets)',
    )
    db.prepare('DELETE FROM calls WHERE until<=?').run(now)
    db.prepare('DELETE FROM events WHERE created<=?').run(cutoff)
    db.prepare('DELETE FROM limits WHERE until<=?').run(now)
    db.prepare('DELETE FROM rooms WHERE expires<=?').run(now)
    db.prepare(
      'UPDATE mobiles SET challenge=NULL WHERE challenge IS NOT NULL AND expires<=?',
    ).run(now)
    return cleared
  })
}
export function conversations(db) {
  const legacy = hasLegacy(db)
    ? " UNION ALL SELECT 'legacy',thread_id,max(created) FROM chat_messages GROUP BY thread_id"
    : ''
  return db
    .prepare(
      `SELECT c.*,h.opened FROM (
 SELECT 'chat' kind,code ref,max(created) updated FROM exchanges GROUP BY code
 UNION ALL SELECT 'support',id,max(created,coalesce(updated,0)) FROM tickets LEFT JOIN support_activity ON ticket=id
 ${legacy}) c LEFT JOIN holds h USING(kind,ref) ORDER BY h.opened IS NOT NULL DESC,updated DESC`,
    )
    .all()
}
export function dispute(db, kind, id, open, actor) {
  expect(typeof open === 'boolean')
  return atomic(db, () => {
    const now = Date.now()
    expect(conversations(db).some((c) => c.kind === kind && c.ref === id))
    const result = open
      ? db
          .prepare('INSERT OR IGNORE INTO holds VALUES(?,?,?)')
          .run(kind, id, now)
      : db.prepare('DELETE FROM holds WHERE kind=? AND ref=?').run(kind, id)
    if (result.changes)
      db.prepare('INSERT INTO privacy_log VALUES(?,?,?,?)').run(
        open ? 'hold' : 'resolved',
        actor,
        kind + ':' + id,
        now,
      )
  })
}
export function queueCall(db, owner) {
  const now = Date.now()
  expect(
    db.prepare('SELECT 1 FROM mobiles WHERE owner=? AND verified=0').get(owner),
  )
  db.prepare('DELETE FROM calls WHERE until<=?').run(now)
  db.prepare(
    'INSERT OR IGNORE INTO calls(id,owner,created,until) VALUES(?,?,?,?)',
  ).run(randomUUID(), owner, now, now + 86400000)
}
export function startCall(db, id, actor) {
  return atomic(db, () => {
    const now = Date.now(),
      pin = String(randomInt(100000, 1000000))
    const row = db
      .prepare(
        'SELECT phone,m.owner FROM mobiles m JOIN calls c USING(owner) WHERE c.id=? AND c.until>? AND m.verified=0 AND issued<3',
      )
      .get(id, now)
    expect(row)
    db.prepare('UPDATE calls SET pin=?,until=?,issued=issued+1 WHERE id=?').run(
      pinHash(id, pin),
      now + 600000,
      id,
    )
    db.prepare('INSERT INTO phone_audit VALUES(?,?,?)').run(
      actor,
      row.owner,
      now,
    )
    db.prepare('INSERT INTO privacy_log VALUES(?,?,?,?)').run(
      'call',
      actor,
      id,
      now,
    )
    return { phone: row.phone, pin }
  })
}
export function finishCall(db, owner, id, pin) {
  const now = Date.now()
  const row = db
    .prepare(
      'UPDATE calls SET tries=tries+1 WHERE id=? AND owner=? AND until>? AND tries<5 AND pin IS NOT NULL RETURNING pin',
    )
    .get(id, owner, now)
  expect(
    row &&
      typeof pin === 'string' &&
      /^\d{6}$/.test(pin) &&
      row.pin === pinHash(id, pin),
  )
  atomic(db, () => {
    expect(
      db
        .prepare(
          `UPDATE OR IGNORE mobiles SET verified=1,reachable=0,challenge=NULL,expires=0 WHERE owner=? AND verified=0 AND EXISTS (SELECT 1 FROM calls WHERE id=? AND owner=? AND pin=? AND until>?)`,
        )
        .run(owner, id, owner, row.pin, Date.now()).changes,
    )
    db.prepare('INSERT INTO privacy_log VALUES(?,?,?,?)').run(
      'verified',
      owner,
      id,
      now,
    )
  })
}
