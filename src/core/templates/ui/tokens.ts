/**
 * Derive the UI token subset from a resolved DesignSystem — pure hex math, no schema change.
 * Semantic colours start from fixed anchors (green/amber/red) and are blended toward the identity
 * foreground/background so they sit in the identity's temperature; contrast is kept usable on both
 * grounds. When archetypes later AUTHOR these (a `ui` token group), this becomes their fallback.
 */

import type { DesignSystem } from "../../design-system/types.js";
import type { UiTokens } from "./types.js";

interface RGB {
  r: number;
  g: number;
  b: number;
}

function parseHex(hex: string): RGB | null {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const n = parseInt(m[1]!, 16);
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

const toHex = (c: RGB): string =>
  `#${[c.r, c.g, c.b].map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, "0")).join("")}`;

const mix = (a: RGB, b: RGB, f: number): RGB => ({
  r: a.r + (b.r - a.r) * f,
  g: a.g + (b.g - a.g) * f,
  b: a.b + (b.b - a.b) * f,
});

/** Rec.601 luminance 0..255 — enough to classify dark vs light grounds. */
const lum = (c: RGB): number => 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;

const rgba = (c: RGB, a: number): string => `rgba(${Math.round(c.r)}, ${Math.round(c.g)}, ${Math.round(c.b)}, ${a})`;

/** Fixed semantic anchors — blended 18% toward the identity fg so they take its temperature,
 *  then nudged toward the ground's opposite pole for contrast. */
const ANCHORS = { success: "#2e9e5b", warn: "#d9942b", danger: "#d64545" } as const;

export function deriveUiTokens(ds: DesignSystem): UiTokens {
  const c = ds.tokens.color;
  const bg = parseHex(c.bg.hex) ?? { r: 250, g: 250, b: 248 };
  const fg = parseHex(c.fg.hex) ?? { r: 20, g: 20, b: 24 };
  const accent = parseHex(c.accent.hex) ?? { r: 216, g: 85, b: 45 };
  const darkGround = lum(bg) < 128;

  const semantic = (anchorHex: string): string => {
    const anchor = parseHex(anchorHex)!;
    // take the identity's temperature, then lift/sink for legibility on the actual ground
    const tempered = mix(anchor, fg, 0.18);
    return toHex(darkGround ? mix(tempered, { r: 255, g: 255, b: 255 }, 0.18) : mix(tempered, { r: 0, g: 0, b: 0 }, 0.06));
  };

  return {
    controlH: "36px",
    controlHSm: "28px",
    focusRing: `0 0 0 2px ${rgba(bg, 1)}, 0 0 0 4px ${rgba(accent, 0.85)}`,
    success: semantic(ANCHORS.success),
    warn: semantic(ANCHORS.warn),
    danger: semantic(ANCHORS.danger),
    borderSubtle: rgba(fg, darkGround ? 0.14 : 0.12),
    borderControl: rgba(fg, darkGround ? 0.26 : 0.22),
    fillHover: rgba(fg, darkGround ? 0.07 : 0.045),
    darkGround,
  };
}
