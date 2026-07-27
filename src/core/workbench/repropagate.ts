/**
 * Re-propagation — the editability payoff (Phase 4).
 *
 * Editing the design system's tokens flows through every consumer, cheapest-first:
 *   Tier 1 — pages RE-THEME for free: every page builds from var(--asa-*), so rewriting the page's
 *            :root token block re-skins it with no regeneration (rethemePageHtml).
 *   Tier 2 — assets RECOLOR deterministically when only colours changed: a Sanji logo that references
 *            its palette BY NAME (the toSanjiBrief contract) recolors by remapping the IR's palette
 *            and recompiling — no LLM, no API key (remapSanjiPalette → BenchClient.recolorFromIr).
 *   Tier 3 — assets REGENERATE (LLM) only on a structural change, or when the source inlined hexes
 *            instead of palette refs (deterministic recolor impossible) — surfaced as needs-regen.
 *
 * An asset with no `source` is a forked/manual override — re-propagation never clobbers it.
 *
 * Deps are injected (recolor + sidecar write) so the orchestration is unit-testable; the pure
 * transforms (rethemePageHtml, remapSanjiPalette) are tested directly.
 */

import { toCssVars } from "../design-system/index.js";
import type { DesignSystem, DesignTokens } from "../design-system/types.js";
import type { WorkbenchSessionManager } from "./session.js";
import { remapSanjiPalette, type ColorTokenEdit, type PaletteKey } from "../assets/recolor.js";
import { assetGenerator, type ReprojectContext } from "../assets/registry.js";

// The pure recolor primitives now live in the assets layer (so the AssetGenerator registry and this
// orchestrator share them without a cycle). Re-exported here for back-compat with existing importers.
export { remapSanjiPalette, type ColorTokenEdit };

const HEX_RE = /^#[0-9a-fA-F]{6}([0-9a-fA-F]{2})?$/;

export interface ColorEdit {
  bg?: string;
  fg?: string;
  accent?: string;
  muted?: string;
  surface?: string;
}

/**
 * A token edit. Colours use the hex-string `ColorEdit` convenience; the other groups carry partial
 * token objects (same shape as `DesignTokens`), so a style-drop can transfer whole groups verbatim
 * and a manual edit (Phase 7 token panel) can set a single field. All groups are optional.
 */
export interface TokenEdit {
  color?: ColorEdit;
  typography?: Partial<DesignTokens["typography"]>;
  space?: Partial<DesignTokens["space"]>;
  radius?: Partial<DesignTokens["radius"]>;
  motion?: Partial<DesignTokens["motion"]>;
  grid?: Partial<DesignTokens["grid"]>;
  illustration?: Partial<DesignTokens["illustration"]>;
}

// ─── Tier 1: page re-theme (pure) ──────────────────────────────────────────────

/** Rewrite a page's :root design-token block with the design system's current tokens. Pages build
 *  from var(--asa-*), so this re-skins the page with zero regeneration. */
export function rethemePageHtml(html: string, ds: DesignSystem): string {
  const vars = toCssVars(ds, { selector: ":root" }).trim();
  // The token block is the :root rule carrying our --asa-* custom properties (CSS :root has no
  // nested braces, so [^}]* safely spans it). Replace it in place; leave the rest of the page alone.
  const tokenBlock = /:root\s*\{[^}]*--asa-[^}]*\}/;
  if (tokenBlock.test(html)) return html.replace(tokenBlock, vars);
  // No token block (legacy/edge page) — inject a fresh <style> so the vars still resolve.
  const styleTag = `<style>\n${vars}\n</style>`;
  if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, `${styleTag}\n</head>`);
  return `${styleTag}\n${html}`;
}

// ─── Tier 2: deterministic logo recolor — `remapSanjiPalette` now lives in ../assets/recolor.js ────

// ─── Orchestration ─────────────────────────────────────────────────────────────

export interface RepropagateDeps {
  sessions: WorkbenchSessionManager;
  /** Deterministically recompile an (already-recolored) Sanji IR to SVG — no API key. */
  recolorFromIr(irJson: string): Promise<string>;
  /** Persist a recolored asset's SVG to its sidecar; returns the served renderedPath URL. */
  writeAssetSidecar(systemId: string, slot: string, svg: string): Promise<string>;
}

export interface RepropagateResult {
  pagesRethemed: number;
  assetsRecolored: string[];
  /** Assets that need an LLM regenerate (non-Sanji, or hexes inlined so no deterministic recolor). */
  assetsNeedingRegen: string[];
}

export class RepropagateError extends Error {}

/** Apply a token edit and propagate it across pages + bench assets (Tier 1 + Tier 2). */
export async function applyTokenEdit(
  systemId: string,
  edit: TokenEdit,
  deps: RepropagateDeps,
): Promise<RepropagateResult> {
  const sys = await deps.sessions.get(systemId);
  if (!sys) throw new RepropagateError(`workbench system ${systemId} not found`);

  const colorEdit = edit.color ?? {};
  const editedColorKeys = (Object.keys(colorEdit) as PaletteKey[]).filter((k) => colorEdit[k]);
  for (const k of editedColorKeys) {
    if (!HEX_RE.test(colorEdit[k]!)) throw new RepropagateError(`invalid hex for color.${k}: ${colorEdit[k]}`);
  }

  const STRUCTURAL_GROUPS = ["typography", "space", "radius", "motion", "grid", "illustration"] as const;
  const structuralGroups = STRUCTURAL_GROUPS.filter((g) => {
    const grp = edit[g];
    return grp && Object.keys(grp).length > 0;
  });

  if (editedColorKeys.length === 0 && structuralGroups.length === 0) {
    throw new RepropagateError("no token edits provided");
  }

  // Capture old→new per edited COLOUR token BEFORE mutating — old hex is what the logo was briefed with.
  const colorEdits: ColorTokenEdit[] = editedColorKeys.map((k) => ({
    key: k,
    oldHex: sys.ds.tokens.color[k].hex.toLowerCase(),
    newHex: colorEdit[k]!.toLowerCase(),
  }));

  // Edit a clone of the design system (colours by hex, other groups merged — DEFINED fields only).
  const ds = applyTokenEditToDs(sys.ds, edit);

  // Which structural changes can a baked asset NOT absorb deterministically (→ regenerate)?
  const typeOrIllustrationChanged =
    structuralGroups.includes("typography") || structuralGroups.includes("illustration");
  const motionChanged = structuralGroups.includes("motion");

  // Tier 2 — reproject each asset POLYMORPHICALLY through its AssetGenerator. The per-type `isVector`
  // branching + logo special-casing that used to live here is gone: the registry owns the recolor / regen
  // / skip DECISION uniformly (registry.ts), and this orchestrator only APPLIES a recolor (render + sidecar
  // + manifest write) or collects the slots a structural change forces to regenerate. A sourceless asset
  // (forked/manual override) is never touched — the outer guard skips it, and the generators skip it too.
  const ctx: ReprojectContext = {
    colorEdits,
    editedColorPaths: editedColorKeys.map((k) => `color.${k}`),
    hasColorEdit: editedColorKeys.length > 0,
    typeOrIllustrationChanged,
    motionChanged,
  };
  const recolored: string[] = [];
  const needRegen: string[] = [];
  for (const asset of [...sys.assets]) {
    if (asset.status !== "ready" || !asset.source) continue;
    const outcome = assetGenerator(asset.tool).reproject(
      { source: asset.source, ...(asset.tokensConsumed ? { tokensConsumed: asset.tokensConsumed } : {}) },
      ctx,
    );
    if (outcome.status === "skip") continue;
    if (outcome.status === "regen") {
      needRegen.push(asset.slot); // structural change / no deterministic recolor → LLM regenerate
      continue;
    }
    // recolor: recompile the new IR to SVG deterministically (no key) and persist it to the manifest.
    const svg = await deps.recolorFromIr(outcome.source);
    const renderedPath = await deps.writeAssetSidecar(systemId, asset.slot, svg);
    // The logo's source ALSO lives ON the DesignSystem (the one typed ds.assets slot that recolors today —
    // other slots live only in the manifest), so keep it in sync so the persisted DS carries the current
    // mark. This is a slot-specific PERSISTENCE detail, orthogonal to the reproject decision the registry owns.
    if (asset.slot === "logo") {
      ds.assets.logo = {
        tool: "sanji",
        source: outcome.source,
        ...(asset.tokensConsumed ? { tokensConsumed: asset.tokensConsumed } : {}),
      };
    }
    await deps.sessions.markAsset(systemId, {
      slot: asset.slot,
      tool: asset.tool,
      status: "ready",
      source: outcome.source,
      renderedPath,
      tokensConsumed: asset.tokensConsumed,
    });
    recolored.push(asset.slot);
  }

  // Persist the edited design system (tokens + any recolored asset sources).
  await deps.sessions.updateDs(systemId, ds);

  // Tier 1 — re-theme every page for free.
  let pagesRethemed = 0;
  for (const page of sys.pages) {
    const next = rethemePageHtml(page.html, ds);
    if (next !== page.html) {
      await deps.sessions.updatePage(systemId, page.id, next);
      pagesRethemed++;
    }
  }

  return { pagesRethemed, assetsRecolored: recolored, assetsNeedingRegen: needRegen };
}

/** Pure: return a NEW DesignSystem with the token edit applied (colours by hex, other groups merged).
 *  No propagation, no assets — used by applyTokenEdit (workbench) AND the feed re-theme (no session). */
export function applyTokenEditToDs(ds: DesignSystem, edit: TokenEdit): DesignSystem {
  const next: DesignSystem = JSON.parse(JSON.stringify(ds));
  const colorEdit = edit.color ?? {};
  for (const k of Object.keys(colorEdit) as PaletteKey[]) {
    const v = colorEdit[k];
    if (v) next.tokens.color[k].hex = v.toLowerCase();
  }
  if (edit.typography) next.tokens.typography = mergeDefined(next.tokens.typography, edit.typography);
  if (edit.space) next.tokens.space = mergeDefined(next.tokens.space, edit.space);
  if (edit.radius) next.tokens.radius = mergeDefined(next.tokens.radius, edit.radius);
  if (edit.motion) next.tokens.motion = mergeDefined(next.tokens.motion, edit.motion);
  if (edit.grid) next.tokens.grid = mergeDefined(next.tokens.grid, edit.grid);
  if (edit.illustration) next.tokens.illustration = mergeDefined(next.tokens.illustration, edit.illustration);
  return next;
}

/** Shallow-merge only the DEFINED keys of a patch, so a `Partial` group never writes `undefined`
 *  into a token (would violate exactOptionalPropertyTypes). */
function mergeDefined<T extends object>(base: T, patch: Partial<T>): T {
  const out: T = { ...base };
  for (const k of Object.keys(patch) as (keyof T)[]) {
    const v = patch[k];
    if (v !== undefined) out[k] = v as T[keyof T];
  }
  return out;
}

// ─── Style-Dropper: transfer one identity's visual tokens onto another (Phase 2) ────────────────

export type TokenGroup = "color" | "typography" | "space" | "radius" | "motion" | "grid" | "illustration";
const ALL_TOKEN_GROUPS: TokenGroup[] = ["color", "typography", "space", "radius", "motion", "grid", "illustration"];

/** Build a TokenEdit copying the chosen token GROUPS verbatim from a source design system. Colours
 *  become hex strings (the ColorEdit shape); other groups are deep-cloned so target ≠ source by ref. */
export function buildTokenEditFromDs(source: DesignSystem, groups: TokenGroup[] = ALL_TOKEN_GROUPS): TokenEdit {
  const t = source.tokens;
  const clone = <V>(o: V): V => JSON.parse(JSON.stringify(o));
  const has = (g: TokenGroup): boolean => groups.includes(g);
  const edit: TokenEdit = {};
  if (has("color")) {
    edit.color = {
      bg: t.color.bg.hex,
      fg: t.color.fg.hex,
      accent: t.color.accent.hex,
      muted: t.color.muted.hex,
      surface: t.color.surface.hex,
    };
  }
  if (has("typography")) edit.typography = clone(t.typography);
  if (has("space")) edit.space = clone(t.space);
  if (has("radius")) edit.radius = clone(t.radius);
  if (has("motion")) edit.motion = clone(t.motion);
  if (has("grid")) edit.grid = clone(t.grid);
  if (has("illustration")) edit.illustration = clone(t.illustration);
  return edit;
}

/**
 * Style-drop: copy a SOURCE identity's visual tokens onto the TARGET workbench system and propagate
 * (Tier 1 re-themes every page for free; Tier 2 recolors vectors on a colour-only drop; type /
 * illustration / motion changes flag the affected assets for regen). The target keeps its own brief
 * + content — only the visual identity transfers. The lossless analogue of Variant's Style Dropper,
 * made possible by ASA's explicit token tree.
 */
export async function styleDrop(
  targetSystemId: string,
  source: DesignSystem,
  deps: RepropagateDeps,
  groups: TokenGroup[] = ALL_TOKEN_GROUPS,
): Promise<RepropagateResult> {
  return applyTokenEdit(targetSystemId, buildTokenEditFromDs(source, groups), deps);
}
