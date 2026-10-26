// record — capture an asa-media fragment's motion as a seamless looping MP4 and GIF, deterministically.
// The page's requestAnimationFrame is replaced by a queue this script runs once per frame at an exact
// timestamp (every ASA engine reads time only from that argument), so the same fragment always gives
// the same frames. No API key, network blocked. Needs ffmpeg on PATH.
// Frame-stepped capture, the seam check and the encode settings are adapted from the design-to-motion
// skill in github.com/elayadesign/ai-design-skills (MIT).
//
//   media.sh record <fragmentOutDir> [--seconds N] [--fps N] [--width px] [--aspect W:H]
//                   [--crossfade s] [--also 1:1,9:16] [--out dir] [--keep-frames] [--no-fit]
//
// Writes <out>/{<id>.mp4, <id>.gif, <id>-<W>x<H>.mp4…, contact.png, recording.json} and prints one JSON line.
import { execFileSync } from 'node:child_process'
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const asaDir = process.env.ASA_DIR
if (!asaDir) throw new Error('ASA_DIR is not set (media.sh sets it).')
const asaRequire = createRequire(join(asaDir, 'package.json'))

// Per engine: default loop length, capture rate and how the loop's seam is closed.
const DEFAULTS: Record<string, { seconds: number; fps: number; crossfade: number }> = {
  'ascii-motion': { seconds: 0, fps: 12, crossfade: 0 }, // exact: its frame list cycles (media.json)
  'mirror-hero': { seconds: 8, fps: 30, crossfade: 1 }, // the shader never repeats, so crossfade
  'screen-fx': { seconds: 4, fps: 30, crossfade: 0.5 }, // grain scrolls per frame
  lens: { seconds: 6, fps: 30, crossfade: 0 }, // a closed cursor path returns to the same frame
}

// Installed before any page script: rAF callbacks wait until __asaFrame(t) runs them at time t.
const CLOCK = `(() => {
  let queue = [], next = 1
  window.requestAnimationFrame = (cb) => { queue.push([next, cb]); return next++ }
  window.cancelAnimationFrame = (handle) => { queue = queue.filter(([id]) => id !== handle) }
  window.__asaFrame = (t) => { const run = queue; queue = []; for (const [, cb] of run) cb(t) }
})()`

function num(name: string, value: string | undefined, min: number, max: number): number | undefined {
  if (value === undefined) return undefined
  const n = Number(value)
  if (!Number.isFinite(n) || n < min || n > max) throw new Error(`--${name} must be a number from ${min} to ${max}`)
  return n
}

function ratio(value: string): number {
  const m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(value)
  if (!m || !Number(m[1]) || !Number(m[2])) throw new Error(`aspect must look like 16:9, got "${value}"`)
  return Number(m[1]) / Number(m[2])
}

/** Only ever clears a directory this script wrote before (marked by recording.json). */
function prepareOut(out: string) {
  if (existsSync(out)) {
    if (existsSync(join(out, 'recording.json'))) rmSync(out, { recursive: true, force: true })
    else if (readdirSync(out).length) throw new Error(`${out} is not empty and is not a previous recording; pass --out`)
  }
  mkdirSync(join(out, 'frames'), { recursive: true })
  mkdirSync(join(out, 'loop'), { recursive: true })
}

const { createCanvas, loadImage } = asaRequire('@napi-rs/canvas')
const decode = async (path: string) => loadImage(readFileSync(path))
async function pixels(path: string): Promise<Uint8ClampedArray> {
  const image = await decode(path)
  const ctx = createCanvas(image.width, image.height).getContext('2d')
  ctx.drawImage(image, 0, 0)
  return ctx.getImageData(0, 0, image.width, image.height).data
}
/** PSNR over RGB in dB; Infinity when identical. */
async function psnr(a: string, b: string): Promise<number> {
  const [x, y] = await Promise.all([pixels(a), pixels(b)])
  if (x.length !== y.length) return 0
  let sum = 0
  for (let i = 0; i < x.length; i += 4) for (let k = 0; k < 3; k++) { const d = x[i + k] - y[i + k]; sum += d * d }
  return sum ? 10 * Math.log10(255 ** 2 / (sum / (x.length * 0.75))) : Infinity
}
const db = (value: number) => (value === Infinity ? 'inf' : Math.round(value * 10) / 10)
const frameName = (i: number) => `${String(i).padStart(5, '0')}.png`
const ffmpeg = (args: string[]) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args])

let browser: any
try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      seconds: { type: 'string' }, fps: { type: 'string' }, width: { type: 'string' }, aspect: { type: 'string' },
      crossfade: { type: 'string' }, also: { type: 'string' }, out: { type: 'string' }, 'keep-frames': { type: 'boolean' }, 'no-fit': { type: 'boolean' },
    },
  })
  const [dir] = positionals
  if (!dir || positionals.length !== 1) throw new Error('usage: media.sh record <fragmentOutDir> [--seconds N] [--fps N] [--width px] [--aspect W:H] [--crossfade s] [--also 1:1,9:16] [--out dir] [--keep-frames] [--no-fit]')
  const metaPath = join(dir, 'media.json')
  if (!existsSync(metaPath)) throw new Error(`${metaPath} not found; regenerate the fragment with this version of media.sh`)
  const meta = JSON.parse(readFileSync(metaPath, 'utf8'))
  if (meta.engine === 'ascii-art') throw new Error('ascii-art is static; use its still.png')
  const defaults = DEFAULTS[meta.engine]
  if (!defaults) throw new Error(`cannot record engine "${meta.engine}"`)
  try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }) } catch { throw new Error('ffmpeg is required on PATH') }

  const exact = meta.loop?.exact === true
  const fps = num('fps', values.fps, 1, 60) ?? defaults.fps
  // ascii-motion steps when 1000/FPS ms have passed; other capture rates would alias its frame timing.
  if (exact && fps % meta.loop.fps) throw new Error(`--fps must be a multiple of ${meta.loop.fps} for ${meta.engine}`)
  if (exact && values.seconds) throw new Error(`${meta.engine} loops every ${meta.loop.frames / meta.loop.fps}s; --seconds does not apply`)
  const seconds = exact ? meta.loop.frames / meta.loop.fps : num('seconds', values.seconds, 1, 30) ?? defaults.seconds
  // Loops that return to their first frame on their own (frame list, closed cursor path) need no crossfade.
  const closed = exact || meta.engine === 'lens'
  const crossfade = closed ? 0 : num('crossfade', values.crossfade, 0, seconds / 2) ?? defaults.crossfade
  const width = Math.round(num('width', values.width, 320, 1920) ?? 1280)
  const aspectValue = values.aspect ?? (meta.engine === 'ascii-motion' ? '16:9' : undefined)
  const aspect = aspectValue ? ratio(aspectValue) : undefined
  const also = (values.also ?? '').split(',').map((s) => s.trim()).filter(Boolean).map((value) => ({ value, r: ratio(value) }))
  const loopFrames = Math.round(seconds * fps)
  const fadeFrames = Math.round(crossfade * fps)
  const out = resolve(values.out ?? join(dir, 'record'))
  prepareOut(out)

  // The fragment on a bare stage in its own background; --aspect boxes it and centres it.
  // Text (ascii-motion) also centres horizontally; imagery keeps its full width.
  const text = meta.engine === 'ascii-motion'
  const box = aspect ? `height:${Math.round(width / aspect)}px;display:flex;flex-direction:column;justify-content:center;${text ? 'align-items:center;' : ''}` : ''
  writeFileSync(join(out, 'capture.html'), `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:${meta.background}}#asa-record-stage{width:${width}px;${box}overflow:hidden}</style></head><body><div id="asa-record-stage">${readFileSync(join(dir, 'fragment.html'), 'utf8')}</div></body></html>`)

  const { chromium } = asaRequire('playwright')
  // SwiftShader gives headless WebGL (mirror-hero) without a GPU.
  browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] })
  const open = async (height: number) => {
    const page = await browser.newPage({ viewport: { width, height } })
    await page.addInitScript(CLOCK)
    await page.route(/^https?:/, (route: any) => route.abort())
    await page.goto(pathToFileURL(join(out, 'capture.html')).href, { waitUntil: 'load' })
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(300) // data-URI images decode and engines start (their loops wait on __asaFrame)
    return page
  }
  // Measure the stage, then reload at its exact size so resize observers never fire mid-capture.
  let page = await open(1000)
  const height = Math.ceil((await page.locator('#asa-record-stage').boundingBox()).height)
  await page.close()
  page = await open(height)
  // The fragment sizes its text for a page; a video of it should fill the frame. The poster shown at
  // load is the finished line, so scale it to ~72% of the width, capped at 60% of the height.
  if (text && !values['no-fit']) {
    await page.evaluate(([w, h]: number[]) => {
      const pre = document.querySelector<HTMLElement>('.asa-ascii-motion')!
      const rect = pre.getBoundingClientRect()
      pre.style.fontSize = `${parseFloat(getComputedStyle(pre).fontSize) * Math.min((w * 0.72) / rect.width, (h * 0.6) / rect.height)}px`
    }, [width, height])
  }

  const lens = meta.engine === 'lens'
  if (lens && !(await page.evaluate(() => matchMedia('(hover: hover) and (pointer: fine)').matches))) throw new Error('the capture browser does not report a fine pointer; the lens would not show')
  // A figure-eight that closes after exactly one loop, so frame N equals frame 0.
  const cursor = (i: number) => { const a = (2 * Math.PI * i) / loopFrames; return [width / 2 + width * 0.32 * Math.sin(a), height / 2 + height * 0.28 * Math.sin(2 * a)] }
  if (lens) { await page.mouse.move(...cursor(0)); await page.waitForTimeout(300) } // let the .18s fade-in finish

  // Exact: frames 0..N, frame N proves the seam. Crossfade: N + fade frames to blend the tail into the head.
  const captured = closed ? loopFrames + 1 : loopFrames + fadeFrames
  for (let i = 0; i < captured; i++) {
    if (lens) await page.mouse.move(...cursor(i))
    // A 1e-9 stretch keeps whole steps from landing a float hair below an engine's 1000/FPS threshold.
    await page.evaluate((t: number) => (window as any).__asaFrame(t), (i * 1000 / fps) * (1 + 1e-9))
    await page.screenshot({ path: join(out, 'frames', frameName(i)), clip: { x: 0, y: 0, width, height } })
  }
  await browser.close()
  browser = undefined

  // Assemble the loop. With a crossfade the loop is frames[X..N) then frames[N+j] fading into frames[j],
  // so its last frame is frames[X-1] and it wraps to its first, frames[X]: neighbours in the capture.
  const frame = (i: number) => join(out, 'frames', frameName(i))
  const loop = (i: number) => join(out, 'loop', frameName(i))
  let seamPsnr: number
  if (fadeFrames) {
    for (let i = fadeFrames; i < loopFrames; i++) copyFileSync(frame(i), loop(i - fadeFrames))
    for (let j = 0; j < fadeFrames; j++) {
      const [tail, head] = await Promise.all([decode(frame(loopFrames + j)), decode(frame(j))])
      const canvas = createCanvas(tail.width, tail.height)
      const ctx = canvas.getContext('2d')
      ctx.drawImage(tail, 0, 0)
      ctx.globalAlpha = (j + 1) / fadeFrames
      ctx.drawImage(head, 0, 0)
      writeFileSync(loop(loopFrames - fadeFrames + j), canvas.encodeSync('png'))
    }
    seamPsnr = await psnr(loop(loopFrames - 1), loop(0))
  } else {
    for (let i = 0; i < loopFrames; i++) copyFileSync(frame(i), loop(i))
    seamPsnr = closed ? await psnr(frame(loopFrames), frame(0)) : await psnr(loop(loopFrames - 1), loop(0))
  }
  // A crossfaded seam should look like any other step; sample ordinary neighbours for comparison.
  const steps: number[] = []
  for (let k = 0; k < 8; k++) { const i = Math.floor(((k + 0.5) * (loopFrames - 1)) / 8); steps.push(await psnr(loop(i), loop(i + 1))) }
  steps.sort((a, b) => a - b)
  const adjacent = steps[Math.floor(steps.length / 2)]
  const method = closed ? 'exact' : fadeFrames ? 'crossfade' : 'cut'
  const seamOk = method === 'exact' ? seamPsnr === Infinity : seamPsnr >= Math.min(adjacent, 60) - 3

  // Encode. MP4s fit a 1920px long side (social upload limits) at even dimensions for H.264;
  // the GIF keeps frame timing that centiseconds can express.
  const input = ['-framerate', String(fps), '-i', join(out, 'loop', '%05d.png')]
  const k = 'min(1\\,1920/max(iw\\,ih))'
  const even = `scale=w='trunc(iw*${k}/2)*2':h='trunc(ih*${k}/2)*2':flags=lanczos`
  const h264 = ['-c:v', 'libx264', '-preset', 'slow', '-crf', '15', '-pix_fmt', 'yuv420p', '-movflags', '+faststart']
  const mp4 = join(out, `${meta.id}.mp4`)
  const gif = join(out, `${meta.id}.gif`)
  ffmpeg([...input, '-vf', even, ...h264, mp4])
  const gifFps = fps <= 20 ? fps : fps % 15 === 0 ? 15 : 20
  ffmpeg([...input, '-filter_complex', `fps=${gifFps},scale=${Math.min(960, width)}:-2:flags=lanczos,split[a][b];[a]palettegen=max_colors=192:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4:diff_mode=rectangle`, '-loop', '0', gif])
  // Extra aspects: text (ascii-motion) is letterboxed so no glyph is cut; imagery is centre-cropped.
  const extras = also.map(({ value, r }) => {
    const fit = meta.engine === 'ascii-motion'
      ? `pad='max(iw\\,ceil(ih*${r}))':'max(ih\\,ceil(iw/${r}))':(ow-iw)/2:(oh-ih)/2:color=${meta.background}`
      : `crop='min(iw\\,trunc(ih*${r}))':'min(ih\\,trunc(iw/${r}))'`
    const path = join(out, `${meta.id}-${value.replace(':', 'x')}.mp4`)
    ffmpeg([...input, '-vf', `${fit},${even}`, ...h264, path])
    return { aspect: value, fit: meta.engine === 'ascii-motion' ? 'pad' : 'crop', mp4: path }
  })

  // Contact sheet: eight evenly spaced loop frames, first and last included, 4 × 2.
  const picks = Array.from({ length: 8 }, (_, k) => Math.round((k * (loopFrames - 1)) / 7))
  const thumbW = 400
  const thumbH = Math.round((thumbW * height) / width)
  const sheet = createCanvas(thumbW * 4, thumbH * 2)
  const sctx = sheet.getContext('2d')
  for (const [k, i] of picks.entries()) sctx.drawImage(await decode(loop(i)), (k % 4) * thumbW, Math.floor(k / 4) * thumbH, thumbW, thumbH)
  const contactSheet = join(out, 'contact.png')
  writeFileSync(contactSheet, sheet.encodeSync('png'))
  if (!values['keep-frames']) for (const sub of ['frames', 'loop']) rmSync(join(out, sub), { recursive: true, force: true })

  const kb = (path: string) => Math.round(statSync(path).size / 1024)
  const report = {
    ok: seamOk, engine: meta.engine, id: meta.id, seconds, fps, frames: loopFrames, width: width - (width % 2), height: height - (height % 2),
    seam: { method, psnr: db(seamPsnr), adjacentPsnr: db(adjacent), ok: seamOk, ...(fadeFrames ? { crossfadeSeconds: crossfade } : {}) },
    mp4, mp4KB: kb(mp4), gif, gifKB: kb(gif), gifFps, also: extras, contactSheet,
  }
  writeFileSync(join(out, 'recording.json'), JSON.stringify(report, null, 2))
  console.log(JSON.stringify({ ...report, recording: join(out, 'recording.json') }))
  if (!seamOk) process.exitCode = 1
} catch (err) {
  await browser?.close()
  console.log(JSON.stringify({ ok: false, error: String((err as Error)?.message ?? err) }))
  process.exit(1)
}
