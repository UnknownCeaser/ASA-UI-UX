/**
 * Style Dropper — Phase 3
 *
 * Three-layer absorption pipeline:
 *   Layer 1 — CSS token extraction (Dembrandt CLI subprocess)
 *   Layer 2 — Color palette extraction (Color Thief via Python subprocess)
 *   Layer 3 — CSV row matching (keyword overlap, no LLM, no embeddings)
 *
 * The result is a StylePreset that can be stored and re-applied to new generations.
 */

import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type {
  ColorRow,
  DesignTokenJSON,
  LandingRow,
  StylePreset,
  StyleRow,
  TypographyRow,
} from "../../types.js";
import {
  loadColors,
  loadLanding,
  loadStyles,
  loadTypography,
} from "../csv-parser.js";

const execFileAsync = promisify(execFile);
const __dirname = dirname(fileURLToPath(import.meta.url));
const SCRIPTS_DIR = resolve(__dirname, "../../../scripts");

// ─── Layer 1 — CSS token extraction via Dembrandt CLI ────────────────────────

/**
 * Runs `dembrandt analyze <htmlFile>` and parses the W3C Design Token JSON output.
 * Falls back to an empty token object if Dembrandt is not installed.
 */
async function extractDesignTokens(htmlFilePath: string): Promise<DesignTokenJSON> {
  try {
    const { stdout } = await execFileAsync("dembrandt", [
      "analyze",
      htmlFilePath,
      "--format",
      "w3c-tokens",
    ]);
    return JSON.parse(stdout) as DesignTokenJSON;
  } catch {
    // Dembrandt not installed or failed — return empty tokens
    // Generation still works; Layer 3 CSV matching will use pattern heuristics instead
    return {};
  }
}

// ─── Layer 2 — Color palette via Python/Color Thief ──────────────────────────

interface ExtractedPalette {
  vibrant?: string;
  muted?: string;
  darkVibrant?: string;
  lightVibrant?: string;
  dominant?: string;
}

const COLOR_EXTRACT_SCRIPT = resolve(SCRIPTS_DIR, "color-extract.py");

/**
 * Runs the Color Thief palette extractor via Python subprocess.
 * Renders the HTML at 1440px width via Playwright, then extracts swatches.
 */
async function extractColorPalette(htmlFilePath: string): Promise<ExtractedPalette> {
  try {
    const { stdout } = await execFileAsync("python3", [
      COLOR_EXTRACT_SCRIPT,
      htmlFilePath,
    ]);
    return JSON.parse(stdout) as ExtractedPalette;
  } catch {
    return {};
  }
}

// ─── Layer 3 — CSV row matching (keyword overlap) ────────────────────────────

/**
 * Scores a CSV row by how many of its keyword string terms appear in the probe string.
 */
function keywordScore(probe: string, rowKeywords: string): number {
  const probeLower = probe.toLowerCase();
  const keywords = rowKeywords.toLowerCase().match(/\b[\w-]+\b/g) ?? [];
  return keywords.filter((kw) => probeLower.includes(kw)).length;
}

/**
 * Returns the best-matching row from a list, scored by keyword overlap.
 * Falls back to the first row if nothing matches.
 */
function bestMatch<T extends Record<string, string>>(
  rows: T[],
  probe: string,
  keywordColumn: string
): T {
  let best: T = rows[0]!;
  let bestScore = -1;
  for (const row of rows) {
    const score = keywordScore(probe, row[keywordColumn] ?? "");
    if (score > bestScore) {
      bestScore = score;
      best = row;
    }
  }
  return best;
}

/**
 * Builds a CSS "fingerprint" string from the extracted design tokens.
 * This is what we match against CSV `CSS/Technical Keywords` columns.
 */
function buildCssFingerprint(tokens: DesignTokenJSON): string {
  const parts: string[] = [];

  // Infer style characteristics from token patterns
  const shadows = Object.values(tokens.shadow ?? {});
  // Dembrandt --dtcg uses "radius", not "borderRadius"
  const radii = Object.values(tokens.radius ?? {});
  const colors = Object.values(tokens.color ?? {});

  if (shadows.some((s) => s.$value.includes("blur"))) parts.push("box-shadow blur");
  if (radii.some((r) => r.$value === "0px" || r.$value === "0")) {
    parts.push("border-radius: 0px sharp corners");
  }
  if (radii.some((r) => parseFloat(r.$value) >= 16)) {
    parts.push("border-radius large rounded pill");
  }
  // W3C color $value is an object {colorSpace, components, hex} — check alpha via components
  if (colors.some((c) => Array.isArray(c.$value.components) && c.$value.components.length === 4)) {
    parts.push("backdrop-filter blur glassmorphism opacity");
  }
  if (colors.length > 6) parts.push("high contrast colorful vibrant");

  return parts.join(" ");
}

/**
 * Finds the nearest hex color from a ColorRow palette to a given target hex.
 * Used to match extracted palette colors to CSV color rows.
 */
function hexDistance(a: string, b: string): number {
  const parse = (h: string) => {
    const hex = h.replace("#", "");
    return [
      parseInt(hex.slice(0, 2), 16),
      parseInt(hex.slice(2, 4), 16),
      parseInt(hex.slice(4, 6), 16),
    ] as [number, number, number];
  };
  try {
    const [ar, ag, ab] = parse(a);
    const [br, bg, bb] = parse(b);
    return Math.sqrt(
      (ar - br) ** 2 + (ag - bg) ** 2 + (ab - bb) ** 2
    );
  } catch {
    return Infinity;
  }
}

async function matchColorRow(palette: ExtractedPalette): Promise<ColorRow> {
  const colorRows = await loadColors();
  // palette colors are plain hex strings from Color Thief
  const probe = palette.dominant ?? palette.vibrant ?? "#2563EB";

  let best = colorRows[0]!;
  let bestDist = Infinity;

  for (const row of colorRows) {
    const d = hexDistance(probe, row["Primary"] ?? "#000");
    if (d < bestDist) {
      bestDist = d;
      best = row;
    }
  }

  return best;
}

async function matchStyleRow(cssFingerprint: string): Promise<[StyleRow, StyleRow | undefined]> {
  const styleRows = await loadStyles();
  const primary = bestMatch(styleRows, cssFingerprint, "CSS/Technical Keywords") as StyleRow;

  // Find a secondary style that is distinct from primary
  const secondary = styleRows.find(
    (r) =>
      r !== primary &&
      keywordScore(cssFingerprint, r["CSS/Technical Keywords"] ?? "") > 0
  ) as StyleRow | undefined;

  return [primary, secondary];
}

async function matchTypographyRow(tokens: DesignTokenJSON): Promise<TypographyRow> {
  const fontRows = await loadTypography();
  // typography $value is a plain string (fontFamily name) per Dembrandt --dtcg
  const fontFamilies = Object.values(tokens.typography ?? {})
    .map((t) => t.$value)
    .join(" ");

  if (!fontFamilies.trim()) return fontRows[0]!;
  return bestMatch(fontRows, fontFamilies, "Heading Font") as TypographyRow;
}

async function matchLandingRow(htmlContent: string): Promise<LandingRow> {
  const landingRows = await loadLanding();
  // Use section keyword hints from HTML content (h1, section IDs, nav items)
  const sectionHints = (htmlContent.match(/<(?:h[1-3]|section|nav)[^>]*>([^<]*)/gi) ?? [])
    .join(" ")
    .toLowerCase();
  return bestMatch(landingRows, sectionHints, "Keywords") as LandingRow;
}

// ─── Public API ───────────────────────────────────────────────────────────────

/**
 * Absorbs the visual DNA of a design HTML file into a StylePreset.
 *
 * This is the full three-layer pipeline:
 *   1. Dembrandt → W3C Design Tokens
 *   2. Color Thief (Python) → semantic color swatches
 *   3. CSV keyword overlap → nearest style/color/typography/layout rows
 */
export async function absorbStylePreset(params: {
  htmlFilePath: string;
  htmlContent: string;
  presetName: string;
  intensity?: StylePreset["intensity"];
}): Promise<StylePreset> {
  const { htmlFilePath, htmlContent, presetName, intensity = "balanced" } = params;

  // Layers 1 & 2 run in parallel
  const [tokens, palette] = await Promise.all([
    extractDesignTokens(htmlFilePath),
    extractColorPalette(htmlFilePath),
  ]);

  // Layer 3 — all CSV matches run in parallel
  const cssFingerprint = buildCssFingerprint(tokens);
  const [
    [primaryStyle, secondaryStyle],
    colorRow,
    typographyRow,
    layoutRow,
  ] = await Promise.all([
    matchStyleRow(cssFingerprint),
    matchColorRow(palette),
    matchTypographyRow(tokens),
    matchLandingRow(htmlContent),
  ]);

  const preset: StylePreset = {
    name: presetName,
    primary: primaryStyle,
    ...(secondaryStyle ? { secondary: secondaryStyle } : {}),
    color: colorRow,
    typography: typographyRow,
    layout: layoutRow,
    intensity,
    tokens,
  };

  return preset;
}

// ─── Style application in generation ──────────────────────────────────────────

/**
 * Converts a StylePreset into a variation-vector-compatible prompt constraint string.
 * Injected by the prompt assembler when a stylePreset is present on a GenerationJob.
 */
export function stylePresetToPromptConstraints(preset: StylePreset): string {
  const intensityPhrase =
    preset.intensity === "heavy"
      ? "STRICTLY follow"
      : preset.intensity === "balanced"
      ? "closely follow"
      : "take inspiration from";

  const tokenConstraints = Object.entries(preset.tokens.color ?? {})
    .slice(0, 6)
    .map(([name, { $value }]) => `  ${name}: ${$value}`)
    .join("\n");

  return `
## STYLE PRESET: "${preset.name}" (${intensityPhrase} this preset)
Primary style: ${preset.primary["Style Category"] ?? ""} — ${preset.primary["AI Prompt Keywords"] ?? ""}
${preset.secondary ? `Blend style: ${preset.secondary["Style Category"] ?? ""} — ${preset.secondary["AI Prompt Keywords"] ?? ""}` : ""}
Color (extracted tokens):
${tokenConstraints || "  (no tokens extracted — use CSV color row)"}
Typography: ${preset.typography["Heading Font"] ?? ""} / ${preset.typography["Body Font"] ?? ""}
Layout: ${preset.layout["Pattern Name"] ?? ""}
`;
}
