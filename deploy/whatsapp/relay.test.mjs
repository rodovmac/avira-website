import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { GET } from '../../app/api/whatsapp/route.ts'
import { createRelay, readConfig, safeText } from './relay.mjs'

const businessNumber = '12025550100'
const first = '12025550101'
const second = '12025550102'
const artist = '12025550103'
const config = readConfig({ businessNumber, buyers: [first, second], artistsByArtwork: { 'ART-4': artist } })
const question = 'Картина ещё доступна?'

function makeMessage(id, sender, body, quotedId = null, type = 'chat') {
  return { id, sender, body, quotedId, type }
}

test('public link contains the business number and artwork code, only for configured cards', async () => {
  process.env.AVIRA_WHATSAPP_NUMBER = businessNumber
  process.env.AVIRA_WHATSAPP_WORKS = '4,xyz,17'
  assert.deepEqual(await GET().json(), { 4: `https://wa.me/${businessNumber}?text=AVIRA%20ART-4%0A` })
  delete process.env.AVIRA_WHATSAPP_NUMBER
  assert.deepEqual(await GET().json(), {})
  delete process.env.AVIRA_WHATSAPP_WORKS
})

test('privacy applies to phrases, contact patterns, links and numbers written in multiple alphabets', () => {
  assert.equal(safeText(question, 'phrases'), question)
  assert.equal(safeText('Какой оттенок у рамы?', 'phrases'), null)
  assert.equal(safeText('Какой оттенок у рамы?', 'screened'), 'Какой оттенок у рамы?')
  for (const sample of ['050–123–4567', '٠٥٠ ١٢٣ ٤٥٦٧', 'me @ example.com', 'example[.]com', 'https://example.com', 'Мой адрес: Явне', 'טלפון: 050', 'عنواني هنا']) {
    assert.equal(safeText(sample, 'screened'), null, sample)
  }
})

test('routing is bound to the recipient, survives a restart and does not duplicate delivery', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'avira-wa-'))
  const path = join(dir, 'routing.sqlite')
  const sent = []
  const send = async (to, body) => { sent.push({to, body}); return `out-${sent.length}` }
  let relay = createRelay({ path, config, send })
  try {
    const req1 = makeMessage('in-1', first, `AVIRA ART-4\n${question}`)
    const req2 = makeMessage('in-2', second, `AVIRA ART-4\n${question}`)
    assert.equal(await relay.handle(req1), 'sent')
    assert.equal(await relay.handle(req2), 'sent')
    assert.equal(await relay.handle(req2), 'duplicate')
    assert.deepEqual(sent, [{to: artist, body: `Avira · ART-4\n${question}`}, {to: artist, body: `Avira · ART-4\n${question}`}])
    relay.close()
    relay = createRelay({ path, config, send })
    assert.equal(await relay.handle(makeMessage('in-3', artist, 'Да.', 'out-2')), 'sent')
    assert.equal(sent.at(-1).to, second)
    assert.equal(await relay.handle(makeMessage('in-4', artist, 'Нет.', 'out-1')), 'sent')
    assert.equal(sent.at(-1).to, first)
    assert.equal(await relay.handle(makeMessage('in-5', first, 'Спасибо!', 'out-3')), 'no-route')
    assert.equal(sent.at(-1).to, first)
    assert.equal(await relay.handle(makeMessage('in-6', first, '050 123 4567', 'out-4')), 'blocked')
    assert.equal(await relay.handle(makeMessage('in-7', artist, '050 123 4567', 'out-1')), 'blocked')
    assert.equal(await relay.handle(makeMessage('in-8', first, question, 'out-4', 'image')), 'blocked')
    assert.equal(await relay.handle(makeMessage('in-9', '12025550104', `AVIRA ART-4\n${question}`)), 'ignored')
    assert.equal(sent.length, 8)
    assert.ok(sent.every(({body}) => ![first, second, artist, '050 123 4567'].some(privateData => body.includes(privateData))))
  } finally {
    relay.close()
    rmSync(dir, { force: true, recursive: true })
  }
})

test('a send failure does not create a reply route or repeat a potentially delivered message', async () => {
  let attempts = 0
  const relay = createRelay({ path: ':memory:', config, send: async () => { attempts++; throw new Error('uncertain transport') } })
  try {
    const request = makeMessage('fail-1', first, `AVIRA ART-4\n${question}`)
    assert.equal(await relay.handle(request), 'unconfirmed')
    assert.equal(await relay.handle(request), 'duplicate')
    assert.equal(attempts, 1)
  } finally { relay.close() }
})
