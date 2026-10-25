import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { join } from 'node:path'
import { auditImagery } from './imagery.mts'

if (!process.env.ASA_DIR) throw new Error('Set ASA_DIR to an installed ASA checkout.')
const { chromium } = createRequire(join(process.env.ASA_DIR, 'package.json'))('playwright')
const browser = await chromium.launch({ headless: true })
const asset = 'data:image/svg+xml;base64,' + Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="640" height="480"><rect width="640" height="480" fill="navy"/><circle cx="300" cy="200" r="140" fill="coral"/></svg>').toString('base64')
try {
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } })
  await page.evaluate('globalThis.__name ??= (value) => value')
  const check = async (name: string, html: string, expected: number) => {
    await page.setContent(`<style>body{margin:0}img{width:320px;height:240px}</style>${html}`)
    await page.evaluate(async () => { await Promise.all([...document.images].map(image => image.decode().catch(() => {}))) })
    const evidence = await page.evaluate(auditImagery)
    assert.equal(evidence.openingContentCount, expected, name)
    console.log(`Passed: ${name}`)
  }
  await check('logo alone is not content imagery', `<img src="${asset}" alt="Business logo">`, 0)
  await check('a loaded content image qualifies', `<img src="${asset}" alt="Fabric detail">`, 1)
  await check('a hidden parent excludes its image', `<div style="opacity:0"><img src="${asset}" alt="Fabric detail"></div>`, 0)
  await check('a token-size image does not qualify', `<img src="${asset}" alt="Fabric detail" style="width:30px;height:30px">`, 0)
  await check('an offscreen image does not qualify', `<img src="${asset}" alt="Fabric detail" style="margin-top:1800px">`, 0)
  await check('a gradient is not an image', '<div data-asa-image="content" style="width:320px;height:240px;background:linear-gradient(red,blue)"></div>', 0)
  await check('a loaded marked image background qualifies', `<div data-asa-image="content" style="width:320px;height:240px;background-image:url('${asset}')"></div>`, 1)
  await check('a marked inline illustration qualifies', '<svg data-asa-image="content" width="320" height="240"><path d="M0 0L320 240L0 240Z"/></svg>', 1)
  await check('an empty SVG does not qualify', '<svg data-asa-image="content" width="320" height="240"></svg>', 0)
  await check('an explicitly marked logo is excluded', `<img data-asa-image="logo" src="${asset}" alt="Fabric detail">`, 0)
  await check('a content wrapper does not relabel its logo', `<section data-asa-image="content"><img src="${asset}" alt="Business logo"></section>`, 0)
  await check('an unpainted pseudo background does not qualify', `<style>.empty:before{background-image:url('${asset}');content:none}</style><div class="empty" data-asa-image="content" style="width:320px;height:240px"></div>`, 0)
  await check('desktop-only imagery does not pass on mobile', `<style>@media(max-width:600px){.hero{display:none}}</style><img class="hero" src="${asset}" alt="Fabric detail">`, 0)
  await page.setViewportSize({ width: 1440, height: 1000 })
  assert.equal((await page.evaluate(auditImagery)).openingContentCount, 1)
  console.log('Passed: the same responsive image qualifies when actually visible on desktop')
  await page.close()
} finally { await browser.close() }
