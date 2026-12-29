'use client'
import { useState, useRef, useEffect } from 'react'
import { MonitorUp, QrCode } from 'lucide-react'
import { local } from '../deploy/admin/desk-fields.mjs'
import { SlotTarget } from './video-slots'
import { MusicLibrary, selectedMusic } from './music-library'
import { ReceiveProfile } from './profile-transfer'
import { GalleryCamera } from './gallery-camera'
import { groups, rooms, atlasURL } from './gallery-rooms.mjs'
import { paintGallery } from './gallery-render.mjs'
import { exportClip } from './gallery-export.mjs'
import s from './gallery.module.css'

const frames = [
  'Без рамы|ללא מסגרת|بدون إطار|Unframed',
  'Золото|זהב|ذهبي|Gold',
  'Орех|אגוז|جوز|Walnut',
  'Графит|גרפיט|غرافيت|Graphite',
  'Белая|לבן|أبيض|White',
]
const modes = [
  'Только картина|יצירה בלבד|اللوحة فقط|Artwork only',
  'Художник в кадре|האמן בתמונה|الفنان في المشهد|Artist on screen',
  'Закадровый голос|קריינות|تعليق صوتي|Voice-over',
]
const load = (url) => {
  const img = new Image()
  img.src = url
  return img.decode().then(() => img)
}
export function GalleryEditor({ doc, t, initial, busy, upload }) {
  const [group, filter] = useState(-1),
    [room, pick] = useState(0),
    [frame, trim] = useState(1),
    [size, scale] = useState(0.94),
    [mode, select] = useState(0),
    [duration, time] = useState(30),
    [move, motion] = useState(true)
  const [target, dest] = useState(initial),
    [side, position] = useState('right'),
    [remove, cut] = useState(false),
    [qr, phone] = useState(false)
  const [media, attach] = useState(null),
    [recording, record] = useState(false),
    [prompt, write] = useState(''),
    [caption, words] = useState(local(doc, initial).caption || '')
  const [music, file] = useState(null),
    [volume, gain] = useState(0.3),
    [loading, wait] = useState(false),
    [rights, agree] = useState(false)
  const [images, setImages] = useState(null),
    [error, warn] = useState(''),
    [clip, save] = useState(null),
    [percent, tick] = useState(null)
  const input = useRef(),
    canvas = useRef(),
    job = useRef(),
    player = useRef(),
    result = useRef()
  useEffect(() => {
    save(null)
  }, [room, frame, size, move, duration, volume, mode, side, remove, music, media, caption, initial, doc.photos[0]])
  const running = percent !== null
  const lock = running || recording || busy || loading
  const value = local(doc, initial),
    photo = doc.photos[0],
    url = atlasURL(room)
  const source = mode ? media?.url : null
  const scene = {
    room,
    frame,
    size,
    move,
    duration,
    side,
    remove,
    src: source,
    voice: mode === 2,
    presenter: mode === 1 && !!source,
    music,
    volume,
    title: value.title,
    author: value.author,
    lang: initial,
    lines: caption.match(/.{1,47}(?:\s|$)|\S{1,47}/gu) || [],
  }
  useEffect(
    () => () => {
      job.current?.abort()
    },
    [],
  )
  useEffect(
    () => () => {
      if (media?.blob) URL.revokeObjectURL(media.url)
    },
    [media],
  )
  useEffect(
    () => () => {
      if (clip) URL.revokeObjectURL(clip.url)
    },
    [clip],
  )
  useEffect(() => {
    let live = true
    setImages(null)
    if (photo)
      Promise.all([
        load(url),
        load('/api/desk?file=' + encodeURIComponent(photo)),
      ])
        .then(([atlas, art]) => {
          if (live) setImages({ atlas, art })
        })
        .catch(() => {
          if (live)
            warn(
              t(
                'Фото недоступно|התמונה אינה זמינה|الصورة غير متاحة|Image unavailable',
              ),
            )
        })
    return () => {
      live = false
    }
  }, [url, photo])
  useEffect(() => {
    if (!running && images && canvas.current)
      paintGallery(
        canvas.current.getContext('2d'),
        images.atlas,
        images.art,
        scene,
        0,
        mode === 1 ? player.current : null,
      )
  })
  useEffect(() => {
    if (!doc.id || !photo) return
    let active = true
    fetch('/api/desk?script=1', {
      method: 'POST',
      headers: { 'x-avira': '1', 'content-type': 'application/json' },
      body: JSON.stringify({ id: doc.id, photo, op: 'load', lang: initial }),
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((x) => {
        if (active && x?.approved && x.narration) write((old) => old || x.narration)
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [doc.id, photo, initial])
  function changeMedia(f) {
    if (f && mode === 0) select(1)
    attach(
      f
        ? typeof f === 'string'
          ? { url: '/api/desk?file=' + encodeURIComponent(f) }
          : { url: URL.createObjectURL(f), blob: f }
        : null,
    )
    phone(false)
    warn('')
    save(null)
  }
  function refresh() {
    if (!running && images && mode === 1 && player.current)
      paintGallery(
        canvas.current.getContext('2d'),
        images.atlas,
        images.art,
        scene,
        0,
        player.current,
      )
  }
  async function make() {
    player.current?.pause()
    save(null)
    warn('')
    tick(0)
    canvas.current.scrollIntoView({ block: 'center' })
    const ctrl = (job.current = new AbortController())
    try {
      const blob = await exportClip(
        canvas.current,
        { ...scene, ...images },
        ctrl,
        tick,
      )
      if (!ctrl.signal.aborted) {
        save({ url: URL.createObjectURL(blob), blob })
        requestAnimationFrame(() =>
          result.current?.scrollIntoView({ block: 'center' }),
        )
      }
    } catch {
      if (!ctrl.signal.aborted)
        warn(
          t(
            'Не удалось создать клип. Оставьте вкладку открытой, проверьте видео или отключите удаление фона.|לא ניתן ליצור סרטון. השאירו את הלשונית פתוחה, בדקו את הסרטון או בטלו הסרת רקע.|تعذر إنشاء المقطع. أبق الصفحة مفتوحة وتحقق من الفيديو أو أوقف إزالة الخلفية.|Could not render. Keep this tab visible, check the video or disable background removal.',
          ),
        )
    } finally {
      job.current = null
      tick(null)
    }
  }
  if (!photo)
    return (
      <p>
        {t(
          'Добавьте фото картины.|הוסיפו תמונה.|أضف صورة اللوحة.|Add an artwork photo.',
        )}
      </p>
    )
  return (
    <section className={s.gallery}>
      <div className={s.sources}>
        <strong>
          {t('Загрузить видео для монтажа|העלאת סרטון לעריכה|تحميل فيديو للمونتاج|Upload video for editing')}
        </strong>
        <div className={s.controls}>
          <input
            ref={input}
            type="file"
            hidden
            style={{ display: 'none' }}
            disabled={lock}
            accept={mode === 2 ? 'audio/*,video/*' : 'video/*'}
            onChange={(e) => {
              const f = e.target.files[0]
              if (f) changeMedia(f)
              e.target.value = ''
            }}
          />
          <button
            type="button"
            className="primary"
            disabled={lock}
            onClick={() => input.current.click()}
          >
            <MonitorUp size={19} aria-hidden="true" />
            {t('С компьютера|מהמחשב|من الكمبيوتر|From computer')}
          </button>
          <button
            className="secondary"
            type="button"
            disabled={lock}
            aria-expanded={qr}
            onClick={() => phone(!qr)}
          >
            <QrCode size={19} aria-hidden="true" />
            {t('С телефона по QR-коду|מהטלפון בקוד QR|من الهاتف برمز QR|From phone via QR code')}
          </button>
        </div>
        {qr && (
          <ReceiveProfile
            kind="video"
            artwork
            t={t}
            disabled={lock}
            onUse={changeMedia}
            onCancel={() => phone(false)}
          />
        )}
        {media && mode !== 0 && (
          <small role="status">
            {t('Запись добавлена|ההקלטה נוספה|تمت إضافة التسجيل|Recording added')} · {t(modes[mode])}
          </small>
        )}
      </div>
      <div className={s.layout}>
        <div className={s.stage}>
          <canvas
            ref={canvas}
            width={720}
            height={960}
            aria-label={t(rooms[room][1])}
          />
          <strong>{t(rooms[room][1])}</strong>
          {running && (
            <>
              <progress value={percent} max={100} />
              <button
                type="button"
                className="secondary"
                onClick={() => job.current?.abort()}
              >
                {t('Остановить|עצירה|إيقاف|Stop')} · {percent}%
              </button>
            </>
          )}
        </div>
        <fieldset disabled={lock} className={s.settings}>
          <label>
            {t('Интерьер|חלל|الداخلية|Interior')}
            <select
              value={group}
              onChange={(e) => {
                const g = +e.target.value
                filter(g)
                if (g !== -1 && rooms[room][0] !== g)
                  pick(rooms.findIndex((r) => r[0] === g))
              }}
            >
              <option value="-1">
                {t('Все интерьеры|כל החללים|كل الأماكن|All interiors')} · 30
              </option>
              {groups.map((g, i) => (
                <option key={i} value={i}>
                  {t(g)}
                </option>
              ))}
            </select>
          </label>
          <div className={s.rooms}>
            {rooms.map(
              ([g, label], i) =>
                (group === -1 || group === g) && (
                  <button
                    type="button"
                    aria-pressed={i === room}
                    key={i}
                    onClick={() => pick(i)}
                  >
                    <span
                      style={{
                        backgroundImage: 'url(' + atlasURL(i) + ')',
                        backgroundPosition:
                          ((i % 4) * 100) / 3 +
                          '% ' +
                          (i % 8 < 4 ? 0 : 100) +
                          '%',
                      }}
                    />
                    {t(label)}
                  </button>
                ),
            )}
          </div>
          <div className={s.controls}>
            <label>
              {t('Рама|מסגרת|الإطار|Frame')}
              <select value={frame} onChange={(e) => trim(+e.target.value)}>
                {frames.map((x, i) => (
                  <option key={i} value={i}>
                    {t(x)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('Размер картины|גודל היצירה|حجم اللوحة|Art size')}
              <input
                type="range"
                min=".55"
                max="1"
                step=".01"
                value={size}
                onChange={(e) => scale(+e.target.value)}
              />
            </label>
          </div>
          <label>
            <input
              type="checkbox"
              checked={move}
              onChange={(e) => motion(e.target.checked)}
            />{' '}
            {t('Плавное приближение|תקריב הדרגתי|تقريب تدريجي|Slow zoom')}
          </label>
        </fieldset>
      </div>
      <div className={s.controls}>
        <label>
          {t('Формат клипа|סוג הסרטון|نوع الفيديو|Clip style')}
          <select
            value={mode}
            disabled={lock}
            onChange={(e) => {
              select(+e.target.value)
              phone(false)
              save(null)
            }}
          >
            {modes.map((x, i) => (
              <option key={i} value={i}>
                {t(x)}
              </option>
            ))}
          </select>
        </label>
        <label>
          {t('Длительность, с|משך בשניות|المدة بالثواني|Seconds')}
          <select
            disabled={lock}
            value={duration}
            onChange={(e) => time(+e.target.value)}
          >
            {[10, 15, 30, 45, 60].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
      </div>
      {mode !== 0 && (
        <>
          {media && (
            <>
              <video
                ref={player}
                controls
                playsInline
                src={media.url}
                onLoadedData={refresh}
                onSeeked={refresh}
                onError={() =>
                  warn(
                    t(
                      'Проверьте формат файла.|בדקו את הקובץ.|تحقق من الملف.|Check file format.',
                    ),
                  )
                }
              />
              <button
                type="button"
                className="link"
                disabled={lock}
                onClick={() => changeMedia(null)}
              >
                {t('Убрать запись|הסרת הקלטה|إزالة التسجيل|Remove recording')}
              </button>
            </>
          )}
          {mode === 1 && (
            <div className={s.controls}>
              <label>
                {t(
                  'Положение художника|מיקום האמן|موضع الفنان|Artist position',
                )}
                <select
                  disabled={lock}
                  value={side}
                  onChange={(e) => position(e.target.value)}
                >
                  <option value="left">{t('Слева|משמאל|يسار|Left')}</option>
                  <option value="right">{t('Справа|מימין|يمين|Right')}</option>
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  disabled={lock}
                  checked={remove}
                  onChange={(e) => cut(e.target.checked)}
                />{' '}
                {t(
                  'Убрать фон при монтаже · бета|הסרת רקע בעריכה · בטא|إزالة الخلفية عند التحرير · تجريبي|Remove background on render · beta',
                )}
              </label>
            </div>
          )}
          <label>
            {t(
              'Телесуфлёр · текст для чтения|טלפרומפטר · טקסט לקריאה|الملقن · نص للقراءة|Teleprompter · reading text',
            )}
            <textarea
              rows={4}
              dir="auto"
              disabled={lock}
              value={prompt}
              onChange={(e) => write(e.target.value)}
            />
          </label>
          {!running && !busy && (
            <GalleryCamera
              voice={mode === 2}
              t={t}
              duration={duration}
              text={prompt}
              onBusy={record}
              onFile={changeMedia}
            />
          )}
          <small>
            {t(
              'Запись обрезается по длине клипа. Для съёмки держитесь в центре кадра.|ההקלטה נחתכת לאורך הסרטון. הישארו במרכז הפריים.|يقص التسجيل حسب المدة. ابق وسط الإطار.|Recording is trimmed to clip length. Stay centered in the frame.',
            )}
          </small>
        </>
      )}
      <label>
        {t('Текст на экране|טקסט על המסך|نص على الشاشة|On-screen text')}
        <textarea
          dir="auto"
          rows={2}
          maxLength={1200}
          disabled={lock}
          value={caption}
          onChange={(e) => words(e.target.value)}
        />
      </label>
      <MusicLibrary
        file={music}
        choose={(f) => {
          file(f)
          agree(false)
          save(null)
        }}
        t={t}
        disabled={lock}
        loading={wait}
      />
      <label>
        {t('Своя музыка|מוזיקה אישית|موسيقاك|Own music')}
        <input
          type="file"
          accept="audio/*"
          disabled={lock}
          onChange={(e) => {
            if (e.target.files[0]) {
              file(e.target.files[0])
              agree(false)
              save(null)
            }
            e.target.value = ''
          }}
        />
      </label>
      {music && (
        <>
          <label>
            {t('Громкость музыки|עוצמת מוזיקה|مستوى الموسيقى|Music level')}
            <input
              type="range"
              min="0"
              max="1"
              step=".01"
              value={volume}
              disabled={lock}
              onChange={(e) => gain(+e.target.value)}
            />
          </label>
          {!selectedMusic(music) && (
            <label>
              <input
                type="checkbox"
                checked={rights}
                onChange={(e) => agree(e.target.checked)}
              />
              {t(
                'У меня есть права на музыку|יש לי זכויות למוזיקה|لدي حقوق الموسيقى|I have music rights',
              )}
            </label>
          )}
        </>
      )}
      <small>
        {t(
          'Во время монтажа оставьте вкладку открытой.|השאירו לשונית זו פתוחה בעת העריכה.|أبقِ الصفحة مفتوحة أثناء التحرير.|Keep this tab visible while rendering.',
        )}
      </small>
      <button
        className="primary"
        type="button"
        onClick={make}
        disabled={
          lock ||
          !images ||
          (mode !== 0 && !source) ||
          (mode === 1 && media?.blob?.type.startsWith('audio/')) ||
          !!(music && !rights && !selectedMusic(music))
        }
      >
        {t(
          'Создать и просмотреть клип|יצירת סרטון ותצוגה|إنشاء ومعاينة المقطع|Render and preview clip',
        )}
      </button>
      {error && <p role="alert">{error}</p>}
      {clip && (
        <div ref={result} className={s.result}>
          <video controls playsInline src={clip.url} />
          <SlotTarget value={target} onChange={dest} t={t} disabled={lock} />
          <button
            type="button"
            className="primary"
            disabled={lock}
            onClick={() => upload(clip.blob, initial, target)}
          >
            {t(
              'Добавить ролик в карточку|הוספת סרטון לכרטיס|إضافة الفيديو للبطاقة|Attach video to card',
            )}
          </button>
        </div>
      )}
    </section>
  )
}
