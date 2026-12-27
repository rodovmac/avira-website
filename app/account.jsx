'use client'
import { createPortal } from 'react-dom'
import { useState, useEffect } from 'react'
import { displayName } from '../lib/display-name.mjs'
import css from './account.module.css'

const lang = ['ru', 'he', 'ar', 'en']
const titles = {
  login: 'Войти|כניסה|تسجيل الدخول|Sign in',
  register: 'Создать аккаунт|יצירת חשבון|إنشاء حساب|Create account',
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
export function Login({
  t,
  panel,
  setup = false,
  onGoogle = undefined,
  beforeLogin = undefined,
}) {
  const [mode, select] = useState(setup ? 'setup' : 'login'),
    [error, warn] = useState(''),
    [busy, wait] = useState(false)
  const registering = mode !== 'login'
  async function submit(e) {
    e.preventDefault()
    if (busy) return
    const body = Object.fromEntries(new FormData(e.currentTarget))
    if (registering && body.password !== body.confirm)
      return warn(
        'Пароли не совпадают|הסיסמאות אינן תואמות|كلمتا المرور غير متطابقتين|Passwords do not match',
      )
    delete body.confirm
    wait(true)
    warn('')
    try {
      if (beforeLogin) await beforeLogin()
      try {
        await post({ ...body, op: mode })
      } catch (failure) {
        if (beforeLogin) sessionStorage.removeItem('avira.artist.pending')
        throw failure
      }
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
          401: 'Неверный логин или пароль AVIRA|שם משתמש או סיסמה שגויים|اسم المستخدم أو كلمة المرور غير صحيحة|Incorrect AVIRA login or password',
          409: 'Логин занят. Выберите другой.|שם המשתמש תפוס|اسم المستخدم مستخدم|Username unavailable',
          403: 'Обновите страницу и войдите через Google.|רעננו והיכנסו עם Google|حدّث الصفحة وادخل عبر Google|Refresh and sign in with Google.',
          429: 'Слишком много попыток. Попробуйте через 10 минут.|נסו שוב בעוד 10 דקות|حاول بعد 10 دقائق|Try again in 10 minutes.',
          400: 'Проверьте имя, фамилию, логин и пароль.|בדקו את השם, שם המשתמש והסיסמה|تحقق من الاسم وبيانات الدخول|Check your name, username and password.',
        }[e] || failed,
      )
      wait(false)
    }
  }
  return (
    <div className={css.box}>
      {!setup && (
        <a className="secondary" href={link(panel)} onClick={onGoogle}>
          {t(google)}
        </a>
      )}
      {mode === 'register' && (
        <small>
          {t(
            'Уже входили через Google? Войдите так же и задайте пароль в своём кабинете, чтобы не создавать второй аккаунт.|כבר נכנסתם עם Google? היכנסו שוב והגדירו סיסמה בחשבון הקיים.|إذا سبق أن دخلت عبر Google، عيّن كلمة المرور في حسابك الحالي.|Used Google before? Sign in with Google and set a password in your existing account.',
          )}
        </small>
      )}
      <form key={mode} onSubmit={submit}>
        {mode === 'register' && (
          <label>
            {t(titles.name)}
            <input name="name" required autoComplete="name" maxLength={120} />
          </label>
        )}
        <label>
          {t('Логин AVIRA|שם משתמש AVIRA|اسم مستخدم AVIRA|AVIRA username')}
          <input
            required
            name="login"
            dir="ltr"
            autoComplete="username"
            pattern="[a-zA-Z0-9][a-zA-Z0-9._\-]{3,39}"
            minLength={4}
            maxLength={40}
          />
        </label>
        {registering && (
          <small>
            {t(
              '4–40 символов, латинские буквы и цифры. Пароль AVIRA — от 12 символов.|4–40 אותיות לטיניות וספרות. סיסמה של 12 תווים לפחות.|4–40 حرفاً لاتينياً وأرقاماً. كلمة المرور 12 حرفاً على الأقل.|4–40 Latin letters and digits. Use at least 12 characters for your AVIRA password.',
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
            minLength={12}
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
      {!setup && (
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
export function Cabinet({ panel, t, l, children, heading }) {
  const [user, show] = useState(undefined),
    [error, warn] = useState(''),
    [busy, wait] = useState(false),
    [edit, setEdit] = useState(false)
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
          location.reload()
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
  if (!user)
    return panel === 'portal' ? children : <Login t={t} panel={panel} />
  const name = displayName(user, l)
  return (
    <>
      {name &&
        heading?.current &&
        createPortal(
          <bdi className={css.headingName}>{name}</bdi>,
          heading.current,
        )}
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
              {t('Логин|שם משתמש|المستخدم|Username')} · <bdi>{user.login}</bdi>
            </small>
          )}
        </div>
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
            <button className="primary">{t('Сохранить|שמירה|حفظ|Save')}</button>
          </form>
        )}
        {error && <p role="alert">{t(error)}</p>}
        {!user.login && (
          <details>
            <summary>{t(titles.setup)}</summary>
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
      </div>
      {children}
    </>
  )
}
