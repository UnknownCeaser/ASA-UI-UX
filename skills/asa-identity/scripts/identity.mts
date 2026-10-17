// identity — list, read and resolve ASA aesthetic identities with ASA's deterministic
// design-system resolver. No API key, no database; the same inputs give the same system.
//
//   identity.sh list
//   identity.sh show <archetypeId>
//   identity.sh resolve <archetypeId> <outDir> [--prompt "…"] [--variant N] [--palette-variant N]
//                      [--layout-variant N] [--palette bg=#hex,accent=#hex,…] [--no-specimen]
//
// resolve writes <outDir>/{design-system.json, tokens.json, tokens.css, DESIGN.md, specimen.html, specimen.png}
// and prints one JSON status line.
import { mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'
import { parseArgs } from 'node:util'

const asaDir = process.env.ASA_DIR
if (!asaDir) throw new Error('ASA_DIR is not set (identity.sh sets it).')
const load = (rel: string) => import(pathToFileURL(join(asaDir, rel)).href)
// `identity.sh list | head` closes stdout early; that is not an error.
process.stdout.on('error', (err: NodeJS.ErrnoException) => process.exit(err.code === 'EPIPE' ? 0 : 1))

const PALETTE_ROLES = ['bg', 'fg', 'accent', 'muted', 'surface'] as const

function parsePalette(spec: string): Record<string, string> {
  const out: Record<string, string> = {}
  for (const pair of spec.split(',')) {
    const [role, hex] = pair.split('=').map((s) => s.trim())
    if (!role || !hex) throw new Error(`--palette entry "${pair}" must be role=#hex`)
    if (!(PALETTE_ROLES as readonly string[]).includes(role)) throw new Error(`--palette role "${role}" must be one of ${PALETTE_ROLES.join(', ')}`)
    if (!/^#[0-9a-fA-F]{6}$/.test(hex)) throw new Error(`--palette ${role} must be a 6-digit hex, got "${hex}"`)
    out[role] = hex
  }
  return out
}

function int(name: string, value: string | undefined): number | undefined {
  if (value === undefined) return undefined
  const n = Number(value)
  if (!Number.isInteger(n) || n < 0) throw new Error(`--${name} must be a non-negative integer`)
  return n
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

/** A one-screen type + colour specimen so the identity can be looked at, not just read. */
function specimenHtml(ds: any, description: string, cssVars: string): string {
  const c = ds.tokens.color
  const swatches = PALETTE_ROLES.map((role) =>
    `<div class="sw"><div class="chip" style="background:var(--asa-color-${role})"></div><b>${role}</b><code>${c[role].hex}</code></div>`).join('')
  const scale = ['4xl', '2xl', 'lg', 'base']
    .map((step) => `<div class="step" style="font-size:var(--asa-typography-scale-${step})"><code>${step}</code> ${esc(ds.meta.name)}</div>`).join('')
  return `<!doctype html><html><head><meta charset="utf-8"><style>
:root{${cssVars}}
*{box-sizing:border-box}body{margin:0;padding:48px;width:1200px;background:var(--asa-color-bg);color:var(--asa-color-fg);font-family:var(--asa-typography-bodyFamily)}
h1{font-family:var(--asa-typography-displayFamily);font-weight:var(--asa-typography-weightBold);font-size:var(--asa-typography-scale-4xl);margin:0 0 8px;line-height:1}
.desc{color:var(--asa-color-muted);max-width:70ch;margin:0 0 32px}
.row{display:flex;gap:16px;margin-bottom:32px}.sw{flex:1;background:var(--asa-color-surface);padding:12px;border-radius:var(--asa-radius-md,6px)}
.chip{height:72px;border:1px solid var(--asa-color-muted);margin-bottom:8px}.sw b{display:block}.sw code{color:var(--asa-color-muted)}
.step{font-family:var(--asa-typography-displayFamily);line-height:1.1;margin-bottom:8px;white-space:nowrap;overflow:hidden}.step code{font-size:14px;color:var(--asa-color-accent);font-family:var(--asa-typography-monoFamily)}
.body{max-width:65ch;font-size:var(--asa-typography-scale-base);line-height:1.6}.mono{font-family:var(--asa-typography-monoFamily);color:var(--asa-color-accent)}
.btn{display:inline-block;margin-top:16px;padding:12px 20px;background:var(--asa-color-accent);color:var(--asa-color-bg);font-weight:var(--asa-typography-weightBold)}
</style></head><body>
<h1>${esc(ds.meta.name)}</h1><p class="desc">${esc(description)}</p>
<div class="row">${swatches}</div>${scale}
<p class="body">Body copy sits in the body face at the base step. It should stay comfortable at reading length and hold its contrast against the background. <span class="mono">mono 0123456789</span></p>
<span class="btn">Primary action</span>
</body></html>`
}

async function capture(html: string, pngPath: string): Promise<void> {
  const { chromium } = createRequire(join(asaDir!, 'package.json'))('playwright')
  const browser = await chromium.launch()
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } })
    await page.route(/^https?:/, (route: any) => route.abort())
    await page.setContent(html, { waitUntil: 'load' })
    await page.screenshot({ path: pngPath, fullPage: true })
  } finally {
    await browser.close()
  }
}

try {
  const [command, id, outDir] = process.argv.slice(2)
  const { ARCHETYPES, getArchetype, getArchetypeBody } = await load('src/core/archetypes/index.ts')
  const { ARCHETYPE_PROFILES } = await load('src/core/v7/profiles.ts')

  if (command === 'list') {
    for (const a of ARCHETYPES) {
      const profile = ARCHETYPE_PROFILES.find((p: any) => p.archetypeId === a.id)
      console.log(JSON.stringify({ id: a.id, name: a.name, description: a.description, registers: profile?.registers.map((r: any) => r.id) ?? [] }))
    }
  } else if (command === 'show') {
    if (!id) throw new Error('usage: identity.sh show <archetypeId>')
    const archetype = getArchetype(id)
    if (!archetype) throw new Error(`unknown identity "${id}"; run identity.sh list`)
    const profile = ARCHETYPE_PROFILES.find((p: any) => p.archetypeId === id)
    console.log(getArchetypeBody(id) ?? JSON.stringify(archetype, null, 2))
    if (profile) {
      console.log('\n## Registers (style variants for asa-page)\n')
      for (const r of profile.registers) console.log(`- **${r.id}**: ${r.description}`)
    }
  } else if (command === 'resolve') {
    if (!id || !outDir) throw new Error('usage: identity.sh resolve <archetypeId> <outDir> [flags]')
    const { values } = parseArgs({
      args: process.argv.slice(5),
      options: {
        prompt: { type: 'string' },
        variant: { type: 'string' },
        'palette-variant': { type: 'string' },
        'layout-variant': { type: 'string' },
        palette: { type: 'string' },
        'no-specimen': { type: 'boolean' },
      },
    })
    const archetype = getArchetype(id)
    if (!archetype) throw new Error(`unknown identity "${id}"; run identity.sh list`)
    const { resolveDesignSystem, toDtcg, toDesignMd, toCssVars, validateDesignSystem } = await load('src/core/design-system/index.ts')
    const variantSeed = int('variant', values.variant)
    const paletteVariant = int('palette-variant', values['palette-variant'])
    const layoutVariant = int('layout-variant', values['layout-variant'])
    const ds = resolveDesignSystem(archetype, {
      ...(values.prompt ? { prompt: values.prompt } : {}),
      ...(variantSeed !== undefined ? { variantSeed } : {}),
      ...(paletteVariant !== undefined ? { paletteVariant } : {}),
      ...(layoutVariant !== undefined ? { layoutVariant } : {}),
      ...(values.palette ? { palette: parsePalette(values.palette) } : {}),
    })
    const validation = validateDesignSystem(ds)
    const cssVars = toCssVars(ds)

    mkdirSync(outDir, { recursive: true })
    const out = (name: string) => resolve(outDir, name)
    writeFileSync(out('design-system.json'), JSON.stringify(ds, null, 2))
    writeFileSync(out('tokens.json'), JSON.stringify(toDtcg(ds), null, 2))
    writeFileSync(out('tokens.css'), `:root {\n${cssVars}}\n`)
    writeFileSync(out('DESIGN.md'), toDesignMd(ds))
    let specimen: string | undefined
    if (!values['no-specimen']) {
      const html = specimenHtml(ds, archetype.description, cssVars)
      writeFileSync(out('specimen.html'), html)
      specimen = out('specimen.png')
      await capture(html, specimen)
    }
    const colors = Object.fromEntries(PALETTE_ROLES.map((role) => [role, ds.tokens.color[role].hex]))
    console.log(JSON.stringify({
      ok: true,
      id: ds.meta.id,
      archetypeId: id,
      colors,
      validation,
      designSystem: out('design-system.json'),
      tokens: out('tokens.json'),
      css: out('tokens.css'),
      designMd: out('DESIGN.md'),
      ...(specimen ? { specimen } : {}),
    }))
  } else {
    throw new Error('usage: identity.sh list | show <archetypeId> | resolve <archetypeId> <outDir> [flags]')
  }
} catch (err) {
  console.log(JSON.stringify({ ok: false, error: String((err as Error)?.message ?? err) }))
  process.exit(1)
}
