'use client'
import { useRef, useState, useEffect } from 'react'
import { langs, local } from '../deploy/admin/desk-fields.mjs'
import { GalleryEditor } from './gallery-editor'
import { SlotTarget } from './video-slots'
import { MusicLibrary, selectedMusic } from './music-library'
import css from './desk.module.css'
export function DeskMovie({ t, doc, l, upload, initial, busy, batch }) {
  const [gallery, mode] = useState(true)
  const [target, destination] = useState(initial)
  const [lang, set] = useState(initial),
    [duration, time] = useState(15),
    [music, file] = useState(),
    [fetchingMusic, loadingMusic] = useState(false),
    [volume, gain] = useState(0.35),
    [fade, blend] = useState(true),
    [running, start] = useState(false),
    [error, warn] = useState(false),
    [clip, save] = useState(null),
    [rights, agree] = useState(false)
  const canvas = useRef(),
    job = useRef()
  useEffect(() => () => job.current?.(), [])
  useEffect(
    () => () => {
      if (clip) URL.revokeObjectURL(clip.url)
    },
    [clip],
  )
  async function make() {
    const el = canvas.current,
      ctx = el.getContext('2d')
    let recorder,
      stream,
      audio,
      source,
      stopped = false,
      images = [],
      timer
    function stop() {
      stopped = true
      cancelAnimationFrame(timer)
      if (recorder?.state === 'recording') recorder.stop()
      stream?.getTracks().forEach((x) => x.stop())
      images.forEach((img) => img.close())
      audio?.close().catch(() => {})
      job.current = null
    }
    job.current = stop
    start(true)
    warn(false)
    save(null)
    try {
      const ver = lang || langs[l],
        v = local(doc, ver)
      if (
        ver !== doc.src &&
        ['title', 'caption', 'technique', 'materials'].some(
          (k) => doc.v[k] && !doc.tr?.[ver]?.[k],
        )
      ) {
        start(false)
        job.current = null
        alert(
          t(
            'Сначала нажмите «Перевести сейчас» в разделе переводов.|תחילה לחצו על תרגום עכשיו.|اضغط ترجم الآن أولاً.|Click Translate now first.',
          ),
        )
        return
      }
      if (music) {
        audio = new AudioContext()
        await audio.resume()
      }
      for (const id of doc.photos) {
        const r = await fetch('/api/desk?file=' + id)
        if (!r.ok || stopped) throw Error()
        const b = await createImageBitmap(await r.blob())
        if (stopped) {
          b.close()
          return
        }
        images.push(b)
      }
      if (stopped) return
      stream = el.captureStream(25)
      if (audio) {
        const dest = audio.createMediaStreamDestination(),
          node = audio.createGain()
        source = audio.createBufferSource()
        source.buffer = await audio.decodeAudioData(await music.arrayBuffer())
        source.loop = true
        node.gain.value = volume
        source.connect(node)
        node.connect(dest)
        node.connect(audio.destination)
        stream.addTrack(dest.stream.getAudioTracks()[0])
      }
      if (stopped) return
      const mimeType = [
        'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
        'video/mp4',
        'video/webm;codecs=vp8,opus',
        'video/webm',
      ].find((x) => MediaRecorder.isTypeSupported(x))
      recorder = new MediaRecorder(stream, {
        mimeType,
        videoBitsPerSecond: 3000000,
      })
      const chunks = []
      recorder.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data)
      }
      recorder.onerror = () => {
        stop()
        warn(true)
        start(false)
      }
      recorder.onstop = () => {
        if (stopped) return
        const blob = new Blob(chunks, { type: mimeType })
        stop()
        start(false)
        if (blob.size)
          save({
            blob,
            language: ver,
            url: URL.createObjectURL(blob),
            ext: mimeType.includes('mp4') ? 'mp4' : 'webm',
          })
        else warn(true)
      }
      const lines = (v.caption || '').match(/.{1,54}(?:\s|$)|\S{1,54}/gu) || []
      function draw(i, opacity) {
        const img = images[i]
        if (!img) return
        const scale = Math.min(el.width / img.width, el.height / img.height),
          w = scale * img.width,
          h = scale * img.height
        ctx.globalAlpha = opacity
        ctx.fillStyle = '#171f1e'
        ctx.fillRect(0, 0, el.width, el.height)
        ctx.drawImage(img, (el.width - w) / 2, (el.height - h) / 2, w, h)
        ctx.globalAlpha = 1
      }
      const began = performance.now()
      function frame() {
        if (stopped) return
        const ratio = Math.min(
            0.99999,
            (performance.now() - began) / (duration * 1000),
          ),
          pos = ratio * Math.max(images.length, 1),
          i = Math.floor(pos)
        ctx.fillStyle = '#171f1e'
        ctx.fillRect(0, 0, 720, 960)
        draw(i, 1)
        if (fade && pos - i > 0.75) draw(i + 1, (pos - i - 0.75) * 4)
        ctx.direction = ['he', 'ar'].includes(ver) ? 'rtl' : 'ltr'
        ctx.textAlign = 'center'
        ctx.fillStyle = '#121918c9'
        ctx.fillRect(0, 810, 720, 150)
        ctx.fillStyle = 'white'
        ctx.font = 'bold 32px Arial'
        ctx.fillText(v.title || '', 360, 853, 678)
        ctx.font = '24px Arial'
        ctx.fillText(
          [
            v.technique,
            v.materials,
            v.height && v.width ? v.height + ' × ' + v.width : '',
          ]
            .filter(Boolean)
            .join(' · '),
          360,
          892,
          678,
        )
        ctx.fillText(
          lines[Math.floor(ratio * lines.length)] || '',
          360,
          936,
          678,
        )
        if (ratio >= 0.99999) recorder.stop()
        else timer = requestAnimationFrame(frame)
      }
      recorder.start()
      source?.start()
      frame()
    } catch {
      if (!stopped) {
        stop()
        start(false)
        warn(true)
      }
    }
  }
  return (
    <>
      {gallery ? (
        <GalleryEditor
          {...{ doc, t, initial, busy, batch }}
          slideshow={() => mode(false)}
        />
      ) : (
        <>
          <button
            type="button"
            className="secondary"
            disabled={running || busy}
            onClick={() => mode(true)}
          >
            {t(
              'Вернуться в редактор|חזרה לעורך|العودة إلى المحرر|Return to editor',
            )}
          </button>
          <details open>
            <summary>
              {t(
                'Видеоредактор · слайд-шоу|עריכת סרטון · מצגת|محرر فيديو · شرائح|Video editor · slideshow',
              )}
            </summary>
            <div className={css.box}>
              <SlotTarget
                value={target}
                onChange={destination}
                t={t}
                disabled={running || busy}
              />
              <small>
                {t(
                  'Порядок кадров соответствует фото. Добавьте заголовок, технику и текст выше. Во время записи оставьте вкладку открытой.|הסדר לפי התמונות. הוסיפו כותרת, טכניקה וטקסט למעלה. השאירו לשונית פתוחה.|ترتيب الصور كما في الأعلى. أضف العنوان والتقنية والنص واترك الصفحة مفتوحة.|Uses the photo order, title, technique and text above. Keep the tab visible during recording.',
                )}
              </small>
              <label>
                {t('Язык надписей|שפת הכיתוב|لغة النص|Overlay language')}
                <select
                  disabled={running}
                  value={lang || langs[l]}
                  onChange={(e) => set(e.target.value)}
                >
                  {langs.map((x) => (
                    <option key={x} value={x}>
                      {x.toUpperCase()}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t(
                  'Длительность, с|משך בשניות|المدة بالثواني|Duration in seconds',
                )}
                <select
                  value={duration}
                  disabled={running}
                  onChange={(e) => time(+e.target.value)}
                >
                  {[10, 15, 30, 45, 60].map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={fade}
                  onChange={(e) => blend(e.target.checked)}
                />
                {t('Плавные переходы|מעבר רך|انتقال تدريجي|Crossfade')}
              </label>
              <MusicLibrary
                t={t}
                file={music}
                disabled={running || busy}
                loading={loadingMusic}
                choose={(f) => {
                  file(f)
                  agree(false)
                  save(null)
                }}
              />
              <label>
                {t(
                  'Загрузить свою музыку|העלאת מוזיקה משלכם|رفع موسيقاك|Upload your own music',
                )}
                <input
                  type="file"
                  accept="audio/*"
                  disabled={running || busy || fetchingMusic}
                  onChange={(e) => {
                    if (!e.target.files[0]) return
                    file(e.target.files[0])
                    e.target.value = ''
                    save(null)
                    agree(false)
                  }}
                />
              </label>
              {music && (
                <>
                  <label>
                    {t('Громкость|עוצמה|الصوت|Volume')}
                    <input
                      type="range"
                      min="0"
                      max="1"
                      step=".01"
                      value={volume}
                      onChange={(e) => gain(+e.target.value)}
                    />
                  </label>
                  {!selectedMusic(music) && (
                    <label>
                      <input
                        type="checkbox"
                        checked={rights}
                        onChange={(e) => agree(e.target.checked)}
                      />
                      {t(
                        'У меня есть права на музыку|יש לי זכויות למוזיקה|لدي حقوق الموسيقى|I have music rights',
                      )}
                    </label>
                  )}
                </>
              )}
              <canvas width="720" height="960" hidden={!running} ref={canvas} />
              {running ? (
                <button
                  onClick={() => {
                    job.current?.()
                    start(false)
                  }}
                >
                  {t('Остановить|עצירה|إيقاف|Stop')}
                </button>
              ) : (
                <button
                  className="secondary"
                  disabled={
                    fetchingMusic ||
                    busy ||
                    (!!music && !selectedMusic(music) && !rights)
                  }
                  onClick={make}
                >
                  {t(
                    'Создать и просмотреть|יצירה ותצוגה|إنشاء ومعاينة|Create and preview',
                  )}
                </button>
              )}
              {error && (
                <p role="alert">
                  {t(
                    'Не удалось создать видео. Попробуйте Chrome.|נסו שוב ב-Chrome.|جرب Chrome.|Video failed. Try Chrome.',
                  )}
                </p>
              )}
              {clip && (
                <>
                  <video src={clip.url} controls playsInline />
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() => upload(clip.blob, clip.language, target)}
                  >
                    {t(
                      'Добавить ролик в карточку|הוספת סרטון לכרטיס|إضافة الفيديو للبطاقة|Attach video to card',
                    )}
                  </button>
                </>
              )}
            </div>
          </details>
        </>
      )}
    </>
  )
}
