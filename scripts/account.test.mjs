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

import { inviteArtist } from '../lib/account.mjs'
import { verifiedArtist } from '../deploy/admin/artist-invitation.mjs'
import { createHash } from 'node:crypto'
test('Artist invitation is bound to existing Google owner, one email and one use', async (t) => {
  const db = accounts(new DatabaseSync(':memory:'))
  t.after(() => db.close())
  const issuer = 'https://accounts.google.com',
    subject = '123456789000',
    name = 'Test Artist'
  const owner = createHash('sha256')
    .update(JSON.stringify([issuer, subject]))
    .digest('hex')
  db.exec(
    "CREATE TABLE artists(id TEXT,name TEXT,status TEXT);CREATE TABLE artist_accounts(owner TEXT,artist_id TEXT);INSERT INTO artists VALUES('1','Test Artist','active')",
  )
  db.prepare('INSERT INTO artist_accounts VALUES(?,?)').run(owner, '1')
  assert.throws(() => verifiedArtist(db, issuer, subject + '1', name))
  const a = verifiedArtist(db, issuer, subject, name)
  const login = 'test@example.com',
    password = randomBytes(32).toString('hex')
  const code = inviteArtist(db, a.owner, login, a.name)
  const call = (body = {}, current = null) =>
    credentials(
      db,
      { op: 'activate', login, password, code, ...body },
      current,
      '',
      'local',
    )
  assert.equal((await call({ op: 'register', name })).status, 400)
  assert.equal((await call({ login: 'other@example.com' })).status, 410)
  assert.equal((await call({}, 'someone')).status, 403)
  assert.equal((await call({ password: 'short' })).status, 400)
  assert.equal((await call()).owner, owner)
  assert.equal((await call()).status, 410)
  assert.equal(
    (await call({ op: 'login', login: login.toUpperCase() })).owner,
    owner,
  )
  assert.throws(() => inviteArtist(db, owner, login, name))
})

test('Password change requires the current password and session and revokes other sessions', async (t) => {
  const db = accounts(new DatabaseSync(':memory:'))
  t.after(() => db.close())
  db.exec(
    'CREATE TABLE interior_session(token_hash TEXT PRIMARY KEY,owner TEXT,expires INTEGER)',
  )
  const rand = () => randomBytes(32).toString('hex')
  const password = rand(),
    next = rand(),
    login = 'user.test'
  const { owner } = await credentials(
    db,
    { op: 'register', password, login, name: 'Test User' },
    null,
    '',
    'local',
  )
  const insert = db.prepare('INSERT INTO interior_session VALUES(?,?,?)')
  for (const token of ['here', 'there'])
    insert.run(token, owner, Date.now() + 60000)
  insert.run('other', 'another', Date.now() + 60000)
  const change = (currentPassword, token = 'here', id = owner) =>
    credentials(
      db,
      { op: 'changePassword', currentPassword, password: next },
      id,
      token,
      'local',
    )
  assert.equal((await change(password, 'here', null)).status, 403)
  assert.equal((await change(rand())).status, 401)
  assert.equal((await change(password, 'other')).status, 403)
  assert.equal((await change(password)).status, 200)
  assert.deepEqual(
    db
      .prepare('SELECT token_hash FROM interior_session ORDER BY token_hash')
      .all()
      .map((r) => r.token_hash),
    ['here', 'other'],
  )
  const enter = (p) =>
    credentials(db, { op: 'login', password: p, login }, null, '', 'local')
  assert.equal((await enter(password)).status, 401)
  assert.equal((await enter(next)).owner, owner)
})
