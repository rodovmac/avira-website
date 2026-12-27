'use client'
import { useState, useEffect } from 'react'
import { Login } from '../account'
const labels = ['Русский', 'עברית', 'العربية', 'English']
export default function Activate() {
  const [code, setCode] = useState(null),
    [l, setLang] = useState(0)
  useEffect(() => {
    const value = location.hash.slice(1)
    if (value) {
      history.replaceState(history.state, '', location.pathname)
      setCode(/^[A-Za-z0-9_-]{43}$/.test(value) ? value : '')
    } else setCode((old) => old ?? '')
  }, [])
  const t = (s) => s.split('|')[l]
  return (
    <main
      dir={l === 1 || l === 2 ? 'rtl' : 'ltr'}
      style={{ maxWidth: 500, margin: '6vh auto', padding: 20 }}
    >
      <div className="between">
        <span className="logo">AVIRA</span>
        <select
          style={{ width: 'auto' }}
          value={l}
          onChange={(e) => setLang(+e.target.value)}
        >
          {labels.map((label, i) => (
            <option key={label} value={i}>
              {label}
            </option>
          ))}
        </select>
      </div>
      <h1 style={{ fontSize: '2rem', marginBlock: 22 }}>
        {t('Кабинет художника|אזור האמן|حساب الفنان|Artist account')}
      </h1>
      {code === null ? null : code ? (
        <Login panel="portal" t={t} activation={code} />
      ) : (
        <p>
          {t(
            'Откройте ссылку из письма целиком.|פתחו את הקישור המלא מהדוא״ל.|افتح الرابط الكامل من البريد.|Open the full link in your email.',
          )}
        </p>
      )}
    </main>
  )
}
