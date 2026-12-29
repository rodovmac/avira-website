'use client'
import { useEffect, useRef, useState } from 'react'
import s from './gallery.module.css'
function stop(session) {
  clearInterval(session.timer)
  session.stream?.getTracks().forEach((track) => track.stop())
}
export function GalleryCamera({ t, text, duration, onFile, onBusy, voice }) {
  const [speed, pace] = useState(35),
    [font, resize] = useState(28),
    [elapsed, time] = useState(null),
    [err, fail] = useState(false)
  const session = useRef(),
    monitor = useRef(),
    paper = useRef()
  useEffect(
    () => () => {
      const x = session.current
      session.current = null
      if (x) stop(x)
    },
    [],
  )
  function end(x) {
    if (session.current !== x) return
    session.current = null
    stop(x)
    onBusy(false)
    time(null)
  }
  async function begin() {
    const x = (session.current = {})
    onBusy(true)
    time(-4)
    fail(false)
    try {
      x.stream = await navigator.mediaDevices.getUserMedia({
        video: voice
          ? false
          : {
              facingMode: 'user',
              width: { ideal: 720 },
              height: { ideal: 960 },
            },
        audio: { echoCancellation: true },
      })
      if (session.current !== x) {
        stop(x)
        return
      }
      if (!voice) {
        monitor.current.srcObject = x.stream
        await monitor.current.play()
      }
      if (session.current !== x) return
      const chunks = []
      const rec = (x.rec = new MediaRecorder(
        x.stream,
        voice ? {} : { videoBitsPerSecond: 2400000 },
      ))
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data)
      }
      rec.onerror = () => {
        if (session.current === x) {
          fail(true)
          end(x)
        }
      }
      rec.onstop = () => {
        if (session.current !== x) return
        if (chunks.length) onFile(new Blob(chunks, { type: rec.mimeType }))
        else fail(true)
        end(x)
      }
      const began = performance.now()
      time(-3)
      paper.current.scrollIntoView({ block: 'center' })
      paper.current.scrollTop = 0
      x.timer = setInterval(() => {
        const sec = (performance.now() - began) / 1000 - 3
        if (sec >= 0 && !x.started) {
          x.started = true
          rec.start()
        }
        time(Math.floor(sec))
        if (sec > 0) paper.current.scrollTop = sec * speed
        if (sec >= duration) {
          clearInterval(x.timer)
          rec.stop()
        }
      }, 50)
    } catch {
      if (session.current === x) {
        fail(true)
        end(x)
      }
    }
  }
  return (
    <div className={s.camera}>
      {elapsed === null ? (
        <div className={s.controls}>
          <label>
            {t('Скорость чтения|מהירות קריאה|سرعة القراءة|Reading speed')}
            <input
              type="range"
              min="5"
              max="95"
              value={speed}
              onChange={(e) => pace(+e.target.value)}
            />
          </label>
          <label>
            {t('Шрифт|גופן|حجم الخط|Text size')} · {font}
            <input
              type="range"
              min="18"
              max="50"
              value={font}
              onChange={(e) => resize(+e.target.value)}
            />
          </label>
        </div>
      ) : null}
      <div className={s.lens} hidden={elapsed === null}>
        {!voice && <video playsInline muted ref={monitor} />}
        <div
          className={s.read}
          style={{ fontSize: font }}
          ref={paper}
          dir="auto"
        >
          {text}
        </div>
        <strong>
          {elapsed === -4
            ? '…'
            : elapsed < 0
              ? -elapsed
              : '● ' + elapsed + ' / ' + duration}
        </strong>
      </div>
      <div className={s.actions}>
        {elapsed === null ? (
          <button className="secondary" type="button" onClick={begin}>
            {t(
              voice
                ? 'Записать голос|הקלטת קול|تسجيل صوت|Record voice'
                : 'Записать с камеры|הקלטה במצלמה|تسجيل بالكاميرا|Record on camera',
            )}{' '}
            · 3…2…1
          </button>
        ) : (
          <>
            {elapsed >= 0 && (
              <button
                type="button"
                className="primary"
                onClick={() => {
                  const x = session.current
                  clearInterval(x.timer)
                  if (x.rec.state === 'recording') x.rec.stop()
                }}
              >
                {t(
                  'Завершить запись|סיום הקלטה|إنهاء التسجيل|Finish recording',
                )}
              </button>
            )}
            <button
              type="button"
              className="link"
              onClick={() => end(session.current)}
            >
              {t('Отмена|ביטול|إلغاء|Cancel')}
            </button>
          </>
        )}
      </div>
      {err && (
        <p role="alert">
          {t(
            'Проверьте доступ к камере и микрофону.|בדקו גישה למצלמה ולמיקרופון.|تحقق من إذن الكاميرا والميكروفون.|Check camera and microphone permissions.',
          )}
        </p>
      )}
    </div>
  )
}
