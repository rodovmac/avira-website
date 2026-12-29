'use client'
import { useState, useEffect, useRef } from 'react'

import { MusicLibrary } from './music-library'
import { Timeline } from './studio-timeline'
import {
  rate,
  channels,
  names,
  defaults,
  mixSamples,
} from '../lib/audio-mix.mjs'

function Listen({ file, level }) {
  const player = useRef(null)
  useEffect(() => {
    const url = URL.createObjectURL(file),
      audio = player.current
    audio.src = url
    return () => {
      audio.pause()
      URL.revokeObjectURL(url)
    }
  }, [file])
  useEffect(() => {
    player.current.volume = level
  }, [level])
  return <audio controls ref={player} style={{ width: '100%' }} />
}

export function SoundPanel({
  noVoice,
  subMode,
  controls,
  script,
  write,
  enabled,
  caption,
  files,
  change,
  x,
  set,
  t,
  busy,
  recording,
  record,
  loading,
  prepare,
}) {
  const updateScript = write
  const rec = useRef(null),
    [error, fail] = useState(''),
    [elapsed, time] = useState(0)
  const unsupported = t(
    'Не удалось записать голос. Проверьте доступ к микрофону или выберите файл.|בדקו הרשאות מיקרופון או בחרו קובץ|تحقق من إذن الميكروفون أو اختر ملفًا|Check microphone permission or select a file.',
  )
  useEffect(
    () => () => {
      rec.current?.dispose()
    },
    [],
  )
  async function choose(name, file) {
    if (!file) {
      change((prev) => ({ ...prev, [name]: null }))
      return
    }
    if (file?.size > 32 * 1024 * 1024) {
      fail(
        t(
          'Выберите файл до 32 МБ|עד 32 MB|حتى 32 MB|Choose a file up to 32 MB',
        ),
      )
      return
    }
    fail('')
    prepare(true)
    try {
      const ctx = new OfflineAudioContext(1, 60 * rate, rate)
      const source = ctx.createBufferSource()
      source.buffer = await ctx.decodeAudioData(await file.arrayBuffer())
      source.connect(ctx.destination)
      source.start()
      const samples = (await ctx.startRendering())
        .getChannelData(0)
        .slice(0, source.buffer.length)
      if (!samples.length) throw Error()
      change((prev) => ({
        ...prev,
        [name]: { file, samples, ...defaults(name) },
      }))
    } catch {
      fail(
        t(
          'Ошибка чтения. Попробуйте MP3 или WAV.|נסו MP3 או WAV|جرب MP3 أو WAV|Cannot decode. Try MP3 or WAV.',
        ),
      )
    } finally {
      prepare(false)
    }
  }
  async function start() {
    fail('')
    record(true)
    time(0)
    let stream,
      timer,
      tick,
      active = true
    function release() {
      clearTimeout(timer)
      clearInterval(tick)
      stream?.getTracks().forEach((track) => track.stop())
    }
    rec.current = {
      dispose() {
        active = false
        release()
      },
    }
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true })
      if (!active) {
        release()
        return
      }
      const m = new MediaRecorder(stream),
        chunks = []
      m.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data)
      }
      m.onstop = () => {
        release()
        if (!active) return
        record(false)
        rec.current = null
        if (chunks.length) choose('mic', new Blob(chunks, { type: m.mimeType }))
        else fail(unsupported)
      }
      m.onerror = () => {
        release()
        if (active) {
          active = false
          record(false)
          fail(unsupported)
        }
      }
      rec.current.stop = () => {
        if (m.state === 'recording') m.stop()
      }
      m.start()
      timer = setTimeout(rec.current.stop, 1000 * Number(x.seconds))
      tick = setInterval(() => time((n) => n + 1), 1000)
    } catch {
      release()
      if (active) {
        record(false)
        fail(unsupported)
      }
    }
  }
  return (
    <div>
      <p>
        {t(
          'Музыка повторяется, голос звучит один раз. Всё после выбранной длительности обрезается. До 32 МБ на файл.|המוזיקה חוזרת והקול מושמע פעם אחת. השמע נחתך בסיום הסרטון. עד 32 MB לקובץ.|تتكرر الموسيقى ويُشغل الصوت مرة واحدة حتى نهاية الفيديو. حتى 32 MB لكل ملف.|Music loops, voice plays once. Both stop at the end. Up to 32 MB per file.',
        )}
      </p>

      <label>
        {t(
          'Текст для озвучки · TXT|טקסט לקריינות · TXT|نص التعليق · TXT|Narration script · TXT',
        )}
        <input
          type="file"
          accept=".txt,text/plain"
          disabled={busy || recording || loading}
          onChange={async (e) => {
            const f = e.target.files[0]
            e.target.value = ''
            if (!f) return
            if (f.size > 40000) {
              fail(t('До 40 КБ|עד 40 KB|حتى 40 KB|Up to 40 KB'))
              return
            }
            updateScript((await f.text()).slice(0, 8000))
          }}
        />
        <textarea
          rows={5}
          dir="auto"
          style={{ width: '100%' }}
          disabled={busy || loading || recording}
          maxLength={subMode ? 1200 : 8000}
          value={script}
          onChange={(e) => updateScript(e.target.value)}
        />
      </label>
      {subMode ? (
        controls
      ) : noVoice ? null : (
        <>
          <label>
            <input
              type="checkbox"
              checked={enabled}
              disabled={busy || recording}
              onChange={(e) => {
                if (e.target.checked && !script.trim()) {
                  alert(
                    t(
                      'Загрузите TXT или вставьте текст для субтитров. Голос не расшифровывается.|העלו TXT או הדביקו טקסט לכתוביות. אין תמלול קול.|ارفع TXT أو ألصق النص. لن يُفرغ الصوت.|Upload TXT or paste text. Speech is not transcribed.',
                    ),
                  )
                  return
                }
                caption(e.target.checked)
              }}
            />
            {t(
              'Показать текст на видео по фразам · до 1200 знаков|הצגת כתוביות עד 1200 תווים|عرض النص حتى 1200 حرف|Show captions · up to 1200 characters',
            )}
          </label>
          {enabled && <p>{script.length} / 1200</p>}
          <small>
            {t(
              'Читайте текст при записи или загрузите его озвучку. Сам текст не слышен.|קראו בהקלטה או העלו קריינות. הטקסט אינו שמע.|اقرأ النص أو حمّل التعليق الصوتي.|Read while recording or upload narration. Text alone is silent.',
            )}
          </small>
        </>
      )}
      {['mic', 'narration', 'music', 'voice'].map((name) => {
        const track = files[name],
          title = t(names[name])
        return (
          <fieldset className="av-mix" key={name}>
            <legend>{title}</legend>
            {name === 'music' && (
              <>
                <MusicLibrary
                  t={t}
                  file={track?.file}
                  disabled={busy || recording || loading}
                  loading={prepare}
                  choose={(f) => choose('music', f)}
                />
                <small>
                  {t(
                    'Загрузить свою музыку|העלאת מוזיקה משלכם|رفع موسيقاك|Upload your own music',
                  )}
                </small>
              </>
            )}
            {name === 'mic' ? (
              <button
                className="primary"
                type="button"
                disabled={busy || loading}
                onClick={() => (recording ? rec.current?.stop?.() : start())}
              >
                {recording
                  ? t('Остановить|עצירה|إيقاف|Stop') +
                    ' · ' +
                    elapsed +
                    ' / ' +
                    x.seconds
                  : t('Записать голос|הקלטת קול|تسجيل الصوت|Record voice')}
              </button>
            ) : (
              <input
                aria-label={title}
                type="file"
                accept="audio/*"
                disabled={busy || recording || loading}
                onChange={(e) => {
                  if (e.target.files[0]) choose(name, e.target.files[0])
                  e.target.value = ''
                }}
              />
            )}
            {track && (
              <>
                <p>
                  {track.file.name || title} ·{' '}
                  {(track.samples.length / rate).toFixed(1)} s
                </p>
                <Listen file={track.file} level={1} />
                <button
                  type="button"
                  disabled={busy || recording || loading}
                  onClick={() => choose(name, null)}
                >
                  {t('Убрать дорожку|הסרת רצועה|إزالة المسار|Remove track')}
                </button>
              </>
            )}
          </fieldset>
        )
      })}
      {loading && <p role="status">…</p>}
      {channels.some((k) => files[k]) && (
        <Timeline
          key={x.seconds}
          files={files}
          change={change}
          t={t}
          seconds={Number(x.seconds)}
          disabled={busy || recording || loading}
        />
      )}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
