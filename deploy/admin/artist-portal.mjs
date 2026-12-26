import { randomUUID } from 'node:crypto'
import { readFile, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import sharp from 'sharp'
import { Problem, clean } from './store.mjs'
import { renderClip, lengths } from './artist-render.mjs'

function check(ok, status = 400) {
  if (!ok) throw new Problem(status, 'Invalid request')
}
export function createPortal({ store, state, stream, body, json }) {
  const db = store.db,
    jobs = new Map()
  const path = (k) => join(state, 'media', k)
  let rendering = false,
    uploading = false
  function list(a) {
    if (!a) return { artist: null }
    const { id, name, mode, pseudonym, status, created } = a
    const works = db
      .prepare(
        "SELECT id,title,description,artwork_code,kind,status,reason FROM media WHERE artist_id=? AND kind='artwork_photo' ORDER BY created DESC",
      )
      .all(id)
    const clips = db
      .prepare(
        'SELECT id,work FROM artist_clips WHERE artist_id=? ORDER BY created DESC',
      )
      .all(id)
    return {
      artist: {
        id,
        name: mode === 'anonymous' ? pseudonym : name,
        mode,
        status,
        created,
      },
      works,
      clips,
      job: jobs.get(id) || null,
    }
  }
  async function generate(a, work, options, voice) {
    rendering = true
    jobs.set(a.id, { work: work.id, status: 'rendering' })
    const id = randomUUID(),
      key = id + '.mp4'
    try {
      const bytes = await readFile(path(work.file_key))
      const output = await renderClip(
        [bytes],
        {
          title: work.title,
          alias: a.mode === 'anonymous' ? a.pseudonym : a.name,
        },
        options,
        { voice },
      )
      await writeFile(path(key), output, { mode: 0o600, flag: 'wx' })
      db.prepare('INSERT INTO artist_clips VALUES (?,?,?,?,?)').run(
        id,
        a.id,
        work.id,
        key,
        Date.now(),
      )
      jobs.delete(a.id)
    } catch {
      await rm(path(key), { force: true }).catch(() => {})
      jobs.set(a.id, { work: work.id, status: 'error' })
    } finally {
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
    if (req.method === 'GET') {
      const id = url.searchParams.get('media')
      if (!id) return json(res, 200, list(a))
      check(a, 404)
      const row = db
        .prepare(
          "SELECT file_key,mime FROM media WHERE artist_id=? AND id=? AND kind='artwork_photo' UNION ALL SELECT file_key,'video/mp4' AS mime FROM artist_clips WHERE artist_id=? AND id=?",
        )
        .get(a.id, id, a.id, id)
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
      const phone = field('phone', 30).replace(/[+\s()-]/g, '')
      check(/^[1-9]\d{7,14}$/.test(phone) && field('agree') === 'yes')
      const artist = store.addArtist(
        {
          name: field('name'),
          phone,
          mode: field('mode'),
          pseudonym: field('pseudonym'),
          bio: field('bio', 1500),
        },
        actor,
        owner,
      )
      return json(res, 201, list(artist))
    }
    check(a, 403)
    const count = db
      .prepare('SELECT count(*) n FROM media WHERE artist_id=? AND created>?')
      .get(a.id, Date.now() - 86400000).n
    if (op === 'photo') {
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
            artist_id: a.id,
            title,
            artwork_code: 'ART-' + randomUUID().slice(0, 12),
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
    } else if (op === 'render') {
      check(!rendering, 429)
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
          ['portrait', 'square', 'wide'].includes(format) &&
          ['room', 'detail', 'gallery'].includes(template) &&
          ['ru', 'he', 'ar', 'en'].includes(lang),
      )
      const mix = form.get('voice')
      check(!mix || (mix instanceof File && mix.size === 44100 * seconds))
      const voice = mix ? Buffer.from(await mix.arrayBuffer()) : null
      check(!rendering, 429)
      void generate(
        a,
        work,
        {
          seconds,
          format,
          template,
          lang,
          captions: field('captions', 1200),
          voiceVolume: 1,
        },
        voice,
      )
    } else if (op === 'remove') {
      const clip = db
        .prepare('SELECT * FROM artist_clips WHERE id=? AND artist_id=?')
        .get(id, a.id)
      check(clip, 404)
      db.prepare('DELETE FROM artist_clips WHERE id=?').run(id)
      await rm(path(clip.file_key), { force: true })
    } else throw new Problem(400, 'Unknown request')
    return json(res, 200, list(a))
  }
}
