/**
 * backdrop-contrast-v1 — text over a raster background must actually clear a contrast floor,
 * measured against the pixels it sits on.
 *
 * Round 10 settled why this must be photometric. The scrim system was already fail-closed about
 * PRESENCE (a raster background may not carry scrim "none"), but presence was the only decidable
 * half: the atrium hero shipped white copy over pale specular chrome behind a correctly rendered
 * medium scrim, and both blinded reviewers measured it near 2:1. The token contrast check cannot
 * see image backgrounds, so sufficiency lived in a convention — "a bg-colored veil at a fixed
 * opacity is enough" — that a bright image class quietly falsified. The pixels that decide the
 * question exist at capture; this inspector reads them.
 *
 * The model: for each `.asa-v7-background-media`, draw its image to an offscreen canvas at the
 * rendered cover geometry, composite the actual ::after scrim (color and opacity read from the
 * live style, so a register or opacity change is automatically measured, never assumed), then
 * sample the region beneath every visible text run in the owning section and compute WCAG
 * contrast against the run's own ink. A finding requires a fifth of the run's footprint below
 * the floor — a single bright fleck under one glyph is not a defect; a headline lying on a
 * near-white field is.
 *
 * The floor is 3.0 for all text, calibrated to the boards rather than to WCAG tiers: the failed
 * atrium hero sits near 2:1, while the foundry CTA both reviewers shipped (with a "marginal"
 * note) must keep passing. Gates encode discovered failure classes, not taste.
 *
 * Bounded honestly: background videos and non-normal blend modes are skipped rather than guessed
 * at, and object-fit values other than cover fall back to a stretched draw that still measures
 * tone. Self-contained so Playwright can serialize it into the page, in the glyph-bounds idiom.
 */

export interface V7BackdropContrastFinding {
  /** "backdrop-contrast" is ink over a raster background; "surface-contrast" is ink over a composed
   *  token surface (a `surface` mark), where the failing colour pair is exact rather than sampled. */
  kind: "backdrop-contrast" | "surface-contrast";
  /** tag.class identity of the text's element. */
  owner: string;
  text: string;
  /** 10th-percentile contrast across the sampled footprint — "how bad the bad fifth is". */
  contrast: number;
  /** Fraction of sampled points below the floor. */
  shortfallShare: number;
  minimumContrast: number;
  scrim: string;
}

export interface V7BackdropContrastReport {
  version: "backdrop-contrast-v1";
  findings: V7BackdropContrastFinding[];
}

export async function inspectV7BackdropContrast(
  options: { minimumContrast?: number } = {},
): Promise<V7BackdropContrastReport> {
  const minimum = options.minimumContrast ?? 3;
  const findings: V7BackdropContrastFinding[] = [];

  const parseColor = (value: string): [number, number, number, number] | undefined => {
    const srgb = value.match(/^color\(srgb\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)(?:\s*\/\s*([\d.-]+))?\)$/);
    if (srgb) return [Number(srgb[1]) * 255, Number(srgb[2]) * 255, Number(srgb[3]) * 255, Number(srgb[4] ?? 1)];
    const parts = value.match(/[\d.]+/g)?.map(Number);
    if (!parts || parts.length < 3) return undefined;
    return [parts[0]!, parts[1]!, parts[2]!, parts[3] ?? 1];
  };
  const channelLuminance = (channel: number): number => {
    const normalized = channel / 255;
    return normalized <= 0.04045 ? normalized / 12.92 : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  const luminanceOf = (red: number, green: number, blue: number): number =>
    0.2126 * channelLuminance(red) + 0.7152 * channelLuminance(green) + 0.0722 * channelLuminance(blue);

  for (const media of Array.from(document.querySelectorAll<HTMLElement>(".asa-v7-background-media"))) {
    if (findings.length >= 20) break;
    const image = media.querySelector<HTMLImageElement>("img");
    if (!image) continue; // Videos are skipped, not guessed at.
    const section = media.parentElement;
    if (!section) continue;
    const mediaBox = media.getBoundingClientRect();
    if (mediaBox.width < 1 || mediaBox.height < 1) continue;
    const imageStyle = getComputedStyle(image);
    if (imageStyle.mixBlendMode && imageStyle.mixBlendMode !== "normal") continue;
    if (!image.complete) {
      // A lazy background below the viewport may never start loading, and decode() can stall on it
      // in Chromium rather than reject. Force it eager and give it a bounded window; an image that
      // still is not ready is skipped, never awaited into a hung capture.
      image.loading = "eager";
      const decoded = await Promise.race([
        image.decode().then(() => true, () => false),
        new Promise<boolean>((resolve) => setTimeout(() => resolve(false), 3000)),
      ]);
      if (!decoded && !image.complete) continue;
    }
    if (!image.naturalWidth || !image.naturalHeight) continue;

    // The scrim as it actually renders, never as declared.
    const overlayStyle = getComputedStyle(media, "::after");
    const overlayColor = parseColor(overlayStyle.backgroundColor) ?? [0, 0, 0, 1];
    const overlayOpacity = Number.parseFloat(overlayStyle.opacity);
    const overlayAlpha = (Number.isFinite(overlayOpacity) ? overlayOpacity : 0) * overlayColor[3];

    const scale = Math.min(1, 480 / mediaBox.width);
    const canvasWidth = Math.max(1, Math.round(mediaBox.width * scale));
    const canvasHeight = Math.max(1, Math.round(mediaBox.height * scale));
    const canvas = document.createElement("canvas");
    canvas.width = canvasWidth;
    canvas.height = canvasHeight;
    const context = canvas.getContext("2d", { willReadFrequently: true });
    if (!context) continue;
    if (imageStyle.objectFit === "cover") {
      const coverScale = Math.max(canvasWidth / image.naturalWidth, canvasHeight / image.naturalHeight);
      const drawnWidth = image.naturalWidth * coverScale;
      const drawnHeight = image.naturalHeight * coverScale;
      const position = imageStyle.objectPosition.split(" ").map((part) => Number.parseFloat(part));
      const xShare = imageStyle.objectPosition.includes("%") ? (position[0] ?? 50) / 100 : 0.5;
      const yShare = imageStyle.objectPosition.includes("%") ? (position[1] ?? 50) / 100 : 0.5;
      context.drawImage(image, (canvasWidth - drawnWidth) * xShare, (canvasHeight - drawnHeight) * yShare, drawnWidth, drawnHeight);
    } else {
      context.drawImage(image, 0, 0, canvasWidth, canvasHeight);
    }
    let pixels: Uint8ClampedArray;
    try {
      pixels = context.getImageData(0, 0, canvasWidth, canvasHeight).data;
    } catch {
      continue; // A tainting source would throw; inline data URIs never do.
    }
    const backdropLuminance = (x: number, y: number): number => {
      const index = (Math.min(canvasHeight - 1, Math.max(0, Math.round(y))) * canvasWidth + Math.min(canvasWidth - 1, Math.max(0, Math.round(x)))) * 4;
      const red = pixels[index]! * (1 - overlayAlpha) + overlayColor[0] * overlayAlpha;
      const green = pixels[index + 1]! * (1 - overlayAlpha) + overlayColor[1] * overlayAlpha;
      const blue = pixels[index + 2]! * (1 - overlayAlpha) + overlayColor[2] * overlayAlpha;
      return luminanceOf(red, green, blue);
    };

    for (const element of Array.from(section.querySelectorAll<HTMLElement>("*"))) {
      if (findings.length >= 20) break;
      if (media.contains(element)) continue;
      const style = getComputedStyle(element);
      if (style.display === "none" || style.visibility === "hidden") continue;
      const ink = parseColor(style.color);
      if (!ink || ink[3] < 0.5) continue;
      const inkLuminance = luminanceOf(ink[0], ink[1], ink[2]);
      // Ink over an opaque intermediate surface (a card, a plate) is that surface's problem, and
      // the token contrast check already owns it.
      let opaqueAncestor = false;
      for (let current: HTMLElement | null = element; current && current !== section; current = current.parentElement) {
        const surface = parseColor(getComputedStyle(current).backgroundColor);
        if (surface && surface[3] >= 0.95) { opaqueAncestor = true; break; }
      }
      if (opaqueAncestor) continue;
      let text = "";
      const contrasts: number[] = [];
      for (const child of Array.from(element.childNodes)) {
        if (child.nodeType !== Node.TEXT_NODE) continue;
        const value = (child.textContent ?? "").replace(/\s+/g, " ").trim();
        if (!value) continue;
        text += value;
        const range = document.createRange();
        range.selectNodeContents(child);
        for (const rect of Array.from(range.getClientRects())) {
          const left = Math.max(rect.left, mediaBox.left);
          const right = Math.min(rect.right, mediaBox.right);
          const top = Math.max(rect.top, mediaBox.top);
          const bottom = Math.min(rect.bottom, mediaBox.bottom);
          if (right - left < 1 || bottom - top < 1) continue;
          const step = Math.max(2 / scale, Math.sqrt(((right - left) * (bottom - top)) / 400));
          for (let y = top; y < bottom; y += step) {
            for (let x = left; x < right; x += step) {
              const backdrop = backdropLuminance((x - mediaBox.left) * scale, (y - mediaBox.top) * scale);
              const [bright, dark] = backdrop > inkLuminance ? [backdrop, inkLuminance] : [inkLuminance, backdrop];
              contrasts.push((bright + 0.05) / (dark + 0.05));
            }
          }
        }
      }
      if (contrasts.length < 16) continue;
      contrasts.sort((a, b) => a - b);
      const shortfallShare = contrasts.filter((value) => value < minimum).length / contrasts.length;
      if (shortfallShare <= 0.2) continue;
      findings.push({
        kind: "backdrop-contrast",
        owner: [element.tagName.toLowerCase(), ...Array.from(element.classList)].join("."),
        text: text.slice(0, 60),
        contrast: Math.round(contrasts[Math.floor(contrasts.length * 0.1)]! * 10) / 10,
        shortfallShare: Math.round(shortfallShare * 100) / 100,
        minimumContrast: minimum,
        scrim: media.getAttribute("data-asa-scrim") ?? "medium",
      });
    }
  }

  /**
   * Composed surfaces (marks, layer 3).
   *
   * The raster pass above deliberately skips ink over an opaque intermediate box, on the grounds that
   * the token contrast check owns it. That was true while every box inherited the page's own fg/bg
   * pair. A `surface` mark breaks the assumption: it composes a NEW backdrop from tokens
   * (`color-mix` blends, an inverted swap, a translucent veil over whatever lies beneath) and the
   * token check — which knows only the identity's flat pairs — cannot see the result. So the mark's
   * effective backdrop is composited here, from the element's own background down through its
   * ancestors until something is opaque, which is exactly the shell-surface ∘ box-surface stack.
   *
   * Pure colour arithmetic: the browser has already resolved every blend into a concrete rgba, so
   * this needs no canvas and no image decode.
   */
  const effectiveBackdrop = (start: HTMLElement): [number, number, number] | undefined => {
    let red = 0, green = 0, blue = 0, remaining = 1;
    for (let node: HTMLElement | null = start; node; node = node.parentElement) {
      const layer = parseColor(getComputedStyle(node).backgroundColor);
      if (!layer || layer[3] <= 0) continue;
      const alpha = Math.min(1, layer[3]) * remaining;
      red += layer[0] * alpha;
      green += layer[1] * alpha;
      blue += layer[2] * alpha;
      remaining -= alpha;
      if (remaining <= 0.01) return [red, green, blue];
    }
    // Nothing opaque anywhere up the chain: the page's own canvas is the floor, and a page whose
    // root background is transparent is outside what this inspector can honestly measure.
    return remaining > 0.5 ? undefined : [red, green, blue];
  };

  for (const box of Array.from(document.querySelectorAll<HTMLElement>("[data-asa-surface]"))) {
    if (findings.length >= 20) break;
    // A raster background inside the box is the other pass's subject; measuring the token surface
    // underneath it would report a backdrop the reader never sees.
    if (box.querySelector(".asa-v7-background-media")) continue;
    const surface = box.getAttribute("data-asa-surface") ?? "none";
    for (const element of Array.from(box.querySelectorAll<HTMLElement>("*"))) {
      if (findings.length >= 20) break;
      // The innermost surface owns its ink; an outer surface must not also report it.
      if (element.closest("[data-asa-surface]") !== box) continue;
      const style = getComputedStyle(element);
      if (style.display === "none" || style.visibility === "hidden") continue;
      const ink = parseColor(style.color);
      if (!ink || ink[3] < 0.5) continue;
      const text = Array.from(element.childNodes)
        .filter((child) => child.nodeType === Node.TEXT_NODE)
        .map((child) => (child.textContent ?? "").replace(/\s+/g, " ").trim())
        .filter(Boolean)
        .join(" ");
      if (!text) continue;
      const rects = Array.from(element.getClientRects()).filter((rect) => rect.width > 2 && rect.height > 2);
      if (rects.length === 0) continue;
      const backdrop = effectiveBackdrop(element);
      if (!backdrop) continue;
      const inkLuminance = luminanceOf(ink[0], ink[1], ink[2]);
      const backdropLuminance = luminanceOf(backdrop[0], backdrop[1], backdrop[2]);
      const [bright, dark] = backdropLuminance > inkLuminance
        ? [backdropLuminance, inkLuminance]
        : [inkLuminance, backdropLuminance];
      const contrast = (bright + 0.05) / (dark + 0.05);
      if (contrast >= minimum) continue;
      findings.push({
        kind: "surface-contrast",
        owner: [element.tagName.toLowerCase(), ...Array.from(element.classList)].join("."),
        text: text.slice(0, 60),
        contrast: Math.round(contrast * 10) / 10,
        // A composed surface is one flat colour, so the whole run fails together.
        shortfallShare: 1,
        minimumContrast: minimum,
        scrim: `surface:${surface}`,
      });
    }
  }
  return { version: "backdrop-contrast-v1", findings };
}
