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
import { whatsappNumber } from '../lib/whatsapp-number.mjs'
import styles from './site-chat.module.css'

export function SiteChat({ t, wa, auto = false }) {
  const dialog = useRef(null),
    key = useRef(''),
    nonce = useRef(''),
    log = useRef(null)
  const [open, setOpen] = useState(false),
    [rows, update] = useState([]),
    [sent, setSent] = useState(''),
    [phone, setPhone] = useState(''),
    [text, set] = useState(''),
    [busy, sending] = useState(false),
    [error, warn] = useState(false)
  const trigger = useRef(null)
  useEffect(() => {
    if (auto && location.hash === '#support') trigger.current?.click()
  }, [auto])
  const label = t(
    'Написать в WhatsApp|כתבו ב-WhatsApp|راسلنا عبر WhatsApp|Message us on WhatsApp',
  )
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
      { body: r.body, created: r.created, notice: r.notice, id: r.id },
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
            'Сообщение сохранится в AVIRA. Ответ придёт в WhatsApp на указанный номер.|ההודעה תישמר ב-AVIRA. התשובה תישלח ב-WhatsApp למספר שהזנתם.|تُحفظ الرسالة لدى AVIRA ويصلك الرد عبر WhatsApp على الرقم المدخل.|AVIRA saves your message. We’ll reply on WhatsApp to the number you enter.',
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
              {r.notice && (
                <div className={styles.delivery} role="status">
                  <strong>
                    ✓{' '}
                    {t(
                      'Отправлено в AVIRA|נשלח ל-AVIRA|أُرسلت إلى AVIRA|Sent to AVIRA',
                    )}
                  </strong>
                  <small>№ {r.id}</small>
                  <small>
                    {t(
                      r.notice === 'sent'
                        ? 'Копия отправлена в WhatsApp AVIRA|עותק נשלח ל-WhatsApp של AVIRA|أُرسلت نسخة إلى واتساب AVIRA|Copy sent to AVIRA WhatsApp'
                        : r.notice === 'error'
                          ? 'Копия в WhatsApp не подтверждена. Повторно отправлять не нужно.|שליחת העותק ב-WhatsApp לא אושרה. אין צורך לשלוח שוב.|لم يتأكد إرسال النسخة إلى واتساب. لا داعي لإعادة الإرسال.|WhatsApp copy unconfirmed. No need to resend.'
                          : 'Отправляем копию в WhatsApp AVIRA…|שולחים עותק ל-WhatsApp של AVIRA…|جارٍ إرسال نسخة إلى واتساب AVIRA…|Sending copy to AVIRA WhatsApp…',
                    )}
                  </small>
                </div>
              )}
            </div>
          ))}
        </div>
        <form
          onSubmit={async (e) => {
            e.preventDefault()
            if (!text.trim() || !whatsappNumber(phone) || busy) return
            sending(true)
            warn(false)
            try {
              nonce.current ||= crypto.randomUUID()
              update(
                await post('siteSend', {
                  key: key.current,
                  id: nonce.current,
                  body: text,
                  phone: whatsappNumber(phone),
                }),
              )
              setSent(whatsappNumber(phone))
              set('')
              nonce.current = ''
            } catch {
              warn(true)
            } finally {
              sending(false)
            }
          }}
        >
          <label>
            {t(
              'Ваш номер WhatsApp|מספר ה-WhatsApp שלכם|رقم WhatsApp الخاص بك|Your WhatsApp number',
            )}
            <input
              type="tel"
              dir="ltr"
              autoComplete="tel"
              placeholder="05X XXX XXXX / +972…"
              required
              maxLength={36}
              value={phone}
              disabled={busy}
              onChange={(e) => {
                setSent('')
                setPhone(e.target.value)
                nonce.current = ''
              }}
            />
          </label>
          {phone && !whatsappNumber(phone) && (
            <small role="alert">
              {t(
                'Введите свой номер в формате 05XXXXXXXX или с кодом страны и знаком +.|הזינו מספר נייד ישראלי או מספר בינלאומי עם +.|أدخل رقمًا محليًا أو دوليًا يبدأ بـ +.|Enter your Israeli mobile or international number with +.',
              )}
            </small>
          )}
          {whatsappNumber(phone) && (
            <small>
              {t(
                'Ответ в WhatsApp|תשובה ב-WhatsApp|الرد عبر WhatsApp|WhatsApp reply',
              )}{' '}
              · <bdi>{whatsappNumber(phone)}</bdi>
            </small>
          )}
          <textarea
            dir="auto"
            required
            disabled={busy}
            maxLength={4000}
            value={text}
            onChange={(e) => {
              setSent('')
              set(e.target.value)
              nonce.current = ''
            }}
            placeholder={t(
              'Напишите сообщение…|כתבו הודעה…|اكتب رسالة…|Write a message…',
            )}
          />
          {sent && (
            <small role="status">
              {t(
                'Отправлено в AVIRA. Ждите ответа в WhatsApp|ההודעה התקבלה. נענה ב-WhatsApp|تم استلام رسالتك. سنرد عبر WhatsApp|Message received. We’ll reply on WhatsApp',
              )}{' '}
              · <bdi>{sent}</bdi>
            </small>
          )}
          {error && (
            <p role="alert">
              {t(
                'Не удалось обновить чат. Повторите попытку.|נסו שוב|حاول مرة أخرى|Could not update chat. Try again.',
              )}
            </p>
          )}
          <button
            className="primary"
            disabled={!text.trim() || !whatsappNumber(phone) || busy}
          >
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
