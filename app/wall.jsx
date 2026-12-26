'use client'
import { useState, useEffect } from 'react'
import { QrCode, Camera, ImagePlus } from 'lucide-react'
import css from './wall.module.css'

const expired =
  'Код недействителен. Откройте новый QR-код на компьютере.|הקוד לא בתוקף. צרו קוד חדש במחשב.|الرمز غير صالح. أنشئ رمزًا جديدًا على الكمبيوتر.|Open a new QR code on your computer.'
const failed =
  'Не удалось подключиться. Повторите попытку.|החיבור נכשל. נסו שוב.|تعذر الاتصال. حاول مرة أخرى.|Connection failed. Try again.'
async function post(op, key = '', body) {
  const response = await fetch('/api/wall', {
    method: 'POST',
    headers: { 'x-avira': '1', 'x-wall-action': op, 'x-wall-key': key },
    body,
    cache: 'no-store',
    keepalive: op === 'close',
  })
  if (!response.ok) throw new Error(response.status === 410 ? expired : failed)
  return response.headers.get('content-type') === 'image/jpeg'
    ? response.blob()
    : response.json()
}

export function ReceiveWall({ t, onPhoto, artwork = false }) {
  const [session, set] = useState(null),
    [busy, wait] = useState(false),
    [status, msg] = useState(''),
    [seconds, tick] = useState(600)
  useEffect(() => {
    if (!session) return
    let live = true,
      pending = false
    const timer = setInterval(async () => {
      const left = Math.ceil((session.until - Date.now()) / 1000)
      tick(Math.max(0, left))
      if (left <= 0) {
        set(null)
        msg(expired)
        return
      }
      if (pending) return
      pending = true
      try {
        const result = await post('poll', session.reader)
        if (!live) return
        if (result instanceof Blob) {
          onPhoto(
            artwork
              ? new File([result], 'artwork.jpg', { type: 'image/jpeg' })
              : URL.createObjectURL(result),
          )
          set(null)
          msg('Фото получено|התמונה התקבלה|تم استلام الصورة|Photo received')
        } else msg('')
      } catch (e) {
        if (live) {
          msg(e.message)
          if (e.message === expired) set(null)
        }
      } finally {
        pending = false
      }
    }, 2000)
    return () => {
      live = false
      clearInterval(timer)
      post('close', session.reader).catch(() => {})
    }
  }, [session])
  useEffect(() => {
    if (!artwork) return
    const delay = setTimeout(() => open(), 0)
    return () => clearTimeout(delay)
  }, [artwork])
  async function open() {
    set(null)
    wait(true)
    msg('')
    try {
      const qr = await import('qrcode')
      const { reader, writer } = await post('start')
      const image = await qr.default.toDataURL(
        location.origin + (artwork ? '/#art=' : '/#wall=') + writer,
        { width: 360, margin: 4 },
      )
      tick(600)
      set({ reader, image, until: Date.now() + 600000 })
    } catch (e) {
      msg(e.message === expired ? expired : failed)
    } finally {
      wait(false)
    }
  }
  return (
    <div className={css.box}>
      <button type="button" className="primary" disabled={busy} onClick={open}>
        <QrCode size={20} />
        {t(
          session
            ? 'Обновить QR-код|חידוש קוד QR|تجديد رمز QR|Refresh QR code'
            : 'С телефона по QR-коду|מהטלפון בקוד QR|من الهاتف عبر رمز QR|From phone via QR code',
        )}
      </button>
      {session && (
        <>
          <img width="216" height="216" src={session.image} alt="QR" />
          <strong dir="ltr">
            {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}
          </strong>
          <span>
            {t(
              artwork
                ? 'Отсканируйте код телефоном. Сфотографируйте картину или выберите её из галереи и нажмите «Отправить на компьютер». Оставьте это окно открытым.|סרקו בטלפון, צלמו את היצירה או בחרו תמונה ושלחו למחשב. השאירו חלון זה פתוח.|امسح الرمز بهاتفك، صوّر اللوحة أو اختر صورتها وأرسلها إلى الكمبيوتر. اترك النافذة مفتوحة.|Scan with your phone. Take or select an artwork photo and tap Send to computer. Keep this window open.'
                : 'Наведите камеру телефона на код. Откройте ссылку и отправьте снимок стены. Оставьте это окно открытым.|סרקו את הקוד בטלפון, פתחו את הקישור ושלחו תמונת קיר. השאירו חלון זה פתוח.|امسح الرمز بهاتفك وافتح الرابط وأرسل صورة الحائط. اترك النافذة مفتوحة.|Scan with your phone camera, open the link and send a wall photo. Keep this window open.',
            )}
          </span>
          <button type="button" onClick={() => set(null)}>
            {t('Отменить|ביטול|إلغاء|Cancel')}
          </button>
        </>
      )}
      <span role="status">{t(status)}</span>
    </div>
  )
}
export function ArtworkPhoto({ t, photo, onChange, busy, optional = false }) {
  const [preview, setPreview] = useState('')
  useEffect(() => {
    if (!photo) {
      setPreview('')
      return
    }
    const url = URL.createObjectURL(photo)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [photo])
  const title = t('Фото картины|תמונת היצירה|صورة اللوحة|Artwork photo')
  return (
    <div className={css.artwork}>
      <strong>{title}</strong>
      {photo ? (
        <>
          <img src={preview || undefined} alt={title} />
          <span role="status">
            ✓{' '}
            {t(
              'Фото добавлено в форму|התמונה נוספה לטופס|أضيفت الصورة إلى النموذج|Photo added to form',
            )}
          </span>
          <button
            className="link"
            type="button"
            disabled={busy}
            onClick={() => onChange(null)}
          >
            {t(
              'Убрать и выбрать другое фото|הסרה ובחירת תמונה אחרת|إزالة واختيار صورة أخرى|Remove and choose another photo',
            )}
          </button>
        </>
      ) : (
        <>
          <ReceiveWall t={t} artwork onPhoto={onChange} />
          <label>
            {t(
              'Или выберите файл на устройстве|או בחרו קובץ במכשיר|أو اختر ملفًا من الجهاز|Or choose a file on this device',
            )}
            <input
              type="file"
              accept="image/*"
              required={!optional}
              disabled={busy}
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) onChange(f)
              }}
            />
          </label>
        </>
      )}
    </div>
  )
}
export function SendWall({ t, code, lang, artwork = false }) {
  const [url, show] = useState(''),
    [busy, wait] = useState(false),
    [status, msg] = useState(''),
    [done, finish] = useState(false)
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )
  async function choose(e) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    wait(true)
    show('')
    msg('')
    try {
      if (file.size > 25000000 || !file.type.startsWith('image/')) throw Error()
      const img = await createImageBitmap(file),
        c = document.createElement('canvas')
      const k = Math.min(1, 1800 / Math.max(img.width, img.height))
      c.width = Math.round(img.width * k)
      c.height = Math.round(img.height * k)
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      img.close()
      const jpeg = await new Promise((resolve) =>
        c.toBlob(resolve, 'image/jpeg', 0.88),
      )
      if (!jpeg || jpeg.size > 5000000) throw Error()
      show(URL.createObjectURL(jpeg))
    } catch {
      msg(
        'Выберите фото JPG или PNG до 25 МБ|בחרו תמונת JPG או PNG עד 25MB|اختر صورة JPG أو PNG حتى 25MB|Choose a JPG or PNG up to 25 MB',
      )
    } finally {
      wait(false)
    }
  }
  async function send() {
    wait(true)
    try {
      await post('upload', code, await (await fetch(url)).blob())
      show('')
      finish(true)
    } catch (e) {
      msg(e.message)
    } finally {
      wait(false)
    }
  }
  return (
    <div className={css.mobile}>
      <div className="between">
        <strong>AVIRA</strong>
        {lang}
      </div>
      <h2>
        {t(
          artwork
            ? 'Фото картины|תמונת היצירה|صورة اللوحة|Artwork photo'
            : 'Фото стены|תמונת הקיר|صورة الحائط|Wall photo',
        )}
      </h2>
      {done ? (
        <p role="status">
          {t(
            artwork
              ? 'Фото отправлено. Вернитесь к форме художника на компьютере и проверьте снимок.|התמונה נשלחה. חזרו לטופס האמן במחשב ובדקו אותה.|أُرسلت الصورة. ارجع إلى نموذج الفنان على الكمبيوتر لمراجعتها.|Photo sent. Return to the artist form on your computer to check it.'
              : 'Снимок отправлен. Вернитесь к примерке на компьютере.|התמונה נשלחה. חזרו למחשב.|تم إرسال الصورة. ارجع إلى الكمبيوتر.|Photo sent. Return to your computer.',
          )}
        </p>
      ) : (
        <>
          <p>
            {t(
              'Отправляйте фото только на свой компьютер. После получения снимок удаляется с сервера.|שלחו רק למחשב שלכם. התמונה נמחקת מהשרת לאחר קבלתה.|أرسل إلى جهازك فقط. تُحذف الصورة بعد الاستلام.|Only send to your own computer. The photo is deleted from the server after receipt.',
            )}
          </p>
          <label>
            <Camera />
            {t(
              artwork
                ? 'Сфотографировать картину|צילום היצירה|تصوير اللوحة|Photograph artwork'
                : 'Снять стену|צילום קיר|تصوير الحائط|Take photo',
            )}
            <input
              disabled={busy}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={choose}
            />
          </label>
          <label>
            <ImagePlus />
            {t('Выбрать фото|בחירת תמונה|اختيار صورة|Choose photo')}
            <input
              disabled={busy}
              type="file"
              accept="image/*"
              onChange={choose}
            />
          </label>
          {url && (
            <>
              <img src={url} alt="" />
              <button disabled={busy} className="primary" onClick={send}>
                {t(
                  'Отправить на компьютер|שליחה למחשב|إرسال للحاسوب|Send to computer',
                )}
              </button>
            </>
          )}
          <span role="status">{busy ? '…' : t(status)}</span>
        </>
      )}
    </div>
  )
}
