'use client'
import { useRef, useState, useEffect } from 'react'
import catalog from '../public/music/cc0/tracks.json'
import s from './music-library.module.css'

const genres = {
  classical: 'Классика|קלאסית|كلاسيكية|Classical',
  jazz: 'Джаз|ג׳אז|جاز|Jazz',
  rock: 'Рок|רוק|روك|Rock',
  ambient: 'Эмбиент|אמביינט|أمبينت|Ambient',
  'lo-fi': 'Лоу-фай|לו פיי|لو فاي|Lo-fi',
  chiptune:
    'Электроника · чиптюн|אלקטרונית · צ׳יפטיון|إلكترونية · تشيبتون|Electronic · chiptune',
  'hip hop': 'Хип-хоп|היפ הופ|هيب هوب|Hip-hop',
  soundtrack: 'Киномузыка|מוזיקה קולנועית|سينمائية|Cinematic',
}
const moods = {
  calm: 'Спокойная|רגועה|هادئة|Calm',
  lyrical: 'Лирическая|לירית|شاعرية|Lyrical',
  bright: 'Светлая|בהירה|مشرقة|Bright',
  lively: 'Энергичная|אנרגטית|حيوية|Lively',
  dramatic: 'Драматическая|דרמטית|درامية|Dramatic',
}
const selections = new WeakMap()
const path = (track) => '/music/cc0/' + track.id + '.mp3'
export function selectedMusic(file) {
  return selections.get(file)
}
function title(track, t) {
  if (track.title) return track.title
  const no = Number(track.id.slice(1))
  if (track.id.startsWith('w'))
    return (
      (no === 2
        ? t('Фуга|פוגה|فوغا|Fugue')
        : t('Прелюдия|פרלוד|مقدمة|Prelude')) +
      ' · BWV ' +
      (845 + Math.ceil(no / 2))
    )
  return (
    (no === 1
      ? t('Ария|אריה|آريا|Aria')
      : t('Вариация|וריאציה|تنويعة|Variation') +
        ' ' +
        (no === 28 ? '27–28' : no > 28 ? no : no - 1)) + ' · BWV 988'
  )
}
async function libraryFile(track, signal) {
  const r = await fetch(path(track), { signal: signal })
  if (!r.ok) throw Error()
  const data = await r.arrayBuffer()
  const hash = Array.from(
    new Uint8Array(await crypto.subtle.digest('SHA-256', data)),
    (b) => b.toString(16).padStart(2, '0'),
  ).join('')
  if (hash !== track.sha256) throw Error()
  signal.throwIfAborted()
  const f = new File([data], 'AVIRA-' + track.id + '-CC0.mp3', {
    type: 'audio/mpeg',
  })
  selections.set(f, track)
  return f
}
export function autoMusic(seed, signal) {
  const pool = catalog.tracks.filter(
    (x) => x.mood === 'calm' || x.mood === 'lyrical',
  )
  return libraryFile(pool[seed % pool.length], signal)
}
export function MusicLibrary({
  t,
  file,
  choose,
  disabled,
  loading,
  automatic = false,
}) {
  const current = selectedMusic(file)
  const [genre, selectGenre] = useState(current?.genre || '')
  const [mood, filter] = useState('')
  const [track, pick] = useState(current || catalog.tracks[0])
  const [pending, wait] = useState(false),
    [error, warn] = useState(false)
  const player = useRef(null),
    controller = useRef(null)
  const subset = catalog.tracks.filter((x) => !genre || x.genre === genre)
  const tracks = subset.filter((x) => !mood || x.mood === mood)
  const locked = disabled || pending
  useEffect(() => () => controller.current?.abort(), [])
  useEffect(() => {
    if (disabled) player.current?.pause()
  }, [disabled])
  async function apply() {
    if (locked) return
    player.current?.pause()
    wait(true)
    warn(false)
    loading(true)
    const c = (controller.current = new AbortController())
    try {
      const f = await libraryFile(track, c.signal)
      await choose(f)
    } catch {
      warn(true)
    } finally {
      wait(false)
      loading(false)
    }
  }
  const proof = track
  return (
    <section className={s.library} data-music-library="">
      <div className={s.top}>
        <strong>
          {t('Музыка AVIRA|מוזיקה AVIRA|موسيقى AVIRA|AVIRA music')} ·{' '}
          {catalog.tracks.length}
        </strong>
        <span>CC0 1.0</span>
      </div>
      <p>
        {t(
          'Записи библиотеки можно бесплатно использовать и редактировать для рекламных роликов, сайта и соцсетей. По условиям CC0 указывать автора не требуется. На ваши файлы это разрешение не распространяется.|אפשר להשתמש בהקלטות הספרייה ולערוך אותן בחינם לפרסומות, לאתר ולרשתות חברתיות. CC0 אינו מחייב קרדיט. ההיתר אינו חל על קבצים פרטיים.|يمكن استخدام تسجيلات المكتبة وتعديلها مجانًا للإعلانات والموقع والشبكات الاجتماعية. لا يشترط CC0 ذكر المؤلف. لا يشمل ذلك ملفاتك الخاصة.|Use and edit these library recordings for free in ads, on websites and social media. CC0 requires no credit. This permission excludes your own uploads.',
        )}
      </p>
      <div className={s.fields}>
        <label>
          {t('Жанр|סגנון|النوع|Genre')}
          <select
            disabled={locked}
            value={genre}
            onChange={(e) => {
              const g = e.target.value
              selectGenre(g)
              filter('')
              pick(catalog.tracks.find((x) => !g || x.genre === g))
              warn(false)
            }}
          >
            <option value="">
              {t('Все жанры|כל הסגנונות|كل الأنواع|All genres')}
            </option>
            {Object.entries(genres)
              .filter(([k]) => catalog.tracks.some((x) => x.genre === k))
              .map(([k, v]) => (
                <option key={k} value={k}>
                  {t(v)} · {catalog.tracks.filter((x) => x.genre === k).length}
                </option>
              ))}
          </select>
        </label>
        <label>
          {t('Настроение|אווירה|المزاج|Mood')}
          <select
            disabled={locked}
            value={mood}
            onChange={(e) => {
              const m = e.target.value
              filter(m)
              pick(subset.find((x) => !m || x.mood === m))
              warn(false)
            }}
          >
            <option value="">{t('Все|הכול|الكل|All')}</option>
            {Object.entries(moods)
              .filter(([k]) => subset.some((x) => x.mood === k))
              .map(([k, v]) => (
                <option key={k} value={k}>
                  {t(v)}
                </option>
              ))}
          </select>
        </label>
        <label>
          {t('Композиция|יצירה|المقطوعة|Piece')}
          <select
            value={track.id}
            disabled={locked}
            onChange={(e) => {
              pick(tracks.find((x) => x.id === e.target.value))
              warn(false)
            }}
          >
            {tracks.map((x) => (
              <option key={x.id} value={x.id}>
                {title(x, t)} · {x.seconds} s
              </option>
            ))}
          </select>
        </label>
      </div>
      <small>
        {track.artist || 'J. S. Bach · Kimiko Ishizaka'} ·{' '}
        {t(genres[track.genre])} · {t(moods[track.mood])}
      </small>
      <audio
        ref={player}
        key={track.id}
        controls
        preload="none"
        aria-label={title(track, t)}
        src={path(track)}
        onPlay={(e) => {
          if (locked) e.currentTarget.pause()
        }}
      />
      <div className={s.actions}>
        <button
          type="button"
          className="secondary"
          disabled={locked || track === current}
          onClick={apply}
        >
          {t(
            pending
              ? 'Загрузка…|טוען…|تحميل…|Loading…'
              : 'Добавить в ролик|הוספה לסרטון|إضافة إلى الفيديو|Add to video',
          )}
        </button>
        {file && (
          <button
            type="button"
            className="link"
            disabled={locked}
            onClick={() => {
              player.current?.pause()
              choose(null)
            }}
          >
            {t(
              automatic
                ? 'Автоматический выбор · CC0|בחירה אוטומטית · CC0|اختيار تلقائي · CC0|Automatic selection · CC0'
                : 'Без музыки|ללא מוזיקה|بدون موسيقى|No music',
            )}
          </button>
        )}
      </div>
      {error && (
        <p role="alert">
          {t(
            'Запись не добавлена. Попробуйте ещё раз.|ההקלטה לא נוספה. נסו שוב.|لم تتم الإضافة. أعد المحاولة.|Could not add recording. Try again.',
          )}
        </p>
      )}
      <strong role="status">
        {current
          ? '✓ ' +
            t('В ролике|בסרטון|في الفيديو|In video') +
            ' · ' +
            title(current, t) +
            ' · CC0'
          : file
            ? t(
                'Ваш файл · проверьте права|קובץ פרטי · בדקו זכויות|ملف خاص · تحقق من الحقوق|Your file · verify rights',
              )
            : t(
                automatic
                  ? 'Автоматический выбор · CC0|בחירה אוטומטית · CC0|اختيار تلقائي · CC0|Automatic selection · CC0'
                  : 'Без музыки|ללא מוזיקה|بدون موسيقى|No music',
              )}
      </strong>
      <details key={'rights-' + proof.id}>
        <summary>
          {t('Источник и права|מקור וזכויות|المصدر والحقوق|Source and rights')}{' '}
          · {title(proof, t)}
        </summary>
        <p>
          {proof.artist || catalog.composer + ' · ' + catalog.performer} ·{' '}
          {catalog.retrieved}
        </p>
        <a
          href={proof.mirror || catalog.albums[proof.id[0]].rights}
          target="_blank"
          rel="noreferrer"
        >
          {proof.album || catalog.albums[proof.id[0]]?.name || 'CC0'}
        </a>{' '}
        ·{' '}
        <a href={catalog.license} target="_blank" rel="noreferrer">
          CC0 1.0
        </a>{' '}
        ·{' '}
        <a href={proof.source} target="_blank" rel="noreferrer">
          {t('Исходная запись|הקלטת מקור|التسجيل الأصلي|Original recording')}
        </a>
        <p>
          {t(
            'Автоматические претензии платформ возможны. Сохраните ссылку на источник и условия CC0.|מערכות זיהוי עשויות לטעות. שמרו את המקור ותנאי CC0.|قد تظهر مطالبات آلية. احتفظ برابط المصدر وشروط CC0.|Automated claims can occur. Keep the source link and CC0 terms.',
          )}
        </p>
      </details>
    </section>
  )
}
