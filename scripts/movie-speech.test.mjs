import test from 'node:test'
import assert from 'node:assert/strict'
import { speak } from '../lib/movie-speech.mjs'
import { paintingScript } from '../lib/painting-script.mjs'
import { DatabaseSync } from 'node:sqlite'

test('only approved narration may be voiced, even without a screenplay', async () => {
  const db = new DatabaseSync(':memory:')
  const prior = process.env.AVIRA_GEMINI_KEY
  process.env.AVIRA_GEMINI_KEY = 'fixture'
  try {
    const run = (op, rev, target = 'ru') =>
      paintingScript(
        db,
        async () =>
          Response.json({
            identity: { artist: 'a' },
            items: [{ id: 'a', kind: 'art', photos: ['p'] }],
          }),
        {
          id: 'a',
          photo: 'p',
          lang: 'ru',
          mode: 'idea',
          idea: '',
          narration: 'Hello',
          script: '',
          op,
          rev,
          target,
        },
        (v, code) => code || v,
      )
    assert.equal(await run('speech', 0), 409)
    assert.equal((await run('save', 0)).rev, 1)
    assert.equal(await run('speech', 1), 409)
    assert.equal((await run('approve', 1, 'narration')).narrationApproved, 1)
    assert.equal(await run('speech', 1), 409)
    assert.equal(await run('speech', 2, 'fr'), 400)
  } finally {
    if (prior === undefined) delete process.env.AVIRA_GEMINI_KEY
    else process.env.AVIRA_GEMINI_KEY = prior
    db.close()
  }
})
test('only translations need a separate request and each voice is a playable mono WAV', async () => {
  for (const lang of ['ru', 'en', 'he', 'ar']) {
    let calls = 0
    const r = await speak(
      'Good morning',
      'en',
      lang,
      'key',
      async (url, opts) => {
        calls++
        const speech = url.includes('tts')
        if (speech)
          assert.match(
            JSON.parse(opts.body).contents[0].parts[0].text,
            lang === 'en' ? /Good morning/ : /Translated/,
          )
        const part = speech
          ? {
              inlineData: {
                mimeType: 'audio/L16;rate=24000;channels=1',
                data: Buffer.alloc(48000).toString('base64'),
              },
            }
          : { text: 'Translated' }
        return Response.json({
          candidates: [{ finishReason: 'STOP', content: { parts: [part] } }],
        })
      },
    )
    assert.equal(calls, lang === 'en' ? 1 : 2)
    const wav = Buffer.from(await r.arrayBuffer())
    assert.equal(wav.readUInt32LE(24), 24000)
    assert.equal(wav.readUInt32LE(40), 48000)
  }
  await assert.rejects(
    speak(
      'Test',
      'en',
      'en',
      'key',
      async () => new Response('', { status: 429 }),
    ),
    (e) => e === 429,
  )
})
