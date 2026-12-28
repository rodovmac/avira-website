'use client'
import { useState, useEffect } from 'react'
import { langs, types } from '../deploy/admin/desk-fields.mjs'
import css from './desk.module.css'
const admin =
  'Написать администрации AVIRA|פנייה להנהלת AVIRA|مراسلة إدارة AVIRA|Message AVIRA'
const messages = 'Сообщения|הודעות|الرسائل|Messages'
const error =
  'Не удалось отправить. Проверьте номер и текст. В анонимном чате контакты запрещены.|בדקו מספר וטקסט. בצ׳אט אנונימי אין למסור פרטי קשר.|تحقق من الرقم والنص. يمنع إرسال بيانات الاتصال في المحادثة المجهولة.|Check number and text. No contact details in anonymous chat.'
const kinds = [
  'Вопрос|שאלה|سؤال|Question',
  'Покупка|רכישה|شراء|Purchase',
  'Заказ|הזמנה|طلب|Commission',
  'Торг|הצעת מחיר|تفاوض|Offer',
]
async function api(data) {
  const guest = (localStorage.aviraDeskGuest ||= Array.from(
    crypto.getRandomValues(new Uint8Array(32)),
    (x) => x.toString(16).padStart(2, '0'),
  ).join(''))
  const r = await fetch('/api/desk?chat=1', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-avira': '1' },
    body: JSON.stringify({ ...data, guest }),
  })
  if (!r.ok) throw Error()
  return r.json()
}
function Message({ row, t, l }) {
  const [text, set] = useState(''),
    [original, toggle] = useState(false)
  useEffect(() => {
    let active = true
    set('')
    toggle(false)
    if (!row.mine)
      api({ op: 'translate', text: row.body, to: langs[l] })
        .then((x) => {
          if (active) set(x.text)
        })
        .catch(() => {})
    return () => {
      active = false
    }
  }, [l, row.id])
  return (
    <div className={row.mine ? css.mine : css.box}>
      <small>{new Date(row.created).toLocaleString(langs[l])}</small>
      <p dir="auto">{original || !text ? row.body : text}</p>
      {text && text !== row.body && (
        <button className="link" onClick={() => toggle(!original)}>
          {t(
            original
              ? 'Перевод|תרגום|الترجمة|Translation'
              : 'Оригинал|מקור|الأصل|Original',
          )}
        </button>
      )}
    </div>
  )
}
function Chat({ t, l, card, thread, support = false, internal = false }) {
  const [data, set] = useState(null),
    [body, write] = useState(''),
    [phone, num] = useState(''),
    [share, allow] = useState(false),
    [kind, select] = useState(0),
    [busy, wait] = useState(false),
    [note, say] = useState('')
  const base = { card: card?.id, thread: thread?.id, lang: langs[l] }
  const direct = !support && card && !card.anon
  useEffect(() => {
    let live = true
    async function read() {
      try {
        const r = await api({ ...base, op: support ? 'supportRead' : 'read' })
        if (live) set(r)
      } catch {
        if (live) say(error)
      }
    }
    read()
    const timer = setInterval(read, 12000)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [card?.id, thread?.id, support, l])
  async function send(e) {
    e.preventDefault()
    if (!body.trim() || busy) return
    wait(true)
    say('')
    try {
      const r = await api({
        ...base,
        op: support ? 'support' : 'send',
        body: (card ? t(kinds[kind]) + ' · ' : '') + body,
        phone,
        share,
      })
      set(r)
      write('')
      say(
        support || direct
          ? 'Сохранено · WhatsApp в очереди|נשמר · WhatsApp בתור|تم الحفظ · واتساب في الانتظار|Saved · WhatsApp queued'
          : 'Отправлено|נשלח|تم الإرسال|Sent',
      )
    } catch {
      say(error)
    } finally {
      wait(false)
    }
  }
  return (
    <div className={css.desk}>
      {(support
        ? data?.flatMap((m) => [
            { ...m, mine: true },
            ...(m.answers || []).map((r, i) => ({
              ...r,
              id: m.id + '-' + i,
              body: r.reply,
              mine: false,
            })),
          ])
        : data?.messages
      )?.map((m) => (
        <Message key={m.id} row={m} t={t} l={l} />
      ))}
      {data?.phone && (
        <a
          className="link"
          target="_blank"
          rel="noreferrer"
          href={
            'https://web.whatsapp.com/send?phone=' + data.phone.replace('+', '')
          }
        >
          WhatsApp · {data.phone}
        </a>
      )}
      <form onSubmit={send}>
        {card && (
          <select value={kind} onChange={(e) => select(+e.target.value)}>
            {kinds.map((x, i) => (
              <option key={i} value={i}>
                {t(x)}
              </option>
            ))}
          </select>
        )}
        {((support && !internal) || direct) && (
          <label>
            WhatsApp
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => num(e.target.value)}
              placeholder="+972…"
            />
          </label>
        )}
        {direct && (
          <label>
            <input
              required
              type="checkbox"
              checked={share}
              onChange={(e) => allow(e.target.checked)}
            />
            {t(
              'Передать мой номер продавцу для ответа|שיתוף המספר שלי עם המוכר למענה|مشاركة رقمي مع البائع للرد|Share my number with the seller for replies',
            )}
          </label>
        )}
        {support && !internal && (
          <small>
            {t(
              'Ответ придёт в WhatsApp|התשובה תגיע ב-WhatsApp|الرد عبر واتساب|Replies arrive via WhatsApp',
            )}
          </small>
        )}
        {!support && (card?.anon || !!thread?.anon) && (
          <small>
            {t(
              'Только внутренний чат. Не указывайте имя и контакты.|צ׳אט פנימי בלבד. אין למסור שם ופרטי קשר.|محادثة داخلية فقط. لا تشارك الاسم وبيانات الاتصال.|Internal chat only. Do not share your name or contacts.',
            )}
          </small>
        )}
        <textarea
          required
          maxLength={2500}
          value={body}
          dir="auto"
          onChange={(e) => write(e.target.value)}
          aria-label={t(messages)}
        />
        <button className="primary" disabled={busy}>
          {t('Отправить|שליחה|إرسال|Send')}
        </button>
      </form>
      {note && <p role={note === error ? 'alert' : 'status'}>{t(note)}</p>}
    </div>
  )
}
export function Contact({ card, t, l }) {
  const [mode, choose] = useState('')
  return (
    <div className={css.desk}>
      <div className={css.row}>
        <button className="primary" onClick={() => choose('artist')}>
          {t(
            card.kind === 'resale'
              ? 'Написать продавцу|כתבו למוכר|اكتب للبائع|Message seller'
              : 'Написать художнику|כתבו לאמן|راسل الفنان|Message artist',
          )}
        </button>
        <button className="secondary" onClick={() => choose('admin')}>
          {t(admin)}
        </button>
      </div>
      {mode && (
        <Chat key={mode} card={card} t={t} l={l} support={mode === 'admin'} />
      )}
    </div>
  )
}
export function DeskMessages({ t, l, expanded = false, entry = null }) {
  const [rows, set] = useState([]),
    [open, toggle] = useState(expanded),
    [filter, select] = useState(''),
    [id, choose] = useState(''),
    [card, work] = useState('')
  const adminRow = rows.find((x) => x.id === 'admin')
  useEffect(() => {
    let live = true
    async function load() {
      try {
        const data = await api({ op: 'threads' })
        if (live) set(data)
      } catch {}
    }
    load()
    const timer = setInterval(load, 13000)
    return () => {
      live = false
      clearInterval(timer)
    }
  }, [open, id])
  const count = rows.reduce((n, x) => n + x.unread, 0)
  if (entry) return entry(count)
  const filtered = rows.filter(
    (x) => x.id !== 'admin' && (!filter || x.kind === filter),
  )
  const current = rows.find((x) => x.id === id && id !== 'admin')
  return (
    <section className={css.desk}>
      {!expanded && (
        <button
          className={count ? 'primary' : 'secondary'}
          onClick={() => toggle(!open)}
        >
          {t(messages)} · {count}
        </button>
      )}
      {count > 0 && (
        <p role="status">
          {t('Новые сообщения|הודעות חדשות|رسائل جديدة|New messages')} · {count}
        </p>
      )}
      {open && (
        <>
          <select
            value={filter}
            onChange={(e) => {
              select(e.target.value)
              work('')
              choose('')
            }}
          >
            <option value="">
              {t('Все разделы|כל הקטגוריות|كل الأقسام|All categories')}
            </option>
            {['art', 'project', 'resale'].map((k) => (
              <option key={k} value={k}>
                {t(types[k])}
              </option>
            ))}
          </select>
          <select
            value={card}
            onChange={(e) => {
              work(e.target.value)
              choose('')
            }}
          >
            <option value="">
              {t('Все работы|כל היצירות|كل الأعمال|All works')}
            </option>
            {[...new Map(filtered.map((x) => [x.card, x.title]))].map(
              ([key, title]) => (
                <option key={key} value={key}>
                  {title}
                </option>
              ),
            )}
          </select>
          <button className="secondary" onClick={() => choose('admin')}>
            {t(admin)} {adminRow?.unread ? '● ' + adminRow.unread : ''}
          </button>
          {filtered
            .filter((x) => !card || x.card === card)
            .map((x) => (
              <button
                className={css.row}
                key={x.id}
                onClick={() => choose(x.id)}
              >
                {x.photo && <img src={x.photo} alt="" />}
                <bdi>{x.title}</bdi> · {x.id.slice(0, 6)}{' '}
                {x.unread ? '● ' + x.unread : ''}
              </button>
            ))}
          {current && (
            <strong>
              {current.title} · {id.slice(0, 6)}
            </strong>
          )}
          {(current || id === 'admin') && (
            <Chat
              key={id}
              t={t}
              l={l}
              thread={current}
              support={id === 'admin'}
              internal={!!adminRow}
            />
          )}
        </>
      )}
    </section>
  )
}
