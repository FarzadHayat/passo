// Run: pnpm build && pnpm preview --port 4799, then node scripts/record-demo.mjs (DRAFT=1 for a quick low-res pass).
// Set CHROME to a Chromium binary if Playwright's own browser is not installed.
// Writes demo-video/passo-demo.mp4 (gitignored).
//
// A 9:16 demo reel in three parts, every frame photographed on a virtual clock:
//   1. The landing page, full screen. The laser charges and strikes the screenshot (with a synthesized laser sound).
//   2. The screenshot shrinks into a phone and becomes the live app.
//   3. The app in the phone, with its own Web Audio output captured sample-exact: AudioContext is
//      swapped for an OfflineAudioContext whose currentTime follows the page's fake clock.
// Then a cross-fade to an outro card.
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const APP_URL = process.env.APP_URL || 'http://localhost:4799'
const OUT = process.env.OUT || path.resolve('demo-video')
const DRAFT = process.env.DRAFT === '1'
const PUBLIC = new globalThis.URL('../public/', import.meta.url)
const FPS = 30
const OUTPUT = { width: 1440, height: 2560 }
// The landing page is shown full screen at 9:16. The app is shown in a phone of about 1:2.
const LANDING_VIEW = { width: 405, height: 720 }
const APP_VIEW = { width: 405, height: 810 }
const LANDING_CAPTURE = DRAFT ? 1 : 4
const APP_CAPTURE = DRAFT ? 1 : 3
const QUALITY = DRAFT ? 60 : 92
const SCREEN = { x: 320, y: 372, width: 800, height: 1600, radius: 96 }
const BEZEL = 16, BAND = 7
// The laser charges for 2.2s and lands at 2.52s (see src/landing/laser.ts).
const LASER_IMPACT = 2.52
const LANDING_SECONDS = 4.0
const MORPH_SECONDS = 1.2
const OUTRO_SECONDS = 3.2, OUTRO_FADE = 0.6
const EXE = process.env.CHROME || undefined

const name = DRAFT ? 'passo-demo-draft' : 'passo-demo'
const L = path.join(OUT, 'frames')
const dirs = { landing: path.join(L, name, 'landing'), morph: path.join(L, name, 'morph'), app: path.join(L, name, 'app') }
for (const dir of Object.values(dirs)) {
  fs.rmSync(dir, { recursive: true, force: true })
  fs.mkdirSync(dir, { recursive: true })
}

const PREPARE = `
document.addEventListener('DOMContentLoaded', () => {
  const style = document.createElement('style')
  style.textContent = '*, *::before, *::after { transition: none !important; animation: none !important; scroll-behavior: auto !important; caret-color: transparent !important; }'
  document.head.appendChild(style)
})
try { localStorage.clear() } catch {}
`

const AUDIO_SHIM = `
(() => {
  const RATE = 48000, MAX_SECONDS = 90
  window.__passoCtxs = []
  function VirtualAudioContext() {
    const ctx = new OfflineAudioContext(2, RATE * MAX_SECONDS, RATE)
    Object.defineProperty(ctx, 'currentTime', { get: () => Math.max(0, (performance.now() - (window.__p0 ?? performance.now())) / 1000) })
    Object.defineProperty(ctx, 'state', { get: () => 'running' })
    ctx.resume = () => Promise.resolve()
    ctx.suspend = () => Promise.resolve()
    ctx.close = () => Promise.resolve()
    window.__passoCtxs.push(ctx)
    return ctx
  }
  window.AudioContext = VirtualAudioContext
  window.webkitAudioContext = VirtualAudioContext
})();
`

const LIFT = `
const lift = (el) => {
  if (!el.hasAttribute('popover')) {
    el.setAttribute('popover', 'manual')
    Object.assign(el.style, { inset: 'auto', border: '0', padding: '0', overflow: 'visible' })
  }
  if (!el.matches(':popover-open')) el.showPopover()
}`

// Phosphor "hand-pointing" fill icon (MIT), white with an outline, on a stick that runs off screen.
const CURSOR_JS = `([x, y]) => {
  ${LIFT}
  let c = document.getElementById('demo-cursor')
  if (!c) {
    c = document.createElement('div')
    c.id = 'demo-cursor'
    c.innerHTML = '<svg width="40" height="40" viewBox="0 0 256 256" style="overflow:visible;transform:rotate(-35deg);transform-origin:17.5px 2.5px">' +
      '<line x1="150" y1="205" x2="150" y2="4500" stroke="#140a00" stroke-width="64" stroke-linecap="round"/>' +
      '<line x1="150" y1="205" x2="150" y2="4500" stroke="#f5a442" stroke-width="40" stroke-linecap="round"/>' +
      '<path fill="#fff" stroke="#140a00" stroke-width="16" stroke-linejoin="round" paint-order="stroke" d="M224,104v50.93c0,46.2-36.85,84.55-83,85.06A83.71,83.71,0,0,1,80.6,215.4C58.79,192.33,34.15,136,34.15,136a16,16,0,0,1,6.53-22.23c7.66-4,17.1-.84,21.4,6.62l21,36.44a6.09,6.09,0,0,0,6,3.09l.12,0A8.19,8.19,0,0,0,96,151.74V32a16,16,0,0,1,16.77-16c8.61.4,15.230,7.82,15.23,16.43V104a8,8,0,0,0,8.53,8,8.17,8.17,0,0,0,7.47-8.25V88a16,16,0,0,1,16.77-16c8.61.4,15.23,7.82,15.23,16.43V112a8,8,0,0,0,8.53,8,8.17,8.17,0,0,0,7.47-8.25v-7.28c0-8.610,6.62-16,15.23-16.43A16,16,0,0,1,224,104Z"/></svg>'
    Object.assign(c.style, { position: 'fixed', marginLeft: '-17px', marginTop: '-3px', pointerEvents: 'none', background: 'transparent', zIndex: 2147483647, filter: 'drop-shadow(0 2px 3px rgba(0,0,0,0.45))' })
    document.body.appendChild(c)
  }
  lift(c)
  c.style.left = x + 'px'
  c.style.top = y + 'px'
}`

const RIPPLE_JS = `([x, y, p]) => {
  ${LIFT}
  let d = document.getElementById('demo-ripple')
  if (!d) {
    d = document.createElement('div')
    d.id = 'demo-ripple'
    Object.assign(d.style, { position: 'fixed', width: '44px', height: '44px', marginLeft: '-22px', marginTop: '-22px', borderRadius: '50%', pointerEvents: 'none', background: 'rgba(255,255,255,0.55)', boxShadow: '0 0 0 3px rgba(0,0,0,0.25)', zIndex: 2147483646 })
    document.body.appendChild(d)
  }
  lift(d)
  d.style.left = x + 'px'; d.style.top = y + 'px'
  d.style.transform = 'scale(' + (0.6 + p) + ')'
  d.style.opacity = String(1 - p)
}`

const browser = await chromium.launch({ executablePath: EXE })
const stepMs = (frame) => Math.round(((frame + 1) * 1000) / FPS) - Math.round((frame * 1000) / FPS)
const ease = (p) => (p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2)
const clamp01 = (t) => Math.min(1, Math.max(0, t))

// Opens a page on a paused fake clock, so its animations start on the first photographed frame.
async function openPaused(view, capture, url, initScripts) {
  const context = await browser.newContext({ viewport: view, deviceScaleFactor: capture, isMobile: true, hasTouch: true, colorScheme: 'dark', locale: 'en-US' })
  for (const content of initScripts) await context.addInitScript({ content })
  const page = await context.newPage()
  await page.clock.install({ time: new Date('2026-11-28T10:00:00') })
  await page.clock.pauseAt(new Date('2026-11-28T10:00:01'))
  await page.goto(url)
  await page.evaluate(() => document.fonts.ready)
  await page.evaluate(() => Promise.all([...document.images].map((img) => img.decode().catch(() => {}))))
  const cdp = await context.newCDPSession(page)
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: view.width, height: view.height, deviceScaleFactor: capture, mobile: true })
  return { context, page, cdp }
}

// ---- 1. Landing page, full screen ----
const landing = await openPaused(LANDING_VIEW, LANDING_CAPTURE, `${APP_URL}/`, [PREPARE])
const deviceRect = await landing.page.evaluate(() => {
  const r = document.querySelector('#device img').getBoundingClientRect()
  return { x: r.x, y: r.y, width: r.width, height: r.height }
})
let landingFrames = 0
for (let i = 0, n = Math.round(LANDING_SECONDS * FPS); i < n; i++) {
  const shot = await landing.cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: QUALITY, optimizeForSpeed: true })
  fs.writeFileSync(path.join(dirs.landing, String(i).padStart(5, '0') + '.jpg'), Buffer.from(shot.data, 'base64'))
  await landing.page.clock.runFor(stepMs(i))
  landingFrames += 1
}
const lastLanding = path.join(dirs.landing, String(landingFrames - 1).padStart(5, '0') + '.jpg')
await landing.context.close()

// ---- 3. The app, recorded before the morph so the morph can land on its first frame ----
// Start on the slowest groove, chosen through saved settings so no tap shows on camera.
const START_STYLE = `try { localStorage.setItem('passo:v1', JSON.stringify({ settings: { styleId: 'lyrical-flow' }, theme: 'dark' })) } catch {}`
const app = await openPaused(APP_VIEW, APP_CAPTURE, `${APP_URL}/app/`, [AUDIO_SHIM, PREPARE, START_STYLE])
const page = app.page
await page.evaluate(() => { window.__p0 = performance.now() })
let frame = 0
let cursor = [APP_VIEW.width * 0.66, APP_VIEW.height * 0.4]
let showCursor = false
const taps = []
const now = () => frame / FPS

async function snap() {
  if (showCursor) await page.evaluate(`(${CURSOR_JS})(${JSON.stringify(cursor)})`)
  const shot = await app.cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: QUALITY, optimizeForSpeed: true })
  fs.writeFileSync(path.join(dirs.app, String(frame).padStart(5, '0') + '.jpg'), Buffer.from(shot.data, 'base64'))
  await page.clock.runFor(stepMs(frame))
  frame += 1
}
async function hold(seconds) {
  await page.evaluate(() => document.getElementById('demo-ripple')?.remove())
  for (let i = 0, n = Math.round(seconds * FPS); i < n; i++) await snap()
}
async function moveCursor(x, y, seconds = 0.45) {
  const [fx, fy] = cursor
  if (Math.hypot(x - fx, y - fy) < 2) return
  const n = Math.max(1, Math.round(seconds * FPS))
  for (let i = 1; i <= n; i++) {
    const e = 1 - (1 - i / n) ** 3
    cursor = [fx + (x - fx) * e, fy + (y - fy) * e]
    await snap()
  }
}
async function touch(locator, { move = 0.45, ripple = 0.3 } = {}) {
  const box = await locator.boundingBox()
  const x = box.x + box.width / 2, y = box.y + box.height / 2
  await moveCursor(x, y, move)
  await page.evaluate(`(${RIPPLE_JS})(${JSON.stringify([x, y, 0])})`)
  taps.push(now())
  await locator.tap({ noWaitAfter: true })
  const n = Math.max(1, Math.round(ripple * FPS))
  for (let i = 0; i < n; i++) {
    await page.evaluate(`(${RIPPLE_JS})(${JSON.stringify([x, y, i / n])})`)
    await snap()
  }
  await page.evaluate(() => document.getElementById('demo-ripple')?.remove())
}
const btn = (label) => page.getByRole('button', { name: label, exact: true })

// The story: start slow, then climb through the grooves and push the tempo.
const appStill = path.join(L, `${name}-app-first.jpg`)
fs.writeFileSync(appStill, Buffer.from((await app.cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: QUALITY })).data, 'base64'))
await hold(0.3)
showCursor = true
await moveCursor(APP_VIEW.width * 0.6, APP_VIEW.height * 0.8, 0.35)
await touch(btn('Play groove'))
await hold(3.6)
await touch(btn('Social Zouk, 82 BPM'))
await hold(3.2)
await touch(btn('Classic Lambada, 94 BPM'))
await hold(2.6)
await touch(btn('Increase tempo by 1 BPM'))
for (let i = 0; i < 9; i++) {
  await hold(0.08)
  await touch(btn('Increase tempo by 1 BPM'), { move: 0.08, ripple: 0.2 })
}
await hold(0.8)
await moveCursor(APP_VIEW.width * 0.72, APP_VIEW.height * 0.62, 0.6)
await hold(3.2)
const appSeconds = now()

// Keep the groove running through the outro, unseen, so the music can fade out.
for (let i = 0, n = Math.round(OUTRO_SECONDS * FPS); i < n; i++) {
  await page.clock.runFor(stepMs(frame))
  frame += 1
}

const wavB64 = await page.evaluate(async (seconds) => {
  const ctxs = window.__passoCtxs
  const ctx = ctxs[ctxs.length - 1]
  const buf = await ctx.startRendering()
  const len = Math.min(buf.length, Math.ceil(seconds * buf.sampleRate))
  const ch = [buf.getChannelData(0), buf.getChannelData(1)]
  const data = new DataView(new ArrayBuffer(44 + len * 4))
  const w = (o, s) => { for (let i = 0; i < s.length; i++) data.setUint8(o + i, s.charCodeAt(i)) }
  w(0, 'RIFF'); data.setUint32(4, 36 + len * 4, true); w(8, 'WAVE'); w(12, 'fmt ')
  data.setUint32(16, 16, true); data.setUint16(20, 1, true); data.setUint16(22, 2, true)
  data.setUint32(24, buf.sampleRate, true); data.setUint32(28, buf.sampleRate * 4, true)
  data.setUint16(32, 4, true); data.setUint16(34, 16, true); w(36, 'data'); data.setUint32(40, len * 4, true)
  for (let i = 0; i < len; i++) for (let c = 0; c < 2; c++) {
    const s = Math.max(-1, Math.min(1, ch[c][i]))
    data.setInt16(44 + i * 4 + c * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true)
  }
  const bytes = new Uint8Array(data.buffer)
  let bin = ''
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000))
  return btoa(bin)
}, appSeconds + OUTRO_SECONDS + 1)
const appWav = path.join(L, `${name}-app.wav`)
fs.writeFileSync(appWav, Buffer.from(wavB64, 'base64'))
await app.context.close()

// ---- Static layers ----
async function shoot(html, file, viewport, transparent = false, scale = 1) {
  const c = await browser.newContext({ viewport, deviceScaleFactor: scale })
  const p = await c.newPage()
  await p.setContent(html, { waitUntil: 'networkidle' })
  await p.evaluate(() => document.fonts.ready)
  await p.screenshot({ path: file, omitBackground: transparent })
  await c.close()
}
const rect = (inset) => ({ x: SCREEN.x - inset, y: SCREEN.y - inset, width: SCREEN.width + 2 * inset, height: SCREEN.height + 2 * inset, radius: SCREEN.radius + inset })
const rr = ({ x, y, width: w, height: h, radius: r }) => `M${x + r},${y} H${x + w - r} A${r},${r} 0 0 1 ${x + w},${y + r} V${y + h - r} A${r},${r} 0 0 1 ${x + w - r},${y + h} H${x + r} A${r},${r} 0 0 1 ${x},${y + h - r} V${y + r} A${r},${r} 0 0 1 ${x + r},${y} Z`
const body = rect(BEZEL + BAND), bezel = rect(BEZEL)
const side = (x, top, h) => `<rect x="${x}" y="${body.y + top}" width="7" height="${h}" rx="3" fill="url(#tv)"/>`
const phoneSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${OUTPUT.width}" height="${OUTPUT.height}"><defs>
<linearGradient id="th" x1="0" x2="1"><stop offset="0" stop-color="#9a9488"/><stop offset="0.12" stop-color="#4a4640"/><stop offset="0.5" stop-color="#2c2a26"/><stop offset="0.88" stop-color="#4a4640"/><stop offset="1" stop-color="#9a9488"/></linearGradient>
<linearGradient id="tv" x1="0" x2="1"><stop offset="0" stop-color="#3a3731"/><stop offset="0.5" stop-color="#8b8579"/><stop offset="1" stop-color="#3a3731"/></linearGradient></defs>
${side(body.x - 6, 250, 70)}${side(body.x - 6, 370, 130)}${side(body.x - 6, 530, 130)}${side(body.x + body.width - 1, 420, 200)}
<path fill-rule="evenodd" fill="url(#th)" d="${rr(body)} ${rr(bezel)}"/>
<path fill-rule="evenodd" fill="#050505" d="${rr(bezel)} ${rr(SCREEN)}"/>
<path fill="none" stroke="rgba(255,255,255,0.10)" stroke-width="2" d="${rr(bezel)}"/></svg>`
const phonePng = path.join(L, 'phone.png'), maskPng = path.join(L, 'mask.png'), bgPng = path.join(L, 'background.png'), outroPng = path.join(L, 'outro.png')
await shoot(`<body style="margin:0;background:transparent">${phoneSvg}</body>`, phonePng, OUTPUT, true)
await shoot(`<body style="margin:0;background:#000"><div style="width:${SCREEN.width}px;height:${SCREEN.height}px;border-radius:${SCREEN.radius}px;background:#fff"></div></body>`, maskPng, { width: SCREEN.width, height: SCREEN.height })
const grain = `<svg xmlns='http://www.w3.org/2000/svg' width='400' height='400'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.55 0'/></filter><rect width='400' height='400' filter='url(#n)'/></svg>`
await shoot(`<body style="margin:0;width:${OUTPUT.width}px;height:${OUTPUT.height}px;position:relative;overflow:hidden;background:#14161a">
<div style="position:absolute;inset:0;background:radial-gradient(60% 40% at 88% 6%, rgba(255,140,40,0.30), transparent 70%),radial-gradient(55% 38% at 6% 50%, rgba(45,212,170,0.16), transparent 70%),radial-gradient(65% 42% at 92% 96%, rgba(255,110,30,0.22), transparent 70%)"></div>
<div style="position:absolute;left:${body.x}px;top:${body.y}px;width:${body.width}px;height:${body.height}px;border-radius:${body.radius}px;box-shadow:0 50px 110px rgba(0,0,0,0.65)"></div>
<div style="position:absolute;inset:0;opacity:0.08;mix-blend-mode:screen;background:url(&quot;data:image/svg+xml;utf8,${encodeURIComponent(grain)}&quot;)"></div></body>`, bgPng, OUTPUT)

const icon = 'data:image/svg+xml;base64,' + fs.readFileSync(new globalThis.URL('favicon.svg', PUBLIC)).toString('base64')
await shoot(`<html><head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@600;700&family=Inter:wght@400;600&display=block"></head>
<body style="margin:0;width:405px;height:720px;background:#14161a;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#eef0f3;
 background-image:radial-gradient(70% 42% at 50% 46%, rgba(255,140,40,0.20), transparent 70%)">
 <div style="display:flex;align-items:center;gap:16px"><img src="${icon}" width="56" height="56" style="border-radius:14px">
 <div style="font:700 46px/1 'Chakra Petch',sans-serif;letter-spacing:0.14em">PASSO</div></div>
 <div style="margin-top:22px;font:400 18px/1.4 Inter,sans-serif;color:#aab0b8;text-align:center">A groovebox for Zouk and Lambada</div>
 <div style="margin-top:34px;font:600 19px/1 Inter,sans-serif;color:#ff9a3c">passo.farzadhayat.dev</div></body></html>`, outroPng, { width: 405, height: 720 }, false, 4)

// ---- 2. Morph: the landing screenshot shrinks into the phone and becomes the app ----
{
  const k = OUTPUT.width / LANDING_VIEW.width
  const from = { x: deviceRect.x * k, y: deviceRect.y * k, width: deviceRect.width * k, height: deviceRect.height * k, radius: 14 * k }
  const to = SCREEN
  const src = (file) => 'data:image/' + (file.endsWith('.png') ? 'png' : file.endsWith('.webp') ? 'webp' : 'jpeg') + ';base64,' + fs.readFileSync(file).toString('base64')
  const stage = path.join(L, 'stage.html')
  fs.writeFileSync(stage, `<!doctype html><body style="margin:0;width:${OUTPUT.width}px;height:${OUTPUT.height}px;position:relative;overflow:hidden;background:#14161a">
<img src="${src(bgPng)}" style="position:absolute;inset:0">
<img id="landing" src="${src(lastLanding)}" style="position:absolute;inset:0;width:${OUTPUT.width}px;height:${OUTPUT.height}px">
<div id="dev" style="position:absolute;overflow:hidden;background:#1e2126">
  <img id="shot" src="${src(new globalThis.URL('groovebox.webp', PUBLIC).pathname)}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover">
  <img id="appimg" src="${src(appStill)}" style="position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:top;opacity:0">
</div>
<img id="phone" src="${src(phonePng)}" style="position:absolute;inset:0;opacity:0">
</body>`)
  const c = await browser.newContext({ viewport: OUTPUT, deviceScaleFactor: 1 })
  const p = await c.newPage()
  await p.goto('file://' + stage)
  await p.evaluate(() => Promise.all([...document.images].map((img) => img.decode())))
  const n = Math.round(MORPH_SECONDS * FPS)
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1)
    const e = ease(t)
    const lerp = (a, b) => a + (b - a) * e
    // The phone's bezel and band grow around the moving screen, then the real phone frame takes over.
    await p.evaluate(({ r, landing, shot, glow, phone, ring }) => {
      const dev = document.getElementById('dev')
      Object.assign(dev.style, { left: r.x + 'px', top: r.y + 'px', width: r.width + 'px', height: r.height + 'px', borderRadius: r.radius + 'px',
        boxShadow: `0 0 0 ${ring.bezel}px #050505, 0 0 0 ${ring.body}px #3a3731, 0 40px 120px rgba(0,0,0,0.6), 0 -20px 160px -30px rgba(255,140,40,${glow})` })
      document.getElementById('landing').style.opacity = landing
      document.getElementById('shot').style.opacity = shot
      document.getElementById('appimg').style.opacity = 1 - shot
      document.getElementById('phone').style.opacity = phone
    }, {
      r: { x: lerp(from.x, to.x), y: lerp(from.y, to.y), width: lerp(from.width, to.width), height: lerp(from.height, to.height), radius: lerp(from.radius, to.radius) },
      landing: 1 - clamp01(t / 0.55),
      shot: 1 - clamp01((t - 0.35) / 0.25),
      glow: (0.75 * (1 - clamp01(t / 0.7))).toFixed(3),
      phone: clamp01((t - 0.85) / 0.15),
      ring: { bezel: BEZEL * e, body: (BEZEL + BAND) * e },
    })
    await p.screenshot({ path: path.join(dirs.morph, String(i).padStart(5, '0') + '.png') })
  }
  await c.close()
}
await browser.close()

// ---- Export ----
const ff = (...args) => execFileSync('ffmpeg', ['-nostdin', '-y', '-loglevel', 'error', ...args], { stdio: 'inherit' })
const enc = (final) => DRAFT ? ['-preset', 'ultrafast', '-crf', '30'] : final ? ['-preset', 'slow', '-crf', '16'] : ['-preset', 'fast', '-crf', '10']
const loopImg = (f, t) => ['-loop', '1', '-framerate', String(FPS), '-t', String(t), '-i', f]
const size = `scale=${OUTPUT.width}:${OUTPUT.height}:flags=lanczos,fps=${FPS},format=yuv420p,setsar=1`
const landingMp4 = path.join(L, `${name}-landing.mp4`), morphMp4 = path.join(L, `${name}-morph.mp4`), appMp4 = path.join(L, `${name}-app.mp4`)
ff('-framerate', String(FPS), '-i', path.join(dirs.landing, '%05d.jpg'), '-vf', size, '-c:v', 'libx264', ...enc(false), landingMp4)
ff('-framerate', String(FPS), '-i', path.join(dirs.morph, '%05d.png'), '-vf', size, '-c:v', 'libx264', ...enc(false), morphMp4)
ff('-framerate', String(FPS), '-i', path.join(dirs.app, '%05d.jpg'), ...loopImg(phonePng, appSeconds + 1), ...loopImg(maskPng, appSeconds + 1), ...loopImg(bgPng, appSeconds + 1),
  '-filter_complex', [
    `[0:v]scale=${SCREEN.width}:${SCREEN.height}:flags=lanczos,fps=${FPS},format=yuv420p[s]`,
    '[2:v]format=gray[m]', '[s][m]alphamerge[screen]', `[3:v]fps=${FPS},format=yuv420p[g]`,
    `[g][screen]overlay=${SCREEN.x}:${SCREEN.y}:shortest=1[p]`, '[p][1:v]overlay=shortest=1,format=yuv420p,setsar=1[main]'].join(';'),
  '-map', '[main]', '-c:v', 'libx264', ...enc(false), '-pix_fmt', 'yuv420p', appMp4)

const morphSeconds = Math.round(MORPH_SECONDS * FPS) / FPS
const landingSeconds = landingFrames / FPS
const appStart = landingSeconds + morphSeconds
const mainSeconds = appStart + appSeconds
const totalSeconds = mainSeconds + OUTRO_SECONDS - OUTRO_FADE
const joinedMp4 = path.join(L, `${name}-joined.mp4`), videoMp4 = path.join(L, `${name}-video.mp4`)
ff('-i', landingMp4, '-i', morphMp4, '-i', appMp4, '-filter_complex', '[0:v][1:v][2:v]concat=n=3:v=1[v]', '-map', '[v]', '-c:v', 'libx264', ...enc(false), '-pix_fmt', 'yuv420p', joinedMp4)
ff('-i', joinedMp4, ...loopImg(outroPng, OUTRO_SECONDS), '-filter_complex', [
  `[0:v]fps=${FPS},format=yuv420p[a]`, `[1:v]${size}[o]`,
  `[a][o]xfade=transition=fade:duration=${OUTRO_FADE}:offset=${(mainSeconds - OUTRO_FADE).toFixed(3)}[v]`].join(';'),
  '-map', '[v]', '-c:v', 'libx264', ...enc(true), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', videoMp4)

// Laser: a low hum that swells while the beam charges (pitch rises gently, phase integrated so it
// never "pews"), then a lightning zap as it strikes, and a fading shimmer.
const chargeT = LASER_IMPACT - 0.32
const laserCharge = `st(0,min(t/${chargeT},1));st(1,2*PI*(48*t+30*t*t/(2*${chargeT})));` +
  `(sin(ld(1))*0.5+sin(2*ld(1))*0.22+sin(3*ld(1))*0.08)*ld(0)*ld(0)*if(lt(t,${LASER_IMPACT}),1,exp(-(t-${LASER_IMPACT})*9))*(1+0.15*sin(2*PI*7*t))` +
  `+(random(5)*2-1)*0.05*ld(0)*ld(0)*ld(0)*if(lt(t,${LASER_IMPACT}),1,0)`
// The strike: a sharp electric crack, a buzzing zap, sparse crackles, and a low thunder rumble.
// random(n) keeps its seed in variable n, so each noise source has its own slot.
const laserHit = 'st(0,2*PI*(38*t+20*(1-exp(-4*t))/4));' +
  '(random(1)*2-1)*exp(-t*30)*0.85' +
  '+if(gt(sin(2*PI*90*t),0),1,-1)*(0.55+0.45*random(2))*exp(-t*9)*0.22' +
  '+gt(random(3),0.985)*(random(4)*2-1)*exp(-t*3.5)*1.1' +
  '+sin(ld(0))*exp(-t*2.2)*0.7*(1-exp(-t*200))'
const laserHum = 'sin(2*PI*110*t)*0.08*exp(-t*1.1)*(1+0.3*sin(2*PI*1.35*t))+sin(2*PI*165*t)*0.04*exp(-t*1.4)'
const hitMs = Math.round(LASER_IMPACT * 1000)
const tapInputs = taps.flatMap(() => ['-f', 'lavfi', '-t', '0.15', '-i', 'aevalsrc=sin(2*PI*200*t)*exp(-t*55)*0.6+sin(2*PI*100*t)*exp(-t*40)*0.35:s=48000'])
const tapGraph = taps.map((t, i) => { const ms = Math.round((appStart + t) * 1000); return `[${i + 4}:a]aformat=channel_layouts=stereo,lowpass=f=700,volume=0.45,adelay=${ms}|${ms}[t${i}]` })
const appMs = Math.round(appStart * 1000)
const audioWav = path.join(L, `${name}-audio.wav`)
ff('-i', appWav,
  '-f', 'lavfi', '-t', String(LASER_IMPACT + 0.6), '-i', `aevalsrc='${laserCharge}':s=48000`,
  '-f', 'lavfi', '-t', '2.5', '-i', `aevalsrc='${laserHit}':s=48000`,
  '-f', 'lavfi', '-t', '3.5', '-i', `aevalsrc='${laserHum}':s=48000`,
  ...tapInputs, '-filter_complex', [
    `[0:a]aformat=channel_layouts=stereo,adelay=${appMs}|${appMs},atrim=0:${totalSeconds.toFixed(3)},afade=t=out:st=${(mainSeconds - 0.2).toFixed(2)}:d=${(totalSeconds - mainSeconds + 0.2).toFixed(2)}[app]`,
    '[1:a]aformat=channel_layouts=stereo,lowpass=f=900,volume=0.8[charge]',
    `[2:a]aformat=channel_layouts=stereo,lowpass=f=9000,volume=0.9,adelay=${hitMs}|${hitMs}[hit]`,
    `[3:a]aformat=channel_layouts=stereo,volume=0.9,adelay=${hitMs}|${hitMs}[hum]`,
    ...tapGraph,
    `[app][charge][hit][hum]${taps.map((_, i) => `[t${i}]`).join('')}amix=inputs=${taps.length + 4}:normalize=0:duration=first,alimiter=limit=0.95[a]`].join(';'),
  '-map', '[a]', audioWav)
const final = path.join(OUT, `${name}.mp4`)
ff('-i', videoMp4, '-i', audioWav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', final)
fs.writeFileSync(path.join(OUT, `${name}-meta.json`), JSON.stringify({ landingSeconds, morphSeconds, appStart, mainSeconds, totalSeconds, taps }, null, 2))
console.log('wrote', final, { landingSeconds, appStart, mainSeconds, totalSeconds })
