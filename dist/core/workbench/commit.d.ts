/**
 * commitVibeToSystem — the click-in step.
 *
 * Turns a vibe (a cheap DIRECTION, stored as a `designs` row) into a committed
 * identity (a persistent workbench scoped to a DesignSystem). The bridge is the
 * vibe's PERSISTED DesignSystem (the `.ds.json` sidecar written at generation) —
 * the exact identity the page was built against, including its divergence seed,
 * palette-family variant, and any LLM-authored identity take. Legacy vibes with
 * no readable sidecar fall back to re-resolving {archetype, vibeId, prompt},
 * which reproduces only the canonical member (pre-variety behaviour).
 *
 * Deps are injected so this is unit-testable without a DB or the archetype registry
 * (commit.test.ts); the server wires the real getDesign / getArchetype / manager.
 */
import type { Archetype } from "../archetypes/types.js";
import type { DesignSystem } from "../design-system/types.js";
import type { WorkbenchSystem } from "./types.js";
import type { WorkbenchSessionManager } from "./session.js";
import type { AssetUpsert } from "./store.js";
export interface CommitDeps {
    /** Load the vibe's prompt + archetype id (from the designs row). */
    getVibe(vibeId: string): Promise<{
        prompt: string;
        archetypeId: string | null;
    } | null>;
    /** Load the vibe's HTML (page 0 seed). May be null for a legacy/empty row. */
    getVibeHtml(vibeId: string): Promise<string | null>;
    /**
     * Load the vibe's PERSISTED DesignSystem (the `.ds.json` sidecar written at generation) — the
     * exact identity the page was built against, carrying its divergence seed / palette variant /
     * authored take. Optional; null (or an invalid record) falls back to canonical re-resolve.
     */
    getVibeDs?(vibeId: string): Promise<DesignSystem | null>;
    /** Resolve an archetype id to its definition (the registry). */
    getArchetype(id: string): Archetype | undefined;
    /**
     * Load the vibe's fan-out-generated bench asset specs as ready-to-mark upserts (status "ready").
     * Click-in re-resolves the DS from scratch (empty assets), so these carry the generated, re-themeable
     * assets across the boundary into the committed system's manifest — where a token edit can then
     * reproject them. Optional: omitted (or → null) means the vibe had no bench assets.
     */
    getVibeAssets?(vibeId: string): Promise<AssetUpsert[] | null>;
    sessions: WorkbenchSessionManager;
}
export declare class CommitError extends Error {
}
export declare function commitVibeToSystem(vibeId: string, deps: CommitDeps): Promise<WorkbenchSystem>;
/**
 * V6 — commit an IMPORTED DesignSystem directly (the "bring your own identity file" path), BYPASSING
 * resolveDesignSystem: the file itself IS the identity contract, so there's no archetype to re-resolve.
 * Validates the (untrusted) token values first, then commits a fresh system with no originating vibe
 * (vibeId null) and an empty page 0 for the user to build from. Throws CommitError on an invalid file.
 */
export declare function commitDesignSystemFile(ds: DesignSystem, deps: Pick<CommitDeps, "sessions">): Promise<WorkbenchSystem>;
//# sourceMappingURL=commit.d.ts.map