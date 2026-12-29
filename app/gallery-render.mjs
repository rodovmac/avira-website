const walls = [
  [360, 400],
  [360, 428],
  [360, 406],
  [350, 405],
  [391, 408],
  [343, 380],
  [341, 367],
  [360, 367],
  [384, 364],
  [400, 360],
  [316, 340],
  [380, 354],
  [352, 365],
  [363, 384],
  [382, 336],
  [427, 358],
  [388, 433],
  [378, 405],
  [360, 445],
  [376, 400],
  [425, 360],
  [356, 371],
  [382, 343],
  [360, 390],
  [380, 412],
  [394, 365],
  [370, 381],
  [387, 385],
  [409, 388],
  [356, 347],
]
const trim = [
  [],
  ['#4c300f', '#cc9d4a', '#ffdf8e', '#916231', '#ecc774', '#492c0d'],
  ['#261609', '#936645', '#4e3220', '#372518', '#80583d', '#2b1910'],
  ['#0e0e0e', '#343434', '#151515'],
  ['#978e7c', '#fffef3', '#ece6da'],
]
export function placement(w, h, room, size, presenter, side) {
  const [cx, cy] = walls[room]
  const scale =
    Math.min(
      (presenter
        ? 380
        : [1, 10, 15, 19, 20, 23, 24, 27].includes(room)
          ? 430
          : 495) / w,
      (presenter ? 305 : 405) / h,
    ) * size
  return {
    x: cx + (presenter ? (side === 'left' ? 32 : -32) : 0) - (w * scale) / 2,
    y: (presenter ? Math.min(337, cy - 35) : cy) - (h * scale) / 2,
    w: w * scale,
    h: h * scale,
  }
}
export function paintGallery(ctx, atlas, img, opts, progress, video, mask) {
  const { room, frame, size, side, title, author, lines, lang } = opts
  const live = video?.videoWidth && video.readyState >= 2 && !video.ended
  const person = !!video || opts.presenter
  const { x, y, w, h } = placement(
    img.width,
    img.height,
    room,
    size,
    person,
    side,
  )
  ctx.save()
  ctx.imageSmoothingQuality = 'high'
  const zoom = opts.move
    ? 1 +
      (0.5 - 0.5 * Math.cos(progress * Math.PI * 2)) * (person ? 0.07 : 0.18)
    : 1
  ctx.translate(360, 398)
  ctx.scale(zoom, zoom)
  ctx.translate(-360, -398)
  ctx.drawImage(
    atlas,
    (room % 4) * 384 + 1,
    Math.floor((room % 8) / 4) * 512 + 1,
    382,
    510,
    0,
    0,
    720,
    960,
  )
  const border = trim[frame]
  const thickness = frame === 1 || frame === 2 ? 17 : frame ? 10 : 0
  ctx.shadowColor = '#120c0988'
  ctx.shadowBlur = 16
  ctx.shadowOffsetY = 11
  ctx.shadowOffsetX = 4
  ctx.fillStyle = '#272320'
  ctx.fillRect(
    x - thickness,
    y - thickness,
    w + 2 * thickness,
    h + 2 * thickness,
  )
  ctx.shadowColor = 'transparent'
  border.forEach((color, n) => {
    const t = thickness * (1 - n / border.length)
    ctx.fillStyle = color
    ctx.fillRect(x - t, y - t, w + 2 * t, h + 2 * t)
  })
  ctx.drawImage(img, x, y, w, h)
  ctx.restore()
  if (live) {
    const cut = mask?.width && mask.height
    const width = cut ? 350 : 188,
      height = cut ? 455 : 238
    const px = side === 'left' ? (cut ? 0 : 34) : 720 - width - (cut ? 0 : 34)
    const py = cut ? 960 - height : 799 - height
    const source = cut ? mask : video
    const sw = cut ? mask.width : video.videoWidth,
      sh = cut ? mask.height : video.videoHeight
    const ratio = Math.max(width / sw, height / sh)
    ctx.save()
    if (!cut) {
      ctx.beginPath()
      ctx.roundRect(px, py, width, height, 20)
      ctx.strokeStyle = '#fffcf2'
      ctx.lineWidth = 6
      ctx.stroke()
      ctx.clip()
    }
    ctx.drawImage(
      source,
      (sw - width / ratio) / 2,
      0,
      width / ratio,
      height / ratio,
      px,
      py,
      width,
      height,
    )
    ctx.restore()
  }
  if (opts.plain) return
  const shade = ctx.createLinearGradient(0, 777, 0, 960)
  shade.addColorStop(0, '#12211f00')
  shade.addColorStop(0.37, '#10231fce')
  shade.addColorStop(1, '#10231ff5')
  ctx.fillStyle = shade
  ctx.fillRect(0, 777, 720, 183)
  ctx.direction = ['ar', 'he'].includes(lang) ? 'rtl' : 'ltr'
  ctx.textAlign = 'center'
  ctx.fillStyle = '#fffaf0'
  ctx.font = 'bold 32px Georgia, serif'
  ctx.fillText(title || '', 360, 853, 670)
  ctx.font = '21px Arial'
  ctx.fillText([author, 'AVIRA'].filter(Boolean).join('   ·   '), 360, 888, 670)
  ctx.font = '24px Arial'
  ctx.fillText(
    lines[Math.min(lines.length - 1, Math.floor(progress * lines.length))] ||
      '',
    360,
    932,
    670,
  )
}
let lib
export async function cutout() {
  if (!window.SelfieSegmentation) {
    lib ||= new Promise((resolve, reject) => {
      const tag = document.createElement('script')
      tag.src = '/segmentation/selfie_segmentation.js'
      tag.onload = resolve
      tag.onerror = () => {
        lib = null
        reject(Error())
      }
      document.head.appendChild(tag)
    })
    await lib
  }
  const model = new window.SelfieSegmentation({
    locateFile: (name) => '/segmentation/' + name,
  })
  model.setOptions({ modelSelection: 0, selfieMode: false })
  const matte = document.createElement('canvas'),
    ctx = matte.getContext('2d')
  let closed = false,
    task = null,
    last = -100,
    ready = false
  model.onResults(({ image, segmentationMask }) => {
    if (closed) return
    matte.width = image.width
    matte.height = image.height
    ctx.drawImage(segmentationMask, 0, 0)
    ctx.globalCompositeOperation = 'source-in'
    ctx.drawImage(image, 0, 0)
    ready = true
  })
  try {
    await model.initialize()
  } catch (e) {
    await model.close().catch(() => {})
    throw e
  }
  return {
    next(video, fail) {
      if (!task && video.readyState >= 2 && performance.now() - last > 50) {
        last = performance.now()
        task = model
          .send({ image: video })
          .catch(() => {
            if (!closed) fail()
          })
          .finally(() => {
            task = null
          })
      }
      return ready ? matte : null
    },
    close() {
      if (closed) return
      closed = true
      Promise.resolve(task)
        .then(() => model.close())
        .catch(() => {})
    },
  }
}
