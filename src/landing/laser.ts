// A laser that charges at the top of the page, blasts down onto the groovebox
// screenshot, and wraps light around its top corners and down its sides.
// It then hums and pulses on every boom.

const CHARGE_MS = 2200
const BLAST_MS = 320
const SPREAD_MS = 1100
// After landing it stays lively this long, then eases to a still glow and stops drawing.
const SETTLE_MS = 6000
const CALM_MS = 1500
const RADIUS = 14
const BEAT_MS = 60000 / 74
const BOOM_EVERY_MS = BEAT_MS * 4
const BEAM_HALF = 230
const WRAP_STRENGTH = 1.45
// How far the widest wrap blur reaches past the console's outline.
const WRAP_MARGIN = 160

interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  max: number
  size: number
}

type Stops = [number, string][]

const easeOut = (t: number) => 1 - (1 - t) ** 3
const easeIn = (t: number) => t * t * t
const clamp01 = (t: number) => Math.min(1, Math.max(0, t))

// A bell-shaped falloff with many stops, so glows fade without visible bands.
// Alpha is rounded to an invisible step so animated glows reuse cached stops.
const softCache = new Map<string, Stops>()
function soft(rgb: string, alpha: number, hot?: string): Stops {
  alpha = Math.round(alpha * 256) / 256
  const key = `${rgb}|${hot}|${alpha}`
  const cached = softCache.get(key)
  if (cached) return cached
  const stops: Stops = []
  for (let i = 0; i <= 10; i++) {
    const at = i / 10
    const a = i === 10 ? 0 : alpha * Math.exp(-((at * 2.6) ** 2))
    stops.push([at, `rgba(${i === 0 && hot ? hot : rgb}, ${a.toFixed(4)})`])
  }
  if (softCache.size > 4000) softCache.clear()
  softCache.set(key, stops)
  return stops
}

export function startLaser(canvas: HTMLCanvasElement, device: HTMLElement) {
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const c = ctx

  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches
  let width = 0
  let height = 0
  let beamX = 0
  let impactY = 0
  // The screenshot's outline, which the light runs along.
  let boxLeft = 0
  let boxRight = 0
  let sideLength = 0
  let boxBottom = 0
  // Half the outline: each direction runs round to meet the other along the bottom edge.
  let halfLoop = 0
  const sparks: Spark[] = []
  let start = performance.now()
  let lastFrame = start
  let lit = false
  let frame = 0
  let visible = true
  let dpr = 1
  let beamImage: HTMLCanvasElement | null = null
  let wrapImage: HTMLCanvasElement | null = null
  let scratch: CanvasRenderingContext2D | null = null
  // The wrap images only cover the console plus its glow, not the whole canvas.
  let wrapX = 0
  let wrapY = 0
  let wrapW = 0
  let wrapH = 0
  let layoutKey = ''

  function layout() {
    dpr = Math.min(window.devicePixelRatio || 1, 2)
    // Offsets ignore the console's entrance transform, so the beam lands where it settles.
    let top = 0
    let left = 0
    for (let el: HTMLElement | null = device; el; el = el.offsetParent as HTMLElement | null) {
      top += el.offsetTop
      left += el.offsetLeft
    }
    width = document.documentElement.clientWidth
    impactY = top
    boxLeft = left
    boxRight = left + device.offsetWidth
    boxBottom = impactY + device.offsetHeight
    sideLength = device.offsetHeight - RADIUS * 2
    halfLoop = device.offsetWidth - RADIUS * 2 + sideLength + RADIUS * Math.PI
    height = boxBottom + 80
    // Keep the beam clear of the hero text and buttons, but still landing on the console.
    // On wide screens it lands about five-sixths of the way across the console.
    const clear = heroRight() + 48
    const target = width >= 900 ? boxLeft + (boxRight - boxLeft) * 0.84 : 0
    beamX = Math.min(Math.max(clear, target), boxRight - RADIUS - 4)
    // Resizes, font loads and the observer's first call often change nothing: skip the costly rebuild.
    const key = [dpr, width, height, impactY, boxLeft, boxRight, beamX].join()
    if (key === layoutKey) return false
    layoutKey = key
    wrapX = Math.max(0, boxLeft - WRAP_MARGIN)
    wrapY = Math.max(0, impactY - WRAP_MARGIN)
    wrapW = Math.min(width, boxRight + WRAP_MARGIN) - wrapX
    wrapH = height - wrapY
    canvas.width = Math.round(width * dpr)
    canvas.height = Math.round(height * dpr)
    canvas.style.height = `${height}px`
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    beamImage = renderBeam()
    wrapImage = renderWrap()
    const s = document.createElement('canvas')
    s.width = wrapImage?.width ?? 1
    s.height = wrapImage?.height ?? 1
    scratch = s.getContext('2d')
    return true
  }

  // The right edge of the hero's actual text and buttons, not their full-width boxes.
  function heroRight() {
    const hero = document.querySelector('.hero')
    if (!hero) return 0
    let right = 0
    const walker = document.createTreeWalker(hero, NodeFilter.SHOW_TEXT)
    const range = document.createRange()
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent?.trim()) continue
      range.selectNodeContents(node)
      for (const rect of range.getClientRects()) right = Math.max(right, rect.right)
    }
    for (const el of hero.querySelectorAll('.btn')) right = Math.max(right, el.getBoundingClientRect().right)
    return right + window.scrollX
  }

  // A boom every bar of Club Zouk at 74 BPM, counted from the impact.
  function boomPulse(sinceImpact: number) {
    return Math.exp(-(sinceImpact % BOOM_EVERY_MS) / 160)
  }

  function glow(x: number, y: number, rx: number, ry: number, stops: Stops) {
    c.save()
    c.translate(x, y)
    c.scale(1, ry / rx)
    const g = c.createRadialGradient(0, 0, 0, 0, 0, rx)
    for (const [at, color] of stops) g.addColorStop(at, color)
    c.fillStyle = g
    c.fillRect(-rx, -rx, rx * 2, rx * 2)
    c.restore()
  }

  // The beam is rendered pixel by pixel once per layout: a soft core inside wider
  // glows that flare out toward the console. Each frame just stamps it, so it stays
  // perfectly smooth and cheap to draw.
  function renderBeam() {
    const layers: [number, number, [number, number, number], number][] = [
      [90, 230, [255, 110, 20], 0.3],
      [16, 54, [255, 158, 44], 0.85],
      [3, 8, [255, 236, 210], 1.6],
    ]
    const w = Math.round(BEAM_HALF * 2 * dpr)
    const h = Math.max(1, Math.round(impactY * dpr))
    // The beam widens slowly down its length, so a few rows stretched smoothly look the same.
    const rows = Math.max(2, Math.ceil(h / 4))
    const small = document.createElement('canvas')
    small.width = w
    small.height = rows
    const sctx = small.getContext('2d')
    const out = document.createElement('canvas')
    out.width = w
    out.height = h
    const octx = out.getContext('2d')
    if (!sctx || !octx) return null
    const img = sctx.createImageData(w, rows)
    const data = img.data
    const halves = [0, 0, 0]
    for (let py = 0; py < rows; py++) {
      const t = py / (rows - 1)
      for (let l = 0; l < 3; l++) halves[l] = (layers[l][0] + (layers[l][1] - layers[l][0]) * t * t) / 2.6
      // Each row is symmetric: work out the left half and mirror it.
      for (let px = 0; px < w / 2; px++) {
        const dx = Math.abs(px / dpr - BEAM_HALF)
        let a = 0
        let r = 0
        let g = 0
        let b = 0
        for (let l = 0; l < 3; l++) {
          const q = dx / halves[l]
          const la = layers[l][3] * Math.exp(-q * q)
          const rgb = layers[l][2]
          a += la
          r += rgb[0] * la
          g += rgb[1] * la
          b += rgb[2] * la
        }
        if (a < 0.002) continue
        const left = (py * w + px) * 4
        const right = (py * w + w - 1 - px) * 4
        data[left] = data[right] = r / a
        data[left + 1] = data[right + 1] = g / a
        data[left + 2] = data[right + 2] = b / a
        data[left + 3] = data[right + 3] = Math.min(1, a) * 255
      }
    }
    sctx.putImageData(img, 0, 0)
    octx.imageSmoothingQuality = 'high'
    octx.drawImage(small, 0, 0, w, rows, 0, 0, w, h)
    return out
  }

  function beam(bottom: number, power: number) {
    if (!beamImage || bottom <= 0) return
    c.globalAlpha = Math.min(1, power / 1.5)
    const sourceHeight = Math.min(beamImage.height, Math.round(bottom * dpr))
    c.drawImage(beamImage, 0, 0, beamImage.width, sourceHeight, beamX - BEAM_HALF, 0, BEAM_HALF * 2, sourceHeight / dpr)
    c.globalAlpha = 1
  }

  // A point `s` px along the outline from the impact, heading left (-1) or right (+1):
  // along the top edge, round the corner, down the side, then back along the bottom.
  function along(s: number, dir: -1 | 1): [number, number] {
    const corner = dir < 0 ? boxLeft + RADIUS : boxRight - RADIUS
    const flat = Math.abs(corner - beamX)
    if (s <= flat) return [beamX + dir * s, impactY]
    const arc = (RADIUS * Math.PI) / 2
    if (s <= flat + arc) {
      const a = (s - flat) / RADIUS
      return [corner + dir * Math.sin(a) * RADIUS, impactY + RADIUS - Math.cos(a) * RADIUS]
    }
    if (s <= flat + arc + sideLength) return [corner + dir * RADIUS, impactY + RADIUS + (s - flat - arc)]
    const past = s - flat - arc - sideLength
    if (past <= arc) {
      const a = past / RADIUS
      return [corner + dir * Math.cos(a) * RADIUS, boxBottom - RADIUS + Math.sin(a) * RADIUS]
    }
    return [corner - dir * (past - arc), boxBottom]
  }

  // Light running round the outline: each side is one stroke whose colour fades with
  // distance from the impact, softened with a blur, so it has no steps or seams.
  // Blurs are costly, so the full outline is drawn once per layout and stamped each frame.
  function renderWrap() {
    const out = document.createElement('canvas')
    out.width = Math.max(1, Math.round(wrapW * dpr))
    out.height = Math.max(1, Math.round(wrapH * dpr))
    const o = out.getContext('2d')
    if (!o) return null
    o.setTransform(dpr, 0, 0, dpr, -wrapX * dpr, -wrapY * dpr)
    o.globalCompositeOperation = 'lighter'
    o.lineJoin = 'round'
    o.lineCap = 'round'

    // One unbroken loop: out to the right and round to the meeting point, then back
    // round the left. A single path never paints over itself, so there are no seams.
    const loop = new Path2D()
    loop.moveTo(beamX, impactY)
    for (let s = 3; s < halfLoop; s += 3) loop.lineTo(...along(s, 1))
    for (let s = halfLoop; s > 0; s -= 3) loop.lineTo(...along(s, -1))
    loop.closePath()

    const far = Math.hypot(Math.max(beamX - boxLeft, boxRight - beamX), boxBottom - impactY)
    const falloff = Math.max(beamX - boxLeft, boxRight - beamX, 260) * 3
    const fade = (rgb: string, alpha: number) => {
      const g = o.createRadialGradient(beamX, impactY, 0, beamX, impactY, far)
      for (let i = 0; i <= 24; i++) {
        const r = (i / 24) * far
        g.addColorStop(i / 24, `rgba(${rgb}, ${Math.min(1, alpha * Math.exp(-r / falloff)).toFixed(4)})`)
      }
      return g
    }

    // The glow is pure blur: the line itself is drawn far off-canvas and only its
    // shadow lands here, so the glow has no hard-edged band in it.
    const OFF = 100000
    for (const [blur, rgb, alpha, passes] of [
      [70, '255, 110, 20', 1, 5],
      [26, '255, 145, 40', 1, 4],
      [8, '255, 200, 130', 1, 2],
    ] as const) {
      o.save()
      o.translate(-OFF, 0)
      o.strokeStyle = fade('255, 255, 255', alpha * WRAP_STRENGTH)
      o.lineWidth = 3
      o.shadowColor = `rgb(${rgb})`
      o.shadowBlur = blur * dpr
      o.shadowOffsetX = OFF * dpr
      for (let i = 0; i < passes; i++) o.stroke(loop)
      o.restore()
    }

    // A thin bright rim right on the edge.
    o.strokeStyle = fade('255, 236, 210', WRAP_STRENGTH)
    o.lineWidth = 1.5
    o.stroke(loop)
    return out
  }

  // `spread` (0 to 1) reveals the light outward from the impact with a soft edge.
  function wrap(spread: number, power: number, flash: number) {
    if (!wrapImage) return
    const strength = Math.min(1, (power * (0.85 + 0.5 * flash)) / WRAP_STRENGTH)
    const far = Math.hypot(Math.max(beamX - boxLeft, boxRight - beamX), boxBottom - impactY) + 40
    let image: HTMLCanvasElement = wrapImage
    if (spread < 1 && scratch) {
      const r = Math.max(1, spread * far)
      const sctx = scratch
      sctx.setTransform(1, 0, 0, 1, 0, 0)
      sctx.globalCompositeOperation = 'copy'
      sctx.drawImage(wrapImage, 0, 0)
      sctx.globalCompositeOperation = 'destination-in'
      sctx.setTransform(dpr, 0, 0, dpr, -wrapX * dpr, -wrapY * dpr)
      const mask = sctx.createRadialGradient(beamX, impactY, 0, beamX, impactY, r + 24)
      mask.addColorStop(0, '#000')
      mask.addColorStop(Math.max(0, (r - 40) / (r + 24)), '#000')
      mask.addColorStop(1, 'rgba(0,0,0,0)')
      sctx.fillStyle = mask
      sctx.fillRect(wrapX, wrapY, wrapW, wrapH)
      image = sctx.canvas
    }
    c.globalAlpha = strength
    c.drawImage(image, wrapX, wrapY, wrapW, wrapH)
    c.globalAlpha = 1

    // While the light is still spreading, its front burns brighter.
    if (spread < 1) {
      const r = spread * far
      for (const sideX of [boxLeft, boxRight]) {
        const dx = Math.abs(sideX - beamX)
        const front: [number, number] =
          r <= dx ? [beamX + Math.sign(sideX - beamX) * r, impactY] : [sideX, impactY + Math.sqrt(r * r - dx * dx)]
        if (front[1] < boxBottom - RADIUS) glow(front[0], front[1], 44, 44, soft('255, 180, 90', 1, '255, 245, 230'))
      }
    }
  }

  function spawnSparks(count: number, spread: number) {
    for (let i = 0; i < count; i++) {
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * Math.PI * 0.95
      const speed = 60 + Math.random() * 260
      sparks.push({
        x: beamX + (Math.random() - 0.5) * spread,
        y: impactY,
        vx: Math.cos(angle) * speed * 1.6,
        vy: Math.sin(angle) * speed,
        life: 0,
        max: 0.6 + Math.random() * 1.2,
        size: 0.6 + Math.random() * 1.6,
      })
    }
  }

  function draw(now: number) {
    const t = now - start
    const dt = Math.min((now - lastFrame) / 1000, 0.05)
    lastFrame = now
    c.clearRect(0, 0, width, height)
    c.globalCompositeOperation = 'lighter'

    const charge = clamp01(t / CHARGE_MS)
    const blast = clamp01((t - CHARGE_MS) / BLAST_MS)
    const sinceImpact = t - CHARGE_MS - BLAST_MS
    const spread = easeOut(clamp01(sinceImpact / SPREAD_MS))
    // 1 while lively, easing to 0 as it settles into a still glow.
    const lively = sinceImpact > 0 ? clamp01((SETTLE_MS - sinceImpact) / CALM_MS) : 1
    // A slow, steady hum rather than random jitter.
    const hum = 1 + 0.04 * lively * Math.sin(now / 260)

    // 1. Charging: a hot spot at the top that swells.
    const chargeGlow = charge * charge * hum
    glow(beamX, 0, 60 + 220 * chargeGlow, 40 + 240 * chargeGlow, soft('255, 150, 40', 1 * chargeGlow, '255, 248, 235'))
    if (charge < 1) {
      // A thin stub reaching down as it builds, fading out at the tip.
      glow(beamX, 0, 4 + 5 * chargeGlow, 30 + 170 * chargeGlow, soft('255, 196, 120', 1.2 * chargeGlow, '255, 255, 255'))
    }

    if (blast > 0) {
      const pulse = sinceImpact > 0 ? boomPulse(sinceImpact) * lively : 0
      const flash = sinceImpact > 0 ? Math.exp(-sinceImpact / 260) : 0
      const power = Math.min(1.5, 1.05 * hum + 0.4 * pulse + 0.7 * flash)

      // 2. Blast: the beam shoots down to the console.
      const tip = impactY * easeIn(blast)
      beam(tip, power)
      if (blast < 1) {
        // A hot leading edge so the beam reads as travelling, not wiping.
        glow(beamX, tip, 54, 100, soft('255, 180, 90', 1, '255, 255, 255'))
      }

      if (sinceImpact > 0) {
        if (!lit) {
          lit = true
          device.classList.add('is-lit')
          if (!reduceMotion) spawnSparks(180, 40)
        }

        // 3. Wrap: light runs out along the top edge, round the corners and down the sides.
        wrap(spread, power, flash)
        // A broad flare above the impact, like light bouncing off the console.
        glow(beamX, impactY, 480 + 140 * flash, 190 + 90 * flash, soft('255, 130, 35', 0.45 * power))
        // A hot spot where the beam hits.
        glow(beamX, impactY, 140 + 70 * flash, 40 + 30 * flash + 14 * pulse, soft('255, 180, 90', power, '255, 255, 255'))

        if (!reduceMotion && Math.random() < lively) spawnSparks(pulse > 0.95 * lively ? 36 : Math.random() < 0.7 ? 2 : 1, 80)
      }
    }

    // Sparks fly off the impact point and fall back.
    for (let i = sparks.length - 1; i >= 0; i--) {
      const s = sparks[i]
      s.life += dt
      if (s.life > s.max) {
        sparks.splice(i, 1)
        continue
      }
      s.vy += 380 * dt
      s.vx *= 0.985
      s.x += s.vx * dt
      s.y += s.vy * dt
      if (s.y > impactY) continue
      const a = 1 - s.life / s.max
      c.fillStyle = `rgba(255, ${170 + Math.round(70 * a)}, ${90 + Math.round(120 * a)}, ${a})`
      c.beginPath()
      c.arc(s.x, s.y, s.size, 0, Math.PI * 2)
      c.fill()
    }

    c.globalCompositeOperation = 'source-over'
  }

  let settled = false

  function loop(now: number) {
    draw(now)
    // Once settled and the last sparks have fallen, the final frame stays on screen.
    if (now - start > CHARGE_MS + BLAST_MS + SETTLE_MS && sparks.length === 0) {
      settled = true
      frame = 0
      return
    }
    frame = visible ? requestAnimationFrame(loop) : 0
  }

  function relayout() {
    if (!layout()) return
    if (reduceMotion || settled) draw(performance.now())
  }
  layout()
  new ResizeObserver(relayout).observe(document.body)
  // The web fonts change how wide the headline is.
  document.fonts?.ready.then(relayout)

  if (reduceMotion) {
    // No charge-up or blast: show the beam already landed, once.
    start = performance.now() - CHARGE_MS - BLAST_MS - SETTLE_MS - 1000
    draw(performance.now())
    device.classList.add('is-lit')
    return
  }

  // Stop drawing while the beam is scrolled out of view.
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting
    if (visible && !frame && !settled) {
      lastFrame = performance.now()
      frame = requestAnimationFrame(loop)
    }
  }).observe(canvas)

  start = performance.now()
  frame = requestAnimationFrame(loop)
}
