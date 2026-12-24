import assert from 'node:assert/strict'
import { channels, defaults, rate, mixSamples, wav } from '../lib/audio-mix.mjs'
const track = (key, length) => ({
  ...defaults(key),
  samples: new Float32Array(rate * length).fill(0.1),
})
const files = Object.fromEntries(
  channels.map((k) => [k, track(k, k === 'music' ? 1 : 3)]),
)
files.music.regions = [
  { from: 1, to: 3, gain: 0 },
  { from: 2, to: 2.8, gain: 2 },
]
files.mic.start = 1
files.narration.regions = [{ from: 1, to: 2, gain: 0.5 }]
const data = mixSamples(files, 5)
const at = (s, v) =>
  assert(Math.abs(data[Math.round(rate * s)] / 32767 - v) < 0.001, s + 's')
at(0.5, 0.23)
at(1.5, 0.25)
at(2.5, 0.5)
at(2.9, 0.3)
at(3.5, 0.13)
at(4.2, 0.03)
assert.equal(data.length, 5 * rate)
assert.equal(wav(data).size, 44 + data.byteLength)
assert(mixSamples({}, 5).every((v) => v === 0))
console.log(
  'Four tracks, offset, loop, boost, mute, overlap, restoration and WAV passed',
)
