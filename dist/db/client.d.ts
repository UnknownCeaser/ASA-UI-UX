/**
 * PostgreSQL client — thin wrapper around the `pg` Pool.
 *
 * The Pool is created lazily on first use and shared across the process.
 * Connection string comes from DATABASE_URL environment variable.
 */
import { Pool } from "pg";
import type { BoardRecord, DesignRecord, StylePreset, StylePresetRecord, VariationVector } from "../types.js";
export declare function getPool(): Pool;
export declare function closePool(): Promise<void>;
/**
 * List-shaped design row — the html blob is deliberately absent. If a field is
 * added to DesignRecord that list views must not carry, exclude it here so tsc
 * flags any feed caller reaching for it.
 */
export type DesignListItem = DesignRecord;
/**
 * A fan-out-generated bench asset spec, persisted WITH the vibe (designs.assets). Click-in re-resolves
 * the DS from scratch (dropping runtime assets), so these carry the generated, re-themeable specs across
 * that boundary — commitVibeToSystem re-attaches them to the committed system's asset_manifest.
 */
export interface PersistedVibeAsset {
    /** Manifest slot, e.g. "logo" | "hero" | "illustration:0". */
    slot: string;
    tool: "sanji" | "picasso" | "scopper" | "ascii";
    /** Editable bench IR/spec (regenerable, re-themeable). */
    source: string;
    /** Token dot-paths this asset consumed (→ reproject gating). */
    tokensConsumed?: string[];
    /** Served sidecar URL of the baked output at fan-out time (re-served in the workbench). */
    renderedPath?: string;
}
export declare function saveDesign(params: {
    id: string;
    prompt: string;
    filepath: string;
    variation?: VariationVector;
    stylePreset?: StylePreset;
    boardId?: string;
    /** v5: the archetype this vibe resolved from — required for the design to be committable to a system. */
    archetypeId?: string;
    /** v5: fan-out-generated bench asset specs, re-attached to the system's manifest on click-in. */
    assets?: PersistedVibeAsset[];
    /** The vibe's RESOLVED DesignSystem (divergence seed / palette variant / authored take) — the
     *  restart-durable identity record click-in commits from. Unknown here: db doesn't import core types. */
    ds?: unknown;
    /** Object-storage key for the HTML bytes (scale-out) — the design's durable HTML home. Reads resolve
     *  via this key (core/persistence/design-blob), falling back to the on-disk `filepath` only. */
    objectKey?: string;
}): Promise<DesignRecord>;
/** The object-storage key for a design's HTML bytes (scale-out) — null only for rows the backfill
 *  hasn't reached yet (reads then fall back to the on-disk `filepath`). */
export declare function getDesignObjectKey(id: string): Promise<string | null>;
/** Record the object-storage key for a design's HTML (the overwrite paths set this after re-uploading).
 *  Tenant-scoped: a cross-tenant overwrite (guessed id) matches 0 rows and leaves the victim untouched. */
export declare function setDesignObjectKey(id: string, objectKey: string): Promise<void>;
/** Read the stored resolved DesignSystem for a design — the authoritative identity record (the on-disk
 *  `.ds.json` sidecar is gone). Null only for legacy rows created before the `ds` column, where callers
 *  fall back to a canonical re-resolve. Typed unknown: the db layer doesn't depend on core types;
 *  callers shape-check before trusting it. Kept out of DESIGN_COLUMNS so list reads stay lean. */
export declare function getDesignDs(id: string): Promise<unknown | null>;
/** Overwrite a design's resolved DesignSystem — the mutate paths (style-drop token-merge, remix)
 *  persist the new identity here instead of the retired `.ds.json` sidecar. */
export declare function updateDesignDs(id: string, ds: unknown): Promise<void>;
/** Read the fan-out-generated asset specs stored with a vibe — null/[] when it has no bench assets.
 *  Kept out of DESIGN_COLUMNS (like html) so it's fetched only where needed: commitVibeToSystem. */
export declare function getDesignAssets(id: string): Promise<PersistedVibeAsset[] | null>;
export declare function getDesign(id: string): Promise<DesignRecord | null>;
/** Authenticated single-row read. Unlike the public capability reader above, this proves ownership. */
export declare function getOwnedDesign(id: string): Promise<DesignRecord | null>;
/** Enumeration — HARD tenant-scoped (the real isolation boundary: a tenant must never see another's
 *  designs in the feed). Optionally further filtered to one board. */
export declare function listDesigns(boardId?: string): Promise<DesignListItem[]>;
export declare function createBoard(name: string): Promise<BoardRecord>;
export declare function listBoards(): Promise<BoardRecord[]>;
export declare function saveStylePreset(params: {
    name: string;
    preset: StylePreset;
    sourceId?: string;
}): Promise<StylePresetRecord>;
export declare function getStylePreset(id: string): Promise<StylePresetRecord | null>;
export declare function listStylePresets(): Promise<StylePresetRecord[]>;
/** Delete a design row (FKs referencing it are ON DELETE SET NULL). Returns its filepath for
 *  best-effort file cleanup, or null when no such design exists FOR THIS TENANT (tenant-scoped so a
 *  guessed id can't delete another tenant's design — the route then 404s exactly as for a missing row). */
export declare function deleteDesign(id: string): Promise<string | null>;
//# sourceMappingURL=client.d.ts.map