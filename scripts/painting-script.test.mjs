import test from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import sharp from 'sharp'
import { paintingScript, compose } from '../lib/painting-script.mjs'

test('private scripts match stored work, artist, image, language and version', async () => {
  const db = new DatabaseSync(':memory:')
  const input = {
    id: 'art-1',
    photo: 'photo-1',
    lang: 'ru',
    mode: 'auto',
    script: 'Scene 1',
    narration: 'Hello',
    target: 'script',
    idea: '',
    rev: 0,
  }
  const run = (op, extra = {}, artist = 'a') =>
    paintingScript(
      db,
      async () =>
        Response.json({
          identity: { artist },
          items: [{ id: 'art-1', kind: 'art', photos: ['photo-1'] }],
        }),
      { ...input, op, ...extra },
      (value, status) => status || value,
    )
  assert.equal(await run('approve', { script: '  ' }), 400)
  assert.equal(await run('load', { photo: 'other' }), 404)
  assert.equal((await run('save')).approved, 0)
  assert.equal(await run('approve'), 409)
  assert.equal((await run('approve', { rev: 1 })).approved, 0)
  assert.equal(
    (await run('approve', { rev: 2, target: 'narration' })).approved,
    1,
  )
  assert.equal((await run('load')).script, input.script)
  assert.equal((await run('load', {}, 'b')).script, undefined)
  assert.equal((await run('load', { lang: 'he' })).approved, undefined)
  const updated = await run('save', { rev: 3, script: 'Revised' })
  assert.equal(updated.approved, 0)
  assert.equal(updated.narrationApproved, 1)
  assert.equal(updated.scriptApproved, 0)
  assert.equal(await run('approve', { rev: 4, target: 'both' }), 400)
  assert.equal(
    await run('revise', { rev: 4, targets: [], comment: 'shorter' }),
    400,
  )
  assert.equal(
    await run('revise', { rev: 4, targets: ['script'], comment: ' ' }),
    400,
  )
  db.exec(
    "INSERT INTO painting_scripts VALUES('z','art-1','ru','photo-1','auto','','Old script',1,9)",
  )
  const legacy = await run('load', {}, 'z')
  assert.equal(legacy.script, 'Old script')
  assert.equal(legacy.narration, '')
  assert.equal(legacy.scriptApproved, 1)
  assert.equal(legacy.approved, 0)
  db.close()
})
test('Gemini receives a resized JPEG and only the requested brief', async () => {
  const picture = await sharp({
    create: { width: 1300, height: 650, channels: 3, background: 'pink' },
  })
    .png()
    .toBuffer()
  for (const brief of ['', 'A summer evening']) {
    const answer = await compose(
      picture,
      'he',
      brief,
      'test-key',
      async (url, opts) => {
        assert.equal(new URL(url).hostname, 'generativelanguage.googleapis.com')
        assert.equal(opts.headers['x-goog-api-key'], 'test-key')
        const [{ inlineData }, { text }] = JSON.parse(opts.body).contents[0]
          .parts
        const info = await sharp(
          Buffer.from(inlineData.data, 'base64'),
        ).metadata()
        assert.equal(info.format, 'jpeg')
        assert.equal(info.width, 1024)
        assert.match(text, /Hebrew/)
        assert.equal(text.includes('A summer evening'), !!brief)
        return Response.json({
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      script: 'script',
                      narration: 'hello',
                    }),
                  },
                ],
              },
            },
          ],
        })
      },
    )
    assert.equal(answer.script, 'script')
    assert.equal(answer.narration, 'hello')
  }
})

test('dictation sends mono 16 kHz WAV, validates limits and rejects silence', async () => {
  const { transcribe } = await import('../lib/painting-script.mjs')
  const send = async (_, options) => {
    const [{ inlineData }, { text }] = JSON.parse(options.body).contents[0]
      .parts
    assert.match(text, /Russian/)
    assert.equal(inlineData.mimeType, 'audio/wav')
    const wav = Buffer.from(inlineData.data, 'base64')
    assert.equal(wav.readUInt32LE(24), 16000)
    assert.equal(wav.readUInt16LE(22), 1)
    assert.equal(wav.readUInt32LE(40), 32000)
    return Response.json({
      candidates: [
        {
          finishReason: 'STOP',
          content: { parts: [{ text: wav[44] ? 'hello' : 'NO_SPEECH' }] },
        },
      ],
    })
  }
  for (const size of [0, 8001, 1920002])
    assert.equal(
      (await transcribe(Buffer.alloc(size), 'ru', 'test', send)).error,
      400,
    )
  assert.equal(
    (await transcribe(Buffer.alloc(32000), 'ru', 'test', send)).error,
    422,
  )
  assert.equal(
    (await transcribe(Buffer.alloc(32000, 1), 'ru', 'test', send)).transcript,
    'hello',
  )
})

test('Gemini can replace only requested fields and cannot erase the rest', async () => {
  const img = await sharp({
    create: { width: 8, height: 8, channels: 3, background: 'blue' },
  })
    .png()
    .toBuffer()
  for (const targets of [['script'], ['narration'], ['narration', 'script']]) {
    const result = await compose(
      img,
      'ru',
      '',
      'test',
      async (_, opts) => {
        const { generationConfig, contents } = JSON.parse(opts.body)
        assert.deepEqual(generationConfig.responseSchema.required, targets)
        assert.match(contents[0].parts[1].text, /shorter/)
        return Response.json({
          candidates: [
            {
              finishReason: 'STOP',
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      script: 'new',
                      narration: 'new',
                      approved: 1,
                    }),
                  },
                ],
              },
            },
          ],
        })
      },
      { targets, script: 'old', narration: 'old', comment: 'shorter' },
    )
    assert.deepEqual(Object.keys(result), targets)
  }
})
