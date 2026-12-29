'use client'
import { useContext, useMemo, useEffect, useState, useRef } from 'react'

import { SlotTarget } from './video-slots'
import { Desk, PublicDesk, VideoHeading } from './desk'
import { ArtistIdentity, Login } from './account'
import { ArtworkPhoto } from './wall'
import { ArtistCamera } from './artist-camera'
import { SoundPanel } from './studio-audio'
import { mixSamples } from '../lib/audio-mix.mjs'
import { whatsappNumber } from '../lib/whatsapp-number.mjs'
import css from './artist-portal.module.css'

const endpoint = '/api/artist'
const media = (id) => endpoint + '?media=' + id
const captions = {
  pending: 'На проверке|בבדיקה|قيد المراجعة|Under review',
  active: 'Профиль активен|פרופיל פעיל|الملف نشط|Active profile',
  rejected: 'Отклонено|נדחה|مرفوض|Rejected',
  unpublished: 'Снято с публикации|הוסר מפרסום|أزيل من النشر|Unpublished',
  approved: 'Одобрено|אושר|تمت الموافقة|Approved',
}
const errorText =
  'Не удалось выполнить действие. Проверьте поля и повторите попытку.|בדקו את הפרטים ונסו שוב.|تحقق من البيانات وحاول مجدداً.|Check the fields and try again.'
const waitText =
  'Создаём ролик. Он появится в этом кабинете.|הסרטון בהכנה ויופיע כאן.|جارٍ إنشاء الفيديو وسيظهر هنا.|Rendering your video. It will appear here.'
const studioArchive =
  'Архив видеостудии|ארכיון הסטודיו|أرشيف الاستوديو|Studio archive'
const studio = 'Создать ролик|יצירת סרטון|إنشاء فيديو|Create video'
const add = 'Добавить картину|הוספת יצירה|إضافة لوحة|Add artwork'
const privacy =
  'Ролики приватны до отдельного разрешения на показ в каталоге. Скачивание и отправка недоступны.|הסרטונים פרטיים עד לאישור נפרד להצגה בקטלוג. אין הורדה או שיתוף.|الفيديوهات خاصة حتى الموافقة المنفصلة على عرضها في الكتالوج. لا تنزيل أو مشاركة.|Videos are private until separately approved for the catalog. No download or sharing.'
async function request(body, locale) {
  const res = await fetch(locale ? endpoint + '?lang=' + locale : endpoint, {
    cache: 'no-store',
    ...(body ? { method: 'POST', headers: { 'x-avira': '1' }, body } : {}),
  })
  if (res.status === 401) return { login: true }
  if (!res.ok) throw res.status
  return res.json()
}
async function picture(file) {
  if (file.size > 25000000) throw 413
  const img = await createImageBitmap(file)
  const canvas = document.createElement('canvas'),
    k = Math.min(1, 1800 / Math.max(img.width, img.height))
  canvas.width = Math.max(1, Math.round(k * img.width))
  canvas.height = Math.max(1, Math.round(k * img.height))
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
  img.close()
  const blob = await new Promise((done) =>
    canvas.toBlob(done, 'image/jpeg', 0.91),
  )
  if (!blob || blob.size > 5000000) throw 413
  return blob
}
function Registration({ t, act, busy, upload }) {
  const [phone, number] = useState('')
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const f = new FormData(e.currentTarget)
        f.set('phone', whatsappNumber(phone))
        act('register', f)
      }}
    >
      <h2>
        {t('Регистрация художника|הרשמה כאמן|تسجيل فنان|Artist registration')}
      </h2>
      <p>
        {t(
          'После регистрации можно сразу загрузить картину и создать ролик. Профиль и картины появятся на сайте после проверки.|אחרי ההרשמה אפשר להעלות יצירה וליצור סרטון. הפרופיל והיצירות יפורסמו אחרי אישור.|يمكنك رفع لوحة وإنشاء فيديو بعد التسجيل. يتم نشر الملف واللوحات بعد المراجعة.|Upload art and create videos right after joining. Profiles and paintings go public after approval.',
        )}
      </p>
      {upload}
      <input type="hidden" name="mode" value="named" />
      <label>
        {t('Имя и фамилия|שם מלא|الاسم الكامل|Full name')}
        <input name="name" required autoComplete="name" maxLength={120} />
      </label>
      <label>
        {t(
          'WhatsApp для связи с AVIRA · не публикуется|WhatsApp ליצירת קשר בלבד|واتساب للتواصل فقط|Private WhatsApp for AVIRA',
        )}
        <input
          type="tel"
          dir="ltr"
          autoComplete="tel"
          required
          placeholder="05X XXX XXXX / +972…"
          value={phone}
          onChange={(e) => number(e.target.value)}
        />
      </label>
      {phone && !whatsappNumber(phone) && (
        <small>
          {t(
            'Проверьте номер и код страны|בדקו את המספר|تحقق من الرقم|Check the phone number and country code',
          )}
        </small>
      )}
      <label>
        {t(
          'Об авторе · необязательно|על האמן · לא חובה|عن الفنان · اختياري|Artist bio · optional',
        )}
        <textarea name="bio" maxLength={1500} />
      </label>
      <label>
        <input type="checkbox" name="agree" value="yes" required />{' '}
        {t(
          'Согласен на хранение данных профиля и публикацию под своим именем после проверки.|אני מסכים לשמירת פרטי הפרופיל ולפרסום בשמי לאחר בדיקה.|أوافق على حفظ بيانات الملف ونشرها باسمي بعد المراجعة.|I agree to profile storage and publication under my name after review.',
        )}
      </label>
      <button className="primary" disabled={busy || !whatsappNumber(phone)}>
        {t('Зарегистрироваться|הרשמה|تسجيل|Register')}
      </button>
    </form>
  )
}
export const resaleLabel =
  'Перепродать картину|מכירה חוזרת של יצירה|إعادة بيع لوحة|Resell a painting'
const unknownLabel =
  'Автор неизвестен|אמן לא ידוע|الفنان غير معروف|Unknown artist'
function useArtistList(t, warn, resale = false) {
  const locale = t('ru|he|ar|en')
  const [snapshot, set] = useState(null)
  const [retry, refresh] = useState(0)
  const [failed, setFailed] = useState(false)
  const data = snapshot?.value
  const stale = snapshot?.locale !== locale
  const running = data?.job?.status === 'rendering'
  const pending =
    !!data &&
    (resale
      ? data.resales || []
      : [...(data.works || []), ...(data.uploads || [])]
    ).some((x) => x.pending)
  const revision = useRef(0)
  function show(value) {
    revision.current++
    set({ locale, value })
    setFailed(false)
  }
  useEffect(() => {
    let live = true,
      timer,
      attempts = 0
    const version = revision.current
    async function load() {
      try {
        const value = await request(null, locale)
        if (!live || version !== revision.current) return
        set({ locale, value })
        setFailed(false)
        warn(resale ? false : '')
        if (pending && ++attempts >= 20) {
          setFailed(true)
          return
        }
        if (pending || running) timer = setTimeout(load, pending ? 2500 : 4000)
      } catch (e) {
        if (!live || version !== revision.current) return
        setFailed(true)
        warn(
          resale
            ? true
            : e === 403
              ? 'Профиль приостановлен|הפרופיל הושהה|تم تعليق الملف|Profile suspended'
              : errorText,
        )
      }
    }
    if (stale || retry) load()
    else if (pending || running) timer = setTimeout(load, pending ? 2500 : 4000)
    return () => {
      live = false
      clearTimeout(timer)
    }
  }, [locale, stale, pending, running, retry, revision.current])
  const notice = failed ? (
    <button
      className="link"
      type="button"
      onClick={() => refresh((x) => x + 1)}
    >
      {t(
        'Повторить загрузку перевода|נסו לטעון את התרגום שוב|إعادة تحميل الترجمة|Retry translation',
      )}
    </button>
  ) : stale || pending ? (
    <small role="status">
      {t(
        'Загружаем перевод…|טוענים תרגום…|جارٍ تحميل الترجمة…|Loading translation…',
      )}
    </small>
  ) : null
  return [data, show, locale, notice]
}
export function Resale({ t, back }) {
  const [error, warn] = useState(false)
  const [data, show, locale, notice] = useArtistList(t, warn, true),
    [photo, setPhoto] = useState(null),
    [busy, wait] = useState(false),
    [adding, addNew] = useState(false)
  async function act(op, form, file) {
    if (busy) return
    wait(true)
    warn(false)
    try {
      form.set('op', op)
      if (file) form.set('file', await picture(file), 'painting.jpg')
      const result = await request(form, locale)
      show(result)
      if (op === 'resale') {
        setPhoto(null)
        addNew(false)
      }
    } catch {
      warn(true)
    } finally {
      wait(false)
    }
  }
  return (
    <section className={css.portal}>
      {notice}
      <button className="link" onClick={back} disabled={busy}>
        {t('В личный кабинет|לאזור האישי|إلى حسابي|My account')}
      </button>
      <p>
        {t(
          'Продайте картину другого автора. Регистрация художника не нужна. Объявление появится после проверки. Ваш номер не публикуется.|אפשר למכור יצירה של אמן אחר ללא הרשמה כאמן. המודעה תפורסם לאחר בדיקה. המספר שלכם לא יפורסם.|بع لوحة لفنان آخر دون التسجيل كفنان. يظهر الإعلان بعد المراجعة ولن ننشر رقمك.|Sell another artist’s painting without an artist profile. Listings are reviewed before publication. Your number stays private.',
        )}
      </p>
      {data?.login ? (
        <Login t={t} panel="resale" />
      ) : (
        data && (
          <>
            {adding || !data.resales?.length ? (
              <Painting resale {...{ t, act, busy, photo, setPhoto }} />
            ) : (
              <button className="primary" onClick={() => addNew(true)}>
                {t(resaleLabel)}
              </button>
            )}
            {data.resales?.map((w) => (
              <article key={w.id} className={css.note}>
                <strong dir="auto">{w.title}</strong> ·{' '}
                <bdi>{w.author || t(unknownLabel)}</bdi>
                <p role="status">{t(captions[w.status])}</p>
                {w.status === 'approved' && (
                  <a href={'/?painting=' + w.id}>
                    {t(
                      'Открыть в каталоге|הצגה בקטלוג|عرض في الكتالوج|View in catalogue',
                    )}
                  </a>
                )}
                {['approved', 'pending'].includes(w.status) && (
                  <button
                    disabled={busy}
                    className="link"
                    onClick={() => {
                      if (
                        !confirm(
                          t(
                            'Снять объявление с продажи?|להסיר את המודעה?|إزالة الإعلان؟|Withdraw this listing?',
                          ),
                        )
                      )
                        return
                      const f = new FormData()
                      f.set('id', w.id)
                      act('withdrawResale', f)
                    }}
                  >
                    {t(
                      'Снять с продажи|הסרה מהמכירה|سحب من البيع|Withdraw listing',
                    )}
                  </button>
                )}
              </article>
            ))}
          </>
        )
      )}
      {busy && <p role="status">…</p>}
      {error && <p role="alert">{t(errorText)}</p>}
    </section>
  )
}
function Painting({
  t,
  act,
  busy,
  anonymous,
  photo,
  setPhoto,
  resale = false,
}) {
  const [unknown, setUnknown] = useState(false)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        const form = new FormData(e.currentTarget)
        if (resale) form.set('phone', whatsappNumber(form.get('phone')))
        act(resale ? 'resale' : 'photo', form, photo)
      }}
    >
      {resale ? (
        <>
          <label>
            {t('Автор картины|שם האמן|اسم الفنان|Artist name')}
            <input
              name="author"
              maxLength={120}
              disabled={unknown}
              required={!unknown}
            />
          </label>
          <label>
            <input
              type="checkbox"
              name="unknown"
              value="yes"
              checked={unknown}
              onChange={(e) => setUnknown(e.target.checked)}
            />{' '}
            {t(unknownLabel)}
          </label>
          <label>
            {t(
              'WhatsApp продавца|WhatsApp של המוכר|واتساب البائع|Seller WhatsApp',
            )}
            <input
              type="tel"
              name="phone"
              required
              maxLength={30}
              placeholder="05X XXX XXXX / +972…"
              onChange={(e) =>
                e.target.setCustomValidity(
                  whatsappNumber(e.target.value)
                    ? ''
                    : t(
                        'Проверьте номер WhatsApp|בדקו את המספר|تحقق من الرقم|Check WhatsApp number',
                      ),
                )
              }
            />
          </label>
        </>
      ) : (
        <h3>{t(add)}</h3>
      )}
      <ArtworkPhoto t={t} photo={photo} onChange={setPhoto} busy={busy} />
      <label>
        {t('Название картины|שם היצירה|عنوان اللوحة|Artwork title')}
        <input required name="title" maxLength={160} />
      </label>
      <div className="row">
        <label>
          {t('Размер, см|מידות בס״מ|المقاس بالسم|Size in cm')}
          <input required name="size" placeholder="60 × 80" maxLength={80} />
        </label>
        <label>
          {t('Техника|טכניקה|التقنية|Medium')}
          <input
            required
            name="medium"
            placeholder={t('Масло, холст|שמן על בד|زيت على قماش|Oil on canvas')}
            maxLength={120}
          />
        </label>
        <label>
          {t(
            resale
              ? 'Цена, ₪|מחיר ₪|السعر ₪|Price ₪'
              : 'Цена, ₪ · необязательно|מחיר ₪ · לא חובה|السعر ₪ · اختياري|Price ₪ · optional',
          )}
          <input
            required={resale}
            name="price"
            type="number"
            min="1"
            max="999999999"
          />
        </label>
      </div>
      <label>
        {t('Описание|תיאור|الوصف|Description')}
        <textarea name="description" maxLength={1800} />
      </label>
      {anonymous && (
        <small>
          {t(
            'Не добавляйте лицо, имя и контакты в работу и описание.|אין לכלול פנים, שם או פרטי קשר.|لا تضف وجهك أو اسمك أو بيانات الاتصال.|Omit your face, name and contact details.',
          )}
        </small>
      )}
      {resale && (
        <label>
          <input name="permission" type="checkbox" value="yes" required />{' '}
          {t(
            'Я владелец картины или имею разрешение на её продажу|היצירה בבעלותי או שיש לי אישור למכור אותה|أملك اللوحة أو لدي إذن ببيعها|I own the painting or have permission to sell it',
          )}
        </label>
      )}
      <label>
        <input name="rights" type="checkbox" value="yes" required />{' '}
        {t(
          'У меня есть права на публикацию картины|יש לי זכויות פרסום|لدي حقوق النشر|I have publishing rights',
        )}
      </label>
      <button disabled={!photo || busy} className="primary">
        {t(
          'Отправить картину на проверку|שליחת היצירה לבדיקה|إرسال اللوحة للمراجعة|Submit artwork for review',
        )}
      </button>
    </form>
  )
}
const languages = { ru: 'Русский', he: 'עברית', ar: 'العربية', en: 'English' }
const voiced = (f) => !!(f?.mic || f?.voice || f?.narration)
// G.711 companding keeps four minute-long mixes under the 6 MB body limit.
function compact(samples) {
  const data = new Uint8Array(samples.length)
  for (let i = 0; i < samples.length; i++) {
    const x = Math.min(32635, Math.abs(samples[i])) + 132
    const exp = 24 - Math.clz32(x)
    data[i] = ~(
      (samples[i] < 0 ? 128 : 0) |
      (exp << 4) |
      ((x >> (exp + 3)) & 15)
    )
  }
  return data
}
function Editor({ work, t, l, act, busy, back, named, full, initial }) {
  const [target, destination] = useState(initial)
  const [lang, selectLang] = useState(Object.keys(languages)[l] || 'he')
  const [subMode, mode] = useState(false)
  const [source, from] = useState(Object.keys(languages)[l] || 'he')
  const [original, edit] = useState('')
  const [subs, translated] = useState(null)
  const [notice, notify] = useState('')
  const [tracks, saveTracks] = useState({})
  const [texts, write] = useState({})
  const [captions, caption] = useState({})
  const files = useMemo(
    () => ({ ...tracks[lang], music: tracks.music, camera: tracks.camera }),
    [tracks, lang],
  )
  function change(fn) {
    saveTracks((old) => {
      const { music, camera, ...local } = fn({
        ...old[lang],
        music: old.music,
        camera: old.camera,
      })
      return { ...old, music, camera, [lang]: local }
    })
  }
  const voices = (subMode ? ['he'] : Object.keys(tracks)).filter(
    (k) => k !== 'music' && k !== 'camera' && voiced(tracks[k]),
  )
  const versions = voices.length ? voices : [lang]
  const stale =
    tracks.he?.narration?.generated &&
    tracks.he.narration.generated !== subs?.he
  const [recording, record] = useState(false),
    [loading, prepare] = useState(false)
  const [x, update] = useState({
    seconds: 15,
    format: 'artwork',
    template: 'full',
    captions: null,
  })
  const set = (patch) => update((old) => ({ ...old, ...patch }))
  const invalid =
    (tracks.camera && tracks.camera.start >= x.seconds) ||
    (subMode
      ? !original.trim() ||
        stale ||
        original.length > 1200 ||
        (subs && Object.values(subs).some((v) => !v.trim()))
      : versions.some((k) => captions[k] && (texts[k]?.length || 0) > 1200))
  const blocked = busy || loading || recording
  async function processScript(op, input = original, language = source) {
    const voice = op === 'speak'
    const text = voice ? subs?.he : input
    if (!text?.trim() || text.length > (voice ? 950 : 1200)) {
      alert(
        t(
          'Загрузите TXT или вставьте текст. Лимит знаков|העלו TXT או הדביקו טקסט. מגבלת תווים|ارفع TXT أو ألصق النص. الحد|Upload TXT or paste text. Character limit',
        ) +
          ' ' +
          (voice ? 950 : 1200),
      )
      return
    }
    if (
      !voice &&
      !confirm(
        t(
          'Отправить только введённый текст в Google для перевода? Аудио не передаётся.|לשלוח רק את הטקסט לתרגום בגוגל? הקול לא יישלח.|إرسال النص فقط إلى Google للترجمة؟ لن يتم إرسال الصوت.|Send only this text to Google for translation? Audio stays private.',
        ),
      )
    )
      return
    if (
      voice &&
      voiced(tracks.he) &&
      !confirm(
        t(
          'Заменить текущие голосовые дорожки на иврите?|להחליף את ההקלטות בעברית?|استبدال الصوت العبري الحالي؟|Replace current Hebrew voice tracks?',
        ),
      )
    )
      return
    prepare(true)
    notify(t('Подождите…|נא להמתין…|يرجى الانتظار…|Please wait…'))
    try {
      const form = new FormData()
      form.set('op', op)
      form.set('from', voice ? 'he' : language)
      form.set('text', text)
      const data = await request(form)
      if (voice) {
        const bytes = Uint8Array.from(atob(data.audio), (c) => c.charCodeAt(0))
        const file = new File([bytes], 'Noa.wav', { type: 'audio/wav' })
        const ctx = new OfflineAudioContext(1, 1, 22050)
        const samples = (
          await ctx.decodeAudioData(bytes.buffer)
        ).getChannelData(0)
        const n = Math.ceil(samples.length / 22050)
        if (n > 60) {
          notify(
            t(
              'Озвучка длиннее минуты. Сократите текст.|הקריינות ארוכה מדקה. קצרו את הטקסט.|التسجيل أطول من دقيقة. اختصر النص.|Voice exceeds one minute. Shorten the text.',
            ),
          )
          return
        }
        if (n > x.seconds)
          set({ seconds: [5, 7, 10, 15, 20, 30, 45, 60].find((v) => v >= n) })
        saveTracks((old) => ({
          ...old,
          he: {
            narration: {
              file,
              samples,
              gain: 1,
              start: 0,
              regions: [],
              generated: text,
            },
          },
        }))
      } else {
        if (!data.subtitles) throw Error()
        if (subMode) translated(data.subtitles)
        notify('')
        return data.subtitles
      }
      notify('')
    } catch {
      notify(
        t(
          'Не получилось. Проверьте текст и повторите позже.|בדקו את הטקסט ונסו מאוחר יותר.|تحقق من النص وحاول لاحقًا.|Check the text and try again later.',
        ),
      )
    } finally {
      prepare(false)
    }
  }
  async function render() {
    for (const player of document.querySelectorAll('.av-box audio'))
      player.pause()
    const plain = !subMode && !voices.length
    const scripts = Object.keys(texts).filter((k) => texts[k]?.trim())
    const auto = plain && scripts.length > 0
    let subtitles = subMode ? subs : null
    if (auto || (subMode && !subs)) {
      const k = auto ? (texts[lang]?.trim() ? lang : scripts[0]) : source
      subtitles = await processScript(
        'translateScript',
        auto ? texts[k] : original,
        k,
      )
      if (!subtitles) return
      if (auto) for (const key of scripts) subtitles[key] = texts[key].trim()
    }
    const missing = Object.keys(texts).filter(
      (k) => texts[k]?.trim() && !voiced(tracks[k]),
    )
    if (
      !subMode &&
      !auto &&
      missing.length &&
      !confirm(
        missing.map((k) => languages[k]).join(', ') +
          ' — ' +
          t(
            'для текста нет записи голоса. Создать ролик без этой озвучки? Черновики текста будут закрыты.|אין הקלטה לטקסט. ליצור ללא הקריינות? הטיוטות ייסגרו.|لا يوجد تسجيل للنص. هل تريد المتابعة بدون هذا الصوت؟ ستُغلق المسودات.|No voice recorded for this text. Continue without this narration? Drafts will close.',
          ),
      )
    )
      return
    const form = new FormData()
    form.set('id', work.id)
    if (
      !confirm(
        t(
          'Подтверждаете права на видео и звук и отправку на проверку для выбранных квадратов?|לאשר זכויות ושליחה לבדיקה למשבצות שנבחרו?|تأكيد الحقوق والإرسال للمراجعة للخانات المحددة؟|Confirm video and audio rights and submit for review in the selected slots?',
        ),
      )
    )
      return
    form.set('destination', target)
    form.set('rights', 'yes')
    form.set('lang', versions[0])
    if (subtitles) {
      form.set('subtitleMode', 'yes')
      for (const [k, v] of Object.entries(subtitles)) form.set('sub_' + k, v)
    }
    for (const [k, v] of Object.entries(x))
      if (v != null) form.set(k, String(v))
    for (const k of versions) {
      if (!subtitles && captions[k]) form.set('captions_' + k, texts[k] || '')
      if (voices.length || tracks.music || tracks.camera) {
        const pcm = mixSamples(
          { ...tracks[k], music: tracks.music, camera: tracks.camera },
          x.seconds,
        )
        form.set('mix_' + k, new Blob([compact(pcm)]), 'audio.ulaw')
      }
    }
    if (tracks.camera) {
      prepare(true)
      try {
        const { video, start, corner, size } = tracks.camera
        const step = 3 * 1024 * 1024
        let token = ''
        for (let offset = 0; offset < video.size; offset += step) {
          const part = new FormData()
          for (const [key, value] of Object.entries({
            op: 'cameraPart',
            id: work.id,
            token,
            size: video.size,
            offset,
          }))
            part.set(key, String(value))
          part.set('part', video.slice(offset, offset + step), 'camera.bin')
          const r = await request(part)
          if (r.handle) form.set('camera', r.handle)
          else if (r.token) token = r.token
          else throw Error()
        }
        if (!form.has('camera')) throw Error()
        form.set('cameraStart', String(start))
        form.set('cameraCorner', corner)
        form.set('cameraSize', String(size))
      } catch {
        alert(t(errorText))
        return
      } finally {
        prepare(false)
      }
    }
    act('render', form)
  }
  return (
    <section className="av-box">
      <button className="link" disabled={blocked} onClick={back}>
        {t('К моим картинам|ליצירות שלי|لوحاتي|My paintings')}
      </button>
      <h3>AVIRA Video Studio</h3>
      <img className={css.cover} src={media(work.id)} alt={work.title} />
      <strong>{work.title}</strong>
      <SlotTarget
        value={target}
        onChange={destination}
        t={t}
        disabled={blocked}
      />
      {full && (
        <small>
          {t(
            'Достигнут лимит. Удалите ролик из архива или отзовите загрузку.|הגעתם למכסה. הסירו סרטון.|تم بلوغ الحد. أزل فيديو.|Limit reached. Remove an archived video or withdraw an upload.',
          )}
        </small>
      )}
      <div className="row">
        <label>
          {t('Длительность, сек.|משך בשניות|المدة بالثواني|Seconds')}
          <select
            disabled={blocked}
            value={x.seconds}
            onChange={(e) => set({ seconds: Number(e.target.value) })}
          >
            {[5, 7, 10, 15, 20, 30, 45, 60].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </label>
        <label>
          {t('Формат|פורמט|التنسيق|Format')}
          <select
            disabled={blocked}
            value={x.format}
            onChange={(e) => set({ format: e.target.value })}
          >
            <option value="artwork">
              {t('По размеру картины|לפי היצירה|حسب اللوحة|Match artwork')}
            </option>
            <option value="portrait">9:16</option>
            <option value="square">1:1</option>
            <option value="wide">16:9</option>
          </select>
        </label>
        <label>
          {t('Оформление|סגנון|النمط|Style')}
          <select
            disabled={blocked}
            value={x.template}
            onChange={(e) => set({ template: e.target.value })}
          >
            <option value="full">
              {t(
                'Картина на весь экран|יצירה במסך מלא|اللوحة بملء الشاشة|Full-frame artwork',
              )}
            </option>
            <option value="room">{t('Интерьер|חלל הבית|غرفة|Interior')}</option>
            <option value="gallery">{t('Галерея|גלריה|معرض|Gallery')}</option>
            <option value="detail">{t('Детали|פרטים|تفاصيل|Details')}</option>
          </select>
        </label>
      </div>
      <button
        type="button"
        data-submode
        disabled={blocked}
        aria-pressed={subMode}
        className={subMode ? 'primary' : ''}
        onClick={() => {
          if (!subMode) {
            alert(
              t(
                'Для субтитров загрузите текст сопровождения в TXT или вставьте его в поле. Речь не расшифровывается. Выберите язык текста и нажмите «Перевести». Голос необязателен.|לכתוביות העלו קובץ TXT או הדביקו טקסט. אין תמלול של הקול. בחרו את שפת המקור ולחצו על תרגום. הקול נשאר בעברית.|للترجمة ارفع ملف TXT أو ألصق النص. لن يتم تفريغ الصوت. اختر لغة النص واضغط ترجمة. يبقى الصوت بالعبرية.|Upload a TXT script or paste text for subtitles. Speech is not transcribed. Choose the source language and press Translate. Audio stays in Hebrew.',
              ),
            )
            if (!original) {
              from(lang)
              edit(texts[lang] || '')
            }
            selectLang('he')
          }
          notify('')
          mode(!subMode)
        }}
      >
        {subMode
          ? t(
              'Вернуться к записи на разных языках|חזרה להקלטות בשפות שונות|العودة لتسجيل اللغات|Back to separate voice tracks',
            )
          : t(
              'Бесплатная озвучка на иврите и перевод субтитров|קריינות חינם בעברית ותרגום כתוביות|تعليق عبري مجاني وترجمة العناوين|Free Hebrew voice and translated subtitles',
            )}
      </button>
      {subMode ? (
        <section>
          <p>
            {t(
              'Озвучка на иврите необязательна. Для титров нужен текст, речь не расшифровывается. Время показа фраз рассчитывается по длительности ролика.|הקול בעברית בלבד. כתוביות נוצרות מטקסט בלבד, ללא תמלול, לפי משך הסרטון.|الصوت بالعبرية فقط. الترجمة من النص فقط دون تفريغ، وتوقيتها حسب مدة الفيديو.|Hebrew audio only. Subtitles use the supplied text, never transcription. Timing follows clip length.',
            )}
          </p>
          <label>
            {t('Язык исходного текста|שפת המקור|لغة النص|Script language')}
            <select
              data-source
              disabled={blocked}
              value={source}
              onChange={(e) => {
                from(e.target.value)
                translated(null)
              }}
            >
              {Object.entries(languages).map(([k, name]) => (
                <option key={k} value={k}>
                  {name}
                </option>
              ))}
            </select>
          </label>
        </section>
      ) : (
        <>
          <h4>{t('Озвучка|קריינות|التعليق الصوتي|Narration')}</h4>
          <p>
            {t(
              'Начните с любого языка. Запишите голос или загрузите озвучку, затем выберите другой язык и повторите. Музыка общая. Все записанные версии войдут в один ролик.|התחילו בכל שפה. הקליטו או העלו קריינות, ואז בחרו שפה נוספת. המוזיקה משותפת. כל ההקלטות ייכללו בסרטון אחד.|ابدأ بأي لغة. سجّل صوتك أو ارفع التسجيل ثم اختر لغة إضافية. الموسيقى مشتركة وجميع التسجيلات في فيديو واحد.|Start in any language. Record or upload narration, then choose another language. All recorded versions share the music and appear in one video.',
            )}
          </p>
          <div className="row">
            {Object.entries(languages).map(([k, name]) => (
              <button
                type="button"
                data-voice={k}
                key={k}
                disabled={blocked}
                aria-pressed={k === lang}
                className={k === lang ? 'primary' : ''}
                onClick={() => selectLang(k)}
              >
                {name}
                {voiced(tracks[k]) ? ' ✓' : ''}
              </button>
            ))}
          </div>
        </>
      )}
      <strong>
        {subMode
          ? t('Звук на иврите|קול בעברית|الصوت عبري|Hebrew audio')
          : languages[lang]}{' '}
        ·{' '}
        {voiced(tracks[lang])
          ? t('Голос записан|הוקלט|تم التسجيل|Recorded')
          : t('Добавьте голос|הוסיפו קריינות|أضف صوتًا|Add voice')}
      </strong>
      {!subMode &&
        Object.keys(texts)
          .filter((k) => k !== lang && texts[k])
          .map((k) => (
            <details key={k}>
              <summary>{languages[k]}</summary>
              <p
                dir="auto"
                style={{ whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}
              >
                {texts[k]}
              </p>
            </details>
          ))}
      {named && (
        <ArtistCamera
          {...{ files, change, t, record, prepare }}
          disabled={blocked}
          seconds={Number(x.seconds)}
          photo={media(work.id)}
        />
      )}
      <SoundPanel
        key={subMode ? 'subtitle' : lang}
        noVoice={!voices.length}
        subMode={subMode}
        script={subMode ? original : texts[lang] || ''}
        controls={
          subMode && (
            <>
              <button
                type="button"
                data-translate
                disabled={blocked}
                onClick={() => processScript('translateScript')}
              >
                {t('Перевести|תרגום|ترجمة|Translate')}
              </button>
              {notice && <p role="status">{notice}</p>}
              {subs && (
                <>
                  {Object.entries(subs).map(([k, value]) => (
                    <label key={k}>
                      {languages[k]}
                      <textarea
                        data-sub={k}
                        maxLength={1800}
                        dir="auto"
                        disabled={blocked}
                        value={value}
                        onChange={(e) =>
                          translated({ ...subs, [k]: e.target.value })
                        }
                      />
                    </label>
                  ))}
                  <button
                    type="button"
                    disabled={blocked}
                    data-speak
                    onClick={() => processScript('speak')}
                  >
                    {t(
                      'Озвучить бесплатно на иврите|יצירת קריינות חינם בעברית|إنشاء تعليق بالعبرية مجانًا|Generate free Hebrew narration',
                    )}
                  </button>
                  <small>
                    Noa · thewh1teagle · CC BY 4.0 ·
                    huggingface.co/thewh1teagle/piper-he-noa
                  </small>
                  <p>
                    {t(
                      'Или запишите голос на иврите ниже. В ролике останутся только иврит и музыка.|או הקליטו למטה בעברית. הסרטון יכלול עברית ומוזיקה בלבד.|أو سجّل بالعبرية أدناه. سيبقى الصوت العبري والموسيقى فقط.|Or record Hebrew below. Only Hebrew and music are used.',
                    )}
                  </p>
                </>
              )}
            </>
          )
        }
        write={(value) =>
          subMode
            ? (edit(value), translated(null))
            : write((prev) => ({ ...prev, [lang]: value }))
        }
        caption={(v) => caption((prev) => ({ ...prev, [lang]: v }))}
        enabled={!!captions[lang]}
        {...{
          files,
          change,
          x,
          set,
          t,
          busy,
          recording,
          record,
          loading,
          prepare,
        }}
      />
      {!voices.length && (
        <p>
          {t(
            'Без голоса текст станет переключаемыми субтитрами на четырёх языках. Музыку можно оставить. При создании подтвердите перевод текста через Google.|ללא קריינות הטקסט יהפוך לכתוביות בארבע שפות. אפשר להשאיר מוזיקה. אשרו תרגום בגוגל בעת היצירה.|بدون صوت يتحول النص إلى ترجمة بأربع لغات. يمكن إبقاء الموسيقى. أكّد الترجمة عبر Google عند الإنشاء.|Without narration, text becomes selectable subtitles in four languages. Music is optional. Confirm Google translation when creating the clip.',
          )}
        </p>
      )}
      {!subMode && notice && <p role="status">{notice}</p>}
      {!voices.length && !tracks.music && !tracks.camera && (
        <small>
          {t(
            'Без записи или загруженного звука ролик будет беззвучным.|ללא הקלטה או קובץ שמע הסרטון יהיה שקט.|بدون تسجيل أو صوت سيكون الفيديو صامتًا.|Without recorded or uploaded audio the clip will be silent.',
          )}
        </small>
      )}
      <p>
        {t('В ролике|בסרטון|في الفيديو|In video')} ·{' '}
        {voices.length
          ? voices.map((k) => languages[k]).join(' · ')
          : tracks.camera
            ? t('Голос с камеры|קול המצלמה|صوت الكاميرا|Camera voice')
            : t('Без речи|ללא קריינות|بدون تعليق|No narration')}
      </p>
      {tracks.camera?.start >= x.seconds && (
        <p role="alert">
          {t(
            'Перенесите начало записи с камеры внутрь ролика.|הקדימו את תחילת הצילום|قدّم وقت بدء الكاميرا|Move the camera start inside the clip.',
          )}
        </p>
      )}
      {invalid && !subMode && !(tracks.camera?.start >= x.seconds) && (
        <p role="alert">
          {t(
            'Сократите субтитры до 1200 знаков|קצרו כתוביות ל־1200 תווים|اختصر الترجمة إلى 1200 حرف|Shorten captions to 1200 characters',
          )}
        </p>
      )}
      {subMode &&
        subs &&
        tracks.he?.narration?.generated &&
        tracks.he.narration.samples.length > x.seconds * 22050 && (
          <p role="alert">
            {t(
              'Озвучка будет обрезана. Увеличьте длительность ролика.|הקריינות תיחתך. האריכו את הסרטון.|سيتم قص الصوت. زد مدة الفيديو.|Voice will be cut. Increase video length.',
            )}
          </p>
        )}
      {subMode && stale && (
        <p role="alert">
          {t(
            'Текст изменён. Обновите озвучку.|הטקסט השתנה. עדכנו קריינות.|تم تغيير النص. حدد الصوت مجددًا.|Text changed. Regenerate the narration.',
          )}
        </p>
      )}
      <button
        className="primary"
        disabled={blocked || invalid || full}
        onClick={render}
      >
        {t(studio)}
      </button>
    </section>
  )
}
const invalidVideo =
  'Выберите видео MP4, MOV или WebM до 1:30 и 100 МБ.|בחרו סרטון MP4, MOV או WebM עד 1:30 ו-100 MB.|اختر فيديو MP4 أو MOV أو WebM حتى 1:30 و100 ميغابايت.|Choose MP4, MOV or WebM up to 1:30 and 100 MB.'
function ReadyVideo({ w, t, busy, send, code, done }) {
  const [url, preview] = useState(''),
    [seconds, duration] = useState(0),
    [progress, setProgress] = useState(null)
  useEffect(
    () => () => {
      if (url) URL.revokeObjectURL(url)
    },
    [url],
  )
  return (
    <form
      className={css.portal}
      onSubmit={async (e) => {
        e.preventDefault()
        if (busy || !(seconds > 0 && seconds <= 90)) return
        setProgress(0)
        const ok = await send(
          w.id,
          new FormData(e.currentTarget).get('video'),
          setProgress,
          code,
          false,
        )
        setProgress(null)
        if (ok) {
          preview('')
          duration(0)
          done()
        }
      }}
    >
      <label>
        {t(invalidVideo)}
        <input
          type="file"
          accept="video/mp4,video/quicktime,video/webm,.mov,.mp4,.webm"
          name="video"
          required
          disabled={busy}
          onChange={(e) => {
            const file = e.target.files?.[0]
            duration(0)
            if (!file) {
              preview('')
              return
            }
            if (!file.size || file.size > 100 * 1024 * 1024) {
              preview('')
              duration(-1)
              return
            }
            preview(URL.createObjectURL(file))
          }}
        />
      </label>
      {url && (
        <video
          key={url}
          src={url}
          style={{ width: '100%', maxHeight: 320 }}
          preload="metadata"
          controls
          controlsList="nodownload noremoteplayback"
          playsInline
          onLoadedMetadata={(e) => duration(e.currentTarget.duration)}
          onError={() => duration(-1)}
        />
      )}
      {seconds > 0 && Number.isFinite(seconds) && (
        <small>
          {Math.floor(seconds / 60)}:
          {String(Math.floor(seconds % 60)).padStart(2, '0')} / 1:30
        </small>
      )}
      {(seconds < 0 || seconds > 90) && (
        <strong role="alert">{t(invalidVideo)}</strong>
      )}
      <label>
        <input key={url} type="checkbox" required disabled={busy} />{' '}
        {t(
          'У меня есть права на видео и звук. После проверки ролик будет показан в карточке картины вместо прежнего.|יש לי זכויות לסרטון ולשמע. לאחר אישור הסרטון יחליף את הסרטון הקודם ביצירה.|لدي حقوق الفيديو والصوت. بعد الموافقة سيحل الفيديو محل السابق في صفحة اللوحة.|I have rights to the video and audio. Once approved it will replace the previous video on the painting page.',
        )}
      </label>
      {progress !== null && (
        <progress value={progress} max="100">
          {progress}%
        </progress>
      )}
      <button
        className="primary"
        disabled={busy || !(seconds > 0 && seconds <= 90)}
      >
        {t(
          'Отправить ролик на проверку|שליחה לבדיקה|إرسال للمراجعة|Submit for review',
        )}
      </button>
    </form>
  )
}
export function PrivatePlayer({
  id: base,
  clipTitle,
  versions = [],
  t,
  subtitles,
  l,
  publicWork = false,
  videoLocales = [],
}) {
  const [manual, pick] = useState(null)
  useEffect(() => {
    pick(null)
  }, [l])
  const selected = manual ?? Object.keys(languages)[l]
  const siteLang = Object.keys(languages)[l]
  const variant = videoLocales.includes(siteLang) ? siteLang : ''
  const resume = useRef(null)
  const previousVariant = useRef(variant)
  const phrases =
    subtitles?.[selected]?.match(/.{1,45}(?:\s+|$)|.{1,45}/gu) || []
  const [id, choose] = useState(base)
  const ref = useRef(null)
  const [playing, play] = useState(false),
    [muted, mute] = useState(false),
    [time, seek] = useState(0),
    [duration, length] = useState(0),
    [failed, fail] = useState(false)
  if (previousVariant.current !== variant) {
    previousVariant.current = variant
    resume.current = { time, playing }
  }
  const line =
    phrases[
      Math.min(
        phrases.length - 1,
        Math.floor((time / (duration || 1)) * phrases.length),
      )
    ]
  const frame = useRef(null)
  const [expanded, expand] = useState(false)
  useEffect(() => {
    const v = ref.current
    const sync = () => expand(document.fullscreenElement === frame.current)
    document.addEventListener('fullscreenchange', sync)
    return () => {
      v?.pause()
      document.removeEventListener('fullscreenchange', sync)
    }
  }, [])
  const toggle = () => {
    const v = ref.current
    if (v.paused) v.play().catch(() => fail(true))
    else v.pause()
  }
  const stamp = (n) =>
    Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0')
  return (
    <div
      ref={frame}
      className={css.player}
      onContextMenu={(e) => e.preventDefault()}
    >
      {clipTitle && (
        <VideoHeading
          title={clipTitle}
          t={t}
          code={
            subtitles
              ? selected
              : (versions.find((v) => v.id === id) || versions[0])?.lang
          }
        />
      )}
      {subtitles && (
        <label>
          {t('Язык субтитров|שפת הכתוביות|لغة الترجمة|Subtitle language')}
          <select
            data-subtitles
            value={selected}
            onChange={(e) => pick(e.target.value)}
          >
            {Object.entries(languages).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
            <option value="off">
              {t('Без титров|ללא כתוביות|بلا ترجمة|Off')}
            </option>
          </select>
        </label>
      )}
      {!subtitles && versions.length > 0 && (
        <label>
          {t('Версия ролика|גרסת הסרטון|نسخة الفيديو|Video version')}
          <select
            data-playback
            value={id}
            onChange={(e) => {
              ref.current.pause()
              play(false)
              seek(0)
              length(0)
              fail(false)
              choose(e.target.value)
            }}
          >
            {versions.map((v) => (
              <option key={v.id} value={v.id}>
                {languages[v.lang]}
              </option>
            ))}
          </select>
        </label>
      )}
      <div style={{ position: 'relative' }}>
        <video
          style={
            publicWork
              ? {
                  width: '100%',
                  height: 'auto',
                  maxHeight: '65vh',
                  objectFit: 'contain',
                }
              : undefined
          }
          autoPlay={publicWork && (resume.current?.playing ?? true)}
          ref={ref}
          playsInline
          controlsList="nodownload noremoteplayback"
          disableRemotePlayback
          disablePictureInPicture
          draggable={false}
          preload="metadata"
          src={
            publicWork
              ? '/api/catalog?watch=' + id + (variant ? '&lang=' + variant : '')
              : media(id)
          }
          onClick={toggle}
          onPlay={() => play(true)}
          onPause={() => play(false)}
          onTimeUpdate={(e) => seek(e.currentTarget.currentTime)}
          onError={() => fail(true)}
          onLoadedMetadata={(e) => {
            const video = e.currentTarget
            length(video.duration)
            fail(false)
            if (resume.current) {
              video.currentTime = Math.min(resume.current.time, video.duration)
              if (resume.current.playing) video.play().catch(() => {})
              else video.pause()
              resume.current = null
            }
          }}
        />
        {line && (
          <span data-line dir="auto" className={css.subtitle}>
            {line}
          </span>
        )}
      </div>
      <input
        type="range"
        dir="ltr"
        min="0"
        max={duration || 1}
        step=".1"
        value={time}
        disabled={!duration}
        aria-label={t('Перемотка|מיקום בסרטון|موضع الفيديو|Seek')}
        onChange={(e) => {
          ref.current.currentTime = e.target.valueAsNumber
          seek(e.target.valueAsNumber)
        }}
      />
      <div className="between">
        <button
          type="button"
          onClick={toggle}
          aria-label={t(
            playing
              ? 'Пауза|השהיה|إيقاف مؤقت|Pause'
              : 'Смотреть|ניגון|تشغيل|Play',
          )}
        >
          {playing ? 'Ⅱ' : '▶'}
        </button>
        <small dir="ltr">
          {stamp(time)} / {stamp(duration)}
        </small>
        <button
          type="button"
          aria-label={t(
            muted
              ? 'Включить звук|הפעלת קול|تشغيل الصوت|Unmute'
              : 'Выключить звук|השתקה|كتم الصوت|Mute',
          )}
          onClick={() => {
            ref.current.muted = !muted
            mute(!muted)
          }}
        >
          {muted ? '🔇' : '🔊'}
        </button>
        {typeof document !== 'undefined' && document.fullscreenEnabled && (
          <button
            type="button"
            aria-label={t(
              expanded
                ? 'Свернуть|יציאה ממסך מלא|تصغير|Exit full screen'
                : 'На весь экран|מסך מלא|ملء الشاشة|Full screen',
            )}
            onClick={() => {
              ;(expanded
                ? document.exitFullscreen()
                : frame.current.requestFullscreen()
              ).catch(() => {})
            }}
          >
            {expanded ? '↙' : '⛶'}
          </button>
        )}
      </div>
      {failed && (
        <small role="alert">
          {t(
            'Обновите страницу и войдите снова.|רעננו והתחברו מחדש.|حدّث الصفحة وسجّل الدخول.|Refresh and sign in again.',
          )}
        </small>
      )}
    </div>
  )
}

export function ArtistPortal({ t, l, legacy, directUpload, resale }) {
  const identity = useContext(ArtistIdentity)
  const [studioLang, setStudioLang] = useState('ru')
  const [selectedID, selectPainting] = useState('')
  const [archive, showArchive] = useState(false)
  const [returnSection, setReturnSection] = useState(directUpload ? 'art' : '')
  const [error, warn] = useState('')
  const [data, show, locale, notice] = useArtistList(t, warn),
    [busy, wait] = useState(false),
    [screen, go] = useState(directUpload ? 'add' : ''),
    [message, say] = useState('')
  const [photo, setPhoto] = useState(null)
  const [uploading, expand] = useState(directUpload)
  const upload = (
    <div>
      <button
        type="button"
        className="primary"
        aria-expanded={uploading}
        onClick={() => expand(!uploading)}
      >
        {t(add)} · QR
      </button>
      {uploading && (
        <ArtworkPhoto
          t={t}
          photo={photo}
          onChange={setPhoto}
          busy={busy}
          optional
        />
      )}
    </div>
  )
  const top = useRef(null)
  const running = data?.job?.status === 'rendering'
  function move(next) {
    go(next)
    warn('')
    say('')
    top.current?.closest('dialog')?.scrollTo(0, 0)
  }
  async function sendReady(id, file, progress, videoLang, allSlots) {
    if (busy || !file) return false
    wait(true)
    warn('')
    say('')
    try {
      if (typeof file === 'string') {
        const form = new FormData()
        for (const [key, value] of Object.entries({
          id,
          op: 'readyVideo',
          phoneFile: file,
          videoLang,
          rights: 'yes',
        }))
          form.set(key, value)
        const result = await request(form, locale)
        show(result)
        return !result.login
      }
      let token = ''
      const step = 3 * 1024 * 1024
      for (let offset = 0; offset < file.size; offset += step) {
        const form = new FormData()
        for (const [k, v] of Object.entries({
          id,
          op: 'readyVideo',
          allSlots: allSlots ? 'yes' : 'no',
          videoLang,
          offset,
          token,
          size: file.size,
          rights: 'yes',
        }))
          form.set(k, String(v))
        form.set('part', file.slice(offset, offset + step), 'part.bin')
        const result = await request(form, locale)
        if (result.login) {
          show(result)
          return false
        }
        progress(Math.min(100, Math.round((100 * (offset + step)) / file.size)))
        if (result.token) token = result.token
        else {
          show(result)
          window.dispatchEvent(new Event('avira-catalog-change'))
          return true
        }
      }
    } catch (e) {
      warn(
        e === 429
          ? 'Студия занята. Попробуйте позже.|נסו שוב מאוחר יותר|حاول لاحقًا|Studio busy. Try later.'
          : e === 409
            ? 'Достигнут лимит или загрузка прервалась.|ההעלאה הופסקה או שהגעתם למגבלה|توقف الرفع أو تم بلوغ الحد|Upload interrupted or limit reached'
            : errorText,
      )
    } finally {
      wait(false)
    }
    return false
  }
  async function act(op, form, file) {
    if (busy) return
    wait(true)
    warn('')
    say('')
    try {
      form.set('op', op)
      if (file) form.set('file', await picture(file), 'painting.jpg')
      const next = await request(form, locale)
      show(next)
      if (op === 'register') setReturnSection('art')
      if (['setVideoSlot', 'withdrawVideo'].includes(op))
        window.dispatchEvent(new Event('avira-catalog-change'))
      else move(op === 'register' ? 'add' : '')
      if (op === 'register')
        say(
          'Профиль создан и отправлен на проверку.|הפרופיל נוצר ונשלח לבדיקה.|تم إنشاء الملف وإرساله للمراجعة.|Profile created and submitted for review.',
        )
      if (op === 'removeArtwork') {
        selectPainting('')
        window.dispatchEvent(new Event('avira-catalog-change'))
        say('Картина удалена|היצירה נמחקה|تم حذف اللوحة|Painting removed')
      }
      if (op === 'photo') setPhoto(null)
      if (op === 'photo')
        say(
          'Картина на проверке. Уже можно создать ролик.|היצירה בבדיקה. אפשר ליצור סרטון כעת.|اللوحة قيد المراجعة. يمكنك إنشاء فيديو الآن.|Artwork under review. You can create a video now.',
        )
    } catch (e) {
      warn(
        e === 429
          ? 'Студия занята или достигнут дневной лимит. Попробуйте позже.|נסו שוב מאוחר יותר.|حاول لاحقاً.|Busy or daily limit reached. Try later.'
          : e === 413
            ? 'Выберите фото до 25 МБ|בחרו תמונה עד 25MB|اختر صورة حتى 25 ميغا|Choose a photo up to 25 MB'
            : errorText,
      )
    } finally {
      wait(false)
    }
  }
  const a = data?.artist
  const selectedWork = data?.works?.find((w) => w.id === selectedID)
  const archived = (c) => !data.works.some((w) => w.id === c.work)
  function stopHidden(e) {
    if (!e.currentTarget.open)
      e.currentTarget
        .querySelectorAll('video')
        .forEach((video) => video.pause())
  }
  function renderVideos(matches, mode = 'archive') {
    const clips = data.clips.filter(matches)
    const uploads =
      mode === 'studio' ? [] : (data.uploads || []).filter(matches)
    return (
      <>
        {' '}
        {!!uploads?.length && (
          <details onToggle={stopHidden}>
            <summary>
              {t(
                'Управление загрузками|ניהול העלאות|إدارة الملفات|Manage uploads',
              )}
            </summary>
            <h3>
              {t(
                'Загруженные ролики|סרטונים שהועלו|الفيديوهات المرفوعة|Uploaded videos',
              )}
            </h3>
            <div className={css.grid}>
              {uploads.map((c) => (
                <article key={c.id}>
                  <VideoHeading
                    t={t}
                    title={
                      c.title?.replace(
                        / · (עברית|Русский|English|العربية)$/u,
                        '',
                      ) ||
                      selectedWork?.title ||
                      t(studioArchive)
                    }
                    code={c.lang}
                  />
                  <details onToggle={stopHidden}>
                    <summary>{t('Просмотр|צפייה|عرض|Preview')}</summary>
                    <PrivatePlayer t={t} l={l} id={c.id} />
                  </details>
                  <small>
                    {t(captions[c.status])} {c.reason}
                  </small>
                  {['pending', 'approved'].includes(c.status) && (
                    <button
                      className="link"
                      disabled={busy || running}
                      onClick={() => {
                        if (
                          !confirm(
                            t(
                              'Снять ролик с проверки или публикации?|להסיר את הסרטון?|سحب الفيديو؟|Withdraw video?',
                            ),
                          )
                        )
                          return
                        const form = new FormData()
                        form.set('id', c.id)
                        act('withdrawVideo', form)
                      }}
                    >
                      {t(
                        'Отозвать ролик|הסרת סרטון|سحب الفيديو|Withdraw video',
                      )}
                    </button>
                  )}
                </article>
              ))}
            </div>
          </details>
        )}
        {clips.length > 0 && (
          <details onToggle={stopHidden}>
            <summary>{t(studioArchive)}</summary>
            <small>{t(privacy)}</small>
            <div className={css.grid}>
              {clips.map((c) => (
                <article key={c.id}>
                  <PrivatePlayer
                    key={c.id}
                    clipTitle={
                      data.works.find((w) => w.id === c.work)?.title ||
                      t('Ролик|סרטון|فيديو|Video')
                    }
                    t={t}
                    id={c.id}
                    versions={c.versions}
                    subtitles={c.subtitles}
                    l={l}
                  />

                  <button
                    className="link"
                    disabled={busy || running}
                    onClick={() => {
                      if (
                        confirm(
                          t(
                            'Удалить ролик из кабинета?|למחוק את הסרטון?|حذف الفيديو؟|Delete this video?',
                          ),
                        )
                      ) {
                        const f = new FormData()
                        f.set('id', c.id)
                        act('remove', f)
                      }
                    }}
                  >
                    {t('Удалить ролик|מחיקת סרטון|حذف الفيديو|Delete video')}
                  </button>
                </article>
              ))}
            </div>
          </details>
        )}
      </>
    )
  }
  const work = data?.works?.find((w) => w.id === screen)
  const home = () => move('')
  return (
    <section
      className={css.portal}
      ref={top}
      onPlayCapture={(e) => {
        if (e.target.dataset.camera) return
        for (const player of e.currentTarget.querySelectorAll('video,audio'))
          if (player !== e.target && !player.dataset.camera && !player.paused)
            player.pause()
      }}
    >
      {busy && (
        <p role="status">{t('Сохраняем…|שומרים…|جارٍ الحفظ…|Saving…')}</p>
      )}
      {(!a || screen || returnSection) && notice}
      {message && (screen || returnSection) && (
        <p className={css.note} role="status">
          {t(message)}
        </p>
      )}
      {data && !a && !data.login && !work && !photo && (
        <button className="secondary" disabled={busy} onClick={resale}>
          {t(resaleLabel)}
        </button>
      )}
      {!data && !error && <p>…</p>}
      {data?.login ? (
        <Login t={t} panel="portal" />
      ) : data && !a ? (
        <Registration {...{ t, act, busy, upload }} />
      ) : (
        a && (
          <>
            {work ? (
              <>
                {renderVideos((c) => c.work === work.id, 'studio')}
                <Editor
                  initial={studioLang}
                  full={
                    data.clips.length >= 5 ||
                    data.uploads?.filter((c) =>
                      ['approved', 'pending'].includes(c.status),
                    ).length >= 5
                  }
                  named={a.mode === 'named'}
                  key={screen}
                  {...{ work, t, l, act, busy }}
                  back={home}
                />
              </>
            ) : screen === 'add' ? (
              <>
                <button
                  type="button"
                  className="link"
                  disabled={busy}
                  onClick={home}
                >
                  {t('В кабинет|לאזור האישי|العودة للحساب|Back to workspace')}
                </button>
                <Painting
                  {...{ t, act, busy, photo, setPhoto }}
                  anonymous={a.mode === 'anonymous'}
                />
              </>
            ) : (
              <>
                <Desk
                  t={t}
                  l={l}
                  picture={picture}
                  profileInfo={
                    <>
                      {identity}
                      {(data.clips.some(archived) ||
                        data.uploads?.some(archived)) && (
                        <details
                          open={archive}
                          onToggle={(e) => showArchive(e.currentTarget.open)}
                        >
                          <summary>
                            {t(
                              'Ролики удалённых картин|סרטוני יצירות שנמחקו|فيديوهات اللوحات المحذوفة|Videos of removed paintings',
                            )}
                          </summary>
                          {archive && renderVideos(archived)}
                        </details>
                      )}
                      <div className="between">
                        <small>{t(captions[a.status])}</small>
                        {a.status === 'active' && (
                          <a
                            className="link"
                            href={'/artists/' + a.id + '/?lang=' + locale}
                          >
                            {t(
                              'Открыть профиль|פתיחת פרופיל|عرض الملف|Open profile',
                            )}
                          </a>
                        )}
                      </div>
                    </>
                  }
                  resaleInfo={
                    <button className="link" onClick={resale}>
                      {t(
                        'Прежние объявления перепродажи|מודעות מכירה חוזרת קודמות|إعلانات إعادة البيع السابقة|Earlier resale listings',
                      )}
                    </button>
                  }
                  works={data.works}
                  selectedWork={selectedWork}
                  legacyVideos={
                    selectedWork && {
                      busy: busy || running,
                      library: (data.uploads || [])
                        .filter(
                          (c) =>
                            c.work === selectedID &&
                            ['pending', 'approved'].includes(c.status),
                        )
                        .map((c) => ({
                          id: c.id,
                          src: media(c.id),
                          label: [
                            c.title,
                            languages[c.lang],
                            t(captions[c.status]),
                          ]
                            .filter(Boolean)
                            .join(' · '),
                        })),
                      set: (slot, clip) => {
                        const form = new FormData()
                        form.set('id', selectedID)
                        form.set('slot', slot)
                        form.set('video', clip?.id || '')
                        act('setVideoSlot', form)
                      },
                      phone: (code, id) => {
                        if (
                          !confirm(
                            t(
                              'Подтверждаете права на видео и звук и отправку ролика на проверку?|לאשר זכויות על הסרטון והשמע ולשלוח לבדיקה?|تأكيد حقوق الفيديو والصوت وإرساله للمراجعة؟|Confirm rights to video and audio and submit for review?',
                            ),
                          )
                        )
                          return
                        return sendReady(selectedID, id, () => {}, code, false)
                      },
                      upload: (code, done) => (
                        <ReadyVideo
                          code={code}
                          done={done}
                          w={selectedWork}
                          t={t}
                          busy={busy || running}
                          send={sendReady}
                        />
                      ),
                      withdraw: (id) => {
                        const form = new FormData()
                        form.set('id', id)
                        act('withdrawVideo', form)
                      },
                      studio: (code) => {
                        setStudioLang(code)
                        move(selectedID)
                      },
                      send: (file, code, all) =>
                        confirm(
                          t(
                            'Подтверждаете права на видео и звук и отправку на проверку для публикации?|לאשר זכויות על הסרטון והשמע ולשלוח לבדיקה לפרסום?|تأكيد حقوق الفيديو والصوت وإرساله للمراجعة للنشر؟|Confirm rights to the video and audio and submit for publication review?',
                          ),
                        ) && sendReady(selectedID, file, () => {}, code, all),
                    }
                  }
                  chooseWork={(id) => {
                    selectPainting(id)
                    move('')
                  }}
                  onQuickAdd={() => move('add')}
                  legacy={legacy}
                  initialKind={returnSection}
                  onSection={(key) => {
                    selectPainting('')
                    showArchive(false)
                    setReturnSection(key)
                    say('')
                    warn('')
                  }}
                >
                  {selectedWork && (
                    <>
                      {running && data.job.work === selectedID && (
                        <p className={css.note} role="status">
                          {t(
                            data.job?.upload
                              ? 'Обрабатываем видео. После обработки оно поступит на проверку.|מעבדים את הסרטון לפני בדיקה.|نعالج الفيديو قبل المراجعة.|Processing video before moderation.'
                              : waitText,
                          )}
                        </p>
                      )}
                      {data.job?.status === 'error' &&
                        data.job.work === selectedID && (
                          <p role="alert">
                            {t(
                              data.job?.upload
                                ? invalidVideo
                                : 'Не удалось создать ролик. Откройте редактор и повторите.|יצירת הסרטון נכשלה. נסו שוב.|تعذر إنشاء الفيديو. حاول مجددًا.|Video failed. Try again in the editor.',
                            )}
                          </p>
                        )}
                      <button
                        type="button"
                        className="secondary"
                        style={{ color: '#963821' }}
                        disabled={busy || running}
                        onClick={() => {
                          if (
                            !confirm(
                              selectedWork.title +
                                '\n' +
                                t(
                                  'Удалить картину из кабинета и каталога? Ролики останутся в кабинете.|למחוק את היצירה מהאזור האישי ומהקטלוג? הסרטונים יישארו באזור האישי.|حذف اللوحة من الحساب والكتالوج؟ ستبقى الفيديوهات في الحساب.|Remove the painting from your workspace and catalogue? Videos will stay in your workspace.',
                                ),
                            )
                          )
                            return
                          const form = new FormData()
                          form.set('id', selectedWork.id)
                          form.set('version', String(selectedWork.version))
                          act('removeArtwork', form)
                        }}
                      >
                        {t(
                          'Удалить картину|מחיקת יצירה|حذف اللوحة|Delete painting',
                        )}
                      </button>
                    </>
                  )}
                </Desk>
              </>
            )}
          </>
        )
      )}
      {error && <p role="alert">{t(error)}</p>}
    </section>
  )
}

export function PaintingDetail({ work, t, l }) {
  const [watch, set] = useState(false)
  if (work?.card)
    return (
      <PublicDesk card={work.card} t={t} l={l}>
        {work.originalVideo && (
          <PrivatePlayer publicWork t={t} l={l} {...work.originalVideo} />
        )}
      </PublicDesk>
    )
  if (!work)
    return (
      <p>
        {t('Загрузка картины…|טוען יצירה…|جار تحميل اللوحة…|Loading artwork…')}
      </p>
    )
  return (
    <section className={css.portal}>
      <h2 dir="auto">{work.title}</h2>
      {work.video && (
        <div className="row">
          <button className={watch ? '' : 'primary'} onClick={() => set(false)}>
            {t('Картина|יצירה|اللوحة|Painting')}
          </button>
          <button className={watch ? 'primary' : ''} onClick={() => set(true)}>
            {t(
              '▶ Смотреть ролик|▶ צפייה בסרטון|▶ مشاهدة الفيديو|▶ Watch video',
            )}
          </button>
        </div>
      )}
      {watch && work.video ? (
        <PrivatePlayer
          publicWork
          id={work.id}
          t={t}
          l={l}
          subtitles={work.subtitles}
          videoLocales={work.videoLocales}
        />
      ) : (
        <img
          style={{ width: '100%', maxHeight: '68vh', objectFit: 'contain' }}
          alt={work.title}
          src={'/avira-media/' + work.id}
        />
      )}
      {work.resale ? (
        <p>
          <bdi>{work.artist || t(unknownLabel)}</bdi> ·{' '}
          {t(
            'Перепродажа · от владельца|מכירה חוזרת · מהבעלים|إعادة بيع · من المالك|Resale · by owner',
          )}
        </p>
      ) : (
        <a
          className="link"
          href={'/?portfolio=' + encodeURIComponent(work.slug)}
        >
          {t(
            'Профиль и портфолио|פרופיל ותיק עבודות|الملف ومعرض الأعمال|Profile & portfolio',
          )}{' '}
          · {work.artist}
        </a>
      )}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <a className="primary" href="/?contactSite=1">
          {t('Написать в AVIRA|כתבו ל-AVIRA|راسل AVIRA|Message AVIRA')}
        </a>
        <a
          className="primary"
          href={'/?contactArtist=' + encodeURIComponent(work.slug)}
        >
          {work.resale
            ? t('Написать продавцу|כתבו למוכר|راسل البائع|Message seller')
            : t('Написать художнику|כתבו לאמן|راسل الفنان|Message the artist')}
        </a>
      </div>
      <p
        dir="auto"
        style={{ whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}
      >
        {work.description.replace(/^(\d+)Ч(\d+)/, '$1 × $2')}
      </p>
    </section>
  )
}
