import { createServer, type Server } from 'node:http'
import { readFile, realpath, mkdir, writeFile, stat } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, extname, isAbsolute, join, relative, resolve, sep } from 'node:path'
import { parseArgs } from 'node:util'
import { auditPage } from './audit.mts'
import { auditImagery } from './imagery.mts'
import { auditHeadingWraps, auditLaunch } from './launch.mts'

const mime: Record<string, string> = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.woff': 'font/woff', '.woff2': 'font/woff2', '.mp4': 'video/mp4' }
const contained = (root: string, file: string) => { const part = relative(root, file); return part !== '..' && !part.startsWith(`..${sep}`) && !isAbsolute(part) }

async function serveFile(entry: string, requestedRoot?: string) {
  const root = await realpath(resolve(requestedRoot || dirname(entry)))
  const file = await realpath(resolve(entry))
  if (!contained(root, file) || extname(file).toLowerCase() !== '.html') throw new Error('Input must be an HTML file inside the preview root.')
  const server = createServer(async (request, response) => {
    try {
      const pathname = decodeURIComponent(new URL(request.url || '/', 'http://localhost').pathname)
      if (pathname.split('/').some((part) => part.startsWith('.')) || !['GET', 'HEAD'].includes(request.method || '')) { response.writeHead(403).end(); return }
      let candidate = resolve(root, `.${pathname}`)
      if (!contained(root, candidate)) { response.writeHead(403).end(); return }
      if ((await stat(candidate)).isDirectory()) candidate = join(candidate, 'index.html')
      const actual = await realpath(candidate)
      if (!contained(root, actual) || relative(root, actual).split(sep).some((part) => part.startsWith('.'))) { response.writeHead(403).end(); return }
      const bytes = await readFile(actual)
      response.writeHead(200, { 'Content-Type': mime[extname(actual)] || 'application/octet-stream', 'Cache-Control': 'no-store' })
      response.end(request.method === 'HEAD' ? undefined : bytes)
    } catch { response.writeHead(404).end() }
  })
  await new Promise<void>((done, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', done) })
  const address = server.address()
  if (!address || typeof address === 'string') throw new Error('Preview server did not bind.')
  return { server, url: `http://127.0.0.1:${address.port}/${relative(root, file).split(sep).map(encodeURIComponent).join('/')}` }
}

let server: Server | undefined
let browser: Awaited<ReturnType<typeof import('playwright')['chromium']['launch']>> | undefined
try {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { root: { type: 'string' }, 'allow-origin': { type: 'string', multiple: true }, motion: { type: 'boolean' }, 'require-content-image': { type: 'boolean' }, 'require-launch-ready': { type: 'boolean' } } })
  const [input, output] = positionals
  if (!input || !output || positionals.length !== 2) throw new Error('Usage: preview.sh <index.html|local-url> <outDir> [--root folder] [--allow-origin https://origin] [--motion] [--require-content-image] [--require-launch-ready]')
  if (!process.env.ASA_DIR) throw new Error('Set ASA_DIR or run preview.sh.')
  let target: URL
  if (/^https?:\/\//.test(input)) {
    target = new URL(input)
    if (!['127.0.0.1', 'localhost', '[::1]'].includes(target.hostname) || target.username || target.password) throw new Error('App input must be a local URL without credentials.')
  } else {
    const served = await serveFile(input, values.root)
    server = served.server
    target = new URL(served.url)
  }
  const origins = new Set([target.origin])
  for (const value of values['allow-origin'] || []) {
    const url = new URL(value)
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new Error('--allow-origin must be an exact HTTP(S) origin without credentials, path or query.')
    origins.add(url.origin)
  }
  const { chromium } = createRequire(join(process.env.ASA_DIR, 'package.json'))('playwright')
  browser = await chromium.launch({ headless: true })
  const out = resolve(output)
  await mkdir(out, { recursive: true })
  const viewports: Record<string, unknown> = {}
  let findingCount = 0
  let launch: Awaited<ReturnType<typeof auditLaunch>> & { required: boolean } | undefined
  for (const [id, width, height] of [['compact', 320, 844], ['narrow', 390, 844], ['medium', 768, 1024], ['wide', 1440, 1000]] as const) {
    const page = await browser.newPage({ viewport: { width, height }, reducedMotion: values.motion ? 'no-preference' : 'reduce' })
    // tsx/esbuild keeps names with this helper inside serialized browser callbacks.
    await page.addInitScript('globalThis.__name ??= (value) => value;')
    const runtime = new Set<string>()
    const blocked = new Set<string>()
    const missing = new Set<string>()
    const safeUrl = (url: string) => { try { const parsed = new URL(url); return `${parsed.origin}${parsed.pathname}` } catch { return 'Unknown resource' } }
    page.on('pageerror', (error) => runtime.add(error.name))
    page.on('response', (response) => { if (response.status() >= 400) missing.add(`${response.status()} ${safeUrl(response.url())}`) })
    page.on('requestfailed', (request) => { const url = safeUrl(request.url()); if (!blocked.has(url)) missing.add(url) })
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url())
      if (['data:', 'blob:'].includes(url.protocol) || origins.has(url.origin)) return route.continue()
      blocked.add(safeUrl(url.href))
      return route.abort()
    })
    const response = await page.goto(target.href, { waitUntil: 'load', timeout: 30000 })
    if (!response?.ok()) throw new Error(`Page navigation failed (${response?.status() || 'no response'}).`)
    await page.evaluate(async () => {
      const sleep = (ms: number) => new Promise((done) => setTimeout(done, ms))
      for (let index = 0; index < 80; index++) {
        // Review positioning is immediate even when the page offers smooth navigation.
        scrollTo({ left: 0, top: index * Math.max(400, innerHeight * .8), behavior: 'instant' })
        await sleep(50)
        if (scrollY + innerHeight >= document.documentElement.scrollHeight) break
      }
      await Promise.race([
        Promise.all([document.fonts.ready, ...[...document.images].map((img) => img.decode().catch(() => {}))]),
        sleep(5000).then(() => { throw new Error('Assets did not settle') }),
      ])
      scrollTo({ left: 0, top: 0, behavior: 'instant' })
      await sleep(250)
    }).catch(() => { runtime.add('Page assets or scrolling did not settle') })
    const audit = await page.evaluate(auditPage)
    const imagery = await page.evaluate(auditImagery)
    const headingOrphans = await page.evaluate(auditHeadingWraps)
    if (id === 'wide') {
      launch = { ...await page.evaluate(auditLaunch), required: !!values['require-launch-ready'] }
      findingCount += launch.findings.length + (launch.required ? launch.gaps.length : 0)
    }
    if (values['require-content-image'] && !imagery.openingContentCount) audit.findings.push({ code: 'missing-content-image', detail: 'No substantial loaded local content image near the opening. Logos, icons and gradients do not meet the requested imagery requirement.' })
    if (await page.evaluate(() => document.documentElement.scrollHeight > 50000)) audit.findings.push({ code: 'long-page', detail: 'Page exceeds the bounded scroll review; inspect unvisited sections manually.' })
    for (const detail of runtime) audit.findings.push({ code: 'runtime-error', detail })
    for (const detail of blocked) audit.findings.push({ code: 'blocked-external-resource', detail })
    for (const detail of missing) audit.findings.push({ code: 'failed-resource', detail })
    const screenshots = { viewport: join(out, `${id}.png`), fullPage: join(out, `${id}-full-page.png`) }
    await page.screenshot({ path: screenshots.viewport, animations: 'disabled', timeout: 15000 })
    await page.screenshot({ path: screenshots.fullPage, fullPage: true, animations: 'disabled', timeout: 15000 })
    viewports[id] = { width, height, screenshots, ...audit, imagery, headingOrphans }
    findingCount += audit.findings.length
    await page.close()
  }
  const report = { ok: findingCount === 0, mode: 'freeform', reducedMotion: !values.motion, contentImageRequired: !!values['require-content-image'], input: /^https?:\/\//.test(input) ? `${target.origin}${target.pathname}` : resolve(input), findingCount, launch, viewports }
  await writeFile(join(out, 'findings.json'), JSON.stringify(report, null, 2))
  console.log(JSON.stringify({ ok: report.ok, findingCount, report: join(out, 'findings.json') }))
  if (findingCount) process.exitCode = 1
} catch (error) {
  console.log(JSON.stringify({ ok: false, error: error instanceof Error ? error.message : 'Preview failed.' }))
  process.exitCode = 2
} finally {
  await browser?.close()
  if (server) { server.closeAllConnections(); await new Promise<void>((done) => server!.close(() => done())) }
}
