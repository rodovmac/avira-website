'use client'
import { useState, useRef, useEffect, useMemo } from 'react'
import { defaults, rate, mixSamples, wav } from '../lib/audio-mix.mjs'

function collect(track, choices) {
  const mimeType = choices.find((x) => MediaRecorder.isTypeSupported(x))
  const rec = new MediaRecorder(new MediaStream([track]), {
    ...(mimeType ? { mimeType } : {}),
    ...(track.kind === 'video'
      ? { videoBitsPerSecond: 450000 }
      : { audioBitsPerSecond: 96000 }),
  })
  const chunks = []
  const data = new Promise((resolve) => {
    rec.ondataavailable = (e) => {
      if (e.data.size) chunks.push(e.data)
    }
    rec.onerror = () => resolve(null)
    rec.onstop = () => resolve(new Blob(chunks, { type: rec.mimeType }))
  })
  return { rec, data }
}
export function ArtistCamera({
  files,
  change,
  t,
  seconds,
  disabled,
  record,
  prepare,
  photo,
}) {
  const cam = files.camera,
    live = useRef(),
    session = useRef(),
    preview = useRef(),
    sound = useRef()
  const [on, setOn] = useState(false),
    [elapsed, time] = useState(0),
    [error, warn] = useState(false)
  const update = (patch) =>
    change((old) => ({
      ...old,
      camera: patch ? { ...old.camera, ...patch } : null,
    }))
  const mix = useMemo(
    () => (cam ? wav(mixSamples(files, seconds)) : null),
    [files, seconds],
  )
  useEffect(
    () => () => {
      session.current?.cancel()
    },
    [],
  )
  useEffect(() => {
    if (!cam) return
    const v = preview.current,
      a = sound.current,
      src = URL.createObjectURL(cam.video),
      audio = URL.createObjectURL(mix)
    v.src = src
    a.src = audio
    const sync = () => {
      const pos = a.currentTime - cam.start
      const visible = pos >= 0 && pos < cam.samples.length / rate
      v.style.visibility =
        visible || (a.currentTime === 0 && a.paused) ? 'visible' : 'hidden'
      if (!visible || a.paused) v.pause()
      if (!visible) {
        if (v.currentTime) v.currentTime = 0
        return
      }
      if (Math.abs(v.currentTime - pos) > 0.18 && v.readyState >= 1)
        v.currentTime = pos
      if (!a.paused && v.paused && !v.ended) v.play().catch(() => {})
    }
    for (const event of ['play', 'pause', 'seeked', 'timeupdate', 'ended'])
      a.addEventListener(event, sync)
    return () => {
      for (const event of ['play', 'pause', 'seeked', 'timeupdate', 'ended'])
        a.removeEventListener(event, sync)
      a.pause()
      v.pause()
      URL.revokeObjectURL(src)
      URL.revokeObjectURL(audio)
    }
  }, [cam, mix])
  async function start() {
    if (session.current) return
    let stream,
      video,
      voice,
      clock,
      end,
      canceled = false,
      stopping = false
    function close() {
      clearTimeout(end)
      clearInterval(clock)
      for (const item of [video, voice])
        if (item?.rec.state === 'recording') item.rec.stop()
      stream?.getTracks().forEach((track) => track.stop())
      if (live.current) live.current.srcObject = null
    }
    async function finish() {
      if (stopping || canceled) return
      stopping = true
      close()
      setOn(false)
      prepare(true)
      try {
        const [picture, audio] = await Promise.all([video.data, voice.data])
        if (!picture?.size || !audio?.size || picture.size > 16 * 1024 * 1024)
          throw Error()
        const ctx = new OfflineAudioContext(1, seconds * rate, rate)
        const decoded = await ctx.decodeAudioData(await audio.arrayBuffer())
        const samples = decoded.getChannelData(0).slice(0, seconds * rate)
        if (!samples.length) throw Error()
        if (!canceled)
          update({
            ...defaults('camera'),
            samples,
            video: picture,
            corner: 'tr',
            size: 36,
          })
      } catch {
        if (!canceled) warn(true)
      } finally {
        session.current = null
        if (!canceled) {
          record(false)
          prepare(false)
        }
      }
    }
    session.current = {
      cancel: () => {
        canceled = true
        close()
      },
      finish,
    }
    record(true)
    warn(false)
    time(0)
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: 480 },
          height: { ideal: 480 },
          frameRate: { ideal: 20, max: 24 },
        },
        audio: { echoCancellation: true },
      })
      if (canceled) {
        close()
        return
      }
      video = collect(stream.getVideoTracks()[0], [
        'video/webm;codecs=vp8',
        'video/mp4',
      ])
      voice = collect(stream.getAudioTracks()[0], [
        'audio/webm;codecs=opus',
        'audio/mp4',
      ])
      live.current.srcObject = stream
      video.rec.start()
      voice.rec.start()
      setOn(true)
      const now = Date.now()
      clock = setInterval(
        () => time(Math.floor((Date.now() - now) / 1000)),
        250,
      )
      end = setTimeout(finish, seconds * 1000)
      for (const tr of stream.getTracks()) tr.onended = finish
    } catch {
      close()
      session.current = null
      if (!canceled) {
        record(false)
        warn(true)
      }
    }
  }
  return (
    <fieldset className="av-mix">
      <legend>
        {t('Художник в кадре|האמן בתמונה|الفنان في الإطار|Artist on camera')}
      </legend>
      <small>
        {t(
          'Камера и микрофон запишут вас вместе. В микшере ниже можно выделить участок и изменить громкость голоса или музыки.|המצלמה והמיקרופון יקליטו יחד. במיקסר ניתן לשנות את עוצמת הקול והמוזיקה בקטעים נבחרים.|تسجل الكاميرا والميكروفون معاً. عدّل مستوى الصوت والموسيقى في المقاطع المحددة أدناه.|Record yourself and your voice. Select sections in the mixer below to adjust voice and music separately.',
        )}
      </small>
      <video
        autoPlay
        playsInline
        muted
        ref={live}
        style={{
          width: '100%',
          maxHeight: 300,
          display: on ? 'block' : 'none',
        }}
      />
      {on ? (
        <button
          type="button"
          className="primary"
          onClick={() => session.current?.finish()}
        >
          ■ {t('Остановить|עצירה|إيقاف|Stop')} · {elapsed} / {seconds}
        </button>
      ) : (
        <button
          type="button"
          className="primary"
          disabled={disabled}
          onClick={start}
        >
          {t(
            'Записать себя на видео|הקלטת וידאו עצמי|تسجيل فيديو لنفسي|Record myself',
          )}{' '}
          · {seconds} {t('сек.|שניות|ثانية|s')}
        </button>
      )}
      {error && (
        <p role="alert">
          {t(
            'Не удалось записать. Проверьте разрешения камеры и микрофона.|בדקו הרשאות מצלמה ומיקרופון|تحقق من إذن الكاميرا والميكروفون|Recording failed. Check camera and microphone access.',
          )}
        </p>
      )}
      {cam && (
        <fieldset
          disabled={disabled}
          style={{ minWidth: 0, border: 0, padding: 0 }}
        >
          <div
            dir="ltr"
            style={{
              position: 'relative',
              maxWidth: 480,
              margin: 'auto',
              containerType: 'size',
              aspectRatio: 'var(--ratio, 1)',
            }}
            ref={(el) => {
              if (el && el.firstChild.naturalWidth)
                el.style.setProperty(
                  '--ratio',
                  el.firstChild.naturalWidth +
                    '/' +
                    el.firstChild.naturalHeight,
                )
            }}
          >
            <img
              alt=""
              src={photo}
              style={{
                width: '100%',
                height: '100%',
                objectFit: 'contain',
                margin: 0,
              }}
              onLoad={(e) => {
                const img = e.target
                img.parentElement.style.setProperty(
                  '--ratio',
                  img.naturalWidth + '/' + img.naturalHeight,
                )
              }}
            />
            <video
              data-camera="true"
              playsInline
              muted
              ref={preview}
              style={{
                position: 'absolute',
                width: cam.size + 'cqmin',
                height: cam.size + 'cqmin',
                objectFit: 'cover',
                margin: 0,
                border: '2px solid white',
                [cam.corner.endsWith('l') ? 'left' : 'right']: '3%',
                [cam.corner.startsWith('t') ? 'top' : 'bottom']:
                  cam.corner.startsWith('t') ? '3.5%' : '16%',
              }}
            />
          </div>
          <audio
            ref={sound}
            controls
            controlsList="nodownload"
            style={{ width: '100%' }}
          />
          <label>
            {t('Угол кадра|פינה|زاوية|Corner')}
            <select
              value={cam.corner}
              onChange={(e) => update({ corner: e.target.value })}
            >
              {['tl', 'tr', 'bl', 'br'].map((v, i) => (
                <option key={v} value={v}>
                  {t(
                    [
                      'Слева вверху|שמאל למעלה|أعلى اليسار|Top left',
                      'Справа вверху|ימין למעלה|أعلى اليمين|Top right',
                      'Слева внизу|שמאל למטה|أسفل اليسار|Bottom left',
                      'Справа внизу|ימין למטה|أسفل اليمين|Bottom right',
                    ][i],
                  )}
                </option>
              ))}
            </select>
          </label>
          <label>
            {t('Размер окна|גודל החלון|حجم النافذة|Window size')} · {cam.size}%
            <input
              type="range"
              min="20"
              max="50"
              value={cam.size}
              onChange={(e) => update({ size: +e.target.value })}
            />
          </label>
          <label>
            {t('Появление, сек.|התחלה בשניות|البدء بالثواني|Start, seconds')}
            <input
              type="number"
              min="0"
              max={seconds - 0.1}
              step="0.1"
              value={cam.start}
              onChange={(e) =>
                update({
                  start: Math.max(0, Math.min(seconds - 0.1, +e.target.value)),
                })
              }
            />
          </label>
          {cam.start + cam.samples.length / rate > seconds + 0.05 && (
            <small>
              {t(
                'Конец записи будет обрезан.|סוף ההקלטה ייחתך|سيتم قص نهاية التسجيل|End of recording will be trimmed.',
              )}
            </small>
          )}
          <button type="button" onClick={() => update(null)}>
            {t(
              'Убрать запись с камеры|הסרת ההקלטה|إزالة التسجيل|Remove camera recording',
            )}
          </button>
        </fieldset>
      )}
    </fieldset>
  )
}
