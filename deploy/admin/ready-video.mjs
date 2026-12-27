import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { randomUUID } from 'node:crypto'
import { appendFile, mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import ffmpeg from 'ffmpeg-static'
import { Problem } from './store.mjs'

const run = promisify(execFile)
const max = 100 * 1024 * 1024
function check(ok, status = 400) {
  if (!ok) throw new Problem(status, 'Invalid video')
}
export async function normalizeVideo(input, output, format) {
  const source = [
    '-nostdin',
    '-hide_banner',
    '-nostats',
    '-protocol_whitelist',
    'file',
    '-f',
    format,
    '-threads',
    '1',
    '-i',
    input,
  ]
  const options = {
    windowsHide: true,
    timeout: 180000,
    killSignal: 'SIGKILL',
    maxBuffer: 256 * 1024,
  }
  const probe = await run(
    ffmpeg,
    [...source, '-map', '0:V:0', '-frames:v', '1', '-f', 'null', '-'],
    { ...options, timeout: 15000 },
  )
  const d = probe.stderr.match(/^\s*Duration: (\d+):(\d+):([\d.]+)/m)
  // Browser MediaRecorder can produce streaming WebM without a duration header.
  // The capped transcode and measured output time below still enforce 90 seconds.
  check(
    d
      ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) <= 90
      : format === 'matroska',
    422,
  )
  const { stdout } = await run(
    ffmpeg,
    [
      '-loglevel',
      'error',
      '-xerror',
      ...source,
      '-map',
      '0:V:0',
      '-map',
      '0:a:0?',
      '-map_metadata',
      '-1',
      '-map_metadata:s',
      '-1',
      '-map_chapters',
      '-1',
      '-t',
      '91',
      '-vf',
      "scale=w='min(1280,iw)':h='min(1280,ih)':force_original_aspect_ratio=decrease:force_divisible_by=2,format=yuv420p",
      '-fpsmax',
      '30',
      '-c:v',
      'libx264',
      '-preset',
      'veryfast',
      '-threads',
      '1',
      '-crf',
      '23',
      '-maxrate',
      '5M',
      '-bufsize',
      '10M',
      '-c:a',
      'aac',
      '-ac',
      '2',
      '-b:a',
      '128k',
      '-movflags',
      '+faststart',
      '-progress',
      'pipe:1',
      '-n',
      output,
    ],
    options,
  )
  const time = Number([...stdout.matchAll(/^out_time_us=(\d+)/gm)].at(-1)?.[1])
  check(time > 0 && time <= 90000000, 422)
}
export function createUploads() {
  const sessions = new Map()
  const clear = async (s) => {
    clearTimeout(s.timer)
    if (sessions.get(s.artist) === s) sessions.delete(s.artist)
    await rm(s.dir, { recursive: true, force: true })
  }
  return async (artist, work, form) => {
    const file = form.get('part'),
      token = form.get('token'),
      offset = Number(form.get('offset')),
      size = Number(form.get('size'))
    check(
      file instanceof File &&
        file.size > 0 &&
        file.size <= 4 * 1024 * 1024 &&
        Number.isInteger(size) &&
        size > 0 &&
        size <= max &&
        Number.isInteger(offset) &&
        offset >= 0 &&
        offset + file.size <= size,
    )
    let s = sessions.get(artist)
    if (!offset) {
      if (s) await clear(s)
      check(sessions.size < 10, 429)
      const dir = await mkdtemp(join(tmpdir(), 'avira-ready-'))
      s = {
        artist,
        work,
        size,
        dir,
        input: join(dir, 'source'),
        token: randomUUID(),
        offset: 0,
      }
      sessions.set(artist, s)
    } else
      check(
        s &&
          s.work === work &&
          s.token === token &&
          s.size === size &&
          s.offset === offset,
        409,
      )
    clearTimeout(s.timer)
    try {
      const data = Buffer.from(await file.arrayBuffer())
      if (!offset) {
        s.format =
          data.toString('ascii', 4, 8) === 'ftyp'
            ? 'mov'
            : data.toString('hex', 0, 4) === '1a45dfa3'
              ? 'matroska'
              : ''
        check(s.format)
      }
      await appendFile(s.input, data, { mode: 0o600 })
      s.offset += data.length
      if (s.offset === size) {
        sessions.delete(artist)
        return { input: s.input, format: s.format, dispose: () => clear(s) }
      }
      s.timer = setTimeout(() => clear(s).catch(() => {}), 15 * 60000)
      s.timer.unref()
      return { token: s.token }
    } catch (e) {
      await clear(s)
      throw e
    }
  }
}
