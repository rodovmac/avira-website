import { paintGallery, cutout } from './gallery-render.mjs'
export async function exportClip(canvas, scene, controller, tick) {
  const { duration, music, volume, src, voice, remove, art, atlas } = scene
  const ctx = canvas.getContext('2d')
  let stream,
    media,
    sound,
    bed,
    mixer,
    detector,
    mask,
    raf,
    deadline,
    stopped = false,
    badMask = false
  function cleanup() {
    if (stopped) return
    stopped = true
    cancelAnimationFrame(raf)
    clearTimeout(deadline)
    stream?.getTracks().forEach((t) => t.stop())
    mask?.close()
    media?.pause()
    sound?.close().catch(() => {})
  }
  const signal = controller.signal
  signal.addEventListener('abort', cleanup, { once: true })
  try {
    sound = music || src ? new AudioContext() : null
    if (sound) await sound.resume()
    signal.throwIfAborted()
    if (src) {
      media = document.createElement(voice ? 'audio' : 'video')
      media.playsInline = true
      media.src = src
      await new Promise((ok, no) => {
        const timer = setTimeout(no, 15000)
        const done = (f) => () => {
          clearTimeout(timer)
          f()
        }
        media.onloadeddata = done(ok)
        media.onerror = done(no)
        media.load()
      })
      signal.throwIfAborted()
      if (remove && !voice) mask = await cutout()
    }
    if (music) {
      bed = sound.createBufferSource()
      bed.buffer = await sound.decodeAudioData(await music.arrayBuffer())
      bed.loop = true
    }
    signal.throwIfAborted()
    stream = canvas.captureStream(25)
    if (sound) {
      const dest = sound.createMediaStreamDestination()
      if (media) {
        detector = sound.createAnalyser()
        detector.fftSize = 512
        sound.createMediaElementSource(media).connect(detector).connect(dest)
      }
      if (bed) {
        mixer = sound.createGain()
        mixer.gain.value = volume
        bed.connect(mixer).connect(dest)
      }
      stream.addTrack(dest.stream.getAudioTracks()[0])
    }
    const mimeType = [
      'video/mp4;codecs=avc1.42E01E,mp4a.40.2',
      'video/webm;codecs=vp8,opus',
      'video/mp4',
      'video/webm',
    ].find((x) => MediaRecorder.isTypeSupported(x))
    const rec = new MediaRecorder(stream, {
      mimeType,
      videoBitsPerSecond: 3500000,
    })
    const chunks = []
    const result = new Promise((ok, no) => {
      rec.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data)
      }
      rec.onstop = () =>
        chunks.length && !badMask
          ? ok(new Blob(chunks, { type: rec.mimeType }))
          : no(Error())
      rec.onerror = no
      signal.addEventListener('abort', () => no(Error()), { once: true })
      deadline = setTimeout(() => no(Error()), duration * 1000 + 10000)
      const samples = new Float32Array(512)
      const started = performance.now()
      function frame() {
        if (stopped) return
        try {
          if (badMask || document.hidden || media?.error) throw Error()
          const ratio = Math.min(
            (performance.now() - started) / (duration * 1000),
            1,
          )
          const cut = mask?.next(media, () => {
            badMask = true
          })
          paintGallery(ctx, atlas, art, scene, ratio, voice ? null : media, cut)
          if (mixer) {
            let talking = false
            if (detector) {
              detector.getFloatTimeDomainData(samples)
              talking = samples.some((v) => Math.abs(v) > 0.04)
            }
            mixer.gain.setTargetAtTime(
              volume *
                (talking ? 0.25 : 1) *
                Math.min(1, (1 - ratio) * duration),
              sound.currentTime,
              talking ? 0.04 : 0.22,
            )
          }
          tick(Math.floor(100 * ratio))
          if (ratio >= 1) rec.stop()
          else raf = requestAnimationFrame(frame)
        } catch (e) {
          no(e)
        }
      }
      rec.start()
      bed?.start()
      if (media) media.play().catch(no)
      frame()
    })
    return await result
  } finally {
    cleanup()
    if (stopped && signal.aborted) mask?.close()
    signal.removeEventListener('abort', cleanup)
  }
}
