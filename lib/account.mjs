import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto'

export function accounts(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS account_profile(
 owner TEXT PRIMARY KEY, fullname TEXT NOT NULL, spellings TEXT NOT NULL DEFAULT '{}');
 CREATE TABLE IF NOT EXISTS account_password(
 owner TEXT PRIMARY KEY REFERENCES account_profile(owner), login TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, digest TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS account_invite(
 owner TEXT PRIMARY KEY REFERENCES account_profile(owner), email TEXT NOT NULL UNIQUE, code_hash TEXT NOT NULL UNIQUE, expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS account_rate(bucket TEXT PRIMARY KEY,until INTEGER NOT NULL,n INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS account_recent(token TEXT PRIMARY KEY, owner TEXT NOT NULL,until INTEGER NOT NULL);`)
  return db
}

export function rememberGoogle(db, owner, token, fullName) {
  accounts(db)
  db.prepare(
    'INSERT OR IGNORE INTO account_profile(owner,fullname) VALUES(?,?)',
  ).run(owner, fullName.trim().slice(0, 120))
  db.prepare(
    "UPDATE account_profile SET fullname=? WHERE owner=? AND fullname=''",
  ).run(fullName.trim().slice(0, 120), owner)
  db.prepare('DELETE FROM account_recent WHERE until<=?').run(Date.now())
  db.prepare('INSERT INTO account_recent VALUES(?,?,?)').run(
    token,
    owner,
    Date.now() + 300000,
  )
}
export function recent(db, token, owner) {
  return !!db
    .prepare(
      'SELECT 1 FROM account_recent WHERE token=? AND owner=? AND until>?',
    )
    .get(token, owner, Date.now())
}
export function profile(db, owner) {
  const row = db
    .prepare(
      'SELECT fullname,spellings,login FROM account_profile LEFT JOIN account_password USING(owner) WHERE owner=?',
    )
    .get(owner)
  return {
    name: row?.fullname || '',
    names: JSON.parse(row?.spellings || '{}'),
    login: row?.login || '',
  }
}
export function setName(db, owner, lang, name) {
  if (!['ru', 'en', 'he', 'ar'].includes(lang) || !validName(name)) return false
  const old = profile(db, owner)
  const names = { ...old.names, [lang]: name.trim() }
  db.prepare(
    'INSERT INTO account_profile VALUES(?,?,?) ON CONFLICT(owner) DO UPDATE SET fullname=excluded.fullname,spellings=excluded.spellings',
  ).run(owner, old.name || name.trim(), JSON.stringify(names))
  return true
}
function validName(n) {
  return (
    typeof n === 'string' &&
    n.length <= 120 &&
    /^\p{L}[\p{L}\p{M} .’'״־-]+$/u.test(n.trim()) &&
    /\p{L}.*\s+\p{L}/u.test(n.trim())
  )
}

function throttle(db, bucket, limit) {
  const now = Date.now()
  db.prepare('DELETE FROM account_rate WHERE until<=?').run(now)
  const key = createHash('sha256').update(bucket).digest('hex')
  return (
    db
      .prepare(
        'INSERT INTO account_rate VALUES(?,?,1) ON CONFLICT(bucket) DO UPDATE SET n=n+1 RETURNING n',
      )
      .get(key, now + 600000).n <= limit
  )
}
let busy = 0
async function derive(password, salt) {
  busy++
  try {
    return await new Promise((resolve, reject) =>
      scrypt(
        password,
        Buffer.from(salt, 'hex'),
        64,
        { N: 131072, r: 8, p: 1, maxmem: 160 * 1024 * 1024 },
        (err, buf) => (err ? reject(err) : resolve(buf)),
      ),
    )
  } finally {
    busy--
  }
}

const emailPattern = /^[^\s@]{1,64}@[a-z0-9.-]+\.[a-z]{2,}$/i
const codeHash = (code) => createHash('sha256').update(code).digest('hex')

// Only called by the administrative provisioning command, never by a public request.
export function inviteArtist(db, owner, email, name) {
  accounts(db)
  if (
    !/^[a-f0-9]{64}$/.test(owner) ||
    !emailPattern.test(email) ||
    email.length > 254 ||
    !name
  )
    throw Error('Invalid invitation')
  email = email.toLowerCase()
  if (
    db
      .prepare('SELECT 1 FROM account_password WHERE owner=? OR login=?')
      .get(owner, email)
  )
    throw Error('Password already exists')
  const code = randomBytes(32).toString('base64url')
  db.prepare('DELETE FROM account_invite WHERE expires<=?').run(Date.now())
  db.prepare(
    'INSERT OR IGNORE INTO account_profile(owner,fullname) VALUES(?,?)',
  ).run(owner, name)
  db.prepare(
    'INSERT INTO account_invite VALUES(?,?,?,?) ON CONFLICT(owner) DO UPDATE SET email=excluded.email,code_hash=excluded.code_hash,expires=excluded.expires',
  ).run(owner, email, codeHash(code), Date.now() + 3600000)
  return code
}

export async function credentials(db, body, current, token, source) {
  const { op, password, name } = body
  if (op === 'changePassword') {
    if (!current) return { status: 403 }
    const old = body.currentPassword
    if (
      [old, password].some(
        (v) => typeof v !== 'string' || v.length < 12 || v.length > 128,
      ) ||
      old === password
    )
      return { status: 400 }
    if (
      busy >= 2 ||
      !throttle(db, 'source:' + source, 60) ||
      !throttle(db, 'change:' + current, 10)
    )
      return { status: 429 }
    const row = db
      .prepare('SELECT salt,digest FROM account_password WHERE owner=?')
      .get(current)
    if (
      !row ||
      !timingSafeEqual(
        await derive(old, row.salt),
        Buffer.from(row.digest, 'hex'),
      )
    )
      return { status: 401 }
    const salt = randomBytes(16).toString('hex')
    const digest = (await derive(password, salt)).toString('hex')
    db.exec('BEGIN IMMEDIATE')
    try {
      const updated = db
        .prepare(
          'UPDATE account_password SET salt=?,digest=? WHERE owner=? AND digest=? AND EXISTS (SELECT 1 FROM interior_session WHERE owner=? AND token_hash=? AND expires>?)',
        )
        .run(salt, digest, current, row.digest, current, token, Date.now())
      if (!updated.changes) {
        db.exec('ROLLBACK')
        return { status: 403 }
      }
      db.prepare(
        'DELETE FROM interior_session WHERE owner=? AND token_hash<>?',
      ).run(current, token)
      db.prepare('DELETE FROM account_recent WHERE owner=?').run(current)
      db.exec('COMMIT')
      return { status: 200, owner: current }
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
  const login =
    typeof body.login === 'string' ? body.login.toLowerCase().trim() : ''
  if (
    !['login', 'register', 'setup', 'activate'].includes(op) ||
    !(
      (op !== 'activate' && /^[a-z0-9][a-z0-9._-]{3,39}$/.test(login)) ||
      (['login', 'activate'].includes(op) &&
        login.length <= 254 &&
        emailPattern.test(login))
    ) ||
    typeof password !== 'string' ||
    password.length < 12 ||
    password.length > 128
  )
    return { status: 400 }
  if (op === 'register' && !validName(name)) return { status: 400 }
  if (
    op === 'setup'
      ? !current || !recent(db, token, current)
      : op !== 'activate' && !!current
  )
    return { status: 403 }
  if (
    busy >= 2 ||
    !throttle(db, 'source:' + source, 60) ||
    !throttle(db, 'user:' + login, 10) ||
    (op === 'register' && !throttle(db, 'signup:' + source, 8))
  )
    return { status: 429 }
  if (op === 'login') {
    const row = db
      .prepare('SELECT * FROM account_password WHERE login=?')
      .get(login)
    const test = await derive(password, row?.salt || '0'.repeat(32))
    if (
      !row ||
      !timingSafeEqual(test, Buffer.from(row.digest, 'hex')) ||
      !db
        .prepare('SELECT 1 FROM account_password WHERE owner=? AND digest=?')
        .get(row.owner, row.digest)
    )
      return { status: 401 }
    return { status: 200, owner: row.owner }
  }
  let invite
  if (op === 'activate') {
    if (typeof body.code !== 'string' || !/^[a-zA-Z0-9_-]{43}$/.test(body.code))
      return { status: 400 }
    invite = db
      .prepare(
        'SELECT owner FROM account_invite WHERE email=? AND code_hash=? AND expires>?',
      )
      .get(login, codeHash(body.code), Date.now())
    if (!invite) return { status: 410 }
    if (current && current !== invite.owner) return { status: 403 }
  }
  const owner = invite?.owner || current || randomBytes(32).toString('hex')
  const salt = randomBytes(16).toString('hex')
  const digest = (await derive(password, salt)).toString('hex')
  if (op === 'setup' && !recent(db, token, owner)) return { status: 403 }
  db.exec('BEGIN IMMEDIATE')
  try {
    if (
      invite &&
      !db
        .prepare(
          'DELETE FROM account_invite WHERE owner=? AND code_hash=? AND expires>?',
        )
        .run(owner, codeHash(body.code), Date.now()).changes
    ) {
      db.exec('ROLLBACK')
      return { status: 410 }
    }
    if (op === 'register')
      db.prepare('INSERT INTO account_profile(owner,fullname) VALUES(?,?)').run(
        owner,
        name.trim(),
      )
    if (
      !db
        .prepare('INSERT OR IGNORE INTO account_password VALUES(?,?,?,?)')
        .run(owner, login, salt, digest).changes
    ) {
      db.exec('ROLLBACK')
      return { status: 409 }
    }
    db.prepare('DELETE FROM account_invite WHERE owner=?').run(owner)
    db.exec('COMMIT')
    return { status: 200, owner }
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}
