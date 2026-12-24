'use client'

import { Download, Upload } from 'lucide-react'
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from 'react'
import styles from './wall-preview.module.css'

type Point = { x: number; y: number }
type Photo = { url: string; aspect: number }
type Props = {
  title: string
  image: string
  width: number
  height: number
  frame: number
  translate: (label: string) => string
}

const center = { x: 50, y: 42 }
const frameColors = ['', '#ab8055', '#25211e']
const clamp = (value: number, min = 0, max = 100) => Math.max(min, Math.min(max, value))
const labels = {
  upload: 'Загрузить фото комнаты|העלאת תמונת החדר|رفع صورة الغرفة|Upload room photo|Завантажити фото кімнати',
  demo: 'Демо-комната|חדר לדוגמה|غرفة نموذجية|Demo room|Демонстраційна кімната',
  save: 'Скачать коллаж|הורדת ההדמיה|تنزيل الصورة المركبة|Download preview|Завантажити колаж',
  size: 'Масштаб на фото|קנה מידה בתמונה|المقياس في الصورة|Preview scale|Масштаб на фото',
  reset: 'Сбросить|איפוס|إعادة ضبط|Reset|Скинути',
  known: 'Известная длина на фото, см|אורך ידוע בתמונה, ס״מ|طول معروف في الصورة، سم|Known distance in photo, cm|Відома довжина на фото, см',
  measure: 'Уточнить масштаб|דיוק קנה המידה|ضبط المقياس|Calibrate scale|Уточнити масштаб',
  points: 'Отметьте на фото начало и конец отрезка|סמנו את שני קצות הקטע בתמונה|حدد طرفي المسافة في الصورة|Tap both ends of the known distance|Позначте на фото початок і кінець відрізка',
  move: 'Перетащите картину или переместите её стрелками|גררו את היצירה או הזיזו אותה עם החצים|اسحب اللوحة أو حركها بالأسهم|Drag the artwork or move it with the arrow keys|Перетягніть картину або перемістіть її стрілками',
  local: 'Фото комнаты остаётся на вашем устройстве|תמונת החדר נשארת במכשיר שלכם|تبقى صورة الغرفة على جهازك|Your room photo stays on your device|Фото кімнати залишається на вашому пристрої',
  invalid: 'Не удалось открыть фото. Выберите JPEG, PNG или WebP.|לא ניתן לפתוח את התמונה. בחרו JPEG, PNG או WebP.|تعذر فتح الصورة. اختر JPEG أو PNG أو WebP.|Could not open the photo. Choose JPEG, PNG or WebP.|Не вдалося відкрити фото. Виберіть JPEG, PNG або WebP.',
  exportError: 'Не удалось сохранить коллаж|לא ניתן לשמור את ההדמיה|تعذر حفظ الصورة|Could not save the preview|Не вдалося зберегти колаж',
  image: 'Фото комнаты|תמונת החדר|صورة الغرفة|Room photo|Фото кімнати',
  approximate: 'Масштаб приблизительный|קנה מידה משוער|مقياس تقريبي|Approximate scale|Масштаб приблизний',
} as const

export function WallPreview({ title, image, width, height, frame, translate: t }: Props) {
  const [photo, setPhoto] = useState<Photo | null>(null)
  const [point, setPoint] = useState(center)
  const [scale, setScale] = useState(100)
  const [length, setLength] = useState('')
  const [marks, setMarks] = useState<Point[]>([])
  const [problem, setProblem] = useState('')
  const stage = useRef<HTMLDivElement>(null)
  const roomImage = useRef<HTMLImageElement>(null)
  const artImage = useRef<HTMLImageElement>(null)
  const drag = useRef<Point | null>(null)
  const loading = useRef('')
  const aspect = photo?.aspect ?? 2
  const ratio = marks.length === 2 && +length > 0
    ? Math.hypot(marks[1].x - marks[0].x, (marks[1].y - marks[0].y) / aspect) / +length
    : 0
  const artWidth = Math.min(width * (ratio || 100 / 380) * scale / 100, 91, 91 * width / (height * aspect))
  const artHeight = artWidth * height * aspect / width
  const position = {
    x: clamp(point.x, artWidth / 2, 100 - artWidth / 2),
    y: clamp(point.y, artHeight / 2, 100 - artHeight / 2),
  }
  const measuring = Boolean(photo && +length > 0 && marks.length < 2)

  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url) }, [photo])
  useEffect(() => () => { if (loading.current) URL.revokeObjectURL(loading.current); loading.current = '' }, [])

  function reset() {
    setPoint(center)
    setScale(100)
    setLength('')
    setMarks([])
    setProblem('')
  }

  async function load(file: File) {
    if (loading.current) URL.revokeObjectURL(loading.current)
    const url = URL.createObjectURL(file)
    loading.current = url
    const picture = new Image()
    picture.src = url
    try {
      await picture.decode()
      if (loading.current !== url) return
      if (!picture.naturalWidth || !picture.naturalHeight) throw new Error('Invalid room photo')
      loading.current = ''
      reset()
      setPhoto({ url, aspect: picture.naturalWidth / picture.naturalHeight })
    } catch {
      URL.revokeObjectURL(url)
      if (loading.current === url) {
        loading.current = ''
        setProblem(labels.invalid)
      }
    }
  }

  function coordinates(event: PointerEvent): Point {
    const rect = stage.current!.getBoundingClientRect()
    return { x: clamp((event.clientX - rect.left) * 100 / rect.width), y: clamp((event.clientY - rect.top) * 100 / rect.height) }
  }

  async function download() {
    const background = roomImage.current, artwork = artImage.current
    if (!background || !artwork) return
    try {
      if (!background.complete || !artwork.complete) await Promise.all([background.decode(), artwork.decode()])
      if (!background.naturalWidth || !artwork.naturalWidth) throw new Error('Image unavailable')
      const factor = Math.min(1, 2400 / Math.max(background.naturalHeight, background.naturalWidth))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.round(background.naturalWidth * factor))
      canvas.height = Math.max(1, Math.round(background.naturalHeight * factor))
      const context = canvas.getContext('2d')
      if (!context) throw new Error('Canvas unavailable')
      context.drawImage(background, 0, 0, canvas.width, canvas.height)
      const overlayWidth = canvas.width * artWidth / 100, overlayHeight = canvas.height * artHeight / 100
      const x = canvas.width * position.x / 100 - overlayWidth / 2
      const y = canvas.height * position.y / 100 - overlayHeight / 2
      const border = frame ? Math.min(overlayWidth, overlayHeight) * 0.05 : 0
      context.shadowColor = '#2c1b1160'
      context.shadowBlur = canvas.width * 0.008
      context.shadowOffsetY = canvas.height * 0.006
      if (border) {
        context.fillStyle = frameColors[frame]
        context.fillRect(x, y, overlayWidth, overlayHeight)
        context.shadowColor = 'transparent'
      }
      context.drawImage(artwork, x + border, y + border, overlayWidth - 2 * border, overlayHeight - 2 * border)
      const link = document.createElement('a')
      link.href = canvas.toDataURL('image/png')
      link.download = 'avira-interior.png'
      link.hidden = true
      stage.current?.appendChild(link)
      link.click()
      link.remove()
    } catch { setProblem(labels.exportError) }
  }

  return <div className={styles.editor}>
    <div className={styles.imageArea}>
      <div ref={stage} dir="ltr" className={`${styles.stage} ${photo ? styles.photo : 'preview-demo'}`}
        style={{ '--ratio': aspect } as CSSProperties}
        onPointerDown={event => {
          if (event.button !== 0 || !event.isPrimary) return
          if (measuring) setMarks(previous => [...previous, coordinates(event)].slice(0, 2))
          else setPoint(coordinates(event))
        }}
      >
        {photo ? <img className={styles.room} ref={roomImage} src={photo.url} alt={t(labels.image)} draggable={false} />
          : <div className="preview-furniture" aria-hidden="true"><img src="/room.webp" alt="" draggable={false} /></div>}
        <button type="button" className={styles.art} aria-label={`${title}. ${t(labels.move)}`}
          style={{
            width: `${artWidth}%`, height: photo ? `${artHeight}%` : 'auto', aspectRatio: width / height,
            left: `${position.x}%`, top: `${position.y}%`,
            '--frame': frameColors[frame] || 'transparent', '--border': frame ? 'clamp(2px, .55vw, 8px)' : '0px',
          } as CSSProperties}
          onPointerDown={event => {
            if (measuring || event.button !== 0 || !event.isPrimary) return
            event.stopPropagation()
            const p = coordinates(event)
            drag.current = { x: position.x - p.x, y: position.y - p.y }
            event.currentTarget.setPointerCapture(event.pointerId)
          }}
          onPointerMove={event => {
            if (!drag.current || !event.currentTarget.hasPointerCapture(event.pointerId)) return
            const p = coordinates(event)
            setPoint({ x: p.x + drag.current.x, y: p.y + drag.current.y })
          }}
          onLostPointerCapture={() => { drag.current = null }}
          onKeyDown={event => {
            const direction = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[event.key]
            if (!direction || measuring) return
            event.preventDefault()
            const step = event.shiftKey ? 4 : 1
            setPoint({ x: clamp(position.x + direction[0] * step), y: clamp(position.y + direction[1] * step) })
          }}
        >
          <img ref={artImage} src={image} alt="" draggable={false} />
        </button>
        {marks.map((mark, i) => <i key={i} className={styles.mark} style={{ left: `${mark.x}%`, top: `${mark.y}%` }} aria-hidden="true" />)}
      </div>
    </div>
    <div className={styles.tools}>
      <div className={styles.buttons}>
        <label className="room-upload secondary"><Upload size={17} aria-hidden="true" />{t(labels.upload)}
          <input type="file" accept="image/*" aria-label={t(labels.upload)} onChange={event => {
            const file = event.target.files?.[0]
            if (file) void load(file)
            event.target.value = ''
          }} />
        </label>
        {photo && <button type="button" className="secondary" onClick={download}><Download size={17} aria-hidden="true" />{t(labels.save)}</button>}
        {photo && <button type="button" onClick={() => {
          if (loading.current) URL.revokeObjectURL(loading.current)
          loading.current = ''
          setPhoto(null)
          reset()
        }}>{t(labels.demo)}</button>}
        <button type="button" onClick={reset}>{t(labels.reset)}</button>
      </div>
      <label className={styles.scale}>
        <span>{t(labels.size)} <bdi>{scale}%</bdi></span>
        <input type="range" min="35" max="220" value={scale} onChange={event => setScale(+event.target.value)} />
      </label>
      {photo && <details>
        <summary>{t(labels.measure)}</summary>
        <label className={styles.measure}>{t(labels.known)}
          <input type="number" min="1" max="2000" value={length} onChange={event => { setLength(event.target.value); setMarks([]) }} />
        </label>
        {measuring && <small role="status">{t(labels.points)}</small>}
      </details>}
      <small>{t(ratio ? labels.move : labels.approximate)} · {t(labels.local)}</small>
      {problem && <small role="alert">{t(problem)}</small>}
    </div>
  </div>
}
