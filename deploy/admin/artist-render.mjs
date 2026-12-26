import sharp from 'sharp'
import { mkdtemp, rm, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import ffmpeg from 'ffmpeg-static'
const requireValue = (ok) => {
  if (!ok) throw Error('Invalid video settings')
}
const screened = (value) =>
  String(value)
    .replace(/[\x00-\x1f]/g, ' ')
    .slice(0, 160)
const run = promisify(execFile)
const formats = { portrait: [540, 960], square: [720, 720], wide: [960, 540] }
export const lengths = [5, 7, 10, 15, 20, 30, 45, 60]
export async function renderClip(images, info, s, tracks = {}) {
  const seconds = +s.seconds
  requireValue(
    lengths.includes(seconds) &&
      (s.format === 'artwork' || Object.hasOwn(formats, s.format)),
  )
  let dimensions = formats[s.format]
  if (s.format === 'artwork') {
    const { width, height } = await sharp(images[0], {
      limitInputPixels: 24000000,
    }).metadata()
    const scale = 960 / Math.max(width, height)
    dimensions = [width, height].map((n) =>
      Math.max(2, 2 * Math.round((n * scale) / 2)),
    )
  }
  const [w, h] = dimensions,
    dir = await mkdtemp(join(tmpdir(), 'avira-'))
  const ff = async (args) =>
    run(ffmpeg, ['-nostdin', '-loglevel', 'error', ...args], {
      cwd: dir,
      windowsHide: true,
      timeout: 160000,
    })
  try {
    const lang = ['ru', 'he', 'ar', 'en'].indexOf(s.lang)
    requireValue(lang >= 0 && images.length)
    const target = [
      'Найдите искусство для своего дома',
      'מצאו אמנות לבית שלכם',
      'اكتشف الفن لمنزلك',
      'Find art for your home',
    ][lang]
    const source = await Promise.all(
      images.map(async (bytes) =>
        sharp(bytes, { limitInputPixels: 24000000 })
          .rotate()
          .resize(2200, 2200, { fit: 'inside', withoutEnlargement: true })
          .png()
          .toBuffer(),
      ),
    )
    const full = s.template === 'full',
      room = s.template === 'room',
      plans = full ? [0] : seconds <= 7 ? [0, 1, 4] : [0, 1, 2, 3, 4]
    const hasCaptions = Boolean(s.captions || s.subtitles)
    const inputs = [],
      filters = []
    for (const [idx, plan] of plans.entries()) {
      const detail = plan === 1 || plan === 2,
        interior = room && (plan === 0 || plan === 4)
      const src = source[(plan === 1 || plan === 2 ? plan : 0) % source.length]
      const rect = await sharp(src)
        .resize(
          Math.round(w * (full || detail ? 1 : interior ? 0.62 : 0.84)),
          Math.round(h * (full || detail ? 1 : interior ? 0.44 : 0.61)),
          {
            fit: detail ? 'cover' : 'inside',
            position: plan === 2 ? 'east' : 'centre',
          },
        )
        .png()
        .toBuffer({ resolveWithObject: true })
      const { width, height } = rect.info,
        x = Math.round((w - width) / 2),
        y = full
          ? Math.round((h - height) / 2)
          : detail
            ? 0
            : Math.round(h * (interior ? 0.35 : 0.39) - height / 2)
      const svg = (body) =>
        Buffer.from(
          `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`,
        )
      const base = svg(
        `<defs><linearGradient id="wall" x2="1" y2=".4"><stop stop-color="#fffaf1"/><stop offset="1" stop-color="#d3c4b2"/></linearGradient></defs><rect width="100%" height="100%" fill="url(#wall)"/>${interior ? `<rect x="10%" y="62%" width="80%" height="22%" rx="22" fill="#8c816c"/><rect x="7%" y="70%" width="86%" height="16%" rx="16" fill="#aba08b"/><rect x="15%" y="64%" width="18%" height="10%" rx="12" fill="#c17c51"/>` : ''}<rect x="${x - 6}" y="${y - 6}" width="${width + 12}" height="${height + 12}" fill="#493727"/>`,
      )
      const background = full
        ? await sharp(src)
            .resize(w, h, { fit: 'cover' })
            .blur(20)
            .modulate({ brightness: 0.55 })
            .png()
            .toBuffer()
        : base
      await sharp(background)
        .composite([{ input: rect.data, left: x, top: y }])
        .png()
        .toFile(join(dir, idx + '.png'))
      const label =
        plan === 4
          ? [
              'AVIRA   ·   avira-art.com',
              target +
                (s.price && info.price != null ? '   ₪' + info.price : ''),
            ]
          : plan === 3 || (seconds <= 7 && plan === 0)
            ? [
                info.title,
                [info.alias, info.size, info.medium]
                  .filter(Boolean)
                  .join(' · '),
              ]
            : []
      const text = label
        .map((v, i) => {
          const str = (plan === 4 ? v : screened(v))
            .replaceAll('&', '&amp;')
            .replaceAll('<', '&lt;')
          return `<text x="50%" y="${hasCaptions ? (i ? 13 : 6) : i ? 91 : 83}%" text-anchor="middle" fill="#fff" font-family="sans-serif" font-size="${Math.min(h * 0.05, 30, (w * 1.32) / Math.max(1, v.length))}">${str}</text>`
        })
        .join('')
      await writeFile(
        join(dir, 't' + idx + '.png'),
        await sharp(
          svg(
            text
              ? (hasCaptions
                  ? '<rect y="0" width="100%" height="16%" fill="#163434"/>'
                  : '<rect y="76%" width="100%" height="24%" fill="#163434"/>') +
                  text
              : '',
          ),
        )
          .png()
          .toBuffer(),
      )
      const frames =
        Math.round(((idx + 1) * seconds * 24) / plans.length) -
        Math.round((idx * seconds * 24) / plans.length)
      inputs.push('-i', idx + '.png', '-i', 't' + idx + '.png')
      if (full) {
        filters.push(
          '[0:v]loop=loop=-1:size=1:start=0,fps=24,trim=end_frame=' +
            frames +
            ',setpts=PTS-STARTPTS,setsar=1,format=yuv420p[v0]',
        )
        continue
      }
      const z = detail ? (s.template === 'detail' ? 1.6 : 1.25) : 1
      filters.push(
        `[${2 * idx}:v]scale=iw*2:ih*2,zoompan=z='${z}+0.065*on/${frames}':x='(iw-iw/zoom)*${detail ? 'on/' + frames : '0.5'}':y='(ih-ih/zoom)/2':d=${frames}:s=${w}x${h}:fps=24[b${idx}];[b${idx}][${2 * idx + 1}:v]overlay=0:0,setsar=1,format=yuv420p[v${idx}]`,
      )
    }
    filters.push(
      plans.map((_, i) => '[v' + i + ']').join('') +
        'concat=n=' +
        plans.length +
        ':v=1:a=0[out]',
    )
    // Only raw mono samples reach FFmpeg. Never interpret an uploaded file as a playlist.
    const mix = []
    for (const name of ['music', 'voice']) {
      const pcm = tracks[name]
      if (!pcm) continue
      const music = name === 'music',
        gain = music ? s.volume : s.voiceVolume
      requireValue(
        pcm.length > 0 &&
          (s.mulaw || pcm.length % 2 === 0) &&
          pcm.length <= 44100 * seconds &&
          gain >= 0 &&
          gain <= 1,
      )
      const index = plans.length * 2 + mix.length
      await writeFile(join(dir, name + '.pcm'), pcm)
      inputs.push(
        '-f',
        s.mulaw ? 'mulaw' : 's16le',
        '-ar',
        '22050',
        '-ac',
        '1',
        '-i',
        name + '.pcm',
      )
      const repeat = music
        ? 'aloop=loop=-1:size=' + pcm.length / 2 + ','
        : 'apad,'
      const fade = music ? Math.min(1, seconds / 5) : 0.04
      filters.push(
        '[' +
          index +
          ':a]' +
          repeat +
          'atrim=duration=' +
          seconds +
          ',asetpts=N/SR/TB,volume=' +
          gain +
          ',afade=out:st=' +
          (seconds - fade) +
          ':d=' +
          fade +
          '[' +
          name +
          ']',
      )
      mix.push('[' + name + ']')
    }
    if (mix.length)
      filters.push(
        mix.join('') +
          'amix=inputs=' +
          mix.length +
          ':normalize=0,alimiter=limit=0.94:level=false:latency=true[mix]',
      )
    // Burn in only explicitly enabled captions. Render as text, never as filter syntax.
    let video = '[out]'
    if (s.captions) {
      const lines = []
      const limit = w > h ? 44 : 26
      for (const word of s.captions.split(/\s+/u)) {
        if (lines.length && lines.at(-1).length + 1 + word.length <= limit)
          lines[lines.length - 1] += ' ' + word
        else {
          const letters = Array.from(word)
          while (letters.length) lines.push(letters.splice(0, limit).join(''))
        }
      }
      const count = Math.ceil(lines.length / 2)
      const font = Math.max(
        1,
        Math.floor(Math.min(h * 0.044, (w * 0.95) / limit)),
      )
      for (let i = 0; i < count; i++) {
        const parts = lines.slice(i * 2, i * 2 + 2)
        const height = Math.ceil(font * (parts.length * 1.2 + 0.45))
        const text = parts
          .map(
            (line, j) =>
              '<text x="50%" y="' +
              font * (1.1 + j * 1.2) +
              '" text-anchor="middle" fill="white" font-family="sans-serif" font-size="' +
              font +
              '">' +
              line.replaceAll('&', '&amp;').replaceAll('<', '&lt;') +
              '</text>',
          )
          .join('')
        const file = 'caption' + i + '.png'
        await sharp(
          Buffer.from(
            '<svg xmlns="http://www.w3.org/2000/svg" width="' +
              w +
              '" height="' +
              height +
              '"><rect width="100%" height="100%" fill="#163434" opacity=".88"/>' +
              text +
              '</svg>',
          ),
        )
          .png()
          .toFile(join(dir, file))
        const index = plans.length * 2 + mix.length + i
        inputs.push('-i', file)
        const next = '[caption' + i + ']'
        filters.push(
          video +
            '[' +
            index +
            ":v]overlay=0:H-h-H*0.025:enable='gte(t," +
            (i * seconds) / count +
            ')*lt(t,' +
            ((i + 1) * seconds) / count +
            ")'" +
            next,
        )
        video = next
      }
    }
    if (s.camera) {
      const { input, format, corner, start, size } = s.camera
      const index =
        plans.length * 2 +
        mix.length +
        inputs.filter((v) => /^caption\d+\.png$/.test(v)).length
      const side = Math.max(2, 2 * Math.round((Math.min(w, h) * size) / 200))
      const left = corner.endsWith('l') ? 'W*0.03' : 'W-w-W*0.03'
      const top = corner.startsWith('t') ? 'H*0.035' : 'H-h-H*0.16'
      inputs.push(
        '-protocol_whitelist',
        'file',
        '-f',
        format,
        '-threads',
        '1',
        '-i',
        input,
      )
      filters.push(
        '[' +
          index +
          ':v:0]setpts=PTS-STARTPTS,scale=' +
          side +
          ':' +
          side +
          ':force_original_aspect_ratio=increase,crop=' +
          side +
          ':' +
          side +
          ',setsar=1,drawbox=0:0:iw:ih:white:2,setpts=PTS+' +
          start +
          '/TB[face]',
      )
      filters.push(
        video +
          '[face]overlay=x=' +
          left +
          ':y=' +
          top +
          ":eof_action=pass:repeatlast=0:enable='gte(t," +
          start +
          ")'[presented]",
      )
      video = '[presented]'
    }
    await ff([
      ...inputs,
      '-filter_complex_threads',
      '1',
      '-filter_complex',
      filters.join(';'),
      '-map',
      video,
      ...(mix.length
        ? ['-map', '[mix]', '-c:a', 'aac', '-ar', '44100', '-b:a', '128k']
        : []),
      '-t',
      String(seconds),
      '-c:v',
      'libx264',
      '-threads',
      '2',
      '-preset',
      'ultrafast',
      '-movflags',
      '+faststart',
      'full.mp4',
    ])
    return await readFile(join(dir, 'full.mp4'))
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}
