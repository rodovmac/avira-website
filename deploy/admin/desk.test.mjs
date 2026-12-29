import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'
import { mkdtemp, rm, readFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import sharp from 'sharp'
import { execFileSync } from 'node:child_process'
import ffmpeg from 'ffmpeg-static'
import { createDesk, translated } from './desk.mjs'
import { langs, translatable } from './desk-fields.mjs'
test('manual translations survive automatic updates', async () => {
  const d = {
    src: 'ru',
    v: { title: 'Дом', description: 'Пример', phone: '12345678' },
    tr: { he: { title: 'בית' } },
  }
  const result = await translated(d, async ({ text, to }) => ({
    text: text.replace('Дом', 'House').replace('Пример', to),
  }))
  assert.equal(result.tr.he.title, 'בית')
  assert.equal(result.tr.en.title, 'House')
  assert.equal(result.tr.ar.description, 'ar')
  assert(!result.tr.en.phone)
})
test('workspace ownership, media, all listing types, privacy and review', async (t) => {
  const root = await mkdtemp(join(tmpdir(), 'desk-test-'))
  process.env.NODE_ENV = 'test'
  process.env.AVIRA_ADMIN_STATE = root
  process.env.AVIRA_ADMIN_BRIDGE = randomBytes(32).toString('hex')
  const { server, store } = await import('./server.mjs')
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  t.after(async () => {
    await new Promise((r) => server.close(r))
    store.close()
    await rm(root, { recursive: true, force: true, maxRetries: 3 })
  })
  const base = 'http://127.0.0.1:' + server.address().port + '/internal/desk'
  const desk = createDesk({ store, state: root })
  async function call(data, owner = 'a', query = '') {
    const body = new FormData()
    for (const [k, v] of Object.entries(data || {})) body.append(k, v)
    return fetch(base + query, {
      headers: {
        authorization: 'Bearer ' + process.env.AVIRA_ADMIN_BRIDGE,
        ...(owner ? { 'x-owner': owner.repeat(64) } : {}),
      },
      ...(data ? { method: 'POST', body } : {}),
    })
  }
  const a = store.addArtist(
    {
      name: 'Secret Painter',
      phone: '972500000000',
      mode: 'named',
      bio: 'Private bio',
    },
    'test',
    'a'.repeat(64),
  )
  store.addArtist(
    { name: 'Other User', phone: '972500000002', mode: 'named', bio: '' },
    'test',
    'b'.repeat(64),
  )
  store.updateArtist(a.id, { version: 1, status: 'active' }, 'test')
  const image = await sharp({
    create: { width: 320, height: 240, channels: 3, background: 'blue' },
  })
    .jpeg()
    .toBuffer()
  const photo = async () =>
    (await (await call({ op: 'image', file: new Blob([image]) })).json()).file
  const f = await photo(),
    second = await photo()
  assert(f && second)
  assert.equal((await call(null, 'b', '?file=' + f)).status, 404)
  const path = join(root, 'test.mp4')
  execFileSync(ffmpeg, [
    '-loglevel',
    'error',
    '-f',
    'lavfi',
    '-i',
    'color=s=320x240:d=1',
    '-c:v',
    'libx264',
    path,
  ])
  const part = new Blob([await readFile(path)])
  const { file: video } = await (
    await call({ op: 'video', id: 'test', part, offset: 0, size: part.size })
  ).json()
  assert(video)
  const save = (data, op = 'submit', who = 'a') =>
    call({ op, data: JSON.stringify(data), id: data.id || '' }, who)
  for (const kind of ['profile', 'art', 'resale', 'project']) {
    const v =
      kind === 'profile'
        ? {
            first: 'Secret',
            alias: 'Do not publish',
            last: 'Painter',
            phone: '972500000000',
            bio: 'Example',
          }
        : {
            title: 'House',
            author: kind === 'resale' ? 'Known' : 'Secret Painter',
            description: 'Sea',
            price: '950',
            currency: 'ILS',
            ready: 'Today',
            duration: '5 days',
            pickup: true,
            israel: true,
          }
    const tr = Object.fromEntries(
      langs
        .slice(1)
        .map((lang) => [
          lang,
          Object.fromEntries(
            Object.entries(v).filter(([k]) => translatable(k)),
          ),
        ]),
    )
    const d = {
      kind,
      v,
      ...(kind === 'profile'
        ? { portfolio: [second], spoken: ['he', 'ru'] }
        : {}),
      photos: kind === 'project' ? [] : kind === 'profile' ? [f] : [second, f],
      video,
      ...(kind==='art'?{videos:{ru:video,he:video}}:{}),
      anon: ['resale', 'project'].includes(kind),
      src: 'ru',
      state: 'sale',
      rights: true,
      tr,
    }
    if (kind === 'profile') {
      assert.equal((await save({ ...d, spoken: ['zzz'] }, 'draft')).status, 400)
      assert.equal(
        (await save({ ...d, portfolio: [video] }, 'draft')).status,
        400,
      )
    }
    if (d.anon) assert.equal((await save(d, 'draft')).status, 400)
    const r = await save({ ...d, anon: false }, 'draft')
    assert.equal(r.status, 200)
    const draft = await r.json()
    if (kind === 'profile') assert.equal(draft.v.alias, undefined)
    if (d.anon) {
      // Model a legacy anonymous draft without creating one through the API.
      store.db
        .prepare(
          "UPDATE desk SET payload=json_set(payload,'$.anon',json('true')) WHERE id=?",
        )
        .run(draft.id)
      assert.equal((await save(draft, 'draft')).status, 400)
      draft.anon = true
    }
    assert.equal(
      (await save({ ...draft, rights: true }, 'submit', 'b')).status,
      409,
    )
    const sent = await save({ ...draft, rights: true })
    assert.equal(sent.status, 200)
    const row = await sent.json()
    assert.equal((await save(draft, 'hide')).status, 409)
    assert.equal(
      (await call(null, '', '?card=' + row.publicId + '&file=0')).status,
      404,
    )
    desk.review({ ...row, status: 'approved' }, 'moderator')
    assert.equal(
      (await call(null, '', '?card=' + row.publicId + '&file=0')).status,
      200,
    )
    if (kind === 'profile') {
      const current = { ...row, revision: row.revision + 1 }
      const saved = await save(
        { ...current, spoken: ['ar'], portfolio: [] },
        'draft',
      )
      assert.equal(saved.status, 200)
      const next = await saved.json()
      assert.equal(next.status, 'approved')
      assert.equal(next.editVersion, 1)
      assert.equal((await save(current, 'draft')).status, 409)
      const mine = (await (await call(null, 'a')).json()).items.find(
        (x) => x.id === row.id,
      )
      assert.deepEqual(mine.spoken, ['ar'])
      assert.deepEqual(mine.portfolio, [])
      assert.equal((await save(mine, 'draft', 'b')).status, 409)
      const profile = desk.profile(a.id, 'en')
      assert.equal(profile.v.languages, 'Hebrew, Russian')
      assert.equal(desk.profile(a.id, 'he').v.languages, 'עברית, רוסית')
      assert.equal(profile.portfolio.length, 1)
      const directory = await fetch(
        base.replace('/desk', '/catalog?profiles=1&lang=en'),
        {
          headers: {
            authorization: 'Bearer ' + process.env.AVIRA_ADMIN_BRIDGE,
          },
        },
      )
      assert.equal(directory.status, 200)
      const artists = await directory.json()
      const entry = artists.find((x) => x.slug === a.id)
      assert.deepEqual(entry.photos, profile.photos)
      assert.deepEqual(entry.portfolio, profile.portfolio)
      assert.equal(entry.video, profile.video)
      assert.equal(entry.bio, profile.v.bio)
      assert(!JSON.stringify(entry).includes('Do not publish'))
      assert(!JSON.stringify(entry).includes(a.phone))
      assert(!profile.portfolio[0].includes(second))
      assert.equal(
        (
          await call(
            null,
            '',
            new URL(profile.portfolio[0], 'https://example.org').search,
          )
        ).status,
        200,
      )
      const resubmit = await save({
        ...mine,
        spoken: ['he', 'ru'],
        portfolio: [second],
        rights: true,
      })
      assert.equal(resubmit.status, 200)
      const pending = await resubmit.json()
      assert.equal(pending.status, 'pending')
      assert.equal(pending.editVersion, undefined)
      desk.review({ ...pending, status: 'approved' }, 'moderator')
      continue
    }
    for (const lang of langs) {
      const item = desk.catalog(lang).find((w) => w.id === row.publicId)
      assert.equal(item.video, lang==='ru' || (kind==='art' && lang==='he'))
      const raw = JSON.stringify(item)
      assert(
        !raw.includes('972500000000') &&
          !raw.includes(f) &&
          !raw.includes(video),
      )
      if (d.anon) {
        assert(
          !raw.includes('Secret') && !raw.includes(a.id) && !item.card.profile,
        )
        if (kind === 'resale') assert.equal(item.artist, 'Known')
      } else assert(item.card.profile)
    }
    assert.equal(
      (await save({ ...row, revision: row.revision + 1 }, 'hide')).status,
      200,
    )
    assert.equal(
      (await call(null, '', '?card=' + row.publicId + '&file=0')).status,
      404,
    )
    assert.equal(
      (await save({ ...row, revision: row.revision + 2 }, 'delete')).status,
      200,
    )
  }

  const work = store.addMedia(
    {
      artist_id: a.id,
      kind: 'artwork_photo',
      title: 'Встреча',
      artwork_code: 'ART-12',
      description: '25Ч35 · масло · ₪2000 · Жанровая сцена',
      file_key: '11111111-1111-1111-1111-111111111111.jpg',
      mime: 'image/jpeg',
    },
    'test',
  )
  store.review(
    work.id,
    {
      status: 'approved',
      version: 1,
      rightsChecked: true,
      contentChecked: true,
    },
    'test',
  )
  const open = { op: 'openPainting', id: work.id }
  assert.equal((await call(open, 'b')).status, 404)
  const draft = await (await call(open)).json()
  assert.equal(draft.v.height, '25')
  assert.equal(draft.v.width, '35')
  assert.equal(draft.v.price, '2000')
  assert.equal(draft.v.description, 'Жанровая сцена')
  assert.equal(draft.v.technique, 'масло')
  assert.equal(draft.photos[0], work.id)
  assert.equal((await call(null, 'b', '?file=' + work.id)).status, 404)
  draft.v.style = 'Реализм'
  const saved = await (await save(draft, 'draft')).json()
  assert.equal((await (await call(open)).json()).v.style, 'Реализм')
  assert(!(await (await call(null)).json()).items.some((x) => x.id === work.id))
  assert.equal((await save(draft, 'draft')).status, 409)
  saved.v.ready = 'Сразу'
  saved.v.pickup = true
  saved.tr = Object.fromEntries(
    ['he', 'ar', 'en'].map((l) => [l, { ...saved.v }]),
  )
  const pending = await (await save({ ...saved, rights: true })).json()
  assert.equal(pending.status, 'pending')
  desk.review({ ...pending, status: 'approved' }, 'test')
  const items = await (
    await fetch(base.replace('/desk', '/catalog?lang=ru'), {
      headers: { authorization: 'Bearer ' + process.env.AVIRA_ADMIN_BRIDGE },
    })
  ).json()
  assert.equal(items.filter((x) => x.id === work.id).length, 1)
  assert.equal(items.find((x) => x.id === work.id).card.v.style, 'Реализм')
  store.review(
    work.id,
    {
      status: 'unpublished',
      version: 2,
      reason: 'removed',
      removeArtwork: true,
    },
    'test',
  )
  assert.equal((await call(open)).status, 404)
  assert(!desk.catalog('ru').some((x) => x.id === work.id))
})
