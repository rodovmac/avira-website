'use client'
import { useEffect, useState } from 'react'
import { Camera, ImagePlus, Video } from 'lucide-react'
import { jpeg, Turns } from './wall'
import css from './wall.module.css'

export const portraitLabel =
  'Личное фото с телефона · QR|תמונת פרופיל מהטלפון · QR|الصورة الشخصية من الهاتف · QR|Profile photo from phone · QR'
export const videoLabel =
  'Видеопрезентация с телефона · QR|סרטון היכרות מהטלפון · QR|فيديو تعريفي من الهاتف · QR|Introduction video from phone · QR'
const limits =
  'До 90 секунд, 100 МБ · MP4, MOV, WebM|עד 90 שניות, 100 MB · MP4, MOV, WebM|حتى 90 ثانية، 100 MB · MP4, MOV, WebM|Up to 90 seconds, 100 MB · MP4, MOV, WebM'
const processing =
  'Обработка файла…|מעבדים את הקובץ…|تجري المعالجة…|Processing file…'
const retry =
  'Не удалось передать файл. Откройте новый QR-код на компьютере.|ההעברה נכשלה. צרו קוד חדש במחשב.|تعذر النقل. أنشئ رمزاً جديداً على الكمبيوتر.|Transfer failed. Generate a new code on the computer.'
const invalid =
  'Код недействителен. Обновите QR-код на компьютере.|הקוד אינו תקף. חדשו אותו במחשב.|الرمز غير صالح. جدّده على الكمبيوتر.|Code expired. Refresh it on the computer.'
const unsupported =
  'Файл не подходит. Проверьте формат, размер и длительность.|בדקו את סוג הקובץ, גודלו ואורכו.|تحقق من النوع والحجم والمدة.|Check the file format, size and duration.'
const fail = (code) =>
  code === 410
    ? invalid
    : [400, 413, 415, 422].includes(code)
      ? unsupported
      : retry
async function transfer(op, key = '', body, headers = {}) {
  const res = await fetch('/api/profile-transfer', {
    method: 'POST',
    headers: { 'x-avira': '1', 'x-transfer': op, 'x-key': key, ...headers },
    body,
    keepalive: op === 'close',
    cache: 'no-store',
  })
  if (!res.ok) throw res.status
  const data = await res.json()
  if (data.error) throw data.error
  return data
}
function watch(key, action, update, error) {
  let active = true,
    timer,
    misses = 0
  async function poll() {
    try {
      const result = await transfer(action, key)
      if (!active) return
      misses = 0
      update(result)
      if (result.done) return
    } catch (e) {
      if (!active) return
      if (typeof e === 'number' || ++misses >= 4) {
        error(fail(e))
        return
      }
    }
    timer = setTimeout(poll, 1500)
  }
  poll()
  return () => {
    active = false
    clearTimeout(timer)
  }
}
const paintingVideoLabel =
  'Ролик картины · QR|סרטון היצירה · QR|فيديو اللوحة · QR|Painting video · QR'
export function ReceiveProfile({
  t,
  kind,
  onUse,
  onCancel,
  artwork = false,
  disabled = false,
}) {
  const video = kind === 'video'
  const [qr, setQR] = useState(''),
    [state, set] = useState({}),
    [error, failWith] = useState(''),
    [attempt, refresh] = useState(0)
  useEffect(() => {
    let live = true,
      reader,
      stop
    const close = () => reader && transfer('close', reader).catch(() => {})
    async function start() {
      setQR('')
      set({})
      failWith('')
      try {
        const lib = await import('qrcode')
        if (!live) return
        const room = await transfer(kind)
        reader = room.reader
        if (!live) {
          close()
          return
        }
        const image = await lib.default.toDataURL(
          location.origin + (artwork ? '/#movie=' : '/#profile=') + room.writer,
          { width: 360, margin: 4 },
        )
        if (!live) return
        setQR(image)
        stop = watch(reader, 'poll', set, failWith)
      } catch (e) {
        if (live) failWith(fail(e))
      }
    }
    start()
    return () => {
      live = false
      stop?.()
      close()
    }
  }, [attempt, kind, artwork])
  return (
    <div className={css.box}>
      <strong>
        {t(artwork ? paintingVideoLabel : video ? videoLabel : portraitLabel)}
      </strong>
      {error ? (
        <p role="alert">{t(error)}</p>
      ) : state.done ? (
        <>
          {video ? (
            <video controls playsInline src={'/api/desk?file=' + state.file} />
          ) : (
            <img
              width="220"
              src={'/api/desk?file=' + state.file}
              alt={t(portraitLabel)}
            />
          )}
          <button
            type="button"
            className="primary"
            disabled={disabled}
            onClick={() => onUse(state.file)}
          >
            {t(
              artwork
                ? 'Добавить ролик|הוספת סרטון|إضافة الفيديو|Add video'
                : 'Добавить в профиль|הוספה לפרופיל|إضافة إلى الملف الشخصي|Add to profile',
            )}
          </button>
          {!artwork && (
            <small>
              {t(
                'После добавления нажмите «Сохранить».|לאחר ההוספה לחצו על שמירה.|بعد الإضافة اضغط حفظ.|After adding, press Save.',
              )}
            </small>
          )}
        </>
      ) : (
        <>
          {qr && (
            <img
              style={{ width: 224, maxWidth: '100%', height: 'auto' }}
              src={qr}
              alt="QR"
            />
          )}
          <small>
            {t(
              'Отсканируйте код телефоном в течение 10 минут. Оставьте это окно открытым.|סרקו בטלפון תוך 10 דקות והשאירו חלון זה פתוח.|امسح الرمز خلال 10 دقائق واترك النافذة مفتوحة.|Scan within 10 minutes. Keep this window open.',
            )}
          </small>
          <span role="status">
            {state.processing
              ? t(processing)
              : state.size
                ? Math.floor((state.offset * 100) / state.size) + '%'
                : state.connected
                  ? t(
                      'Телефон подключён|הטלפון מחובר|الهاتف متصل|Phone connected',
                    )
                  : '…'}
          </span>
        </>
      )}
      {!state.size || error ? (
        <button
          type="button"
          className="link"
          onClick={() => refresh((n) => n + 1)}
        >
          {t('Обновить QR-код|חידוש קוד QR|تجديد الرمز|Refresh QR code')}
        </button>
      ) : null}
      <button type="button" onClick={onCancel}>
        {t('Отменить|ביטול|إلغاء|Cancel')}
      </button>
    </div>
  )
}
export function SendProfile({ t, code, lang, artwork = false }) {
  const [state, set] = useState({}),
    [file, choose] = useState(null),
    [url, preview] = useState(''),
    [error, failWith] = useState(''),
    [busy, wait] = useState(false),
    [progress, update] = useState(0)
  const video = state.kind === 'video'
  useEffect(() => watch(code, 'status', set, failWith), [code])
  useEffect(() => {
    if (!file) return
    const src = URL.createObjectURL(file)
    preview(src)
    return () => URL.revokeObjectURL(src)
  }, [file])
  async function select(e) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    failWith('')
    wait(true)
    choose(null)
    try {
      if (!f.size || f.size > (video ? 104857600 : 25000000)) throw Error()
      choose(video ? f : await jpeg(f))
    } catch {
      failWith(unsupported)
    } finally {
      wait(false)
    }
  }
  async function send() {
    wait(true)
    failWith('')
    try {
      let offset = 0
      while (offset < file.size) {
        const chunk = video ? file.slice(offset, offset + 3000000) : file
        const r = await transfer('part', code, chunk, {
          'x-size': String(file.size),
          'x-offset': String(offset),
        })
        offset = r.offset
        update(Math.floor((offset * 100) / file.size))
      }
    } catch (e) {
      failWith(fail(e))
      wait(false)
    }
  }
  return (
    <main className={css.mobile}>
      {lang}
      <h2>AVIRA</h2>
      {state.kind && (
        <strong>
          {t(artwork ? paintingVideoLabel : video ? videoLabel : portraitLabel)}
        </strong>
      )}
      {state.done ? (
        <p role="status">
          {t(
            artwork
              ? 'Видео передано. На компьютере нажмите «Добавить ролик».|הסרטון הועבר. לחצו במחשב על הוספת סרטון.|تم النقل. اضغط إضافة الفيديو على الكمبيوتر.|Transferred. Click Add video on the computer.'
              : 'Файл передан. На компьютере нажмите «Добавить в профиль», затем «Сохранить».|הקובץ הועבר. במחשב לחצו על הוספה לפרופיל ואז על שמירה.|تم النقل. اضغط إضافة إلى الملف ثم حفظ على الكمبيوتر.|Transferred. On the computer, click Add to profile, then Save.',
          )}
        </p>
      ) : (
        <>
          {state.kind && !state.processing && !state.error && (
            <>
              {video && <small>{t(limits)}</small>}
              {[true, false].map((camera) => (
                <label key={String(camera)}>
                  {camera ? video ? <Video /> : <Camera /> : <ImagePlus />}
                  {t(
                    camera
                      ? video
                        ? 'Записать видео|צילום סרטון|تسجيل فيديو|Record video'
                        : 'Сделать фото|צילום תמונה|التقاط صورة|Take photo'
                      : 'Выбрать из галереи|בחירה מהגלריה|اختيار من المعرض|Choose from gallery',
                  )}
                  <input
                    type="file"
                    disabled={busy}
                    accept={video ? 'video/*' : 'image/*'}
                    capture={camera ? 'user' : undefined}
                    onChange={select}
                  />
                </label>
              ))}
              {file &&
                url &&
                (video ? (
                  <video
                    controls
                    playsInline
                    style={{ width: '100%', maxHeight: '38vh' }}
                    src={url}
                    onLoadedMetadata={(e) => {
                      if (
                        Number.isFinite(e.currentTarget.duration) &&
                        e.currentTarget.duration > 90
                      ) {
                        choose(null)
                        failWith(unsupported)
                      }
                    }}
                  />
                ) : (
                  <>
                    <img src={url} alt={t(portraitLabel)} />
                    <Turns t={t} file={file} onChange={choose} busy={busy} />
                  </>
                ))}
              {file && !busy && (
                <button type="button" className="primary" onClick={send}>
                  {t(
                    'Отправить на компьютер|שליחה למחשב|إرسال إلى الكمبيوتر|Send to computer',
                  )}
                </button>
              )}
            </>
          )}
          {error ? (
            <p role="alert">{t(error)}</p>
          ) : (
            <span role="status">
              {state.processing || progress === 100
                ? t(processing)
                : busy
                  ? progress + '%'
                  : !state.kind
                    ? '…'
                    : ''}
            </span>
          )}
        </>
      )}
    </main>
  )
}
