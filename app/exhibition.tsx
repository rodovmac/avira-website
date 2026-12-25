'use client'

import { ArrowLeft, ArrowRight } from 'lucide-react'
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
  onInspect: (index: number) => void
  onBrowse: () => void
}

export const exhibitionLabel = 'Прогулка по галерее|סיור בגלריה|جولة في المعرض|Gallery walk'

const previous = 'Предыдущая картина|היצירה הקודמת|اللوحة السابقة|Previous artwork'
const next = 'Следующая картина|היצירה הבאה|اللوحة التالية|Next artwork'

export function Exhibition({ artworks, translate: t, onInspect, onBrowse }: Props) {
  const [index, setIndex] = useState(1)
  const [drag, setDrag] = useState(0)
  const gesture = useRef<{ pointer: number; x: number; moved: boolean } | null>(null)
  const skipFrameClick = useRef(false)

  function move(step: number) {
    onBrowse()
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
    <div className={styles.exhibition}>
      <div className={styles.stage} style={{ '--position': index, '--drag': `${drag}px` } as CSSProperties}>
        <div
          className={styles.viewport}
          dir="ltr"
          role="region"
          aria-label={t('Управление прогулкой|ניווט בסיור|التحكم في الجولة|Walk controls')}
          aria-describedby="gallery-help"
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
                    onInspect(position)
                  }}
                >
                  <img src={`/${art.id}.webp`} alt="" draggable={false} />
                </button>
              </div>
            ))}
          </div>
          <div className={styles.archLeft} aria-hidden="true" />
          <div className={styles.archRight} aria-hidden="true" />
        </div>
        <div className={styles.arrows} dir="ltr">
          <button type="button" aria-label={t(previous)} disabled={index === 0} onClick={() => move(-1)}>
            <ArrowLeft size={20} aria-hidden="true" />
          </button>
          <button type="button" aria-label={t(next)} disabled={index === artworks.length - 1} onClick={() => move(1)}>
            <ArrowRight size={20} aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>
  )
}
