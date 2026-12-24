'use client'

import dynamic from 'next/dynamic'
import { ArrowDown, ArrowLeft, ArrowRight, Frame, Heart, Move, ScanLine } from 'lucide-react'
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Exhibition } from './exhibition'
import type { FocusRequest } from './gallery-3d-scene'
import type { GalleryArtwork } from './gallery-space'
import { interiorLabel } from './translations'
import styles from './gallery-3d.module.css'

const Scene = dynamic(() => import('./gallery-3d-scene'), { ssr: false })

const labels = {
  heading: 'Искусство для дома|אמנות לבית|فنّ لمنزلك|Art that feels like home|Мистецтво для дому',
  subheading: 'Картины израильских художников|יצירות של אמנים ישראלים|لوحات لفنانين إسرائيليين|Art by Israeli artists|Картини ізраїльських художників',
  room: 'Виртуальный выставочный зал|חלל גלריה וירטואלי|قاعة عرض افتراضية|Virtual exhibition room|Віртуальна виставкова зала',
  help: 'Клавиши WASD или стрелки · перетащите для обзора · нажмите на пол, чтобы подойти|מקשי WASD או חצים · גררו כדי להביט · לחצו על הרצפה כדי להתקרב|مفاتيح WASD أو الأسهم · اسحب للنظر · اضغط على الأرض للاقتراب|WASD or arrows · drag to look · click the floor to walk|Клавіші WASD або стрілки · перетягніть для огляду · натисніть на підлогу, щоб підійти',
  touch: 'Смахните для обзора · нажмите на пол, чтобы подойти|החליקו כדי להביט · הקישו על הרצפה כדי להתקרב|اسحب للنظر · اضغط على الأرض للاقتراب|Swipe to look · tap the floor to walk|Проведіть для огляду · торкніться підлоги, щоб підійти',
  previous: 'Предыдущая картина|היצירה הקודמת|اللوحة السابقة|Previous artwork|Попередня картина',
  next: 'Следующая картина|היצירה הבאה|اللوحة التالية|Next artwork|Наступна картина',
  details: 'О картине|על היצירה|عن اللوحة|View artwork|Про картину',
  all: 'Весь каталог|לכל היצירות|كل الأعمال|View collection|Увесь каталог',
  choose: 'Выбрать картину|בחירת יצירה|اختر لوحة|Choose an artwork|Вибрати картину',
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

export function Gallery3D({ artworks, translate: t, onOpen, onPreview, likes, onLike }: Props) {
  const [index, setIndex] = useState(1)
  const [request, setRequest] = useState<FocusRequest | null>(null)
  const [ready, setReady] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const [visible, setVisible] = useState(true)
  const [lite, setLite] = useState(false)
  const viewport = useRef<HTMLDivElement>(null)
  const work = artworks[index]
  const onReady = useCallback(() => setReady(true), [])
  const onUnavailable = useCallback(() => setUnavailable(true), [])
  useEffect(() => {
    const host = viewport.current
    if (!host) return
    const device = window.matchMedia('(pointer: coarse)')
    const update = () => setLite(device.matches)
    update()
    device.addEventListener('change', update)
    const observer = new IntersectionObserver(([entry]) => setVisible(entry.isIntersecting))
    observer.observe(host)
    return () => { observer.disconnect(); device.removeEventListener('change', update) }
  }, [])

  function focus(position: number) {
    setIndex(position)
    setRequest(previous => ({ index: position, turn: (previous?.turn ?? 0) + 1 }))
  }

  if (unavailable) return <Exhibition artworks={artworks} translate={t} onOpen={onOpen} onPreview={onPreview} />

  return <section id="exhibition" className={styles.gallery} aria-labelledby="gallery-heading">
    <div ref={viewport} role="region" aria-label={t(labels.room)} aria-describedby="gallery-help"
      className={styles.world} tabIndex={0} dir="ltr" data-ready={ready}>
      <SceneBoundary onError={onUnavailable}>
        <Scene artworks={artworks} selected={index} request={request} viewport={viewport} onSelect={focus}
          onReady={onReady} onUnavailable={onUnavailable} visible={visible} lite={lite} />
      </SceneBoundary>
    </div>
    <div className={styles.intro}>
      <h1 id="gallery-heading">{t(labels.heading)}</h1>
      <p>{t(labels.subheading)}</p>
    </div>
    <div className={styles.arrows} dir="ltr">
      <button type="button" aria-label={t(labels.previous)} onClick={() => focus(index - 1)} disabled={index === 0}>
        <ArrowLeft size={20} aria-hidden="true" />
      </button>
      <button type="button" aria-label={t(labels.next)} onClick={() => focus(index + 1)} disabled={index === artworks.length - 1}>
        <ArrowRight size={20} aria-hidden="true" />
      </button>
    </div>
    <div className={styles.lower}>
      <div className={styles.card}>
        <div className={styles.work} aria-live="polite" aria-atomic="true">
          <h2>{work.title}</h2>
          <p><bdi>{work.artist}</bdi> · {work.medium}{work.dimensions && <> · <bdi>{work.dimensions}</bdi></>}</p>
          <bdi className={styles.price}>₪{work.price.toLocaleString('en-US')}</bdi>
        </div>
        <button type="button" className={styles.heart} aria-label={t(labels.favourite)} aria-pressed={likes.includes(work.id)}
          onClick={() => onLike(work.id)}><Heart size={19} fill={likes.includes(work.id) ? 'currentColor' : 'none'} /></button>
        <div className={styles.actions}>
          <button type="button" onClick={() => onOpen(work.id)}><ScanLine size={17} aria-hidden="true" />{t(labels.details)}</button>
          {work.dimensions && <button type="button" className={styles.preview} onClick={() => onPreview(work.id)}>
            <Frame size={17} aria-hidden="true" />{t(interiorLabel)}
          </button>}
        </div>
      </div>
      <div className={styles.thumbs} role="group" aria-label={t(labels.choose)} dir="ltr">
        {artworks.map((art, position) => <button type="button" key={art.id} aria-label={art.title}
          aria-pressed={position === index} onClick={() => focus(position)}>
          <img src={`/${art.id}.webp`} width={38} height={38} alt="" draggable={false} />
        </button>)}
      </div>
      <div className={styles.base}>
        <span id="gallery-help" className={styles.help}><Move size={16} aria-hidden="true" />{t(lite ? labels.touch : labels.help)}</span>
        <a href="#catalog">{t(labels.all)}<ArrowDown size={17} aria-hidden="true" /></a>
      </div>
    </div>
  </section>
}
