import { spawn } from 'node:child_process'
import { DatabaseSync } from 'node:sqlite'
import { mkdtemp, readFile, rm, mkdir, writeFile } from 'node:fs/promises'
import { randomUUID } from 'node:crypto'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { once } from 'node:events'
import assert from 'node:assert/strict'
import {
  digest,
  token,
  migrate,
  endDate,
  period,
  today,
  screened,
} from '../lib/launch.mjs'
import { price } from '../lib/pricing.mjs'
import sharp from 'sharp'
import { setTimeout as wait } from 'node:timers/promises'
const dir = await mkdtemp(join(tmpdir(), 'av-test-')),
  db = migrate(new DatabaseSync(join(dir, 'avira.sqlite')))
const issuer = 'https://example.invalid',
  origin = 'https://avira.invalid',
  admin = token(),
  bridge = token(),
  mail = token(),
  users = ['buyer', 'artist', 'other', 'client'],
  cookies = {}
db.exec(await readFile('drizzle/0000_old_sue_storm.sql', 'utf8'))
db.exec(
  'CREATE TABLE avira_session(token_hash TEXT PRIMARY KEY,issuer TEXT,subject TEXT,expires INTEGER)',
)
const owner = (u) => digest(JSON.stringify([issuer, u]))
for (const u of users) {
  const t = token().slice(0, 43)
  cookies[u] = '__Host-avira-session=' + t
  db.prepare('INSERT INTO avira_session VALUES(?,?,?,?)').run(
    digest(t),
    issuer,
    u,
    Date.now() + 300000,
  )
}
const port = 32000 + Math.floor(Math.random() * 10000),
  base = 'http://127.0.0.1:' + port + '/api/launch'
const proc = spawn(
  process.execPath,
  [
    'node_modules/next/dist/bin/next',
    'start',
    '-H',
    '127.0.0.1',
    '-p',
    String(port),
  ],
  {
    env: {
      ...process.env,
      AVIRA_OIDC_ISSUER: issuer,
      AVIRA_OIDC_ALLOWED_SUBJECTS: JSON.stringify(users),
      AVIRA_DATA_DIR: dir,
      AVIRA_PUBLIC_ORIGIN: origin,
      AVIRA_ADMIN_BRIDGE: admin,
      AVIRA_WA_BRIDGE: bridge,
      AVIRA_MAIL_BRIDGE: mail,
    },
    windowsHide: true,
    stdio: 'inherit',
  },
)
let business = '+12025550100'
async function request(u, data, q = '', status = 200) {
  const r = await fetch(base + q, {
    method: data ? 'POST' : 'GET',
    headers: {
      origin,
      'x-avira': '1',
      cookie: cookies[u] || '',
      ...(u === bridge ? { 'x-avira-business': business } : {}),
      authorization:
        u === admin || u === bridge || u === mail ? 'Bearer ' + u : '',
      ...(data instanceof FormData
        ? {}
        : Buffer.isBuffer(data)
          ? { 'content-type': 'image/jpeg', 'x-room': q.slice(1) }
          : { 'content-type': 'application/json' }),
    },
    body: data
      ? data instanceof FormData || Buffer.isBuffer(data)
        ? data
        : JSON.stringify(data)
      : undefined,
  })
  assert.equal(r.status, status, (data?.op || 'read') + ' ' + r.status)
  return r.headers.get('content-type').startsWith('application/json')
    ? r.json()
    : Buffer.from(await r.arrayBuffer())
}
try {
  for (let i = 0; i < 80; i++) {
    if (proc.exitCode !== null) throw Error('server')
    if (
      await fetch(base)
        .then((r) => r.ok)
        .catch(() => false)
    )
      break
    await wait(200)
  }
  for (const threshold of [50000, 150000, 300000])
    for (const step of [-1, 0, 1])
      assert.equal(price(threshold + step), (threshold + step) / 100)
  assert.equal(endDate('2027-11-30'), '2028-02-29')
  assert.equal(endDate('2026-01-31'), '2026-04-30')
  assert.equal(screened('500 ₪ · 120 × 70'), '500 ₪ · 120 × 70')
  for (const s of [
    '+1 202-555-0100',
    '@contact',
    'https://wa.me',
    '050–123–4567',
    'example[.]com',
  ])
    assert.throws(() => screened(s))
  const guest = await request('')
  assert.equal(guest.email, 'avira-art@outlook.com')
  assert.equal(guest.wa, '+972552988733')
  await request(bridge, { op: 'heartbeat' }, '', 400)
  assert.equal(
    (await request('artist', { op: 'phone', phone: '+12025550101' })).challenge,
    undefined,
  )
  assert.equal((await request('')).online, false)
  business = guest.wa
  await request(bridge, { op: 'heartbeat' })
  assert.equal((await request('')).online, true)
  console.log('support contacts and mismatched bridge checks passed')
  const ticket = {
    op: 'ticket',
    name: 'Test',
    address: 'test@example.invalid',
    id: token(),
    subject: 'Test',
    body: 'Test',
  }
  assert.deepEqual(await request('', ticket), await request('', ticket))
  await request('', { op: 'config' }, '', 401)
  assert.equal(
    (await request(admin, { op: 'dashboard', support: true })).tickets.length,
    1,
  )
  const key = digest(token())
  const guestMessage = { op: 'siteSend', key, id: randomUUID(), body: 'שלום' }
  const [site] = await request('', guestMessage)
  assert.equal((await request('', guestMessage)).length, 1)
  assert.deepEqual(
    await request('', { op: 'siteRead', key: digest(token()) }),
    [],
  )
  await request(admin, { op: 'inbox', support: false }, '', 400)
  const reply = {
    op: 'reply',
    support: true,
    actor: 'test',
    draft: 'Привет',
    lang: 'he',
    reply: 'שלום',
    nonce: randomUUID(),
    id: site.id,
  }
  await request(admin, reply)
  await request(admin, reply)
  const thread = await request('', { op: 'siteRead', key })
  assert.equal(thread[0].answers.length, 1)
  assert.equal(thread[0].answers[0].reply, 'שלום')
  assert(!JSON.stringify(thread).includes('Привет'))
  await request(mail, { ...ticket, id: 'mail1', op: 'incoming' })
  await request(bridge, {
    op: 'inbound',
    id: 'wa1',
    sender: '+12025550104',
    type: 'chat',
    body: 'שלום',
  })
  const { tickets } = await request(admin, { op: 'inbox', support: true })
  for (const channel of ['wa', 'email']) {
    const row = tickets.find((r) => r.channel === channel)
    assert(!row.address)
    await request(admin, { ...reply, id: row.id, address: 'spoof@example.org' })
  }
  for (const service of [mail, bridge]) {
    const item = await request(service, { op: 'outbox' })
    assert.equal(
      item.address,
      service === mail ? ticket.address : '+12025550104',
    )
    assert.equal(item.reply, 'שלום')
    assert.deepEqual(await request(service, { op: 'outbox' }), {})
    await request(service, {
      op: 'receipt',
      ok: true,
      id: item.id,
      external: 'receipt1',
    })
  }
  await request(bridge, {
    op: 'inbound',
    id: 'wa2',
    sender: '+12025550104',
    quotedId: 'receipt1',
    type: 'chat',
    body: 'תודה',
  })
  assert.equal(
    (await request(admin, { op: 'inbox', support: true })).tickets.filter(
      (r) => r.channel === 'wa',
    ).length,
    2,
  )
  const threadRows = (
    await request(admin, { op: 'inbox', support: true })
  ).tickets.filter((r) => r.channel === 'wa')
  assert.equal(threadRows[0].thread, threadRows[1].thread)
  db.prepare('DELETE FROM tickets WHERE id=?').run(site.id)
  assert.equal(
    db
      .prepare('SELECT count(*) n FROM support_replies WHERE ticket=?')
      .get(site.id).n,
    0,
  )
  console.log(
    'Inbox isolation, duplicate suppression, guest privacy and channel routing passed',
  )
  const photo = await sharp('public/4.webp').withMetadata().jpeg().toBuffer()
  const first = await request('', { op: 'room' }),
    room = await request('', { op: 'room', reader: first.reader })
  await request('', photo, '?' + first.key, 400)
  await request('', photo, '?' + room.key)
  await request('', photo, '?' + room.key, 400)
  await request('', { op: 'poll', reader: room.key }, '', 400)
  const image = await request('', { op: 'poll', reader: room.reader })
  assert.equal((await sharp(image).metadata()).exif, undefined)
  await request('', { op: 'received', reader: room.reader })
  assert.equal(db.prepare('SELECT COUNT(*) n FROM rooms').get().n, 0)
  console.log('dates, privacy, ticket and QR checks passed')
  await request('client', { op: 'phone', phone: '+12025550109' })
  await request('client', { op: 'callback' })
  const pending = (await request('client')).callback
  assert(pending.id)
  assert.equal((await request(admin, { op: 'dashboard' })).calls.length, 0)
  await request(admin, { op: 'startCall', id: pending.id }, '', 400)
  const call = await request(admin, {
    op: 'startCall',
    actor: 'test',
    phones: true,
    id: pending.id,
  })
  assert.equal(call.phone, '+12025550109')
  await request(
    'artist',
    { op: 'confirmCall', id: pending.id, pin: call.pin },
    '',
    400,
  )
  await request(
    'client',
    { op: 'confirmCall', id: pending.id, pin: '000000' },
    '',
    400,
  )
  await request('client', { op: 'confirmCall', id: pending.id, pin: call.pin })
  await request(
    'client',
    { op: 'confirmCall', id: pending.id, pin: call.pin },
    '',
    400,
  )
  const checked = (await request('client')).mobile
  assert(checked.verified && !checked.reachable)
  assert(
    !JSON.stringify(db.prepare('SELECT * FROM phone_audit').all()).includes(
      call.phone,
    ),
  )
  console.log(
    'callback permissions, identity, invalid code, single use and site-only status passed',
  )
  const phones = {}
  for (const [i, u] of users.entries()) {
    const sender = (phones[u] = '+1202555010' + i)
    const { challenge } = await request(u, { op: 'phone', phone: sender })
    if (u === 'artist' || u === 'other')
      await request(u, { op: 'registerArtist' })
    const event = { type: 'chat', body: 'AVIRA VERIFY ' + challenge, sender }
    assert.deepEqual(
      await request(bridge, { ...event, id: token(), sender: '+12025550109' }),
      {},
    )
    const result = await request(bridge, { ...event, id: token() })
    assert.equal(result.check, true)
    await request(bridge, { ...result, op: 'ack', external: token() })
    assert.deepEqual(await request(bridge, { ...event, id: token() }), {})
    assert.equal((await request(u)).mobile.reachable, 1)
  }
  const id = randomUUID(),
    a = { title: 'Ocean', price: '500', size: '60 × 80' }
  db.prepare('INSERT INTO records VALUES(?,?,?,?,?)').run(
    id,
    owner('artist'),
    'listing',
    JSON.stringify([a]),
    Date.now(),
  )
  const folder = join(dir, 'private-media', owner('artist'))
  await mkdir(folder, { recursive: true })
  await writeFile(join(folder, id + '.jpg'), photo)
  assert.equal(today(Date.parse('2026-12-31T22:15:00Z')), '2027-01-01')
  const benefit = (await request('artist')).benefit
  assert(benefit.active)
  const other = (await request('other')).benefit
  await request('artist', { op: 'registerArtist' })
  assert.deepEqual((await request('artist')).benefit, benefit)
  await request(admin, {
    op: 'period',
    actor: 'test',
    artist: benefit.artist,
    start: '2025-01-31',
  })
  const expired = (await request('artist')).benefit
  assert.equal(expired.end, '2025-04-30')
  assert(!expired.active)
  assert(period(db, benefit.artist, 0, '2025-04-29').active)
  assert(!period(db, benefit.artist, 0, '2025-04-30').active)
  assert.deepEqual((await request('other')).benefit, other)
  console.log(
    'individual periods, Jerusalem date, repeat registration and isolation passed',
  )
  // A private work need not be published before previewing its ad.
  const audioForm = (voiceSize = 44100) => {
    const form = new FormData()
    form.set(
      'options',
      JSON.stringify({
        op: 'render',
        id,
        seconds: 60,
        format: 'portrait',
        template: 'room',
        lang: 'ru',
        volume: 0.3,
        voiceVolume: 1,
        captions:
          'Солнечный берег. Свет на воде и цвет скал меняются в течение дня.',
      }),
    )
    form.set('music', new Blob([new Uint8Array(22050)]))
    form.set('voice', new Blob([new Uint8Array(voiceSize)]))
    return form
  }
  await request('other', audioForm(), '', 400)
  await request('artist', audioForm(101), '', 400)
  const ad = await request('artist', audioForm())
  const query = '?id=' + ad.id
  await request('other', null, query, 400)
  await request('', null, query, 400)
  for (const suffix of ['', '&preview=1']) {
    const video = await request('artist', null, query + suffix)
    assert(video.includes(Buffer.from('mp4a')))
    const offset = video.indexOf(Buffer.from('mvhd'))
    assert(offset > 0)
    assert.equal(
      video.readUInt32BE(offset + 20) / video.readUInt32BE(offset + 16),
      60,
    )
  }
  assert.deepEqual(ad, await request('artist', audioForm()))
  console.log('60 second private draft, sound, preview and reuse passed')
  await request('artist', { op: 'publish', id, alias: 'Art' })
  await request('buyer', { op: 'connect', id }, '', 400)
  await request(admin, { op: 'review', id, state: 'approved' })
  const pub = await request('')
  assert.equal(pub.objects[0].price, 500)
  assert.equal(pub.objects[0].width, 60)
  assert(!JSON.stringify(pub).includes(phones.artist))
  const r = await request('buyer', { op: 'connect', id }),
    r2 = await request('other', { op: 'connect', id })
  assert.notEqual(r.code, r2.code)
  await request('buyer', {
    op: 'send',
    id: token(),
    text: 'Test',
    code: r.code,
  })
  await request('other', { op: 'flag', code: r.code }, '', 400)
  await request('buyer', { op: 'flag', code: r.code })
  assert.equal((await request('buyer')).threads[0].held, 1)
  await request(admin, {
    op: 'dispute',
    kind: 'chat',
    actor: 'test',
    support: true,
    id: r.code,
    open: false,
  })
  assert.equal((await request('buyer')).threads[0].held, 0)
  await request('other', { op: 'read', code: r.code }, '', 400)
  const event = {
    id: token(),
    sender: phones.buyer,
    type: 'chat',
    body: 'AVIRA ' + r.code + '\n500 ₪?',
  }
  const sent = await request(bridge, event)
  assert.equal(sent.number, phones.artist)
  assert.deepEqual(await request(bridge, event), {})
  await request(bridge, { op: 'ack', id: sent.id, external: 'test-msg' })
  assert.equal(
    (
      await request(bridge, {
        sender: phones.artist,
        id: token(),
        quotedId: 'test-msg',
        type: 'chat',
        body: 'Yes',
      })
    ).number,
    phones.buyer,
  )
  await request('buyer', { op: 'phone', phone: '+12025550108' })
  await request(bridge, { ...event, id: token() }, '', 200).then((r) =>
    assert(!r.id),
  )
  console.log('OTP, phone change, isolation, reply and duplicate checks passed')
  const opts = {
    op: 'render',
    id,
    lang: 'he',
    format: 'portrait',
    template: 'room',
    seconds: 5,
    volume: 0.5,
    price: true,
  }
  const clip = await request('artist', opts)
  assert.deepEqual(clip, await request('artist', opts))
  const q = '?id=' + clip.id
  await request('other', null, q, 400)
  await request('artist', { op: 'submit', id: clip.id })
  await request('', null, q, 400)
  await request(admin, {
    op: 'review',
    video: true,
    id: clip.id,
    state: 'approved',
  })
  assert((await request('', null, q)).length > 5000)
  db.prepare('UPDATE objects SET price=501').run()
  await request('', null, q, 400)
  await request('artist', { op: 'hide', id })
  assert.equal((await request('')).objects.length, 0)
  console.log('clip privacy, moderation, price and withdrawal passed')
} finally {
  if (proc.exitCode === null) {
    const ended = once(proc, 'exit')
    proc.kill()
    await ended
  }
  db.close()
  await rm(dir, { recursive: true, force: true, maxRetries: 4 })
}
