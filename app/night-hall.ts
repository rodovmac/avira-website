// Pinhole projection along the axis of the hall. Cache architecture between camera moves.
export function buildHall(
  canvas: HTMLCanvasElement,
  ids: number[],
  step: (n: number) => void,
  open: (n: number) => void,
  report: (page: number) => void,
) {
  const ctx = canvas.getContext('2d')!,
    room = document.createElement('canvas'),
    c = room.getContext('2d')!
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  let autoplay = false,
    stage = 0,
    fade = 0,
    runningTime = 0
  let w = 0,
    h = 0,
    x = 0,
    y = 0,
    f = 0,
    d = 0,
    goal = 0,
    dirty = true,
    frame = 0,
    last = 0,
    visible = true
  const art = ids.map((id) => {
    const a = new Image()
    a.onload = () => {
      dirty = true
      wake()
    }
    a.src = '/' + id + '.webp'
    return a
  })
  type Hit = { l: number; r: number; t: number; b: number; id: number }
  let hits: Hit[] = []
  function resize() {
    const scale = Math.min(
      devicePixelRatio || 1,
      1.6,
      1650 / canvas.clientWidth,
    )
    w = room.width = canvas.width = Math.round(canvas.clientWidth * scale)
    h = room.height = canvas.height = Math.round(canvas.clientHeight * scale)
    x = w / 2
    y = h * 0.475
    f = Math.min(w * 0.85, h * 1.03)
    dirty = true
    wake()
  }
  function rect(
    l: number,
    t: number,
    r: number,
    b: number,
    color: string | CanvasGradient,
  ) {
    c.fillStyle = color
    c.fillRect(l, t, r - l, b - t)
  }
  function glow(cx: number, cy: number, r: number, color: string) {
    const g = c.createRadialGradient(cx, cy, 0, cx, cy, r)
    g.addColorStop(0, color)
    g.addColorStop(1, 'transparent')
    rect(cx - r, cy - r, cx + r, cy + r, g)
  }
  function arch(r: number, base: number, top: number) {
    c.beginPath()
    c.moveTo(x - r, base)
    c.lineTo(x - r, top)
    c.arc(x, top, r, Math.PI, 2 * Math.PI)
    c.lineTo(x + r, base)
  }
  function hall() {
    dirty = false
    hits = []
    rect(0, 0, w, h, '#090b14')
    const end = f / (25 - d),
      base = y + end * 1.65
    rect(x - end * 3, 0, x + end * 3, base, '#161d30')
    glow(x, y, end * 3, '#68799a')
    const lastArt = art[8]
    const radius = end * 1.7
    c.save()
    arch(radius, base, y - end * 0.72)
    c.clip()
    if (lastArt?.naturalWidth) {
      const a = lastArt.naturalWidth / lastArt.naturalHeight
      const height = Math.max(4.15, 3.4 / a) * end
      c.drawImage(
        lastArt,
        x - (height * a) / 2,
        base - height,
        height * a,
        height,
      )
    }
    c.restore()
    hits.push({ l: x - radius, r: x + radius, t: y - radius, b: base, id: 8 })
    for (let j = 0; j < 5; j++) {
      arch(radius + end * (0.025 + j * 0.07), base, y - end * 0.72)
      c.strokeStyle = ['#fbd691', '#473121', '#a08864', '#202839', '#9a8259'][j]
      c.lineWidth = Math.max(1, end * 0.036)
      c.stroke()
    }
    // Both walls meet the water at the same vanishing point.
    for (const side of [-1, 1]) {
      c.save()
      c.translate(x, y)
      c.scale(side, 1)
      const wall = c.createLinearGradient(0, -h * 0.56, 0, h * 0.55)
      ;['#080c16', '#1c2740', '#111728', '#070913'].forEach((s, i) =>
        wall.addColorStop(i / 3, s),
      )
      c.beginPath()
      c.moveTo(end * 3, -end * 3.2)
      c.lineTo(x, (-x * 3.2) / 3)
      c.lineTo(x, x * 0.55)
      c.lineTo(3 * end, 1.65 * end)
      c.closePath()
      c.fillStyle = wall
      c.fill()
      for (const [slope, color, width] of [
        [0.55, '#a57843', 0.012],
        [0.538, '#4c3426', 0.022],
        [0.505, '#deaa68', 0.004],
        [-0.93, '#8f7656', 0.005],
        [-0.97, '#35394b', 0.025],
      ] as const) {
        c.beginPath()
        c.moveTo(3 * end, 3 * end * slope)
        c.lineTo(x, x * slope)
        c.lineTo(x, x * (slope - width))
        c.fillStyle = color
        c.fill()
      }
      c.restore()
    }
    for (let j = 3; j >= 0; j--) {
      const z = 5.8 + j * 5.3 - d
      if (z < -0.25) continue
      const k = f / (z + 2.42)
      if (k * 2.65 < x * 1.3) {
        arch(2.72 * k, y + 1.65 * k, y - 0.45 * k)
        c.strokeStyle = '#0b101d'
        c.lineWidth = k * 0.22
        c.stroke()
        for (const a of [2.61, 2.69, 2.83]) {
          arch(a * k, y + 1.65 * k, y - 0.45 * k)
          c.strokeStyle = a === 2.61 ? '#97774f' : '#424453'
          c.lineWidth = Math.max(1, k * 0.014)
          c.stroke()
        }
      }
      for (const side of [-1, 1]) {
        const id = 2 * j + (side === 1 ? 1 : 0),
          img = art[id]
        if (!img?.naturalWidth) continue
        const half = Math.min(
            1.9,
            (1.15 * img.naturalWidth) / img.naturalHeight,
          ),
          height = (half * img.naturalHeight) / img.naturalWidth
        const far = f / (z + half),
          near = f / Math.max(z - half, 0.5)
        const l = x + side * 3 * far,
          r = x + side * 3 * near
        if (Math.min(l, r) > w || Math.max(l, r) < 0) continue
        const mid = x + (side * 3 * f) / z
        glow(mid, y - (0.78 * f) / z, (2 * f) / z, '#818da591')
        hits.push({
          l: Math.min(l, r),
          r: Math.max(l, r),
          t: y - (height + 0.16) * near,
          b: y + (height - 0.16) * near,
          id,
        })
        // Perspective correct texture coordinates per screen column.
        for (
          let i = Math.max(0, Math.floor(Math.min(l, r)));
          i < Math.min(w, Math.max(l, r));
          i++
        ) {
          const scale = Math.abs(i - x) / 3
          const u = 0.5 + (side * (z - f / scale)) / (2 * half)
          const t = y - (height + 0.16) * scale,
            b = y + (height - 0.16) * scale
          rect(i, t - 0.09 * scale, i + 1, b + 0.12 * scale, '#080911')
          rect(i, t - 0.075 * scale, i + 1, b + 0.074 * scale, '#ad7a3c')
          rect(i, t - 0.05 * scale, i + 1, b + 0.05 * scale, '#ffe2a3')
          rect(i, t - 0.037 * scale, i + 1, b + 0.037 * scale, '#52361f')
          if (u > 0.024 && u < 0.976)
            c.drawImage(
              img,
              ((u - 0.024) / 0.952) * (img.naturalWidth - 1),
              0,
              1,
              img.naturalHeight,
              i,
              t,
              1,
              b - t,
            )
          else
            rect(i, t, i + 1, b, u < 0.009 || u > 0.99 ? '#dea95f' : '#76512a')
          if (Math.abs(u - 0.5) < 0.23)
            rect(i, t - 0.39 * scale, i + 1, t - 0.368 * scale, '#ffda91')
        }
      }
    }
    // Dark stone walkways framing the pool.
    for (const side of [-1, 1]) {
      c.beginPath()
      c.moveTo(x + side * end * 3, base)
      c.lineTo(x + side * end * 1.7, base)
      c.lineTo(x + side * h, h)
      c.lineTo(x + side * h * 1.83, h)
      c.fillStyle = '#201b20'
      c.fill()
      for (const mul of [1.7, 1.76, 2.7, 2.96]) {
        c.beginPath()
        c.moveTo(x + side * end * mul, base)
        c.lineTo(x + (side * h * mul) / 1.65, h)
        c.lineWidth = mul === 1.7 ? 2 : 1
        c.strokeStyle = mul === 1.7 ? '#ce9257' : '#72513e'
        c.stroke()
      }
    }
  }
  let lastDraw = 0
  function paint(now: number) {
    frame = 0
    if (!visible || !w || !h) return
    const delta = Math.min(70, now - last)
    last = now
    if (autoplay) {
      if (now - lastDraw < 32) {
        wake()
        return
      }
      const elapsed = Math.min(90, now - lastDraw)
      lastDraw = now
      runningTime = (runningTime + elapsed) % 18400
      const p = runningTime / 1000
      d = goal = Math.min(22.35, p * 1.34)
      fade = Math.max(0, Math.min(1, (p - 17.3) / 1.05), 1 - p / 0.65)
      const next = Math.min(4, Math.floor((d + 2) / 5.3))
      if (stage !== next) {
        stage = next
        report(stage)
      }
      dirty = true
    } else if (Math.abs(d - goal) > 0.001) {
      d += reduced.matches
        ? goal - d
        : (goal - d) * (1 - Math.exp(-delta / 340))
      dirty = true
    }
    if (dirty) hall()
    ctx.drawImage(room, 0, 0)
    const base = y + (1.65 * f) / (25 - d),
      time = reduced.matches ? 0 : now * 0.001
    ctx.save()
    ctx.beginPath()
    ctx.moveTo(x - (base - y) * 1.03, base)
    ctx.lineTo(x + (base - y) * 1.03, base)
    ctx.lineTo(x + h * 0.55, h)
    ctx.lineTo(x - h * 0.55, h)
    ctx.clip()
    ctx.fillStyle = '#060c19'
    ctx.fillRect(0, base, w, h - base)
    for (let a = Math.floor(base); a < h; a += 2) {
      const p = (a - base) / h,
        wave =
          Math.sin(a * 0.156 + time * 2) +
          0.55 * Math.sin(a * 0.53 - time * 1.7) +
          0.35 * Math.sin(a * 0.91 + time)
      const sy = Math.min(h - 2, Math.max(0, 2 * base - a + wave * 24 * p))
      ctx.globalAlpha = 0.65 - 0.7 * p + 0.07 * wave
      ctx.drawImage(room, 0, sy, w, 2, wave * p * 24, a, w, 2)
    }
    ctx.restore()
    if (autoplay && fade > 0) {
      ctx.fillStyle = 'rgba(6,9,17,' + fade + ')'
      ctx.fillRect(0, 0, w, h)
    }
    if (autoplay || !reduced.matches || Math.abs(d - goal) > 0.001) wake()
  }
  function wake() {
    if (!frame && visible) frame = requestAnimationFrame(paint)
  }
  const observer = new ResizeObserver(resize)
  observer.observe(canvas)
  const view = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting
    if (visible) wake()
  })
  view.observe(canvas)
  let start = [0, 0],
    lastStep = -1000
  function wheel(e: WheelEvent) {
    if (e.ctrlKey || Math.abs(e.deltaY) < 3) return
    const sign = Math.sign(e.deltaY)
    if ((goal >= 20 && sign > 0) || (goal === 0 && sign < 0)) return
    e.preventDefault()
    if (performance.now() - lastStep > 620) {
      step(sign)
      lastStep = performance.now()
    }
  }
  function down(e: PointerEvent) {
    start = [e.clientX, e.clientY]
  }
  function up(e: PointerEvent) {
    const dx = start[0] - e.clientX,
      dy = start[1] - e.clientY
    if (Math.abs(dx) > 34) {
      step(Math.sign(dx))
      return
    }
    if (Math.abs(dy) > 10 || Math.abs(dx) > 10) return
    const b = canvas.getBoundingClientRect(),
      px = (e.offsetX * w) / b.width,
      py = (e.offsetY * h) / b.height
    const hit = hits
      .slice()
      .reverse()
      .find((a) => px >= a.l && px <= a.r && py >= a.t && py <= a.b)
    if (hit) open(hit.id)
  }
  canvas.addEventListener('wheel', wheel, { passive: false })
  canvas.addEventListener('pointerdown', down)
  canvas.addEventListener('pointerup', up)
  return {
    play(enabled: boolean) {
      autoplay = enabled
      if (enabled) {
        runningTime = (d / 1.34) * 1000
        lastDraw = performance.now()
      }
      wake()
    },
    move(n: number) {
      goal = n * 5
      wake()
    },
    dispose() {
      cancelAnimationFrame(frame)
      observer.disconnect()
      view.disconnect()
      canvas.removeEventListener('wheel', wheel)
      canvas.removeEventListener('pointerdown', down)
      canvas.removeEventListener('pointerup', up)
    },
  }
}
