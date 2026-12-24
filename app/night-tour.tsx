'use client'
import { useEffect, useRef, useState, type ComponentProps } from 'react'
import {
  ArrowLeft,
  ArrowRight,
  ArrowDown,
  X,
  Sun,
  Play,
  Pause,
  Moon,
  Heart,
} from 'lucide-react'
import { Gallery3D } from './gallery-3d'
import { buildHall } from './night-hall'
import { interiorLabel } from './translations'
import styles from './night-tour.module.css'

type Props = ComponentProps<typeof Gallery3D>
export function NightTour(props: Props) {
  const { translate: t, artworks, onOpen, onPreview, likes, onLike } = props
  const [playing, play] = useState(true)
  const [day, light] = useState(false),
    [page, go] = useState(0),
    [focus, select] = useState<number | null>(null)
  const canvas = useRef<HTMLCanvasElement>(null),
    hall = useRef<ReturnType<typeof buildHall> | null>(null)
  const ids = artworks.map((a) => a.id).join(',')
  const art = focus === null ? null : artworks[focus]
  const darkLabel = t(
    'Ночная галерея|גלריית לילה|المعرض الليلي|Night gallery|Нічна галерея',
  )
  const catalog = t('Каталог|קטלוג|الكتالوج|Catalogue|Каталог')
  const back = t(
    'Вернуться в зал|חזרה לאולם|العودة للقاعة|Back to hall|До зали',
  )
  const prev = t('Назад|הקודם|السابق|Previous|Назад'),
    next = t('Далее|הבא|التالي|Next|Далі')
  const captions = [
    'В свете луны|לאור הירח|في ضوء القمر|In the moonlight|У місячному сяйві',
    'Цвет и форма|צבע וצורה|لون وشكل|Colour and form|Колір і форма',
    'Наедине с морем|מול הים|أمام البحر|Facing the sea|Наодинці з морем',
    'Время тишины|רגע של שקט|لحظة هدوء|A quiet moment|Час тиші',
    'За аркой|מעבר לקשת|خلف القوس|Beyond the arch|За аркою',
  ]
  const manual = useRef(false)
  function move(n: number) {
    manual.current = true
    play(false)
    go((p) => Math.max(0, Math.min(4, p + n)))
  }
  useEffect(() => {
    if (day || !canvas.current) return
    const room = buildHall(
      canvas.current,
      ids.split(',').map(Number),
      move,
      (i) => {
        play(false)
        select(i)
      },
      go,
    )
    hall.current = room
    const initial = requestAnimationFrame(() => {
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) play(false)
    })
    return () => {
      cancelAnimationFrame(initial)
      room.dispose()
      hall.current = null
    }
  }, [day, ids])
  useEffect(() => {
    hall.current?.play(playing && focus === null)
  }, [playing, focus, day])
  useEffect(() => {
    if (manual.current && !playing && focus === null) {
      hall.current?.move(page)
      manual.current = false
    }
  }, [page, playing, focus, day])
  function shift(n: number) {
    if (focus === null) move(n)
    else select((focus + n + artworks.length) % artworks.length)
  }
  if (day)
    return (
      <>
        <button
          type="button"
          className={styles.switcher}
          onClick={() => light(false)}
        >
          <Moon size={16} />
          {darkLabel}
        </button>
        <Gallery3D {...props} />
      </>
    )
  return (
    <section
      id="exhibition"
      className={styles.night}
      aria-label={darkLabel}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === 'Escape') select(null)
        if (
          ['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(e.key)
        ) {
          e.preventDefault()
          shift(['ArrowRight', 'ArrowDown'].includes(e.key) ? 1 : -1)
        }
      }}
    >
      <canvas ref={canvas} className={styles.hall} aria-hidden="true" />
      <div className={styles.shade} />
      <div className={styles.bar}>
        {art ? (
          <button onClick={() => select(null)}>
            <X size={17} />
            {back}
          </button>
        ) : (
          <button onClick={() => light(true)}>
            <Sun size={16} />
            {t('Дневной зал|אולם יום|قاعة النهار|Day gallery|Денна зала')}
          </button>
        )}
        {!art && (
          <button
            onClick={() => play(!playing)}
            aria-label={
              playing
                ? t('Пауза|השהיה|إيقاف مؤقت|Pause|Пауза')
                : t(
                    'Продолжить прогулку|המשך סיור|متابعة|Resume tour|Продовжити',
                  )
            }
          >
            {playing ? <Pause size={17} /> : <Play size={17} />}
          </button>
        )}
        <a href="#catalog">
          {catalog}
          <ArrowDown size={16} />
        </a>
      </div>
      {art && (
        <div className={styles.zoom} key={art.id}>
          <button onClick={() => onOpen(art.id)}>
            <img src={'/' + art.id + '.webp'} alt={art.title} />
          </button>
        </div>
      )}
      <div className={styles.bottom}>
        <div className={styles.controls} dir="ltr">
          <button
            aria-label={prev}
            disabled={!art && page === 0}
            onClick={() => shift(-1)}
          >
            <ArrowLeft />
          </button>
          <div
            className={styles.text}
            key={art ? 'a' + art.id : page}
            aria-live="polite"
          >
            {art ? (
              <div className={styles.artist} dir="auto">
                {t('Автор|יצירה מאת|الفنان|Artist')} — <bdi>{art.artist}</bdi>
              </div>
            ) : (
              <small>AVIRA / {String(page + 1).padStart(2, '0')} — 05</small>
            )}
            <h1 dir="auto">{art ? art.title : t(captions[page])}</h1>
            {art && (
              <span dir="auto">
                {art.medium} · {art.dimensions} · ₪
                {art.price.toLocaleString('en-US')}
              </span>
            )}
          </div>
          <button
            aria-label={next}
            disabled={!art && page === 4}
            onClick={() => shift(1)}
          >
            <ArrowRight />
          </button>
        </div>
        {art ? (
          <div className={styles.options}>
            <button onClick={() => onOpen(art.id)}>
              {t('О картине|על היצירה|عن اللوحة|View artwork|Про картину')}
            </button>
            {art.dimensions && (
              <button onClick={() => onPreview(art.id)}>
                {t(interiorLabel)}
              </button>
            )}
            <button
              aria-pressed={likes.includes(art.id)}
              aria-label={t('Избранное|מועדפים|المفضلة|Favourites|Обране')}
              onClick={() => onLike(art.id)}
            >
              <Heart
                size={18}
                fill={likes.includes(art.id) ? 'currentColor' : 'none'}
              />
            </button>
          </div>
        ) : (
          <>
            <div className={styles.options}>
              {artworks.slice(page * 2, page * 2 + 2).map((work, i) => (
                <button key={work.id} onClick={() => select(page * 2 + i)}>
                  {work.title}
                </button>
              ))}
            </div>
            <p>
              {t(
                'Листайте зал или нажмите на картину|דפדפו או לחצו על יצירה|تصفّح أو اضغط على لوحة|Scroll through the hall or select a painting|Гортайте зал або натисніть на картину',
              )}
            </p>
          </>
        )}
      </div>
    </section>
  )
}
