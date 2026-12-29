import { randomUUID } from 'node:crypto'
import { join } from 'node:path'
import { rm } from 'node:fs/promises'
import sharp from 'sharp'
import { Problem, clean } from './store.mjs'
import { videosOf, videoFiles } from './desk-fields.mjs'
import { normalizeVideo, createUploads } from './ready-video.mjs'
import { translate } from './translate.mjs'
import {
  langs,
  spokenLanguages,
  fields,
  flags,
  numbers,
  types,
  states,
  local,
  refs,
  translatable,
  unknown,
  anonymous,
  seller,
} from './desk-fields.mjs'
function ok(value, status = 400) {
  if (!value) throw new Problem(status, 'Проверьте данные карточки')
}
const idPattern = /^[a-f0-9-]{36}$/
const contacts = /@|https?:|www\.|wa\.me|(?:\p{Nd}[\s()+.-]*){7}/iu
function sanitize(d, a) {
  ok(
    Object.hasOwn(types, d.kind) &&
      langs.includes(d.src) &&
      Object.hasOwn(states, d.state),
  )
  const profile = d.kind === 'profile',
    anon = !profile && !!d.anon
  const out = {
    kind: d.kind,
    src: d.src,
    state: d.state,
    anon,
    alias: anon ? clean(d.alias || '', 80) : '',
    photos: d.photos,
    portfolio: profile ? (d.portfolio ?? []) : [],
    spoken: profile ? (d.spoken ?? []) : [],
    video: d.video || '',
    videoLang: d.video && langs.includes(d.videoLang) ? d.videoLang : '',
    generated: langs.includes(d.generated) ? d.generated : false,
    v: {},
    tr: {},
    manual: {},
    unknown: d.kind === 'resale' && !!d.unknown,
  }
  if (!profile) {
    const videos = videosOf(d)
    ok(
      typeof videos === 'object' &&
        !Array.isArray(videos) &&
        Object.keys(videos).every((k) => langs.includes(k)),
    )
    out.videos = videos
    out.videoLang =
      Object.keys(videos).find((k) => videos[k] === d.video) ||
      Object.keys(videos)[0] ||
      ''
    out.video = videos[out.videoLang] || ''
    out.generatedVideos = Object.fromEntries(
      Object.values(videos)
        .map((id) => [
          id,
          d.generatedVideos?.[id] || (id === d.video && d.generated),
        ])
        .filter(([, lang]) => langs.includes(lang)),
    )
    out.generated = out.generatedVideos[out.video] || false
  }
  ok(
    Array.isArray(out.spoken) &&
      out.spoken.length <= Object.keys(spokenLanguages).length &&
      out.spoken.every(
        (x) => typeof x === 'string' && Object.hasOwn(spokenLanguages, x),
      ) &&
      new Set(out.spoken).size === out.spoken.length &&
      Array.isArray(out.portfolio) &&
      out.portfolio.length <= 24 &&
      Array.isArray(out.photos) &&
      new Set(refs(out)).size === refs(out).length &&
      out.photos.length <= (profile ? 1 : 12) &&
      refs(out).every((x) => typeof x === 'string' && idPattern.test(x)),
  )
  for (const k of fields(d.kind)) {
    if (
      (anon && k === 'author' && d.kind !== 'resale') ||
      (out.unknown && k === 'author')
    )
      continue
    if (k === 'languages' && out.spoken.length) continue
    const val = d.v[k]
    if (flags.includes(k)) {
      if (val === true) out.v[k] = true
      continue
    }
    if (!val) continue
    const max = ['description', 'caption', 'bio'].includes(k) ? 3000 : 260
    const value = clean(val, max)
    if (!value) continue
    if (numbers.includes(k)) ok(/^\d{1,9}(\.\d{1,2})?$/.test(value))
    if (k === 'currency') ok(['ILS', 'USD', 'EUR', 'GBP'].includes(value))
    if (k === 'phone') ok(/^[1-9]\d{7,14}$/.test(value))
    out.v[k] = value
    for (const l of langs)
      if (l !== d.src && translatable(k) && d.tr?.[l]?.[k]) {
        ;(out.tr[l] ??= {})[k] = clean(d.tr[l][k], max * 2)
        if (d.manual?.[l]?.[k] === true) (out.manual[l] ??= {})[k] = true
      }
  }
  if (profile)
    for (const values of [out.v, ...Object.values(out.tr)])
      for (const [k, val] of Object.entries(values))
        if (k !== 'phone') ok(!contacts.test(val), 422)
  if (anon) {
    const values = [
      out.alias,
      ...Object.values(out.v),
      ...Object.values(out.tr).flatMap(Object.values),
    ].filter((x) => typeof x === 'string')
    const names = a.name
      .toLowerCase()
      .split(/\s+/)
      .filter((x) => x.length >= 3)
    for (const value of values)
      ok(
        !contacts.test(value.normalize('NFKC')) &&
          !names.some((n) => value.toLowerCase().includes(n)),
        422,
      )
  }
  return out
}
export async function translated(d, fn = translate) {
  const keys = Object.keys(d.v).filter(translatable)
  await Promise.all(
    langs
      .filter((l) => l !== d.src)
      .map(async (l) => {
        const target = (d.tr[l] ??= {})
        let batch = []
        async function flush() {
          if (!batch.length) return
          const text = batch.map((k) => d.v[k]).join('\n|||\n')
          const parts = (await fn({ text, from: d.src, to: l })).text.split(
            /\s*\|\s*\|\s*\|\s*/,
          )
          if (parts.length !== batch.length || parts.some((p) => !p.trim()))
            throw new Problem(503, 'Перевод недоступен')
          batch.forEach((k, i) => (target[k] = parts[i].trim()))
          batch = []
        }
        for (const k of keys)
          if (!target[k]) {
            if (
              batch.reduce((n, j) => n + d.v[j].length + 6, 0) + d.v[k].length >
              4100
            )
              await flush()
            batch.push(k)
          }
        await flush()
      }),
  )
  return d
}
export function createDesk({ store, state, stream, body, json }) {
  const db = store.db
  db.exec(`CREATE TABLE IF NOT EXISTS desk(id TEXT PRIMARY KEY,artist TEXT NOT NULL,kind TEXT NOT NULL,revision INTEGER NOT NULL,status TEXT NOT NULL,payload TEXT NOT NULL,updated INTEGER NOT NULL,public_id TEXT NOT NULL UNIQUE);
 CREATE INDEX IF NOT EXISTS desk_artist ON desk(artist);
 CREATE TABLE IF NOT EXISTS desk_files(id TEXT PRIMARY KEY,artist TEXT NOT NULL,file_key TEXT NOT NULL,mime TEXT NOT NULL,created INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS desk_reviews(id TEXT,revision INTEGER,actor TEXT,decision TEXT,created INTEGER);`)
  db.exec(`CREATE TABLE IF NOT EXISTS desk_edits (id TEXT PRIMARY KEY, version INTEGER NOT NULL, payload TEXT NOT NULL);
  CREATE TRIGGER IF NOT EXISTS desk_edits_delete AFTER DELETE ON desk BEGIN DELETE FROM desk_edits WHERE id=OLD.id; END;
  CREATE TRIGGER IF NOT EXISTS desk_edits_submit AFTER UPDATE OF payload ON desk BEGIN DELETE FROM desk_edits WHERE id=OLD.id; END;`)
  const savedEdit = db.prepare(
    'SELECT version,payload FROM desk_edits WHERE id=?',
  )
  // Keep private edits out of the moderation queue and public projections.
  function forEditor(row) {
    const draft = savedEdit.get(row.id)
    if (!draft) return own(row)
    return {
      ...own({ ...row, payload: draft.payload }),
      editVersion: draft.version,
    }
  }
  const uploads = createUploads()
  let converting = false
  const get = (id) => db.prepare('SELECT * FROM desk WHERE id=?').get(id)
  const own = (row) => ({
    ...JSON.parse(row.payload),
    id: row.id,
    revision: row.revision,
    status: row.status,
    publicId: row.public_id,
  })
  const profile = (id) =>
    db
      .prepare(
        "SELECT * FROM desk WHERE artist=? AND kind='profile' AND status='approved'",
      )
      .get(id)
  db.exec(`CREATE TRIGGER IF NOT EXISTS desk_unpublish AFTER UPDATE ON artists
 WHEN NEW.status!='active' OR NEW.mode<>OLD.mode OR NEW.name<>OLD.name
 BEGIN UPDATE desk SET status='hidden', revision=revision+1 WHERE artist=NEW.id AND status IN ('pending','approved'); END;`)
  // The original painting id also identifies its extended form. Never publish two cards.
  function openPainting(a, id, lang) {
    const work = db
      .prepare(
        "SELECT * FROM media WHERE id=? AND artist_id=? AND kind='artwork_photo' AND id NOT IN (SELECT work FROM removed_artworks)",
      )
      .get(id, a.id)
    ok(work && a.mode === 'named', 404)
    const existing = get(id)
    if (existing) {
      ok(existing.artist === a.id && existing.kind === 'art', 404)
      return forEditor(existing)
    }
    const parts = work.description.split(' · ')
    const size = parts[0].match(
      /^(\d+(?:[.,]\d+)?)\s*[xX×хХчЧ*]\s*(\d+(?:[.,]\d+)?)\s*(?:см|cm)?$/iu,
    )
    const v = { title: work.title, author: a.name, currency: 'ILS' }
    if (parts.length >= 2 && size) {
      v.height = size[1].replace(',', '.')
      v.width = size[2].replace(',', '.')
      parts.shift()
      v.technique = parts.shift()
      if (/^₪\d+$/.test(parts[0])) v.price = parts.shift().slice(1)
    }
    v.description = parts.join(' · ')
    const text = work.title + ' ' + v.description
    const src = /[а-яё]/i.test(text)
      ? 'ru'
      : /[א-ת]/.test(text)
        ? 'he'
        : /[ء-ي]/.test(text)
          ? 'ar'
          : /[a-z]/i.test(text)
            ? 'en'
            : langs.includes(lang)
              ? lang
              : 'ru'
    const d = sanitize({ kind: 'art', state: 'sale', src, photos: [id], v }, a)
    db.prepare('INSERT OR IGNORE INTO desk_files VALUES(?,?,?,?,?)').run(
      id,
      a.id,
      work.file_key,
      work.mime,
      work.created,
    )
    db.prepare("INSERT INTO desk VALUES(?,?,'art',1,'draft',?,?,?)").run(
      id,
      a.id,
      JSON.stringify(d),
      Date.now(),
      id,
    )
    return own(get(id))
  }
  const active = `SELECT d.*,a.name,a.mode,a.phone,a.pseudonym FROM desk d JOIN artists a ON a.id=d.artist WHERE a.status='active' AND d.status='approved' AND NOT EXISTS(SELECT 1 FROM media m WHERE m.id=d.id AND m.status<>'approved')`
  function publicCard(row, lang) {
    const d = JSON.parse(row.payload),
      l = langs.includes(lang) ? lang : 'ru',
      t = (s) => s.split('|')[langs.indexOf(l)]
    const selectedVideo = d.kind === 'profile' ? d.video : videosOf(d)[l]
    const v = local(d, l)
    delete v.phone
    delete v.alias
    const p = !d.anon && d.kind !== 'profile' && profile(row.artist)
    const person = p && local(JSON.parse(p.payload), l)
    const name = d.anon
      ? d.alias || t(d.kind === 'resale' ? seller : anonymous)
      : person
        ? [person.first, person.last].join(' ')
        : row.mode === 'anonymous'
          ? row.pseudonym
          : row.name
    if (d.kind !== 'profile')
      v.author =
        d.kind === 'resale'
          ? d.unknown
            ? t(unknown)
            : v.author
          : d.anon
            ? name
            : v.author || name
    const url = (id) =>
      '/api/desk?card=' + row.public_id + '&file=' + refs(d).indexOf(id)
    return {
      id: row.public_id,
      kind: d.kind,
      v,
      state: d.state,
      anon: d.anon,
      seller: name,
      photos: d.photos.map(url),
      portfolio: (d.portfolio || []).map(url),
      video: selectedVideo ? url(selectedVideo) : '',
      generated:
        d.generatedVideos?.[selectedVideo] ||
        (selectedVideo === d.video && d.generated) ||
        false,
      ...(d.anon || d.kind === 'profile'
        ? {}
        : p
          ? { profile: publicCard({ ...p, name: '' }, l), slug: row.artist }
          : { slug: row.artist }),
    }
  }
  function catalog(lang) {
    return db
      .prepare(active + " AND d.kind<>'profile' ORDER BY d.updated DESC")
      .all()
      .map((row) => {
        const card = publicCard(row, lang),
          v = card.v
        return {
          id: card.id,
          title: v.title,
          artist: v.author,
          slug: card.slug || '',
          resale: card.kind === 'resale' ? 1 : 0,
          description: v.description || '',
          video: !!card.video,
          card,
        }
      })
  }
  function review(x, user) {
    const r = get(x.id)
    ok(
      r &&
        r.revision === x.revision &&
        ['approved', 'rejected', 'hidden'].includes(x.status),
      409,
    )
    ok(
      x.status === 'hidden' ? r.status === 'approved' : r.status === 'pending',
      409,
    )
    ok(
      x.status !== 'approved' ||
        (store.artist(r.artist).status === 'active' &&
          (r.public_id !== r.id || store.media(r.id).status === 'approved')),
      409,
    )
    db.prepare('UPDATE desk SET status=?,revision=revision+1 WHERE id=?').run(
      x.status,
      r.id,
    )
    db.prepare('INSERT INTO desk_reviews VALUES(?,?,?,?,?)').run(
      r.id,
      r.revision,
      user,
      x.status,
      Date.now(),
    )
    return { ok: true }
  }
  const meters = new Map()
  function limit(key, max) {
    const old = meters.get(key)
    const m =
      old && old.until > Date.now()
        ? old
        : { n: 0, until: Date.now() + 3600000 }
    ok(++m.n <= max, 429)
    meters.set(key, m)
  }
  async function handle(req, res, url, admin = false) {
    const q = url.searchParams,
      owner = req.headers['x-owner']
    if (!admin)
      ok(
        process.env.AVIRA_ADMIN_BRIDGE?.length >= 32 &&
          req.headers.authorization ===
            'Bearer ' + process.env.AVIRA_ADMIN_BRIDGE,
        403,
      )
    const a =
      owner &&
      db
        .prepare(
          "SELECT a.* FROM artists a JOIN artist_accounts x ON a.id=x.artist_id WHERE x.owner=? AND a.status<>'suspended'",
        )
        .get(owner)
    const file = q.get('file')
    if (file) {
      let key = file
      if (!admin && q.has('card')) {
        const r = db.prepare(active + ' AND d.public_id=?').get(q.get('card'))
        ok(r && /^\d+$/.test(file), 404)
        key = refs(JSON.parse(r.payload))[+file]
        ok(key, 404)
      }
      const f = db.prepare('SELECT * FROM desk_files WHERE id=?').get(key)
      ok(f, 404)
      if (!admin && f.artist !== a?.id) {
        const r = db
          .prepare(active + ' AND d.public_id=?')
          .get(q.get('card') || '')
        ok(
          r &&
            r.artist === f.artist &&
            refs(JSON.parse(r.payload)).includes(key),
          404,
        )
      }
      return stream(req, res, f)
    }
    if (admin)
      return json(
        res,
        200,
        db
          .prepare(
            "SELECT * FROM desk WHERE status IN ('pending','approved') ORDER BY status DESC,updated DESC LIMIT 300",
          )
          .all()
          .map((r) => {
            const d = own(r)
            delete d.v.phone
            return { ...d, artist: store.artist(r.artist).name }
          }),
      )
    if (q.has('identity')) return json(res, 200, { artist: a?.id || null })
    if (q.has('route')) {
      const row = db
        .prepare(active + " AND d.kind<>'profile' AND d.public_id=?")
        .get(q.get('route'))
      ok(row, 404)
      const p = profile(row.artist)
      return json(res, 200, {
        card: publicCard(row, q.get('lang')),
        artist: row.artist,
        phone: (p && JSON.parse(p.payload).v.phone) || row.phone,
      })
    }
    if (q.has('text')) {
      ok(owner, 401)
      limit(owner, 100)
      const x = JSON.parse((await body(req, 20000)).toString())
      return json(res, 200, await translate({ text: x.text, to: x.to }))
    }
    ok(a, 403)
    if (req.method === 'GET')
      return json(res, 200, {
        identity: {
          name: a.name,
          phone: a.phone,
          bio: a.bio,
          artist: a.id,
        },
        items: db
          .prepare(
            "SELECT * FROM desk WHERE artist=? AND id NOT IN (SELECT id FROM media WHERE artist_id=desk.artist AND kind='artwork_photo') ORDER BY updated DESC",
          )
          .all(a.id)
          .map(forEditor),
      })
    const buffer = await body(req, 6000000)
    const form = await new Request('http://localhost', {
      method: 'POST',
      headers: { 'content-type': req.headers['content-type'] },
      body: buffer,
    }).formData()
    const op = form.get('op'),
      id = form.get('id')
    if (op === 'openPainting')
      return json(res, 200, openPainting(a, id, form.get('lang')))
    if (op === 'image' || op === 'video') {
      ok(!converting, 429)
      ok(
        db
          .prepare(
            'SELECT count(*) n FROM desk_files WHERE artist=? AND created>?',
          )
          .get(a.id, Date.now() - 86400000).n < 60,
        429,
      )
      const video = op === 'video',
        fid = randomUUID(),
        key = fid + (video ? '.mp4' : '.jpg'),
        path = join(state, 'media', key)
      const source = video ? await uploads(a.id, id, form) : null
      if (source?.token) return json(res, 200, source)
      if (converting) {
        await source?.dispose()
        ok(false, 429)
      }
      converting = true
      try {
        if (video) await normalizeVideo(source.input, path, source.format)
        else
          await sharp(Buffer.from(await form.get('file').arrayBuffer()), {
            limitInputPixels: 36000000,
          })
            .rotate()
            .resize({
              width: 2400,
              height: 2400,
              fit: 'inside',
              withoutEnlargement: true,
            })
            .jpeg({ quality: 92 })
            .toFile(path)
        db.prepare('INSERT INTO desk_files VALUES(?,?,?,?,?)').run(
          fid,
          a.id,
          key,
          video ? 'video/mp4' : 'image/jpeg',
          Date.now(),
        )
        return json(res, 200, { file: fid })
      } catch (e) {
        await rm(path, { force: true })
        throw e
      } finally {
        converting = false
        await source?.dispose()
      }
    }
    const raw = JSON.parse(clean(form.get('data'), 120000))
    const before = id ? get(id) : null
    if (id)
      ok(
        before &&
          before.artist === a.id &&
          before.revision === raw.revision &&
          before.kind === raw.kind &&
          (savedEdit.get(id)?.version ?? 0) === (raw.editVersion ?? 0),
        409,
      )
    if (before && before.public_id === id) {
      ok(
        !db.prepare('SELECT 1 FROM removed_artworks WHERE work=?').get(id),
        404,
      )
      ok(!raw.anon && op !== 'delete' && op !== 'hide', 409)
    }
    if (op === 'delete' || op === 'hide') {
      ok(before, 404)
      if (op === 'delete') db.prepare('DELETE FROM desk WHERE id=?').run(id)
      else
        db.prepare(
          "UPDATE desk SET status='hidden',revision=revision+1 WHERE id=?",
        ).run(id)
      return json(res, 200, { ok: true })
    }
    ok(['draft', 'submit', 'translate'].includes(op))
    // Reject stale anonymous forms without converting them to named listings.
    ok(!!raw.anon === !!(before && JSON.parse(before.payload).anon), 400)
    let d = sanitize(raw, a)
    if (!id)
      ok(
        db.prepare('SELECT count(*) n FROM desk WHERE artist=?').get(a.id).n <
          200,
        429,
      )
    for (const f of refs(d))
      ok(
        db
          .prepare(
            'SELECT 1 FROM desk_files WHERE artist=? AND id=? AND mime=?',
          )
          .get(a.id, f, videoFiles(d).includes(f) ? 'video/mp4' : 'image/jpeg'),
        403,
      )
    if (
      op === 'draft' &&
      before &&
      (['approved', 'pending'].includes(before.status) || raw.editVersion)
    ) {
      db.prepare(
        'INSERT INTO desk_edits VALUES(?,1,?) ON CONFLICT(id) DO UPDATE SET version=version+1,payload=excluded.payload',
      ).run(id, JSON.stringify(d))
      return json(res, 200, forEditor(before))
    }
    if (op === 'submit') {
      ok(raw.rights === true)
      if (d.kind === 'profile') {
        ok(d.v.first && d.v.last && d.v.phone)
        for (const values of [d.v, ...Object.values(d.tr)])
          for (const [key, val] of Object.entries(values))
            if (key !== 'phone') ok(!contacts.test(val), 422)
      } else
        ok(
          d.v.title &&
            d.v.ready &&
            ['pickup', 'courier', 'israel', 'world'].some((k) => d.v[k]) &&
            (d.photos.length || (d.kind === 'project' && d.v.description)) &&
            (d.kind !== 'resale' || d.unknown || d.v.author) &&
            (d.kind !== 'project' || d.v.duration),
        )
    }
    if (op !== 'draft') {
      limit(owner, 50)
      try {
        d = sanitize(await translated(d), a)
      } catch (e) {
        if (e instanceof Problem) throw e
        throw new Problem(503, 'Перевод недоступен')
      }
      if (op === 'translate') return json(res, 200, d)
    }
    const rid = id || randomUUID(),
      status = op === 'draft' ? 'draft' : 'pending'
    if (id) {
      const prev = JSON.parse(before.payload)
      const pub = prev.anon === d.anon ? before.public_id : randomUUID()
      ok(
        db
          .prepare(
            'UPDATE desk SET status=?,revision=revision+1,payload=?,updated=?,public_id=? WHERE id=? AND revision=? AND COALESCE((SELECT version FROM desk_edits WHERE id=desk.id),0)=?',
          )
          .run(
            status,
            JSON.stringify(d),
            Date.now(),
            pub,
            id,
            raw.revision,
            raw.editVersion ?? 0,
          ).changes,
        409,
      )
    } else {
      if (d.kind === 'profile')
        ok(
          !db
            .prepare("SELECT id FROM desk WHERE artist=? AND kind='profile'")
            .get(a.id),
          409,
        )
      db.prepare('INSERT INTO desk VALUES(?,?,?,1,?,?,?,?)').run(
        rid,
        a.id,
        d.kind,
        status,
        JSON.stringify(d),
        Date.now(),
        randomUUID(),
      )
    }
    return json(res, 200, own(get(rid)))
  }
  return {
    catalog,
    handle,
    review,
    profile: (id, lang) => {
      const r = profile(id)
      return r && publicCard({ ...r, name: '' }, lang)
    },
    publicCard,
  }
}
