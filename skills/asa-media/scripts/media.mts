// media — build ASA's provider-free media fragments in an identity's palette and capture a still.
// No API key, no image provider, network blocked: subjects come from a local --image or the identity's
// own token pattern / monogram.
//
//   media.sh <engine> <outDir> (--identity <archetypeId> | --ds design-system.json) [engine flags]
//   engines: ascii-art | ascii-motion | mirror-hero | lens | screen-fx
//
// Writes <outDir>/{fragment.html, preview.html, still.png} and prints one JSON status line.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { extname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const asaDir = process.env.ASA_DIR
if (!asaDir) throw new Error('ASA_DIR is not set (media.sh sets it).')
const load = (rel: string) => import(pathToFileURL(join(asaDir, rel)).href)
const asaRequire = createRequire(join(asaDir, 'package.json'))

const ENGINES = ['ascii-art', 'ascii-motion', 'mirror-hero', 'lens', 'screen-fx'] as const
// ascii-motion cycles a fixed frame list, so its loop is exactly ASCII_FRAMES / ASCII_FPS seconds.
const ASCII_FRAMES = 36
const ASCII_FPS = 12
const IMAGE_MIME: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' }

function num(name: string, value: string | undefined): number | undefined {
  if (value === undefined) return undefined
  const n = Number(value)
  if (!Number.isFinite(n)) throw new Error(`--${name} must be a number`)
  return n
}

/** "16:9" → "16 / 9" (CSS aspect-ratio). */
function aspectCss(aspect: string | undefined): string | undefined {
  if (!aspect) return undefined
  const m = /^(\d+(?:\.\d+)?):(\d+(?:\.\d+)?)$/.exec(aspect)
  if (!m) throw new Error(`--aspect must look like 16:9, got "${aspect}"`)
  return `${m[1]} / ${m[2]}`
}

function imageBytes(path: string): { bytes: Buffer; dataUri: string } {
  if (!existsSync(path)) throw new Error(`--image not found: ${path}`)
  const mime = IMAGE_MIME[extname(path).toLowerCase()]
  if (!mime) throw new Error('--image must be .png, .jpg or .webp')
  const bytes = readFileSync(path)
  return { bytes, dataUri: `data:${mime};base64,${bytes.toString('base64')}` }
}

/** A decodable on-brand monogram for ascii-art when no --image is given (what ASA's MCP server uses). */
function monogram(ds: any): Buffer {
  const { createCanvas } = asaRequire('@napi-rs/canvas')
  const canvas = createCanvas(400, 300)
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = ds.tokens.color.bg.hex
  ctx.fillRect(0, 0, 400, 300)
  ctx.fillStyle = ds.tokens.color.accent.hex
  ctx.font = 'bold 200px sans-serif'
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText((ds.meta.name[0] ?? 'A').toUpperCase(), 200, 150)
  return canvas.encodeSync('png')
}

function previewHtml(ds: any, fragment: string): string {
  const c = ds.tokens.color
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<style>body{margin:0;padding:32px;background:${c.bg.hex};color:${c.fg.hex}}#asa-media-stage{max-width:1100px;margin:0 auto}</style>
</head><body><div id="asa-media-stage">${fragment}</div></body></html>`
}

/** Screenshot the fragment itself under reduced motion: every ASA engine holds one defined still frame there. */
async function captureStill(html: string, pngPath: string): Promise<void> {
  const { chromium } = asaRequire('playwright')
  const browser = await chromium.launch()
  try {
    const context = await browser.newContext({ viewport: { width: 1164, height: 800 }, reducedMotion: 'reduce' })
    const page = await context.newPage()
    await page.route(/^https?:/, (route: any) => route.abort())
    await page.setContent(html, { waitUntil: 'load' })
    await page.evaluate(() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))))
    await page.locator('#asa-media-stage').screenshot({ path: pngPath })
  } finally {
    await browser.close()
  }
}

try {
  const [engine, outDir, ...rest] = process.argv.slice(2)
  if (!engine || !outDir || !(ENGINES as readonly string[]).includes(engine)) {
    throw new Error(`usage: media.sh <${ENGINES.join('|')}> <outDir> (--identity <archetypeId> | --ds ds.json) [flags]`)
  }
  const { values } = parseArgs({
    args: rest,
    options: {
      identity: { type: 'string' },
      ds: { type: 'string' },
      id: { type: 'string' },
      image: { type: 'string' },
      aspect: { type: 'string' },
      label: { type: 'string' },
      // ascii-art
      cols: { type: 'string' },
      style: { type: 'string' },
      color: { type: 'string' },
      'cell-shape': { type: 'string' },
      'retro-palette': { type: 'string' },
      transparent: { type: 'boolean' },
      cover: { type: 'boolean' },
      invert: { type: 'boolean' },
      // ascii-motion
      text: { type: 'string' },
      effect: { type: 'string' },
      'font-max': { type: 'string' },
      // mirror-hero
      segments: { type: 'string' },
      height: { type: 'string' },
      // lens
      zoom: { type: 'string' },
      diameter: { type: 'string' },
      // screen-fx
      preset: { type: 'string' },
      intensity: { type: 'string' },
    },
  })

  let ds: any
  if (values.ds) {
    ds = JSON.parse(readFileSync(values.ds, 'utf8'))
  } else if (values.identity) {
    const { getArchetype } = await load('src/core/archetypes/index.ts')
    const { resolveDesignSystem } = await load('src/core/design-system/index.ts')
    const archetype = getArchetype(values.identity)
    if (!archetype) throw new Error(`unknown identity "${values.identity}"; run asa-identity list`)
    ds = resolveDesignSystem(archetype)
  } else {
    throw new Error('pass --identity <archetypeId> or --ds design-system.json')
  }
  const c = ds.tokens.color
  const id = values.id ?? `${engine}-${createHash('sha256').update(JSON.stringify([ds.meta.id, values])).digest('hex').slice(0, 8)}`
  const label = values.label ?? `${ds.meta.name} ${engine}`
  const aspect = aspectCss(values.aspect)
  const image = values.image ? imageBytes(values.image) : undefined

  let fragment: string
  if (engine === 'ascii-art') {
    const { renderAsciiArt } = await load('src/core/bench/ascii-art.ts')
    const result = await renderAsciiArt(image?.bytes ?? monogram(ds), {
      id,
      label,
      palette: [c.accent.hex, c.fg.hex, c.muted.hex, c.surface.hex],
      background: c.bg.hex,
      ...(values.cols ? { cols: num('cols', values.cols) } : {}),
      ...(values.aspect ? { aspect: values.aspect } : {}),
      ...(values.style ? { selector: values.style } : {}),
      ...(values.color ? { color: values.color } : {}),
      ...(values['cell-shape'] ? { cellShape: values['cell-shape'] } : {}),
      ...(values['retro-palette'] ? { retroPalette: values['retro-palette'] } : {}),
      ...(values.transparent ? { transparent: true } : {}),
      ...(values.cover ? { cover: true } : {}),
      ...(values.invert ? { invert: true } : {}),
    })
    fragment = result.fragment
  } else if (engine === 'ascii-motion') {
    const { generateAsciiMotion, buildAsciiMotionFragment } = await load('src/core/bench/ascii.ts')
    const { toAsciiBrief } = await load('src/core/design-system/projections/toAsciiBrief.ts')
    const brief = toAsciiBrief(ds)
    const effect = values.effect ?? brief.effect
    if (effect !== 'typewriter' && effect !== 'glitch') throw new Error('--effect must be typewriter or glitch')
    const frames = generateAsciiMotion(values.text?.trim() || brief.text, { effect, frames: ASCII_FRAMES })
    fragment = buildAsciiMotionFragment(frames, {
      id, fps: ASCII_FPS, fg: c.accent.hex, fontFamily: ds.tokens.typography.monoFamily.family.join(', '),
      ...(values['font-max'] ? { fontMax: num('font-max', values['font-max']) } : {}),
    })
  } else if (engine === 'mirror-hero') {
    const { buildMirrorHeroFragment } = await load('src/core/bench/mirror-hero.ts')
    fragment = buildMirrorHeroFragment({
      id, label, bg: c.bg.hex, accent: c.accent.hex, fg: c.fg.hex,
      ...(values.segments ? { segments: num('segments', values.segments) } : {}),
      ...(values.height ? { height: num('height', values.height) } : {}),
      ...(aspect ? { aspectCss: aspect } : {}),
      ...(values.transparent ? { transparent: true } : {}),
    })
  } else if (engine === 'lens') {
    const { buildLensFragment, tokenLensPatternDataUri } = await load('src/core/bench/lens-fragment.ts')
    const url = image?.dataUri ?? tokenLensPatternDataUri({ bg: c.bg.hex, accent: c.accent.hex, fg: c.fg.hex })
    fragment = buildLensFragment(url, {
      id, label, accent: c.accent.hex,
      ...(values.zoom ? { zoom: num('zoom', values.zoom) } : {}),
      ...(values.diameter ? { diameter: num('diameter', values.diameter) } : {}),
      ...(aspect ? { aspectCss: aspect } : {}),
    })
  } else {
    const { buildScreenFxFragment, SCREEN_FX_PRESETS, SCREEN_FX_PRESET_NAMES, scaleChain } = await load('src/core/bench/screen-fx.ts')
    const { tokenLensPatternDataUri } = await load('src/core/bench/lens-fragment.ts')
    const preset = values.preset ?? 'crt'
    if (!SCREEN_FX_PRESET_NAMES.includes(preset)) throw new Error(`--preset must be one of ${SCREEN_FX_PRESET_NAMES.join(', ')}`)
    fragment = buildScreenFxFragment({
      id, label, bg: c.bg.hex,
      imageUrl: image?.dataUri ?? tokenLensPatternDataUri({ bg: c.bg.hex, accent: c.accent.hex, fg: c.fg.hex }),
      chain: scaleChain(SCREEN_FX_PRESETS[preset], num('intensity', values.intensity) ?? 1),
      ...(values.height ? { height: num('height', values.height) } : {}),
      ...(aspect ? { aspectCss: aspect } : {}),
    })
  }

  mkdirSync(outDir, { recursive: true })
  const out = (name: string) => resolve(outDir, name)
  const preview = previewHtml(ds, fragment)
  writeFileSync(out('fragment.html'), fragment)
  writeFileSync(out('preview.html'), preview)
  // What `media.sh record` needs to know about this fragment's motion.
  writeFileSync(out('media.json'), JSON.stringify({
    engine, id, background: c.bg.hex,
    loop: engine === 'ascii-motion' ? { exact: true, frames: ASCII_FRAMES, fps: ASCII_FPS } : null,
  }, null, 2))
  await captureStill(preview, out('still.png'))
  console.log(JSON.stringify({
    ok: true, engine, id, identity: ds.meta.archetypeId, fragmentBytes: fragment.length,
    source: image ? 'image' : engine === 'ascii-art' ? 'monogram' : engine === 'lens' || engine === 'screen-fx' ? 'token-pattern' : 'tokens',
    fragment: out('fragment.html'), preview: out('preview.html'), still: out('still.png'),
  }))
} catch (err) {
  console.log(JSON.stringify({ ok: false, error: String((err as Error)?.message ?? err) }))
  process.exit(1)
}
