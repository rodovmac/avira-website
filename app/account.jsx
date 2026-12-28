'use client'
import { UserRound } from 'lucide-react'
import { createPortal } from 'react-dom'
import { createContext, useState, useEffect } from 'react'
import { displayName } from '../lib/display-name.mjs'
import css from './account.module.css'

const lang = ['ru', 'he', 'ar', 'en']
const titles = {
  login: 'Войти|כניסה|تسجيل الدخول|Sign in',
  register: 'Создать аккаунт|יצירת חשבון|إنشاء حساب|Create account',
  activate:
    'Установить пароль и войти|הגדרת סיסמה וכניסה|تعيين كلمة المرور والدخول|Set password and sign in',
  setup:
    'Задать пароль AVIRA|הגדרת סיסמת AVIRA|تعيين كلمة مرور AVIRA|Set AVIRA password',
  name: 'Имя и фамилия|שם פרטי ושם משפחה|الاسم الأول واسم العائلة|First and last name',
}
const failed =
  'Не удалось выполнить действие. Повторите попытку.|הפעולה נכשלה. נסו שוב.|تعذرت العملية. حاول مجدداً.|Action failed. Please retry.'
const google =
  'Войти через Google|כניסה עם Google|الدخول عبر Google|Continue with Google'
const link = (panel) =>
  '/auth/sign-in?return_to=' +
  encodeURIComponent(
    panel === 'portal'
      ? '/?artist=1'
      : panel === 'resale'
        ? '/?resale=1'
        : '/?interiors=account',
  )
async function post(body) {
  const r = await fetch('/api/account', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-avira': '1' },
    body: JSON.stringify(body),
  })
  if (!r.ok) throw r.status
  return r.json()
}
export function Login({ t, panel, setup = false, activation = '' }) {
  const [mode, select] = useState(
      activation ? 'activate' : setup ? 'setup' : 'login',
    ),
    [error, warn] = useState(''),
    [busy, wait] = useState(false)
  const [copy, setCopy] = useState('')
  const registering = mode !== 'login'
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    const body = Object.fromEntries(new FormData(e.currentTarget))
    if (registering && body.password !== body.confirm)
      return warn(
        'Пароли не совпадают|הסיסמאות אינן תואמות|كلمتا المرور غير متطابقتين|Passwords do not match',
      )
    if (
      !registering &&
      ((!body.login.includes('@') &&
        !/^[a-z0-9][a-z0-9._-]{3,39}$/i.test(body.login.trim())) ||
        body.password.length < 12)
    ) {
      return warn(
        'Введите логин AVIRA и пароль от 12 символов. Если вы их не создавали, войдите через Google.|הזינו שם משתמש וסיסמת AVIRA בת 12 תווים לפחות. אם לא הגדרתם אותם, היכנסו עם Google.|أدخل اسم مستخدم AVIRA وكلمة مرور من 12 حرفًا على الأقل. إذا لم تعيّنهما فادخل عبر Google.|Enter your AVIRA username and password of at least 12 characters. If you have not set them, use Google.',
      )
    }
    delete body.confirm
    wait(true)
    warn('')
    try {
      await post({ ...body, op: mode, code: activation || undefined })
      try {
        localStorage.setItem('avira.session', String(Date.now()))
      } catch {}
      location.replace(
        panel === 'portal'
          ? '/?artist=1'
          : panel === 'resale'
            ? '/?resale=1'
            : '/?interiors=account',
      )
    } catch (e) {
      warn(
        {
          410: 'Ссылка недействительна, уже использована или указан другой адрес почты.|הקישור פג, נוצל או שכתובת הדוא״ל שונה.|الرابط منتهي أو مستخدم أو البريد مختلف.|Link expired, used, or email does not match.',
          401: 'Неверный логин или пароль AVIRA|שם משתמש או סיסמה שגויים|اسم المستخدم أو كلمة المرور غير صحيحة|Incorrect AVIRA login or password',
          409: 'Логин занят. Выберите другой.|שם המשתמש תפוס|اسم المستخدم مستخدم|Username unavailable',
          403: activation
            ? 'Сначала выйдите из другого аккаунта AVIRA.|צאו מהחשבון האחר תחילה.|اخرج من الحساب الآخر أولا.|Sign out of the other account first.'
            : 'Обновите страницу и войдите через Google.|רעננו והיכנסו עם Google|حدّث الصفحة وادخل عبر Google|Refresh and sign in with Google.',
          429: 'Слишком много попыток. Попробуйте через 10 минут.|נסו שוב בעוד 10 דקות|حاول بعد 10 دقائق|Try again in 10 minutes.',
          400: 'Проверьте имя, фамилию, логин и пароль.|בדקו את השם, שם המשתמש והסיסמה|تحقق من الاسم وبيانات الدخول|Check your name, username and password.',
        }[e] || failed,
      )
      wait(false)
    }
  }
  return (
    <div className={css.box}>
      {!setup && !activation && (
        <>
          <a className="primary" href={link(panel)}>
            {t(google)}
          </a>
          <small>
            {t(
              'Если вы уже входили через Google, выберите тот же аккаунт. Отдельный пароль AVIRA можно задать после входа.|אם כבר נכנסתם עם Google, בחרו באותו חשבון. אפשר להגדיר סיסמת AVIRA לאחר הכניסה.|إذا سبق أن دخلت عبر Google، اختر الحساب نفسه. يمكنك تعيين كلمة مرور AVIRA بعد الدخول.|Use the same Google account as before. You can set an AVIRA password after signing in.',
            )}
          </small>
          <details>
            <summary>
              {t(
                'Не получается войти через Google?|לא מצליחים להיכנס עם Google?|تعذر الدخول عبر Google?|Trouble with Google?',
              )}
            </summary>
            <p>
              {t(
                'Скопируйте ссылку и откройте её в Chrome или Edge. Завершите вход в том же браузере.|העתיקו את הקישור ופתחו ב-Chrome או Edge. השלימו את הכניסה באותו דפדפן.|انسخ الرابط وافتحه في Chrome أو Edge وأكمل الدخول في المتصفح نفسه.|Copy the link into Chrome or Edge and finish signing in there.',
              )}
            </p>
            <button
              className="link"
              type="button"
              onClick={async () => {
                const url = location.origin + link(panel)
                try {
                  await navigator.clipboard.writeText(url)
                  setCopy(
                    t(
                      'Ссылка скопирована|הקישור הועתק|تم نسخ الرابط|Link copied',
                    ),
                  )
                } catch {
                  setCopy(url)
                }
              }}
            >
              {t(
                'Скопировать ссылку для входа|העתקת קישור לכניסה|نسخ رابط الدخول|Copy sign-in link',
              )}
            </button>
            <p role="status" dir="auto">
              {copy}
            </p>
          </details>
        </>
      )}
      {mode === 'register' && (
        <small>
          {t(
            'Уже входили через Google? Войдите так же и задайте пароль в своём кабинете, чтобы не создавать второй аккаунт.|כבר נכנסתם עם Google? היכנסו שוב והגדירו סיסמה בחשבון הקיים.|إذا سبق أن دخلت عبر Google، عيّن كلمة المرور في حسابك الحالي.|Used Google before? Sign in with Google and set a password in your existing account.',
          )}
        </small>
      )}
      <form key={mode} onSubmit={submit}>
        <strong>
          {t(
            registering
              ? titles[mode]
              : 'Вход с паролем AVIRA|כניסה עם סיסמת AVIRA|الدخول بكلمة مرور AVIRA|Sign in with an AVIRA password',
          )}
        </strong>
        {mode === 'register' && (
          <label>
            {t(titles.name)}
            <input name="name" required autoComplete="name" maxLength={120} />
          </label>
        )}
        <label>
          {t(
            activation
              ? 'Электронная почта|דוא״ל|البريد الإلكتروني|Email'
              : registering
                ? 'Логин AVIRA|שם משתמש AVIRA|اسم مستخدم AVIRA|AVIRA username'
                : 'Логин или привязанная почта AVIRA|שם משתמש או דוא״ל מקושר|اسم المستخدم أو البريد المرتبط|AVIRA username or linked email',
          )}
          <input
            required
            name="login"
            dir="ltr"
            autoComplete="username"
            type={activation ? 'email' : 'text'}
            pattern={
              registering && !activation
                ? '[a-zA-Z0-9][a-zA-Z0-9._\\-]{3,39}'
                : undefined
            }
            minLength={registering && !activation ? 4 : undefined}
            maxLength={registering && !activation ? 40 : 254}
          />
        </label>
        {registering && (
          <small>
            {t(
              activation
                ? 'Придумайте новый пароль AVIRA от 12 символов. Не используйте пароль почты.|בחרו סיסמה חדשה בת 12 תווים לפחות, שונה מסיסמת הדוא״ל.|اختر كلمة مرور جديدة من 12 حرفاً على الأقل مختلفة عن البريد.|Use a new AVIRA password of 12 or more characters, different from your email password.'
                : '4–40 символов, латинские буквы и цифры. Пароль AVIRA — от 12 символов.|4–40 אותיות לטיניות וספרות. סיסמה של 12 תווים לפחות.|4–40 حرفاً لاتينياً وأرقاماً. كلمة المرور 12 حرفاً على الأقل.|4–40 Latin letters and digits. Use at least 12 characters for your AVIRA password.',
            )}
          </small>
        )}
        <label>
          {t('Пароль AVIRA|סיסמת AVIRA|كلمة مرور AVIRA|AVIRA password')}
          <input
            required
            type="password"
            name="password"
            autoComplete={registering ? 'new-password' : 'current-password'}
            minLength={registering ? 12 : undefined}
            maxLength={128}
          />
        </label>
        {registering && (
          <label>
            {t(
              'Повторите пароль|אימות סיסמה|تأكيد كلمة المرور|Repeat password',
            )}
            <input
              required
              type="password"
              name="confirm"
              autoComplete="new-password"
              minLength={12}
              maxLength={128}
            />
          </label>
        )}
        {error && <p role="alert">{t(error)}</p>}
        <button className="primary" disabled={busy}>
          {busy ? '…' : t(titles[mode])}
        </button>
      </form>
      {!setup && !activation && (
        <button
          type="button"
          className="link"
          disabled={busy}
          onClick={() => {
            warn('')
            select(registering ? 'login' : 'register')
          }}
        >
          {t(registering ? titles.login : titles.register)}
        </button>
      )}
    </div>
  )
}
function ChangePassword({ t, login }) {
  const [open, toggle] = useState(false)
  const [busy, wait] = useState(false)
  const [error, warn] = useState('')
  const [saved, done] = useState(false)
  if (!login)
    return (
      <a
        href="https://myaccount.google.com/signinoptions/password"
        className="secondary"
        target="_blank"
        rel="noopener noreferrer"
      >
        {t(
          'Сменить пароль Google ↗|שינוי סיסמת Google ↗|تغيير كلمة مرور Google ↗|Change Google password ↗',
        )}
      </a>
    )
  async function change(e) {
    e.preventDefault()
    if (busy) return
    const { currentPassword, password, confirm } = Object.fromEntries(
      new FormData(e.currentTarget),
    )
    if (password !== confirm)
      return warn(
        'Пароли не совпадают|הסיסמאות אינן תואמות|كلمتا المرور غير متطابقتين|Passwords do not match',
      )
    if (password === currentPassword)
      return warn(
        'Выберите другой пароль|בחרו סיסמה אחרת|اختر كلمة مرور مختلفة|Choose a different password',
      )
    warn('')
    wait(true)
    try {
      await post({ op: 'changePassword', currentPassword, password })
      toggle(false)
      done(true)
    } catch (status) {
      warn(
        {
          401: 'Неверный текущий пароль AVIRA|סיסמת AVIRA הנוכחית שגויה|كلمة مرور AVIRA الحالية غير صحيحة|Incorrect current AVIRA password',
          403: 'Войдите заново|היכנסו מחדש|سجل الدخول مجددًا|Please sign in again',
          429: 'Повторите через 10 минут|נסו שוב בעוד 10 דקות|حاول بعد 10 دقائق|Try again in 10 minutes',
        }[status] || failed,
      )
    } finally {
      wait(false)
    }
  }
  return (
    <>
      <button
        type="button"
        className="secondary"
        aria-expanded={open}
        disabled={busy}
        onClick={() => {
          toggle(!open)
          done(false)
          warn('')
        }}
      >
        {t('Сменить пароль|שינוי סיסמה|تغيير كلمة المرور|Change password')}
      </button>
      {saved && (
        <p role="status">
          {t(
            'Пароль AVIRA изменён. Другие сеансы AVIRA завершены.|סיסמת AVIRA שונתה. שאר החיבורים נותקו.|تم تغيير كلمة مرور AVIRA وإنهاء الجلسات الأخرى.|AVIRA password changed. Other sessions signed out.',
          )}
        </p>
      )}
      {open && (
        <form onSubmit={change}>
          <input readOnly hidden autoComplete="username" value={login} />
          <label>
            {t(
              'Текущий пароль AVIRA|סיסמת AVIRA הנוכחית|كلمة مرور AVIRA الحالية|Current AVIRA password',
            )}
            <input
              type="password"
              name="currentPassword"
              autoComplete="current-password"
              required
              maxLength={128}
              minLength={12}
            />
          </label>
          <label>
            {t(
              'Новый пароль AVIRA (от 12 символов)|סיסמת AVIRA חדשה (לפחות 12 תווים)|كلمة مرور AVIRA الجديدة (12 حرفًا على الأقل)|New AVIRA password (at least 12 characters)',
            )}
            <input
              type="password"
              name="password"
              autoComplete="new-password"
              required
              maxLength={128}
              minLength={12}
            />
          </label>
          <label>
            {t(
              'Повторите новый пароль|חזרו על הסיסמה החדשה|أعد كتابة كلمة المرور الجديدة|Repeat new password',
            )}
            <input
              type="password"
              name="confirm"
              autoComplete="new-password"
              required
              maxLength={128}
              minLength={12}
            />
          </label>
          <small>
            {t(
              'На других устройствах потребуется войти в AVIRA заново.|במכשירים אחרים תידרש כניסה מחדש ל-AVIRA.|ستحتاج إلى تسجيل الدخول إلى AVIRA مجددًا على الأجهزة الأخرى.|You will need to sign in to AVIRA again on other devices.',
            )}
          </small>
          {error && <p role="alert">{t(error)}</p>}
          <button className="primary" disabled={busy}>
            {busy
              ? '…'
              : t(
                  'Сохранить пароль|שמירת הסיסמה|حفظ كلمة المرور|Save password',
                )}
          </button>
        </form>
      )}
    </>
  )
}

export const ArtistPortrait = createContext(null)
export const ArtistIdentity = createContext(null)
export function Cabinet({ panel, t, l, children, heading, switchCabinet }) {
  const [portrait, setPortrait] = useState(null)
  const [user, show] = useState(undefined),
    [error, warn] = useState(''),
    [busy, wait] = useState(false),
    [edit, setEdit] = useState(false),
    [settings, setSettings] = useState(false)
  useEffect(() => {
    const controller = new AbortController()
    let session
    async function check() {
      try {
        const response = await fetch('/api/account', {
          cache: 'no-store',
          signal: controller.signal,
        })
        if (!response.ok && response.status !== 401) throw Error()
        const next = await response.json()
        if (controller.signal.aborted) return
        const id = next?.session || ''
        if (session !== undefined && session !== id) {
          location.replace(
            panel === 'portal'
              ? '/?artist=1'
              : panel === 'resale'
                ? '/?resale=1'
                : '/?interiors=account',
          )
          return
        }
        session = id
        show(next)
      } catch {
        if (!controller.signal.aborted) warn(failed)
      }
    }
    check()
    const sync = (e) => {
      if (e.key === 'avira.session') location.replace('/')
    }
    const restore = (e) => {
      if (e.persisted) location.reload()
    }
    window.addEventListener('focus', check)
    window.addEventListener('storage', sync)
    window.addEventListener('pageshow', restore)
    return () => {
      controller.abort()
      window.removeEventListener('focus', check)
      window.removeEventListener('storage', sync)
      window.removeEventListener('pageshow', restore)
    }
  }, [])
  async function logout() {
    wait(true)
    warn('')
    try {
      const r = await fetch('/auth/sign-out', {
        method: 'POST',
        headers: { 'x-avira': '1' },
        redirect: 'error',
      })
      if (!r.ok || !(await r.json()).ok) throw Error()
      try {
        localStorage.removeItem('view')
        sessionStorage.removeItem('avira.artist.pending')
        localStorage.setItem('avira.session', String(Date.now()))
      } catch {}
      location.replace('/')
    } catch {
      warn(failed)
      wait(false)
    }
  }
  async function save(e) {
    e.preventDefault()
    const name = new FormData(e.currentTarget).get('name')
    try {
      const next = await post({ op: 'name', lang: lang[l], name })
      show({ ...user, ...next, name: user.name || next.name })
      setEdit(false)
      warn('')
    } catch {
      warn(
        'Укажите имя и фамилию через пробел|הזינו שם פרטי ושם משפחה|أدخل الاسم الأول واسم العائلة|Enter first and last name separated by a space',
      )
    }
  }
  if (user === undefined) return <p role="status">{error ? t(error) : '…'}</p>
  if (!user) return <Login t={t} panel={panel} />
  const name = displayName(user, l)
  const identity = (
    <div className={css.identity}>
      <div className={css.line}>
        <div>
          <small>
            {user.artist
              ? t(
                  'Вы вошли как художник|נכנסתם כאמן|تم الدخول كفنان|Signed in as an artist',
                )
              : t('Вы вошли|נכנסתם לחשבון|تم تسجيل الدخول|Signed in')}
          </small>
          {!heading?.current && <strong dir="auto">{name}</strong>}
        </div>
        <button
          type="button"
          className="secondary"
          disabled={busy}
          onClick={logout}
        >
          {busy ? '…' : t('Выйти|יציאה|تسجيل الخروج|Sign out')}
        </button>
      </div>
      {panel === 'account' && user.artist && switchCabinet && (
        <button type="button" className="primary" onClick={switchCabinet}>
          {t(
            'Кабинет художника · Профиль и картины|אזור האמן · פרופיל ויצירות|حساب الفنان · الملف واللوحات|Artist workspace · Profile and paintings',
          )}
        </button>
      )}
      {panel !== 'portal' && (
        <>
          <button
            className="secondary"
            type="button"
            aria-expanded={settings}
            onClick={() => {
              setEdit(false)
              setSettings(!settings)
            }}
          >
            {t(
              'Настройки входа и имени|הגדרות כניסה ושם|إعدادات الدخول والاسم|Sign-in and name settings',
            )}
          </button>
          {settings && (
            <div className={css.line}>
              {name && (
                <button
                  type="button"
                  className="link"
                  onClick={() => setEdit(!edit)}
                >
                  {t(
                    'Изменить написание имени|עריכת איות השם|تعديل كتابة الاسم|Edit name spelling',
                  )}
                </button>
              )}
              {user.login && (
                <small>
                  {t('Логин|שם משתמש|المستخدم|Username')} ·{' '}
                  <bdi>{user.login}</bdi>
                </small>
              )}
            </div>
          )}
          {(edit || !name) && (
            <form key={l} onSubmit={save}>
              <label>
                {t(titles.name)} · {lang[l].toUpperCase()}
                <input
                  required
                  name="name"
                  defaultValue={name}
                  maxLength={120}
                  autoComplete="name"
                />
              </label>
              <button className="primary">
                {t('Сохранить|שמירה|حفظ|Save')}
              </button>
            </form>
          )}
          {settings && <ChangePassword t={t} login={user.login} />}
          {settings && !user.login && (
            <details>
              <summary>{t(titles.setup)}</summary>
              <p>
                {t(
                  'Пароль нужен только для входа без Google. Вы можете продолжать входить через Google.|סיסמה נדרשת רק לכניסה ללא Google. אפשר להמשיך להיכנס דרך Google.|تحتاج إلى كلمة مرور فقط للدخول دون Google. يمكنك مواصلة الدخول عبر Google.|A password is only needed to sign in without Google. You can keep signing in with Google.',
                )}
              </p>
              {user.recent ? (
                <Login setup t={t} panel={panel} />
              ) : (
                <a className="link" href={link(panel)}>
                  {t(
                    'Подтвердите вход через Google, чтобы задать пароль|אשרו כניסה עם Google להגדרת סיסמה|أكد دخول Google لتعيين كلمة المرور|Sign in again with Google to set your password',
                  )}
                </a>
              )}
            </details>
          )}
        </>
      )}
      {error && <p role="alert">{t(error)}</p>}
    </div>
  )
  return (
    <>
      {name &&
        heading?.current &&
        createPortal(
          <span className={css.headingName}>
            {panel === 'portal' && user.artist && portrait && (
              <img
                key={portrait}
                src={portrait}
                width="52"
                height="52"
                style={{ objectFit: 'cover', borderRadius: '50%', verticalAlign: 'middle', marginInlineEnd: 10 }}
                alt=""
                onError={(e) => { e.currentTarget.hidden = true }}
              />
            )}
            <bdi>{name}</bdi>
          </span>,
          heading.current,
        )}
      {panel === 'portal' && user.artist ? (
        <ArtistIdentity.Provider value={identity}>
          <ArtistPortrait.Provider value={setPortrait}>
            {children}
          </ArtistPortrait.Provider>
        </ArtistIdentity.Provider>
      ) : (
        <>
          {identity}
          {children}
        </>
      )}
    </>
  )
}

export function HeaderAccount({ label, l, t, inCabinet, onClick }) {
  const [person, setPerson] = useState(null)
  useEffect(() => {
    let request
    async function refresh() {
      request?.abort()
      const controller = new AbortController()
      request = controller
      try {
        const response = await fetch('/api/account', {
          cache: 'no-store',
          signal: controller.signal,
        })
        const profile = response.ok ? await response.json() : null
        if (!controller.signal.aborted) setPerson(profile)
      } catch {
        if (!controller.signal.aborted) setPerson(null)
      }
    }
    function sync(e) {
      if (e.key === 'avira.session') {
        setPerson(null)
        refresh()
      }
    }
    function visible() {
      if (!document.hidden) refresh()
    }
    refresh()
    const timer = window.setInterval(visible, 120000)
    window.addEventListener('focus', refresh)
    window.addEventListener('pageshow', visible)
    window.addEventListener('storage', sync)
    return () => {
      request?.abort()
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
      window.removeEventListener('pageshow', visible)
      window.removeEventListener('storage', sync)
    }
  }, [inCabinet])
  if (!person)
    return (
      <button aria-label={label} onClick={() => onClick(false)}>
        <UserRound />
      </button>
    )
  const name = displayName(person, l) || label
  const role = person.artist
    ? t('Художник|אמן|فنان|Artist')
    : person.artist === false
      ? t('Покупатель|קונה|مشتري|Buyer')
      : t('Вы вошли|נכנסתם לחשבון|تم تسجيل الدخول|Signed in')
  return (
    <button
      className="signed-account"
      title={name + ' · ' + role}
      aria-label={[label, name, role].join(', ')}
      onClick={() => onClick(!!person.artist)}
    >
      <span aria-hidden="true">
        <UserRound />
      </span>
      <bdi>{name}</bdi>
      <small>{role}</small>
    </button>
  )
}
