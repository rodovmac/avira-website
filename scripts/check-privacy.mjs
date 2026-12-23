import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { migrate, issue, ticket } from '../lib/launch.mjs'
import {
  purge,
  lifetime,
  dispute,
  queueCall,
  startCall,
  finishCall,
} from '../lib/privacy.mjs'
const db = migrate(new DatabaseSync(':memory:'))
db.exec('PRAGMA foreign_keys=OFF')
db.exec(readFileSync('drizzle/0001_chat.sql', 'utf8'))
const now = Date.now(),
  cut = now - lifetime
for (const [k, stamp] of [
  ['old', cut - 1],
  ['active', cut - 2],
  ['active', cut + 1],
  ['held', cut],
]) {
  const id = String(stamp)
  db.prepare('INSERT INTO exchanges VALUES(?,?,?,?,?,?,?)').run(
    id,
    k,
    'a',
    'test',
    stamp,
    'site',
    null,
  )
  db.prepare('INSERT INTO chat_messages VALUES(?,?,?,?,?)').run(
    id,
    k,
    'buyer',
    'test',
    stamp,
  )
}
for (const kind of ['chat', 'legacy']) dispute(db, kind, 'held', true, 'test')
const support = ticket(
  db,
  { address: 'a@example.org', name: 'A', subject: 'Test', body: 'test' },
  'sample',
  'web',
)
db.prepare('UPDATE tickets SET created=?').run(cut - 100)
db.prepare('INSERT INTO support_activity VALUES(?,?)').run(support.id, now)
assert.deepEqual(purge(db, now), { chat: 1, legacy: 1, support: 0 })
assert.equal(db.prepare('SELECT COUNT(*) n FROM exchanges').get().n, 3)
assert.deepEqual(purge(db, now + 1), { chat: 2, legacy: 2, support: 0 })
for (const kind of ['chat', 'legacy']) dispute(db, kind, 'held', false, 'test')
dispute(db, 'support', support.id, true, 'test')
assert.deepEqual(purge(db, now + lifetime), { chat: 1, legacy: 1, support: 0 })
dispute(db, 'support', support.id, false, 'test')
assert.equal(purge(db, now + lifetime).support, 1)
issue(db, 'user', '+12025550101')
queueCall(db, 'user')
let id = db.prepare('SELECT id FROM calls').get().id
let { pin } = startCall(db, id, 'operator')
db.exec('UPDATE calls SET until=0')
assert.throws(() => finishCall(db, 'user', id, pin))
queueCall(db, 'user')
id = db.prepare('SELECT id FROM calls').get().id
const second = startCall(db, id, 'operator')
for (let n = 0; n < 5; n++)
  assert.throws(() => finishCall(db, 'user', id, '000000'))
assert.throws(() => finishCall(db, 'user', id, second.pin))
issue(db, 'user', '+12025550102')
assert.equal(db.prepare('SELECT COUNT(*) n FROM calls').get().n, 0)
db.close()
console.log(
  '90-day boundary, recent replies, holds, expired calls, retry limit and number change passed',
)
