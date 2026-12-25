'use client'

import dynamic from 'next/dynamic'
import { CircleHelp, Frame, Heart, ScanLine, X } from 'lucide-react'
import { Component, useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Exhibition } from './exhibition'
import type { GalleryArtwork } from './gallery-space'
import { interiorLabel } from './translations'
import styles from './gallery-3d.module.css'

export const WalkableScene = dynamic(() => import('./gallery-3d-scene'), { ssr: false })

const labels = {
  gallery: 'Галерея AVIRA|גלריית AVIRA|معرض AVIRA|AVIRA Gallery|Галерея AVIRA',
  room: 'Виртуальный выставочный зал|חלל גלריה וירטואלי|قاعة عرض افتراضية|Virtual exhibition room|Віртуальна виставкова зала',
  help: 'Клавиши WASD или стрелки для ходьбы. Перетащите для обзора. Нажмите на пол, чтобы подойти, или на картину, чтобы рассмотреть. Можно навести на картину центр экрана и нажать Enter.|השתמשו במקשי WASD או בחצים כדי ללכת, וגררו כדי להביט. לחצו על הרצפה כדי להתקרב או על יצירה כדי לפתוח אותה.|استخدم مفاتيح WASD أو الأسهم للمشي، واسحب للنظر. اضغط على الأرض للاقتراب أو على لوحة لفتحها.|WASD or arrows to walk, drag to look. Click the floor to approach or a painting to inspect it. You can also center a painting and press Enter.|Клавіші WASD або стрілки для ходьби. Перетягніть для огляду. Натисніть на підлогу, щоб підійти, або на картину, щоб відкрити її.',
  touch: 'Смахните для обзора. Нажмите на пол, чтобы подойти, или на картину, чтобы рассмотреть.|החליקו כדי להביט. הקישו על הרצפה כדי להתקרב או על יצירה כדי לפתוח אותה.|اسحب للنظر. اضغط على الأرض للمشي أو على لوحة لفتحها.|Swipe to look. Tap the floor to approach or a painting to inspect it.|Проведіть для огляду. Торкніться підлоги, щоб підійти, або картини, щоб відкрити її.',
  fallback: 'Перетащите зал или используйте стрелки. Нажмите на картину, чтобы открыть её.|גררו את החלל או השתמשו בחצים. לחצו על יצירה כדי לפתוח אותה.|اسحب القاعة أو استخدم الأسهم، واضغط على لوحة لفتحها.|Drag the gallery or use the arrows. Select a painting to inspect it.|Перетягніть зал або скористайтеся стрілками. Натисніть на картину, щоб відкрити її.',
  controls: 'Как двигаться|איך לנוע|طريقة التنقل|Movement controls|Як рухатися',
  close: 'Закрыть|סגירה|إغلاق|Close|Закрити',
  details: 'О картине|על היצירה|عن اللوحة|View artwork|Про картину',
  favourite: 'Избранное|מועדפים|المفضلة|Favourites|Обране',
} as const

export class SceneBoundary extends Component<{ children: ReactNode; onError: () => void }, { failed: boolean }> {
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

export function useSceneDevice() {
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
  const [help, setHelp] = useState(false)
  const [ready, setReady] = useState(false)
  const [unavailable, setUnavailable] = useState(false)
  const viewport = useRef<HTMLDivElement>(null)
  const lite = useSceneDevice()
  const work = index === null ? undefined : artworks[index]
  const closeArtwork = useCallback(() => setIndex(null), [])
  const onReady = useCallback(() => setReady(true), [])
  const onUnavailable = useCallback(() => setUnavailable(true), [])

  return <section id="exhibition" className={styles.gallery} aria-label={t(labels.gallery)} onKeyDown={event => {
    if (event.key === 'Escape') { closeArtwork(); setHelp(false) }
  }}>
    {unavailable ? <Exhibition artworks={artworks} translate={t} onInspect={setIndex} onBrowse={closeArtwork} /> : <div
      ref={viewport} role="region" aria-label={t(labels.room)} aria-describedby="gallery-help"
      className={styles.world} tabIndex={0} dir="ltr" data-ready={ready}>
      <SceneBoundary onError={onUnavailable}>
        <WalkableScene artworks={artworks} selected={index} viewport={viewport} onSelect={setIndex}
          onExplore={closeArtwork} onReady={onReady} onUnavailable={onUnavailable} visible lite={lite} />
      </SceneBoundary>
    </div>}
    <div className={styles.guide}>
      <button type="button" className={styles.round} aria-label={t(labels.controls)} aria-expanded={help}
        aria-controls="gallery-help" onClick={() => setHelp(current => !current)}><CircleHelp size={20} aria-hidden="true" /></button>
      <p id="gallery-help" className={help ? styles.help : styles.assistive}>
        {t(unavailable ? labels.fallback : lite ? labels.touch : labels.help)}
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
