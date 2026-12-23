'use client'

import { ArrowDown, ArrowLeft, ArrowRight, Frame, MoveHorizontal } from 'lucide-react'
import { useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import styles from './exhibition.module.css'

type Artwork = {
  id: number
  title: string
  artist: string
  medium: string
  dimensions: string | null
  aspect: number
}

type Props = {
  artworks: Artwork[]
  translate: (label: string) => string
  onOpen: (id: number) => void
  onPreview: (id: number) => void
}

export const exhibitionLabel = 'Прогулка по галерее|סיור בגלריה|جولة في المعرض|Gallery walk'

const previous = 'Предыдущая картина|היצירה הקודמת|اللوحة السابقة|Previous artwork'
const next = 'Следующая картина|היצירה הבאה|اللوحة التالية|Next artwork'
const details = 'О картине|על היצירה|عن اللوحة|View artwork'
const preview = 'Увидеть в интерьере|תצוגה על הקיר|جرّبها على الجدار|View in your interior'
const controls = 'Перетащите зал или используйте стрелки|גררו את הגלריה או השתמשו בחיצים|اسحب المعرض أو استخدم الأسهم|Drag the gallery or use the arrows'

export function Exhibition({ artworks, translate: t, onOpen, onPreview }: Props) {
  const [index, setIndex] = useState(1)
  const [drag, setDrag] = useState(0)
  const gesture = useRef<{ pointer: number; x: number; moved: boolean } | null>(null)
  const skipFrameClick = useRef(false)
  const work = artworks[index]

  function move(step: number) {
    setIndex(current => Math.max(0, Math.min(artworks.length - 1, current + step)))
  }

  function startDrag(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return
    skipFrameClick.current = false
    gesture.current = { pointer: event.pointerId, x: event.clientX, moved: false }
  }

  function dragAcross(event: PointerEvent<HTMLDivElement>) {
    const start = gesture.current
    if (!start || start.pointer !== event.pointerId) return
    const delta = event.clientX - start.x
    if (!start.moved && Math.abs(delta) < 10) return
    if (!start.moved) event.currentTarget.setPointerCapture(event.pointerId)
    start.moved = true
    setDrag(Math.max(-95, Math.min(95, delta * 0.65)))
  }

  function finishDrag(event: PointerEvent<HTMLDivElement>, cancelled = false) {
    const start = gesture.current
    if (!start || start.pointer !== event.pointerId) return
    gesture.current = null
    setDrag(0)
    if (!start.moved) return
    skipFrameClick.current = true
    const delta = event.clientX - start.x
    if (!cancelled && Math.abs(delta) >= 38) move(delta < 0 ? 1 : -1)
  }

  return (
    <section id="exhibition" className={styles.exhibition} aria-labelledby="exhibition-title">
      <div className={styles.stage} style={{ '--position': index, '--drag': `${drag}px` } as CSSProperties}>
        <div
          className={styles.viewport}
          dir="ltr"
          role="region"
          aria-label={t('Управление прогулкой|ניווט בסיור|التحكم في الجولة|Walk controls')}
          aria-describedby="exhibition-controls"
          tabIndex={0}
          onPointerDown={startDrag}
          onPointerMove={dragAcross}
          onPointerUp={event => finishDrag(event)}
          onPointerCancel={event => finishDrag(event, true)}
          onLostPointerCapture={event => finishDrag(event, true)}
          onPointerLeave={event => { if (!gesture.current?.moved) finishDrag(event, true) }}
          onKeyDown={event => {
            if (event.altKey || event.ctrlKey || event.metaKey) return
            if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
              event.preventDefault()
              event.currentTarget.focus({ preventScroll: true })
              move(event.key === 'ArrowLeft' ? -1 : 1)
            }
          }}
        >
          <div className={styles.camera} data-dragging={drag !== 0}>
            <div className={styles.wall} aria-hidden="true" />
            <div className={styles.floor} aria-hidden="true" />
            <div className={styles.ceiling} aria-hidden="true" />
            {artworks.map((art, position) => (
              <div className={styles.bay} key={art.id} style={{ '--bay': position } as CSSProperties}>
                <button
                  type="button"
                  className={styles.painting}
                  style={{ '--aspect': art.aspect } as CSSProperties}
                  tabIndex={position === index ? 0 : -1}
                  aria-label={`${art.title} · ${art.artist}`}
                  aria-current={position === index ? 'true' : undefined}
                  onClick={event => {
                    if (event.detail !== 0 && skipFrameClick.current) return
                    setIndex(position)
                    onOpen(art.id)
                  }}
                >
                  <img src={`/${art.id}.webp`} alt="" draggable={false} />
                </button>
                <div className={styles.wallLabel} aria-hidden="true">
                  <span dir="auto">{art.title}</span>
                  <small dir="auto">{art.medium}{art.dimensions && <> · <bdi>{art.dimensions}</bdi></>}</small>
                </div>
              </div>
            ))}
          </div>
          <div className={styles.archLeft} aria-hidden="true" />
          <div className={styles.archRight} aria-hidden="true" />
        </div>
        <div className={styles.sign}>
          <h1 id="exhibition-title">{t('Искусство для дома|אמנות לבית|فنّ لمنزلك|Art that feels like home')}</h1>
          <span>{t('Картины израильских художников|יצירות של אמנים ישראלים|لوحات لفنانين إسرائيليين|Art by Israeli artists')}</span>
        </div>
        <a className={styles.catalogLink} href="#catalog">
          {t('Весь каталог|לכל היצירות|كل الأعمال|View collection')}
          <ArrowDown size={15} aria-hidden="true" />
        </a>
        <div className={styles.arrows} dir="ltr">
          <button type="button" aria-label={t(previous)} disabled={index === 0} onClick={() => move(-1)}>
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
          <button type="button" aria-label={t(next)} disabled={index === artworks.length - 1} onClick={() => move(1)}>
            <ArrowRight size={20} aria-hidden="true" />
          </button>
        </div>
        <span id="exhibition-controls" className={styles.hint}>
          <MoveHorizontal size={16} aria-hidden="true" />{t(controls)}
        </span>
      <div className={styles.plinth}>
        <div className={styles.work} aria-live="polite" aria-atomic="true">
          <h2>{work.title}</h2>
          <p><bdi>{work.artist}</bdi> · {work.medium}{work.dimensions && <> · <bdi>{work.dimensions}</bdi></>}</p>
        </div>
        <div className={styles.actions}>
          <button type="button" className={styles.details} onClick={() => onOpen(work.id)}>{t(details)}</button>
          {work.dimensions && (
            <button type="button" className={styles.preview} onClick={() => onPreview(work.id)}>
              <Frame size={17} aria-hidden="true" />{t(preview)}
            </button>
          )}
        </div>
      </div>
      <div className={styles.filmstrip} role="group" aria-label={t('Выбрать картину|בחירת יצירה|اختر لوحة|Choose an artwork')} dir="ltr">
        {artworks.map((art, position) => (
          <button type="button" key={art.id} aria-label={art.title} aria-pressed={position === index} onClick={() => setIndex(position)}>
            <img src={`/${art.id}.webp`} alt="" width={40} height={40} draggable={false} />
          </button>
        ))}
      </div>
      </div>
    </section>
  )
}
