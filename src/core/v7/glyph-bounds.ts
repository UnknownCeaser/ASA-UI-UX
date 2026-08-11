export type V7GlyphBoundsFindingKind =
  | "glyph-viewport-escape"
  | "glyph-component-escape"
  | "glyph-ancestor-clip"
  | "glyph-glyph-overlap"
  | "glyph-layout-clearance"
  | "glyph-element-overlap"
  | "glyph-ornament-overlap";

export interface V7GlyphBoundsRect {
  left: number;
  top: number;
  right: number;
  bottom: number;
  width: number;
  height: number;
}

export interface V7GlyphBoundsFinding {
  kind: V7GlyphBoundsFindingKind;
  owner: string;
  other?: string;
  text: string;
  otherText?: string;
  overlap?: V7GlyphBoundsRect;
  glyph: V7GlyphBoundsRect;
  boundary?: V7GlyphBoundsRect;
  clearance?: number;
  expectedClearance?: number;
}

export interface V7GlyphBoundsReport {
  schemaVersion: 2;
  root: string;
  glyphCount: number;
  elementCount: number;
  surfaceCount: number;
  ornamentCount: number;
  findings: readonly V7GlyphBoundsFinding[];
}

export interface V7GlyphBoundsOptions {
  rootSelector?: string;
  tolerance?: number;
  maximumFindings?: number;
}

/**
 * Deterministically inspects actual browser text ranges. It intentionally operates on token glyph
 * rectangles rather than element boxes, so whitespace and large layout containers cannot create a
 * false collision. The function is self-contained so Playwright can serialize it into the page.
 */
export function inspectV7GlyphBounds(options: V7GlyphBoundsOptions = {}): V7GlyphBoundsReport {
  const rootSelector = options.rootSelector ?? ".asa-v7-page";
  const tolerance = Math.max(0, options.tolerance ?? 1);
  const maximumFindings = Math.max(1, Math.floor(options.maximumFindings ?? 100));
  const root = document.querySelector<HTMLElement>(rootSelector);
  if (!root) {
    return {
      schemaVersion: 2,
      root: rootSelector,
      glyphCount: 0,
      elementCount: 0,
      surfaceCount: 0,
      ornamentCount: 0,
      findings: [],
    };
  }

  type Rect = V7GlyphBoundsRect;
  type Glyph = { owner: HTMLElement; ownerId: string; node: Text; text: string; rect: Rect; order: number };

  const rounded = (value: number): number => Math.round(value * 10) / 10;
  const rectangle = (value: DOMRect | ClientRect): Rect => ({
    left: rounded(value.left),
    top: rounded(value.top),
    right: rounded(value.right),
    bottom: rounded(value.bottom),
    width: rounded(value.width),
    height: rounded(value.height),
  });
  const styleVisible = (element: HTMLElement): boolean => {
    let current: HTMLElement | null = element;
    while (current) {
      const style = getComputedStyle(current);
      if (style.display === "none" || style.visibility === "hidden" || style.visibility === "collapse" || Number(style.opacity) <= 0) return false;
      if (current === root) break;
      current = current.parentElement;
    }
    return true;
  };
  const visible = (element: HTMLElement): boolean => {
    const box = element.getBoundingClientRect();
    return styleVisible(element) && box.width > 0 && box.height > 0;
  };
  const elementIdentity = (element: HTMLElement): string => {
    const node = element.closest<HTMLElement>("[data-asa-node]");
    const nodePrefix = node?.dataset.asaNode ? `[data-asa-node=${node.dataset.asaNode}]` : rootSelector;
    const parts: string[] = [];
    let current: HTMLElement | null = element;
    while (current && current !== node && current !== root) {
      const tag = current.tagName.toLowerCase();
      const classes = [...current.classList].filter((value) => value.startsWith("asa-v7-")).slice(0, 2);
      const siblings = current.parentElement
        ? [...current.parentElement.children].filter((candidate) => candidate.tagName === current!.tagName)
        : [];
      const position = siblings.length > 1 ? `:nth-of-type(${siblings.indexOf(current) + 1})` : "";
      parts.unshift(`${tag}${classes.map((value) => `.${value}`).join("")}${position}`);
      current = current.parentElement;
    }
    return parts.length > 0 ? `${nodePrefix}>${parts.join(">")}` : nodePrefix;
  };
  const intersection = (left: Rect, right: Rect): Rect | undefined => {
    const x1 = Math.max(left.left, right.left);
    const y1 = Math.max(left.top, right.top);
    const x2 = Math.min(left.right, right.right);
    const y2 = Math.min(left.bottom, right.bottom);
    if (x2 - x1 <= tolerance || y2 - y1 <= tolerance) return undefined;
    return rectangle(new DOMRect(x1, y1, x2 - x1, y2 - y1));
  };
  const escapes = (glyph: Rect, boundary: Rect): boolean =>
    glyph.left < boundary.left - tolerance || glyph.right > boundary.right + tolerance ||
    glyph.top < boundary.top - tolerance || glyph.bottom > boundary.bottom + tolerance;
  const findings: V7GlyphBoundsFinding[] = [];
  const findingKeys = new Set<string>();
  const addFinding = (finding: V7GlyphBoundsFinding): void => {
    const key = [finding.kind, finding.owner, finding.other ?? "", finding.text, finding.otherText ?? "",
      finding.glyph.left, finding.glyph.top, finding.overlap?.left ?? "", finding.overlap?.top ?? ""].join("|");
    if (!findingKeys.has(key) && findings.length < maximumFindings) {
      findingKeys.add(key);
      findings.push(finding);
    }
  };

  const measurementCanvas = document.createElement("canvas");
  const measurementContext = measurementCanvas.getContext("2d");
  const glyphInkRectangle = (owner: HTMLElement, text: string, layout: DOMRect): Rect => {
    const style = getComputedStyle(owner);
    if (!measurementContext) return rectangle(layout);
    measurementContext.font = `${style.fontStyle} ${style.fontVariant} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const metrics = measurementContext.measureText(text);
    const fontSize = Number.parseFloat(style.fontSize);
    const fontAscent = Number.isFinite(metrics.fontBoundingBoxAscent) ? metrics.fontBoundingBoxAscent : fontSize * .8;
    const fontDescent = Number.isFinite(metrics.fontBoundingBoxDescent) ? metrics.fontBoundingBoxDescent : fontSize * .2;
    const inkAscent = Number.isFinite(metrics.actualBoundingBoxAscent) ? metrics.actualBoundingBoxAscent : fontAscent;
    const inkDescent = Number.isFinite(metrics.actualBoundingBoxDescent) ? metrics.actualBoundingBoxDescent : fontDescent;
    if (!style.writingMode.startsWith("horizontal")) {
      const inkThickness = Math.min(layout.width, Math.max(1, inkAscent + inkDescent));
      const inkAdvance = Math.min(layout.height, Math.max(1, metrics.actualBoundingBoxLeft + metrics.actualBoundingBoxRight));
      return rectangle(new DOMRect(
        layout.left + (layout.width - inkThickness) / 2,
        layout.top + (layout.height - inkAdvance) / 2,
        inkThickness,
        inkAdvance,
      ));
    }
    const baseline = layout.top + Math.max(0, (layout.height - fontAscent - fontDescent) / 2) + fontAscent;
    const top = Math.max(layout.top, baseline - inkAscent);
    const bottom = Math.min(layout.bottom, baseline + inkDescent);
    return rectangle(new DOMRect(layout.left, top, layout.width, Math.max(0, bottom - top)));
  };

  const glyphs: Glyph[] = [];
  const owners = new Set<HTMLElement>();
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let order = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const textNode = node as Text;
    const owner = textNode.parentElement;
    const value = textNode.data;
    if (!owner || !/\S/u.test(value) || !styleVisible(owner) || owner.closest(".asa-v7-ticker-track,.asa-v7-visually-hidden") ||
        owner.closest("[data-asa-register-ornament],[data-asa-overlap-surface]") ||
        /^(?:script|style|template|noscript)$/i.test(owner.tagName)) continue;
    const ownerId = elementIdentity(owner);
    owners.add(owner);
    if (owner.namespaceURI === "http://www.w3.org/2000/svg") {
      // Range.getClientRects() returns an empty list for SVG text in Chromium, which is why every
      // diagram label on the r11 board escaped this gate: reviewers found floor plans overprinting
      // their own room labels on pages the gate had passed. The svg element itself registers as a
      // replaced SURFACE below, but its text was never collected as glyphs — so the one component
      // class that draws its words was the one class with no legibility enforcement at all.
      //
      // One glyph per label, from the element box: getBoundingClientRect on the SVGTextElement is
      // viewBox- and transform-aware, so a scaled or isometric plan measures where it actually
      // renders. Per-word precision is deliberately not attempted — labels are short, and the
      // failure mode is whole labels colliding, not words inside one.
      if (!/^(?:text|tspan|textPath)$/i.test(owner.tagName)) continue; // <desc>/<title> never render
      const box = owner.getBoundingClientRect();
      if (box.width > 0 && box.height > 0) {
        glyphs.push({ owner, ownerId, node: textNode, text: value.trim(), rect: rectangle(box), order: order++ });
      }
      continue;
    }
    const horizontal = getComputedStyle(owner).writingMode.startsWith("horizontal");
    for (const match of value.matchAll(/\S+/gu)) {
      const start = match.index ?? 0;
      const segments = horizontal
        ? [{ start, end: start + match[0].length, text: match[0] }]
        : (() => {
            const result: Array<{ start: number; end: number; text: string }> = [];
            let offset = start;
            for (const character of [...match[0]]) {
              result.push({ start: offset, end: offset + character.length, text: character });
              offset += character.length;
            }
            return result;
          })();
      for (const segment of segments) {
        const range = document.createRange();
        range.setStart(textNode, segment.start);
        range.setEnd(textNode, segment.end);
        for (const rawRect of [...range.getClientRects()]) {
          if (rawRect.width <= 0 || rawRect.height <= 0) continue;
          glyphs.push({
            owner,
            ownerId,
            node: textNode,
            text: segment.text,
            rect: glyphInkRectangle(owner, segment.text, rawRect),
            order: order++,
          });
        }
      }
    }
  }

  const viewportBoundary: Rect = {
    left: 0,
    top: 0,
    right: rounded(window.innerWidth),
    bottom: rounded(Math.max(document.documentElement.scrollHeight, root.getBoundingClientRect().bottom)),
    width: rounded(window.innerWidth),
    height: rounded(Math.max(document.documentElement.scrollHeight, root.getBoundingClientRect().bottom)),
  };
  /** Whether any ancestor scrolls on each axis, which makes overflow on that axis reachable rather than lost. */
  const scrollableAxes = (element: HTMLElement): { x: boolean; y: boolean } => {
    let x = false;
    let y = false;
    for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) {
      const style = getComputedStyle(node);
      if (/^(?:auto|scroll)$/.test(style.overflowX)) x = true;
      if (/^(?:auto|scroll)$/.test(style.overflowY)) y = true;
    }
    return { x, y };
  };

  for (const glyph of glyphs) {
    // A horizontal scroller's later items sit outside the viewport by construction — `Gallery.is-strip`
    // is a flex row of `min-width:min(75vw,44rem)` plates admitting up to 8 items, of which only two fit
    // at 1440. Reporting those as escaped text would make the variant unusable for its declared purpose,
    // so the axis a scrollable ancestor governs is excluded here. Text with no scroller above it is
    // still refused exactly as before.
    const scrollable = scrollableAxes(glyph.owner);
    const viewportEscape = (!scrollable.x && (glyph.rect.left < viewportBoundary.left - tolerance || glyph.rect.right > viewportBoundary.right + tolerance)) ||
      (!scrollable.y && (glyph.rect.top < viewportBoundary.top - tolerance || glyph.rect.bottom > viewportBoundary.bottom + tolerance));
    if (viewportEscape) {
      addFinding({ kind: "glyph-viewport-escape", owner: glyph.ownerId, text: glyph.text, glyph: glyph.rect, boundary: viewportBoundary });
    }
    const component = glyph.owner.closest<HTMLElement>("[data-asa-node]");
    if (component) {
      const componentBoundary = rectangle(component.getBoundingClientRect());
      if (escapes(glyph.rect, componentBoundary)) {
        addFinding({ kind: "glyph-component-escape", owner: glyph.ownerId, other: elementIdentity(component), text: glyph.text, glyph: glyph.rect, boundary: componentBoundary });
      }
    }
    let ancestor = glyph.owner.parentElement;
    // A scrollable ancestor makes overflow on its axis reachable, so an outer clip is not a defect for
    // that axis. The strip-variant Gallery is exactly this shape: a flex row with `overflow-x:auto`
    // nested inside `.asa-v7-page{overflow:clip}`. With two plates it fits and nothing fires; a third
    // pushes past the page edge and the walk used to skip the scroller and blame the page for clipping
    // text the reader can simply scroll to.
    let scrollableX = false;
    let scrollableY = false;
    while (ancestor && ancestor !== document.body) {
      const style = getComputedStyle(ancestor);
      if (/^(?:auto|scroll)$/.test(style.overflowX)) scrollableX = true;
      if (/^(?:auto|scroll)$/.test(style.overflowY)) scrollableY = true;
      const clipsX = !scrollableX && /^(?:hidden|clip)$/.test(style.overflowX);
      const clipsY = !scrollableY && /^(?:hidden|clip)$/.test(style.overflowY);
      if (clipsX || clipsY) {
        const boundary = rectangle(ancestor.getBoundingClientRect());
        const clipped = (clipsX && (glyph.rect.left < boundary.left - tolerance || glyph.rect.right > boundary.right + tolerance)) ||
          (clipsY && (glyph.rect.top < boundary.top - tolerance || glyph.rect.bottom > boundary.bottom + tolerance));
        if (clipped) {
          addFinding({ kind: "glyph-ancestor-clip", owner: glyph.ownerId, other: elementIdentity(ancestor), text: glyph.text, glyph: glyph.rect, boundary });
          break;
        }
      }
      ancestor = ancestor.parentElement;
    }
  }

  const sortedGlyphs = [...glyphs].sort((left, right) =>
    left.rect.top - right.rect.top || left.rect.left - right.rect.left || left.order - right.order);
  const clearanceKeys = new Set<string>();
  type LayoutRelationship = {
    axis: "horizontal" | "vertical";
    firstBranch: HTMLElement;
    secondBranch: HTMLElement;
    declaredGap: number;
  };
  const directBranch = (owner: HTMLElement, ancestor: HTMLElement): HTMLElement | undefined => {
    let current: HTMLElement | null = owner;
    while (current?.parentElement && current.parentElement !== ancestor) current = current.parentElement;
    return current?.parentElement === ancestor ? current : undefined;
  };
  const layoutRelationship = (left: Glyph, right: Glyph, axis: "horizontal" | "vertical"): LayoutRelationship | undefined => {
    let ancestor: HTMLElement | null = left.owner.parentElement;
    while (ancestor && ancestor !== root.parentElement) {
      if (ancestor.contains(right.owner)) {
        const style = getComputedStyle(ancestor);
        const display = style.display;
        if (display.includes("grid") || display.includes("flex")) {
          const firstBranch = directBranch(left.owner, ancestor);
          const secondBranch = directBranch(right.owner, ancestor);
          if (firstBranch && secondBranch && firstBranch !== secondBranch) {
            const declaredGap = Number.parseFloat(axis === "horizontal" ? style.columnGap : style.rowGap) || 0;
            if (declaredGap > tolerance) return { axis, firstBranch, secondBranch, declaredGap };
          }
        }
      }
      if (ancestor === root) break;
      ancestor = ancestor.parentElement;
    }
    return undefined;
  };
  const addClearanceFinding = (left: Glyph, right: Glyph, axis: "horizontal" | "vertical"): void => {
    const relationship = layoutRelationship(left, right, axis);
    if (!relationship) return;
    const firstBranch = rectangle(relationship.firstBranch.getBoundingClientRect());
    const secondBranch = rectangle(relationship.secondBranch.getBoundingClientRect());
    const firstBeforeSecond = axis === "horizontal"
      ? firstBranch.right <= secondBranch.left + tolerance
      : firstBranch.bottom <= secondBranch.top + tolerance;
    const secondBeforeFirst = axis === "horizontal"
      ? secondBranch.right <= firstBranch.left + tolerance
      : secondBranch.bottom <= firstBranch.top + tolerance;
    if (!firstBeforeSecond && !secondBeforeFirst) return;
    const [beforeGlyph, afterGlyph, afterBranch] = firstBeforeSecond
      ? [left, right, secondBranch] as const
      : [right, left, firstBranch] as const;
    const crossAxisOverlap = axis === "horizontal"
      ? Math.min(beforeGlyph.rect.bottom, afterGlyph.rect.bottom) - Math.max(beforeGlyph.rect.top, afterGlyph.rect.top)
      : Math.min(beforeGlyph.rect.right, afterGlyph.rect.right) - Math.max(beforeGlyph.rect.left, afterGlyph.rect.left);
    if (crossAxisOverlap <= tolerance) return;
    const clearance = axis === "horizontal"
      ? afterGlyph.rect.left - beforeGlyph.rect.right
      : afterGlyph.rect.top - beforeGlyph.rect.bottom;
    if (clearance < 0) return; // Literal ink intersections are reported by glyph-glyph-overlap.
    const expectedClearance = Math.min(8, Math.max(4, relationship.declaredGap * .25));
    if (clearance >= expectedClearance - tolerance) return;
    const branchIds = [elementIdentity(relationship.firstBranch), elementIdentity(relationship.secondBranch)].sort();
    const clearanceKey = `${axis}|${branchIds[0]}|${branchIds[1]}`;
    if (clearanceKeys.has(clearanceKey)) return;
    clearanceKeys.add(clearanceKey);
    const ordered = beforeGlyph.ownerId < afterGlyph.ownerId ||
      (beforeGlyph.ownerId === afterGlyph.ownerId && beforeGlyph.order < afterGlyph.order)
      ? [beforeGlyph, afterGlyph] as const
      : [afterGlyph, beforeGlyph] as const;
    addFinding({
      kind: "glyph-layout-clearance",
      owner: ordered[0].ownerId,
      other: ordered[1].ownerId,
      text: ordered[0].text,
      otherText: ordered[1].text,
      glyph: ordered[0].rect,
      boundary: afterBranch,
      clearance: rounded(clearance),
      expectedClearance: rounded(expectedClearance),
    });
  };
  const active: Glyph[] = [];
  for (const glyph of sortedGlyphs) {
    for (let index = active.length - 1; index >= 0; index -= 1) {
      if (active[index]!.rect.bottom <= glyph.rect.top + tolerance) active.splice(index, 1);
    }
    for (const other of active) {
      if (glyph.node === other.node && glyph.text === other.text && glyph.rect.left === other.rect.left && glyph.rect.top === other.rect.top) continue;
      if (glyph.owner !== other.owner && (glyph.owner.contains(other.owner) || other.owner.contains(glyph.owner))) continue;
      const overlap = intersection(glyph.rect, other.rect);
      if (!overlap) {
        addClearanceFinding(glyph, other, "horizontal");
        continue;
      }
      const ordered = glyph.ownerId < other.ownerId || (glyph.ownerId === other.ownerId && glyph.order < other.order)
        ? [glyph, other] as const
        : [other, glyph] as const;
      addFinding({
        kind: "glyph-glyph-overlap",
        owner: ordered[0].ownerId,
        other: ordered[1].ownerId,
        text: ordered[0].text,
        otherText: ordered[1].text,
        glyph: ordered[0].rect,
        overlap,
      });
    }
    active.push(glyph);
  }
  const horizontallySortedGlyphs = [...glyphs].sort((left, right) =>
    left.rect.left - right.rect.left || left.rect.top - right.rect.top || left.order - right.order);
  const horizontallyActive: Glyph[] = [];
  for (const glyph of horizontallySortedGlyphs) {
    for (let index = horizontallyActive.length - 1; index >= 0; index -= 1) {
      if (horizontallyActive[index]!.rect.right <= glyph.rect.left + tolerance) horizontallyActive.splice(index, 1);
    }
    for (const other of horizontallyActive) {
      if (glyph.owner !== other.owner && (glyph.owner.contains(other.owner) || other.owner.contains(glyph.owner))) continue;
      if (!intersection(glyph.rect, other.rect)) addClearanceFinding(glyph, other, "vertical");
    }
    horizontallyActive.push(glyph);
  }

  type Surface = { element: HTMLElement; elementId: string; rect: Rect };
  const colorHasPaint = (value: string): boolean => {
    if (value === "transparent") return false;
    const alpha = value.match(/rgba?\([^)]*[,/]\s*([\d.]+)\s*\)$/)?.[1];
    return alpha === undefined || Number(alpha) > .01;
  };
  const surfaces: Surface[] = [];
  for (const element of [...root.querySelectorAll<HTMLElement>("*")].filter(visible)) {
    if (element.closest("[data-asa-register-ornament],[data-asa-overlap-surface]") ||
        /^(?:script|style|template|noscript)$/i.test(element.tagName)) continue;
    const style = getComputedStyle(element);
    const raw = element.getBoundingClientRect();
    const elementId = elementIdentity(element);
    const addSurface = (left: number, top: number, width: number, height: number): void => {
      if (width > tolerance && height > tolerance) surfaces.push({
        element,
        elementId,
        rect: rectangle(new DOMRect(left, top, width, height)),
      });
    };
    const replaced = /^(?:img|svg|canvas|video|iframe|object|embed)$/i.test(element.tagName);
    if (replaced || colorHasPaint(style.backgroundColor) || style.backgroundImage !== "none") {
      addSurface(raw.left, raw.top, raw.width, raw.height);
    }
    const borders = [
      ["top", Number.parseFloat(style.borderTopWidth) || 0],
      ["right", Number.parseFloat(style.borderRightWidth) || 0],
      ["bottom", Number.parseFloat(style.borderBottomWidth) || 0],
      ["left", Number.parseFloat(style.borderLeftWidth) || 0],
    ] as const;
    for (const [side, width] of borders) {
      if (width <= 0 || style[`border${side[0]!.toUpperCase()}${side.slice(1)}Style` as "borderTopStyle"] === "none") continue;
      if (side === "top") addSurface(raw.left, raw.top, raw.width, width);
      else if (side === "right") addSurface(raw.right - width, raw.top, width, raw.height);
      else if (side === "bottom") addSurface(raw.left, raw.bottom - width, raw.width, width);
      else addSurface(raw.left, raw.top, width, raw.height);
    }
  }
  surfaces.sort((left, right) =>
    left.elementId.localeCompare(right.elementId) || left.rect.top - right.rect.top || left.rect.left - right.rect.left);
  type SurfaceGlyphIntersection = {
    surface: Surface;
    glyph: Glyph;
    overlap: Rect;
    documentX: number;
    documentY: number;
  };
  const priorScrollX = window.scrollX;
  const priorScrollY = window.scrollY;
  const surfaceGlyphIntersections: SurfaceGlyphIntersection[] = [];
  for (const surface of surfaces) {
    for (const glyph of glyphs) {
      if (surface.element === glyph.owner || surface.element.contains(glyph.owner) || glyph.owner.contains(surface.element)) continue;
      const overlap = intersection(glyph.rect, surface.rect);
      if (!overlap) continue;
      surfaceGlyphIntersections.push({
        surface,
        glyph,
        overlap,
        documentX: priorScrollX + overlap.left + overlap.width / 2,
        documentY: priorScrollY + overlap.top + overlap.height / 2,
      });
    }
  }
  surfaceGlyphIntersections.sort((left, right) =>
    left.documentY - right.documentY || left.documentX - right.documentX ||
    left.surface.elementId.localeCompare(right.surface.elementId) || left.glyph.order - right.glyph.order);
  const occludesAt = (
    candidate: SurfaceGlyphIntersection,
    documentX: number,
    documentY: number,
  ): boolean => {
    const maximumScrollY = Math.max(0, document.documentElement.scrollHeight - window.innerHeight);
    const targetScrollY = Math.max(0, Math.min(documentY - window.innerHeight / 2, maximumScrollY));
    window.scrollTo(priorScrollX, targetScrollY);
    const viewportX = Math.min(window.innerWidth - .5, Math.max(.5, documentX - window.scrollX));
    const viewportY = Math.min(window.innerHeight - .5, Math.max(.5, documentY - window.scrollY));
    const stack = document.elementsFromPoint(viewportX, viewportY);
    const surfaceIndex = stack.indexOf(candidate.surface.element);
    const ownerIndex = stack.indexOf(candidate.glyph.owner);
    return surfaceIndex >= 0 && ownerIndex >= 0 && surfaceIndex < ownerIndex;
  };
  try {
    for (const candidate of surfaceGlyphIntersections) {
      const { overlap } = candidate;
      const insetX = Math.min(.5, overlap.width / 4);
      const insetY = Math.min(.5, overlap.height / 4);
      const points = [
        [candidate.documentX, candidate.documentY],
        [priorScrollX + overlap.left + insetX, priorScrollY + overlap.top + insetY],
        [priorScrollX + overlap.right - insetX, priorScrollY + overlap.bottom - insetY],
      ] as const;
      if (!points.some(([x, y]) => occludesAt(candidate, x, y))) continue;
      addFinding({
        kind: "glyph-element-overlap",
        owner: candidate.glyph.ownerId,
        other: candidate.surface.elementId,
        text: candidate.glyph.text,
        glyph: candidate.glyph.rect,
        boundary: candidate.surface.rect,
        overlap,
      });
    }
  } finally {
    window.scrollTo(priorScrollX, priorScrollY);
  }

  const ornaments = [...root.querySelectorAll<HTMLElement>("[data-asa-register-ornament],[data-asa-overlap-surface]")]
    .filter(visible)
    .sort((left, right) => elementIdentity(left).localeCompare(elementIdentity(right)));
  for (const ornament of ornaments) {
    const style = getComputedStyle(ornament);
    const raw = ornament.getBoundingClientRect();
    const horizontalBorder = Math.max(Number.parseFloat(style.borderLeftWidth) || 0, Number.parseFloat(style.borderRightWidth) || 0);
    const verticalBorder = Math.max(Number.parseFloat(style.borderTopWidth) || 0, Number.parseFloat(style.borderBottomWidth) || 0);
    const ornamentRect = rectangle(new DOMRect(
      raw.left,
      raw.top,
      Math.max(raw.width, horizontalBorder, 1),
      Math.max(raw.height, verticalBorder, 1),
    ));
    const ornamentId = elementIdentity(ornament);
    for (const glyph of glyphs) {
      if (ornament.contains(glyph.owner)) continue;
      const overlap = intersection(glyph.rect, ornamentRect);
      if (overlap) addFinding({
        kind: "glyph-ornament-overlap",
        owner: glyph.ownerId,
        other: ornamentId,
        text: glyph.text,
        glyph: glyph.rect,
        boundary: ornamentRect,
        overlap,
      });
    }
  }

  findings.sort((left, right) =>
    left.kind.localeCompare(right.kind) || left.owner.localeCompare(right.owner) ||
    (left.other ?? "").localeCompare(right.other ?? "") || left.glyph.top - right.glyph.top || left.glyph.left - right.glyph.left);
  return {
    schemaVersion: 2,
    root: rootSelector,
    glyphCount: glyphs.length,
    elementCount: owners.size,
    surfaceCount: surfaces.length,
    ornamentCount: ornaments.length,
    findings,
  };
}
