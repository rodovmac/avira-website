import {
  ticket,
  setupInbox,
  artistChat,
  siteChat,
  limit,
  digest,
  messageText,
} from './inbox.mjs'
import { randomUUID } from 'node:crypto'
import { whatsappNumber } from './whatsapp-number.mjs'
export function deskChat(db, x, user, artist, route) {
  setupInbox(db)
  db.exec(`CREATE TABLE IF NOT EXISTS desk_threads(id TEXT PRIMARY KEY,card TEXT,artist TEXT,buyer TEXT,kind TEXT,title TEXT,photo TEXT,anon INTEGER,phone TEXT,updated INTEGER,UNIQUE(card,buyer));
 CREATE TABLE IF NOT EXISTS desk_messages(id TEXT PRIMARY KEY,thread TEXT,side TEXT,body TEXT,created INTEGER,unread INTEGER);
 CREATE INDEX IF NOT EXISTS desk_msg ON desk_messages(thread,created);
 CREATE INDEX IF NOT EXISTS desk_owner ON desk_threads(artist,updated);`)
  const buyer = digest(user),
    now = Date.now()
  const address = digest(buyer)
  db.exec(
    'CREATE TABLE IF NOT EXISTS desk_support_seen(guest TEXT PRIMARY KEY,seen INTEGER)',
  )
  if (artist && !route && x.op === 'support') {
    limit(db, 'support:' + buyer, 12, 60000)
    limit(db, 'siteChat', 120, 60000)
    db.exec('BEGIN IMMEDIATE')
    try {
      const { id } = ticket(
        db,
        {
          address,
          body: x.body,
          name: 'Художник AVIRA',
          subject: 'Кабинет художника',
        },
        randomUUID(),
        'site',
      )
      db.prepare('INSERT INTO site_notices(ticket,guest) VALUES(?,?)').run(
        id,
        address,
      )
      db.exec('COMMIT')
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
    return siteChat(db, { key: buyer, op: 'siteRead' })
  }
  if (x.op === 'support') {
    const data = {
      key: buyer,
      id: randomUUID(),
      phone: x.phone,
      body: (route ? '«' + route.card.v.title + '» · ' : '') + x.body,
    }
    return siteChat(db, { ...data, op: 'siteSend' })
  }
  if (x.op === 'supportRead') {
    if (artist)
      db.prepare('INSERT OR REPLACE INTO desk_support_seen VALUES(?,?)').run(
        address,
        now,
      )
    return siteChat(db, { key: buyer, op: 'siteRead' })
  }
  if (x.op === 'threads') {
    const result = db
      .prepare(
        `SELECT t.id,t.card,t.kind,t.title,t.photo,t.anon,t.updated,t.artist=? seller,
 (SELECT count(*) FROM desk_messages WHERE thread=t.id AND unread=1 AND side<>CASE WHEN t.artist=? THEN 'seller' ELSE 'buyer' END) unread
 FROM desk_threads t WHERE t.artist=? OR buyer=? ORDER BY updated DESC LIMIT 200`,
      )
      .all(artist, artist, artist, buyer)
    if (artist) {
      const { n } = db
        .prepare(
          "SELECT count(*) n FROM support_replies r JOIN tickets t ON t.id=r.ticket WHERE t.channel='site' AND t.address=? AND r.created>coalesce((SELECT seen FROM desk_support_seen WHERE guest=?),0)",
        )
        .get(address, address)
      result.unshift({ id: 'admin', unread: n })
    }
    return result
  }
  const find = () =>
    route
      ? db
          .prepare('SELECT * FROM desk_threads WHERE card=? AND buyer=?')
          .get(route.card.id, buyer)
      : db
          .prepare(
            'SELECT * FROM desk_threads WHERE id=? AND (artist=? OR buyer=?)',
          )
          .get(x.thread || '', artist, buyer)
  let thread = find()
  if (!thread && !route) throw Error()
  const seller = !route && thread.artist === artist
  const side = seller ? 'seller' : 'buyer'
  if (x.op === 'send') {
    const body = messageText(x.body, 3000)
    const anon = route?.card.anon || thread?.anon
    if (
      anon &&
      /@|https?:|www\.|wa\.me|(?:\p{Nd}[\s()+.-]*){7}/iu.test(
        body.normalize('NFKC'),
      )
    )
      throw Error()
    limit(db, 'desk:' + buyer, 12, 60000)
    if (!thread && !route) throw Error()
    if (route && route.artist === artist) throw Error()
    const phone = anon ? '' : thread?.phone || whatsappNumber(x.phone)
    if (!anon && !seller && (!phone || (!thread && !x.share))) throw Error()
    const id = thread?.id || randomUUID()
    db.exec('BEGIN IMMEDIATE')
    try {
      if (!thread) {
        const { card } = route
        db.prepare('INSERT INTO desk_threads VALUES(?,?,?,?,?,?,?,?,?,?)').run(
          id,
          card.id,
          route.artist,
          buyer,
          card.kind,
          card.v.title,
          card.photos[0] || '',
          +card.anon,
          phone,
          now,
        )
      }
      if (!seller && route && anon && route.phone) {
        const address =
          whatsappNumber(route.phone) || whatsappNumber('+' + route.phone)
        if (address) {
          limit(db, 'desk-notice:' + route.artist, 12, 60000)
          db.prepare(
            'INSERT INTO artist_notes(id,guest,slug,address,phone,body,created) VALUES(?,?,?,?,?,?,?)',
          ).run(
            digest(randomUUID()),
            buyer,
            'private-' + route.card.id,
            address,
            '',
            'AVIRA · Новое сообщение / הודעה חדשה · https://avira-art.com/?artist=1',
            now,
          )
        }
      }
      if (!seller && route && !anon)
        artistChat(
          db,
          {
            op: 'artistSend',
            key: buyer,
            id: randomUUID(),
            slug: 'desk-' + route.card.id,
            phone,
            share: true,
            body: '«' + route.card.v.title + '» · ' + body,
          },
          route.phone,
        )
      db.prepare('INSERT INTO desk_messages VALUES(?,?,?,?,?,1)').run(
        randomUUID(),
        id,
        side,
        body,
        now,
      )
      db.prepare('UPDATE desk_threads SET updated=? WHERE id=?').run(now, id)
      db.exec('COMMIT')
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
    thread = find()
  }
  if (!thread) return { messages: [] }
  db.prepare(
    'UPDATE desk_messages SET unread=0 WHERE thread=? AND side<>?',
  ).run(thread.id, side)
  return {
    messages: db
      .prepare(
        'SELECT id,body,created,side=? mine FROM desk_messages WHERE thread=? ORDER BY created,rowid',
      )
      .all(side, thread.id),
    ...(seller && !thread.anon ? { phone: thread.phone } : {}),
  }
}
