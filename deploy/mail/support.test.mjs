import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mailbox, sync } from './support.mjs'
const since = new Date().toISOString()
test('rejects other mailboxes before import', async () => {
  let called = false
  await assert.rejects(
    sync({
      since,
      request: async () => ({ mail: 'other@example.org' }),
      exchange: async () => {
        called = true
      },
    }),
  )
  assert.equal(called, false)
})
test('imports stable keys and does not send by default', async () => {
  const events = []
  const request = async (url) =>
    url.includes('me?')
      ? { mail: mailbox }
      : {
          value: [
            {
              id: 'one',
              from: { emailAddress: { address: 'sender@example.org' } },
              body: { content: 'text' },
            },
          ],
        }
  const exchange = async (x) => events.push(x)
  await sync({ request, exchange, since })
  await sync({ request, exchange, since })
  assert.equal(events[0].id, events[2].id)
  assert.equal(events[0].body, 'text')
  assert(!events.some((x) => x.op === 'outbox'))
})
test('only acknowledges successful submission for the queued recipient', async () => {
  for (const fail of [false, true]) {
    const events = []
    const request = async (url, body) => {
      if (url.includes('me?')) return { mail: mailbox }
      if (!body) return { value: [] }
      assert.equal(
        body.message.toRecipients[0].emailAddress.address,
        'sender@example.org',
      )
      if (fail) throw Error('test')
    }
    const exchange = async (x) => {
      events.push(x)
      if (x.op === 'outbox')
        return { id: 'test', address: 'sender@example.org', reply: 'reply' }
    }
    const done = sync({ request, exchange, since, allowSend: true })
    if (fail) await assert.rejects(done)
    else await done
    assert.equal(events.at(-1).ok, !fail)
  }
})
