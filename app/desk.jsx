'use client'
import {
  CircleUserRound,
  Image as PaintingIcon,
  PencilRuler,
  GalleryHorizontalEnd,
  MessagesSquare,
  ChevronRight,
} from 'lucide-react'
import { useState, useEffect, useRef, useContext } from 'react'
import {
  choices,
  numericChoices,
  normalizeMeasurement,
} from './artwork-options.mjs'
import { ArtistPortrait } from './account'
import {
  types,
  spokenLanguages,
  portfolioLabel,
  states,
  fields,
  flags,
  numbers,
  shipping,
  translatable,
  langs,
  labels,
  local,
  anonymous,
  seller,
  unknown,
} from '../deploy/admin/desk-fields.mjs'
import { displayName } from '../lib/display-name.mjs'
import {
  sourceLanguage,
  missingFields,
  translateFields,
  mergeTranslation,
} from './desk-language.mjs'
import { whatsappNumber } from '../lib/whatsapp-number.mjs'
import { ReceiveProfile, portraitLabel, videoLabel } from './profile-transfer'
import { ReceiveWall } from './wall'
import { VideoSlots } from './video-slots'
import { videosOf } from '../deploy/admin/desk-fields.mjs'
import { DeskMovie } from './desk-movie'
import { DeskMessages, Contact } from './desk-messages'
import css from './desk.module.css'
const status = {
  draft: 'Черновик|טיוטה|مسودة|Draft',
  pending: 'На проверке|בבדיקה|قيد المراجعة|Under review',
  approved: 'Опубликовано|פורסם|منشور|Published',
  hidden: 'Скрыто|מוסתר|مخفي|Hidden',
  rejected: 'Отклонено|נדחה|مرفوض|Rejected',
}
const draft = 'Сохранить|שמירה|حفظ|Save'
const saved =
  '✓ Сохранено в кабинете|✓ נשמר בחשבון|✓ تم الحفظ في حسابك|✓ Saved in your account'
const publish =
  'На модерацию для публикации|שליחה לאישור פרסום|إرسال للمراجعة والنشر|Submit for publication'
const failed =
  'Не удалось сохранить. Проверьте поля, размер файла и соединение.|השמירה נכשלה. בדקו את השדות, גודל הקובץ והחיבור.|تعذر الحفظ. تحقق من الحقول وحجم الملف والاتصال.|Could not save. Check fields, file size and connection.'
const pending = 'Обработка…|בעיבוד…|جارٍ المعالجة…|Processing…'
const remove = 'Удалить|מחיקה|حذف|Delete'
const preview = 'Предпросмотр|תצוגה מקדימה|معاينة|Preview'
const back = 'Назад|חזרה|رجوع|Back'
const url = (id) => '/api/desk?file=' + id
async function api(data) {
  const form = new FormData()
  if (data) for (const [k, v] of Object.entries(data)) form.append(k, v)
  const r = await fetch('/api/desk', {
    cache: 'no-store',
    ...(data
      ? { method: 'POST', headers: { 'x-avira': '1' }, body: form }
      : {}),
  })
  if (!r.ok) throw r.status
  return r.json()
}
export function PublicDesk({ card: c, t, l, previewOnly = false, children }) {
  const [index, choose] = useState(0),
    [line, sub] = useState(0)
  const v = c.v,
    profile = c.kind === 'profile',
    lines = v.caption?.match(/.{1,65}(?:\s|$)|\S{1,65}/gu) || []
  return (
    <section className={css.desk} dir={l === 1 || l === 2 ? 'rtl' : 'ltr'}>
      <h2 dir="auto">{profile ? [v.first, v.last].join(' ') : v.title}</h2>
      {!profile && (
        <div>
          {t(states[c.state])} · <bdi>{c.seller}</bdi>{' '}
          {v.price && (
            <bdi>
              {v.price} {v.currency}
            </bdi>
          )}
        </div>
      )}
      {c.photos.length > 0 && (
        <img src={c.photos[index] || c.photos[0]} alt={v.title || ''} />
      )}
      {c.photos.length > 1 && (
        <div className={css.row}>
          {c.photos.map((p, i) => (
            <button key={p} onClick={() => choose(i)}>
              <img src={p} alt={String(i + 1)} />
            </button>
          ))}
        </div>
      )}
      {children}
      {c.video && (
        <div
          className={css.media}
          style={
            c.generated
              ? {
                  aspectRatio: '3 / 4',
                  width: 'min(100%,41.25vh)',
                  margin: 'auto',
                }
              : {}
          }
        >
          <video
            playsInline
            controls
            controlsList={previewOnly ? '' : 'nodownload'}
            preload="metadata"
            src={c.video}
            onTimeUpdate={(e) => {
              const el = e.currentTarget
              sub(el.currentTime / el.duration || 0)
            }}
          />
          {c.generated && c.generated !== langs[l] && (
            <p
              style={{
                bottom: 0,
                insetInline: 0,
                background: '#151e1d',
                minHeight: '17%',
                fontSize: 'clamp(12px,1.55vh,18px)',
              }}
            >
              <strong>{v.title}</strong>
              <br />
              {[
                v.technique,
                v.materials,
                v.height && v.width ? v.height + ' × ' + v.width : '',
              ]
                .filter(Boolean)
                .join(' · ')}
              <br />
              {
                lines[
                  Math.min(lines.length - 1, Math.floor(line * lines.length))
                ]
              }
            </p>
          )}
          {!c.generated && !!lines.length && (
            <p>
              {
                lines[
                  Math.min(lines.length - 1, Math.floor(line * lines.length))
                ]
              }
            </p>
          )}
        </div>
      )}
      {v.description && <p>{v.description}</p>}
      {v.bio && <p>{v.bio}</p>}
      {!!c.portfolio?.length && (
        <section>
          <h3>{t(portfolioLabel)}</h3>
          <div className={css.works}>
            {c.portfolio.map((src, i) => (
              <a key={src} href={src} target="_blank" rel="noopener">
                <img
                  loading="lazy"
                  src={src}
                  alt={t(portfolioLabel) + ' ' + (i + 1)}
                />
              </a>
            ))}
          </div>
        </section>
      )}
      <dl>
        {fields(c.kind)
          .filter(
            (k) =>
              ![
                'phone',
                'caption',
                'title',
                'description',
                'first',
                'last',
                'bio',
              ].includes(k) && v[k],
          )
          .map((k) => (
            <div key={k}>
              <dt>{t(labels[k])}</dt>
              <dd dir="auto">{v[k] === true ? t('Да|כן|نعم|Yes') : v[k]}</dd>
            </div>
          ))}
      </dl>
      {!c.anon && c.profile && (
        <details>
          <summary>
            {t('Профиль продавца|פרופיל המוכר|ملف البائع|Seller profile')}
          </summary>
          <PublicDesk card={c.profile} t={t} l={l} previewOnly />
        </details>
      )}
      {!c.anon && c.slug && (
        <a
          className="link"
          href={
            c.kind === 'resale'
              ? '/artists/' + c.slug + '/?lang=' + langs[l]
              : '/?portfolio=' + encodeURIComponent(c.slug)
          }
        >
          {c.kind !== 'resale' &&
            t(
              'Профиль и портфолио|פרופיל ותיק עבודות|الملف ومعرض الأعمال|Profile & portfolio',
            ) + ' · '}
          {c.seller}
        </a>
      )}
      {!previewOnly && !profile && <Contact card={c} t={t} l={l} />}
    </section>
  )
}
function fresh(kind, src, a) {
  let [first, ...rest] = a.name.trim().split(/\s+/)
  if (kind === 'profile') {
    src = sourceLanguage(a.bio || a.name, src)
    // Older profiles may have been registered family name first.
    if (
      rest.length === 1 &&
      first !== rest[0] &&
      a.bio?.startsWith(rest[0] + ' ' + first + ' ')
    ) {
      const family = first
      first = rest[0]
      rest = [family]
    }
  }
  return {
    kind,
    src,
    photos: [],
    state: 'sale',
    video: '',
    tr: {},
    manual: {},
    v:
      kind === 'profile'
        ? {
            first,
            last: rest.join(' '),
            bio: a.bio,
            phone: a.phone,
          }
        : {
            currency: 'ILS',
            author: kind === 'resale' ? '' : displayName(a, langs.indexOf(src)),
          },
  }
}
const sections = {
  profile: [
    CircleUserRound,
    'Профиль и портфолио|פרופיל ותיק עבודות|الملف ومعرض الأعمال|Profile & portfolio',
  ],
  art: [
    PaintingIcon,
    'Мои картины на продажу|הציורים שלי למכירה|لوحاتي للبيع|My paintings for sale',
  ],
  project: [
    PencilRuler,
    'Будущие картины на заказ|ציורים עתידיים בהזמנה|لوحات مستقبلية حسب الطلب|Future commissions',
  ],
  resale: [
    GalleryHorizontalEnd,
    'Перепродажа работ других авторов|מכירה חוזרת של יצירות אמנים אחרים|إعادة بيع أعمال فنانين آخرين|Resell other artists’ work',
  ],
  messages: [MessagesSquare, 'Мои сообщения|ההודעות שלי|رسائلي|My messages'],
}
function ArtworkChoice({ field, label, t, index, props, pick }) {
  const [custom, setCustom] = useState(false)
  const numeric = numericChoices[field]
  const list = numeric || choices[field]
  const selected = numeric
    ? numeric.includes(props.value)
    : list.find((row) => row[index] === props.value)
  const other = custom || (!selected && !!props.value)
  const prompt = t('Свой вариант|אפשרות אחרת|خيار آخر|Custom value')
  return (
    <div style={{ minWidth: 0 }}>
      <label>
        {label}
        <select
          disabled={props.readOnly}
          value={other ? 'other' : numeric ? props.value : selected?.[0] || ''}
          onChange={(e) => {
            const value = e.target.value
            setCustom(value === 'other')
            if (value !== 'other')
              pick(numeric ? value : list.find((row) => row[0] === value))
          }}
        >
          <option value="">
            {props.placeholder || t('Выберите…|בחירה…|اختر…|Select…')}
          </option>
          {numeric
            ? numeric.map((number) => (
                <option key={number} value={number}>
                  {index === 0 ? number.replace('.', ',') : number}
                </option>
              ))
            : list.map((row) => (
                <option key={row[0]} value={row[0]}>
                  {row[index]}
                </option>
              ))}
          <option value="other">
            {t(
              'Другое · указать свой вариант|אחר · הזנה ידנית|غير ذلك · إدخال يدوي|Other · enter your own',
            )}
          </option>
        </select>
      </label>
      {other && (
        <input
          {...props}
          inputMode={
            numeric ? (field === 'year' ? 'numeric' : 'decimal') : undefined
          }
          maxLength={field === 'year' ? 4 : props.maxLength}
          style={{ marginTop: 6 }}
          aria-label={label + ' · ' + prompt}
          placeholder={prompt}
          onFocus={(e) => e.target.select()}
        />
      )}
    </div>
  )
}

export function VideoHeading({ title, code, t }) {
  const names = {
    ru: 'русский|רוסית|الروسية|Russian',
    he: 'иврит|עברית|العبرية|Hebrew',
    ar: 'арабский|ערבית|العربية|Arabic',
    en: 'английский|אנגלית|الإنجليزية|English',
  }
  return (
    <strong>
      <bdi>{title}</bdi>{' '}
      <bdi>
        (
        {t(
          names[code] ||
            'язык не указан|שפה לא צוינה|اللغة غير محددة|language not specified',
        )}
        )
      </bdi>
    </strong>
  )
}
export function Desk({
  t,
  l,
  picture,
  profileInfo,
  resaleInfo,
  children,
  initialKind = '',
  onSection,
  selectedWork,
  legacyVideos,
  chooseWork,
  works = [],
  onQuickAdd,
  legacy,
}) {
  const [data, set] = useState(),
    [kind, tab] = useState(initialKind),
    [doc, setDoc] = useState(),
    [dirty, markDirty] = useState(false),
    [err, warn] = useState(''),
    [busy, wait] = useState(false),
    [notice, msg] = useState(''),
    [show, view] = useState(false),
    [language, lang] = useState(''),
    [qr, scan] = useState(false)
  const root = useRef(),
    lock = useRef(false)
  async function load() {
    set(await api())
  }
  useEffect(() => {
    load().catch(() => warn(failed))
  }, [])
  const a = data?.identity,
    k = doc?.kind,
    profile = k === 'profile'
  const setPortrait = useContext(ArtistPortrait)
  const portrait = (
    profile ? doc : data?.items.find((item) => item.kind === 'profile')
  )?.photos?.[0]
  useEffect(() => {
    if (data) setPortrait?.(portrait ? url(portrait) : null)
  }, [data, portrait, setPortrait])
  useEffect(() => () => setPortrait?.(null), [setPortrait])
  const [originalFor, original] = useState('')
  const [translationError, failTranslation] = useState('')
  const [retry, retryTranslation] = useState(0)
  const target = originalFor === langs[l] ? doc?.src : langs[l]
  const [newFields, setNewFields] = useState([])
  const needed = missingFields(doc, target)
  for (const field of newFields) delete needed[field]
  const missing = JSON.stringify(needed)
  const translationKey = JSON.stringify([k, doc?.id, target, missing, retry])
  const translating = missing !== '{}' && translationError !== translationKey
  useEffect(() => {
    original('')
    setNewFields([])
    lang('')
  }, [l])
  useEffect(() => {
    if (missing === '{}') return
    const controller = new AbortController()
    const { signal } = controller
    const values = JSON.parse(missing)
    const timer = setTimeout(() => {
      translateFields(values, target, async (text, to) => {
        const response = await fetch('/api/desk?chat=1', {
          method: 'POST',
          headers: { 'content-type': 'application/json', 'x-avira': '1' },
          body: JSON.stringify({ op: 'translate', text, to }),
          signal,
        })
        if (!response.ok) throw Error()
        return (await response.json()).text
      })
        .then((result) => {
          if (!signal.aborted)
            setDoc((current) =>
              mergeTranslation(current, target, values, result),
            )
        })
        .catch(() => {
          if (!signal.aborted) failTranslation(translationKey)
        })
    }, 250)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [translationKey])
  function edit(update) {
    markDirty(true)
    msg('')
    setDoc(update)
  }
  function top() {
    requestAnimationFrame(() =>
      root.current?.scrollIntoView({ block: 'start' }),
    )
  }
  function open(d) {
    original('')
    setNewFields([])
    failTranslation('')
    setDoc(d)
    markDirty(false)
    view(false)
    scan(false)
    warn('')
    msg('')
    lang('')
    top()
  }
  function leave() {
    return (
      !doc ||
      !dirty ||
      confirm(
        t(
          'Закрыть редактор? Несохранённые изменения будут потеряны.|לסגור ללא שמירת השינויים?|إغلاق دون حفظ التغييرات؟|Discard unsaved changes?',
        ),
      )
    )
  }
  async function run(fn) {
    if (lock.current) return
    lock.current = true
    wait(true)
    warn('')
    msg('')
    try {
      await fn()
      return true
    } catch (e) {
      warn(
        {
          409: 'Карточка изменилась. Откройте её заново.|הכרטיס השתנה. פתחו שוב.|تم التغيير، أعد الفتح.|Card changed. Reopen it.',
          422: 'Проверьте данные и длительность видео.|בדקו את הפרטים ואת אורך הסרטון.|تحقق من البيانات ومدة الفيديو.|Check the details and video length.',
          429: 'Лимит достигнут. Повторите позже.|נסו שוב מאוחר יותר.|حاول لاحقًا.|Try again later.',
          503: 'Перевод временно недоступен. Сохраните черновик.|תרגום לא זמין. שמרו טיוטה.|الترجمة غير متاحة. احفظ مسودة.|Translation unavailable. Save a draft.',
        }[e] || failed,
      )
      if (!doc) top()
    } finally {
      lock.current = false
      wait(false)
    }
  }
  function patch(x) {
    edit((old) => ({ ...old, ...x }))
  }
  function change(field, value, loc = '') {
    const d = structuredClone(doc)
    if (loc) {
      ;(d.tr[loc] ??= {})[field] = value
      ;(d.manual[loc] ??= {})[field] = !!value
    } else {
      d.v[field] = value
      for (const key of langs)
        if (!d.manual[key]?.[field] || !value) delete d.tr[key]?.[field]
    }
    edit(d)
  }
  function input(field, loc = '') {
    const translationEditor = !!loc
    if (
      !loc &&
      target !== doc.src &&
      field !== 'languages' &&
      !newFields.includes(field) &&
      translatable(field) &&
      doc.v[field] &&
      (doc.tr[target]?.[field] ||
        translating ||
        translationError === translationKey)
    )
      loc = target
    const label = t(labels[field]),
      type = flags.includes(field)
        ? 'checkbox'
        : numbers.includes(field)
          ? 'number'
          : field === 'phone'
            ? 'tel'
            : 'text'
    if (field === 'languages') {
      if (loc) return null
      const selected = doc.spoken || []
      return (
        <fieldset key={field} className={css.spoken}>
          <legend>{label}</legend>
          {doc.v.languages && !selected.length && (
            <small>
              {t('Ранее указано|בעבר|سابقاً|Previously listed')} ·{' '}
              {local(doc, target).languages}
            </small>
          )}
          <div>
            {Object.entries(spokenLanguages).map(([code, names]) => (
              <label key={code}>
                <input
                  type="checkbox"
                  checked={selected.includes(code)}
                  onChange={(e) => {
                    const d = structuredClone(doc)
                    d.spoken = e.target.checked
                      ? [...selected, code]
                      : selected.filter((x) => x !== code)
                    delete d.v.languages
                    for (const key of langs) {
                      delete d.tr[key]?.languages
                      delete d.manual[key]?.languages
                    }
                    edit(d)
                  }}
                />
                {t(names)}
              </label>
            ))}
          </div>
        </fieldset>
      )
    }
    const value = loc ? doc.tr[loc]?.[field] : doc.v[field]
    const props = {
      value:
        value ||
        (loc && translationError === translationKey ? doc.v[field] : ''),
      readOnly: !!loc && translating && !value,
      placeholder: loc && translating && !value ? t(pending) : undefined,
      onChange: (e) => {
        if (!loc && target !== doc.src && !doc.v[field] && translatable(field))
          setNewFields((prev) => [...prev, field])
        change(field, e.target.value, loc)
      },
      dir: 'auto',
      maxLength: ['bio', 'description', 'caption'].includes(field) ? 3000 : 260,
    }
    if (numericChoices[field])
      return (
        <ArtworkChoice
          key={field}
          field={field}
          label={label}
          t={t}
          index={l}
          props={props}
          pick={(v) => change(field, v)}
        />
      )
    if (!translationEditor && choices[field]) {
      const index = langs.indexOf(target)
      return (
        <ArtworkChoice
          key={field + target}
          field={field}
          label={label}
          t={t}
          index={index}
          props={props}
          pick={(row) => {
            const d = structuredClone(doc)
            d.v[field] = row?.[langs.indexOf(d.src)] || ''
            langs.forEach((lang, i) => {
              delete d.manual[lang]?.[field]
              if (row && lang !== d.src) (d.tr[lang] ??= {})[field] = row[i]
              else delete d.tr[lang]?.[field]
            })
            setNewFields((old) => old.filter((f) => f !== field))
            edit(d)
          }}
        />
      )
    }
    return (
      <label key={field}>
        {label}
        {type === 'checkbox' ? (
          <input
            type="checkbox"
            checked={!!value}
            onChange={(e) => change(field, e.target.checked)}
          />
        ) : field === 'currency' ? (
          <select {...props}>
            {['ILS', 'USD', 'EUR', 'GBP'].map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        ) : ['description', 'caption', 'bio', 'terms'].includes(field) ? (
          <textarea {...props} />
        ) : (
          <input {...props} type={type} step="any" min="0" />
        )}
      </label>
    )
  }
  function save(op, d = doc) {
    run(async () => {
      const payload = structuredClone(d)
      if (!['hide', 'delete'].includes(op)) {
        for (const field of Object.keys(numericChoices)) {
          if (!payload.v[field]) continue
          const normalized = normalizeMeasurement(field, payload.v[field])
          if (normalized === null)
            return warn(
              field === 'year'
                ? 'Укажите год четырьмя цифрами.|הזינו שנה בארבע ספרות.|أدخل السنة بأربعة أرقام.|Enter a four-digit year.'
                : 'Размер в сантиметрах должен быть числом с точностью до сотых.|הזינו מידות בס״מ עם עד שתי ספרות אחרי הנקודה.|أدخل المقاسات بالسنتيمتر بمنزلتين عشريتين كحد أقصى.|Enter dimensions in cm with up to two decimal places.',
            )
          payload.v[field] = normalized
        }
      }
      if (payload.v.phone)
        payload.v.phone =
          whatsappNumber(
            payload.v.phone.startsWith('972')
              ? '+' + payload.v.phone
              : payload.v.phone,
          )?.replace('+', '') || 'invalid'
      const res = await api({
        op,
        id: d.id || '',
        data: JSON.stringify(payload),
      })
      if (op === 'translate') {
        patch(res)
        lang(langs.find((x) => x !== d.src))
        return
      }
      if (op === 'draft') {
        setDoc({ ...res, rights: d.rights })
        set((old) => ({
          ...old,
          items: linkedId
            ? old.items
            : [res, ...old.items.filter((item) => item.id !== res.id)],
        }))
        markDirty(false)
        msg(saved)
        scan(false)
        return
      }
      if (op === 'delete' || op === 'hide')
        window.dispatchEvent(new Event('avira-catalog-change'))
      await load()
      if (d.id && d.id === linkedId) chooseWork('')
      open(null)
      msg(op === 'submit' ? status.pending : 'Готово|בוצע|تم|Done')
      top()
    })
  }
  function updateSlots(code, id, generated = false) {
    const videos = { ...videosOf(doc) }
    for (const lang of code === 'all' ? langs : [code]) {
      if (id) videos[lang] = id
      else delete videos[lang]
    }
    const videoLang = Object.keys(videos)[0] || ''
    const generatedVideos = { ...doc.generatedVideos }
    if (doc.generated && doc.video) generatedVideos[doc.video] = doc.generated
    if (generated) generatedVideos[id] = generated
    patch({
      videos,
      videoLang,
      video: videos[videoLang] || '',
      generatedVideos,
      generated: generatedVideos[videos[videoLang]] || false,
      rights: false,
    })
  }
  async function postVideo(file) {
    if (!file || file.size > 104857600) throw 413
    let token = '',
      result
    for (let offset = 0; offset < file.size; offset += 3000000) {
      result = await api({
        op: 'video',
        id: doc.id || doc.kind,
        size: file.size,
        token,
        offset,
        part: file.slice(offset, offset + 3000000),
      })
      token = result.token || ''
    }
    if (!result.file) throw 400

    return result
  }
  function renderSlots() {
    const existing =
      linkedId && legacyVideos && !Object.keys(videosOf(doc)).length
        ? legacyVideos
        : null
    const slots = existing
      ? Object.fromEntries(
          Object.entries(selectedWork.videoSlots || {}).map(([code, id]) => [
            code,
            existing.library.find((c) => c.id === id),
          ]),
        )
      : Object.fromEntries(
          Object.entries(videosOf(doc)).map(([code, id]) => [
            code,
            { id, src: url(id), label: loc.title },
          ]),
        )
    return (
      <VideoSlots
        key={doc.id || doc.kind}
        t={t}
        slots={slots}
        withdraw={existing?.withdraw}
        create={(code, done) => (
          <>
            <DeskMovie
              batch={async (entries) => {
                const occupied = entries
                  .filter((e) => slots[e.lang]?.id)
                  .map((e) => e.lang.toUpperCase())
                if (
                  occupied.length &&
                  !confirm(
                    t(
                      'Заменить ролики в выбранных ячейках?|להחליף את הסרטונים שנבחרו?|استبدال الفيديوهات المحددة؟|Replace videos in selected slots?',
                    ) +
                      ' ' +
                      occupied.join(', '),
                  )
                )
                  return
                const ok = await run(async () => {
                  const videos = { ...videosOf(doc) }
                  const uploaded = new Map()
                  // Carry forward the artist's existing private clips when moving a legacy card into the editor.
                  for (const [lang, item] of Object.entries(slots)) {
                    if (
                      !existing ||
                      !item?.id ||
                      entries.some((e) => e.lang === lang)
                    )
                      continue
                    if (!uploaded.has(item.id)) {
                      const r = await fetch(item.src, { cache: 'no-store' })
                      if (!r.ok) throw 422
                      uploaded.set(
                        item.id,
                        (await postVideo(await r.blob())).file,
                      )
                    }
                    videos[lang] = uploaded.get(item.id)
                  }
                  for (const { lang, blob } of entries) {
                    if (!uploaded.has(blob))
                      uploaded.set(blob, (await postVideo(blob)).file)
                    videos[lang] = uploaded.get(blob)
                  }
                  const videoLang = entries[0].lang
                  patch({
                    videos,
                    videoLang,
                    video: videos[videoLang],
                    generated: false,
                    rights: false,
                  })
                  msg(
                    'Видео добавлено. Сохраните карточку картины.|הסרטון נוסף. שמרו את הכרטיס.|تمت الإضافة. احفظ البطاقة.|Video attached. Save the artwork card.',
                  )
                })
                if (ok) done()
                return !!ok
              }}
              t={t}
              doc={doc}
              l={l}
              initial={code}
              busy={busy || existing?.busy}
              upload={async (file, language, destination) => {
                if (
                  destination === 'all' &&
                  !confirm(
                    t(
                      'Заменить видео во всех четырёх квадратах?|להחליף את כל ארבעת הסרטונים?|استبدال الفيديو في الخانات الأربع؟|Replace videos in all four slots?',
                    ),
                  )
                )
                  return
                const ok = existing
                  ? await existing.send(
                      file,
                      destination === 'all' ? language : destination,
                      destination === 'all',
                    )
                  : await upload([file], true, language, false, destination)
                if (ok) done()
              }}
            />
            {existing && (
              <details>
                <summary>
                  {t(
                    'Дополнительные инструменты|כלים נוספים|أدوات إضافية|Additional tools',
                  )}
                </summary>
                {existing && (
                  <button
                    type="button"
                    className="secondary"
                    disabled={dirty || busy || existing.busy}
                    onClick={() => {
                      done()
                      existing.studio(code)
                    }}
                  >
                    {t(
                      'Видеостудия · голос и камера|אולפן · קול ומצלמה|الاستوديو · صوت وكاميرا|Studio · voice and camera',
                    )}
                  </button>
                )}
                {existing && dirty && (
                  <small>
                    {t(
                      'Сохраните анкету перед открытием видеостудии.|שמרו לפני פתיחת האולפן.|احفظ قبل فتح الاستوديو.|Save the form before opening the studio.',
                    )}
                  </small>
                )}
              </details>
            )}
          </>
        )}
        phone={
          existing
            ? existing.phone
            : (code, id) => {
                updateSlots(code, id)
                return true
              }
        }
        busy={busy || existing?.busy}
        library={
          existing?.library ||
          Object.values(slots)
            .filter(
              (clip, i, all) => all.findIndex((c) => c.id === clip.id) === i,
            )
            .map((c) => ({
              ...c,
              label: langs
                .filter((k) => slots[k]?.id === c.id)
                .join(' / ')
                .toUpperCase(),
            }))
        }
        onSet={
          existing ? existing.set : (code, clip) => updateSlots(code, clip?.id)
        }
        upload={
          existing
            ? existing.upload
            : (code, done) => (
                <label>
                  {t(
                    'Готовое видео · до 90 с, 100 МБ|סרטון עד 90 שניות, 100 MB|فيديو حتى 90 ثانية، 100 MB|Ready video · up to 90 s, 100 MB',
                  )}
                  <input
                    type="file"
                    accept="video/mp4,video/quicktime,video/webm"
                    onChange={async (e) => {
                      const file = e.target.files[0]
                      if (file) {
                        await upload([file], true, false, false, code)
                        done()
                      }
                    }}
                  />
                </label>
              )
        }
      />
    )
  }
  function upload(
    files,
    video = false,
    generated = false,
    past = false,
    slot = '',
  ) {
    return run(async () => {
      scan(false)
      if (video) {
        const result = await postVideo(files[0])
        if (!profile)
          return updateSlots(
            slot || generated || langs[l],
            result.file,
            generated,
          )
        patch({
          video: result.file,
          generated,
          videoLang: generated || doc.videoLang || langs[l],
        })
      } else {
        for (const file of files) {
          const r = await api({ op: 'image', file: await picture(file) })
          edit((old) => ({
            ...old,
            ...(past
              ? { portfolio: [...(old.portfolio || []), r.file] }
              : { photos: profile ? [r.file] : [...old.photos, r.file] }),
          }))
        }
      }
    })
  }
  function phoneMedia(kind) {
    const video = kind === 'video'
    return (
      <>
        <button
          type="button"
          className="secondary"
          aria-expanded={qr === kind}
          onClick={() => scan(qr === kind ? false : kind)}
        >
          {t(video ? videoLabel : portraitLabel)}
        </button>
        {qr === kind && (
          <ReceiveProfile
            key={kind}
            kind={kind}
            t={t}
            onCancel={() => scan(false)}
            onUse={(id) => {
              patch(
                video
                  ? { video: id, generated: false, rights: false }
                  : { photos: [id], rights: false },
              )
              scan(false)
            }}
          />
        )}
      </>
    )
  }
  const portfolio = doc?.portfolio || []
  const linkedId = kind === 'art' ? selectedWork?.id : undefined
  const [attempt, retryOpen] = useState(0)
  useEffect(() => {
    if (!linkedId) {
      if (doc?.id && doc.id === doc.publicId) open(null)
      return
    }
    let active = true
    warn('')
    api({ op: 'openPainting', id: linkedId, lang: langs[l] })
      .then((d) => {
        if (active) open(d)
      })
      .catch(() => {
        if (active) warn(failed)
      })
    return () => {
      active = false
    }
  }, [linkedId, attempt])
  const list =
    data?.items.filter(
      (x) => x.kind === kind && !(kind === 'art' && x.id === x.publicId),
    ) || []
  const loc = doc && local(doc, target)
  const anonymousName = doc?.alias || t(k === 'resale' ? seller : anonymous)
  const note = (
    <>
      {busy && <p role="status">{t(pending)}</p>}
      {err && <p role="alert">{t(err)}</p>}
      {notice && <p role="status">{t(notice)}</p>}
    </>
  )
  return (
    <section
      ref={root}
      className={css.desk}
      dir={l === 1 || l === 2 ? 'rtl' : 'ltr'}
    >
      {!kind && (
        <div className={css.menu}>
          {Object.entries(sections).map(([key, [Icon, label]]) => {
            const tile = (count = 0) => (
              <button
                type="button"
                key={key}
                disabled={busy || (key === 'profile' && !data)}
                onClick={() => {
                  onSection?.(key)
                  tab(key)
                  open(
                    key === 'profile'
                      ? data.items.find((x) => x.kind === key) ||
                          fresh(key, langs[l], a)
                      : null,
                  )
                }}
              >
                <span className={css.glyph}>
                  <Icon size={26} strokeWidth={1.6} aria-hidden="true" />
                </span>
                <span>{t(label)}</span>
                {count > 0 && <b>{count}</b>}
                <ChevronRight size={20} aria-hidden="true" />
              </button>
            )
            return key === 'messages' ? (
              <DeskMessages key={key} t={t} l={l} entry={tile} />
            ) : (
              tile()
            )
          })}
        </div>
      )}
      {kind && (
        <div className={css.row}>
          <button
            type="button"
            disabled={busy}
            className="link"
            onClick={() => {
              if (!leave()) return
              tab('')
              onSection?.('')
              open(null)
            }}
          >
            {t('‹ Все разделы|כל האזורים ›|كل الأقسام ›|‹ All sections')}
          </button>
          <h3>{t(sections[kind][1])}</h3>
        </div>
      )}
      {kind === 'profile' && profileInfo}
      {linkedId && !doc && (
        <>
          <button type="button" className="link" onClick={() => chooseWork('')}>
            {t(
              '‹ К списку картин|חזרה ליצירות ›|العودة إلى اللوحات ›|‹ Back to paintings',
            )}
          </button>
          {err ? (
            <button type="button" onClick={() => retryOpen((n) => n + 1)}>
              {t('Повторить|ניסיון נוסף|إعادة المحاولة|Retry')}
            </button>
          ) : (
            <p role="status">…</p>
          )}
        </>
      )}
      {kind === 'messages' && <DeskMessages key="inbox" t={t} l={l} expanded />}
      {!doc && note}
      {kind && kind !== 'messages' && data && (
        <>
          {!doc && !selectedWork && (
            <>
              {kind === 'art' && (
                <>
                  {list.map((d) => (
                    <button
                      className={css.paintingRow}
                      key={d.id}
                      onClick={() => open(d)}
                    >
                      <bdi>
                        {local(d, langs[l]).title ||
                          t('Без названия|ללא שם|بلا عنوان|Untitled')}
                      </bdi>
                      <span aria-hidden="true">›</span>
                    </button>
                  ))}
                  {works.map((w) => (
                    <button
                      className={css.paintingRow}
                      key={w.id}
                      onClick={() => chooseWork(w.id)}
                    >
                      <bdi>{w.title}</bdi>
                      <span aria-hidden="true">›</span>
                    </button>
                  ))}
                </>
              )}
              <button
                className={kind === 'art' ? 'link' : 'primary'}
                onClick={() =>
                  open(
                    (kind === 'profile' && list[0]) || fresh(kind, langs[l], a),
                  )
                }
              >
                {t(
                  kind === 'art'
                    ? '＋ Добавить картину|＋ הוספת יצירה|＋ إضافة لوحة|＋ Add painting'
                    : kind === 'profile'
                      ? types.profile
                      : '＋ Новое объявление|＋ מודעה חדשה|＋ إعلان جديد|＋ New listing',
                )}
              </button>
              {kind === 'resale' && resaleInfo}
              {kind !== 'art' &&
                list.map((d) => (
                  <article className={css.box} key={d.id}>
                    <div className={css.row}>
                      {d.photos[0] && <img src={url(d.photos[0])} alt="" />}
                      <strong>
                        {local(d, langs[l]).title ||
                          d.v.first ||
                          t(types[kind])}
                      </strong>
                    </div>
                    <small>
                      {d.editVersion
                        ? t(
                            'Сохранённые правки · |שינויים שמורים · |تغييرات محفوظة · |Saved edits · ',
                          )
                        : ''}
                      {t(status[d.status])} · {t(states[d.state])}
                    </small>
                    <div className={css.row}>
                      <button
                        disabled={busy}
                        className="secondary"
                        onClick={() => open(d)}
                      >
                        {t('Редактировать|עריכה|تعديل|Edit')}
                      </button>
                      {d.status === 'approved' && kind !== 'profile' && (
                        <a href={'/?painting=' + d.publicId}>
                          {t('Открыть|פתיחה|فتح|Open')}
                        </a>
                      )}
                      {['pending', 'approved'].includes(d.status) && (
                        <button disabled={busy} onClick={() => save('hide', d)}>
                          {t('Скрыть|הסתרה|إخفاء|Hide')}
                        </button>
                      )}
                      <button
                        disabled={busy}
                        className="secondary"
                        style={{ color: '#963821' }}
                        onClick={() =>
                          confirm(
                            (local(d, langs[l]).title || '') +
                              '\n' +
                              t(
                                'Удалить карточку?|למחוק כרטיס?|حذف البطاقة؟|Delete card?',
                              ),
                          ) && save('delete', d)
                        }
                      >
                        {t(
                          kind === 'project'
                            ? 'Удалить проект|מחיקת פרויקט|حذف المشروع|Delete project'
                            : 'Удалить картину|מחיקת יצירה|حذف اللوحة|Delete painting',
                        )}
                      </button>
                    </div>
                  </article>
                ))}
            </>
          )}
          {doc && (
            <div key={kind} className={css.desk}>
              <div className={css.row}>
                <button
                  disabled={busy}
                  className="link"
                  onClick={() => {
                    if (!leave()) return
                    if (linkedId) chooseWork('')
                    if (profile) {
                      tab('')
                      onSection?.('')
                    }
                    open(null)
                  }}
                >
                  {k === 'art'
                    ? t(
                        '‹ К списку картин|חזרה ליצירות ›|العودة إلى اللوحات ›|‹ Back to paintings',
                      )
                    : '× ' + t(back)}
                </button>
                {!profile && (
                  <strong>{(k === 'art' && loc.title) || t(types[k])}</strong>
                )}
                {linkedId && (
                  <>
                    <small>
                      {t(
                        'Анкета картины|פרטי היצירה|بيانات اللوحة|Painting details',
                      )}{' '}
                      · {t(status[doc.status])}
                    </small>
                    <button
                      className="secondary"
                      type="button"
                      onClick={() =>
                        root.current
                          .querySelector('[data-painting-videos]')
                          ?.scrollIntoView({ block: 'start' })
                      }
                    >
                      {t('К роликам|לסרטונים|إلى الفيديوهات|Go to videos')}
                    </button>
                    {children}
                  </>
                )}
                {k === 'art' && doc.id && !linkedId && (
                  <>
                    <small>{t(status[doc.status])}</small>
                    {doc.status === 'approved' && (
                      <a href={'/?painting=' + doc.publicId}>
                        {t('Открыть|פתיחה|فتح|Open')}
                      </a>
                    )}
                    {['pending', 'approved'].includes(doc.status) && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => leave() && save('hide', doc)}
                      >
                        {t('Скрыть|הסתרה|إخفاء|Hide')}
                      </button>
                    )}
                    <button
                      className="link"
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        confirm(
                          (loc.title || '') +
                            '\n' +
                            t(
                              'Удалить картину?|למחוק יצירה?|حذف اللوحة؟|Delete painting?',
                            ),
                        ) && save('delete', doc)
                      }
                    >
                      {t(
                        'Удалить картину|מחיקת יצירה|حذف اللوحة|Delete painting',
                      )}
                    </button>
                  </>
                )}
                {k === 'art' && !doc.id && onQuickAdd && (
                  <details>
                    <summary>
                      {t(
                        'Другие способы добавления|אפשרויות נוספות|طرق أخرى للإضافة|More ways to add',
                      )}
                    </summary>
                    <button
                      type="button"
                      className="link"
                      onClick={() => leave() && onQuickAdd()}
                    >
                      {t(
                        'Быстрая загрузка · QR и видеостудия|העלאה מהירה · QR ואולפן|رفع سريع · QR واستوديو|Quick upload · QR and studio',
                      )}
                    </button>
                    <button
                      type="button"
                      className="link"
                      onClick={() => leave() && legacy()}
                    >
                      {t(
                        'Прежние черновики|טיוטות קודמות|المسودات السابقة|Earlier drafts',
                      )}
                    </button>
                  </details>
                )}
                {doc.src !== langs[l] && (
                  <button
                    type="button"
                    className="secondary"
                    onClick={() => {
                      setNewFields([])
                      original(target === doc.src ? '' : langs[l])
                    }}
                  >
                    {target === doc.src
                      ? t(
                          'Показать перевод|הצגת תרגום|عرض الترجمة|Show translation',
                        )
                      : t(
                          'Показать оригинал|הצגת המקור|عرض الأصل|Show original',
                        ) +
                        ' · ' +
                        doc.src.toUpperCase()}
                  </button>
                )}
                <button
                  className="secondary"
                  disabled={busy}
                  onClick={() => {
                    view(!show)
                    top()
                  }}
                >
                  {t(show ? 'Редактировать|עריכה|تعديل|Edit' : preview)}
                </button>
              </div>
              {translating && (
                <small role="status">
                  {t('Переводим…|מתרגמים…|جارٍ الترجمة…|Translating…')}
                </small>
              )}
              {translationError === translationKey && (
                <p role="alert">
                  {t(
                    'Часть полей показана в оригинале.|חלק מהשדות מוצגים בשפת המקור.|تظهر بعض الحقول باللغة الأصلية.|Some fields are shown in the original language.',
                  )}{' '}
                  <button
                    type="button"
                    className="link"
                    onClick={() => retryTranslation((x) => x + 1)}
                  >
                    {t(
                      'Повторить перевод|ניסיון נוסף|أعد المحاولة|Retry translation',
                    )}
                  </button>
                </p>
              )}
              {show && !translating ? (
                <PublicDesk
                  card={{
                    ...doc,
                    v: {
                      ...loc,
                      author: doc.unknown
                        ? t(unknown)
                        : doc.anon && k !== 'resale'
                          ? anonymousName
                          : loc.author,
                    },
                    photos: doc.photos.map(url),
                    portfolio: portfolio.map(url),
                    video: profile
                      ? doc.video && url(doc.video)
                      : videosOf(doc)[langs[l]] && url(videosOf(doc)[langs[l]]),
                    seller: doc.anon ? anonymousName : a.name,
                  }}
                  t={t}
                  l={l}
                  previewOnly
                />
              ) : (
                <fieldset
                  disabled={busy}
                  style={{ border: 0, padding: 0, margin: 0, minWidth: 0 }}
                  className={css.desk}
                >
                  {target === doc.src && (
                    <label>
                      {t(
                        'Язык оригинала|שפת המקור|اللغة الأصلية|Original language',
                      )}
                      <select
                        value={doc.src}
                        onChange={(e) => {
                          if (!Object.keys(doc.tr).length) {
                            patch({ src: e.target.value })
                            lang('')
                          }
                        }}
                        disabled={!!Object.keys(doc.tr).length}
                      >
                        {langs.map((x) => (
                          <option key={x} value={x}>
                            {x.toUpperCase()}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}
                  {!profile && (
                    <>
                      <label>
                        {t('Статус|מצב|الحالة|Status')}
                        <select
                          value={doc.state}
                          onChange={(e) => patch({ state: e.target.value })}
                        >
                          {Object.entries(states).map(([s, label]) => (
                            <option key={s} value={s}>
                              {t(label)}
                            </option>
                          ))}
                        </select>
                      </label>
                      {!doc.anon && (
                        <small>
                          {t(
                            'Именное объявление · посетители увидят профиль продавца|מודעה בשם המוכר · הפרופיל גלוי|إعلان بالاسم · ملف البائع ظاهر|Named listing · seller profile visible',
                          )}{' '}
                          · {a.name}
                        </small>
                      )}
                      {k === 'resale' && (
                        <label>
                          <input
                            type="checkbox"
                            checked={!!doc.unknown}
                            onChange={(e) =>
                              patch({ unknown: e.target.checked })
                            }
                          />
                          {t(unknown)}
                        </label>
                      )}
                    </>
                  )}
                  <div className={css.list}>
                    {fields(k)
                      .filter(
                        (f) =>
                          !shipping.includes(f) &&
                          f !== 'caption' &&
                          !(
                            f === 'author' &&
                            (doc.unknown || (doc.anon && k !== 'resale'))
                          ),
                      )
                      .map((f) => input(f))}
                  </div>
                  {!profile && (
                    <>
                      <h3>
                        {t(
                          'Получение работы|קבלת היצירה|استلام العمل|Delivery options',
                        )}
                      </h3>
                      <div className={css.list}>
                        {shipping.map((f) => input(f))}
                      </div>
                    </>
                  )}
                  {profile && (
                    <section className={css.desk}>
                      <h3>
                        {t(portfolioLabel)} · {portfolio.length}/24
                      </h3>
                      <small>
                        {t(
                          'Прошлые работы появятся на странице художника после одобрения профиля. Они не выставляются на продажу.|עבודות קודמות יוצגו בדף האמן לאחר אישור הפרופיל, ללא הצעה למכירה.|تظهر الأعمال السابقة بعد اعتماد الملف دون عرضها للبيع.|Past work appears on your artist page after profile approval. These images are not for sale.',
                        )}
                      </small>
                      <div className={css.works}>
                        {portfolio.map((id, i) => (
                          <div key={id}>
                            <img
                              src={url(id)}
                              alt={t(portfolioLabel) + ' ' + (i + 1)}
                            />
                            <div className={css.row}>
                              {[-1, 1].map((n) => (
                                <button
                                  key={n}
                                  type="button"
                                  className="secondary"
                                  aria-label={t(
                                    n < 0
                                      ? 'Раньше|קודם|قبل|Earlier'
                                      : 'Позже|הבא|بعد|Later',
                                  )}
                                  disabled={!portfolio[i + n]}
                                  onClick={() => {
                                    const next = portfolio.slice()
                                    next.splice(i, 1)
                                    next.splice(i + n, 0, id)
                                    patch({ portfolio: next })
                                  }}
                                >
                                  {n === -1 ? '↑' : '↓'}
                                </button>
                              ))}
                              <button
                                type="button"
                                className="link"
                                onClick={() =>
                                  confirm(
                                    t(
                                      'Убрать работу из портфолио?|להסיר מהתיק?|إزالة العمل من المعرض؟|Remove from portfolio?',
                                    ),
                                  ) &&
                                  patch({
                                    portfolio: portfolio.filter(
                                      (x) => x !== id,
                                    ),
                                  })
                                }
                              >
                                {t(
                                  'Удалить фото|מחיקת תמונה|حذف الصورة|Remove photo',
                                )}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                      {portfolio.length < 24 && (
                        <>
                          <label>
                            {t(
                              'Добавить работы в портфолио|הוספת עבודות לתיק|إضافة أعمال للمعرض|Add works to portfolio',
                            )}
                            <input
                              type="file"
                              multiple
                              accept="image/*"
                              onChange={(e) => {
                                const files = Array.from(e.target.files)
                                e.target.value = ''
                                if (files.length > 24 - portfolio.length)
                                  return warn(
                                    'В портфолио помещается до 24 работ.|עד 24 עבודות|حتى 24 عملاً|Up to 24 works.',
                                  )
                                if (files.length)
                                  upload(files, false, false, true)
                              }}
                            />
                          </label>
                          <button
                            type="button"
                            className="secondary"
                            onClick={() =>
                              scan(qr === 'portfolio' ? false : 'portfolio')
                            }
                          >
                            {t(portfolioLabel)} · QR
                          </button>
                          {qr === 'portfolio' && (
                            <ReceiveWall
                              key={'portfolio' + doc.id}
                              t={t}
                              artwork
                              onPhoto={(f) => upload([f], false, false, true)}
                            />
                          )}
                        </>
                      )}
                    </section>
                  )}
                  <h3>
                    {t(
                      profile
                        ? 'Фото и видеопрезентация|תמונה וסרטון היכרות|الصورة والفيديو التعريفي|Portrait and introduction'
                        : 'Фото и видео|תמונות וסרטון|صور وفيديو|Photos and video',
                    )}
                  </h3>
                  {doc.photos.map((id, i) => (
                    <div key={id} className={css.row}>
                      <img src={url(id)} alt={String(i + 1)} />
                      {!profile && (
                        <>
                          <button
                            className="secondary"
                            onClick={() =>
                              patch({
                                photos: [
                                  id,
                                  ...doc.photos.filter((x) => x !== id),
                                ],
                              })
                            }
                          >
                            {i ? '☆' : '★'} {t('Главное|ראשי|رئيسية|Cover')}
                          </button>
                          {[-1, 1].map((n) => (
                            <button
                              key={n}
                              className="secondary"
                              disabled={!doc.photos[i + n]}
                              onClick={() => {
                                const photos = doc.photos.slice()
                                photos.splice(i, 1)
                                photos.splice(i + n, 0, id)
                                patch({ photos })
                              }}
                            >
                              {n === 1 ? '↓' : '↑'}
                            </button>
                          ))}
                        </>
                      )}
                      <button
                        className="link"
                        onClick={() =>
                          confirm(
                            t(
                              'Удалить фото из анкеты?|להסיר תמונה מהטופס?|إزالة الصورة من النموذج؟|Remove photo from the form?',
                            ),
                          ) &&
                          patch({ photos: doc.photos.filter((x) => x !== id) })
                        }
                      >
                        {t('Удалить фото|מחיקת תמונה|حذف الصورة|Remove photo')}
                      </button>
                    </div>
                  ))}
                  {doc.photos.length < 12 && (
                    <>
                      <label>
                        {t(
                          'Добавить фото с устройства|הוספת תמונות מהמכשיר|إضافة صور من الجهاز|Add photos from device',
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          multiple={!profile}
                          onChange={(e) => {
                            const files = [...e.target.files]
                            if (files.length)
                              upload(files.slice(0, 12 - doc.photos.length))
                            e.target.value = ''
                          }}
                        />
                      </label>
                      {profile ? (
                        phoneMedia('portrait')
                      ) : (
                        <button
                          className="secondary"
                          onClick={() => scan(qr !== true)}
                        >
                          {t(
                            'С телефона по QR|מהטלפון ב-QR|من الهاتف عبر QR|From phone via QR',
                          )}
                        </button>
                      )}
                      {!profile && qr === true && (
                        <ReceiveWall
                          key={doc.id || k}
                          t={t}
                          artwork
                          onPhoto={(f) => upload([f])}
                        />
                      )}
                    </>
                  )}
                  {profile ? (
                    <>
                      <label>
                        {t(
                          'Готовое видео · до 90 с, 100 МБ|סרטון עד 90 שניות, 100 MB|فيديو حتى 90 ثانية، 100 MB|Ready video · up to 90 s, 100 MB',
                        )}
                        <input
                          type="file"
                          accept="video/mp4,video/quicktime,video/webm"
                          onChange={(e) => {
                            if (e.target.files[0])
                              upload([e.target.files[0]], true)
                            e.target.value = ''
                          }}
                        />
                      </label>
                      {profile && phoneMedia('video')}
                      {doc.video && (
                        <>
                          {!profile && (
                            <VideoHeading
                              title={loc.title || t('Ролик|סרטון|فيديو|Video')}
                              code={doc.generated || doc.videoLang}
                              t={t}
                            />
                          )}
                          <video controls playsInline src={url(doc.video)} />
                          <div className={css.row}>
                            <a
                              className="link"
                              download="AVIRA.mp4"
                              href={url(doc.video)}
                            >
                              {t('Скачать|הורדה|تنزيل|Download')}
                            </a>
                            <button
                              onClick={() =>
                                patch({
                                  video: '',
                                  generated: false,
                                  videoLang: '',
                                })
                              }
                            >
                              {t(remove)}
                            </button>
                          </div>
                        </>
                      )}
                    </>
                  ) : null}
                  {input('caption')}
                  <h3>{t('Переводы|תרגומים|الترجمات|Translations')}</h3>
                  <small>
                    {t(
                      'При отправке переведём текст автоматически. Ручные правки сохраняются. Очистите перевод поля для обновления.|תרגום אוטומטי בשליחה. עריכות נשמרות. נקו שדה לתרגום מחדש.|ترجمة تلقائية عند الإرسال. تبقى التعديلات اليدوية. امسح الترجمة لتحديثها.|Auto-translate on submission. Manual edits are preserved. Clear a translation to refresh it.',
                    )}
                  </small>
                  <div className={css.row}>
                    <button
                      className="secondary"
                      onClick={() => save('translate')}
                    >
                      {t(
                        'Перевести сейчас|תרגום עכשיו|ترجم الآن|Translate now',
                      )}
                    </button>
                    {langs
                      .filter((x) => x !== doc.src)
                      .map((x) => (
                        <button
                          key={x}
                          className={language === x ? 'primary' : 'secondary'}
                          onClick={() => lang(x)}
                        >
                          {x.toUpperCase()}
                        </button>
                      ))}
                  </div>
                  {language && (
                    <div className={css.list}>
                      {fields(k)
                        .filter(
                          (f) =>
                            doc.v[f] &&
                            translatable(f) &&
                            !(
                              f === 'author' &&
                              (doc.unknown || (doc.anon && k !== 'resale'))
                            ),
                        )
                        .map((f) => input(f, language))}
                    </div>
                  )}
                  {!profile && renderSlots()}
                </fieldset>
              )}
              <small>
                {t(
                  profile
                    ? 'Укажите имя, фамилию и WhatsApp с кодом страны.|ציינו שם מלא ו-WhatsApp בינלאומי.|أدخل الاسم الكامل وواتساب دولي.|Enter full name and international WhatsApp.'
                    : 'Нужны название, срок готовности, способ получения и фото. Для проекта достаточно описания и срока выполнения.|נדרשים שם, מועד מסירה, אופן קבלה ותמונה. לפרויקט אפשר תיאור ומשך ביצוע במקום תמונה.|يلزم العنوان والموعد وطريقة التسليم والصورة. للمشروع يمكن وصف ومدة بدل الصورة.|Enter title, readiness, delivery and a photo. Projects may use a description and production time instead of a photo.',
                )}
              </small>
              {linkedId && (
                <p>
                  {t(
                    'Сохранение меняет только анкету в кабинете. Для обновления каталога отправьте её на проверку. До одобрения в каталоге останется прежняя карточка.|שמירה מעדכנת את הטופס הפרטי. שלחו לבדיקה לעדכון הקטלוג. עד לאישור תוצג הגרסה הקודמת.|يحفظ النموذج في حسابك فقط. أرسله للمراجعة لتحديث الكتالوج. تبقى النسخة السابقة حتى الموافقة.|Saving updates the private form. Submit for review to update the catalogue. The previous listing remains until approval.',
                  )}
                </p>
              )}
              {!linkedId && doc.status === 'approved' && (
                <p>
                  {t(
                    'При сохранении опубликованная версия останется на сайте. При отправке на проверку она будет скрыта до одобрения.|שמירה משאירה את הגרסה הנוכחית באתר. שליחה לבדיקה תסתיר אותה עד לאישור.|تبقى النسخة المنشورة عند الحفظ. إرسالها للمراجعة يخفيها حتى الموافقة.|Saving keeps the current version online. Submitting for review hides it until approval.',
                  )}
                </p>
              )}
              <label>
                <input
                  type="checkbox"
                  disabled={busy}
                  checked={!!doc.rights}
                  onChange={(e) => patch({ rights: e.target.checked })}
                />
                {t(
                  'Подтверждаю права на публикацию, видео, музыку и продажу|יש לי זכויות לפרסום, לסרטון, למוזיקה ולמכירה|أؤكد حقوق النشر والفيديو والموسيقى والبيع|I have publication, video, music and sale rights',
                )}
              </label>
              <div className={css.row}>
                <button
                  className="secondary"
                  disabled={busy || !doc.rights}
                  onClick={() => save('submit')}
                >
                  {t(publish)}
                </button>
              </div>
              <div className={css.saveBar}>
                <button
                  type="button"
                  className="primary"
                  disabled={busy}
                  onClick={() => save('draft')}
                >
                  {t(draft)}
                </button>
                <div aria-live="polite">
                  {note}
                  {!notice && !busy && !err && (
                    <small>
                      {t(
                        dirty
                          ? 'Есть несохранённые изменения|יש שינויים שלא נשמרו|تغييرات غير محفوظة|Unsaved changes'
                          : 'Сохранение без публикации|שמירה ללא פרסום|حفظ دون نشر|Save without publishing',
                      )}
                    </small>
                  )}
                </div>
              </div>
            </div>
          )}
        </>
      )}
    </section>
  )
}
