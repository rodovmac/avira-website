'use client'
import { useRef, useState, useEffect } from 'react'
import { MessageCircle, X } from 'lucide-react'
async function post(op, data) {
  const response = await fetch('/api/launch', {
    method: 'POST',
    headers: { 'x-avira': '1', 'content-type': 'application/json' },
    body: JSON.stringify({ ...data, op }),
  })
  if (!response.ok) throw Error()
  return response.json()
}
import styles from './site-chat.module.css'

export function SiteChat({ t, wa, auto = false }) {
  const dialog = useRef(null),
    key = useRef(''),
    nonce = useRef(''),
    log = useRef(null)
  const [open, setOpen] = useState(false),
    [rows, update] = useState([]),
    [text, set] = useState(''),
    [busy, sending] = useState(false),
    [error, warn] = useState(false)
  const trigger = useRef(null)
  useEffect(() => {
    if (auto && location.hash === '#support') trigger.current?.click()
  }, [auto])
  const label = t('Чат с AVIRA|צ׳אט עם AVIRA|محادثة مع AVIRA|Chat with AVIRA')
  useEffect(() => {
    if (!open || busy) return
    let active = true
    async function refresh() {
      try {
        const r = await post('siteRead', { key: key.current })
        if (active) update(r)
      } catch {
        if (active) warn(true)
      }
    }
    refresh()
    const timer = setInterval(refresh, 7000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [open, busy])
  const items = rows
    .flatMap((r) => [
      { body: r.body, created: r.created },
      ...r.answers.map((a) => ({
        body: a.reply,
        created: a.created,
        mine: false,
      })),
    ])
    .sort((a, b) => a.created - b.created)
  useEffect(() => {
    if (log.current) log.current.scrollTop = log.current.scrollHeight
  }, [items.length, open])
  return (
    <>
      <button
        type="button"
        ref={trigger}
        className={styles.contact}
        onClick={() => {
          key.current ||= sessionStorage.aviraSupport ||= Array.from(
            crypto.getRandomValues(new Uint8Array(32)),
            (v) => v.toString(16).padStart(2, '0'),
          ).join('')
          dialog.current.showModal()
          setOpen(true)
        }}
      >
        <MessageCircle size={19} />
        {label}
      </button>
      <dialog
        ref={dialog}
        className={styles.panel}
        aria-label={label}
        onClose={() => setOpen(false)}
      >
        <div className={styles.top}>
          <strong>{label}</strong>
          <button
            type="button"
            aria-label={t('Закрыть|סגירה|إغلاق|Close')}
            onClick={() => dialog.current.close()}
          >
            <X />
          </button>
        </div>
        <small>
          {t(
            'Ответ появится здесь. Сохраните вкладку открытой.|התשובה תופיע כאן. השאירו את הלשונית פתוחה.|سيظهر الرد هنا. اترك علامة التبويب مفتوحة.|Replies appear here. Keep this tab open.',
          )}
        </small>
        <div className={styles.log} role="log" ref={log}>
          {items.map((r, i) => (
            <div
              key={i}
              className={r.mine === false ? styles.theirs : styles.mine}
            >
              <small>
                {r.mine === false ? 'AVIRA' : t('Вы|אתם|أنت|You')} ·{' '}
                {new Date(r.created).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </small>
              <p dir="auto">{r.body}</p>
            </div>
          ))}
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            if (!text.trim() || busy) return
            sending(true)
            warn(false)
            try {
              nonce.current ||= crypto.randomUUID()
              update(
                await post('siteSend', {
                  key: key.current,
                  id: nonce.current,
                  body: text,
                }),
              )
              set('')
              nonce.current = ''
            } catch {
              warn(true)
            } finally {
              sending(false)
            }
          }}
        >
          <textarea
            dir="auto"
            required
            disabled={busy}
            maxLength={4000}
            value={text}
            onChange={(e) => {
              set(e.target.value)
              nonce.current = ''
            }}
            placeholder={t(
              'Напишите сообщение…|כתבו הודעה…|اكتب رسالة…|Write a message…',
            )}
          />
          {error && (
            <p role="alert">
              {t(
                'Не удалось обновить чат. Повторите попытку.|נסו שוב|حاول مرة أخرى|Could not update chat. Try again.',
              )}
            </p>
          )}
          <button className="primary" disabled={!text.trim() || busy}>
            {t('Отправить|שליחה|إرسال|Send')}
          </button>
        </form>
        {wa && (
          <a
            target="_blank"
            rel="noopener noreferrer"
            href={'https://web.whatsapp.com/send?phone=' + wa.slice(1)}
          >
            WhatsApp Web · <bdi>{wa}</bdi> ↗
          </a>
        )}
      </dialog>
    </>
  )
}
