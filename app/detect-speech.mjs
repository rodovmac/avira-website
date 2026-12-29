// WebRTC VAD runs locally. Only a short window of PCM is copied into WASM.
export async function hasSpeech(file, signal) {
  const ctx = new OfflineAudioContext(1, 1, 16000)
  const bytes = await file.arrayBuffer()
  signal.throwIfAborted()
  const audio = await ctx.decodeAudioData(bytes)
  const pcm = audio.getChannelData(0)
  const { default: load } = await import(
    /* webpackIgnore: true */ '/fvad/fvad.js'
  )
  const mod = await load({ locateFile: (name) => '/fvad/' + name })
  const vad = mod._fvad_new(),
    p = mod._malloc(640)
  try {
    mod._fvad_set_sample_rate(vad, 16000)
    mod._fvad_set_mode(vad, 2)
    let hits = 0
    for (let offset = 0; offset + 320 <= pcm.length; offset += 320) {
      for (let i = 0; i < 320; i++)
        mod.setValue(
          p + i * 2,
          Math.round(Math.min(1, Math.max(-1, pcm[offset + i])) * 32767),
          'i16',
        )
      if (mod._fvad_process(vad, p, 320) === 1 && ++hits >= 15) return true
    }
    return false
  } finally {
    mod._free(p)
    mod._fvad_free(vad)
  }
}
