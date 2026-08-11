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
import { type BenchToolName } from "./bench-tools.js";
import type { BenchAsset } from "../archetypes/types.js";
export interface ToolSkill {
    tool: BenchToolName;
    /** One-line orientation (frontmatter `summary:`) — reserved for future lean uses. */
    summary?: string;
    /** The craft manual (markdown body). */
    body: string;
}
/** Parse one skill file; null (error collected) when it can't be trusted. */
export declare function parseToolSkill(source: string, fileName: string, errors: string[]): ToolSkill | null;
export declare function getToolSkill(tool: string): ToolSkill | undefined;
export declare function selectSkillTools(requiredAssets: readonly BenchAsset[] | undefined, techniques: readonly string[] | undefined): BenchToolName[];
/** The `<asset_skills>` prompt section: full (capped) manuals for the selected tools; "" when none. */
export declare function assembleAssetSkills(requiredAssets: readonly BenchAsset[] | undefined, techniques: readonly string[] | undefined): string;
//# sourceMappingURL=tool-skills.d.ts.map