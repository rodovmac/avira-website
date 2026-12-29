'use client'
import { useRef, useState } from 'react'
import { Expand, Upload, Play, Plus, X } from 'lucide-react'
import s from './video-slots.module.css'
const names = {
  ru: 'Русский|רוסית|الروسية|Russian',
  en: 'Английский|אנגלית|الإنجليزية|English',
  he: 'Иврит|עברית|العبرية|Hebrew',
  ar: 'Арабский|ערבית|العربية|Arabic',
}
export function VideoSlots({ t, slots, busy, onSet, upload, library = [] }) {
  const [opened, open] = useState(''),
    [editing, edit] = useState('')
  const dialog = useRef(null)
  const current = slots[opened]
  const replace = t(
    'Заменить ролики во всех четырёх языковых версиях этим видео? Звук останется прежним.|להחליף את כל ארבע הגרסאות בסרטון זה? השמע יישאר ללא שינוי.|استبدال النسخ الأربع بهذا الفيديو؟ سيبقى الصوت كما هو.|Replace all four versions with this video? Audio will stay unchanged.',
  )
  return (
    <section className={s.wrap} data-painting-videos="">
      <h3>
        {t(
          'Ролики по языкам сайта|סרטונים לפי שפת האתר|الفيديوهات حسب لغة الموقع|Videos by site language',
        )}
      </h3>
      <small>
        {t(
          'Пустая ячейка — на этом языке видео не показывается. Звук не переводится.|בתא ריק לא יוצג סרטון בשפה זו. השמע לא מתורגם.|إذا كانت الخانة فارغة فلن يظهر فيديو بهذه اللغة. الصوت لا يترجم.|An empty slot hides the video in that language. Audio is not translated.',
        )}
      </small>
      <div className={s.grid}>
        {Object.keys(names).map((code) => {
          const clip = slots[code],
            name = t(names[code])
          const pick = () => edit(editing === code ? '' : code)
          const zoom = t('Развернуть|הגדלה|تكبير|Expand')
          const add = t('Загрузить|העלאה|رفع|Upload')
          return (
            <div className={s.tile} key={code}>
              <strong>{name}</strong>
              <button
                type="button"
                className={s.preview}
                disabled={!clip && busy}
                aria-label={(clip ? zoom : add) + ' · ' + name}
                onClick={() => {
                  if (!clip) return pick()
                  open(code)
                  dialog.current.showModal()
                }}
              >
                {clip ? (
                  <>
                    <video
                      src={clip.src + '#t=0.1'}
                      muted
                      playsInline
                      preload="metadata"
                      disablePictureInPicture
                    />
                    <Play size={25} fill="currentColor" />
                    <Expand className={s.expand} size={18} />
                  </>
                ) : (
                  <>
                    <Plus size={26} />
                    {t('Пусто|ריק|فارغ|Empty')}
                  </>
                )}
              </button>
              {clip && <small>{clip.label}</small>}
              <button
                type="button"
                className={s.add}
                disabled={busy}
                aria-expanded={editing === code}
                onClick={pick}
              >
                <Upload size={14} />
                {add}
              </button>
              {clip && (
                <>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (confirm(replace)) onSet('all', clip)
                    }}
                  >
                    {t('На все языки|לכל השפות|لكل اللغات|Use for all')}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => {
                      if (
                        confirm(
                          t(
                            'Удалить ролик только из этого квадрата? В остальных языковых версиях он сохранится.|למחוק רק ממשבצת זו? הסרטון יישאר בשאר השפות.|حذف الفيديو من هذه الخانة فقط؟ سيبقى باللغات الأخرى.|Delete from this slot only? Other language versions will keep this video.',
                          ),
                        )
                      )
                        onSet(code, null)
                    }}
                  >
                    {t('Удалить|מחיקה|حذف|Delete')}
                  </button>
                </>
              )}
            </div>
          )
        })}
      </div>
      {editing && (
        <div className={s.editor} key={editing}>
          <strong>{t(names[editing])}</strong>
          {library.length > 0 && (
            <select
              disabled={busy}
              value=""
              onChange={(e) => {
                const c = library.find((c) => c.id === e.target.value)
                if (c) {
                  onSet(editing, c)
                  edit('')
                }
              }}
            >
              <option value="">
                {t(
                  'Выбрать загруженный ролик|בחירת סרטון שהועלה|اختر فيديو مرفوعًا|Choose an uploaded video',
                )}
              </option>
              {library.map((clip, i) => (
                <option key={clip.id} value={clip.id}>
                  {i + 1} · {clip.label}
                </option>
              ))}
            </select>
          )}
          {upload(editing, () => edit(''))}
        </div>
      )}
      <dialog
        className={s.viewer}
        ref={dialog}
        onCancel={(e) => e.stopPropagation()}
        onClose={() => open('')}
      >
        <div>
          <strong>{opened && t(names[opened])}</strong>
          <button
            type="button"
            aria-label={t('Закрыть|סגירה|إغلاق|Close')}
            onClick={() => dialog.current.close()}
          >
            <X />
          </button>
        </div>
        {current && (
          <video
            key={current.src}
            src={current.src}
            controls
            controlsList="nodownload noremoteplayback"
            playsInline
            disablePictureInPicture
            onContextMenu={(e) => e.preventDefault()}
          />
        )}
      </dialog>
    </section>
  )
}
