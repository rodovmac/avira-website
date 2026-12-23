'use client'
import { useState, useEffect, useRef } from 'react'

// Downmix locally so two one-minute tracks fit the 6 MiB upload limit.
export async function renderWithAudio(options, files) {
  const data = new FormData()
  data.append('options', JSON.stringify({ ...options, op: 'render' }))
  for (const name of ['music', 'voice']) {
    const file = files[name]
    if (!file) continue
    const ctx = new OfflineAudioContext(
      1,
      22050 * Number(options.seconds),
      22050,
    )
    const source = ctx.createBufferSource()
    source.buffer = await ctx.decodeAudioData(await file.arrayBuffer())
    source.connect(ctx.destination)
    source.start()
    const mono = (await ctx.startRendering()).getChannelData(0)
    const pcm = new Int16Array(Math.min(source.buffer.length, mono.length))
    for (let i = 0; i < pcm.length; i++)
      pcm[i] = Math.round(32767 * Math.max(-1, Math.min(1, mono[i])))
    data.append(name, new Blob([pcm]), name + '.pcm')
  }
  const response = await fetch('/api/launch', {
    method: 'POST',
    headers: { 'x-avira': '1' },
    body: data,
  })
  if (!response.ok) throw Error()
  return response.json()
}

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
  files,
  change,
  x,
  set,
  t,
  busy,
  recording,
  record,
}) {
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
  function choose(name, file) {
    if (file?.size > 32 * 1024 * 1024) {
      fail(
        t(
          'Выберите файл до 32 МБ|עד 32 MB|حتى 32 MB|Choose a file up to 32 MB',
        ),
      )
      return
    }
    fail('')
    change((prev) => ({ ...prev, [name]: file }))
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
        if (chunks.length)
          choose('voice', new Blob(chunks, { type: m.mimeType }))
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
      {['music', 'voice'].map((name, i) => {
        const title = i
            ? t('Моя речь|הקול שלי|صوتي|My voice')
            : t('Музыка|מוזיקה|الموسيقى|Music'),
          key = i ? 'voiceVolume' : 'volume',
          level = x[key] ?? (i ? 1 : 0.3)
        return (
          <fieldset
            key={name}
            style={{
              minWidth: 0,
              border: '1px solid #ccc',
              borderRadius: 12,
              padding: 12,
              marginBottom: 12,
            }}
          >
            <legend>{title}</legend>
            <input
              aria-label={title}
              disabled={busy || recording}
              type="file"
              accept="audio/*"
              style={{ maxWidth: '100%' }}
              onChange={(e) => {
                if (e.target.files[0]) choose(name, e.target.files[0])
                e.target.value = ''
              }}
            />
            {i === 1 && (
              <button
                type="button"
                disabled={busy}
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
            )}
            {files[name] && (
              <>
                <p style={{ overflowWrap: 'anywhere' }}>
                  {files[name].name || title}
                </p>
                <Listen file={files[name]} level={level} />
                <button
                  type="button"
                  disabled={busy || recording}
                  onClick={() => choose(name, null)}
                >
                  {t('Убрать дорожку|הסרת רצועה|إزالة المسار|Remove track')}
                </button>
              </>
            )}
            <label>
              {title} · {Math.round(level * 100)}%
              <input
                type="range"
                min="0"
                max="1"
                step=".05"
                disabled={busy}
                value={level}
                onChange={(e) => set({ [key]: +e.target.value })}
              />
            </label>
          </fieldset>
        )
      })}
      {error && <p role="alert">{error}</p>}
    </div>
  )
}
