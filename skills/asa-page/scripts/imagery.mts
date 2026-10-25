// Runs in the browser. Presence evidence only: a person still judges image meaning and quality.
export async function auditImagery() {
  const items: { kind: string; source: string; local: boolean; loaded: boolean; width: number; height: number; top: number; qualifies: boolean }[] = []
  const identity = /(?:^|[\s/_-])(logo|logotype|wordmark|brandmark|signature|mark|icon)(?:[\s/_.-]|$)/i
  const safeSource = (source: string) => {
    try { const url = new URL(source, location.href); return url.protocol === 'data:' ? 'embedded-image' : `${url.origin}${url.pathname}` }
    catch { return 'invalid-image' }
  }
  const localSource = (source: string) => {
    try { const url = new URL(source, location.href); return url.origin === location.origin || url.protocol === 'data:' }
    catch { return false }
  }
  const record = (el: Element, kind: string, source: string, loaded: boolean, local: boolean) => {
    const rect = el.getBoundingClientRect()
    const role = el.getAttribute('data-asa-image') || el.closest('[data-asa-image="logo"],[data-asa-image="icon"]')?.getAttribute('data-asa-image')
    const namedIdentity = identity.test(`${el.getAttribute('src') || ''} ${el.getAttribute('alt') || ''}`)
    let visible = true
    for (let ancestor: Element | null = el; ancestor; ancestor = ancestor.parentElement) {
      const style = getComputedStyle(ancestor)
      if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) < .05 || style.contentVisibility === 'hidden') visible = false
    }
    const visibleWidth = Math.max(0, Math.min(rect.right, innerWidth) - Math.max(rect.left, 0))
    const visibleHeight = Math.max(0, Math.min(rect.bottom, innerHeight * 1.5) - Math.max(rect.top, 0))
    const qualifies = loaded && local && visible && role !== 'logo' && role !== 'icon' &&
      (role === 'content' || !namedIdentity) && rect.width >= 160 && rect.height >= 100 &&
      visibleWidth >= 160 && visibleHeight >= 100
    items.push({ kind, source: safeSource(source), local, loaded, width: Math.round(rect.width), height: Math.round(rect.height), top: Math.round(rect.top), qualifies })
  }
  for (const image of document.querySelectorAll<HTMLImageElement>('img')) {
    const source = image.currentSrc || image.src
    record(image, 'image', source, image.complete && image.naturalWidth >= 160 && image.naturalHeight >= 100, localSource(source))
  }
  for (const el of document.querySelectorAll('[data-asa-image="content"]')) {
    if (el.matches('img')) continue
    if (el.matches('svg')) {
      record(el, 'inline-illustration', `${location.origin}/inline-illustration`, !!el.querySelector('path,rect,circle,ellipse,polygon,polyline,image,text'), true)
      continue
    }
    const pseudoStyles = ['::before', '::after'].map(pseudo => getComputedStyle(el, pseudo)).filter(style => !['none', 'normal'].includes(style.content) && style.display !== 'none' && style.visibility !== 'hidden' && Number(style.opacity) >= .05)
    const styles = [getComputedStyle(el), ...pseudoStyles]
    const sources = new Set(styles.flatMap(style => [...style.backgroundImage.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/g)].map(match => match[1])))
    for (const source of sources) {
      const image = new Image()
      image.src = source
      const loaded = await Promise.race([image.decode().then(() => image.naturalWidth >= 160 && image.naturalHeight >= 100).catch(() => false), new Promise<boolean>(done => setTimeout(() => done(false), 3000))])
      record(el, 'background-image', source, loaded, localSource(source))
    }
  }
  return { openingContentCount: items.filter(item => item.qualifies).length, items }
}
