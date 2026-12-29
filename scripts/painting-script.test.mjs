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
  assert.equal((await run('approve', { rev: 1 })).approved, 1)
  assert.equal((await run('load')).script, input.script)
  assert.equal((await run('load', {}, 'b')).script, undefined)
  assert.equal((await run('load', { lang: 'he' })).approved, undefined)
  assert.equal((await run('save', { rev: 2, script: 'Revised' })).approved, 0)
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
            { finishReason: 'STOP', content: { parts: [{ text: 'script' }] } },
          ],
        })
      },
    )
    assert.equal(answer.script, 'script')
  }
})
