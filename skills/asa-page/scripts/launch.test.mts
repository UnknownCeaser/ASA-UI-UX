import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { auditHeadingWraps, auditLaunch } from './launch.mts'

if (!process.env.ASA_DIR) throw new Error('Set ASA_DIR to an installed ASA checkout.')
const { chromium } = createRequire(join(process.env.ASA_DIR, 'package.json'))('playwright')
const browser = await chromium.launch({ headless: true })
const head = '<title>Halden Tailoring</title><meta name="description" content="Alterations in Leith."><meta property="og:image" content="og.png"><link rel="icon" href="icon.svg">'
const body = '<a href="#main">Skip to content</a><main id="main"><h1>Alterations in Leith</h1></main>'
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await page.evaluate('globalThis.__name ??= (value) => value')
  const launch = async (html: string) => { await page.setContent(html); return page.evaluate(auditLaunch) }
  const codes = (list: { code: string }[]) => list.map((item) => item.code).sort()
  const check = (name: string, actual: unknown, expected: unknown) => { assert.deepEqual(actual, expected, name); console.log(`Passed: ${name}`) }

  let result = await launch(`<html lang="en"><head>${head}</head><body>${body}</body></html>`)
  check('a complete page has no gaps or findings', [codes(result.gaps), result.findings.length, result.copyReview.cliches.length], [[], 0, 0])
  result = await launch('<html><body><button>Book</button><h1>A</h1><h1>B</h1></body></html>')
  check('a bare page reports every launch gap', codes(result.gaps), ['h1-count', 'missing-favicon', 'missing-lang', 'missing-main', 'missing-meta-description', 'missing-og-image', 'missing-skip-link', 'missing-title'])
  result = await launch(`<html lang="en"><head>${head}</head><body>${body}<p>Lorem ipsum dolor sit amet. Ask John Doe at Acme.</p></body></html>`)
  check('placeholder copy is a finding, once per occurrence', codes(result.findings), ['placeholder-copy', 'placeholder-copy', 'placeholder-copy'])
  result = await launch(`<html lang="en"><head>${head}</head><body>${body}<p>Elevate your wardrobe with seamless, game-changing fittings.</p><p hidden>Unleash</p></body></html>`)
  check('cliches are review items, hidden text is ignored', result.copyReview.cliches.map((item) => item.phrase), ['elevate', 'seamless', 'game-changing'])
  check('cliches are not findings', result.findings.length, 0)
  result = await launch(`<html lang="en"><head>${head}</head><body><a href="#">Home</a><main><h1>A</h1></main></body></html>`)
  check('a bare # first link is not a skip link', codes(result.gaps), ['missing-skip-link'])
  result = await launch(`<html lang="en"><head>${head}</head><body><a href="#book">Book a fitting</a><main><h1>A</h1><section id="book"></section></main></body></html>`)
  check('a nav link to a later section is not a skip link', codes(result.gaps), ['missing-skip-link'])
  result = await launch(`<html lang="en"><head>${head}</head><body><a href="#top">Skip to content</a><main><div id="top"></div><h1>A</h1></main></body></html>`)
  check('a link named skip counts even with a non-main target', codes(result.gaps), [])

  const wraps = async (html: string) => { await page.setContent(`<style>body{margin:0;font:16px/1.2 sans-serif}h1{font-size:32px;margin:0}</style>${html}`); return page.evaluate(auditHeadingWraps) }
  check('a stranded final word is an orphan', await wraps('<h1>Tailoring that fits the way you<br>move</h1>'), ['h1: Tailoring that fits the way you move'])
  check('a balanced heading is not an orphan', await wraps('<h1>Tailoring that fits<br>the way you move</h1>'), [])
  check('a word in an inline span still counts', await wraps('<h2>Fittings <em>by</em> appointment<br>only</h2>'), ['h2: Fittings by appointment only'])
  check('deliberately stacked one-word lines are not orphans', await wraps('<h1>Cut<br>Sew<br>Fit</h1>'), [])
  check('a single-line heading is not an orphan', await wraps('<h1>Alterations</h1>'), [])
  check('a hidden heading is skipped', await wraps('<h1 style="display:none;width:300px">Tailoring that fits the way you actually move</h1>'), [])
  await page.close()
} finally { await browser.close() }
