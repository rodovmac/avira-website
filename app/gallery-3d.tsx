'use client'

import dynamic from 'next/dynamic'
import { ChevronLeft, ChevronRight, CircleHelp, Frame, Heart, ScanLine, X } from 'lucide-react'
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Exhibition } from './exhibition'
import type { GalleryArtwork } from './gallery-space'
import { interiorLabel } from './translations'
import styles from './gallery-3d.module.css'

const WalkableScene = dynamic(() => import('./gallery-3d-scene'), { ssr: false })

const labels = {
  gallery: 'Галерея AVIRA|גלריית AVIRA|معرض AVIRA|AVIRA Gallery|Галерея AVIRA',
  room: 'Виртуальный выставочный зал|חלל גלריה וירטואלי|قاعة عرض افتراضية|Virtual exhibition room|Віртуальна виставкова зала',
  help: 'Переключайте картины стрелками. Нажмите на картину или клавишу Enter, чтобы открыть карточку.|עברו בין היצירות בעזרת החצים. לחצו על יצירה או על Enter כדי לפתוח את פרטיה.|تنقّل بين اللوحات باستخدام الأسهم. اضغط على لوحة أو على Enter لعرض تفاصيلها.|Use the arrows to move between paintings. Select a painting or press Enter to view its details.|Перемикайте картини стрілками. Натисніть на картину або клавішу Enter, щоб відкрити картку.',
  previous: 'Предыдущая картина|היצירה הקודמת|اللوحة السابقة|Previous painting|Попередня картина',
  next: 'Следующая картина|היצירה הבאה|اللوحة التالية|Next painting|Наступна картина',
  fallback: 'Перетащите зал или используйте стрелки. Нажмите на картину, чтобы открыть её.|גררו את החלל או השתמשו בחצים. לחצו על יצירה כדי לפתוח אותה.|اسحب القاعة أو استخدم الأسهم، واضغط على لوحة لفتحها.|Drag the gallery or use the arrows. Select a painting to inspect it.|Перетягніть зал або скористайтеся стрілками. Натисніть на картину, щоб відкрити її.',
  controls: 'Как двигаться|איך לנוע|طريقة التنقل|Movement controls|Як рухатися',
  close: 'Закрыть|סגירה|إغلاق|Close|Закрити',
  details: 'О картине|על היצירה|عن اللوحة|View artwork|Про картину',
  favourite: 'Избранное|מועדפים|المفضلة|Favourites|Обране',
} as const

class SceneBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() { return { failed: true } }
  componentDidCatch() { this.props.onError() }
  render() { return this.state.failed ? null : this.props.children }
}

type Props = {
  artworks: GalleryArtwork[]
  translate: (label: string) => string
  onOpen: (id: number) => void
  onPreview: (id: number) => void
  likes: number[]
  onLike: (id: number) => void
}

function useSceneDevice() {
  const [lite, setLite] = useState(false)
  useEffect(() => {
    const device = window.matchMedia('(pointer: coarse)')
    const update = () => setLite(device.matches)
    update()
    device.addEventListener('change', update)
    return () => device.removeEventListener('change', update)
  }, [])
  return lite
}

export function Gallery3D({ artworks, translate: t, onOpen, onPreview, likes, onLike }: Props) {
  const [index, setIndex] = useState<number | null>(null)
  const [stop, setStop] = useState<number | null>(null)
  const [help, setHelp] = useState(false)
  const [ready, setReady] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const viewport = useRef<HTMLDivElement>(null)
  const lite = useSceneDevice()
  const work = index === null ? undefined : artworks[index]
  const closeArtwork = useCallback(() => setIndex(null), [])
  const onReady = useCallback(() => setReady(true), [])
  const onUnavailable = useCallback(() => setUnavailable(true), [])
  const inspect = useCallback((next: number) => {
    setStop(next)
    setIndex(next)
  }, [])

  useEffect(() => {
    const room = viewport.current
    if (!room || !ready || unavailable || stop !== null || !artworks.length ||
        window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
    let timer: number | undefined
    const observer = new IntersectionObserver(([entry]) => {
      window.clearTimeout(timer)
      if (entry.intersectionRatio >= .48) {
        timer = window.setTimeout(() => setStop(current => current ?? 0), 2000)
      }
    }, { threshold: .48 })
    observer.observe(room)
    return () => {
      observer.disconnect()
      window.clearTimeout(timer)
    }
  }, [artworks.length, ready, stop, unavailable])

  function step(direction: number) {
    const next = (stop ?? -1) + direction
    if (next < 0 || next >= artworks.length) return
    closeArtwork()
    setStop(next)
  }

  return <section className={styles.gallery} aria-label={t(labels.gallery)} onKeyDown={event => {
    if (event.key === 'Escape') { closeArtwork(); setHelp(false) }
    if (!unavailable && (event.key === 'ArrowLeft' || event.key === 'ArrowRight') &&
        !event.altKey && !event.ctrlKey && !event.metaKey) {
      event.preventDefault()
      step(event.key === 'ArrowLeft' ? -1 : 1)
    }
  }}>
    {unavailable ? <Exhibition artworks={artworks} translate={t} onInspect={setIndex} onBrowse={closeArtwork} /> : <div
      ref={viewport} role="region" aria-label={t(labels.room)} aria-describedby="gallery-help"
      className={styles.world} tabIndex={0} dir="ltr" data-ready={ready}>
      <SceneBoundary onError={onUnavailable}>
        <WalkableScene artworks={artworks} selected={index} tourStop={stop} viewport={viewport} onSelect={inspect}
          onReady={onReady} onUnavailable={onUnavailable} visible lite={lite} />
      </SceneBoundary>
    </div>}
    {!unavailable && ready && artworks.length > 1 && <div className={styles.tour} dir="ltr">
      <button type="button" className={styles.round} aria-label={t(labels.previous)} aria-disabled={stop === null || stop === 0} onClick={() => step(-1)}>
        <ChevronLeft size={22} aria-hidden="true" />
      </button>
      <button type="button" className={styles.round} aria-label={t(labels.next)} aria-disabled={stop === artworks.length - 1} onClick={() => step(1)}>
        <ChevronRight size={22} aria-hidden="true" />
      </button>
    </div>}
    <div className={styles.guide}>
      <button type="button" className={styles.round} aria-label={t(labels.controls)} aria-expanded={help}
        aria-controls="gallery-help" onClick={() => setHelp(current => !current)}><CircleHelp size={20} aria-hidden="true" /></button>
      <p id="gallery-help" className={help ? styles.help : styles.assistive}>
        {t(unavailable ? labels.fallback : labels.help)}
      </p>
    </div>
    {work && <aside className={styles.card} aria-label={work.title}>
      <div className={styles.work} aria-live="polite" aria-atomic="true">
        <h2>{work.title}</h2>
        <p><bdi>{work.artist}</bdi> · {work.medium}{work.dimensions && <> · <bdi>{work.dimensions}</bdi></>}</p>
        <bdi className={styles.price}>{new Intl.NumberFormat(t('ru|he|ar|en|uk'), {
          style: 'currency', currency: 'ILS', maximumFractionDigits: 2, minimumFractionDigits: 0,
        }).format(work.price)}</bdi>
      </div>
      <button type="button" className={`${styles.round} ${styles.dismiss}`} aria-label={t(labels.close)}
        onClick={closeArtwork}><X size={19} aria-hidden="true" /></button>
      <div className={styles.actions}>
        <button type="button" className={styles.round} aria-label={t(labels.favourite)} aria-pressed={likes.includes(work.id)}
          onClick={() => onLike(work.id)}><Heart size={17} fill={likes.includes(work.id) ? 'currentColor' : 'none'} /></button>
        <button type="button" onClick={() => onOpen(work.id)}><ScanLine size={17} aria-hidden="true" />{t(labels.details)}</button>
        {work.dimensions && <button type="button" className={styles.preview} onClick={() => onPreview(work.id)}>
          <Frame size={17} aria-hidden="true" />{t(interiorLabel)}
        </button>}
      </div>
    </aside>}
  </section>
}
