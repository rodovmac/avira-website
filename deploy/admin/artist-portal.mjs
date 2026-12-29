import { videoSlots } from './video-slots.mjs'
import { createUploads, normalizeVideo } from './ready-video.mjs'
import { createConnection } from 'node:net'
import { localize, locales } from './catalog-languages.mjs'
import { translate } from './translate.mjs'
import { randomUUID } from 'node:crypto'
import { readFile, writeFile, rm } from 'node:fs/promises'
import { copyFile } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { Problem, clean } from './store.mjs'
import { renderClip, lengths } from './artist-render.mjs'

const langs = ['he', 'ru', 'ar', 'en']
function speak(text) {
  return new Promise((resolve, reject) => {
    const sock = createConnection('/run/avira-voice.sock')
    const chunks = []
    let bytes = 0
    sock.on('error', reject)
    sock.setTimeout(55000, () => sock.destroy(Error('timeout')))
    sock.on('data', (chunk) => {
      bytes += chunk.length
      if (bytes > 6000000) sock.destroy(Error('length'))
      else chunks.push(chunk)
    })
    sock.on('end', () => {
      const wav = Buffer.concat(chunks)
      if (wav.length < 1000 || wav.toString('ascii', 0, 4) !== 'RIFF')
        reject(Error('audio'))
      else resolve(wav.toString('base64'))
    })
    sock.end(text.replace(/\s+/gu, ' ').trim() + '\n')
  })
}
function check(ok, status = 400) {
  if (!ok) throw new Problem(status, 'Invalid request')
}
export function createPortal({ store, state, stream, body, json }) {
  const db = store.db,
    jobs = new Map()
  const path = (k) => join(state, 'media', k)
  db.exec(
    'CREATE TABLE IF NOT EXISTS clip_versions(id TEXT PRIMARY KEY, clip TEXT NOT NULL REFERENCES artist_clips(id) ON DELETE CASCADE, lang TEXT NOT NULL, file_key TEXT NOT NULL, UNIQUE(clip,lang))',
  )
  db.exec(
    'CREATE TABLE IF NOT EXISTS clip_subtitles(clip TEXT PRIMARY KEY REFERENCES artist_clips(id) ON DELETE CASCADE, subtitles TEXT NOT NULL)',
  )
  db.exec(
    'CREATE TABLE IF NOT EXISTS catalog_videos(work TEXT PRIMARY KEY REFERENCES media(id) ON DELETE CASCADE, clip TEXT UNIQUE NOT NULL REFERENCES artist_clips(id) ON DELETE CASCADE, version INTEGER NOT NULL, approved INTEGER NOT NULL)',
  )
  const usage = new Map()
  let processing = false
  let rendering = false,
    uploading = false
  const cameras = new Map()
  function releaseCamera(id) {
    const c = cameras.get(id)
    if (c) {
      cameras.delete(id)
      clearTimeout(c.timer)
      void c.dispose().catch(() => {})
    }
  }
  const receive = createUploads()
  const mapping = videoSlots(db)
  const uploaded = db.prepare(
    'SELECT v.id,v.title,v.status,v.reason,u.work,l.lang FROM uploaded_videos u JOIN media v ON v.id=u.video LEFT JOIN video_locales l ON l.video=v.id WHERE v.artist_id=? ORDER BY v.created DESC',
  )
  async function finishUpload(a, w, actor, s, videoLang, allSlots) {
    rendering = true
    jobs.set(a.id, { work: w.id, status: 'rendering', upload: true })
    const key = randomUUID() + '.mp4'
    try {
      if (s.deskFile) await copyFile(path(s.deskFile), path(key))
      else await normalizeVideo(s.input, path(key), s.format)
      check(store.artist(a.id).status !== 'suspended')
      const added = store.addMedia(
        {
          artist_id: a.id,
          kind: 'artwork_video',
          title: w.title,
          artwork_code: w.artwork_code,
          mime: 'video/mp4',
          file_key: key,
          videoWork: w.id,
          videoLang,
        },
        actor,
      )
      if (s.subtitles)
        db.prepare('INSERT INTO upload_captions VALUES(?,?)').run(
          added.id,
          JSON.stringify(s.subtitles),
        )
      if (videoLang) mapping.set(w.id, allSlots ? 'all' : videoLang, added.id)
      jobs.delete(a.id)
    } catch {
      jobs.set(a.id, { work: w.id, status: 'error', upload: true })
      await rm(path(key), { force: true }).catch(() => {})
    } finally {
      rendering = false
      await s.dispose().catch(() => {})
    }
  }
  function list(a, lang) {
    if (!a) return { artist: null }
    const { id, name, mode, pseudonym, status, created } = a
    const works = db
      .prepare(
        "SELECT id,title,description,artwork_code,kind,status,reason,version FROM media WHERE artist_id=? AND kind='artwork_photo' AND id NOT IN (SELECT work FROM removed_artworks) ORDER BY created DESC",
      )
      .all(id)
    const clips = db
      .prepare(
        'SELECT id,work FROM artist_clips WHERE artist_id=? ORDER BY created DESC',
      )
      .all(id)
    for (const c of clips)
      c.versions = db
        .prepare(
          'SELECT id,lang FROM clip_versions WHERE clip=? ORDER BY rowid',
        )
        .all(c.id)
    for (const c of clips)
      c.subtitles = JSON.parse(
        db
          .prepare('SELECT subtitles FROM clip_subtitles WHERE clip=?')
          .get(c.id)?.subtitles || 'null',
      )
    const uploads = uploaded.all(id)
    for (const work of works)
      work.videoSlots = Object.fromEntries(
        Object.entries(mapping.read(work.id).slots).map(([code, row]) => [
          code,
          row.id,
        ]),
      )
    if (lang) {
      for (const work of works) {
        const { title, description, reason, pending } = localize(db, work, lang)
        Object.assign(work, { title, description, reason, pending })
      }
      for (const clip of uploads)
        if (clip.reason) {
          const { reason, pending } = localize(
            db,
            { reason: clip.reason },
            lang,
          )
          Object.assign(clip, { reason, pending })
        }
    }
    return {
      artist: {
        id,
        name: mode === 'anonymous' ? pseudonym : name,
        mode,
        status,
        created,
      },
      works,
      uploads,
      clips,
      job: jobs.get(id) || null,
    }
  }
  async function generate(a, work, options, versions, destination, actor) {
    rendering = true
    jobs.set(a.id, { work: work.id, status: 'rendering' })
    const files = []
    try {
      const bytes = await readFile(path(work.file_key))
      for (const v of versions) {
        const id = randomUUID(),
          key = id + '.mp4'
        const output = await renderClip(
          [bytes],
          {
            title: work.title,
            alias: a.mode === 'anonymous' ? a.pseudonym : a.name,
          },
          { ...options, lang: v.lang, captions: v.captions, mulaw: v.mulaw },
          { voice: v.voice },
        )
        files.push({ id, key, lang: v.lang })
        await writeFile(path(key), output, { mode: 0o600, flag: 'wx' })
      }
      const first = files[0]
      db.exec('BEGIN')
      try {
        db.prepare('INSERT INTO artist_clips VALUES (?,?,?,?,?)').run(
          first.id,
          a.id,
          work.id,
          first.key,
          Date.now(),
        )
        for (const f of files)
          db.prepare('INSERT INTO clip_versions VALUES (?,?,?,?)').run(
            f.id,
            first.id,
            f.lang,
            f.key,
          )
        if (options.subtitles)
          db.prepare('INSERT INTO clip_subtitles VALUES (?,?)').run(
            first.id,
            JSON.stringify(options.subtitles),
          )
        db.exec('COMMIT')
      } catch (e) {
        db.exec('ROLLBACK')
        throw e
      }
      if (destination) {
        const selected = files.find((f) => f.lang === destination) || first
        await finishUpload(
          a,
          work,
          actor,
          {
            deskFile: selected.key,
            subtitles: options.subtitles,
            dispose: async () => {},
          },
          destination === 'all' ? selected.lang : destination,
          destination === 'all',
        )
      } else jobs.delete(a.id)
    } catch {
      for (const f of files)
        await rm(path(f.key), { force: true }).catch(() => {})
      jobs.set(a.id, { work: work.id, status: 'error' })
    } finally {
      if (options.camera) await options.camera.dispose().catch(() => {})
      rendering = false
    }
  }
  return async function portal(req, res, url) {
    const key = process.env.AVIRA_ADMIN_BRIDGE,
      owner = req.headers['x-owner']
    check(
      key?.length >= 32 &&
        req.headers.authorization === 'Bearer ' + key &&
        /^[0-9a-f]{64}$/.test(owner || ''),
      403,
    )
    const actor = 'artist:' + owner
    const a = db
      .prepare(
        'SELECT a.* FROM artists a JOIN artist_accounts x ON x.artist_id=a.id WHERE x.owner=?',
      )
      .get(owner)
    if (a?.status === 'suspended') throw new Problem(403, 'Suspended')
    const requested = url.searchParams.get('lang')
    const lang = locales.includes(requested) ? requested : null
    const sales = () =>
      db
        .prepare(
          `SELECT m.id,m.title,m.status,r.author FROM resales r JOIN media m ON r.work=m.id
      WHERE r.owner=? ORDER BY m.created DESC`,
        )
        .all(owner)
        .map((w) => {
          if (!lang) return w
          const { title, artist, pending } = localize(
            db,
            { title: w.title, artist: w.author },
            lang,
          )
          return { ...w, title, author: artist, pending }
        })
    if (req.method === 'GET') {
      const id = url.searchParams.get('media')
      if (!id) return json(res, 200, { ...list(a, lang), resales: sales() })
      check(a, 404)
      const row = db
        .prepare(
          "SELECT file_key,mime FROM media WHERE artist_id=? AND id=? AND (kind='artwork_photo' OR id IN (SELECT video FROM uploaded_videos)) UNION ALL SELECT file_key,'video/mp4' AS mime FROM artist_clips WHERE artist_id=? AND id=? UNION ALL SELECT v.file_key,'video/mp4' FROM clip_versions v JOIN artist_clips c ON c.id=v.clip WHERE c.artist_id=? AND v.id=?",
        )
        .get(a.id, id, a.id, id, a.id, id)
      check(row, 404)
      return stream(req, res, row)
    }
    check(
      req.method === 'POST' &&
        req.headers['content-type']?.startsWith('multipart/form-data;'),
    )
    const bytes = await body(req, 6000000)
    const form = await new Request('http://localhost', {
      method: 'POST',
      headers: { 'content-type': req.headers['content-type'] },
      body: bytes,
    }).formData()
    const field = (k, max = 120) => clean(form.get(k) ?? '', max)
    const op = field('op'),
      id = field('id')
    if (op === 'register') {
      check(!a, 409)
      check(field('mode') === 'named', 400)
      const phone = field('phone', 30).replace(/[+\s()-]/g, '')
      check(/^[1-9]\d{7,14}$/.test(phone) && field('agree') === 'yes')
      const artist = store.addArtist(
        {
          name: field('name'),
          phone,
          mode: 'named',
          pseudonym: '',
          bio: field('bio', 1500),
        },
        actor,
        owner,
      )
      return json(res, 201, list(artist, lang))
    }
    if (op === 'withdrawResale') {
      const work = sales().find((w) => w.id === id)
      check(work, 404)
      check(['approved', 'pending'].includes(work.status), 409)
      store.review(
        id,
        {
          status: 'unpublished',
          version: store.media(id).version,
          reason: 'Снято продавцом',
          withdraw: true,
        },
        actor,
      )
      return json(res, 200, { resales: sales() })
    }
    const resale = op === 'resale'
    check(a || resale, 403)
    if (['removeArtwork', 'cameraPart', 'readyVideo', 'render'].includes(op)) {
      check(
        !db.prepare('SELECT 1 FROM removed_artworks WHERE work=?').get(id),
        404,
      )
    }
    if (op === 'removeArtwork') {
      const item = store.media(id)
      check(item.artist_id === a.id && item.kind === 'artwork_photo', 404)
      check(jobs.get(a.id)?.status !== 'rendering', 409)
      store.review(
        id,
        {
          version: Number(field('version')),
          status: 'unpublished',
          removeArtwork: true,
          reason: 'Картина удалена художником',
        },
        actor,
      )
      return json(res, 200, list(a, lang))
    }
    if (op === 'translateScript' || op === 'speak') {
      const text = field('text', 1200),
        from = field('from')
      check(text && langs.includes(from))
      check(!processing && !rendering, 429)
      const now = Date.now()
      for (const [id, item] of usage) if (item.until < now) usage.delete(id)
      const item = usage.get(a.id) || { n: 0, until: now + 3600000 }
      check(++item.n <= 30, 429)
      usage.set(a.id, item)
      processing = true
      try {
        if (op === 'speak') {
          check(from === 'he' && /[א-ת]/u.test(text) && text.length <= 950)
          return json(res, 200, { audio: await speak(text) })
        }
        const pairs = await Promise.all(
          langs.map(async (to) => [
            to,
            clean((await translate({ text, from, to })).text, 1800),
          ]),
        )
        return json(res, 200, { subtitles: Object.fromEntries(pairs) })
      } finally {
        processing = false
      }
    }
    const count = resale
      ? db
          .prepare(
            'SELECT count(*) n FROM resales r JOIN media m ON m.id=r.work WHERE r.owner=? AND m.created>?',
          )
          .get(owner, Date.now() - 86400000).n
      : db
          .prepare(
            'SELECT count(*) n FROM media WHERE artist_id=? AND created>?',
          )
          .get(a.id, Date.now() - 86400000).n
    if (op === 'photo' || resale) {
      check(count < 30 && !uploading, 429)
      const file = form.get('file'),
        title = field('title', 160),
        size = field('size', 80),
        medium = field('medium'),
        price = field('price', 10)
      check(
        field('rights') === 'yes' &&
          title &&
          size &&
          medium &&
          (!price || /^[1-9]\d{0,8}$/.test(price)),
      )
      check(
        file instanceof File &&
          file.type === 'image/jpeg' &&
          file.size <= 5000000,
      )
      let listing
      if (resale) {
        const author = field('author')
        const unknown = field('unknown') === 'yes'
        const phone = field('phone', 30).replace(/[+\s()-]/g, '')
        check(
          field('permission') === 'yes' &&
            price &&
            (unknown ? !author : !!author),
        )
        check(
          /^[1-9]\d{7,14}$/.test(phone) &&
            phone !== '972552988733' &&
            (!phone.startsWith('972') ||
              /^972(?:5\d{8}|[1-46-9]\d{7,8})$/.test(phone)),
        )
        check(!/https?:|www\.|@|(?:\d[ ()+-]*){7}/i.test(author))
        listing = { owner, author: unknown ? null : author, phone }
      }
      const key = randomUUID() + '.jpg'
      uploading = true
      try {
        const input = sharp(Buffer.from(await file.arrayBuffer()), {
          limitInputPixels: 4000000,
        })
        check((await input.metadata()).format === 'jpeg')
        await input
          .rotate()
          .resize(1800, 1800, { fit: 'inside', withoutEnlargement: true })
          .jpeg({ quality: 90 })
          .toFile(path(key))
        store.addMedia(
          {
            artist_id: resale ? 'resale' : a.id,
            resale: listing,
            title,
            artwork_code:
              (resale ? 'SALE-' : 'ART-') + randomUUID().slice(0, 12),
            kind: 'artwork_photo',
            description: [
              size,
              medium,
              price ? '₪' + price : '',
              field('description', 1800),
            ]
              .filter(Boolean)
              .join(' · '),
            mime: 'image/jpeg',
            file_key: key,
          },
          actor,
        )
      } catch (e) {
        await rm(path(key), { force: true })
        throw e
      } finally {
        uploading = false
      }
      if (resale) return json(res, 201, { resales: sales() })
    } else if (op === 'cameraPart') {
      check(a.mode === 'named', 403)
      const work = store.media(id)
      check(work.artist_id === a.id && work.kind === 'artwork_photo', 404)
      check(Number(field('size')) <= 16 * 1024 * 1024, 413)
      check(!uploading && cameras.size < 12, 429)
      uploading = true
      try {
        const s = await receive(a.id, 'camera:' + id, form)
        if (s.token) return json(res, 200, s)
        releaseCamera(a.id)
        const handle = randomUUID()
        cameras.set(a.id, {
          ...s,
          work: id,
          handle,
          timer: setTimeout(() => releaseCamera(a.id), 300000).unref(),
        })
        return json(res, 200, { handle })
      } finally {
        uploading = false
      }
    } else if (op === 'setVideoSlot') {
      const work = store.media(id)
      check(
        work.artist_id === a.id &&
          work.kind === 'artwork_photo' &&
          !db.prepare('SELECT 1 FROM removed_artworks WHERE work=?').get(id),
        404,
      )
      const code = field('slot'),
        video = field('video')
      check(locales.includes(code) || (code === 'all' && video))
      check(
        !video ||
          uploaded
            .all(a.id)
            .some(
              (v) =>
                v.id === video &&
                v.work === id &&
                ['approved', 'pending'].includes(v.status),
            ),
        404,
      )
      mapping.set(id, code, video)
    } else if (op === 'readyVideo') {
      const allSlots = field('allSlots') === 'yes'
      check(!uploading && !rendering && !processing, 429)
      const work = store.media(id)
      check(work.artist_id === a.id && work.kind === 'artwork_photo', 404)
      check(field('rights') === 'yes')
      const videoLang = field('videoLang')
      check(!videoLang || langs.includes(videoLang))
      check(
        uploaded
          .all(a.id)
          .filter((v) => ['pending', 'approved'].includes(v.status)).length < 5,
        409,
      )
      uploading = true
      try {
        const phoneFile = field('phoneFile')
        if (phoneFile) {
          check(
            langs.includes(videoLang) &&
              !allSlots &&
              !db
                .prepare('SELECT 1 FROM removed_artworks WHERE work=?')
                .get(id),
            400,
          )
          const file = db
            .prepare(
              "SELECT file_key FROM desk_files WHERE artist=? AND id=? AND mime='video/mp4'",
            )
            .get(a.id, phoneFile)
          check(file, 404)
          await finishUpload(
            a,
            work,
            actor,
            { deskFile: file.file_key, dispose: async () => {} },
            videoLang,
            false,
          )
          check(!jobs.has(a.id), 422)
        } else {
          const s = await receive(a.id, id, form)
          if (s.token) return json(res, 200, s)
          void finishUpload(a, work, actor, s, videoLang, allSlots)
        }
      } finally {
        uploading = false
      }
    } else if (op === 'withdrawVideo') {
      const video = uploaded.all(a.id).find((v) => v.id === id)
      check(video && ['pending', 'approved'].includes(video.status), 404)
      const m = store.media(id)
      store.review(
        id,
        {
          version: m.version,
          status: 'unpublished',
          reason: 'Снято художником',
        },
        actor,
      )
    } else if (op === 'render') {
      const destination = field('destination')
      if (destination) {
        check(
          field('rights') === 'yes' &&
            (destination === 'all' || langs.includes(destination)),
        )
        check(
          uploaded
            .all(a.id)
            .filter((v) => ['approved', 'pending'].includes(v.status)).length <
            5,
          409,
        )
      }
      check(!rendering && !processing, 429)
      const work = store.media(id)
      check(work.artist_id === a.id && work.kind === 'artwork_photo', 404)
      check(
        db
          .prepare('SELECT count(*) n FROM artist_clips WHERE artist_id=?')
          .get(a.id).n < 5,
        409,
      )
      const seconds = Number(field('seconds')),
        format = field('format'),
        template = field('template'),
        lang = field('lang')
      check(
        lengths.includes(seconds) &&
          ['artwork', 'portrait', 'square', 'wide'].includes(format) &&
          ['full', 'room', 'detail', 'gallery'].includes(template) &&
          ['ru', 'he', 'ar', 'en'].includes(lang),
      )
      const mix = form.get('voice')
      check(!mix || (mix instanceof File && mix.size === 44100 * seconds))
      const versions = []
      for (const k of new Set([lang, 'ru', 'he', 'ar', 'en'])) {
        const file = form.get('mix_' + k)
        if (!file) continue
        check(!mix && file instanceof File && file.size === 22050 * seconds)
        versions.push({
          lang: k,
          captions: field('captions_' + k, 1200),
          mulaw: true,
          voice: Buffer.from(await file.arrayBuffer()),
        })
      }
      if (!versions.length)
        versions.push({
          lang,
          captions: field('captions_' + lang, 1200) || field('captions', 1200),
          voice: mix ? Buffer.from(await mix.arrayBuffer()) : null,
        })
      check(!rendering && !processing, 429)
      let subtitles = null
      if (field('subtitleMode') === 'yes') {
        check(versions.length === 1 && !versions[0].captions)
        subtitles = Object.fromEntries(
          langs.map((k) => [k, field('sub_' + k, 1800)]),
        )
        check(Object.values(subtitles).every(Boolean))
      }
      let camera
      if (field('camera')) {
        const c = cameras.get(a.id)
        check(
          a.mode === 'named' &&
            c &&
            c.handle === field('camera') &&
            c.work === work.id,
          403,
        )
        const start = Number(field('cameraStart')),
          size = Number(field('cameraSize')),
          corner = field('cameraCorner')
        check(
          start >= 0 &&
            start < seconds &&
            Number.isInteger(size) &&
            size >= 20 &&
            size <= 50 &&
            ['tl', 'tr', 'bl', 'br'].includes(corner),
        )
        clearTimeout(c.timer)
        cameras.delete(a.id)
        camera = { ...c, start, size, corner }
      }
      void generate(
        a,
        work,
        { seconds, format, template, voiceVolume: 1, subtitles, camera },
        versions,
        destination,
        actor,
      )
    } else if (op === 'remove') {
      const clip = db
        .prepare('SELECT * FROM artist_clips WHERE id=? AND artist_id=?')
        .get(id, a.id)
      check(clip, 404)
      const files = db
        .prepare('SELECT file_key FROM clip_versions WHERE clip=?')
        .all(id)
      db.prepare('DELETE FROM artist_clips WHERE id=?').run(id)
      for (const key of new Set([
        clip.file_key,
        ...files.map((f) => f.file_key),
      ]))
        await rm(path(key), { force: true })
    } else throw new Problem(400, 'Unknown request')
    return json(res, 200, list(a, lang))
  }
}
