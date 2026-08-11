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
import { type Archetype } from "./types.js";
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
/**
 * Parse one skill file. `knownIds` decides companion (partial ok) vs new archetype (full identity
 * axes required). Returns null (with errors collected) when the file can't be trusted at all.
 */
export declare function parseArchetypeFile(source: string, fileName: string, knownIds: ReadonlySet<string>, errors: string[]): ArchetypeFile | null;
/** Materialize a NEW archetype from a complete file (defaults fill the non-identity fields). */
export declare function archetypeFromFile(file: ArchetypeFile): Archetype;
/** Read every `*.md` in a directory (fail-soft: unreadable/absent dir → no files, no throw). */
export declare function loadArchetypeDir(dir: string, knownIds: ReadonlySet<string>): ArchetypeLoadResult;
//# sourceMappingURL=loader.d.ts.map