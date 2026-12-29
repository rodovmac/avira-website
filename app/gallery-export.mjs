import { paintGallery, cutout } from './gallery-render.mjs'

// Render the picture just once. Each recorder shares the video track but
// receives only its own voice and music mix.
export async function exportClip(canvas, scene, controller, tick) {
  const { signal } = controller
  const { src, music, volume, art, atlas, voices, original } = scene
  const ctx = canvas.getContext('2d')
  const sound = new AudioContext()
  let media,
    mask,
    stream,
    raf,
    timer,
    badMask = false
  const mixes = []
  try {
    await sound.resume()
    if (src) {
      media = document.createElement('video')
      media.playsInline = true
      media.muted = !original
      await new Promise((ok, no) => {
        timer = setTimeout(no, 18000)
        media.onloadeddata = ok
        media.onerror = no
        media.src = src
        media.load()
      })
      clearTimeout(timer)
      if (scene.remove) mask = await cutout()
    }
    signal.throwIfAborted()
    const bed = await sound.decodeAudioData(await music.arrayBuffer())
    const audio = await Promise.all(
      voices.map(async (v) =>
        v.file ? await sound.decodeAudioData(await v.file.arrayBuffer()) : null,
      ),
    )
    const duration = Math.max(
      scene.duration,
      ...audio.map((a) => (a ? a.duration + 0.45 : 0)),
      original ? media.duration : 0,
    )
    if (!Number.isFinite(duration) || duration > 90) throw 422
    signal.throwIfAborted()
    stream = canvas.captureStream(25)
    const mimeType = [
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/webm;codecs=vp8,opus',
      'video/mp4',
      'video/webm',
    ].find((x) => MediaRecorder.isTypeSupported(x))
    const song = sound.createBufferSource()
    song.buffer = bed
    song.loop = true
    const source = original ? sound.createMediaElementSource(media) : null
    for (const [i, v] of voices.entries()) {
      const dest = sound.createMediaStreamDestination()
      const gain = sound.createGain()
      gain.gain.value = volume
      song.connect(gain).connect(dest)
      const detector = sound.createAnalyser()
      detector.fftSize = 512
      const voice = audio[i] ? sound.createBufferSource() : null
      if (voice) voice.buffer = audio[i]
      if (voice || source) (voice || source).connect(detector).connect(dest)
      const output = new MediaStream([
        ...stream.getVideoTracks(),
        ...dest.stream.getAudioTracks(),
      ])
      const rec = new MediaRecorder(output, {
        mimeType,
        videoBitsPerSecond: 2600000,
      })
      mixes.push({ dest, gain, detector, voice, rec, lang: v.lang, chunks: [] })
    }
    return await new Promise((ok, no) => {
      let remaining = mixes.length
      const samples = new Float32Array(512)
      const started = performance.now()
      signal.addEventListener('abort', () => no(Error()), { once: true })
      timer = setTimeout(() => no(Error()), duration * 1000 + 12000)
      for (const m of mixes) {
        m.rec.ondataavailable = (e) => {
          if (e.data.size) m.chunks.push(e.data)
        }
        m.rec.onerror = no
        m.rec.onstop = () => {
          if (!m.chunks.length || badMask) return no(Error())
          if (--remaining === 0)
            ok(
              mixes.map((x) => ({
                lang: x.lang,
                blob: new Blob(x.chunks, { type: x.rec.mimeType }),
              })),
            )
        }
        m.rec.start()
      }
      song.start()
      mixes.forEach((m) => m.voice?.start())
      if (media) media.play().catch(no)
      function frame() {
        try {
          if (badMask || document.hidden || media?.error || signal.aborted)
            throw Error()
          const ratio = Math.min(
            (performance.now() - started) / (duration * 1000),
            1,
          )
          const cut = mask?.next(media, () => {
            badMask = true
          })
          paintGallery(ctx, atlas, art, scene, ratio, media, cut)
          for (const m of mixes) {
            m.detector.getFloatTimeDomainData(samples)
            const talking = samples.some((v) => Math.abs(v) > 0.04)
            m.gain.gain.setTargetAtTime(
              volume *
                (talking ? 0.22 : 1) *
                Math.min(1, (1 - ratio) * duration),
              sound.currentTime,
              talking ? 0.04 : 0.22,
            )
          }
          tick(Math.floor(100 * ratio))
          if (ratio >= 1) mixes.forEach((m) => m.rec.stop())
          else raf = requestAnimationFrame(frame)
        } catch (e) {
          no(e)
        }
      }
      frame()
    })
  } finally {
    cancelAnimationFrame(raf)
    clearTimeout(timer)
    for (const m of mixes) {
      if (m.rec.state === 'recording') m.rec.stop()
      m.dest.stream.getTracks().forEach((track) => track.stop())
    }
    stream?.getTracks().forEach((track) => track.stop())
    mask?.close()
    media?.pause()
    sound.close().catch(() => {})
  }
}
