// page — author, compile, render and capture ASA v7 PageDocuments with ASA's governed compiler and
// Preact renderer. Provider-free: no API key, no database, network blocked during capture.
//
//   page.sh catalog [Component]
//   page.sh registers <archetypeId>
//   page.sh seed <archetypeId> "<brief>" <page.json> [--register id] [--kind marketing|editorial] [--ds design-system.json]
//   page.sh compile <page.json> [--ds design-system.json]
//   page.sh render <page.json> <outDir> [--ds design-system.json] [--asset id=path]… [--no-capture]
//
// Every command except catalog/registers prints one JSON status line.
import { createHash } from 'node:crypto'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { extname, join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const asaDir = process.env.ASA_DIR
if (!asaDir) throw new Error('ASA_DIR is not set (page.sh sets it).')
const load = (rel: string) => import(pathToFileURL(join(asaDir, rel)).href)
process.stdout.on('error', (err: NodeJS.ErrnoException) => process.exit(err.code === 'EPIPE' ? 0 : 1))

const RASTER_MIME: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' }

function readJson(path: string): any {
  if (!existsSync(path)) throw new Error(`file not found: ${path}`)
  return JSON.parse(readFileSync(path, 'utf8'))
}

/** The DesignSystem a page renders with: the one asa-identity resolved (--ds), else the archetype's canonical one. */
async function designSystemFor(archetypeId: string, dsPath?: string): Promise<any> {
  if (dsPath) {
    const ds = readJson(dsPath)
    if (ds?.meta?.archetypeId !== archetypeId) {
      throw new Error(`--ds is a ${ds?.meta?.archetypeId ?? 'unknown'} design system but the page is ${archetypeId}`)
    }
    return ds
  }
  const { getArchetype } = await load('src/core/archetypes/index.ts')
  const { resolveDesignSystem } = await load('src/core/design-system/index.ts')
  const archetype = getArchetype(archetypeId)
  if (!archetype) throw new Error(`unknown archetype "${archetypeId}"; run asa-identity list`)
  return resolveDesignSystem(archetype)
}

/** Find where the document binds an asset id, so the asset gets an honest semantic role. */
function bindingSite(nodes: any[], assetId: string): { component: string; slot: string } | undefined {
  for (const node of nodes) {
    for (const [slot, ref] of Object.entries<any>(node.bindings?.assets ?? {})) {
      if (ref?.assetId === assetId) return { component: node.component, slot }
    }
    for (const children of Object.values<any[]>(node.slots ?? {})) {
      const hit = bindingSite(children, assetId)
      if (hit) return hit
    }
  }
  return undefined
}

async function loadAsset(spec: string, document: any): Promise<any> {
  const eq = spec.indexOf('=')
  if (eq < 1) throw new Error(`--asset "${spec}" must be id=path`)
  const id = spec.slice(0, eq)
  const path = spec.slice(eq + 1)
  if (!existsSync(path)) throw new Error(`--asset ${id}: file not found: ${path}`)
  const site = bindingSite(document.nodes, id)
  if (!site) throw new Error(`--asset ${id} is not bound by any node; add bindings.assets.<slot> = { "assetId": "${id}", … }`)
  const role = site.slot === 'background' ? 'atmosphere' : site.component === 'Hero' ? 'hero' : 'evidence'
  const bytes = readFileSync(path)
  const sourceDigest = `sha256:${createHash('sha256').update(bytes).digest('hex')}`
  const semantics = { visualMode: document.style.axes.mediaMode, role }
  const ext = extname(path).toLowerCase()
  if (ext === '.svg') {
    return {
      id, kind: 'illustration', src: `data:image/svg+xml;base64,${bytes.toString('base64')}`, mimeType: 'image/svg+xml',
      // An SVG brought in by hand (e.g. drawn with svg-agent-draw) is a local illustration.
      lifecycle: 'ready', semantics, provenance: { origin: 'v7-local-creative', capability: 'illustration', sourceDigest },
    }
  }
  if (!RASTER_MIME[ext]) throw new Error(`--asset ${id}: unsupported file type ${ext} (use .png, .jpg, .webp or .svg)`)
  const { compileRasterImage } = await load('src/core/assets/raster-image.ts')
  const compiled = await compileRasterImage(bytes, { declaredMimeType: RASTER_MIME[ext] })
  const best = compiled.derivatives.at(-1)
  return {
    id, kind: 'image', src: `data:image/webp;base64,${best.bytes.toString('base64')}`, mimeType: 'image/webp',
    width: best.width, height: best.height, lifecycle: 'ready', semantics,
    provenance: { origin: 'v7-raster-ingest', sourceDigest: compiled.sourceDigest },
  }
}

const brief = (d: any) => ({ code: d.code, severity: d.severity, path: d.path, message: d.message })

try {
  const [command, ...rest] = process.argv.slice(2)
  const { values, positionals } = parseArgs({
    args: rest,
    allowPositionals: true,
    options: {
      register: { type: 'string' },
      kind: { type: 'string' },
      ds: { type: 'string' },
      asset: { type: 'string', multiple: true },
      'no-capture': { type: 'boolean' },
    },
  })

  if (command === 'catalog') {
    const { V7_COMPONENT_CATALOG } = await load('src/core/v7/catalog.ts')
    const [name] = positionals
    if (!name) {
      for (const entry of V7_COMPONENT_CATALOG.agentSummary()) console.log(JSON.stringify(entry))
    } else {
      const def = V7_COMPONENT_CATALOG.get(name)
      if (!def) throw new Error(`unknown component "${name}"; run page.sh catalog`)
      const { name: _n, owner: _o, version, lifecycle: _l, story, ...rest } = def
      console.log(JSON.stringify({ component: name, componentVersion: version, ...rest, examples: story.examples }, null, 2))
    }
  } else if (command === 'registers') {
    const [archetypeId] = positionals
    if (!archetypeId) throw new Error('usage: page.sh registers <archetypeId>')
    const { getArchetypeProfile } = await load('src/core/v7/profiles.ts')
    const profile = getArchetypeProfile(archetypeId)
    if (!profile) throw new Error(`unknown archetype "${archetypeId}"; run asa-identity list`)
    for (const r of profile.registers) {
      console.log(JSON.stringify({ id: r.id, description: r.description, defaults: r.defaults, allowedAxes: r.allowedAxes, media: r.mediaRecipe }))
    }
  } else if (command === 'seed') {
    const [archetypeId, text, outPath] = positionals
    if (!archetypeId || !text || !outPath) throw new Error('usage: page.sh seed <archetypeId> "<brief>" <page.json> [--register id] [--kind marketing|editorial] [--ds ds.json]')
    const { getArchetypeProfile } = await load('src/core/v7/profiles.ts')
    const { createFallbackIntentPlan } = await load('src/core/v7/intent.ts')
    const { createPageSeedDocument } = await load('src/core/v7/seed.ts')
    const { resolveStyleCommitment } = await load('src/core/v7/registers.ts')
    const profile = getArchetypeProfile(archetypeId)
    if (!profile) throw new Error(`unknown archetype "${archetypeId}"; run asa-identity list`)
    const register = values.register ? profile.registers.find((r: any) => r.id === values.register) : profile.registers[0]
    if (!register) throw new Error(`register "${values.register}" is not one of ${profile.registers.map((r: any) => r.id).join(', ')}`)
    if (values.kind && values.kind !== 'marketing' && values.kind !== 'editorial') throw new Error('--kind must be marketing or editorial')
    const ds = await designSystemFor(archetypeId, values.ds)
    const plan = createFallbackIntentPlan(text)
    if (values.kind) plan.pageKind = values.kind
    const document = createPageSeedDocument(plan, { archetypeId, designSystemId: ds.meta.id, version: 1 }, resolveStyleCommitment(register))
    writeFileSync(outPath, JSON.stringify(document, null, 2))
    console.log(JSON.stringify({ ok: true, page: resolve(outPath), kind: document.kind, register: register.id, nodes: document.nodes.map((n: any) => `${n.id}:${n.component}`) }))
  } else if (command === 'compile' || command === 'render') {
    const [pagePath, outDir] = positionals
    if (!pagePath || (command === 'render' && !outDir)) throw new Error(`usage: page.sh ${command} <page.json>${command === 'render' ? ' <outDir>' : ''} [flags]`)
    const document = readJson(pagePath)
    const archetypeId = document?.identity?.archetypeId
    if (typeof archetypeId !== 'string') throw new Error('page.json has no identity.archetypeId')
    const ds = await designSystemFor(archetypeId, values.ds)
    const { compilePageDocument } = await load('src/core/v7/compiler.ts')
    const compiled = compilePageDocument(document, ds.layout ? { layoutStructure: ds.layout } : {})
    const errors = compiled.diagnostics.filter((d: any) => d.severity === 'error').map(brief)
    const warnings = compiled.diagnostics.filter((d: any) => d.severity !== 'error').map(brief)
    if (!compiled.ok || !compiled.page) {
      console.log(JSON.stringify({ ok: false, stage: 'compile', errors, warnings }))
      process.exit(1)
    }
    if (command === 'compile') {
      console.log(JSON.stringify({ ok: true, warnings, distinctiveness: compiled.page.distinctiveness }))
    } else {
      const assets = []
      for (const spec of values.asset ?? []) assets.push(await loadAsset(spec, document))
      const { renderCompiledPage } = await load('src/core/v7/renderer-preact.ts')
      const rendered = renderCompiledPage(compiled.page, ds, assets)
      mkdirSync(outDir, { recursive: true })
      const out = (name: string) => resolve(outDir, name)
      writeFileSync(out('page.html'), rendered.html)
      const status: Record<string, unknown> = { ok: true, warnings, html: out('page.html') }
      if (!values['no-capture']) {
        const { getArchetypeRegister } = await load('src/core/v7/profiles.ts')
        const { captureVisualCandidatesOffline } = await load('src/core/v7/visual-evidence.ts')
        const register = getArchetypeRegister(archetypeId, document.style.registerId)
        let captured
        try {
          ;[captured] = await captureVisualCandidatesOffline([{
            candidateId: document.id, archetypeId, registerId: document.style.registerId, html: rendered.html,
            staticAssessment: compiled.page.distinctiveness, verifierRubric: register?.verifierRubric ?? [],
          }])
        } catch (err) {
          // The capture gate rejects contrast failures, clipped display copy, overflow and page errors.
          console.log(JSON.stringify({ ok: false, stage: 'capture', html: out('page.html'), error: String((err as Error)?.message ?? err) }))
          process.exit(1)
        }
        const findings: Record<string, unknown> = {}
        const shots: Record<string, string> = {}
        for (const capture of captured.captures) {
          const vp = capture.viewport.id
          writeFileSync(shots[vp] = out(`${vp}.png`), capture.png)
          if (capture.fullPagePng) writeFileSync(shots[`${vp}-full-page`] = out(`${vp}-full-page.png`), capture.fullPagePng)
          findings[vp] = {
            glyphBounds: capture.glyphBounds?.findings ?? [],
            layoutAlignment: capture.layoutAlignment?.findings ?? [],
          }
        }
        writeFileSync(out('findings.json'), JSON.stringify(findings, null, 2))
        const findingCount = Object.values<any>(findings).reduce((n, f) => n + f.glyphBounds.length + f.layoutAlignment.length, 0)
        Object.assign(status, { screenshots: shots, findingCount, findings: out('findings.json') })
      }
      console.log(JSON.stringify(status))
    }
  } else {
    throw new Error('usage: page.sh catalog [Component] | registers <archetypeId> | seed … | compile <page.json> | render <page.json> <outDir>')
  }
} catch (err) {
  console.log(JSON.stringify({ ok: false, error: String((err as Error)?.message ?? err) }))
  process.exit(1)
}
