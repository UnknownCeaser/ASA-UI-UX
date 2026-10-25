// Runs in the browser. Launch readiness and copy hygiene; a person still judges the writing itself.
type Finding = { code: string; detail: string }

export function auditLaunch() {
  const findings: Finding[] = []
  const gaps: Finding[] = []
  const add = (list: Finding[], code: string, detail: string) => list.push({ code, detail: detail.slice(0, 240) })
  const meta = (selector: string) => document.querySelector<HTMLMetaElement>(selector)?.content?.trim()
  if (!document.title.trim()) add(gaps, 'missing-title', 'No <title>.')
  if (!meta('meta[name="description"]')) add(gaps, 'missing-meta-description', 'No meta description.')
  if (!meta('meta[property="og:image"]')) add(gaps, 'missing-og-image', 'No og:image for social sharing.')
  if (!document.querySelector('link[rel~="icon"]')) add(gaps, 'missing-favicon', 'No <link rel="icon">.')
  if (!document.documentElement.lang) add(gaps, 'missing-lang', 'No lang attribute on <html>.')
  if (!document.querySelector('main,[role="main"]')) add(gaps, 'missing-main', 'No <main> landmark.')
  const h1s = document.querySelectorAll('h1').length
  if (h1s !== 1) add(gaps, 'h1-count', `${h1s} h1 elements; a page needs exactly one.`)
  // querySelector returns the first match in document order, i.e. the first tab stop for unstyled pages.
  const first = document.querySelector('a[href],button,input:not([type="hidden"]),select,textarea,[tabindex]:not([tabindex="-1"])')
  const skip = first?.matches('a') ? first.getAttribute('href') || '' : ''
  const target = skip.startsWith('#') && skip.length > 1 ? document.getElementById(decodeURIComponent(skip.slice(1))) : null
  // An ordinary nav link to a later section is not a skip link: it must reach the main content.
  const skips = !!target && (target.matches('main,[role="main"]') || target.contains(document.querySelector('h1')) || /skip/i.test(first!.textContent || ''))
  if (!skips) add(gaps, 'missing-skip-link', 'The first focusable element is not a skip link to the main content.')

  const text = document.body.innerText
  const snippet = (index: number, length: number) => text.slice(Math.max(0, index - 40), index + length + 40).replace(/\s+/g, ' ').trim()
  for (const match of text.matchAll(/lorem ipsum(?: dolor sit amet)?|dolor sit amet|\b(?:john|jane) doe\b|\bacme\b|your (?:headline|tagline|company name) here/gi)) add(findings, 'placeholder-copy', snippet(match.index!, match[0].length))
  const cliches: { phrase: string; context: string }[] = []
  const pattern = /\b(?:elevate[sd]?|seamless(?:ly)?|unleash(?:es|ed)?|next[ -]gen(?:eration)?|game[ -]?chang(?:er|ing)|delve|tapestry|in the world of|cutting[ -]edge|revolutioni[sz]e[sd]?|supercharge[sd]?|unlock the (?:power|potential)|in today's fast[ -]paced)\b/gi
  for (const match of text.matchAll(pattern)) if (cliches.length < 20) cliches.push({ phrase: match[0].toLowerCase(), context: snippet(match.index!, match[0].length) })
  return { findings, gaps, copyReview: { cliches } }
}

// Width-dependent, so it runs at every viewport. Deliberately stacked one-word lines are not flagged.
export function auditHeadingWraps() {
  const orphans: string[] = []
  for (const heading of document.querySelectorAll<HTMLElement>('h1,h2,h3')) {
    if (!heading.getClientRects().length || getComputedStyle(heading).visibility === 'hidden') continue
    const tops: number[] = []
    const walker = document.createTreeWalker(heading, NodeFilter.SHOW_TEXT)
    for (let node: Node | null; (node = walker.nextNode());) {
      for (const match of (node.textContent || '').matchAll(/\S+/g)) {
        const range = document.createRange()
        range.setStart(node, match.index!)
        range.setEnd(node, match.index! + match[0].length)
        // A word hyphenated across lines has several rects; the last one decides its line.
        const rect = [...range.getClientRects()].at(-1)
        if (rect && rect.width > 1) tops.push(rect.top)
      }
    }
    const tolerance = parseFloat(getComputedStyle(heading).fontSize) * .5
    const lines: number[] = []
    let lineTop = -Infinity
    for (const top of tops) {
      if (Math.abs(top - lineTop) > tolerance) { lines.push(0); lineTop = top }
      lines[lines.length - 1]++
    }
    if (lines.length > 1 && lines.at(-1) === 1 && lines.some((count) => count > 1)) orphans.push(`${heading.tagName.toLowerCase()}: ${heading.innerText.replace(/\s+/g, ' ').slice(0, 80)}`)
  }
  return orphans
}
