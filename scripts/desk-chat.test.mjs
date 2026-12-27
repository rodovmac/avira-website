import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { deskChat } from '../lib/desk-chat.mjs'
import { claim, inbox, answer } from '../lib/inbox.mjs'
test('per-card dialogues, read receipts, WhatsApp routing and admin tickets', (t) => {
  const db = new DatabaseSync(':memory:')
  t.after(() => db.close())
  const route = {
    card: {
      id: 'one',
      v: { title: 'House' },
      photos: [],
      kind: 'art',
      anon: true,
    },
    artist: 'secret',
    phone: '972500000000',
  }
  const ask = { op: 'send', body: 'Hello', phone: '+972500000001', share: true }
  const call = (x, user = 'b', a = null, r = null) =>
    deskChat(db, x, user, a, r)
  const chat = call(ask, 'b', null, route)
  assert(!JSON.stringify(chat).includes('secret'))
  const notice = claim(db, true)
  assert.equal(notice.address, '+972500000000')
  assert(!notice.reply.includes(ask.phone) && !notice.reply.includes(ask.body))
  const [, row] = call({ op: 'threads' }, 's', 'secret')
  assert.equal(row.unread, 1)
  assert.throws(() => call({ op: 'read', thread: row.id }, 'other'))
  assert.throws(() =>
    call({ op: 'send', thread: row.id, body: '+972500000000' }, 's', 'secret'),
  )
  call({ op: 'send', thread: row.id, body: 'Hi' }, 's', 'secret')
  assert.equal(call({ op: 'read' }, 'b', null, route).messages.length, 2)
  assert.equal(call({ op: 'threads' }, 's', 'secret')[1].unread, 0)
  route.card.anon = false
  route.card.id = 'two'
  call(ask, 'b', null, route)
  assert.equal(claim(db, true).address, '+972500000000')
  call({ ...ask, op: 'support' }, 'b', null, route)
  assert.equal(inbox(db, { support: true }).tickets.length, 1)
  assert.match(claim(db, true).reply, /House/)
  call({ op: 'support', body: 'Artist question' }, 's', 'secret')
  const item = inbox(db, { support: true }).tickets[0]
  assert.equal(item.channel, 'site')
  assert.match(claim(db, true).reply, /Artist question/)
  answer(db, {
    support: true,
    id: item.id,
    nonce: crypto.randomUUID(),
    actor: 'support',
    draft: 'Yes',
    reply: 'Yes',
    lang: 'en',
  })
  assert.equal(call({ op: 'threads' }, 's', 'secret')[0].unread, 1)
  assert.equal(
    call({ op: 'supportRead' }, 's', 'secret')[0].answers[0].reply,
    'Yes',
  )
  assert.equal(call({ op: 'threads' }, 's', 'secret')[0].unread, 0)
})
