import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseYaml } from "yaml";

export interface V7DesignSkill {
  id: string;
  summary: string;
  version: string;
  registers: string[];
  capabilities: string[];
  body: string;
  source: "builtin" | "project";
}
export interface V7SkillRegistry { skills: V7DesignSkill[]; diagnostics: string[]; }
const BUILTIN_IDS = ["editorial-art-direction", "experimental-typography", "information-visualization", "spatial-composition",
  "interaction-choreography", "product-imagery", "diagram-design", "conversion-landing-pages"] as const;
const LEGACY_SKILL_ALIASES: Readonly<Record<string, (typeof BUILTIN_IDS)[number]>> = {
  arrange: "spatial-composition", typeset: "experimental-typography", animate: "interaction-choreography",
  distill: "editorial-art-direction", polish: "editorial-art-direction", delight: "product-imagery",
  colorize: "product-imagery", bolder: "experimental-typography", harden: "conversion-landing-pages",
};

function parseSkill(text: string, path: string, source: V7DesignSkill["source"], diagnostics: string[]): V7DesignSkill | null {
  const match = /^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/.exec(text);
  if (!match) { diagnostics.push(`${path}: missing YAML frontmatter`); return null; }
  try {
    const meta = parseYaml(match[1]!) as Record<string, unknown>;
    const id = meta.id, summary = meta.summary, version = meta.version;
    if (typeof id !== "string" || !/^[a-z][a-z0-9-]{1,63}$/.test(id) || typeof summary !== "string" || summary.length < 1 || summary.length > 240 ||
        typeof version !== "string" || !/^\d+\.\d+\.\d+(?:-[A-Za-z0-9.-]+)?$/.test(version) ||
        !Array.isArray(meta.registers) || !meta.registers.every((value) => typeof value === "string") ||
        !Array.isArray(meta.capabilities) || !meta.capabilities.every((value) => typeof value === "string")) {
      diagnostics.push(`${path}: frontmatter requires valid id, summary, semantic version, registers, and capabilities`); return null;
    }
    const rawBody = match[2]!.trim();
    if (!rawBody || /(?:^|\n)\s*(?:```(?:bash|sh|js|ts|python)|<script\b)|https?:\/\//i.test(rawBody)) {
      diagnostics.push(`${path}: scripts and remote references are forbidden`); return null;
    }
    return { id, summary, version,
      registers: meta.registers as string[],
      capabilities: meta.capabilities as string[],
      body: rawBody.slice(0, 2_200), source };
  } catch (error) { diagnostics.push(`${path}: ${error instanceof Error ? error.message : String(error)}`); return null; }
}

function loadDirectory(root: string, source: V7DesignSkill["source"], diagnostics: string[]): V7DesignSkill[] {
  if (!existsSync(root)) return [];
  const files = readdirSync(root, { withFileTypes: true }).flatMap((entry) => entry.isDirectory()
    ? [join(root, entry.name, "SKILL.md")] : entry.name.endsWith(".md") ? [join(root, entry.name)] : []);
  return files.filter(existsSync).map((path) => parseSkill(readFileSync(path, "utf8"), path, source, diagnostics)).filter((skill): skill is V7DesignSkill => Boolean(skill));
}

export function loadV7DesignSkills(projectOverlay = process.env["ASA_V7_SKILLS_DIR"]): V7SkillRegistry {
  const diagnostics: string[] = [];
  const builtinRoot = join(dirname(fileURLToPath(import.meta.url)), "skills");
  const builtins = loadDirectory(builtinRoot, "builtin", diagnostics);
  const missing = BUILTIN_IDS.filter((id) => !builtins.some((skill) => skill.id === id));
  if (missing.length || diagnostics.length) throw new Error(`Malformed built-in V7 skill corpus: ${[...missing.map((id) => `missing ${id}`), ...diagnostics].join("; ")}`);
  const projectDiagnostics: string[] = [];
  const overlays = projectOverlay ? loadDirectory(projectOverlay, "project", projectDiagnostics) : [];
  const byId = new Map(builtins.map((skill) => [skill.id, skill]));
  for (const overlay of overlays) byId.set(overlay.id, overlay);
  return { skills: [...byId.values()].sort((a, b) => a.id.localeCompare(b.id)), diagnostics: projectDiagnostics };
}

export function selectV7DesignSkills(registry: V7SkillRegistry, input: { brief: string; registerId?: string; capabilities?: string[] }): V7DesignSkill[] {
  const terms = new Set(input.brief.toLowerCase().split(/[^a-z0-9]+/).filter((term) => term.length > 3));
  return registry.skills.map((skill) => ({ skill, score:
    [...terms].filter((term) => `${skill.id} ${skill.summary} ${skill.body}`.toLowerCase().includes(term)).length * 2 +
    (input.registerId && skill.registers.includes(input.registerId) ? 3 : 0) +
    (input.capabilities ?? []).filter((capability) => skill.capabilities.includes(capability)).length * 3,
  })).sort((a, b) => b.score - a.score || a.skill.id.localeCompare(b.skill.id)).slice(0, 4).map(({ skill }) => skill);
}

export function resolveV7SkillRefs(registry: V7SkillRegistry, refs: readonly string[]): { skills: V7DesignSkill[]; diagnostics: string[] } {
  const diagnostics: string[] = [];
  const ids = [...new Set(refs.map((ref) => LEGACY_SKILL_ALIASES[ref] ?? ref))].slice(0, 4);
  const skills = ids.flatMap((id) => {
    const skill = registry.skills.find((candidate) => candidate.id === id);
    if (!skill) { diagnostics.push(`Unknown design skill reference: ${id}`); return []; }
    return [skill];
  });
  return { skills, diagnostics };
}
