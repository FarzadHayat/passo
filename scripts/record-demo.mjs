// Run: pnpm build && pnpm preview --port 4799, then node scripts/record-demo.mjs (DRAFT=1 for a quick low-res pass).
// Writes demo-video/passo-demo.mp4 (gitignored).
// Records a phone-framed 9:16 demo of Passo, frame by frame on a virtual clock.
// The app's own Web Audio output is captured sample-exact: AudioContext is swapped for an
// OfflineAudioContext whose currentTime follows the page's fake clock, rendered at the end.
import { chromium } from 'playwright'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

const APP_URL = process.env.APP_URL || 'http://localhost:4799'
const OUT = process.env.OUT || path.resolve('demo-video')
const DRAFT = process.env.DRAFT === '1'
const VIEW = { width: 405, height: 810 }
const CAPTURE = DRAFT ? 1 : 3
const QUALITY = DRAFT ? 60 : 92
const FPS = 30
const OUTPUT = { width: 1440, height: 2560 }
const SCREEN = { x: 320, y: 372, width: 800, height: 1600, radius: 96 }
const BEZEL = 16, BAND = 7
const OUTRO_SECONDS = 3.2, OUTRO_FADE = 0.6
const EXE = process.env.CHROME || undefined

const name = DRAFT ? 'passo-demo-draft' : 'passo-demo'
const framesDir = path.join(OUT, 'frames', name)
fs.rmSync(framesDir, { recursive: true, force: true })
fs.mkdirSync(framesDir, { recursive: true })

const AUDIO_SHIM = `
(() => {
  const RATE = 48000, MAX_SECONDS = 120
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
document.addEventListener('DOMContentLoaded', () => {
  const style = document.createElement('style')
  style.textContent = '*, *::before, *::after { transition: none !important; animation: none !important; scroll-behavior: auto !important; caret-color: transparent !important; }'
  document.head.appendChild(style)
})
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
      '<path fill="#fff" stroke="#140a00" stroke-width="16" stroke-linejoin="round" paint-order="stroke" d="M224,104v50.93c0,46.2-36.85,84.55-83,85.06A83.71,83.71,0,0,1,80.6,215.4C58.79,192.33,34.15,136,34.15,136a16,16,0,0,1,6.53-22.230c7.66-4,17.1-.84,21.4,6.62l21,36.44a6.09,6.09,0,0,0,6,3.09l.12,0A8.19,8.19,0,0,0,96,151.740V32a16,16,0,0,1,16.77-16c8.61.4,15.23,7.82,15.23,16.43V104a8,8,0,0,0,8.53,8,8.17,8.17,0,0,0,7.47-8.25V88a16,16,0,0,1,16.77-16c8.61.4,15.23,7.82,15.23,16.43V112a8,8,0,0,0,8.53,8,8.17,8.17,0,0,0,7.47-8.25v-7.28c0-8.61,6.62-16,15.23-16.43A16,16,0,0,1,224,104Z"/></svg>'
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
const context = await browser.newContext({ viewport: VIEW, deviceScaleFactor: CAPTURE, isMobile: true, hasTouch: true, colorScheme: 'dark', locale: 'en-US' })
await context.addInitScript({ content: AUDIO_SHIM })
// Fresh settings every run.
await context.addInitScript({ content: 'try { localStorage.clear() } catch {}' })
const page = await context.newPage()
await page.clock.install()
await page.goto(`${APP_URL}/app/`)
await page.evaluate(() => document.fonts.ready)
await page.waitForTimeout(500)
await page.clock.pauseAt(Date.now() + 1000)
await page.evaluate(() => { window.__p0 = performance.now() })
const cdp = await context.newCDPSession(page)
await cdp.send('Emulation.setDeviceMetricsOverride', { width: VIEW.width, height: VIEW.height, deviceScaleFactor: CAPTURE, mobile: true })

let frame = 0
let cursor = [VIEW.width * 0.62, VIEW.height * 0.42]
const taps = []
const now = () => frame / FPS

async function snap() {
  await page.evaluate(`(${CURSOR_JS})(${JSON.stringify(cursor)})`)
  const shot = await cdp.send('Page.captureScreenshot', { format: 'jpeg', quality: QUALITY, optimizeForSpeed: true })
  fs.writeFileSync(path.join(framesDir, String(frame).padStart(5, '0') + '.jpg'), Buffer.from(shot.data, 'base64'))
  // Advance the page clock to the next frame's time (whole ms, no drift).
  const next = Math.round(((frame + 1) * 1000) / FPS) - Math.round((frame * 1000) / FPS)
  frame += 1
  await page.clock.runFor(next)
}
async function hold(seconds) {
  await page.evaluate(() => document.getElementById('demo-ripple')?.remove())
  for (let i = 0, n = Math.round(seconds * FPS); i < n; i++) await snap()
}
async function moveCursor(x, y, seconds = 0.45) {
  const [fx, fy] = cursor
  if (Math.hypot(x - fx, y - fy) < 2) return
  const n = Math.round(seconds * FPS)
  for (let i = 1; i <= n; i++) {
    const e = 1 - (1 - i / n) ** 3
    cursor = [fx + (x - fx) * e, fy + (y - fy) * e]
    await snap()
  }
}
async function touch(locator, { move = 0.45 } = {}) {
  const box = await locator.boundingBox()
  const x = box.x + box.width / 2, y = box.y + box.height / 2
  await moveCursor(x, y, move)
  await page.evaluate(`(${RIPPLE_JS})(${JSON.stringify([x, y, 0])})`)
  taps.push(now())
  await locator.tap({ noWaitAfter: true })
  const n = Math.round(0.3 * FPS)
  for (let i = 0; i < n; i++) {
    await page.evaluate(`(${RIPPLE_JS})(${JSON.stringify([x, y, i / n])})`)
    await snap()
  }
  await page.evaluate(() => document.getElementById('demo-ripple')?.remove())
}
const btn = (label) => page.getByRole('button', { name: label, exact: true })

// ---- Story ----
await hold(0.8)
await touch(btn('Play groove'))                    // Club Zouk Remix, 74
await hold(4.6)
await touch(btn('Classic Lambada, 94 BPM'))
await hold(4.2)
await touch(btn('Every 16 counts'))
await hold(1.2)
await touch(btn('Increase tempo by 1 BPM'))
await hold(0.25)
await touch(btn('Increase tempo by 1 BPM'), { move: 0.15 })
await hold(0.25)
await touch(btn('Increase tempo by 1 BPM'), { move: 0.15 })
await hold(1.0)
await touch(btn('Ramp'))
await hold(1.4)
await touch(btn('Social Zouk, 82 BPM'))
await hold(5.0)
await moveCursor(VIEW.width * 0.82, VIEW.height * 0.47, 0.6)
await hold(2.4)
const mainSeconds = now()

// Keep the clock (and the groove) running through the outro, unseen, so the music can fade out.
for (let i = 0, n = Math.round(OUTRO_SECONDS * FPS); i < n; i++) {
  const next = Math.round(((frame + 1) * 1000) / FPS) - Math.round((frame * 1000) / FPS)
  frame += 1
  await page.clock.runFor(next)
}
const totalSeconds = mainSeconds + OUTRO_SECONDS - OUTRO_FADE

// Render the app's audio. Only the newest context made sound (the app creates one on first Play).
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
}, totalSeconds + 1)
const appWav = path.join(OUT, 'frames', `${name}-app.wav`)
fs.writeFileSync(appWav, Buffer.from(wavB64, 'base64'))
await context.close()

// ---- Static layers ----
async function shoot(html, file, viewport, transparent = false, scale = 1) {
  const c = await browser.newContext({ viewport, deviceScaleFactor: scale })
  const p = await c.newPage()
  await p.setContent(html)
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
const L = path.join(OUT, 'frames')
const phonePng = path.join(L, 'phone.png'), maskPng = path.join(L, 'mask.png'), bgPng = path.join(L, 'background.png'), outroPng = path.join(L, 'outro.png')
await shoot(`<body style="margin:0;background:transparent">${phoneSvg}</body>`, phonePng, OUTPUT, true)
await shoot(`<body style="margin:0;background:#000"><div style="width:${SCREEN.width}px;height:${SCREEN.height}px;border-radius:${SCREEN.radius}px;background:#fff"></div></body>`, maskPng, { width: SCREEN.width, height: SCREEN.height })
const grain = `<svg xmlns='http://www.w3.org/2000/svg' width='400' height='400'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='0.9' numOctaves='3' stitchTiles='stitch'/><feColorMatrix values='0 0 0 0 1  0 0 0 0 1  0 0 0 0 1  0 0 0 0.55 0'/></filter><rect width='400' height='400' filter='url(#n)'/></svg>`
await shoot(`<body style="margin:0;width:${OUTPUT.width}px;height:${OUTPUT.height}px;position:relative;overflow:hidden;background:#14161a">
<div style="position:absolute;inset:0;background:radial-gradient(60% 40% at 88% 6%, rgba(255,140,40,0.30), transparent 70%),radial-gradient(55% 38% at 6% 50%, rgba(45,212,170,0.16), transparent 70%),radial-gradient(65% 42% at 92% 96%, rgba(255,110,30,0.22), transparent 70%)"></div>
<div style="position:absolute;left:${body.x}px;top:${body.y}px;width:${body.width}px;height:${body.height}px;border-radius:${body.radius}px;box-shadow:0 50px 110px rgba(0,0,0,0.65)"></div>
<div style="position:absolute;inset:0;opacity:0.08;mix-blend-mode:screen;background:url(&quot;data:image/svg+xml;utf8,${encodeURIComponent(grain)}&quot;)"></div></body>`, bgPng, OUTPUT)

// Outro: the landing page's logo and wordmark on the ink background.
{
  const icon = 'data:image/svg+xml;base64,' + fs.readFileSync(new globalThis.URL('../public/favicon.svg', import.meta.url)).toString('base64')
  const c = await browser.newContext({ viewport: { width: 405, height: 720 }, deviceScaleFactor: 4 })
  const p = await c.newPage()
  await p.setContent(`<html><head><link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Chakra+Petch:wght@600;700&family=Inter:wght@400;600&display=block"></head>
<body style="margin:0;width:405px;height:720px;background:#14161a;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#eef0f3;
 background-image:radial-gradient(70% 42% at 50% 46%, rgba(255,140,40,0.20), transparent 70%)">
 <div style="display:flex;align-items:center;gap:16px"><img src="${icon}" width="56" height="56" style="border-radius:14px">
 <div style="font:700 46px/1 'Chakra Petch',sans-serif;letter-spacing:0.14em">PASSO</div></div>
 <div style="margin-top:22px;font:400 18px/1.4 Inter,sans-serif;color:#aab0b8;text-align:center">A groovebox for Zouk and Lambada</div>
 <div style="margin-top:34px;font:600 19px/1 Inter,sans-serif;color:#ff9a3c">passo.farzadhayat.dev</div></body></html>`, { waitUntil: 'networkidle' })
  await p.evaluate(() => document.fonts.ready)
  await p.screenshot({ path: outroPng })
  await c.close()
}
await browser.close()

// ---- Export ----
const ff = (...args) => execFileSync('ffmpeg', ['-nostdin', '-y', '-loglevel', 'error', ...args], { stdio: 'inherit' })
const enc = (final) => DRAFT ? ['-preset', 'ultrafast', '-crf', '30'] : final ? ['-preset', 'slow', '-crf', '16'] : ['-preset', 'fast', '-crf', '10']
const mainMp4 = path.join(L, `${name}-main.mp4`), videoMp4 = path.join(L, `${name}-video.mp4`), audioWav = path.join(L, `${name}-audio.wav`)
const loopImg = (f, t) => ['-loop', '1', '-framerate', String(FPS), '-t', String(t), '-i', f]
ff('-framerate', String(FPS), '-i', path.join(framesDir, '%05d.jpg'), ...loopImg(phonePng, mainSeconds + 1), ...loopImg(maskPng, mainSeconds + 1), ...loopImg(bgPng, mainSeconds + 1),
  '-filter_complex', [
    `[0:v]scale=${SCREEN.width}:${SCREEN.height}:flags=lanczos,fps=${FPS},format=yuv420p[s]`,
    '[2:v]format=gray[m]', '[s][m]alphamerge[screen]', `[3:v]fps=${FPS},format=yuv420p[g]`,
    `[g][screen]overlay=${SCREEN.x}:${SCREEN.y}:shortest=1[p]`, '[p][1:v]overlay=shortest=1,format=yuv420p[main]'].join(';'),
  '-map', '[main]', '-c:v', 'libx264', ...enc(false), '-pix_fmt', 'yuv420p', mainMp4)
ff('-i', mainMp4, ...loopImg(outroPng, OUTRO_SECONDS), '-filter_complex', [
  `[0:v]fps=${FPS},format=yuv420p[a]`, `[1:v]scale=${OUTPUT.width}:${OUTPUT.height}:flags=lanczos,fps=${FPS},format=yuv420p[o]`,
  `[a][o]xfade=transition=fade:duration=${OUTRO_FADE}:offset=${(mainSeconds - OUTRO_FADE).toFixed(3)}[v]`].join(';'),
  '-map', '[v]', '-c:v', 'libx264', ...enc(true), '-pix_fmt', 'yuv420p', '-movflags', '+faststart', videoMp4)

// Soft low tap thuds, mixed under the app's groove. The groove fades out over the outro.
const tapInputs = taps.flatMap(() => ['-f', 'lavfi', '-t', '0.15', '-i', 'aevalsrc=sin(2*PI*200*t)*exp(-t*55)*0.6+sin(2*PI*100*t)*exp(-t*40)*0.35:s=48000'])
const tapGraph = taps.map((t, i) => { const ms = Math.round(t * 1000); return `[${i + 1}:a]aformat=channel_layouts=stereo,lowpass=f=700,volume=0.5,adelay=${ms}|${ms}[t${i}]` })
ff('-i', appWav, ...tapInputs, '-filter_complex', [
  `[0:a]aformat=channel_layouts=stereo,atrim=0:${totalSeconds.toFixed(3)},afade=t=out:st=${(mainSeconds - 0.2).toFixed(2)}:d=${(totalSeconds - mainSeconds + 0.2).toFixed(2)}[app]`,
  ...tapGraph,
  `[app]${taps.map((_, i) => `[t${i}]`).join('')}amix=inputs=${taps.length + 1}:normalize=0:duration=first,alimiter=limit=0.95[a]`].join(';'),
  '-map', '[a]', audioWav)
const final = path.join(OUT, `${name}.mp4`)
ff('-i', videoMp4, '-i', audioWav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-shortest', '-movflags', '+faststart', final)
fs.writeFileSync(path.join(OUT, `${name}-meta.json`), JSON.stringify({ mainSeconds, totalSeconds, taps }, null, 2))
console.log('wrote', final, { mainSeconds, totalSeconds, frames: frame })
