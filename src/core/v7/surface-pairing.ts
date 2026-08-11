/**
 * Surface pairing — the ink/ground pair-split gate, measured across the whole register field.
 *
 * WHY THIS EXISTS. r13c lost two on-axis cells to a `surface-contrast` refusal at capture: a CTA's
 * h2 reading 1.1:1 against its own section. The round's RESULT named it "mark-composition contrast"
 * and proposed a static mark x palette table. That diagnosis was wrong, and the table would have
 * found nothing: `raised` on parallax-atrium computes 16.65:1 from tokens alone.
 *
 * The mechanism is a CASCADE pair-split. `.asa-v7-cta[data-asa-variant=boxed]` pairs an accent
 * ground with on-accent ink at (0,2,0). A family or register rule that repaints the same box's
 * ground — dimensional-chrome's `[data-asa-surface=raised]` gradient, parallax-atrium's own section
 * gradient — wins background at (0,3,0) and says nothing about color, so the dark on-accent ink
 * stands on a dark ground. The mark was never the cause: the identical split reads 1.09:1 with no
 * mark at all. The composed-surface scanner walks `[data-asa-surface]` boxes, so a mark was only
 * ever the reason anyone LOOKED — marked pages reported a defect every unmarked page in those
 * registers also had.
 *
 * WHY A MEASUREMENT AND NOT A COMPILE GATE. Which rule wins `color` and which wins `background` for
 * a given box is a fact about the cascade, and the browser is its only honest authority. The static
 * text version of the same invariant ("a rule that repaints a ground must restate ink") flags 108
 * rules, nearly all benign — a ratchet nobody can read. So the gate builds every
 * (register x variant x mark) cell, lets the browser resolve it, and applies the same contrast math
 * `backdrop-contrast.ts` applies at capture. What capture refuses one page at a time, this refuses
 * for the whole field, before a board is ever dumped.
 *
 * ONE SHEET PER ARCHETYPE is load-bearing. `:root` carries the archetype's token defaults and a
 * register that pins only some roles falls through to them; measuring 96 registers against a single
 * archetype's tokens reported 12 registers as illegible whose ink was simply another archetype's
 * on-accent. Calibration discipline, kept because it cost an hour: confirm the instrument
 * reproduces the known failure (parallax-atrium boxed/raised at 1.09 against capture's 1.1) before
 * believing any cell it reports.
 */
import { mkdtempSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright";
import { ARCHETYPE_PROFILES } from "./profiles.js";
import { renderV7Css } from "./renderer-preact.js";
import { previewDesignSystem, type PreviewArchetype } from "./preview-design-system.js";
import { V7_SURFACE_MARKS } from "./marks.js";
import { V7_COMPONENT_CATALOG } from "./catalog.js";

/** The composed-surface floor `backdrop-contrast.ts` enforces at capture. One number, one place. */
export const V7_SURFACE_PAIRING_FLOOR = 3;

/**
 * Cells below the floor for a reason this gate cannot fix, each carrying the evidence that put it
 * here. The list may only shrink — a new entry is a decision, not a workaround. Empty is the state
 * the repairs reached and the ratchet holds.
 */
export const V7_REGISTERED_SUB_FLOOR: readonly string[] = [];

export interface V7SurfacePairingCell {
  register: string;
  archetype: string;
  variant: string;
  surface: string;
  role: string;
  contrast: number;
}

export const surfacePairingKey = (cell: V7SurfacePairingCell): string =>
  `${cell.register}|${cell.variant}|${cell.surface}|${cell.role}`;

/**
 * Runs in the page, as source text: the bundler renames functions on the way through and a renamed
 * function does not survive serialization into the browser.
 *
 * Deliberately mirrors `backdrop-contrast.ts`'s composed-surface pass — the same colour parse, the
 * same relative-luminance curve, and the same walk that composites each ancestor's background-color
 * until something is opaque — so a cell this reports is a cell capture would refuse.
 */
const MEASURE_IN_PAGE = `(() => {
  const parseColor = (value) => {
    const srgb = value.match(/^color\\(srgb\\s+([\\d.-]+)\\s+([\\d.-]+)\\s+([\\d.-]+)(?:\\s*\\/\\s*([\\d.-]+))?\\)$/);
    if (srgb) return [Number(srgb[1]) * 255, Number(srgb[2]) * 255, Number(srgb[3]) * 255, Number(srgb[4] ?? 1)];
    const parts = value.match(/[\\d.]+/g);
    if (!parts || parts.length < 3) return undefined;
    const numbers = parts.map(Number);
    return [numbers[0], numbers[1], numbers[2], numbers[3] ?? 1];
  };
  const channel = (value) => {
    const normalized = value / 255;
    return normalized <= 0.04045 ? normalized / 12.92 : Math.pow((normalized + 0.055) / 1.055, 2.4);
  };
  const luminanceOf = (red, green, blue) => 0.2126 * channel(red) + 0.7152 * channel(green) + 0.0722 * channel(blue);
  const effectiveBackdrop = (start) => {
    let red = 0, green = 0, blue = 0, remaining = 1;
    for (let node = start; node; node = node.parentElement) {
      const layer = parseColor(getComputedStyle(node).backgroundColor);
      if (!layer || layer[3] <= 0) continue;
      const alpha = Math.min(1, layer[3]) * remaining;
      red += layer[0] * alpha; green += layer[1] * alpha; blue += layer[2] * alpha;
      remaining -= alpha;
      if (remaining <= 0.01) return [red, green, blue];
    }
    return remaining > 0.5 ? undefined : [red, green, blue];
  };
  const out = [];
  for (const box of Array.from(document.querySelectorAll("[data-probe]"))) {
    const parts = (box.getAttribute("data-probe") || "").split("|");
    const pairs = [["h2", box.querySelector("h2")], ["button", box.querySelector(".asa-v7-button")]];
    for (const [role, element] of pairs) {
      if (!element) continue;
      const ink = parseColor(getComputedStyle(element).color);
      const backdrop = effectiveBackdrop(element);
      if (!ink || ink[3] < 0.5 || !backdrop) continue;
      const inkLuminance = luminanceOf(ink[0], ink[1], ink[2]);
      const backdropLuminance = luminanceOf(backdrop[0], backdrop[1], backdrop[2]);
      const bright = Math.max(inkLuminance, backdropLuminance);
      const dark = Math.min(inkLuminance, backdropLuminance);
      out.push({ register: parts[0], variant: parts[1], surface: parts[2], role, contrast: (bright + 0.05) / (dark + 0.05) });
    }
  }
  return out;
})()`;

/** Every (register x CTA variant x surface mark) cell, measured in a real browser. */
export async function measureSurfacePairing(): Promise<readonly V7SurfacePairingCell[]> {
  const ctaVariants = (V7_COMPONENT_CATALOG.list().find((definition) => definition.name === "CTA")?.variants ?? [])
    .map((variant) => (typeof variant === "string" ? variant : variant.id));
  if (ctaVariants.length === 0) throw new Error("CTA has no variants — the matrix would measure nothing");

  const directory = mkdtempSync(join(tmpdir(), "asa-pairing-"));
  const pages: { archetype: string; file: string }[] = [];
  for (const profile of ARCHETYPE_PROFILES) {
    const registers = profile.registers.map((register) => {
      const cells: string[] = [];
      for (const variant of ctaVariants) {
        for (const surface of V7_SURFACE_MARKS) {
          const attribute = surface === "none" ? "" : ` data-asa-surface="${surface}"`;
          cells.push(
            `<section class="asa-v7-component asa-v7-cta is-${variant}" data-asa-variant="${variant}"${attribute}` +
            ` data-probe="${register.id}|${variant}|${surface}">` +
            `<div><h2>Now stage your own system.</h2><p class="asa-v7-cta-body">Body copy for the probe.</p></div>` +
            `<a class="asa-v7-button is-solid" href="#x">Start trial</a></section>`,
          );
        }
      }
      return `<div class="asa-v7-page" data-asa-archetype="${profile.archetypeId}" data-asa-register="${register.id}" data-asa-kind="marketing">${cells.join("")}</div>`;
    });
    const file = join(directory, `${profile.archetypeId}.html`);
    const css = renderV7Css(previewDesignSystem(profile.archetypeId as PreviewArchetype));
    writeFileSync(file, `<!doctype html><html><head><meta charset="utf-8"><style>${css}</style></head><body>${registers.join("")}</body></html>`);
    pages.push({ archetype: profile.archetypeId, file });
  }

  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  const cells: V7SurfacePairingCell[] = [];
  try {
    for (const entry of pages) {
      await page.goto(`file://${entry.file}`);
      const measured = await page.evaluate(MEASURE_IN_PAGE) as Omit<V7SurfacePairingCell, "archetype">[];
      for (const cell of measured) cells.push({ ...cell, archetype: entry.archetype });
    }
  } finally {
    await browser.close();
    rmSync(directory, { recursive: true, force: true });
  }
  return cells;
}
