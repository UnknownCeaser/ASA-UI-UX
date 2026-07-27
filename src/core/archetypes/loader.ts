/**
 * Archetype skill files — the house styles as documents.
 *
 * Format: markdown with YAML frontmatter. The FRONTMATTER carries the machine axes (the enum
 * vocabulary the deterministic resolver actually reads — mood/stances, permissions, playbook) and is
 * hard-validated against the runtime vocabularies; the BODY is prose — the "dossier" the identity
 * author riffs on (exemplars, spatial vocabulary, signature moments, what mediocre executions get
 * wrong). Machine in the frontmatter, muse in the body.
 *
 * Two kinds of file, one rule:
 *  - a file whose `id` matches a KNOWN archetype is a companion — any provided frontmatter fields
 *    shallow-override the built-in (tune your house style) and the body attaches as its dossier;
 *  - a file with a NEW id must provide the full identity axes (name/description/mood/stances) and
 *    becomes a first-class archetype, selectable and resolvable like the built-ins.
 *
 * Loading is FAIL-SOFT everywhere: a malformed file is skipped with a collected error (surfaced as a
 * console warning at boot), never a crash — a typo in a dropped-in file must not take the app down.
 */

import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parse as parseYaml } from "yaml";
import { COLOR_BY_MOOD, TYPE_BY_STANCE, LAYOUT_BY_STANCE } from "../design-system/tables.js";
import {
  ARCHETYPE_PERMISSIONS,
  BENCH_ASSETS,
  PRIMITIVES,
  type Archetype,
  type ArchetypePermission,
  type ArchetypeReference,
  type BenchAsset,
  type ColorMood,
  type LayoutStance,
  type Primitive,
  type TypographyStance,
} from "./types.js";

// ─── Parsed shapes ────────────────────────────────────────────────────────────

/** One successfully parsed skill file. `patch` holds only the fields the file PROVIDED (shallow-
 *  merged over a built-in, or — for a new id — required to be a complete identity). */
export interface ArchetypeFile {
  id: string;
  patch: Partial<Archetype>;
  /** The prose dossier (markdown after the frontmatter), trimmed; "" when the file has no body. */
  body: string;
}

export interface ArchetypeLoadResult {
  files: ArchetypeFile[];
  /** One human line per skipped/dropped thing — surfaced as boot warnings, never thrown. */
  errors: string[];
}

// ─── Field validators (untrusted YAML → typed fields) ────────────────────────

const ID_RE = /^[a-z0-9][a-z0-9-]*$/;

const MOODS = new Set(Object.keys(COLOR_BY_MOOD));
const TYPE_STANCES = new Set(Object.keys(TYPE_BY_STANCE));
const LAYOUT_STANCES = new Set(Object.keys(LAYOUT_BY_STANCE));
const PERMISSIONS = new Set<string>(ARCHETYPE_PERMISSIONS);
const PRIMS = new Set<string>(PRIMITIVES);
const ASSETS = new Set<string>(BENCH_ASSETS);

function asString(v: unknown): string | undefined {
  return typeof v === "string" && v.trim() ? v.trim() : undefined;
}

function asStringList(v: unknown): string[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out = v.filter((x): x is string => typeof x === "string" && x.trim().length > 0).map((x) => x.trim());
  return out.length ? out : undefined;
}

function asReferences(v: unknown, errors: string[], file: string): ArchetypeReference[] | undefined {
  if (!Array.isArray(v)) return undefined;
  const out: ArchetypeReference[] = [];
  for (const r of v) {
    if (typeof r !== "object" || r === null) continue;
    const name = asString((r as Record<string, unknown>)["name"]);
    const url = asString((r as Record<string, unknown>)["url"]);
    const note = asString((r as Record<string, unknown>)["note"]);
    if (!name || !url) {
      errors.push(`${file}: reference entries need name + url — dropped one`);
      continue;
    }
    out.push({ name, url, ...(note ? { note } : {}) });
  }
  return out.length ? out : undefined;
}

/** Filter a string list through a vocabulary, collecting a warning per dropped value. */
function inVocab<T extends string>(
  values: string[] | undefined,
  vocab: Set<string>,
  what: string,
  errors: string[],
  file: string,
): T[] | undefined {
  if (!values) return undefined;
  const kept: T[] = [];
  for (const v of values) {
    if (vocab.has(v)) kept.push(v as T);
    else errors.push(`${file}: unknown ${what} "${v}" — dropped (vocabulary: ${[...vocab].join(", ")})`);
  }
  return kept.length ? kept : undefined;
}

// ─── The parser ───────────────────────────────────────────────────────────────

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

/**
 * Parse one skill file. `knownIds` decides companion (partial ok) vs new archetype (full identity
 * axes required). Returns null (with errors collected) when the file can't be trusted at all.
 */
export function parseArchetypeFile(
  source: string,
  fileName: string,
  knownIds: ReadonlySet<string>,
  errors: string[],
): ArchetypeFile | null {
  const m = FRONTMATTER_RE.exec(source);
  if (!m) {
    errors.push(`${fileName}: no YAML frontmatter (expected --- ... --- at the top)`);
    return null;
  }
  let fm: unknown;
  try {
    fm = parseYaml(m[1]!);
  } catch (err) {
    errors.push(`${fileName}: frontmatter is not valid YAML (${err instanceof Error ? err.message : String(err)})`);
    return null;
  }
  if (typeof fm !== "object" || fm === null) {
    errors.push(`${fileName}: frontmatter must be a YAML mapping`);
    return null;
  }
  const f = fm as Record<string, unknown>;

  const id = asString(f["id"]);
  if (!id || !ID_RE.test(id)) {
    errors.push(`${fileName}: missing or invalid id (kebab-case, e.g. "my-brutalist-zine")`);
    return null;
  }

  const patch: Partial<Archetype> = {};
  const name = asString(f["name"]);
  if (name) patch.name = name.slice(0, 80);
  const description = asString(f["description"]);
  if (description) patch.description = description.slice(0, 400);

  // Enum axes — provided values must be in the vocabulary (a typo would silently break the resolver).
  const mood = asString(f["colorMood"]);
  if (mood !== undefined) {
    if (MOODS.has(mood)) patch.colorMood = mood as ColorMood;
    else {
      errors.push(`${fileName}: unknown colorMood "${mood}" (vocabulary: ${[...MOODS].join(", ")})`);
      return null;
    }
  }
  const typo = asString(f["typographyStance"]);
  if (typo !== undefined) {
    if (TYPE_STANCES.has(typo)) patch.typographyStance = typo as TypographyStance;
    else {
      errors.push(`${fileName}: unknown typographyStance "${typo}" (vocabulary: ${[...TYPE_STANCES].join(", ")})`);
      return null;
    }
  }
  const layout = asString(f["layoutStance"]);
  if (layout !== undefined) {
    if (LAYOUT_STANCES.has(layout)) patch.layoutStance = layout as LayoutStance;
    else {
      errors.push(`${fileName}: unknown layoutStance "${layout}" (vocabulary: ${[...LAYOUT_STANCES].join(", ")})`);
      return null;
    }
  }

  const techniques = asStringList(f["techniques"]);
  if (techniques) patch.techniques = techniques.slice(0, 12).map((t) => t.slice(0, 200));
  const permissions = inVocab<ArchetypePermission>(asStringList(f["permissions"]), PERMISSIONS, "permission", errors, fileName);
  if (permissions) patch.permissions = permissions;
  const references = asReferences(f["references"], errors, fileName);
  if (references) patch.references = references.slice(0, 8);

  // Playbook axis — namespaced under `playbook:` so the file format preserves the identity ×
  // product orthogonalization instead of quietly re-fusing the two.
  const pb = f["playbook"];
  if (typeof pb === "object" && pb !== null) {
    const p = pb as Record<string, unknown>;
    const primitives = inVocab<Primitive>(asStringList(p["primitives"]), PRIMS, "primitive", errors, fileName);
    if (primitives) patch.primitives = primitives;
    if (typeof p["primitiveRequired"] === "boolean") patch.primitiveRequired = p["primitiveRequired"];
    const productType = asString(p["productType"]);
    if (productType) patch.productType = productType.slice(0, 60);
    const requiredAssets = inVocab<BenchAsset>(asStringList(p["requiredAssets"]), ASSETS, "bench asset", errors, fileName);
    if (requiredAssets) patch.requiredAssets = requiredAssets;
    const workflow = asStringList(p["workflow"]);
    if (workflow) patch.workflow = workflow.slice(0, 16).map((w) => w.slice(0, 80));
  }

  // A NEW archetype must arrive whole: the identity axes are what the resolver reads.
  if (!knownIds.has(id)) {
    const missing = (["name", "description", "colorMood", "typographyStance", "layoutStance"] as const).filter(
      (k) => patch[k] === undefined,
    );
    if (missing.length) {
      errors.push(`${fileName}: new archetype "${id}" is missing required fields: ${missing.join(", ")}`);
      return null;
    }
  }

  return { id, patch, body: (m[2] ?? "").trim() };
}

/** Materialize a NEW archetype from a complete file (defaults fill the non-identity fields). */
export function archetypeFromFile(file: ArchetypeFile): Archetype {
  return {
    id: file.id,
    name: file.patch.name!,
    description: file.patch.description!,
    colorMood: file.patch.colorMood!,
    typographyStance: file.patch.typographyStance!,
    layoutStance: file.patch.layoutStance!,
    permissions: file.patch.permissions ?? [],
    references: file.patch.references ?? [],
    techniques: file.patch.techniques ?? [],
    primitives: file.patch.primitives ?? ["css-only"],
    primitiveRequired: file.patch.primitiveRequired ?? false,
    ...(file.patch.productType !== undefined ? { productType: file.patch.productType } : {}),
    ...(file.patch.requiredAssets !== undefined ? { requiredAssets: file.patch.requiredAssets } : {}),
    ...(file.patch.workflow !== undefined ? { workflow: file.patch.workflow } : {}),
  };
}

/** Read every `*.md` in a directory (fail-soft: unreadable/absent dir → no files, no throw). */
export function loadArchetypeDir(dir: string, knownIds: ReadonlySet<string>): ArchetypeLoadResult {
  const errors: string[] = [];
  const files: ArchetypeFile[] = [];
  let entries: string[];
  try {
    entries = readdirSync(dir).filter((f) => f.endsWith(".md")).sort();
  } catch {
    return { files, errors }; // no dir → nothing to load (the common case)
  }
  const seen = new Set<string>();
  for (const entry of entries) {
    let src: string;
    try {
      src = readFileSync(join(dir, entry), "utf8");
    } catch (err) {
      errors.push(`${entry}: unreadable (${err instanceof Error ? err.message : String(err)})`);
      continue;
    }
    const parsed = parseArchetypeFile(src, entry, knownIds, errors);
    if (!parsed) continue;
    if (seen.has(parsed.id)) {
      errors.push(`${entry}: duplicate archetype id "${parsed.id}" in this directory — later file ignored`);
      continue;
    }
    seen.add(parsed.id);
    files.push(parsed);
  }
  return { files, errors };
}
