import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtemp, rm, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import ffmpeg from 'ffmpeg-static'
import { normalizeVideo } from './ready-video.mjs'
test('finished video with sound accepts 90 seconds and rejects longer media', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'avira-duration-'))
  try {
    for (const seconds of [90, 91]) {
      const file = join(dir, seconds + '.mp4'),
        out = join(dir, seconds + '-ready.mp4')
      execFileSync(
        ffmpeg,
        [
          '-loglevel',
          'error',
          '-f',
          'lavfi',
          '-i',
          'color=green:s=64x64:r=2',
          '-f',
          'lavfi',
          '-i',
          'anullsrc=r=48000:cl=stereo',
          '-t',
          String(seconds),
          '-c:v',
          'libx264',
          '-c:a',
          'aac',
          file,
        ],
        { windowsHide: true },
      )
      if (seconds > 90)
        await assert.rejects(
          normalizeVideo(file, out, 'mov'),
          (e) => e.status === 422,
        )
      else {
        await normalizeVideo(file, out, 'mov')
        assert.ok((await readFile(out)).includes('mp4a'))
      }
    }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
