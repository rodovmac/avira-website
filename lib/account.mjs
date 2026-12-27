import { randomBytes, scrypt, timingSafeEqual, createHash } from 'node:crypto'

export function accounts(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS account_profile(
 owner TEXT PRIMARY KEY, fullname TEXT NOT NULL, spellings TEXT NOT NULL DEFAULT '{}');
 CREATE TABLE IF NOT EXISTS account_password(
 owner TEXT PRIMARY KEY REFERENCES account_profile(owner), login TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, digest TEXT NOT NULL);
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

export async function credentials(db, body, current, token, source) {
  const { op, password, name } = body
  const login =
    typeof body.login === 'string' ? body.login.toLowerCase().trim() : ''
  if (
    !['login', 'register', 'setup'].includes(op) ||
    !/^[a-z0-9][a-z0-9._-]{3,39}$/.test(login) ||
    typeof password !== 'string' ||
    password.length < 12 ||
    password.length > 128
  )
    return { status: 400 }
  if (op === 'register' && !validName(name)) return { status: 400 }
  if (op === 'setup' ? !current || !recent(db, token, current) : !!current)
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
    if (!row || !timingSafeEqual(test, Buffer.from(row.digest, 'hex')))
      return { status: 401 }
    return { status: 200, owner: row.owner }
  }
  const owner = current || randomBytes(32).toString('hex')
  const salt = randomBytes(16).toString('hex')
  const digest = (await derive(password, salt)).toString('hex')
  if (op === 'setup' && !recent(db, token, owner)) return { status: 403 }
  db.exec('BEGIN IMMEDIATE')
  try {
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
    db.exec('COMMIT')
    return { status: 200, owner }
  } catch (e) {
    db.exec('ROLLBACK')
    throw e
  }
}
