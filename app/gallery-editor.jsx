'use client'
import { useState, useRef, useEffect } from 'react'
import { MonitorUp, QrCode } from 'lucide-react'
import { PaintingScript } from './painting-script'
import { hasSpeech } from './detect-speech.mjs'
import { names } from './video-slots'
import { MusicLibrary, selectedMusic, autoMusic } from './music-library'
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
const voiceOptions = [
  'Без озвучки|ללא קריינות|بدون تعليق|No narration',
  'Озвучка с ИИ · 4 языка|קריינות AI · 4 שפות|تعليق آلي · ٤ لغات|AI voice · 4 languages',
  'Голос автора|קול האמן|صوت الفنان|Artist’s voice',
]
const load = (url) => {
  const img = new Image()
  img.src = url
  return img.decode().then(() => img)
}
export function GalleryEditor({ doc, t, initial, busy, slideshow, batch }) {
  const photo = doc.photos[0]
  const seed = Array.from(photo || '').reduce(
    (n, c) => (n * 31 + c.charCodeAt(0)) >>> 0,
    0,
  )
  const [room, pick] = useState(seed % rooms.length),
    [frame, trim] = useState(1),
    [group, filter] = useState(-1),
    [size, scale] = useState(0.94),
    [move, motion] = useState(true)
  const [choice, select] = useState(0),
    [duration, time] = useState(30),
    [targets, dest] = useState(Object.keys(names)),
    [side, position] = useState('right'),
    [remove, cut] = useState(false)
  const [media, attach] = useState(null),
    [audio, audioFile] = useState(null),
    [prompt, write] = useState(''),
    [qr, phone] = useState(false)
  const [rev, approve] = useState(0),
    [working, work] = useState(false),
    [recording, record] = useState(false),
    [music, file] = useState(null),
    [volume, gain] = useState(0.3),
    [loading, wait] = useState(false),
    [rights, agree] = useState(false)
  const [images, setImages] = useState(null),
    [error, warn] = useState(''),
    [clip, save] = useState(null),
    [percent, tick] = useState(null),
    [status, report] = useState('')
  const input = useRef(),
    canvas = useRef(),
    job = useRef(),
    player = useRef(),
    result = useRef(),
    cache = useRef(new Map()),
    stage = useRef()
  const [original, keep] = useState(false),
    [checking, check] = useState(false)
  const mode = original ? 3 : choice
  useEffect(() => {
    if (!media) {
      keep(false)
      check(false)
      return
    }
    const ctrl = new AbortController()
    const signal = ctrl.signal
    check(true)
    async function detect() {
      try {
        const f =
          media.blob ||
          (await fetch(media.url, { signal }).then((r) => r.blob()))
        const result = await hasSpeech(f, signal)
        if (!signal.aborted) keep(result)
      } catch {
        if (!signal.aborted)
          keep(
            !!player.current?.audioTracks?.length ||
              !!player.current?.webkitAudioDecodedByteCount,
          )
      } finally {
        if (!signal.aborted) check(false)
      }
    }
    detect()
    return () => ctrl.abort()
  }, [media])
  const running = percent !== null
  const lock = checking || running || recording || busy || loading || working
  const url = atlasURL(room)
  const scene = {
    room,
    frame,
    size,
    move,
    duration,
    side,
    remove: !!media && remove,
    src: media?.url,
    original: mode === 3,
    presenter: !!media,
    volume,
    plain: true,
  }
  useEffect(() => {
    save(null)
  }, [
    room,
    frame,
    size,
    move,
    duration,
    volume,
    mode,
    side,
    remove,
    music,
    media,
    audio,
    initial,
    photo,
    rev,
  ])
  useEffect(() => () => job.current?.abort(), [])
  useEffect(
    () => () => {
      if (media?.blob) URL.revokeObjectURL(media.url)
    },
    [media],
  )
  useEffect(
    () => () => {
      if (audio) URL.revokeObjectURL(audio.url)
    },
    [audio],
  )
  useEffect(
    () => () => clip?.forEach((c) => URL.revokeObjectURL(c.url)),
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
                'Фото недоступно|תמונה לא זמינה|الصورة غير متاحة|Image unavailable',
              ),
            )
        })
    return () => {
      live = false
    }
  }, [url, photo])
  function refresh() {
    if (!running && images && canvas.current)
      paintGallery(
        canvas.current.getContext('2d'),
        images.atlas,
        images.art,
        scene,
        0,
        media ? player.current : null,
      )
  }
  useEffect(() => {
    refresh()
  })
  function changeMedia(f) {
    if (
      f &&
      typeof f !== 'string' &&
      (f.size > 104857600 ||
        !(
          /\.(mov|mp4|webm)$/i.test(f.name || '') ||
          /^video\/(mp4|webm|quicktime)/i.test(f.type)
        ))
    ) {
      warn(
        t(
          'Проверьте формат и размер видео.|בדקו פורמט וגודל.|تحقق من حجم ونوع الفيديو.|Check video format and size.',
        ),
      )
      return
    }
    attach(
      f
        ? typeof f === 'string'
          ? { url: '/api/desk?file=' + encodeURIComponent(f) }
          : { url: URL.createObjectURL(f), blob: f }
        : null,
    )
    keep(false)
    phone(false)
    warn('')
  }
  async function make() {
    const ctrl = (job.current = new AbortController())
    const signal = ctrl.signal
    document
      .querySelectorAll('dialog[open] video, dialog[open] audio')
      .forEach((el) => el.pause())
    save(null)
    warn('')
    tick(0)
    report('')
    stage.current.open = true
    canvas.current.scrollIntoView({ block: 'center' })
    try {
      const bed = music || (await autoMusic(seed, signal))
      const voices = []
      if (mode === 1) {
        for (const lang of ['ru', 'en', 'he', 'ar']) {
          const key = [doc.id, photo, initial, rev, lang].join(':')
          report(
            t('Озвучка|קריינות|التعليق|Narration') +
              ' · ' +
              lang.toUpperCase() +
              ' · ' +
              (voices.length + 1) +
              '/4',
          )
          if (!cache.current.has(key)) {
            const r = await fetch('/api/desk?script=1', {
              signal,
              method: 'POST',
              headers: { 'x-avira': '1', 'content-type': 'application/json' },
              body: JSON.stringify({
                id: doc.id,
                photo,
                lang: initial,
                op: 'speech',
                rev,
                target: lang,
              }),
            })
            if (!r.ok) throw r.status
            cache.current.set(key, await r.blob())
          }
          voices.push({ lang, file: cache.current.get(key) })
        }
      } else
        voices.push({ lang: initial, file: mode === 2 ? audio.blob : null })
      signal.throwIfAborted()
      report(t('Монтаж|עריכה|مونتاج|Rendering'))
      const out = await exportClip(
        canvas.current,
        { ...scene, ...images, voices, music: bed },
        ctrl,
        tick,
      )
      if (!signal.aborted) {
        save(out.map((c) => ({ ...c, url: URL.createObjectURL(c.blob) })))
        requestAnimationFrame(() =>
          result.current?.scrollIntoView({ block: 'center' }),
        )
      }
    } catch (e) {
      if (!signal.aborted)
        warn(
          t(
            e === 429
              ? 'Лимит озвучки. Попробуйте позже, оставив редактор открытым. Готовые дорожки сохранятся.|מגבלת קריינות. נסו מאוחר יותר בלי לסגור.|بلغت الحد. أعد المحاولة دون الإغلاق.|Voice quota reached. Retry later without closing to reuse completed tracks.'
              : e === 422
                ? 'Запись слишком длинная. Сократите текст или запись.|קצרו את הטקסט או ההקלטה.|قصّر النص أو التسجيل.|Shorten the text or recording.'
                : e === 409
                  ? 'Откройте картину заново и утвердите текст.|פתחו מחדש ואשרו את הטקסט.|أعد الفتح واعتمد النص.|Reopen and approve the text.'
                  : 'Не удалось собрать клип. Проверьте файлы и соединение, оставьте вкладку открытой и повторите.|לא ניתן ליצור סרטון. בדקו חיבור וקבצים והשאירו לשונית פתוחה.|تحقق من الاتصال والملفات واترك الصفحة مفتوحة.|Check files and connection. Keep the tab visible and retry.',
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
          'Добавьте фото картины.|הוסיפו תמונה.|أضف صورة اللوحة.|Add a photo of the artwork.',
        )}
      </p>
    )
  return (
    <section className={s.gallery}>
      <details className={s.step} hidden={original} open>
        <summary>
          1 · {t('Озвучка|קריינות|التعليق الصوتي|Narration')}{' '}
          <small>{t(voiceOptions[choice])}</small>
        </summary>
        <div className={s.settings}>
          <div className={s.actions}>
            {voiceOptions.map((x, i) => (
              <button
                type="button"
                key={i}
                disabled={lock}
                aria-pressed={mode === i}
                onClick={() => select(i)}
              >
                {t(x)}
              </button>
            ))}
          </div>
          {choice === 1 && (
            <>
              <small>
                {t(
                  'Один утверждённый текст для четырёх роликов · русский, английский, иврит и арабский|טקסט אחד לארבעה סרטונים · רוסית, אנגלית, עברית וערבית|نص واحد لأربعة فيديوهات · الروسية والإنجليزية والعبرية والعربية|One approved text for four videos · Russian, English, Hebrew and Arabic',
                )}
              </small>
              <PaintingScript
                key={[doc.id, photo, initial].join(':')}
                id={doc.id}
                photo={photo}
                lang={initial}
                t={t}
                disabled={running || busy}
                onWorking={work}
                onApproved={approve}
              />
            </>
          )}
          {choice === 2 && (
            <>
              <label>
                {t(
                  'Телесуфлёр · по желанию|טלפרומפטר · לא חובה|الملقن · اختياري|Optional teleprompter',
                )}
                <textarea
                  value={prompt}
                  disabled={lock}
                  onChange={(e) => write(e.target.value)}
                />
              </label>
              {!running && !busy && (
                <GalleryCamera
                  voice
                  t={t}
                  duration={85}
                  text={prompt}
                  onBusy={record}
                  onFile={(f) =>
                    audioFile({ blob: f, url: URL.createObjectURL(f) })
                  }
                />
              )}
              {audio && <audio src={audio.url} controls />}
              <small>
                {t(
                  'До 85 секунд. Один голос для всех выбранных языков.|עד 85 שניות. קול אחד לכל השפות שנבחרו.|حتى 85 ثانية. صوت واحد لكل اللغات المحددة.|Up to 85 seconds. One recording for all selected languages.',
                )}
              </small>
            </>
          )}
        </div>
      </details>
      <details className={s.step}>
        <summary>
          2 · {t('Видео автора|סרטון האמן|فيديو الفنان|Artist video')}{' '}
          <small>
            {media ? '✓' : t('Без видео|ללא סרטון|بدون فيديو|No video')}
          </small>
        </summary>
        <div className={s.settings}>
          <small>
            {t(
              'MP4, MOV, WebM · до 90 секунд, 100 МБ. При обнаружении речи отдельная озвучка скрывается.|MP4, MOV, WebM · עד 90 שניות, 100 MB. בזיהוי דיבור הקריינות מוסתרת.|MP4, MOV, WebM · حتى 90 ثانية، 100 MB. يختفي التعليق عند رصد الكلام.|MP4, MOV, WebM · up to 90 seconds, 100 MB. Speech hides separate narration.',
            )}
          </small>
          <div className={s.controls}>
            <input
              ref={input}
              type="file"
              hidden
              style={{ display: 'none' }}
              disabled={lock}
              accept="video/mp4,video/quicktime,video/webm,.mov"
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
              {t(
                'С телефона по QR-коду|מהטלפון בקוד QR|من الهاتف برمز QR|From phone via QR code',
              )}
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
          {checking && (
            <small role="status">
              {t(
                'Проверяем речь в видео…|בדיקת דיבור…|فحص الكلام…|Checking for speech…',
              )}
            </small>
          )}
          {media && !checking && (
            <label className={s.check}>
              <input
                type="checkbox"
                checked={original}
                onChange={(e) => keep(e.target.checked)}
                disabled={lock}
              />
              {t(
                'В видео есть речь · сохранить исходный звук|יש דיבור בסרטון · שמירת השמע המקורי|الفيديو يحتوي كلامًا · احتفظ بالصوت الأصلي|Video contains speech · retain original audio',
              )}
            </label>
          )}
          {media && (
            <>
              <video
                ref={player}
                controls
                playsInline
                src={media.url}
                onLoadedMetadata={(e) => {
                  const d = e.currentTarget.duration
                  if (d > 90.05) {
                    changeMedia(null)
                    warn(
                      t(
                        'Видео длиннее 90 секунд|הסרטון ארוך מ-90 שניות|أطول من 90 ثانية|Video exceeds 90 seconds',
                      ),
                    )
                  } else if (Number.isFinite(d))
                    time(Math.max(10, Math.min(90, Math.ceil(d))))
                }}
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
          {media && (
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
        </div>
      </details>
      <details className={s.step}>
        <summary>
          3 · {t('Музыка|מוזיקה|الموسيقى|Music')}{' '}
          <small>
            {music
              ? '✓'
              : t(
                  'Автоматически · CC0|אוטומטי · CC0|تلقائي · CC0|Automatic · CC0',
                )}
          </small>
        </summary>
        <div className={s.settings}>
          <MusicLibrary
            automatic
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
                    disabled={lock}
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
        </div>
      </details>
      <details className={s.step} ref={stage}>
        <summary>
          4 · {t('Шаблон|תבנית|القالب|Template')}{' '}
          <small>{t(rooms[room][1])}</small>
        </summary>
        <div className={s.settings}>
          <label>
            {t(
              'Длительность, с · продлим до конца озвучки|משך בשניות · מתארך לפי הקריינות|المدة بالثواني · تمتد لنهاية التعليق|Seconds · extended to fit speech',
            )}
            <select
              disabled={lock}
              value={duration}
              onChange={(e) => time(+e.target.value)}
            >
              {Array.from(new Set([10, 15, 30, 45, 60, 90, duration]))
                .sort((a, b) => a - b)
                .map((n) => (
                  <option key={n}>{n}</option>
                ))}
            </select>
          </label>
          {doc.photos.length > 1 && (
            <button
              type="button"
              className="secondary"
              disabled={lock}
              onClick={slideshow}
            >
              {t(
                'Открыть отдельный редактор слайд-шоу|עורך מצגות נפרד|محرر الشرائح المنفصل|Open separate slideshow editor',
              )}
            </button>
          )}
          <div className={s.layout}>
            <div className={s.stage}>
              <canvas
                ref={canvas}
                width={720}
                height={960}
                aria-label={t(rooms[room][1])}
              />
              <strong>{t(rooms[room][1])}</strong>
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
        </div>
      </details>
      <small>
        {t(
          'Оставьте вкладку открытой до конца монтажа. Видео автора обрезается по длине клипа.|השאירו את הלשונית פתוחה. סרטון האמן ייחתך לפי האורך.|اترك الصفحة مفتوحة. يُقص فيديو الفنان حسب المدة.|Keep this tab visible. Artist video is trimmed to clip length.',
        )}
      </small>
      {running ? (
        <button
          type="button"
          className="secondary"
          onClick={() => job.current?.abort()}
        >
          {status} · {percent}% · {t('Остановить|עצירה|إيقاف|Stop')}
        </button>
      ) : (
        <button
          type="button"
          disabled={
            lock ||
            !images ||
            (mode === 1 && !rev) ||
            (mode === 2 && !audio) ||
            (mode === 3 && !media) ||
            !!(music && !rights && !selectedMusic(music))
          }
          className="primary"
          onClick={make}
        >
          {t('Сгенерировать ролик|יצירת סרטון|إنشاء الفيديو|Generate video')}
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {clip && (
        <div className={s.result} ref={result}>
          <div className={s.controls}>
            {clip.map((c) => (
              <div key={c.lang}>
                {clip.length > 1 && <strong>{t(names[c.lang])}</strong>}
                <video playsInline controls src={c.url} />
              </div>
            ))}
          </div>
          <fieldset disabled={lock} className={s.settings}>
            <legend>
              {t(
                'Языки сайта для загрузки|שפות האתר להעלאה|لغات الموقع للتحميل|Website languages for upload',
              )}
            </legend>
            {clip.length === 1 && (
              <small>
                {t(
                  'Один ролик без перевода во всех отмеченных ячейках.|אותו סרטון ללא תרגום בכל המשבצות שנבחרו.|نفس الفيديو دون ترجمة في الخانات المحددة.|Same video without translation in every selected slot.',
                )}
              </small>
            )}
            <div className={s.actions}>
              {Object.keys(names).map((lang) => (
                <label key={lang} className={s.check}>
                  <input
                    type="checkbox"
                    checked={targets.includes(lang)}
                    onChange={(e) =>
                      dest(
                        e.target.checked
                          ? [...targets, lang]
                          : targets.filter((x) => x !== lang),
                      )
                    }
                  />
                  {t(names[lang])}
                </label>
              ))}
            </div>
          </fieldset>
          <button
            type="button"
            className="primary"
            disabled={lock || targets.length === 0}
            onClick={async () => {
              const ok = await batch(
                targets.map((lang) => ({
                  lang,
                  blob: (clip.length === 1
                    ? clip[0]
                    : clip.find((c) => c.lang === lang)
                  ).blob,
                })),
              )
              if (ok === false)
                warn(
                  t(
                    'Загрузка не завершена. Проверьте файлы и повторите.|ההעלאה לא הסתיימה.|لم يكتمل التحميل.|Upload incomplete. Check files and retry.',
                  ),
                )
            }}
          >
            {t('Загрузить|העלאה|تحميل|Upload')}
            {' · ' + targets.length}
          </button>
        </div>
      )}
    </section>
  )
}
