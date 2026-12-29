'use client'
import { useRef, useState } from 'react'
import { Expand, Upload, Play, Plus, Film, X } from 'lucide-react'
import { ReceiveProfile } from './profile-transfer'
import s from './video-slots.module.css'
const names = {
  ru: 'Русский|רוסית|الروسية|Russian',
  en: 'Английский|אנגלית|الإنجليزية|English',
  he: 'Иврит|עברית|العبرية|Hebrew',
  ar: 'Арабский|ערבית|العربية|Arabic',
}
export function SlotTarget({ value, onChange, t, disabled }) {
  return (
    <label>
      {t(
        'Куда добавить ролик|לאן להוסיף את הסרטון|مكان إضافة الفيديو|Video destination',
      )}
      <select
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(e.target.value)}
      >
        {Object.entries(names).map(([code, name]) => (
          <option value={code} key={code}>
            {t(name)}
          </option>
        ))}
        <option value="all">
          {t(
            'Во все четыре квадрата|לכל ארבע המשבצות|إلى الخانات الأربع|All four slots',
          )}
        </option>
      </select>
    </label>
  )
}
export function VideoSlots({
  t,
  slots,
  children,
  busy,
  onSet,
  upload,
  phone,
  create,
  withdraw,
  library = [],
}) {
  const [blocked, block] = useState(true)
  const [opened, open] = useState(''),
    [editing, edit] = useState('')
  const dialog = useRef(null)
  const current = slots[opened]
  const chooser = useRef(null)
  const [method, setMethod] = useState('')
  const [failed, setFailed] = useState(false)
  const [destination, setDestination] = useState('')
  const createLabel = t('Видеоредактор|עורך וידאו|محرر الفيديو|Video editor')
  function showPicker(code, mode = '') {
    setDestination(code)
    edit(code)
    setMethod(mode)
    setFailed(false)
    chooser.current.showModal()
  }
  function closePicker() {
    chooser.current?.close()
    edit('')
    setMethod('')
    setFailed(false)
  }
  return (
    <section className={s.wrap} data-painting-videos="">
      <div className={s.toolbar}>
        <h3>
          {t(
            'Ролики по языкам сайта|סרטונים לפי שפת האתר|الفيديوهات حسب لغة الموقع|Videos by site language',
          )}
        </h3>
      </div>
      <small>
        {t(
          'Пустая ячейка — на этом языке видео не показывается. Звук не переводится.|בתא ריק לא יוצג סרטון בשפה זו. השמע לא מתורגם.|إذا كانت الخانة فارغة فلن يظهر فيديو بهذه اللغة. الصوت لا يترجم.|An empty slot hides the video in that language. Audio is not translated.',
        )}
      </small>
      <div className={s.grid}>
        {Object.keys(names).map((code) => {
          const clip = slots[code],
            name = t(names[code])
          const pick = () => showPicker(code)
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
                aria-expanded={editing === code && method !== 'create'}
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
                    {t('Удалить ролик|מחיקת סרטון|حذف الفيديو|Delete video')}
                  </button>
                </>
              )}
            </div>
          )
        })}
      </div>
      <div className={s.toolbar}>
        <h3>{createLabel}</h3>
      </div>
      {children(block)}
      <div className={s.toolbar}>
        <button
          type="button"
          className={s.create}
          disabled={busy || blocked}
          aria-haspopup="dialog"
          onClick={() => showPicker(t('ru|he|ar|en'), 'create')}
        >
          <Film size={17} />
          {t('Монтаж видео|עריכת וידאו|تحرير الفيديو|Edit video')}
        </button>
      </div>
      <dialog
        className={s.chooser}
        data-studio={method === 'create' ? 'yes' : undefined}
        ref={chooser}
        onCancel={(e) => {
          e.stopPropagation()
          if (busy) e.preventDefault()
        }}
        onClose={() => {
          edit('')
          setMethod('')
          setFailed(false)
        }}
      >
        {editing && (
          <div className={s.editor} key={editing}>
            <div className={s.head}>
              <strong>
                {method === 'create' ? (
                  createLabel
                ) : (
                  <>
                    {t(
                      'Загрузить готовый ролик|העלאת סרטון מוכן|رفع فيديو جاهز|Upload finished video',
                    )}{' '}
                    · {t(names[editing])}
                  </>
                )}
              </strong>
              <button
                type="button"
                disabled={busy}
                aria-label={t('Закрыть|סגירה|إغلاق|Close')}
                onClick={closePicker}
              >
                <X />
              </button>
            </div>
            {method === 'create' ? (
              <>
                {create(editing, closePicker)}
                {library.length > 0 && (
                  <details>
                    <summary>
                      {t(
                        'Загруженные ролики|סרטונים שהועלו|الفيديوهات المرفوعة|Uploaded videos',
                      )}
                    </summary>
                    <label>
                      {t('Язык сайта|שפת האתר|لغة الموقع|Site language')}
                      <select
                        value={destination}
                        disabled={busy}
                        onChange={(e) => setDestination(e.target.value)}
                      >
                        {Object.entries(names).map(([code, name]) => (
                          <option key={code} value={code}>
                            {t(name)}
                          </option>
                        ))}
                      </select>
                    </label>
                    <select
                      disabled={busy}
                      value=""
                      onChange={(e) => {
                        const c = library.find((c) => c.id === e.target.value)
                        if (c) {
                          onSet(destination, c)
                          closePicker()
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

                    {withdraw && library.length > 0 && (
                      <details>
                        <summary>
                          {t(
                            'Отозвать ролик|הסרת סרטון|سحب فيديو|Withdraw video',
                          )}
                        </summary>
                        {library.map((c) => (
                          <button
                            key={c.id}
                            type="button"
                            disabled={busy}
                            onClick={() => {
                              if (
                                confirm(
                                  t(
                                    'Снять ролик с проверки или публикации во всех версиях?|להסיר את הסרטון מכל הגרסאות?|سحب الفيديو من جميع النسخ؟|Withdraw video from all versions?',
                                  ),
                                )
                              ) {
                                withdraw(c.id)
                                closePicker()
                              }
                            }}
                          >
                            {c.label}
                          </button>
                        ))}
                      </details>
                    )}
                  </details>
                )}
              </>
            ) : (
              <>
                <button
                  className="secondary"
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setMethod('pc')
                    setFailed(false)
                    chooser.current.querySelector('input[type=file]')?.click()
                  }}
                >
                  {t('С компьютера|מהמחשב|من الكمبيوتر|From computer')}
                </button>
                <button
                  className="secondary"
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    setMethod('qr')
                    setFailed(false)
                  }}
                >
                  {t(
                    'С телефона по QR-коду|מהטלפון באמצעות QR|من الهاتف برمز QR|From phone via QR code',
                  )}
                </button>
                <div style={{ display: method === 'pc' ? 'block' : 'none' }}>
                  {upload(editing, closePicker)}
                </div>
                {method === 'qr' && (
                  <ReceiveProfile
                    kind="video"
                    artwork
                    t={t}
                    disabled={busy}
                    onCancel={() => setMethod('')}
                    onUse={async (id) => {
                      setFailed(false)
                      const result = await phone(editing, id)
                      if (result) closePicker()
                      else if (result === false) setFailed(true)
                    }}
                  />
                )}
                {failed && (
                  <p role="alert">
                    {t(
                      'Ролик не добавлен. Проверьте лимит загрузок и повторите попытку.|הסרטון לא נוסף. בדקו את המכסה ונסו שוב.|لم تتم إضافة الفيديو. تحقق من الحد وحاول مجددًا.|Video not added. Check the upload limit and retry.',
                    )}
                  </p>
                )}
              </>
            )}
          </div>
        )}
      </dialog>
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
