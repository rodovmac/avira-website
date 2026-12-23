import { renderClip, lengths } from '../lib/studio.mjs'
import { readFile, mkdtemp, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
const dir = await mkdtemp(join(tmpdir(), 'studio-test-'))
try {
  const photos = await Promise.all(
    [4, 5, 6].map((i) => readFile('public/' + i + '.webp')),
  )
  for (const [i, seconds] of lengths.entries()) {
    const t = Date.now()
    const files = await renderClip(
      i % 2 ? photos : photos.slice(1, 2),
      { title: 'Берег солнца', alias: 'Sun', price: 500, size: '80 × 60' },
      {
        seconds,
        lang: ['he', 'en', 'ar', 'ru'][i % 4],
        format: ['portrait', 'wide', 'square'][i % 3],
        template: 'room',
        price: true,
        volume: i % 2,
      },
    )
    for (const [j, file] of files.entries()) {
      const path = join(dir, 'test.mp4')
      await writeFile(path, file)
      const r = execFileSync(
        process.env.AVIRA_FFMPEG || 'ffmpeg',
        ['-v', 'error', '-i', path, '-progress', 'pipe:1', '-f', 'null', '-'],
        { windowsHide: true },
      ).toString()
      assert.equal(
        +[...r.matchAll(/^frame=(\d+)/gm)].at(-1)[1],
        24 * (j ? 5 : seconds),
      )
    }
    console.log(seconds, files[0].length, Date.now() - t)
  }
} finally {
  await rm(dir, { recursive: true, force: true })
}
