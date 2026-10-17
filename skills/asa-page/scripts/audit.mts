// Runs inside the browser. Intentionally independent of V7's catalogue and layout rules.
export function auditPage() {
  const findings: { code: string; detail: string }[] = []
  let contrastNeedsReview = 0
  let contrastMeasured = 0
  const layeredBackdrop = [...document.querySelectorAll('body *')].some((el) => {
    const style = getComputedStyle(el)
    return ['fixed', 'absolute'].includes(style.position) &&
      (style.pointerEvents === 'none' || Number(style.zIndex) < 0) &&
      (style.backgroundImage !== 'none' || el.matches('img,canvas,video') || Boolean(el.querySelector('img,canvas,video')))
  })
  const add = (code: string, detail: string) => findings.push({ code, detail: detail.slice(0, 240) })
  const label = (el: Element) => `${el.tagName.toLowerCase()}${el.id ? `#${el.id}` : ''}: ${(el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 70)}`
  const visible = (el: Element) => {
    const style = getComputedStyle(el)
    return el.getClientRects().length > 0 && style.visibility !== 'hidden' && style.display !== 'none' && Number(style.opacity) > 0
  }
  const rgba = (value: string) => {
    const match = value.match(/^rgba?\((.+)\)$/)
    if (!match) return null
    const values = match[1].split(/[\s,/]+/).map(Number)
    return values.length >= 3 ? [values[0], values[1], values[2], values[3] ?? 1] : null
  }
  const blend = (top: number[], below: number[]) => top.slice(0, 3).map((value, i) => value * top[3] + below[i] * (1 - top[3]))
  const luminance = (colour: number[]) => colour.slice(0, 3).map((v) => v / 255).map((v) => v <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((sum, value, i) => sum + value * [.2126, .7152, .0722][i], 0)
  const background = (el: Element): number[] | null => {
    const layers: number[][] = []
    for (let current: Element | null = el; current; current = current.parentElement) {
      if (current === document.body && layeredBackdrop) return null
      const s = getComputedStyle(current)
      if (s.backgroundImage !== 'none' || s.filter !== 'none' || s.mixBlendMode !== 'normal' || Number(s.opacity) !== 1) return null
      // Pseudo-element overlays can change what a pixel means without appearing in this tree.
      if (['::before', '::after'].some((pseudo) => { const p = getComputedStyle(current!, pseudo); return !['none', 'normal'].includes(p.content) && p.display !== 'none' })) return null
      const colour = rgba(s.backgroundColor)
      if (!colour) return null
      layers.push(colour)
      if (colour[3] === 1) return layers.reverse().reduce((below, layer) => blend(layer, below), [255, 255, 255])
    }
    // A transparent page may sit above a fixed image/canvas sibling. Its painted
    // background is not established by walking ancestors; do not assume white.
    return null
  }
  if (document.documentElement.scrollWidth > innerWidth + 1) add('horizontal-overflow', `${document.documentElement.scrollWidth}px document at ${innerWidth}px viewport`)
  const ids = new Set<string>()
  for (const el of document.querySelectorAll('[id]')) {
    if (ids.has(el.id)) add('duplicate-id', el.id)
    ids.add(el.id)
  }
  for (const anchor of document.querySelectorAll<HTMLAnchorElement>('a[href]')) {
    const href = anchor.getAttribute('href')?.trim() || ''
    if (!href || href === '#') add('empty-link', label(anchor))
    try {
      const target = new URL(anchor.href)
      if (target.origin === location.origin && target.pathname === location.pathname && target.search === location.search && target.hash) {
        const id = decodeURIComponent(target.hash.slice(1))
        if (!document.getElementById(id) && !document.getElementsByName(id).length) add('missing-fragment-target', id)
      }
    } catch { add('invalid-link', label(anchor)) }
  }
  for (const image of document.querySelectorAll<HTMLImageElement>('img')) {
    if (!image.complete || !image.naturalWidth) add('broken-image', (image.getAttribute('src') || '').split('?')[0])
    if (!image.hasAttribute('alt')) add('missing-image-alt', (image.getAttribute('src') || '').split('?')[0])
  }
  const accessibleName = (el: Element) => {
    const labelled = (el.getAttribute('aria-labelledby') || '').split(/\s+/).map((id) => document.getElementById(id)?.textContent || '').join(' ').trim()
    const input = el as HTMLInputElement
    const contentNames = el.matches('button,a,[role="button"]')
    return labelled || el.getAttribute('aria-label')?.trim() || [...(input.labels || [])].map((item) => item.textContent).join(' ').trim() ||
      (contentNames ? el.textContent?.trim() || [...el.querySelectorAll('img[alt]')].map((img) => img.getAttribute('alt')).join(' ').trim() : '') ||
      (input.type === 'image' ? input.alt : '') ||
      (['button', 'submit', 'reset'].includes(input.type) ? input.value : '') || el.getAttribute('title')?.trim()
  }
  for (const el of document.querySelectorAll('button,a,[role="button"],input:not([type="hidden"]),select,textarea')) {
    if (visible(el) && !accessibleName(el)) add('unnamed-control', label(el))
  }
  const contrastReported = new Set<Element>()
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  let node: Node | null
  while ((node = walker.nextNode())) {
    const el = node.parentElement
    if (!el || !node.textContent?.trim() || el.closest('script,style,noscript,svg,[aria-hidden="true"]') || !visible(el)) continue
    const style = getComputedStyle(el)
    if (['hidden', 'clip'].includes(style.overflowX) && el.scrollWidth > el.clientWidth + 2) add('clipped-text', label(el))
    if (['hidden', 'clip'].includes(style.overflowY) && el.scrollHeight > el.clientHeight + 2) add('clipped-text', label(el))
    const bg = background(el)
    const fg = rgba(style.color)
    if (!bg || !fg || style.textShadow !== 'none' || style.backgroundClip === 'text' || style.webkitTextFillColor === 'rgba(0, 0, 0, 0)') { contrastNeedsReview++; continue }
    const foreground = blend(fg, bg)
    const [bright, dark] = [luminance(foreground), luminance(bg)].sort((a, b) => b - a)
    const ratio = (bright + .05) / (dark + .05)
    const large = parseFloat(style.fontSize) >= 24 || (parseFloat(style.fontSize) >= 18.66 && parseInt(style.fontWeight) >= 700)
    const minimum = large ? 3 : 4.5
    contrastMeasured++
    if (ratio + .01 < minimum && !contrastReported.has(el)) {
      add('text-contrast', `${label(el)} — ${ratio.toFixed(2)}:1; needs ${minimum}:1`)
      contrastReported.add(el)
    }
  }
  return { findings, manualReview: { contrastNeedsReview, contrastMeasured } }
}
