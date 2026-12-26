export const rate = 22050
export const channels = ['music', 'voice', 'mic', 'narration', 'camera']
export const names = {
  camera: 'Голос с камеры|קול המצלמה|صوت الكاميرا|Camera voice',
  music: 'Музыка|מוזיקה|الموسيقى|Music',
  voice: 'Фонограмма|הקלטה|تسجيل صوتي|Recording',
  mic: 'Микрофон|מיקרופון|الميكروفون|Microphone',
  narration: 'Озвучка текста|קריינות|تعليق صوتي|Narration',
}
export function defaults(key) {
  return { gain: key === 'music' ? 0.3 : 1, start: 0, regions: [] }
}
// Regions use absolute video time. The most recent edit wins at an overlap.
export function levels(track, seconds) {
  const values = new Float32Array(seconds * rate).fill(track.gain)
  for (const { from, to, gain } of track.regions) {
    values.fill(gain, Math.round(from * rate), Math.round(to * rate))
  }
  return values
}
export function mixSamples(files, seconds) {
  const sum = new Float32Array(seconds * rate)
  for (const key of channels) {
    const track = files[key]
    if (!track) continue
    const { samples, start } = track
    const offset = Math.round(start * rate),
      loop = key === 'music'
    const gains = levels(track, seconds)
    const end = loop
      ? sum.length
      : Math.min(sum.length, offset + samples.length)
    let gain = gains[offset]
    for (let i = offset; i < end; i++) {
      gain += (gains[i] - gain) * 0.04
      const fade = Math.min(
        1,
        (end - i) / (loop ? rate * 0.6 : 100),
        (i - offset + 1) / 100,
      )
      sum[i] += samples[(i - offset) % samples.length] * gain * fade
    }
  }
  const pcm = new Int16Array(sum.length)
  for (let i = 0; i < sum.length; i++) {
    const a = Math.abs(sum[i])
    const peak = a < 0.85 ? a : 0.85 + 0.14 * Math.tanh((a - 0.85) / 0.14)
    pcm[i] = Math.round(32767 * Math.sign(sum[i]) * peak)
  }
  return pcm
}
export function wav(pcm) {
  const head = new DataView(new ArrayBuffer(44))
  for (const [i, s] of [
    [0, 'RIFF'],
    [8, 'WAVEfmt '],
    [36, 'data'],
  ]) {
    for (let j = 0; j < s.length; j++) head.setUint8(i + j, s.charCodeAt(j))
  }
  for (const [i, n] of [
    [4, 36 + pcm.byteLength],
    [16, 16],
    [24, rate],
    [28, rate * 2],
    [40, pcm.byteLength],
  ])
    head.setUint32(i, n, true)
  for (const [i, n] of [
    [20, 1],
    [22, 1],
    [32, 2],
    [34, 16],
  ])
    head.setUint16(i, n, true)
  return new Blob([head.buffer, pcm], { type: 'audio/wav' })
}
