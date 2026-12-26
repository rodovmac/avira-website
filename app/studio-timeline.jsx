'use client'
import { useState, useRef, useEffect, useMemo } from 'react'
import { channels, names, mixSamples, rate, wav } from '../lib/audio-mix.mjs'

function Wave({ track, channel, seconds, range, select, active, label }) {
  const anchor = useRef(null)
  const bars = useMemo(() => {
    const samples = track.samples,
      out = []
    for (let b = 0; b < 160; b++) {
      let peak = 0
      for (let i = 0; i < 32; i++) {
        const n = Math.floor(
          (((b + i / 32) * seconds) / 160 - track.start) * rate,
        )
        if (n >= 0)
          peak = Math.max(
            peak,
            Math.abs(
              samples[channel === 'music' ? n % samples.length : n] || 0,
            ),
          )
      }
      out.push(Math.min(23, peak * 60))
    }
    return out
  }, [track.samples, track.start, seconds, channel])
  function position(e) {
    const rect = e.currentTarget.getBoundingClientRect()
    return (
      Math.round(
        10 *
          seconds *
          Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width)),
      ) / 10
    )
  }
  function move(e) {
    if (anchor.current === null) return
    const a = anchor.current,
      b = position(e)
    if (a !== b) select(channel, [Math.min(a, b), Math.max(a, b)])
  }
  return (
    <button
      type="button"
      aria-pressed={active}
      className="av-wave"
      onClick={() => select(channel)}
    >
      <span>
        {label} · {Math.round(track.gain * 100)}%
      </span>
      <svg
        viewBox="0 0 480 50"
        preserveAspectRatio="none"
        style={{
          width: '100%',
          height: 50,
          display: 'block',
          touchAction: 'none',
          cursor: 'crosshair',
        }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          anchor.current = position(e)
          select(channel)
        }}
        onPointerMove={move}
        onPointerUp={(e) => {
          move(e)
          anchor.current = null
        }}
        onPointerCancel={() => {
          anchor.current = null
        }}
      >
        {bars.map((h, i) => (
          <rect
            key={i}
            x={3 * i}
            width="2"
            y={25 - h}
            height={2 * h}
            fill="#24675f"
          />
        ))}
        {track.regions.map(({ from, to, gain }, i) => (
          <rect
            key={i}
            x={(480 * from) / seconds}
            width={(480 * (to - from)) / seconds}
            height="50"
            fill={gain > track.gain ? '#269882' : '#bd5a28'}
            opacity=".27"
          />
        ))}
        {active && (
          <rect
            x={(480 * range[0]) / seconds}
            width={(480 * (range[1] - range[0])) / seconds}
            height="50"
            stroke="#98511f"
            strokeWidth="2"
            fill="#ffbb42"
            fillOpacity=".35"
          />
        )}
      </svg>
    </button>
  )
}
export function Timeline({ files, change, t, seconds, disabled }) {
  const [playing, setPlaying] = useState(false)
  const [key, K] = useState('music'),
    [range, R] = useState([0, Math.min(seconds, 5)]),
    [gain, G] = useState(0.2)
  const list = channels.filter((k) => files[k])
  const selected = list.includes(key) ? key : list[0],
    track = files[selected]
  const ref = useRef(null)
  const audio = useMemo(
    () => (list.length ? wav(mixSamples(files, seconds)) : null),
    [files, seconds, list.length],
  )
  useEffect(() => {
    if (!audio) return
    const url = URL.createObjectURL(audio),
      player = ref.current
    player.src = url
    return () => {
      player.pause()
      URL.revokeObjectURL(url)
    }
  }, [audio])
  if (!track) return null
  const [from, to] = range
  function update(value) {
    change((old) => ({ ...old, [selected]: { ...old[selected], ...value } }))
  }
  return (
    <fieldset className="av-mix" disabled={disabled}>
      <legend>{t('Микшер|מיקסר|المازج|Mixer')}</legend>
      <small>
        {t(
          'Проведите по дорожке или задайте границы в секундах. Последняя правка имеет приоритет.|סמנו קטע או הזינו שניות. העריכה האחרונה קובעת.|حدد مقطعًا أو أدخل الثواني. يسري آخر تعديل.|Drag across a track or enter seconds. Latest edit wins.',
        )}
      </small>
      <div
        dir="ltr"
        style={{ display: 'flex', justifyContent: 'space-between' }}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <small key={f}>{seconds * f}</small>
        ))}
      </div>
      {list.map((k) => (
        <Wave
          key={k}
          track={files[k]}
          channel={k}
          label={t(names[k])}
          seconds={seconds}
          active={k === selected}
          range={range}
          select={(name, r) => {
            K(name)
            if (r) R(r)
          }}
        />
      ))}
      <b>{t(names[selected])}</b>
      <label>
        {t('Начало дорожки, сек.|התחלת רצועה|بدء المسار|Track start, s')}
        <input
          type="number"
          min="0"
          max={seconds - 0.1}
          step=".1"
          value={track.start}
          onChange={(e) =>
            update({
              start: Math.max(0, Math.min(seconds - 0.1, +e.target.value)),
            })
          }
        />
      </label>
      <label>
        {t('Вся дорожка|כל הרצועה|المسار بالكامل|Whole track')} ·{' '}
        {Math.round(track.gain * 100)}%
        <input
          type="range"
          min="0"
          max="2"
          step=".05"
          value={track.gain}
          onChange={(e) => update({ gain: +e.target.value })}
        />
      </label>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
        {range.map((v, i) => (
          <label key={i}>
            {i ? t('До, сек.|עד|إلى|To, s') : t('От, сек.|מאת|من|From, s')}
            <input
              type="number"
              step=".1"
              min="0"
              max={seconds}
              value={v}
              onChange={(e) =>
                R(
                  range.map((u, j) =>
                    i === j
                      ? Math.min(seconds, Math.max(0, +e.target.value))
                      : u,
                  ),
                )
              }
            />
          </label>
        ))}
      </div>
      <label>
        {t('Выделенный участок|קטע נבחר|الجزء المحدد|Selected interval')} ·{' '}
        {Math.round(gain * 100)}%
        <input
          type="range"
          min="0"
          max="2"
          step=".05"
          value={gain}
          onChange={(e) => G(+e.target.value)}
        />
      </label>
      <button
        type="button"
        className="primary"
        disabled={to <= from}
        onClick={() =>
          update({ regions: [...track.regions, { from, to, gain }] })
        }
      >
        {t(
          'Применить к участку|החלה על הקטע|تطبيق على الجزء|Apply to selection',
        )}
      </button>
      {track.regions.map((r, i) => (
        <button
          type="button"
          key={i}
          onClick={() =>
            update({ regions: track.regions.filter((_, j) => j !== i) })
          }
        >
          {r.from}–{r.to} · {Math.round(r.gain * 100)}% ×
        </button>
      ))}
      <p>
        {t(
          'Прослушать все дорожки вместе|האזנה למיקס|استمع إلى المزيج|Listen to the mix',
        )}
      </p>
      <audio
        ref={ref}
        onPlay={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onEnded={() => setPlaying(false)}
        controls
        style={{ width: '100%' }}
      />
      <button
        type="button"
        onClick={() => {
          if (!ref.current.paused) {
            ref.current.pause()
            return
          }
          ref.current.currentTime = from
          ref.current.play().catch(() => {})
        }}
      >
        {playing
          ? t('Ⅱ Пауза|Ⅱ השהיה|Ⅱ إيقاف مؤقت|Ⅱ Pause')
          : t(
              '▶ С начала выделения|▶ מהסימון|▶ من التحديد|▶ From selection',
            )}
      </button>
    </fieldset>
  )
}
