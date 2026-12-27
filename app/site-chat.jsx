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
  const [slug, target] = useState('')
  useEffect(() => {
    if (!auto) return
    const q = new URLSearchParams(location.search)
    if (
      q.has('contactArtist') ||
      q.has('contactSite') ||
      location.hash === '#support'
    ) {
      target(q.get('contactArtist') || 'support:')
      history.replaceState(history.state, '', location.pathname)
    }
  }, [auto])
  return (
    <Chat
      key={slug}
      slug={slug === 'support:' ? '' : slug}
      auto={!!slug}
      reset={() => target('')}
      t={t}
      wa={wa}
    />
  )
}
function Chat({ slug, auto, reset, t, wa }) {
  const [artist, name] = useState(''),
    [share, consent] = useState(false)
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
    if (auto) trigger.current?.click()
  }, [auto])
  const seller = slug.startsWith('resale-')
  const label = slug
    ? t(
        seller
          ? 'Написать продавцу|כתבו למוכר|راسل البائع|Message the seller'
          : 'Написать художнику|כתבו לאמן|راسل الفنان|Message the artist',
      )
    : t(
        'Написать в WhatsApp|כתבו ב-WhatsApp|راسلنا عبر WhatsApp|Message us on WhatsApp',
      )
  useEffect(() => {
    if (!open || busy) return
    let active = true
    async function refresh() {
      try {
        const r = await post(slug ? 'artistRead' : 'siteRead', {
          key: key.current,
          slug,
        })
        if (active) {
          if (slug) name(r.artist)
          update(slug ? r.rows : r)
          warn(false)
        }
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
        onClose={() => {
          setOpen(false)
          if (auto) reset()
        }}
      >
        <div className={styles.top}>
          <strong>
            {label} {artist && <bdi>· {artist}</bdi>}
          </strong>
          <button
            type="button"
            aria-label={t('Закрыть|סגירה|إغلاق|Close')}
            onClick={() => dialog.current.close()}
          >
            <X />
          </button>
        </div>
        <small>
          {slug
            ? t(
                seller
                  ? 'Сообщение поступит в WhatsApp продавца. Для ответа он увидит ваш номер.|ההודעה תישלח לוואטסאפ של המוכר עם המספר שלכם למענה.|ستصل الرسالة إلى واتساب البائع وسيظهر رقمك للرد.|The seller will receive your message and reply number on WhatsApp.'
                  : 'Сообщение поступит в WhatsApp художника. Для ответа он увидит ваш номер.|ההודעה תישלח לוואטסאפ של האמן עם המספר שלכם למענה.|ستصل الرسالة إلى واتساب الفنان وسيظهر رقمك للرد.|The artist will receive your message and reply number on WhatsApp.',
              )
            : t(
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
              {slug ? (
                <div className={styles.delivery} role="status">
                  {t(
                    r.notice === 'sent'
                      ? seller
                        ? 'Отправлено в WhatsApp продавца|נשלח לוואטסאפ של המוכר|أُرسل إلى واتساب البائع|Sent to the seller’s WhatsApp'
                        : 'Отправлено в WhatsApp художника|נשלח לוואטסאפ של האמן|أُرسل إلى واتساب الفنان|Sent to the artist’s WhatsApp'
                      : r.notice === 'error'
                        ? 'Отправка не подтверждена|השליחה לא אושרה|لم يتم تأكيد الإرسال|Sending not confirmed'
                        : seller
                          ? 'В очереди на отправку продавцу|ממתין לשליחה למוכר|بانتظار الإرسال للبائع|Queued for the seller'
                          : 'В очереди на отправку художнику|ממתין לשליחה לאמן|بانتظار الإرسال للفنان|Queued for the artist',
                  )}
                </div>
              ) : (
                r.notice && (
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
                )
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
              const result = await post(slug ? 'artistSend' : 'siteSend', {
                slug,
                share,
                key: key.current,
                id: nonce.current,
                body: text,
                phone: whatsappNumber(phone),
              })
              update(slug ? result.rows : result)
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
          {slug && (
            <label>
              <input
                style={{ width: 'auto', display: 'inline' }}
                type="checkbox"
                required
                disabled={busy}
                checked={share}
                onChange={(e) => consent(e.target.checked)}
              />{' '}
              {t(
                seller
                  ? 'Разрешаю передать мой WhatsApp продавцу для ответа|אני מסכים למסירת המספר שלי למוכר למענה|أوافق على مشاركة رقمي مع البائع للرد|Share my WhatsApp number with the seller for a reply'
                  : 'Разрешаю передать мой WhatsApp художнику для ответа|אני מסכים למסירת המספר שלי לאמן למענה|أوافق على مشاركة رقمي مع الفنان للرد|Share my WhatsApp number with the artist for a reply',
              )}
            </label>
          )}
          {!slug && sent && (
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
            disabled={
              (slug && (!share || !artist)) ||
              !text.trim() ||
              !whatsappNumber(phone) ||
              busy
            }
          >
            {t('Отправить|שליחה|إرسال|Send')}
          </button>
        </form>
        {!slug && wa && (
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
