/**
 * scroll-affordance-v1 — a horizontal scroller must look scrollable in a still frame.
 *
 * Round 8 exposed the blind spot: glyph-bounds correctly exempts ink inside a designed scroll
 * container (it is reachable by scrolling), but a static capture — and a macOS visitor, who gets no
 * scrollbar — cannot know that. The blinded board read a strip whose second panel sat beyond the
 * viewport as a clipped page, and the panel even had a 71% peek: what the edge sliced was caption
 * text mid-sentence, and a peek does not read as "more" when the cut content is words.
 *
 * So the affordance is required to be structural, and doubled: a multi-item scroller hiding content
 * must show a deliberately cut item (peek between 15% and 85% — a hairline sliver or a nearly whole
 * panel both read as accidents) AND carry an edge fade (mask-image), which says "continues" even
 * across text. Single-child scrollers are exempt: a data table in an overflow wrapper is one box, its
 * columns are not siblings, and the peek arithmetic would judge geometry it cannot see.
 *
 * Self-contained so Playwright can serialize it into the page, in the glyph-bounds idiom.
 */

export interface V7ScrollAffordanceFinding {
  kind: "scroll-affordance-missing";
  /** tag.class identity of the scroll container. */
  owner: string;
  /** Peek fraction of the item cut by the content edge; null when no item is cut at all. */
  peek: number | null;
  maskPresent: boolean;
  hiddenPx: number;
  detail: string;
}

export interface V7ScrollAffordanceReport {
  version: "scroll-affordance-v1";
  scrollersInspected: number;
  findings: V7ScrollAffordanceFinding[];
}

export function inspectV7ScrollAffordance(): V7ScrollAffordanceReport {
  const findings: V7ScrollAffordanceFinding[] = [];
  let scrollersInspected = 0;
  for (const element of Array.from(document.querySelectorAll<HTMLElement>("*"))) {
    const style = getComputedStyle(element);
    if (style.overflowX !== "auto" && style.overflowX !== "scroll") continue;
    const hiddenPx = element.scrollWidth - element.clientWidth;
    if (hiddenPx <= 8) continue;
    // The capture is at rest; a scroller mid-scroll is runtime state, not authored composition.
    if (element.scrollLeft > 0) continue;
    const children = Array.from(element.children).filter((child) => {
      const rect = child.getBoundingClientRect();
      return rect.width > 1 && rect.height > 1;
    });
    // Single-box scrollers (tables and the like) own their internal geometry; not this check's claim.
    if (children.length < 2) continue;
    scrollersInspected += 1;
    const rect = element.getBoundingClientRect();
    // clientWidth excludes any scrollbar, so this is the true content edge.
    const contentEdge = rect.left + element.clientLeft + element.clientWidth;
    let peek: number | null = null;
    for (const child of children) {
      const childRect = child.getBoundingClientRect();
      if (childRect.left < contentEdge - 1 && childRect.right > contentEdge + 1 && childRect.width > 0) {
        peek = (contentEdge - childRect.left) / childRect.width;
        break;
      }
    }
    const mask = (style.maskImage && style.maskImage !== "none" ? style.maskImage : style.webkitMaskImage) ?? "none";
    const maskPresent = mask !== "none" && mask !== "";
    const peekLegible = peek !== null && peek >= 0.15 && peek <= 0.85;
    if (peekLegible && maskPresent) continue;
    const owner = [element.tagName.toLowerCase(), ...Array.from(element.classList)].join(".");
    findings.push({
      kind: "scroll-affordance-missing",
      owner,
      peek,
      maskPresent,
      hiddenPx,
      detail: `${hiddenPx}px of content hidden; ` +
        (peek === null
          ? "no item is cut at the edge, so nothing signals more content"
          : peekLegible
            ? `peek ${(peek * 100).toFixed(0)}% is legible`
            : `item cut at ${(peek * 100).toFixed(0)}% reads as an accident, not an affordance`) +
        (maskPresent ? "; edge fade present" : "; no edge fade"),
    });
  }
  return { version: "scroll-affordance-v1", scrollersInspected, findings };
}
