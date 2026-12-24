'use client'
import { useEffect, useState, useRef } from 'react'
import {
  getCountries,
  getCountryCallingCode,
  parsePhoneNumberFromString,
} from 'libphonenumber-js/min'
import QRCode from 'qrcode'
const api = '/api/launch'
export async function post(op, data = {}) {
  const r = await fetch(api, {
    method: 'POST',
    headers: { 'x-avira': '1', 'content-type': 'application/json' },
    body: JSON.stringify({ ...data, op }),
  })
  if (!r.ok) throw Error()
  return r.headers.get('content-type') === 'image/jpeg' ? r.blob() : r.json()
}
const fail =
  'Проверьте данные и повторите попытку|בדקו את הפרטים ונסו שוב|تحقق من البيانات وحاول مجددا|Check the details and retry'
export function useLaunch() {
  const [state, set] = useState({})
  const reload = () =>
    fetch(api)
      .then((r) => r.json())
      .then(set)
      .catch(() => {})
  useEffect(() => {
    reload()
    const timer = setInterval(reload, 45000)
    return () => clearInterval(timer)
  }, [])
  return { ...state, reload }
}
export function Notice({ s, t }) {
  return (
    <p className="av-note">
      {s.promo !== false
        ? t(
            'В течение трёх месяцев с даты регистрации каждого художника размещение работ и общение на площадке осуществляются бесплатно. Покупатели и художники самостоятельно договариваются об условиях оплаты и доставки. AVIRA не принимает денежные средства и не гарантирует проведение расчётов.|בשלושת החודשים ממועד ההרשמה של כל אמן הפרסום והתקשורת בחינם. הקונים והאמנים מסכמים ביניהם תשלום ומשלוח. AVIRA אינה מקבלת כספים ואינה ערבה לתשלום.|النشر والتواصل مجانيان لمدة ثلاثة أشهر من تسجيل كل فنان. يتفق الطرفان على الدفع والتوصيل. لا تستلم AVIRA الأموال ولا تضمن الدفع.|Listing and messaging are free for three months from each artist’s registration. Buyers and artists arrange payment and delivery directly. AVIRA does not collect funds or guarantee payment.',
          )
        : t(
            'Без сборов. Оплата и доставка по договорённости сторон. AVIRA не принимает и не гарантирует платежи.|ללא עמלות. תשלום ומשלוח בין הצדדים בלבד. AVIRA אינה גובה או מבטיחה תשלום.|دون رسوم. الدفع والشحن باتفاق الطرفين. لا تستلم AVIRA الأموال ولا تضمن الدفع.|No fees. Arrange delivery and payment directly. AVIRA neither collects nor guarantees payments.',
          )}
    </p>
  )
}
export function Support({ s, t }) {
  const key = useRef(''),
    [msg, set] = useState('')
  return (
    <details className="av-box">
      <summary>
        {s.email || t('Написать AVIRA|כתבו ל־AVIRA|راسل AVIRA|Contact AVIRA')}
      </summary>
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          const f = e.currentTarget
          try {
            key.current ||= crypto.randomUUID()
            const r = await post('ticket', {
              ...Object.fromEntries(new FormData(f)),
              id: key.current,
            })
            set('✓ № ' + r.id)
            key.current = ''
            f.reset()
          } catch {
            set(t(fail))
          }
        }}
      >
        {[
          'Имя|שם|الاسم|Name',
          'Email',
          'Тема|נושא|الموضوع|Subject',
          'Сообщение|הודעה|رسالة|Message',
        ].map((a, i) => (
          <label key={a}>
            {t(a)}
            {i === 3 ? (
              <textarea name="body" required maxLength={4000} />
            ) : (
              <input
                type={i === 1 ? 'email' : 'text'}
                required
                name={['name', 'address', 'subject'][i]}
              />
            )}
          </label>
        ))}
        <button className="primary">{t('Отправить|שליחה|إرسال|Send')}</button>
        <output>{msg}</output>
        {s.email && <a href={'mailto:' + s.email}>↗ {s.email}</a>}
      </form>
    </details>
  )
}
export function Mobile({ s, t }) {
  const [country, C] = useState('IL'),
    [msg, M] = useState(''),
    [challenge, V] = useState('')
  useEffect(() => {
    if (!challenge) return
    const timer = setInterval(s.reload, 5000)
    return () => clearInterval(timer)
  }, [challenge])
  useEffect(() => {
    if (!s.callback || s.mobile?.verified) return
    const timer = setInterval(s.reload, 12000)
    return () => clearInterval(timer)
  }, [s.callback?.id, s.mobile?.verified])
  if (!s.logged)
    return (
      <a
        href={
          '/auth/sign-in?return_to=' +
          encodeURIComponent(
            typeof window === 'undefined'
              ? '/'
              : location.pathname + location.search,
          )
        }
      >
        {t(
          'Войти через Google|כניסה עם Google|الدخول عبر Google|Sign in with Google',
        )}
      </a>
    )
  return (
    <section className="av-box">
      {s.mobile && !s.benefit && (
        <button
          className="secondary"
          onClick={() =>
            post('registerArtist')
              .then(s.reload)
              .catch(() => M(t(fail)))
          }
        >
          {t(
            'Зарегистрироваться как художник · 3 месяца бесплатно|הרשמה כאמן · 3 חודשים בחינם|سجّل كفنان · ٣ أشهر مجانا|Register as artist · 3 months free',
          )}
        </button>
      )}
      {s.mobile && (
        <bdi dir="ltr">
          {s.benefit && (
            <span>
              {t(
                'Личный бесплатный период|התקופה האישית בחינם|الفترة المجانية الشخصية|Personal free period',
              )}{' '}
              <bdi>
                {s.benefit.start} → {s.benefit.end}
              </bdi>{' '}
              {t(
                '(дата окончания не включена)|(לא כולל יום הסיום)|(باستثناء يوم الانتهاء)|(end date excluded)',
              )}
              <br />
            </span>
          )}
          {s.mobile.phone} ·{' '}
          {s.mobile.verified
            ? '✓'
            : t('Номер введён|המספר הוזן|تم الإدخال|Entered')}{' '}
          · WhatsApp {s.mobile.reachable ? '✓' : '—'}
        </bdi>
      )}
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          try {
            const p = parsePhoneNumberFromString(
              e.currentTarget.mobile.value,
              country,
            )
            if (!p?.isValid()) throw Error()
            const r = await post('phone', { phone: p.number })
            V(r.challenge ? { code: r.challenge, business: r.business } : null)
            M('')
            s.reload()
          } catch {
            M(t(fail))
          }
        }}
      >
        <label>
          {t('Мобильный телефон|טלפון נייד|هاتف محمول|Mobile phone')}
          <select value={country} onChange={(e) => C(e.target.value)}>
            {getCountries().map((c) => (
              <option key={c} value={c}>
                {c} +{getCountryCallingCode(c)}
              </option>
            ))}
          </select>
          <input required dir="ltr" type="tel" name="mobile" />
        </label>
        <button className="secondary">
          {t(
            'Сохранить и подтвердить номер|שמירה ואימות|حفظ وتأكيد|Save and verify',
          )}
        </button>
      </form>
      {s.mobile && !s.mobile.verified && (
        <section className="av-call">
          <p>
            {t(
              'Без WhatsApp администратор позвонит на сохранённый номер и продиктует код. Введите его только здесь. После проверки доступен чат сайта.|ללא WhatsApp נתקשר למספר השמור ונקריא קוד. הזינו אותו רק כאן כדי להשתמש בצ׳אט באתר.|بدون واتساب سيتصل المشرف بالرقم المحفوظ ويملي رمزاً. أدخله هنا فقط لاستخدام دردشة الموقع.|Without WhatsApp an administrator will call your saved number. Enter the code only here to enable site chat.',
            )}
          </p>
          {!s.callback ? (
            <button
              className="primary"
              onClick={() =>
                post('callback')
                  .then(() => {
                    M('')
                    s.reload()
                  })
                  .catch(() => M(t(fail)))
              }
            >
              {t(
                'Заказать обратный звонок|בקשת שיחה|طلب مكالمة|Request a call',
              )}
            </button>
          ) : (
            <form
              onSubmit={async (e) => {
                e.preventDefault()
                try {
                  await post('confirmCall', {
                    id: s.callback.id,
                    pin: e.currentTarget.pin.value,
                  })
                  M('')
                  V('')
                  await s.reload()
                } catch {
                  M(
                    t(
                      'Код неверный или истёк|הקוד שגוי או פג תוקף|الرمز خاطئ أو منتهي|Invalid or expired code',
                    ),
                  )
                  s.reload()
                }
              }}
            >
              <p>
                {t(
                  'Заявка принята. Код действует 10 минут с начала звонка.|הבקשה התקבלה. הקוד תקף לעשר דקות מתחילת השיחה.|تم تسجيل الطلب. الرمز صالح لعشر دقائق من بدء الاتصال.|Call requested. Code valid for 10 minutes from the call.',
                )}
              </p>
              <label>
                {t('Код звонка|קוד השיחה|رمز المكالمة|Call code')}
                <input
                  dir="ltr"
                  name="pin"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  autoComplete="one-time-code"
                  required
                />
              </label>
              <button className="primary" disabled={s.callback.tries >= 5}>
                {t('Подтвердить|אימות|تأكيد|Verify')}
              </button>
              {s.callback.tries >= 5 && (
                <p>
                  {t(
                    'Попытки исчерпаны. Дождитесь окончания срока кода.|אין עוד ניסיונות, המתינו לפקיעת הקוד.|انتظر انتهاء الرمز.|Wait until the code expires.',
                  )}
                </p>
              )}
            </form>
          )}
        </section>
      )}
      {challenge &&
        s.online &&
        challenge.business === s.wa &&
        s.wa &&
        !s.mobile?.verified && (
          <a
            target="_blank"
            rel="noreferrer"
            href={
              'https://web.whatsapp.com/send?phone=' +
              s.wa.slice(1) +
              '&text=AVIRA%20VERIFY%20' +
              challenge.code
            }
          >
            {t(
              'Отправить код через WhatsApp|שלחו קוד דרך WhatsApp|إرسال الرمز عبر WhatsApp|Send code via WhatsApp',
            )}
          </a>
        )}
      {(!s.wa || !s.online) && (
        <small>
          {t(
            'WhatsApp не подключён. Доступен чат на сайте.|WhatsApp לא מחובר. הצ׳אט באתר זמין.|واتساب غير متصل. الدردشة متاحة هنا.|WhatsApp offline. Site chat available.',
          )}
        </small>
      )}
      <output>{msg}</output>
    </section>
  )
}
export function Contact({ s, t, obj, P }) {
  const key = 'avira-draft-' + obj.id
  const [opened, open] = useState(false),
    [body, B] = useState(''),
    [code, C] = useState(''),
    [rows, R] = useState([]),
    [err, E] = useState('')
  useEffect(() => {
    open(sessionStorage.avContact === obj.id)
    B(
      sessionStorage.getItem(key) ??
        t(
          'Здравствуйте! Меня заинтересовала ваша работа «' +
            obj.title +
            '» на сайте AVIRA. Хотел бы уточнить условия приобретения.|שלום, אשמח לפרטים על ' +
            obj.title +
            ' באתר AVIRA.|مرحبا، أود الاستفسار عن ' +
            obj.title +
            ' على AVIRA.|Hello! I’m interested in ' +
            obj.title +
            ' on AVIRA. Could we discuss the terms?',
        ),
    )
  }, [key])
  useEffect(() => {
    if (!code) return
    const load = () =>
      post('read', { code })
        .then(R)
        .catch(() => {})
    load()
    const timer = setInterval(load, 6000)
    return () => clearInterval(timer)
  }, [code])
  async function send(op) {
    try {
      const c = code || obj.code || (await post('connect', { id: obj.id })).code
      C(c)
      const result = await post(op, {
        code: c,
        text: body,
        id: crypto.randomUUID(),
      })
      if (op === 'open') location.assign(result.url)
      else {
        R(result)
        if (op === 'send') {
          B('')
          sessionStorage.removeItem(key)
        }
      }
      E('')
    } catch {
      E(
        t(
          'Проверьте контакты и доступность получателя. Для демонстрационных работ отправка отключена.|בדקו זמינות ופרטים. אין שליחה בדוגמאות.|تحقق من المستلم. الإرسال معطل للأمثلة.|Check contact details and availability. Demo works cannot receive messages.',
        ),
      )
    }
  }
  return (
    <details
      className="av-box"
      open={opened}
      onToggle={(e) => {
        open(e.currentTarget.open)
        if (e.currentTarget.open) {
          sessionStorage.avContact = obj.id
          if (obj.code) C(obj.code)
        } else if (sessionStorage.avContact === obj.id)
          sessionStorage.removeItem('avContact')
      }}
    >
      <summary style={{ color: '#147647' }}>
        ●{' '}
        {!s.online
          ? t(
              'Написать на сайте|שליחת הודעה באתר|مراسلة عبر الموقع|Message on site',
            )
          : obj.kind === 'order'
            ? t('Написать заказчику|כתבו למזמין|راسل العميل|Contact client')
            : t(
                'Написать художнику в WhatsApp|כתבו לאמן ב־WhatsApp|راسل الفنان عبر واتساب|Message artist on WhatsApp',
              )}
      </summary>
      <Notice s={s} t={t} />
      <small>
        {t(
          'AVIRA пересылает текст без номера. Уполномоченные сотрудники могут читать переписку. Не указывайте контакты и личные данные.|הטקסט מועבר בלי מספר. צוות מורשה יכול לקרוא. אין למסור פרטים אישיים.|ينقل النص دون الرقم ويمكن للموظفين المخولين قراءته. لا تذكر بياناتك.|AVIRA relays text without numbers. Authorized staff may read messages. Avoid personal details.',
        )}
      </small>
      <p>
        {t(
          'AVIRA хранит чат 90 дней после последнего сообщения. При споре переписка сохраняется до его разрешения.|השיחה נשמרת ל־90 יום מההודעה האחרונה ובמחלוקת עד לסיומה.|نحتفظ بالدردشة ٩٠ يوماً بعد آخر رسالة وفي حالة النزاع حتى حله.|AVIRA retains chat for 90 days after the last message. Open disputes pause deletion until resolved.',
        )}
      </p>
      {code &&
        rows.length > 0 &&
        (s.threads?.some((th) => th.code === code && th.held) ? (
          <strong>
            {t('Спор открыт|מחלוקת פתוחה|نزاع مفتوح|Dispute open')}
          </strong>
        ) : (
          <button
            onClick={async () => {
              if (
                !confirm(
                  t(
                    'Открыть спор по этому диалогу?|לפתוח מחלוקת?|فتح نزاع؟|Open a dispute for this conversation?',
                  ),
                )
              )
                return
              try {
                await post('flag', { code })
                await s.reload()
              } catch {
                E(t(fail))
              }
            }}
          >
            {t('Открыть спор|פתיחת מחלוקת|فتح نزاع|Open dispute')}
          </button>
        ))}
      {rows.map((r, i) => (
        <p key={i}>
          {r.mine ? '←' : '→'} {r.body} · {r.status}
        </p>
      ))}
      <textarea
        aria-label={obj.title}
        maxLength={500}
        value={body}
        onChange={(e) => {
          B(e.target.value)
          sessionStorage.setItem(key, e.target.value)
        }}
      />
      {!s.mobile?.verified ? (
        <Mobile s={s} t={t} />
      ) : (
        <>
          <button onClick={() => send('send')} className="secondary">
            {t(
              'Отправить в чат сайта|שליחה באתר|إرسال في الموقع|Send in site chat',
            )}
          </button>
          {s.online && s.wa && s.mobile.reachable ? (
            <button className="primary" onClick={() => send('open')}>
              WhatsApp Web ↗
            </button>
          ) : s.online ? (
            <button onClick={() => P('account')}>
              {t(
                'Подтвердить WhatsApp|אימות WhatsApp|تأكيد واتساب|Verify WhatsApp',
              )}
            </button>
          ) : null}
        </>
      )}
      <output>{err}</output>
    </details>
  )
}
export function Room({ t, onPhoto, upload }) {
  const [session, S] = useState(null),
    [url, U] = useState(''),
    [msg, M] = useState(''),
    [left, L] = useState(0)
  useEffect(() => {
    if (!session) return
    let active = true
    const timer = setInterval(async () => {
      const n = Math.ceil((session.until - Date.now()) / 1000)
      L(Math.max(0, n))
      if (n <= 0) {
        clearInterval(timer)
        return
      }
      try {
        const r = await post('poll', { reader: session.reader })
        if (active && r instanceof Blob) {
          onPhoto(URL.createObjectURL(r))
          S(null)
          await post('received', { reader: session.reader })
        }
      } catch {
        if (active) M(t(fail))
      }
    }, 2000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [session])
  async function choose(e) {
    const file = e.target.files?.[0]
    if (!file) return
    if (file.size > 25000000 || !file.type.startsWith('image/'))
      return M(t(fail))
    try {
      const img = await createImageBitmap(file),
        c = document.createElement('canvas'),
        k = Math.min(1, 1800 / Math.max(img.width, img.height))
      c.width = img.width * k
      c.height = img.height * k
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height)
      img.close()
      c.toBlob(
        (b) => {
          if (!b) return M(t(fail))
          const u = URL.createObjectURL(b)
          if (upload) U(u)
          else onPhoto(u)
          M('')
        },
        'image/jpeg',
        0.88,
      )
    } catch {
      M(t(fail))
    }
  }
  return (
    <div className="av-box">
      <label>
        {t('Фото стены|תמונת הקיר|صورة الحائط|Wall photo')}
        <input type="file" accept="image/*" onChange={choose} />
      </label>
      <label className="av-camera">
        {t('Камера|מצלמה|الكاميرا|Camera')}
        <input
          type="file"
          accept="image/*"
          capture="environment"
          onChange={choose}
        />
      </label>
      {upload ? (
        url && (
          <>
            <img src={url} alt="" />
            <button
              className="primary"
              onClick={async () => {
                try {
                  const r = await fetch(api, {
                    method: 'POST',
                    headers: {
                      'x-room': upload,
                      'x-avira': '1',
                      'content-type': 'image/jpeg',
                    },
                    body: await (await fetch(url)).blob(),
                  })
                  if (!r.ok) throw Error()
                  U('')
                  M(t('Снимок отправлен|נשלח|تم الإرسال|Photo sent'))
                } catch {
                  M(t(fail))
                }
              }}
            >
              {t(
                'Отправить на компьютер|שליחה למחשב|إرسال للحاسوب|Send to computer',
              )}
            </button>
          </>
        )
      ) : (
        <>
          <button onClick={() => onPhoto('')}>
            {t('Готовая стена|קיר לדוגמה|جدار جاهز|Sample wall')}
          </button>
          <button
            className="secondary"
            onClick={async () => {
              try {
                const r = await post('room', { reader: session?.reader })
                const qr = await QRCode.toDataURL(
                  location.origin + '/#wall=' + r.key,
                  { width: 256 },
                )
                L(600)
                S({ ...r, qr, until: Date.now() + 600000 })
                M('')
              } catch {
                M(t(fail))
              }
            }}
          >
            {t(
              'С телефона · обновить QR|מהטלפון · רענון QR|من الهاتف · تحديث QR|From phone · refresh QR',
            )}
          </button>
          {session && left > 0 && (
            <>
              <img width="240" alt="QR" src={session.qr} />
              <output>
                {Math.floor(left / 60)}:{String(left % 60).padStart(2, '0')}
              </output>
            </>
          )}
        </>
      )}
      <output>{msg}</output>
    </div>
  )
}
