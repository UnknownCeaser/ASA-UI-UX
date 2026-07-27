/**
 * Asset STYLE recipes — named looks achieved by PIPELINES, the layer above single-tool manuals.
 *
 * A tool manual teaches one engine; a style recipe teaches a LOOK that crosses tools and providers:
 * "pixel-art fantasy vista" = a fal-generated painted key-art pushed through generate_ascii_art's
 * square-mosaic screen; "crt chrome hero" = a sourced render finished with add_screen_fx crt. The
 * recipe carries the full chain — subject phrasing, the exact invocation(s), wrapper/composite HTML,
 * and the degradation when a paid provider is off.
 *
 * Format: `styles/<style>.md` — frontmatter:
 *   style:   kebab id
 *   tools:   [bench tool names]          (validated against BENCH_TOOL_SCHEMAS)
 *   match:   [lowercase keywords]        (matched against archetype id/name/mood/stances/techniques
 *                                         AND the user prompt — "make it pixelated" pulls pixel styles)
 *   requires: fal-images                 (optional — recipe only surfaces when ASA_IMAGE_PROVIDER=fal
 *                                         with a FAL_KEY; paid providers are never taught silently)
 *   summary: one line
 * Body: the recipe. Exemplar ```json invocations are machine-validated against the real TypeBox
 * schemas (asset-styles.test.ts), same trust gate as the tool manuals.
 *
 * Injection stays lean: the top-2 matching recipes (capped) land in <asset_styles>; nothing matches →
 * no section. Loading is fail-soft: bad files warn at boot, never crash.
 */

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { BENCH_TOOL_SCHEMAS } from "./bench-tools.js";
import { findImageSchema } from "./find-image.js";

/** Every tool a style recipe may pipeline: the bench engines PLUS find_image (recipes like the
 *  immersive backdrop source a generated image first, then transform/grade it). Exemplars in the
 *  recipe files are validated against these schemas (asset-styles.test.ts). */
export const STYLE_TOOL_SCHEMAS = {
  ...BENCH_TOOL_SCHEMAS,
  find_image: findImageSchema,
} as const;

export interface AssetStyle {
  style: string;
  tools: string[];
  match: string[];
  requires?: "fal-images";
  summary?: string;
  body: string;
}

const ID_RE = /^[a-z0-9][a-z0-9-]*$/;
const TOOL_NAMES = new Set<string>(Object.keys(STYLE_TOOL_SCHEMAS));
const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

export function parseAssetStyle(source: string, fileName: string, errors: string[]): AssetStyle | null {
  const m = FRONTMATTER_RE.exec(source);
  if (!m) {
    errors.push(`${fileName}: no YAML frontmatter`);
    return null;
  }
  let fm: unknown;
  try {
    fm = parseYaml(m[1]!);
  } catch (err) {
    errors.push(`${fileName}: invalid YAML (${err instanceof Error ? err.message : String(err)})`);
    return null;
  }
  const f = (typeof fm === "object" && fm !== null ? fm : {}) as Record<string, unknown>;
  const style = typeof f["style"] === "string" ? f["style"].trim() : "";
  if (!ID_RE.test(style)) {
    errors.push(`${fileName}: missing or invalid style id (kebab-case)`);
    return null;
  }
  const tools = Array.isArray(f["tools"]) ? f["tools"].filter((t): t is string => typeof t === "string") : [];
  const badTools = tools.filter((t) => !TOOL_NAMES.has(t));
  if (tools.length === 0 || badTools.length) {
    errors.push(`${fileName}: tools must be non-empty bench tool names (bad: ${badTools.join(", ") || "none listed"})`);
    return null;
  }
  const match = (Array.isArray(f["match"]) ? f["match"] : [])
    .filter((t): t is string => typeof t === "string" && t.trim().length > 0)
    .map((t) => t.trim().toLowerCase())
    .slice(0, 16);
  if (match.length === 0) {
    errors.push(`${fileName}: match keywords required (how would this recipe ever be selected?)`);
    return null;
  }
  const requires = f["requires"];
  if (requires !== undefined && requires !== "fal-images") {
    errors.push(`${fileName}: unknown requires "${String(requires)}" (only "fal-images" is defined)`);
    return null;
  }
  const body = (m[2] ?? "").trim();
  if (!body) {
    errors.push(`${fileName}: empty body`);
    return null;
  }
  const summary = typeof f["summary"] === "string" && f["summary"].trim() ? f["summary"].trim().slice(0, 200) : undefined;
  return {
    style,
    tools,
    match,
    ...(requires === "fal-images" ? { requires } : {}),
    ...(summary !== undefined ? { summary } : {}),
    body,
  };
}

function loadStyles(): AssetStyle[] {
  const out: AssetStyle[] = [];
  const dir = join(dirname(fileURLToPath(import.meta.url)), "styles");
  const errors: string[] = [];
  let entries: string[] = [];
  try {
    entries = readdirSync(dir).filter((f) => f.endsWith(".md")).sort();
  } catch {
    return out;
  }
  const seen = new Set<string>();
  for (const entry of entries) {
    try {
      const parsed = parseAssetStyle(readFileSync(join(dir, entry), "utf8"), entry, errors);
      if (!parsed) continue;
      if (seen.has(parsed.style)) {
        errors.push(`${entry}: duplicate style "${parsed.style}" — ignored`);
        continue;
      }
      seen.add(parsed.style);
      out.push(parsed);
    } catch (err) {
      errors.push(`${entry}: unreadable (${err instanceof Error ? err.message : String(err)})`);
    }
  }
  for (const e of errors) console.warn(`[asa] asset style file: ${e}`);
  return out;
}

const STYLES = loadStyles();

export function listAssetStyles(): readonly AssetStyle[] {
  return STYLES;
}

/** Paid fal image generation is never taught silently — recipes that require it only surface when
 *  the provider is actually on. Read live (not memoized) so tests and env flips behave. */
function falImagesOn(): boolean {
  return process.env["ASA_IMAGE_PROVIDER"] === "fal" && !!process.env["FAL_KEY"];
}

const STYLE_CHAR_CAP = 1800;
const MAX_FULL_STYLES = 2;

/** Rank recipes against the vibe by how DELIBERATE the signal is, in strict TIERS:
 *   1. multi-word phrases in the user's own prompt ("background image", "pixel art") — an
 *      unambiguous style instruction;
 *   2. single words in the user's prompt ("pixelate") — direction, but could be subject matter;
 *   3. hits in the archetype's ambient text (world-words like "mythic", technique prose).
 *  A recipe with any tier-1 hit outranks EVERY recipe with none, however many weaker hits those
 *  have — the user explicitly asking for a form always beats sharing the world. Exported for tests. */
export function matchAssetStyles(
  archetypeText: string,
  userPrompt = "",
  styles: readonly AssetStyle[] = STYLES,
): AssetStyle[] {
  const ambient = archetypeText.toLowerCase();
  const explicit = userPrompt.toLowerCase();
  const fal = falImagesOn();
  return styles
    .filter((s) => (s.requires === "fal-images" ? fal : true))
    .map((s) => {
      // Tiered, not additive: no volume of weaker signal can outvote a stronger tier — an archetype
      // whose techniques are rich in world-words must not bury the user's explicit ask.
      const phraseAsks = s.match.filter((k) => k.includes(" ") && explicit.includes(k)).length;
      const wordAsks = s.match.filter((k) => !k.includes(" ") && explicit.includes(k)).length;
      const ambientHits = s.match.filter((k) => ambient.includes(k)).length;
      return { s, rank: [phraseAsks, wordAsks, ambientHits] as const };
    })
    .filter((x) => x.rank[0] + x.rank[1] + x.rank[2] > 0)
    .sort((a, b) => b.rank[0] - a.rank[0] || b.rank[1] - a.rank[1] || b.rank[2] - a.rank[2])
    .map((x) => x.s);
}

/** The `<asset_styles>` prompt section: full (capped) recipes for the top matches; "" when none. */
export function assembleAssetStyles(archetypeText: string, userPrompt: string | undefined): string {
  const matched = matchAssetStyles(archetypeText, userPrompt ?? "");
  if (matched.length === 0) return "";
  const full = matched.slice(0, MAX_FULL_STYLES).map((s) => {
    const body = s.body.length > STYLE_CHAR_CAP ? `${s.body.slice(0, STYLE_CHAR_CAP - 1)}…` : s.body;
    return `### style: ${s.style}\n${body}`;
  });
  const menu = matched
    .slice(MAX_FULL_STYLES)
    .map((s) => `• ${s.style} — ${s.summary ?? s.tools.join("+")}`)
    .join("\n");
  return `

<asset_styles>
Named LOOKS this page's world calls for — each is a proven pipeline (subject phrasing → exact
invocation → wrapper). When one fits a slot, follow its recipe verbatim rather than improvising.

${full.join("\n\n")}${menu ? `\n\nAlso in range (invoke their tools per the tool manuals):\n${menu}` : ""}
</asset_styles>`;
}
