'use client'
import { channels, names } from '../lib/audio-mix.mjs'
import { SoundPanel, renderWithAudio } from './studio-audio'
import { useState, useEffect } from 'react'
import { post, Contact, Notice, Mobile } from './launch'
export function Studio({ s, t, r, a, l, records }) {
  const [files, change] = useState({}),
    [recording, record] = useState(false)
  const [editorKey, resetEditor] = useState(0)
  const [loading, prepare] = useState(false),
    [latest, show] = useState('')
  const active = channels.filter((k) => files[k])
  const [busy, B] = useState(false),
    [err, E] = useState(''),
    [rights, R] = useState(false)
  const clips = s.clips?.filter((c) => c.work === r.id) || [],
    object = s.mine?.find((o) => o.id === r.id)
  const [x, X] = useState(() => ({
    alias: a.author || 'AVIRA',
    title: a.title || a.description?.slice(0, 70) || '',
    seconds: Math.min(60, s.max || 60),
    format: 'portrait',
    template: s.templates?.[0] || 'room',
    price: false,
    volume: 0.3,
    voiceVolume: 1,
    lang: ['ru', 'he', 'ar', 'en'][l],
    extra: [],
    ...JSON.parse(clips[0]?.settings || '{}'),
  }))
  const set = (v) => {
    if (v.seconds)
      change((prev) =>
        Object.fromEntries(
          Object.entries(prev).map(([k, f]) => [
            k,
            f && {
              ...f,
              start: Math.min(f.start, +v.seconds - 0.1),
              regions: f.regions
                .filter((r) => r.from < +v.seconds)
                .map((r) => ({ ...r, to: Math.min(r.to, +v.seconds) })),
            },
          ]),
        ),
      )
    X({ ...x, ...v })
  }
  async function act(op, id = r.id, data = x) {
    if (busy) return
    B(true)
    E('')
    try {
      const result =
        op === 'render' && active.length
          ? await renderWithAudio({ ...data, id }, files)
          : await post(op, { ...data, id, rights })
      await s.reload()
      if (op === 'render') show(result.id)
    } catch {
      E(
        t(
          'Не удалось обработать. Проверьте фото, формат аудио и настройки, затем повторите.|בדקו תמונה והגדרות ונסו שוב|راجع الصورة والإعدادات وأعد المحاولة|Check image and settings, then retry.',
        ),
      )
    } finally {
      B(false)
    }
  }
  if (!s.mobile) return <Mobile s={s} t={t} />
  return (
    <section className="av-box">
      <Notice s={s} t={t} />
      <label>
        {t('Публичное имя или псевдоним|שם לתצוגה|اسم العرض|Public alias')}
        <input
          value={x.alias}
          onChange={(e) => set({ alias: e.target.value })}
        />
      </label>
      <label>
        {t('Название|כותרת|العنوان|Title')}
        <input
          value={x.title}
          onChange={(e) => set({ title: e.target.value })}
        />
      </label>
      {r.kind === 'listing' && !s.benefit ? (
        <button
          className="primary"
          disabled={busy}
          onClick={() => act('registerArtist', r.id, {})}
        >
          {t(
            'Зарегистрироваться как художник · 3 месяца бесплатно|הרשמה כאמן · 3 חודשים בחינם|سجّل كفنان · ٣ أشهر مجانا|Register as artist · 3 months free',
          )}
        </button>
      ) : (
        <button disabled={busy} onClick={() => act('publish')}>
          {t(
            'Отправить на модерацию|שליחה לאישור|أرسل للمراجعة|Submit for review',
          )}
        </button>
      )}
      {object && (
        <p>
          {object.state} {object.reason}{' '}
          <button onClick={() => act('hide')}>
            {t('Снять|הסרה|إخفاء|Hide')}
          </button>
        </p>
      )}
      {r.kind === 'listing' && (
        <>
          <h4>AVIRA VIDEO STUDIO</h4>
          <details open>
            <summary>
              {t('Настроить ролик|עריכת סרטון|تخصيص الفيديو|Customize video')}
            </summary>
            {Object.entries({
              template: s.templates || [],
              seconds: [5, 7, 10, 15, 20, 30, 45, 60].filter((n) => n <= s.max),
              format: ['portrait', 'square', 'wide'],
              lang: ['ru', 'he', 'ar', 'en'],
            }).map(([k, options], i) => (
              <label key={k}>
                {t(
                  [
                    'Шаблон|תבנית|القالب|Template',
                    'Секунды|שניות|ثوان|Seconds',
                    'Формат|פורמט|التنسيق|Format',
                    'Язык|שפה|اللغة|Language',
                  ][i],
                )}
                <select
                  disabled={recording || busy || loading}
                  value={x[k]}
                  onChange={(e) => set({ [k]: e.target.value })}
                >
                  {options.map((o) => (
                    <option key={o} value={o}>
                      {{ portrait: '9:16', square: '1:1', wide: '16:9' }[o] ||
                        o}
                    </option>
                  ))}
                </select>
              </label>
            ))}
            <SoundPanel
              key={editorKey}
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
            <label>
              <input
                type="checkbox"
                checked={x.price}
                onChange={(e) => set({ price: e.target.checked })}
              />
              ₪ {a.price}
            </label>
            {records
              .filter((o) => o.kind === 'listing' && o.id !== r.id)
              .map((o) => (
                <label key={o.id}>
                  <input
                    type="checkbox"
                    checked={x.extra.includes(o.id)}
                    onChange={(e) =>
                      set({
                        extra: e.target.checked
                          ? [...x.extra, o.id]
                          : x.extra.filter((k) => k !== o.id),
                      })
                    }
                  />
                  + {JSON.parse(o.payload)[0].title}
                </label>
              ))}
          </details>
          <p>
            {x.seconds} {t('сек.|שניות|ثوان|sec')} ·{' '}
            {active.map((k) => t(names[k])).join(' + ') ||
              t('Без звука|ללא שמע|بدون صوت|Silent')}
          </p>
          {active.length > 0 && (
            <p>
              {t(
                'Нажмите «Создать», чтобы сохранить новую версию со звуком. Прошлые ролики останутся без изменений.|צרו גרסה חדשה עם שמע. סרטונים קודמים לא ישתנו.|أنشئ نسخة جديدة بالصوت. لن تتغير النسخ السابقة.|Create a new version to save the mix. Previous videos stay unchanged.',
              )}
            </p>
          )}
          {!!Object.keys(x.tracks || {}).length && !active.length && (
            <p>
              {t(
                'Для нового ролика прикрепите исходные аудиофайлы заново.|לסרטון חדש יש לצרף את הקבצים שוב|أعد إرفاق الصوت للفيديو الجديد|Reattach audio files for a new video.',
              )}
            </p>
          )}
          <button
            className="primary"
            disabled={
              busy ||
              recording ||
              loading ||
              (x.captions != null &&
                (!x.captions.trim() || x.captions.length > 1200))
            }
            onClick={() => act('render')}
          >
            {busy
              ? '…'
              : t(
                  'Создать рекламный ролик бесплатно|יצירת סרטון בחינם|إنشاء فيديو مجانا|Create promotional video for free',
                )}
          </button>
          {[...clips]
            .sort((a, b) => Number(b.id === latest) - Number(a.id === latest))
            .map((c) => (
              <div key={c.id}>
                <p>
                  {c.id === latest && (
                    <strong>
                      {t('Новая версия|גרסה חדשה|نسخة جديدة|New version')}{' '}
                      ·{' '}
                    </strong>
                  )}
                  {c.state} {c.reason}
                </p>
                {!['error', 'rendering'].includes(c.state) && (
                  <>
                    <video
                      controls
                      playsInline
                      preload="metadata"
                      src={'/api/launch?id=' + c.id}
                    />
                    <a download="AVIRA.mp4" href={'/api/launch?id=' + c.id}>
                      ↓ MP4
                    </a>
                    <textarea
                      aria-label="AVIRA"
                      defaultValue={
                        x.title + ' · https://avira-art.com/?work=' + r.id
                      }
                    />
                    {['draft', 'rejected'].includes(c.state) && (
                      <>
                        <label>
                          <input
                            type="checkbox"
                            checked={rights}
                            onChange={(e) => R(e.target.checked)}
                          />
                          {t(
                            'Разрешаю рекламу и публикацию в соцсетях AVIRA|אישור לפרסום ברשתות AVIRA|أسمح بالإعلان عبر AVIRA|Allow AVIRA advertising and social use',
                          )}
                        </label>
                        <button onClick={() => act('submit', c.id, {})}>
                          {t('На модерацию|לאישור|للمراجعة|Submit')}
                        </button>
                      </>
                    )}
                    <button
                      disabled={busy || recording || loading}
                      onClick={() => {
                        change({})
                        resetEditor((k) => k + 1)
                        X(JSON.parse(c.settings))
                      }}
                    >
                      {t('Изменить|עריכה|تعديل|Edit')}
                    </button>
                  </>
                )}
                <button
                  onClick={() => {
                    if (confirm(t('Удалить ролик?|למחוק?|حذف؟|Delete clip?')))
                      act('delete', c.id, {})
                  }}
                >
                  {t('Удалить|מחיקה|حذف|Delete')}
                </button>
              </div>
            ))}
        </>
      )}
      <output>{err}</output>
    </section>
  )
}
export function Published({ s, t, P, fit }) {
  useEffect(() => {
    const id = new URLSearchParams(location.search).get('work')
    if (id) document.getElementById('work-' + id)?.scrollIntoView()
  }, [!!s.objects])
  return (
    <div className="av-grid">
      {s.objects?.map((o) => (
        <section className="av-box" key={o.id} id={'work-' + o.id}>
          {o.kind === 'listing' &&
            (o.clip ? (
              <>
                <video
                  loop
                  muted
                  playsInline
                  autoPlay
                  controls
                  poster={'/api/launch?art=' + o.id}
                  src={'/api/launch?preview=1&id=' + o.clip}
                />
                <a href={'/api/launch?id=' + o.clip}>▶ AVIRA</a>
              </>
            ) : (
              <img alt={o.title} src={'/api/launch?art=' + o.id} />
            ))}
          <h3>{o.title}</h3>
          <p>
            {o.alias} {o.price != null && <bdi>₪{o.price}</bdi>}
          </p>
          {o.width && (
            <button className="secondary" onClick={() => fit(o)}>
              {t(
                'Примерить в интерьере|תצוגה בחדר|تجربة في الغرفة|Preview in room',
              )}
            </button>
          )}
          <Contact s={s} t={t} obj={o} P={P} />
        </section>
      ))}
    </div>
  )
}
