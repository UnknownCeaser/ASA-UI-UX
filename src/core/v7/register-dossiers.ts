/**
 * Per-register authoring dossiers — the craft manual for the register an agent just committed to.
 *
 * V7 registers already declare `skillRefs: ["typeset", "distill", "arrange"]`, and those ids resolve
 * to nothing: no file, no loader, no lookup. The agent reads three adjectives in a JSON blob. That is
 * the same defect the last two rounds fixed twice over — a declared vocabulary the engine never
 * resolves, like a `parallax` preset that expanded against nothing.
 *
 * This is the resolution. Format and loading mirror `archetypes/loader.ts` and `tool-skills.ts`:
 * markdown with YAML frontmatter, machine in the frontmatter, muse in the body, loaded synchronously
 * at module init and FAIL-SOFT — a bad file is skipped with a boot warning, never a crash. With no
 * dossiers on disk the engine behaves exactly as it did before this module existed.
 *
 * What belongs in a body is craft: how this register earns its signature, what to do when the brief
 * fights it, which of its variants carry the identity. What does NOT belong is mechanics — the anchor
 * vocabulary, the operation budget, which media modes are legal. Sixteen of sixteen blind authors
 * invented anchor ids across two rounds; prose does not fix that, and a diagnostic that lists the
 * valid ids does. Craft in prose, rules in the compiler.
 */
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { ARCHETYPE_PROFILES } from "./profiles.js";

export interface V7RegisterDossier {
  /** The register this manual belongs to; validated against the live corpus at load. */
  register: string;
  /** One line of orientation, cheap enough to carry in a pre-commit shortlist. */
  summary?: string;
  /** The craft manual (markdown body). */
  body: string;
}

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

/**
 * A dossier is delivered once, for one register, so the cap is per-file rather than a global budget.
 * Roughly the size of the machine facts that accompany it — enough for real craft, small enough that
 * it cannot crowd out the catalog.
 */
export const V7_DOSSIER_CHAR_CAP = 3_000;

function registerIds(): Set<string> {
  return new Set(ARCHETYPE_PROFILES.flatMap((profile) => profile.registers.map((register) => register.id)));
}

export function parseRegisterDossier(source: string, fileName: string, errors: string[]): V7RegisterDossier | null {
  const match = FRONTMATTER_RE.exec(source);
  if (!match) {
    errors.push(`${fileName}: missing YAML frontmatter`);
    return null;
  }
  let frontmatter: unknown;
  try {
    frontmatter = parseYaml(match[1]!);
  } catch (error) {
    errors.push(`${fileName}: unreadable frontmatter (${error instanceof Error ? error.message : String(error)})`);
    return null;
  }
  if (!frontmatter || typeof frontmatter !== "object") {
    errors.push(`${fileName}: frontmatter is not a mapping`);
    return null;
  }
  const register = (frontmatter as Record<string, unknown>)["register"];
  if (typeof register !== "string" || !register.trim()) {
    errors.push(`${fileName}: frontmatter needs a "register:" id`);
    return null;
  }
  // A dossier for a register that does not exist is a manual nobody will ever read; say so at boot
  // rather than shipping it silently, which is how skillRefs went three versions without resolving.
  if (!registerIds().has(register.trim())) {
    errors.push(`${fileName}: "${register.trim()}" is not a register in the corpus`);
    return null;
  }
  const body = (match[2] ?? "").trim();
  if (!body) {
    errors.push(`${fileName}: has no body, so it teaches nothing`);
    return null;
  }
  const rawSummary = (frontmatter as Record<string, unknown>)["summary"];
  const summary = typeof rawSummary === "string" && rawSummary.trim() ? rawSummary.trim().slice(0, 200) : undefined;
  return { register: register.trim(), ...(summary !== undefined ? { summary } : {}), body };
}

function loadDossiers(): Map<string, V7RegisterDossier> {
  const dossiers = new Map<string, V7RegisterDossier>();
  const errors: string[] = [];
  // An explicit off switch, following ASA_IDENTITY_AUTHOR=off. A knowledge channel has to be
  // removable to be measurable: the control arm of "do dossiers help" is this engine with this flag,
  // not a different build.
  if (process.env["ASA_REGISTER_DOSSIERS"] === "off") return dossiers;
  const builtIn = join(dirname(fileURLToPath(import.meta.url)), "register-dossiers");
  // The overlay wins, exactly as ASA_ARCHETYPE_DIR does: a house can tune a register's manual without
  // forking the corpus.
  const overlay = process.env["ASA_REGISTER_DOSSIER_DIR"];
  for (const dir of overlay ? [builtIn, overlay] : [builtIn]) {
    let entries: string[] = [];
    try {
      entries = readdirSync(dir).filter((file) => file.endsWith(".md")).sort();
    } catch {
      continue; // no directory → no dossiers, which is the zero state and is fine
    }
    for (const entry of entries) {
      try {
        const parsed = parseRegisterDossier(readFileSync(join(dir, entry), "utf8"), entry, errors);
        if (parsed) dossiers.set(parsed.register, parsed);
      } catch (error) {
        errors.push(`${entry}: unreadable (${error instanceof Error ? error.message : String(error)})`);
      }
    }
  }
  for (const error of errors) console.warn(`[asa] register dossier: ${error}`);
  return dossiers;
}

const DOSSIERS = loadDossiers();

export function getRegisterDossier(registerId: string | undefined): V7RegisterDossier | undefined {
  return registerId === undefined ? undefined : DOSSIERS.get(registerId);
}

/** Every dossier the corpus ships, for the validation ratchet. */
export function allRegisterDossiers(): readonly V7RegisterDossier[] {
  return [...DOSSIERS.values()];
}

/**
 * The dossier as it reaches an author: capped, labelled, and absent entirely when none exists.
 * Returning "" rather than a placeholder keeps the no-dossier path byte-identical to the old prompt.
 */
export function formatRegisterDossier(dossier: V7RegisterDossier): string {
  const body = dossier.body.length > V7_DOSSIER_CHAR_CAP
    ? `${dossier.body.slice(0, V7_DOSSIER_CHAR_CAP).trimEnd()}\n…`
    : dossier.body;
  return `\n\nHow ${dossier.register} is composed:\n${body}`;
}

export function renderRegisterDossier(registerId: string | undefined): string {
  const dossier = getRegisterDossier(registerId);
  return dossier ? formatRegisterDossier(dossier) : "";
}
