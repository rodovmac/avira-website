'use client'
import { useEffect, useState } from 'react'
import css from './interiors.module.css'

const api = '/api/interiors'
const src = (id) => api + '?id=' + id
const title = 'Мои интерьеры|החללים שלי|صوري المنزلية|My interiors'
const save =
  'Сохранить в личном кабинете|שמירה באזור האישי|حفظ في حسابي|Save to my account'
const failed =
  'Не удалось выполнить действие. Повторите попытку.|הפעולה נכשלה. נסו שוב.|تعذر إكمال العملية. حاول مجدداً.|Something went wrong. Please retry.'
const saved =
  'Фото сохранено в кабинете|התמונה נשמרה באזור האישי|تم حفظ الصورة في حسابك|Photo saved to your account'
const limit =
  'Уже сохранено 10 фото. Удалите одно, чтобы добавить новое.|כבר נשמרו 10 תמונות. מחקו אחת כדי להוסיף אחרת.|لديك 10 صور. احذف واحدة لإضافة أخرى.|10 photos saved. Remove one to add another.'

async function jpeg(url) {
  const image = await createImageBitmap(await (await fetch(url)).blob())
  const canvas = document.createElement('canvas')
  const k = Math.min(1, 1800 / Math.max(image.width, image.height))
  canvas.width = Math.max(1, Math.round(image.width * k))
  canvas.height = Math.max(1, Math.round(image.height * k))
  canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
  image.close()
  const body = await new Promise((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.9),
  )
  if (!body) throw Error()
  return body
}

export function Interiors({
  t,
  account = false,
  wall,
  current,
  onSelect,
  onSaved,
  onRemove,
}) {
  const [rows, setRows] = useState(null),
    [status, msg] = useState(''),
    [busy, wait] = useState(false),
    [login, setLogin] = useState(false)
  useEffect(() => {
    let live = true
    async function refresh() {
      try {
        const r = await fetch(api, { cache: 'no-store' })
        if (!live) return
        if (r.status === 401) {
          setLogin(true)
          setRows([])
          return
        }
        if (!r.ok) throw Error()
        const data = await r.json()
        if (live) {
          setRows(data)
          setLogin(false)
          msg('')
        }
      } catch {
        if (live) msg(failed)
      }
    }
    refresh()
    window.addEventListener('focus', refresh)
    return () => {
      live = false
      window.removeEventListener('focus', refresh)
    }
  }, [])
  useEffect(() => msg(''), [wall])
  async function change(id) {
    if (
      id &&
      !window.confirm(
        t(
          'Удалить фото из личного кабинета?|למחוק את התמונה מהאזור האישי?|حذف الصورة من حسابك؟|Delete photo from your account?',
        ),
      )
    )
      return
    wait(true)
    msg('')
    try {
      const r = await fetch(id ? src(id) : api, {
        method: id ? 'DELETE' : 'POST',
        headers: { 'x-avira': '1' },
        body: id ? undefined : await jpeg(wall),
      })
      if (r.status === 401) {
        setLogin(true)
        setRows([])
        return
      }
      if (r.status === 409) {
        msg(limit)
        return
      }
      if (!r.ok) throw Error()
      if (id) {
        setRows((old) => old.filter((x) => x.id !== id))
        onRemove(id)
      } else {
        const result = await r.json()
        setRows((old) => [{ id: result.id, created: Date.now() }, ...old])
        onSaved(result.id, wall)
      }
    } catch {
      msg(failed)
    } finally {
      wait(false)
    }
  }
  const active = rows?.some((row) => row.id === current)
  const extra = !account && !!wall
  return (
    <section className={css.box}>
      {account && <h4>{t(title)}</h4>}
      {login ? (
        <div>
          <a
            className="link"
            target={wall ? '_blank' : '_self'}
            rel="noopener"
            href={
              '/auth/sign-in?return_to=' +
              encodeURIComponent('/?interiors=' + (wall ? 'return' : 'account'))
            }
          >
            {t(
              'Войти через Google|כניסה עם Google לתמונות|سجّل عبر Google للوصول للصور|Sign in with Google for photos',
            )}
          </a>
          {wall && (
            <small>
              {t(
                'После входа вернитесь в эту вкладку и нажмите «Сохранить в личном кабинете».|לאחר הכניסה חזרו לכאן ולחצו על שמירה באזור האישי.|بعد الدخول ارجع إلى هنا واضغط حفظ في حسابي.|After signing in, return here and click Save to my account.',
              )}
            </small>
          )}
        </div>
      ) : (
        rows && (
          <>
            {extra &&
              (active ? (
                <small role="status">✓ {t(saved)}</small>
              ) : (
                <div>
                  <button
                    type="button"
                    disabled={busy}
                    className="secondary"
                    onClick={() => change()}
                  >
                    {busy ? '…' : t(save)}
                  </button>
                  <small>
                    {t(
                      'Только для вас. Сохраняется фото без картины. До 10 фото.|רק לכם. התמונה נשמרת ללא הציור. עד 10 תמונות.|لك فقط. تُحفظ الصورة دون اللوحة. حتى 10 صور.|Private. Saves the room without the artwork. Up to 10 photos.',
                    )}
                  </small>
                </div>
              ))}
            {account && !rows.length && (
              <small>
                {t(
                  'Чтобы добавить фото, откройте «Примерить на стене» и сохраните снимок.|כדי להוסיף תמונה, שמרו אותה בתצוגת הקיר.|لإضافة صورة احفظها من معاينة اللوحة على الجدار.|Save a photo from the wall preview to add it here.',
                )}
              </small>
            )}
            {!!rows.length && (
              <details open={account || undefined}>
                <summary>
                  {t(title)} · {rows.length}/10
                </summary>
                <div className={css.list}>
                  {rows.map(({ id, created }) => (
                    <div key={id}>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => onSelect(src(id), id)}
                      >
                        <img src={src(id)} alt={t(title)} />
                        <small>{new Date(created).toLocaleDateString()}</small>
                        {t('Примерить|תצוגה על הקיר|جرّب|Try on wall')}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        className="link"
                        onClick={() => change(id)}
                      >
                        {t('Удалить|מחיקה|حذف|Delete')}
                      </button>
                    </div>
                  ))}
                </div>
              </details>
            )}
          </>
        )
      )}
      {status && <small role="alert">{t(status)}</small>}
    </section>
  )
}
