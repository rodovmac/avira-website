import test from 'node:test'
import assert from 'node:assert/strict'
import { mixSamples, defaults, rate } from '../lib/audio-mix.mjs'
test('music and presenter can be ducked separately with a delayed camera start', () => {
  const samples = new Float32Array(rate * 3).fill(0.25)
  const music = {
    ...defaults('music'),
    gain: 1,
    samples,
    regions: [{ from: 1, to: 2, gain: 0 }],
  }
  const camera = {
    ...defaults('camera'),
    start: 0.5,
    samples,
    regions: [{ from: 2, to: 3, gain: 0.2 }],
  }
  const mix = mixSamples({ camera, music }, 4)
  for (const [at, level] of [
    [0.2, 0.25],
    [0.8, 0.5],
    [1.5, 0.25],
    [2.6, 0.3],
    [3.2, 0.5],
  ]) {
    assert.ok(Math.abs(mix[Math.round(at * rate)] / 32767 - level) < 0.001)
  }
})
