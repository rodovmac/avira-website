'use client'
import { useEffect, useState, useRef } from 'react'
import { ArtworkPhoto } from './wall'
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
const videoTitle = 'Мои ролики|הסרטונים שלי|فيديوهاتي|My videos'
const studio = 'Создать ролик|יצירת סרטון|إنشاء فيديو|Create video'
const add = 'Добавить картину|הוספת יצירה|إضافة لوحة|Add artwork'
const privacy =
  'Ролики видны только вам в кабинете AVIRA. Скачивание и отправка недоступны.|רק אתם יכולים לצפות בסרטונים בחשבון AVIRA. אין הורדה או שיתוף.|الفيديوهات متاحة لك فقط في حساب AVIRA دون تنزيل أو مشاركة.|Only you can watch these videos in AVIRA. No download or sharing.'
async function request(body) {
  const res = await fetch(endpoint, {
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
function Registration({ t, act, busy }) {
  const [anon, setAnon] = useState(false)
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
      <label>
        {t('Как показывать автора|הצגת האמן|عرض الفنان|Public identity')}
        <select
          name="mode"
          onChange={(e) => setAnon(e.target.value === 'anonymous')}
        >
          <option value="named">
            {t('Под своим именем|בשם מלא|بالاسم الحقيقي|Real name')}
          </option>
          <option value="anonymous">
            {t('Анонимно, под псевдонимом|בשם בדוי|باسم مستعار|Pseudonym')}
          </option>
        </select>
      </label>
      <label>
        {t('Имя и фамилия|שם מלא|الاسم الكامل|Full name')}
        <input name="name" required autoComplete="name" maxLength={120} />
      </label>
      {anon && (
        <label>
          {t('Публичный псевдоним|כינוי פומבי|الاسم المستعار|Public alias')}
          <input required name="pseudonym" maxLength={120} />
        </label>
      )}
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
      {!anon && (
        <label>
          {t(
            'Об авторе · необязательно|על האמן · לא חובה|عن الفنان · اختياري|Artist bio · optional',
          )}
          <textarea name="bio" maxLength={1500} />
        </label>
      )}
      <label>
        <input type="checkbox" name="agree" value="yes" required />{' '}
        {t(
          'Согласен на хранение данных профиля и публикацию после модерации в выбранном режиме.|אני מסכים לשמירת הפרטים ופרסום לאחר בדיקה במצב שנבחר.|أوافق على حفظ البيانات والنشر بعد المراجعة وفق خياري.|I agree to profile storage and publication after review in my selected mode.',
        )}
      </label>
      <button className="primary" disabled={busy || !whatsappNumber(phone)}>
        {t('Зарегистрироваться|הרשמה|تسجيل|Register')}
      </button>
    </form>
  )
}
function Painting({ t, act, busy, anonymous }) {
  const [photo, setPhoto] = useState(null)
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        act('photo', new FormData(e.currentTarget), photo)
      }}
    >
      <h3>{t(add)}</h3>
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
            'Цена, ₪ · необязательно|מחיר ₪ · לא חובה|السعر ₪ · اختياري|Price ₪ · optional',
          )}
          <input name="price" type="number" min="1" max="999999999" />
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
function Editor({ work, t, l, act, busy, back }) {
  const [lang, selectLang] = useState(Object.keys(languages)[l] || 'he')
  const [tracks, saveTracks] = useState({})
  const [texts, write] = useState({})
  const [captions, caption] = useState({})
  const files = { ...tracks[lang], music: tracks.music }
  function change(fn) {
    saveTracks((old) => {
      const { music, ...local } = fn({ ...old[lang], music: old.music })
      return { ...old, music, [lang]: local }
    })
  }
  const voices = Object.keys(tracks).filter(
    (k) => k !== 'music' && voiced(tracks[k]),
  )
  const versions = voices.length ? voices : [lang]
  const invalid = versions.some(
    (k) => captions[k] && (texts[k]?.length || 0) > 1200,
  )
  const [recording, record] = useState(false),
    [loading, prepare] = useState(false)
  const [x, update] = useState({
    seconds: 15,
    format: 'portrait',
    template: 'room',
    captions: null,
  })
  const set = (patch) => update((old) => ({ ...old, ...patch }))
  const blocked = busy || loading || recording
  function render() {
    const missing = Object.keys(texts).filter(
      (k) => texts[k]?.trim() && !voiced(tracks[k]),
    )
    if (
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
    form.set('lang', versions[0])
    for (const [k, v] of Object.entries(x))
      if (v != null) form.set(k, String(v))
    for (const k of versions) {
      if (captions[k]) form.set('captions_' + k, texts[k] || '')
      if (voices.length || tracks.music) {
        const pcm = mixSamples({ ...tracks[k], music: tracks.music }, x.seconds)
        form.set('mix_' + k, new Blob([compact(pcm)]), 'audio.ulaw')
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
      <p>{t(privacy)}</p>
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
            <option value="room">{t('Интерьер|חלל הבית|غرفة|Interior')}</option>
            <option value="gallery">{t('Галерея|גלריה|معرض|Gallery')}</option>
            <option value="detail">{t('Детали|פרטים|تفاصيل|Details')}</option>
          </select>
        </label>
      </div>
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
      <strong>
        {languages[lang]} ·{' '}
        {voiced(tracks[lang])
          ? t('Голос записан|הוקלט|تم التسجيل|Recorded')
          : t('Добавьте голос|הוסיפו קריינות|أضف صوتًا|Add voice')}
      </strong>
      {Object.keys(texts)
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
      <SoundPanel
        key={lang}
        script={texts[lang] || ''}
        write={(value) => write((prev) => ({ ...prev, [lang]: value }))}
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
      {!voices.length && !tracks.music && (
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
          : t('Без речи|ללא קריינות|بدون تعليق|No narration')}
      </p>
      {invalid && (
        <p role="alert">
          {t(
            'Сократите субтитры до 1200 знаков|קצרו כתוביות ל־1200 תווים|اختصر الترجمة إلى 1200 حرف|Shorten captions to 1200 characters',
          )}
        </p>
      )}
      <button
        className="primary"
        disabled={blocked || invalid}
        onClick={render}
      >
        {t(studio)}
      </button>
    </section>
  )
}
function PrivatePlayer({ id: base, versions = [], t }) {
  const [id, choose] = useState(base)
  const ref = useRef(null)
  const [playing, play] = useState(false),
    [muted, mute] = useState(false),
    [time, seek] = useState(0),
    [duration, length] = useState(0),
    [failed, fail] = useState(false)
  const toggle = () => {
    const v = ref.current
    if (v.paused) v.play().catch(() => fail(true))
    else v.pause()
  }
  const stamp = (n) =>
    Math.floor(n / 60) + ':' + String(Math.floor(n % 60)).padStart(2, '0')
  return (
    <div className={css.player} onContextMenu={(e) => e.preventDefault()}>
      {versions.length > 0 && (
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
      <video
        ref={ref}
        playsInline
        controlsList="nodownload noremoteplayback"
        disableRemotePlayback
        disablePictureInPicture
        draggable={false}
        preload="metadata"
        src={media(id)}
        onClick={toggle}
        onPlay={() => play(true)}
        onPause={() => play(false)}
        onTimeUpdate={(e) => seek(e.currentTarget.currentTime)}
        onError={() => fail(true)}
        onLoadedMetadata={(e) => length(e.currentTarget.duration)}
      />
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

export function ArtistPortal({ t, l, legacy }) {
  const [data, show] = useState(null),
    [busy, wait] = useState(false),
    [error, warn] = useState(''),
    [screen, go] = useState(''),
    [message, say] = useState('')
  const top = useRef(null)
  const running = data?.job?.status === 'rendering'
  useEffect(() => {
    let live = true
    const load = () =>
      request()
        .then((next) => {
          if (live) {
            show(next)
            warn('')
          }
        })
        .catch((e) => {
          if (live)
            warn(
              e === 403
                ? 'Профиль приостановлен|הפרופיל הושהה|تم تعليق الملف|Profile suspended'
                : errorText,
            )
        })
    if (!data) load()
    const timer = running ? setInterval(load, 4000) : null
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [running, !!data])
  function move(next) {
    go(next)
    warn('')
    say('')
    top.current?.closest('dialog')?.scrollTo(0, 0)
  }
  async function act(op, form, file) {
    if (busy) return
    wait(true)
    warn('')
    say('')
    try {
      form.set('op', op)
      if (file) form.set('file', await picture(file), 'painting.jpg')
      const next = await request(form)
      show(next)
      move(op === 'register' ? 'add' : '')
      if (op === 'register')
        say(
          'Профиль создан и отправлен на проверку.|הפרופיל נוצר ונשלח לבדיקה.|تم إنشاء الملف وإرساله للمراجعة.|Profile created and submitted for review.',
        )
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
  const work = data?.works?.find((w) => w.id === screen)
  const home = () => move('')
  return (
    <section className={css.portal} ref={top}>
      {busy && (
        <p role="status">{t('Сохраняем…|שומרים…|جارٍ الحفظ…|Saving…')}</p>
      )}
      {message && (
        <p className={css.note} role="status">
          {t(message)}
        </p>
      )}
      {!data && !error && <p>…</p>}
      {data?.login ? (
        <div className={css.entry}>
          <h2>
            {t('Кабинет художника|אזור האמן|حساب الفنان|Artist workspace')}
          </h2>
          <p>
            {t(
              'Войдите через Google, чтобы создать профиль, загрузить фотографию картины и смонтировать ролик.|היכנסו עם Google כדי ליצור פרופיל, להעלות תמונה ולערוך סרטון.|سجّل عبر Google لإنشاء ملف ورفع لوحة وإعداد فيديو.|Sign in with Google to register, upload a painting and edit a video.',
            )}
          </p>
          <a
            className="primary"
            href="/auth/sign-in?return_to=%2F%3Fartist%3D1"
          >
            {t(
              'Войти или зарегистрироваться через Google|כניסה או הרשמה עם Google|الدخول أو التسجيل عبر Google|Continue with Google',
            )}
          </a>
          <button className="link" onClick={legacy}>
            {t(
              'Открыть старую форму черновика|טופס הטיוטה הקודם|نموذج المسودة السابق|Open legacy draft form',
            )}
          </button>
        </div>
      ) : data && !a ? (
        <Registration {...{ t, act, busy }} />
      ) : (
        a && (
          <>
            <div className="between">
              <strong>{a.name}</strong>
              <small>{t(captions[a.status])}</small>
            </div>
            {work ? (
              <Editor key={screen} {...{ work, t, l, act, busy }} back={home} />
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
                  {...{ t, act, busy }}
                  anonymous={a.mode === 'anonymous'}
                />
              </>
            ) : (
              <>
                {a.status === 'active' && (
                  <a className="link" href={'/artists/' + a.id + '/'}>
                    {t('Открыть профиль|פתיחת פרופיל|عرض الملف|Open profile')}
                  </a>
                )}
                <button className="primary" onClick={() => move('add')}>
                  {t(add)}
                </button>
                {running && (
                  <p className={css.note} role="status">
                    {t(waitText)}
                  </p>
                )}
                {data.job?.status === 'error' && (
                  <p role="alert">
                    {t(
                      'Не удалось создать ролик. Откройте редактор и повторите.|יצירת הסרטון נכשלה. נסו שוב.|تعذر إنشاء الفيديو. حاول مجددًا.|Video failed. Try again in the editor.',
                    )}
                  </p>
                )}
                {data.clips.length > 0 && (
                  <>
                    <h3>
                      {t(videoTitle)} · {data.clips.length}/5
                    </h3>
                    <small>{t(privacy)}</small>
                    <div className={css.grid}>
                      {data.clips.map((c) => (
                        <article key={c.id}>
                          <PrivatePlayer
                            key={c.id}
                            t={t}
                            id={c.id}
                            versions={c.versions}
                          />
                          <strong>
                            {data.works.find((w) => w.id === c.work)?.title}
                          </strong>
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
                            {t(
                              'Удалить ролик|מחיקת סרטון|حذف الفيديو|Delete video',
                            )}
                          </button>
                        </article>
                      ))}
                    </div>
                  </>
                )}
                <h3>{t('Мои картины|היצירות שלי|لوحاتي|My paintings')}</h3>
                {data.clips.length >= 5 && (
                  <small>
                    {t(
                      'Сохранено 5 роликов. Удалите один, чтобы создать новый.|מחקו סרטון כדי ליצור חדש.|احذف فيديو لإنشاء آخر.|Remove one of your five videos to create another.',
                    )}
                  </small>
                )}
                <div className={css.grid}>
                  {data.works.map((w) => (
                    <article key={w.id}>
                      <img src={media(w.id)} alt={w.title} />
                      <strong>{w.title}</strong>
                      <small>{w.description}</small>
                      <small>
                        {t(captions[w.status])} {w.reason}
                      </small>
                      <button
                        className="secondary"
                        disabled={busy || running || data.clips.length >= 5}
                        onClick={() => move(w.id)}
                      >
                        {t(studio)}
                      </button>
                    </article>
                  ))}
                </div>
                <button className="link" onClick={legacy}>
                  {t(
                    'Мои черновики · старая форма|טופס טיוטה קודם|نموذج المسودة السابق|Legacy drafts',
                  )}
                </button>
              </>
            )}
          </>
        )
      )}
      {error && <p role="alert">{t(error)}</p>}
    </section>
  )
}
