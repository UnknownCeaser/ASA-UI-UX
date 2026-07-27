/**
 * text-measure-v1 — wrapping text must have a readable measure, in its own font's terms.
 *
 * The sixth container-fit defect settled the pattern: display-fit caught headings, the metric cap
 * caught stat values, and then round 9's board found a gallery caption rendering one character per
 * line down the page — legal ink, no overlap, no escape, and unreadable. Every one of these is the
 * same root cause surfacing in a new place: the layout system lets text into containers with no
 * measure contract.
 *
 * The contract is em-relative on purpose. The first draft measured characters per line and its
 * first corpus contact failed three long-shipping registers, all healthy: a display h1 at 56px on a
 * 390px screen runs ~7 characters per line and is a perfectly good ~6em measure. What was broken
 * about the round-9 caption was that its column was 0.9x its OWN font size — no font can carry
 * words in less than a couple of its own ems. The threshold is calibrated against the corpus, not
 * chosen round: the discovered defect sits at 0.9em, and the narrowest legitimate pattern —
 * one-word-per-line stacked editorial headings ("Inside / the / issue") — lives near 2.6em. Text
 * that wraps to three or more lines must have a widest line of at least 2em of its own font.
 *
 * Lower bound only, deliberately. A too-wide measure is a readability preference no board has yet
 * failed a page for; a sliver column is a defect every reviewer names on sight. Gates here encode
 * discovered failure classes, not taste.
 *
 * Self-contained so Playwright can serialize it into the page, in the glyph-bounds idiom.
 */

export interface V7TextMeasureFinding {
  kind: "text-measure-sliver";
  /** tag.class identity of the text's element. */
  owner: string;
  text: string;
  lineCount: number;
  /** Widest rendered line divided by the element's own font size. */
  measureEm: number;
}

export interface V7TextMeasureReport {
  version: "text-measure-v1";
  findings: V7TextMeasureFinding[];
}

export function inspectV7TextMeasure(options: { minimumMeasureEm?: number } = {}): V7TextMeasureReport {
  const minimum = options.minimumMeasureEm ?? 2;
  const findings: V7TextMeasureFinding[] = [];
  for (const element of Array.from(document.querySelectorAll<HTMLElement>("*"))) {
    if (findings.length >= 20) break;
    const style = getComputedStyle(element);
    if (style.display === "none" || style.visibility === "hidden") continue;
    // Vertical writing modes wrap by design; their measure runs down the block axis.
    if (style.writingMode && style.writingMode !== "horizontal-tb") continue;
    const fontSize = Number.parseFloat(style.fontSize);
    if (!Number.isFinite(fontSize) || fontSize <= 0) continue;
    let text = "";
    // Line index (quantized top) -> [minLeft, maxRight], so fragments of one line merge.
    const lines = new Map<number, [number, number]>();
    for (const child of Array.from(element.childNodes)) {
      if (child.nodeType !== Node.TEXT_NODE) continue;
      const value = (child.textContent ?? "").replace(/\s+/g, " ").trim();
      if (!value) continue;
      text += value;
      const range = document.createRange();
      range.selectNodeContents(child);
      for (const rect of Array.from(range.getClientRects())) {
        if (rect.width < 1 || rect.height < 1) continue;
        const key = Math.round(rect.top / 4);
        const line = lines.get(key);
        if (line) {
          line[0] = Math.min(line[0], rect.left);
          line[1] = Math.max(line[1], rect.right);
        } else {
          lines.set(key, [rect.left, rect.right]);
        }
      }
    }
    if (lines.size < 3) continue;
    const widestLine = Math.max(...[...lines.values()].map(([left, right]) => right - left));
    const measureEm = widestLine / fontSize;
    if (measureEm >= minimum) continue;
    findings.push({
      kind: "text-measure-sliver",
      owner: [element.tagName.toLowerCase(), ...Array.from(element.classList)].join("."),
      text: text.slice(0, 60),
      lineCount: lines.size,
      measureEm: Math.round(measureEm * 10) / 10,
    });
  }
  return { version: "text-measure-v1", findings };
}
