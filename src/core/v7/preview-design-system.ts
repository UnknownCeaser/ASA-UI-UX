import type { DesignTokens } from "../design-system/types.js";
import type { RenderableDesignSystem } from "./renderer-preact.js";

const palettes = {
  "swiss-modernist": { bg: "#f5f4ef", fg: "#111111", accent: "#e21b23", muted: "#62625d", surface: "#ffffff" },
  "brutalist-maximalist": { bg: "#fffdf2", fg: "#080808", accent: "#ff1900", muted: "#434343", surface: "#fff200" },
  "art-deco-luxe": { bg: "#0b0a09", fg: "#f4ecd8", accent: "#c5a253", muted: "#a79b83", surface: "#17130e" },
  "soft-organic": { bg: "#f7f4f1", fg: "#26332f", accent: "#a45bd4", muted: "#68766f", surface: "#fffdfb" },
  "cyberpunk-hud": { bg: "#070c10", fg: "#d9fbff", accent: "#36e0ff", muted: "#7ba2aa", surface: "#0c171d" },
  "bauhaus-constructivist": { bg: "#eee6d2", fg: "#11100e", accent: "#c92b20", muted: "#625d54", surface: "#f8f1df" },
  "data-editorial": { bg: "#f2efe7", fg: "#191918", accent: "#c5422f", muted: "#66645f", surface: "#fbf9f3" },
  "technical-blueprint": { bg: "#073d6d", fg: "#eef8f6", accent: "#f4a340", muted: "#a9cbd7", surface: "#0b4b80" },
  "solarpunk": { bg: "#f3e4b8", fg: "#173f2a", accent: "#bb6b2f", muted: "#60735a", surface: "#fff5d2" },
  "collage-motion": { bg: "#efe5d2", fg: "#1a1815", accent: "#d4452f", muted: "#655d53", surface: "#fff9ed" },
  "y2k-vaporwave": { bg: "#101436", fg: "#f5f7ff", accent: "#18d5e8", muted: "#adb7d1", surface: "#242957" },
  "editorial-kinetic": { bg: "#f2ede2", fg: "#171513", accent: "#b33b27", muted: "#686158", surface: "#fffaf0" },
  "living-poster": { bg: "#090b0d", fg: "#f5f1e8", accent: "#e69a46", muted: "#aaa59c", surface: "#15191d" },
  "fantasy-mythic": { bg: "#140f18", fg: "#f3e5c7", accent: "#d79a3e", muted: "#aa9680", surface: "#261a2d" },
  "neubrutalism-pop": { bg: "#fff2bd", fg: "#111111", accent: "#ff3f88", muted: "#555148", surface: "#63d9e6" },
  "newsprint-broadsheet": { bg: "#eee8dc", fg: "#181613", accent: "#b51f24", muted: "#625c53", surface: "#f8f2e7" },
  "terminal-interactive": { bg: "#020806", fg: "#84ff9f", accent: "#ffb000", muted: "#58a56f", surface: "#06130d" },
  "webgl-experience": { bg: "#03040a", fg: "#f2f4ff", accent: "#62f5ff", muted: "#8b91aa", surface: "#0c1020" },
  "generative-procedural": { bg: "#f1ead8", fg: "#171612", accent: "#e3422f", muted: "#686257", surface: "#fbf6e9" },
  "dimensional-chrome": { bg: "#070910", fg: "#eef1f8", accent: "#c8d3e8", muted: "#8a93a8", surface: "#111624" },
  "liquid-text": { bg: "#f1ead8", fg: "#201810", accent: "#a62f24", muted: "#71675b", surface: "#fff9e9" },
  "glitch-broken": { bg: "#070708", fg: "#f5f1e8", accent: "#ff174f", muted: "#9a9195", surface: "#141216" },
  "diorama-aquarium": { bg: "#061819", fg: "#eef7e9", accent: "#57d6b1", muted: "#93afa6", surface: "#102928" },
  "steampunk": { bg: "#21170f", fg: "#f2dfb7", accent: "#c9873b", muted: "#b39b75", surface: "#392518" },
} as const;

const fonts = {
  "swiss-modernist": { display: ["Helvetica Neue", "Arial", "sans-serif"], body: ["Helvetica Neue", "Arial", "sans-serif"], mono: ["IBM Plex Mono", "monospace"] },
  "brutalist-maximalist": { display: ["Arial Black", "Impact", "sans-serif"], body: ["Times New Roman", "serif"], mono: ["Courier New", "monospace"] },
  "art-deco-luxe": { display: ["Didot", "Bodoni 72", "serif"], body: ["Avenir Next", "sans-serif"], mono: ["Courier New", "monospace"] },
  "soft-organic": { display: ["Avenir Next Rounded", "Nunito", "Arial", "sans-serif"], body: ["Avenir Next", "Nunito", "Arial", "sans-serif"], mono: ["IBM Plex Mono", "monospace"] },
  "cyberpunk-hud": { display: ["Arial Narrow", "Eurostile", "Arial", "sans-serif"], body: ["IBM Plex Sans", "Arial", "sans-serif"], mono: ["IBM Plex Mono", "Courier New", "monospace"] },
  "bauhaus-constructivist": { display: ["Futura", "Avenir Next", "Arial", "sans-serif"], body: ["Avenir Next", "Arial", "sans-serif"], mono: ["IBM Plex Mono", "monospace"] },
  "data-editorial": { display: ["Helvetica Neue", "Arial", "sans-serif"], body: ["Georgia", "Times New Roman", "serif"], mono: ["IBM Plex Mono", "Courier New", "monospace"] },
  "technical-blueprint": { display: ["Arial Narrow", "Helvetica Neue", "Arial", "sans-serif"], body: ["IBM Plex Mono", "Courier New", "monospace"], mono: ["IBM Plex Mono", "Courier New", "monospace"] },
  "solarpunk": { display: ["Palatino", "Book Antiqua", "Georgia", "serif"], body: ["Avenir Next", "Arial", "sans-serif"], mono: ["IBM Plex Mono", "monospace"] },
  "collage-motion": { display: ["Arial Black", "Impact", "sans-serif"], body: ["Georgia", "Times New Roman", "serif"], mono: ["Courier New", "monospace"] },
  "y2k-vaporwave": { display: ["Arial Black", "Impact", "sans-serif"], body: ["Verdana", "Arial", "sans-serif"], mono: ["Courier New", "monospace"] },
  "editorial-kinetic": { display: ["Didot", "Bodoni 72", "Georgia", "serif"], body: ["Georgia", "Times New Roman", "serif"], mono: ["Courier New", "monospace"] },
  "living-poster": { display: ["Arial Narrow", "Helvetica Neue", "Arial", "sans-serif"], body: ["Helvetica Neue", "Arial", "sans-serif"], mono: ["Courier New", "monospace"] },
  "fantasy-mythic": { display: ["Palatino", "Book Antiqua", "Georgia", "serif"], body: ["Georgia", "Times New Roman", "serif"], mono: ["Courier New", "monospace"] },
  "neubrutalism-pop": { display: ["Arial Black", "Impact", "sans-serif"], body: ["Arial", "Helvetica Neue", "sans-serif"], mono: ["Courier New", "monospace"] },
  "newsprint-broadsheet": { display: ["UnifrakturCook", "Old English Text MT", "Georgia", "serif"], body: ["Georgia", "Times New Roman", "serif"], mono: ["Courier New", "monospace"] },
  "terminal-interactive": { display: ["IBM Plex Mono", "Courier New", "monospace"], body: ["IBM Plex Mono", "Courier New", "monospace"], mono: ["IBM Plex Mono", "Courier New", "monospace"] },
  "webgl-experience": { display: ["Arial Narrow", "Helvetica Neue", "Arial", "sans-serif"], body: ["Helvetica Neue", "Arial", "sans-serif"], mono: ["IBM Plex Mono", "Courier New", "monospace"] },
  "generative-procedural": { display: ["Bodoni 72", "Didot", "Georgia", "serif"], body: ["Helvetica Neue", "Arial", "sans-serif"], mono: ["IBM Plex Mono", "Courier New", "monospace"] },
  "dimensional-chrome": { display: ["Helvetica Neue", "Helvetica", "Arial", "sans-serif"], body: ["Helvetica Neue", "Arial", "sans-serif"], mono: ["IBM Plex Mono", "Courier New", "monospace"] },
  "liquid-text": { display: ["Didot", "Bodoni 72", "Georgia", "serif"], body: ["Georgia", "Times New Roman", "serif"], mono: ["IBM Plex Mono", "Courier New", "monospace"] },
  "glitch-broken": { display: ["Arial Black", "Impact", "sans-serif"], body: ["Helvetica Neue", "Arial", "sans-serif"], mono: ["IBM Plex Mono", "Courier New", "monospace"] },
  "diorama-aquarium": { display: ["Palatino", "Book Antiqua", "Georgia", "serif"], body: ["Avenir Next", "Arial", "sans-serif"], mono: ["IBM Plex Mono", "Courier New", "monospace"] },
  "steampunk": { display: ["Baskerville", "Iowan Old Style", "Georgia", "serif"], body: ["Avenir Next", "Arial", "sans-serif"], mono: ["Courier New", "monospace"] },
} as const;

export type PreviewArchetype = keyof typeof palettes;

/** Browser-safe deterministic identities for Storybook and screenshot gates (no filesystem loader). */
export function previewDesignSystem(archetypeId: PreviewArchetype): RenderableDesignSystem {
  const palette = palettes[archetypeId];
  const font = fonts[archetypeId];
  const tokens: DesignTokens = {
    color: {
      bg: { kind: "color", hex: palette.bg },
      fg: { kind: "color", hex: palette.fg },
      accent: { kind: "color", hex: palette.accent },
      muted: { kind: "color", hex: palette.muted },
      surface: { kind: "color", hex: palette.surface },
    },
    typography: {
      displayFamily: { kind: "fontFamily", family: [...font.display] },
      bodyFamily: { kind: "fontFamily", family: [...font.body] },
      monoFamily: { kind: "fontFamily", family: [...font.mono] },
      weightRegular: { kind: "fontWeight", weight: 400 },
      weightBold: { kind: "fontWeight", weight: 700 },
      scale: {
        xs: { kind: "dimension", value: 12, unit: "px" },
        sm: { kind: "dimension", value: 14, unit: "px" },
        base: { kind: "dimension", value: 16, unit: "px" },
        lg: { kind: "dimension", value: 20, unit: "px" },
        xl: { kind: "dimension", value: 28, unit: "px" },
        "2xl": { kind: "dimension", value: 40, unit: "px" },
        "3xl": { kind: "dimension", value: 64, unit: "px" },
        "4xl": { kind: "dimension", value: 96, unit: "px" },
      },
    },
    space: {
      xs: { kind: "dimension", value: 4, unit: "px" },
      sm: { kind: "dimension", value: 8, unit: "px" },
      md: { kind: "dimension", value: 16, unit: "px" },
      lg: { kind: "dimension", value: 28, unit: "px" },
      xl: { kind: "dimension", value: 48, unit: "px" },
      "2xl": { kind: "dimension", value: 80, unit: "px" },
    },
    radius: {
      sm: { kind: "dimension", value: archetypeId === "soft-organic" ? 18 : archetypeId === "diorama-aquarium" ? 10 : archetypeId === "solarpunk" ? 12 : archetypeId === "y2k-vaporwave" ? 4 : archetypeId === "swiss-modernist" ? 2 : 0, unit: "px" },
      md: { kind: "dimension", value: archetypeId === "soft-organic" ? 28 : archetypeId === "diorama-aquarium" ? 18 : archetypeId === "solarpunk" ? 20 : archetypeId === "y2k-vaporwave" ? 8 : archetypeId === "swiss-modernist" ? 4 : 0, unit: "px" },
      lg: { kind: "dimension", value: archetypeId === "soft-organic" ? 40 : archetypeId === "diorama-aquarium" ? 28 : archetypeId === "solarpunk" ? 32 : archetypeId === "y2k-vaporwave" ? 12 : archetypeId === "swiss-modernist" ? 8 : 0, unit: "px" },
    },
    motion: {
      durationFast: { kind: "duration", value: 120, unit: "ms" },
      durationBase: { kind: "duration", value: 220, unit: "ms" },
      durationSlow: { kind: "duration", value: 420, unit: "ms" },
      easeStandard: { kind: "cubicBezier", value: [0.2, 0, 0, 1] },
      easeEmphasized: { kind: "cubicBezier", value: [0.2, 0.8, 0.2, 1] },
    },
    grid: {
      columns: { kind: "number", value: 12 },
      gutter: { kind: "dimension", value: archetypeId === "brutalist-maximalist" || archetypeId === "cyberpunk-hud" || archetypeId === "newsprint-broadsheet" || archetypeId === "terminal-interactive" ? 12 : 28, unit: "px" },
      maxWidth: { kind: "dimension", value: 1280, unit: "px" },
    },
    illustration: {
      lineWeight: { kind: "dimension", value: 1, unit: "px" },
      cornerRadius: { kind: "dimension", value: archetypeId === "soft-organic" ? 24 : 0, unit: "px" },
      detail: { kind: "number", value: 5 },
    },
  };
  return { meta: { archetypeId }, tokens };
}
