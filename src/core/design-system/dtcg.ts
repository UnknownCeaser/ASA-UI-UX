/**
 * ASA V5 — DTCG export: the bespoke DesignSystem projected to the W3C Design Tokens (DTCG) format.
 *
 * This is the payoff of the "bespoke typed now, DTCG export as a LATER projection" decision: the
 * token tree was typed by DTCG `kind` (types.ts), so this projection is a generic, mechanical walk
 * — every token leaf becomes `{ $type, $value }`, every group becomes a nested object. The bespoke
 * type stays the source of truth; this is just a portable view (Figma / Style Dictionary / Tokens
 * Studio all consume DTCG).
 *
 * Spec: https://www.designtokens.org/tr/drafts/format/. v1 emits hex-string colors (the most
 * interoperable form); the richer DTCG color OBJECT (colorSpace + components) is a later refinement
 * of this same projection — nothing upstream changes.
 */

import { TOKEN_KINDS, type Token, type TokenKind } from "./types.js";
import type { DesignSystem } from "./types.js";

export type DtcgValue = string | number | string[] | number[] | { value: number; unit: string };

export interface DtcgToken {
  $type: TokenKind;
  $value: DtcgValue;
  $description?: string;
}

export interface DtcgGroup {
  [key: string]: DtcgToken | DtcgGroup | string | Record<string, unknown> | undefined;
}

export type DtcgDocument = DtcgGroup;

const KINDS: readonly string[] = TOKEN_KINDS;

/** A token-tree leaf is a non-null, non-array object whose `kind` is a known DTCG kind. Robust to
 *  the malformed leaves a structural walk over an `unknown`-origin tree can hit (null / primitive). */
export function isToken(node: unknown): node is Token {
  if (node === null || typeof node !== "object" || Array.isArray(node)) return false;
  const kind = (node as { kind?: unknown }).kind;
  return typeof kind === "string" && KINDS.includes(kind);
}

function dtcgValue(token: Token): DtcgValue {
  switch (token.kind) {
    case "color":
      return token.hex;
    case "dimension":
      return { value: token.value, unit: token.unit };
    case "fontFamily":
      return token.family;
    case "fontWeight":
      return token.weight;
    case "duration":
      return { value: token.value, unit: token.unit };
    case "cubicBezier":
      return token.value;
    case "number":
      return token.value;
    default: {
      // Unreachable for the closed union; guards against a TOKEN_KINDS-ahead-of-union runtime drift
      // that isToken would accept but this switch can't map (would otherwise return undefined).
      const _exhaustive: never = token;
      throw new Error(`dtcgValue: unhandled token kind ${String((_exhaustive as { kind?: unknown }).kind)}`);
    }
  }
}

function tokenToDtcg(token: Token): DtcgToken {
  const out: DtcgToken = { $type: token.kind, $value: dtcgValue(token) };
  if (token.description !== undefined) out.$description = token.description;
  return out;
}

function nodeToDtcg(node: unknown): DtcgToken | DtcgGroup {
  if (isToken(node)) return tokenToDtcg(node);
  if (node === null || typeof node !== "object" || Array.isArray(node)) {
    throw new Error(`toDtcg: token-tree leaf is neither a token nor a group: ${JSON.stringify(node)}`);
  }
  const group: DtcgGroup = {};
  for (const [name, child] of Object.entries(node)) {
    if (child !== undefined) group[name] = nodeToDtcg(child);
  }
  return group;
}

/** The full ASA identity carried in the DTCG doc's $extensions — everything a `fromDtcg` needs to
 *  reconstruct the DesignSystem except the runtime `assets` (regenerated on click-in). This makes the
 *  single DTCG file both an interop token export AND ASA's portable, importable identity file. */
export interface AsaDtcgExtension {
  id: string;
  name: string;
  archetypeId: string;
  version: 1;
  prompt?: string;
  brief?: string;
  voice?: DesignSystem["voice"];
  antiPatterns?: string[];
  layout?: DesignSystem["layout"];
}

/** Project a resolved DesignSystem into a DTCG token document. The closed token groups are walked
 *  structurally; the non-token identity fields (name/brief/voice/anti-patterns/meta) ride in $extensions so
 *  the file round-trips back to a DesignSystem via `fromDtcg` (assets excepted — they regenerate). */
export function toDtcg(ds: DesignSystem): DtcgDocument {
  const root = nodeToDtcg(ds.tokens) as DtcgGroup;
  root.$description = `${ds.meta.name} — ASA design tokens`;
  const ext: AsaDtcgExtension = {
    id: ds.meta.id,
    name: ds.meta.name,
    archetypeId: ds.meta.archetypeId,
    version: ds.meta.version,
    ...(ds.meta.prompt !== undefined ? { prompt: ds.meta.prompt } : {}),
    ...(ds.brief ? { brief: ds.brief } : {}),
    ...(ds.voice ? { voice: ds.voice } : {}),
    ...(ds.antiPatterns ? { antiPatterns: ds.antiPatterns } : {}),
    ...(ds.layout ? { layout: ds.layout } : {}),
  };
  root.$extensions = { "com.asa.designSystem": ext };
  return root;
}

// ─── Inverse: DTCG doc → DesignSystem (the import path) ─────────────────────────

/** A DTCG leaf carries $type + $value; a group does not. */
function isDtcgToken(n: unknown): n is DtcgToken {
  return !!n && typeof n === "object" && !Array.isArray(n) && "$type" in n && "$value" in n;
}

/** Invert `dtcgValue` — rebuild the typed token leaf from its DTCG shape. Throws on an unknown $type. */
function tokenFromDtcg(t: DtcgToken): Token {
  const d = t.$description;
  const withDesc = <T extends object>(o: T): T => (d !== undefined ? { ...o, description: d } : o);
  switch (t.$type) {
    case "color":
      return withDesc({ kind: "color", hex: String(t.$value) });
    case "dimension": {
      const v = t.$value as { value: number; unit: string };
      return withDesc({ kind: "dimension", value: v.value, unit: v.unit as "px" | "rem" });
    }
    case "fontFamily":
      return withDesc({ kind: "fontFamily", family: t.$value as string[] });
    case "fontWeight":
      return withDesc({ kind: "fontWeight", weight: t.$value as number });
    case "duration": {
      const v = t.$value as { value: number; unit: string };
      return withDesc({ kind: "duration", value: v.value, unit: v.unit as "ms" | "s" });
    }
    case "cubicBezier":
      return withDesc({ kind: "cubicBezier", value: t.$value as [number, number, number, number] });
    case "number":
      return withDesc({ kind: "number", value: t.$value as number });
    default:
      throw new Error(`fromDtcg: unknown token $type ${String(t.$type)}`);
  }
}

/** Rebuild a token GROUP (skipping DTCG's $-prefixed metadata keys). */
function groupFromDtcg(node: DtcgGroup): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(node)) {
    if (k.startsWith("$") || v === undefined) continue;
    out[k] = isDtcgToken(v) ? tokenFromDtcg(v) : groupFromDtcg(v as DtcgGroup);
  }
  return out;
}

/**
 * Reconstruct a DesignSystem from a DTCG document produced by `toDtcg` (the import path). Tokens come from
 * the structural tree; meta/brief/voice/anti-patterns from $extensions["com.asa.designSystem"]; `assets`
 * defaults to {} (they regenerate on click-in). Callers MUST pass the result through `validateDesignSystem`
 * — this only reshapes, it does not validate token values. Throws if the ASA extension block is absent.
 */
export function fromDtcg(doc: DtcgDocument): DesignSystem {
  const ext = (doc.$extensions as Record<string, unknown> | undefined)?.["com.asa.designSystem"] as
    | AsaDtcgExtension
    | undefined;
  if (!ext || typeof ext.id !== "string") {
    throw new Error("fromDtcg: not an ASA identity file (missing $extensions['com.asa.designSystem'])");
  }
  const tokens = groupFromDtcg(doc) as unknown as DesignSystem["tokens"];
  return {
    meta: {
      id: ext.id,
      name: ext.name ?? ext.id,
      archetypeId: ext.archetypeId ?? "imported",
      version: 1,
      ...(ext.prompt !== undefined ? { prompt: ext.prompt } : {}),
    },
    brief: ext.brief ?? "",
    tokens,
    assets: {},
    ...(ext.voice ? { voice: ext.voice } : {}),
    ...(ext.antiPatterns ? { antiPatterns: ext.antiPatterns } : {}),
    ...(ext.layout ? { layout: ext.layout } : {}),
  };
}
