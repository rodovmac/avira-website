import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { randomUUID } from 'node:crypto'
import {
  siteChat,
  setupInbox,
  answer,
  claim,
  receipt,
  inbox,
  ticket,
} from '../lib/inbox.mjs'
import { business, whatsappNumber } from '../lib/whatsapp-number.mjs'

test('guest ticket: private history, one business notification and reply to original phone', () => {
  const db = new DatabaseSync(':memory:')
  setupInbox(db)
  const x = {
    op: 'siteSend',
    key: 'a'.repeat(64),
    id: randomUUID(),
    body: 'Question',
    phone: '050 000 0000',
  }
  const phone = '+972500000000'
  assert.equal(whatsappNumber(x.phone), phone)
  for (const invalid of ['', undefined, business, '050', '+972500000000@c.us'])
    assert.throws(() => siteChat(db, { ...x, phone: invalid }))
  assert.equal(siteChat(db, x).length, 1)
  assert.equal(siteChat(db, x).length, 1)
  assert.deepEqual(siteChat(db, { op: 'siteRead', key: 'b'.repeat(64) }), [])
  const [first] = inbox(db, { support: true }).tickets
  assert.equal(first.channel, 'wa')
  const notice = claim(db, true)
  assert.equal(notice.address, business)
  assert.ok(notice.reply.includes(phone) && notice.reply.includes(x.body))
  receipt(db, true, { id: notice.id, ok: true })
  assert.deepEqual(claim(db, true), {})
  siteChat(db, { ...x, id: randomUUID(), phone: '+12025550123' })
  const [second] = inbox(db, { support: true }).tickets
  assert.notEqual(first.thread, second.thread)
  const a = {
    id: first.id,
    support: true,
    nonce: randomUUID(),
    actor: 'test',
    draft: 'ok',
    lang: 'en',
    reply: 'Reply',
  }
  answer(db, a)
  answer(db, a)
  assert.deepEqual(claim(db, false), {})
  const item = claim(db, true)
  assert.equal(item.address, phone)
  assert.equal(item.reply, 'Reply')
  receipt(db, true, { id: item.id, ok: true })
  assert.equal(
    inbox(db, { support: true }).tickets[1].answers[0].status,
    'sent',
  )
  assert.deepEqual(siteChat(db, { ...x, op: 'siteRead' })[0].answers, [])
  ticket(
    db,
    { name: 'WhatsApp', address: phone, subject: 'AVIRA', body: 'Direct' },
    'direct',
    'wa',
  )
  assert.notEqual(inbox(db, { support: true }).tickets[0].thread, first.thread)
  assert.equal(siteChat(db, { ...x, op: 'siteRead' }).length, 2)
  db.close()
})
