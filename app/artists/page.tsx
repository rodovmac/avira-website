'use client'

import { ArrowLeft, CircleHelp, Globe, Images, NotebookPen, Paintbrush, X } from 'lucide-react'
import Link from 'next/link'
import { useCallback, useEffect, useRef, useState } from 'react'
import { SceneBoundary, useSceneDevice, WalkableScene } from '../gallery-3d'
import roomStyles from '../gallery-3d.module.css'
import { getInitialLanguage, languages, languageNames, selectTranslation } from '../translations'
import styles from './studio.module.css'

const labels = {
  studio: 'Мастерская AVIRA|הסטודיו של AVIRA|مرسم AVIRA|AVIRA artist studio|Майстерня AVIRA',
  gallery: 'Вернуться в галерею|חזרה לגלריה|العودة إلى المعرض|Return to the gallery|Повернутися до галереї',
  language: 'Язык|שפה|اللغة|Language|Мова',
  close: 'Закрыть|סגירה|إغلاق|Close|Закрити',
  help: 'Управление|עזרה בניווט|طريقة التنقل|Movement controls|Керування',
  how: 'Перетащите, чтобы осмотреться. Нажмите на пол, чтобы подойти, или на предмет, чтобы открыть действие. Для ходьбы также работают WASD и стрелки.|גררו כדי להביט. לחצו על הרצפה כדי ללכת או על חפץ כדי לפתוח פעולה. אפשר ללכת גם עם WASD והחצים.|اسحب للنظر. اضغط على الأرض للمشي أو على غرض لفتح إجراء. يمكنك استخدام WASD أو الأسهم للمشي.|Drag to look around. Select the floor to walk or an object to open its action. You can also walk with WASD or the arrow keys.|Перетягніть для огляду. Натисніть на підлогу, щоб підійти, або на предмет, щоб відкрити дію. Для ходьби також працюють WASD і стрілки.',
  fallback: 'Нажмите на предмет на изображении или выберите его значок.|לחצו על חפץ בתמונה או בחרו את הסמל שלו.|اضغط على غرض في الصورة أو اختر رمزه.|Select an object in the image or use its icon.|Натисніть на предмет на зображенні або виберіть його значок.',
}

const objects = [
  {
    Icon: Paintbrush,
    title: 'Мольберт|כן ציור|حامل اللوحات|Easel|Мольберт',
    text: 'Начните с фотографии картины и её истории. Работа сохранится как личный черновик.|התחילו מתצלום היצירה ומהסיפור שלה. היצירה תישמר כטיוטה פרטית.|ابدأ بصورة للعمل وقصّته. سيُحفظ العمل كمسوّدة خاصة.|Start with a photo and the story behind your painting. Your work is saved as a private draft.|Почніть із фото картини та її історії. Робота збережеться як приватна чернетка.',
    action: 'Добавить работу|הוספת יצירה|أضف عملًا|Add an artwork|Додати роботу',
    href: '/?artist=apply',
  },
  {
    Icon: NotebookPen,
    title: 'Блокнот|מחברת|دفتر الملاحظات|Notebook|Записник',
    text: 'Здесь можно открыть личный кабинет и вернуться к своим черновикам.|כאן תוכלו לפתוח את האזור האישי ולחזור לטיוטות שלכם.|افتح حسابك للعودة إلى مسوّداتك.|Open your account to return to your artwork drafts.|Відкрийте особистий кабінет, щоб повернутися до чернеток.',
    action: 'Открыть личный кабинет|פתיחת האזור האישי|افتح حسابك|Open my account|Відкрити особистий кабінет',
    href: '/?artist=account',
  },
  {
    Icon: Images,
    title: 'Картина на стене|יצירה על הקיר|لوحة على الحائط|Painting on the wall|Картина на стіні',
    text: 'Загляните в выставочный зал AVIRA и рассмотрите картины в пространстве галереи.|בקרו באולם התצוגה של AVIRA וראו את היצירות בחלל הגלריה.|تجوّل في قاعة عرض AVIRA وشاهد اللوحات في فضاء المعرض.|Walk through the AVIRA exhibition and see how paintings look in the gallery.|Пройдіться виставковою залою AVIRA й подивіться на картини у просторі галереї.',
    action: 'Войти в галерею|כניסה לגלריה|ادخل المعرض|Enter the gallery|Увійти до галереї',
    href: '/#exhibition',
  },
] as const

export default function ArtistStudio() {
  const [language, setLanguage] = useState(3)
  const [selection, setSelection] = useState<number | null>(null)
  const [languagesOpen, setLanguagesOpen] = useState(false)
  const [help, setHelp] = useState(false)
  const [ready, setReady] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const viewport = useRef<HTMLDivElement>(null)
  const lite = useSceneDevice()
  const locale = languages[language]
  const rtl = locale === 'he' || locale === 'ar'
  const t = (label: string) => selectTranslation(label, language)
  const selected = selection === null ? undefined : objects[selection]
  const close = useCallback(() => setSelection(null), [])
  const onReady = useCallback(() => setReady(true), [])
  const onUnavailable = useCallback(() => setUnavailable(true), [])

  useEffect(() => setLanguage(getInitialLanguage(localStorage.lang, navigator.language)), [])
  useEffect(() => {
    document.documentElement.lang = locale
    document.documentElement.dir = rtl ? 'rtl' : 'ltr'
  }, [locale, rtl])

  return <main className={`${roomStyles.gallery} ${styles.studio}`} lang={locale} dir={rtl ? 'rtl' : 'ltr'}
    aria-label={t(labels.studio)} onKeyDown={event => {
      if (event.key === 'Escape') { close(); setHelp(false); setLanguagesOpen(false) }
    }}>
    {(!ready || unavailable) && <img className={styles.backdrop} src="/artist-atelier.webp" alt="" />}
    {unavailable ? <div className={styles.hotspots}>
      {objects.map(({ Icon, title }, index) => <button key={title} type="button" className={roomStyles.round}
        aria-label={t(title)} onClick={() => setSelection(index)}><Icon size={21} aria-hidden="true" /></button>)}
    </div> : <div className={roomStyles.world} ref={viewport} tabIndex={0} role="region" dir="ltr"
      aria-label={t(labels.studio)} aria-describedby="studio-help" data-ready={ready}>
      <SceneBoundary onError={onUnavailable}>
        <WalkableScene studio artworks={[]} selected={selection} viewport={viewport} onSelect={setSelection}
          onExplore={close} onReady={onReady} onUnavailable={onUnavailable} visible lite={lite} />
      </SceneBoundary>
    </div>}
    <header className={styles.nav}>
      <Link className={roomStyles.round} href="/" aria-label={t(labels.gallery)}><ArrowLeft size={20} aria-hidden="true" /></Link>
      <div className={styles.locale}>
        <button className={roomStyles.round} type="button" aria-label={t(labels.language)}
          aria-expanded={languagesOpen} aria-controls="studio-languages" onClick={() => setLanguagesOpen(open => !open)}>
          <Globe size={20} aria-hidden="true" />
        </button>
        <div id="studio-languages" className={styles.languages} hidden={!languagesOpen} dir="ltr">
          {languages.map((code, index) => <button key={code} type="button" lang={code} aria-label={languageNames[index]}
            aria-pressed={language === index} onClick={() => { setLanguage(index); localStorage.lang = code; setLanguagesOpen(false) }}>
            {code.toUpperCase()}
          </button>)}
        </div>
      </div>
    </header>
    <div className={roomStyles.guide}>
      <button className={roomStyles.round} type="button" aria-label={t(labels.help)} aria-expanded={help}
        aria-controls="studio-help" onClick={() => setHelp(open => !open)}><CircleHelp size={20} aria-hidden="true" /></button>
      <p id="studio-help" className={help ? roomStyles.help : roomStyles.assistive}>{t(unavailable ? labels.fallback : labels.how)}</p>
    </div>
    {!unavailable && <div className={styles.objects}>
      {objects.map(({ Icon, title }, index) => <button className={roomStyles.round} key={title} type="button"
        aria-label={t(title)} aria-pressed={selection === index} onClick={() => setSelection(index)}>
        <Icon size={19} aria-hidden="true" />
      </button>)}
    </div>}
    {selected && <aside className={roomStyles.card} aria-label={t(selected.title)}>
      <div className={roomStyles.work} aria-live="polite">
        <h2>{t(selected.title)}</h2>
        <p>{t(selected.text)}</p>
      </div>
      <button type="button" className={`${roomStyles.round} ${roomStyles.dismiss}`} aria-label={t(labels.close)}
        onClick={close}><X size={19} aria-hidden="true" /></button>
      <div className={roomStyles.actions}><a className={styles.action} href={selected.href}>{t(selected.action)}</a></div>
    </aside>}
  </main>
}
