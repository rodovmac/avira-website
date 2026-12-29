export const locales = ['ru', 'en', 'he', 'ar']
export function videoSlots(db) {
  db.exec(`CREATE TABLE IF NOT EXISTS artwork_video_slots (
    work TEXT NOT NULL REFERENCES media(id), lang TEXT NOT NULL,
    video TEXT REFERENCES uploaded_videos(video), PRIMARY KEY(work,lang))`)
  db.exec(
    'CREATE TABLE IF NOT EXISTS upload_captions(video TEXT PRIMARY KEY REFERENCES uploaded_videos(video) ON DELETE CASCADE, subtitles TEXT NOT NULL)',
  )
  const explicit = db.prepare(
    'SELECT lang,video FROM artwork_video_slots WHERE work=?',
  )
  const assign = db.prepare(
    'INSERT OR REPLACE INTO artwork_video_slots VALUES (?,?,?)',
  )
  const candidates =
    db.prepare(`SELECT v.id,v.status,v.mime,v.file_key,coalesce(l.lang,'ru') lang
    FROM uploaded_videos u JOIN media v ON v.id=u.video JOIN media w ON w.id=u.work
    JOIN artists a ON a.id=w.artist_id LEFT JOIN video_locales l ON l.video=v.id
    WHERE u.work=? AND v.artist_id=w.artist_id AND v.kind='artwork_video' AND w.kind='artwork_photo'
    AND v.status IN ('approved','pending') AND (l.parent IS NULL OR EXISTS (
      SELECT 1 FROM media p WHERE p.id=l.parent AND p.status IN ('approved','pending')))
    ORDER BY v.created DESC,v.rowid DESC`)
  const valid = db.prepare(
    "SELECT 1 FROM media w JOIN artists a ON a.id=w.artist_id WHERE w.id=? AND w.status='approved' AND a.status='active'",
  )
  function read(work, published = false) {
    const rows = candidates.all(work)
    const overrides = explicit.all(work)
    const slots = {}
    if (!published || valid.get(work)) {
      for (const row of rows)
        if (!slots[row.lang] && (!published || row.status === 'approved'))
          slots[row.lang] = row
      for (const { lang, video } of overrides) {
        const row = rows.find((r) => r.id === video)
        if (row && (!published || row.status === 'approved')) slots[lang] = row
        else if (!row || row.status !== 'pending') delete slots[lang]
      }
    }
    return {
      slots,
      managed:
        overrides.some((o) => !o.video) ||
        rows.some((r) => r.status === 'approved'),
    }
  }
  function set(work, lang, video) {
    if (!locales.includes(lang) && lang !== 'all')
      throw Error('Invalid language')
    const targets = lang === 'all' ? locales : [lang]
    db.exec('SAVEPOINT assign_slots')
    try {
      for (const code of targets) assign.run(work, code, video || null)
      db.exec('RELEASE assign_slots')
    } catch (error) {
      db.exec('ROLLBACK TO assign_slots; RELEASE assign_slots')
      throw error
    }
  }
  return { read, set }
}
