/**
 * Bench-tool SKILL files — the craft manual for each asset generator.
 *
 * The archetype dossier says what the world needs; a tool skill says how to get it out of the
 * engine: which mode/params produce which visual outcome, how to phrase a subject, recipes by
 * identity temperature, and VALIDATED exemplar invocations (every ```json exemplar is checked
 * against the tool's real TypeBox schema in tests — a skill can never teach an invalid call).
 *
 * Format: `skills/<tool>.md` — frontmatter `tool:` (must be a real bench tool name) + optional
 * `summary:`; the body is the manual. Loading mirrors the archetype loader: synchronous at module
 * load, FAIL-SOFT (a bad file is skipped with a boot warning, never a crash).
 *
 * Consumption stays lean (lean tool prompts win): the composer's benchBlock keeps its one-paragraph
 * summaries; the FULL manual is injected only for the tools that matter to THIS vibe — the
 * archetype's required assets and any tool the (possibly authored) techniques name explicitly.
 */

import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";
import { BENCH_TOOL_SCHEMAS, type BenchToolName } from "./bench-tools.js";
import type { BenchAsset } from "../archetypes/types.js";

export interface ToolSkill {
  tool: BenchToolName;
  /** One-line orientation (frontmatter `summary:`) — reserved for future lean uses. */
  summary?: string;
  /** The craft manual (markdown body). */
  body: string;
}

const TOOL_NAMES = new Set<string>(Object.keys(BENCH_TOOL_SCHEMAS));

const FRONTMATTER_RE = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/;

/** Parse one skill file; null (error collected) when it can't be trusted. */
export function parseToolSkill(source: string, fileName: string, errors: string[]): ToolSkill | null {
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
  const tool = typeof (fm as Record<string, unknown>)?.["tool"] === "string" ? ((fm as Record<string, unknown>)["tool"] as string).trim() : "";
  if (!TOOL_NAMES.has(tool)) {
    errors.push(`${fileName}: unknown tool "${tool}" (must be one of: ${[...TOOL_NAMES].join(", ")})`);
    return null;
  }
  const body = (m[2] ?? "").trim();
  if (!body) {
    errors.push(`${fileName}: empty body`);
    return null;
  }
  const rawSummary = (fm as Record<string, unknown>)["summary"];
  const summary = typeof rawSummary === "string" && rawSummary.trim() ? rawSummary.trim().slice(0, 200) : undefined;
  return { tool: tool as BenchToolName, ...(summary !== undefined ? { summary } : {}), body };
}

function loadSkills(): Map<BenchToolName, ToolSkill> {
  const skills = new Map<BenchToolName, ToolSkill>();
  const dir = join(dirname(fileURLToPath(import.meta.url)), "skills");
  const errors: string[] = [];
  let entries: string[] = [];
  try {
    entries = readdirSync(dir).filter((f) => f.endsWith(".md")).sort();
  } catch {
    return skills; // no dir → no skills (fail-soft; the benchBlock paragraphs still stand)
  }
  for (const entry of entries) {
    try {
      const parsed = parseToolSkill(readFileSync(join(dir, entry), "utf8"), entry, errors);
      if (parsed) skills.set(parsed.tool, parsed);
    } catch (err) {
      errors.push(`${entry}: unreadable (${err instanceof Error ? err.message : String(err)})`);
    }
  }
  for (const e of errors) console.warn(`[asa] tool skill file: ${e}`);
  return skills;
}

const SKILLS = loadSkills();

export function getToolSkill(tool: string): ToolSkill | undefined {
  return SKILLS.get(tool as BenchToolName);
}

/** Which tools deserve the FULL manual for this vibe: the archetype's required assets plus any tool
 *  the (possibly authored) techniques name verbatim. Everything else keeps its lean paragraph. */
const ASSET_TO_TOOL: Record<BenchAsset, BenchToolName> = {
  cinemagraph: "generate_cinemagraph",
  rig: "add_interactive_character",
  "mirror-hero": "add_mirror_hero",
  lens: "add_lens",
  "screen-fx": "add_screen_fx",
};

const SKILL_CHAR_CAP = 2200;
const MAX_FULL_SKILLS = 4;

export function selectSkillTools(
  requiredAssets: readonly BenchAsset[] | undefined,
  techniques: readonly string[] | undefined,
): BenchToolName[] {
  const picked: BenchToolName[] = [];
  const add = (t: BenchToolName): void => {
    if (!picked.includes(t) && SKILLS.has(t)) picked.push(t);
  };
  for (const a of requiredAssets ?? []) add(ASSET_TO_TOOL[a]);
  const prose = (techniques ?? []).join("\n");
  for (const t of TOOL_NAMES) if (prose.includes(t)) add(t as BenchToolName);
  return picked.slice(0, MAX_FULL_SKILLS);
}

/** The `<asset_skills>` prompt section: full (capped) manuals for the selected tools; "" when none. */
export function assembleAssetSkills(
  requiredAssets: readonly BenchAsset[] | undefined,
  techniques: readonly string[] | undefined,
): string {
  const tools = selectSkillTools(requiredAssets, techniques);
  if (tools.length === 0) return "";
  const sections = tools.map((t) => {
    const body = SKILLS.get(t)!.body;
    const capped = body.length > SKILL_CHAR_CAP ? `${body.slice(0, SKILL_CHAR_CAP - 1)}…` : body;
    return `### ${t}\n${capped}`;
  });
  return `

<asset_skills>
Craft manuals for the bench tools that carry THIS page's signature assets. Follow their recipes and
subject-phrasing guidance when you invoke these tools — they are how the asset comes out RIGHT with
one call instead of generic.

${sections.join("\n\n")}
</asset_skills>`;
}
