import { setupInbox, messageText } from './inbox.mjs'
import { setupPrivacy, purge } from './privacy.mjs'
import { randomBytes, createHash } from 'node:crypto'
import { parsePhoneNumberFromString } from 'libphonenumber-js/max'
export const token = () => randomBytes(24).toString('hex')
export const digest = (x) => createHash('sha256').update(x).digest('hex')
export const today = (at = Date.now()) =>
  new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Jerusalem' }).format(
    new Date(at),
  )
export function endDate(start) {
  if (!start) return ''
  const d = new Date(start + 'T00:00:00Z'),
    day = d.getUTCDate()
  d.setUTCMonth(d.getUTCMonth() + 3, 1)
  d.setUTCDate(
    Math.min(
      day,
      new Date(
        Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0),
      ).getUTCDate(),
    ),
  )
  return d.toISOString().slice(0, 10)
}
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
export function screened(x, max = 500) {
  const s = clean(x, max)
  const check = s
    .replace(/[\[\](){}]/g, '')
    .replace(/\p{Pd}/gu, '-')
    .replace(/\s+(?:dot|точка)\s+/giu, '.')
  requireValue(
    !/[@＠]|https?:|www\.|(?:\p{L}|\d)\s*[.。]\s*(?:com|me|net|org|il|ru|io|app|link|co|info)\b|(?:\p{Nd}[\s().+\-]*){7}/iu.test(
      check,
    ),
  )
  return s
}
export function phoneOf(raw) {
  const p = parsePhoneNumberFromString(clean(raw, 30), { extract: false })
  requireValue(
    p?.isValid() &&
      !p.ext &&
      ['MOBILE', 'FIXED_LINE_OR_MOBILE'].includes(p.getType()),
  )
  return p.number
}
const initialized = new WeakSet()
export function migrate(db) {
  if (initialized.has(db)) return db
  db.exec(`
 CREATE TABLE IF NOT EXISTS phone_audit(actor TEXT,owner TEXT,created INTEGER);
 CREATE TABLE IF NOT EXISTS artist_registration(owner TEXT PRIMARY KEY,registered INTEGER NOT NULL,artist TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS period_changes(artist TEXT,actor TEXT,changed INTEGER,start TEXT,end TEXT);
 CREATE TABLE IF NOT EXISTS launch(actor TEXT,changed INTEGER,settings TEXT);
 CREATE TABLE IF NOT EXISTS mobiles(owner TEXT PRIMARY KEY,phone TEXT,verified INTEGER,reachable INTEGER,challenge TEXT,expires INTEGER);
 CREATE UNIQUE INDEX IF NOT EXISTS verified_mobile ON mobiles(phone) WHERE verified=1;
 CREATE TABLE IF NOT EXISTS limits(k TEXT PRIMARY KEY,n INTEGER,until INTEGER);
 CREATE TABLE IF NOT EXISTS tickets(id TEXT PRIMARY KEY,source TEXT UNIQUE,channel TEXT,name TEXT,address TEXT,subject TEXT,body TEXT,created INTEGER,closed INTEGER DEFAULT 0,reply TEXT,status TEXT DEFAULT 'new');
 CREATE TABLE IF NOT EXISTS rooms(k TEXT PRIMARY KEY,reader TEXT UNIQUE,expires INTEGER,image BLOB);
 CREATE TABLE IF NOT EXISTS dimensions(work TEXT PRIMARY KEY,width REAL,height REAL);
 CREATE TABLE IF NOT EXISTS objects(id TEXT PRIMARY KEY,owner TEXT,kind TEXT,title TEXT,alias TEXT,price REAL,state TEXT,reason TEXT);
 CREATE TABLE IF NOT EXISTS threads(code TEXT PRIMARY KEY,object TEXT,a TEXT,b TEXT,UNIQUE(object,a,b));
 CREATE TABLE IF NOT EXISTS exchanges(id TEXT PRIMARY KEY,code TEXT,author TEXT,body TEXT,created INTEGER,status TEXT,external TEXT UNIQUE);
 CREATE TABLE IF NOT EXISTS events(id TEXT PRIMARY KEY,created INTEGER);
 CREATE TABLE IF NOT EXISTS clips(id TEXT PRIMARY KEY,owner TEXT,work TEXT,settings TEXT,state TEXT,created INTEGER,reason TEXT,price REAL,rights INTEGER,full BLOB,preview BLOB);
 CREATE TABLE IF NOT EXISTS health(channel TEXT PRIMARY KEY,success INTEGER,failure INTEGER);
 `)
  setupInbox(db)
  setupPrivacy(db)
  purge(db)
  let next = Date.now() + 60000
  initialized.add(db)
  const timer = setInterval(() => {
    try {
      if (Date.now() >= next) {
        purge(db)
        next = Date.now() + 60000
      } else db.prepare('DELETE FROM rooms WHERE expires<=?').run(Date.now())
    } catch (error) {
      if (error.code === 'ERR_INVALID_STATE') clearInterval(timer)
      else console.error('AVIRA privacy maintenance failed, retry scheduled')
    }
  }, 30000)
  timer.unref()
  return db
}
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
export function config(db) {
  const c = JSON.parse(
    db.prepare('SELECT settings FROM launch ORDER BY rowid DESC LIMIT 1').get()
      ?.settings || '{}',
  )
  return {
    promo: true,
    commission: 0,
    fee: 0,
    gateway: false,
    email: 'avira-art@outlook.com',
    wa: '+972552988733',
    auto: false,
    max: 60,
    templates: ['room', 'gallery', 'detail', 'story'],
    ...c,
    today: today(),
  }
}
export function relayOnline(db, wa, now = Date.now()) {
  return Boolean(
    wa &&
      db
        .prepare("SELECT 1 FROM health WHERE channel='wa' AND success>?")
        .get(now - 120000),
  )
}
export function configure(db, x, actor) {
  const commission = +x.commission,
    fee = +x.fee,
    max = +x.max
  requireValue(
    commission >= 0 &&
      commission <= 100 &&
      fee >= 0 &&
      fee <= 100000 &&
      Number.isInteger(max) &&
      max >= 5 &&
      max <= 180,
  )
  const email = x.email || '',
    wa = x.wa ? phoneOf(x.wa) : ''
  requireValue(!email || /^[^\s@?]+@[^\s@?]+\.\w+$/.test(email))
  const templates = ['room', 'gallery', 'detail', 'story'].filter((t) =>
    x.templates.includes(t),
  )
  requireValue(templates.length)
  if (wa !== config(db).wa)
    db.prepare("DELETE FROM health WHERE channel='wa'").run()
  db.prepare('INSERT INTO launch VALUES(?,?,?)').run(
    actor,
    Date.now(),
    JSON.stringify({
      commission,
      fee,
      email,
      wa,
      max,
      templates,
      promo: !!x.promo,
      gateway: !!x.gateway,
      auto: !!x.auto,
    }),
  )
}
export function issue(db, owner, raw) {
  limit(db, 'issue:' + owner, 5, 600000)
  const phone = phoneOf(raw)
  requireValue(phone !== config(db).wa)
  const code = randomBytes(12).toString('hex')
  db.prepare(
    `INSERT INTO mobiles VALUES(?,?,0,0,?,?) ON CONFLICT(owner) DO UPDATE SET phone=excluded.phone,verified=0,reachable=0,challenge=excluded.challenge,expires=excluded.expires`,
  ).run(owner, phone, digest(code), Date.now() + 600000)
  return code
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
export function connect(db, owner, id) {
  const obj = db
    .prepare("SELECT * FROM objects WHERE id=? AND state='approved'")
    .get(id)
  requireValue(obj && owner !== obj.owner)
  db.prepare('INSERT OR IGNORE INTO threads VALUES(?,?,?,?)').run(
    randomBytes(10).toString('hex'),
    id,
    owner,
    obj.owner,
  )
  return db
    .prepare('SELECT code FROM threads WHERE object=? AND a=? AND b=?')
    .get(id, owner, obj.owner)
}
export function route(db, owner, code) {
  const r = db
    .prepare(
      "SELECT t.*,o.title FROM threads t JOIN objects o ON o.id=t.object AND o.owner=t.b WHERE code=? AND ? IN (a,b) AND state='approved'",
    )
    .get(code, owner)
  requireValue(r)
  return { ...r, peer: r.a === owner ? r.b : r.a }
}
export function inbound(db, x) {
  const now = Date.now(),
    phone = phoneOf(x.sender)
  if (
    !db
      .prepare('INSERT OR IGNORE INTO events VALUES(?,?)')
      .run(digest(clean(x.id, 400)), now).changes
  )
    return {}
  db.prepare(
    "INSERT INTO health(channel,success) VALUES('wa',?) ON CONFLICT(channel) DO UPDATE SET success=excluded.success",
  ).run(now)
  if (x.type !== 'chat') return {}
  const verify = /^AVIRA VERIFY ([a-f0-9]{24})$/.exec(x.body)
  if (verify) {
    limit(db, 'check:' + digest(phone), 7, 600000)
    const row = db
      .prepare(
        'UPDATE OR IGNORE mobiles SET verified=1,challenge=NULL WHERE challenge=? AND expires>? AND phone=? RETURNING owner,expires',
      )
      .get(digest(verify[1]), now, phone)
    return row
      ? { number: phone, text: 'AVIRA ✓', check: true, version: row.expires }
      : {}
  }
  if (/^AVIRA VERIFY/i.test(x.body)) return {}
  const match = /^AVIRA ([a-f0-9]{20})\s+([\s\S]+)$/.exec(x.body)
  const supportQuote =
    x.quotedId &&
    db
      .prepare(
        "SELECT 1 FROM support_replies a JOIN tickets t ON t.id=a.ticket WHERE a.external=? AND t.address=? AND t.channel='wa'",
      )
      .get(digest(x.quotedId), phone)
  if (
    !match &&
    (!x.quotedId || supportQuote) &&
    !/^AVIRA VERIFY/i.test(x.body)
  ) {
    ticket(
      db,
      { name: 'WhatsApp', address: phone, subject: 'WhatsApp', body: x.body },
      digest(x.id),
      'wa',
    )
    return {}
  }
  const user = db
    .prepare(
      'SELECT owner FROM mobiles WHERE phone=? AND verified=1 AND reachable=1',
    )
    .get(phone)
  const quote =
    x.quotedId &&
    db
      .prepare('SELECT code,author FROM exchanges WHERE external=?')
      .get(digest(x.quotedId))
  if (
    !user ||
    (x.quotedId && (!quote || quote.author === user.owner)) ||
    (!quote && !match) ||
    (quote && match && quote.code !== match[1])
  ) {
    const picks = user
      ? db
          .prepare(
            "SELECT code,title FROM threads JOIN objects ON objects.id=object WHERE ? IN (a,b) AND state='approved' AND owner=b LIMIT 6",
          )
          .all(user.owner)
      : []
    return {
      number: phone,
      text: [
        'AVIRA · Проверьте код диалога',
        ...picks.map((p) => 'AVIRA ' + p.code + ' · ' + p.title),
      ].join('\n'),
    }
  }
  const code = quote?.code || match[1],
    r = route(db, user.owner, code)
  const peer = db
    .prepare(
      'SELECT phone FROM mobiles WHERE owner=? AND verified=1 AND reachable=1',
    )
    .get(r.peer)
  const body = screened(match?.[2] || x.body),
    id = token()
  db.prepare('INSERT INTO exchanges VALUES(?,?,?,?,?,?,NULL)').run(
    id,
    code,
    user.owner,
    body,
    now,
    peer ? 'received' : 'offline',
  )
  return peer
    ? {
        number: peer.phone,
        text:
          'AVIRA ' +
          code +
          ' · ' +
          r.title +
          '\nhttps://avira-art.com/?work=' +
          encodeURIComponent(r.object) +
          '\n' +
          body,
        id,
      }
    : { number: phone, text: 'AVIRA · Диалог доступен на сайте' }
}

export function period(db, artist, registered, day = today()) {
  const override = db
    .prepare(
      'SELECT start,end FROM period_changes WHERE artist=? ORDER BY rowid DESC LIMIT 1',
    )
    .get(artist)
  const start = override?.start || (registered ? today(registered) : '')
  const end = override?.end || endDate(start)
  const days = end ? (Date.parse(end) - Date.parse(day)) / 86400000 : null
  return {
    artist,
    start,
    end,
    active: !!start && day >= start && day < end,
    days,
  }
}
export function editPeriod(db, x) {
  const end = x.end || endDate(x.start)
  for (const d of [x.start, end])
    requireValue(
      /^\d{4}-\d\d-\d\d$/.test(d) &&
        new Date(d).toISOString().slice(0, 10) === d,
    )
  requireValue(
    x.start < end && /^(account|profile):[a-f0-9-]{36,64}$/.test(x.artist),
  )
  db.prepare('INSERT INTO period_changes VALUES(?,?,?,?,?)').run(
    x.artist,
    x.actor,
    Date.now(),
    x.start,
    end,
  )
}
