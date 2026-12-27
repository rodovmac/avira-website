import test from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { DatabaseSync } from 'node:sqlite'
import {
  accounts,
  profile,
  rememberGoogle,
  credentials,
  setName,
} from '../lib/account.mjs'
import { displayName } from '../lib/display-name.mjs'

test('Google owner can add one password after fresh login, preserving gallery identity and personal spellings', async (t) => {
  const db = accounts(new DatabaseSync(':memory:'))
  t.after(() => db.close())
  const owner = randomBytes(32).toString('hex'),
    session = randomBytes(32).toString('hex')
  rememberGoogle(db, owner, session, 'Grigory Rodov')
  assert.deepEqual(
    [0, 1, 2, 3].map((i) => displayName(profile(db, owner), i)),
    ['Григорий Родов', 'גריגורי רודוב', 'غريغوري رودوف', 'Grigory Rodov'],
  )
  assert.equal(setName(db, owner, 'en', 'Grigori Rodov'), true)
  assert.equal(displayName(profile(db, owner), 3), 'Grigori Rodov')
  assert.equal(displayName(profile(db, owner), 0), 'Григорий Родов')
  const data = {
    op: 'setup',
    login: 'art.test',
    password: randomBytes(32).toString('hex'),
  }
  assert.equal((await credentials(db, data, owner, 'old', 'local')).status, 403)
  assert.equal(
    (await credentials(db, data, owner, session, 'local')).status,
    200,
  )
  assert.equal(
    (await credentials(db, data, owner, session, 'local')).status,
    409,
  )
  assert.equal(
    (await credentials(db, { ...data, op: 'login' }, null, '', 'local')).owner,
    owner,
  )
  assert.ok(!JSON.stringify(profile(db, owner)).includes(data.password))
  assert.ok(
    !JSON.stringify(
      db.prepare('select * from account_password').get(),
    ).includes(data.password),
  )
})

test('Standalone account rejects duplicate, invalid or throttled attempts', async (t) => {
  const db = accounts(new DatabaseSync(':memory:'))
  t.after(() => db.close())
  const call = (body) => credentials(db, body, null, '', 'local')
  const data = {
    op: 'register',
    name: 'Test User',
    login: 'Test-User',
    password: randomBytes(24).toString('hex'),
  }
  assert.equal((await call({ ...data, password: 'short' })).status, 400)
  const { owner } = await call(data)
  assert.equal(owner.length, 64)
  assert.equal((await call({ ...data, login: 'test-user' })).status, 409)
  assert.equal(
    (await call({ ...data, op: 'login', password: data.password + 'x' }))
      .status,
    401,
  )
  assert.equal((await call({ ...data, op: 'login' })).owner, owner)
  for (let i = 0; i < 6; i++)
    assert.equal((await call({ ...data, op: 'login' })).owner, owner)
  assert.equal((await call({ ...data, op: 'login' })).status, 429)
  assert.equal(db.prepare('select count(*) n from account_profile').get().n, 1)
})
