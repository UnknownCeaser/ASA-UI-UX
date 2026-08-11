/**
 * Postgres index for the harvest libraries. The harvested-template + component BYTES live in object
 * storage (R2/local); these tables are the durable, listable, tenant-scoped INDEX over them — closing
 * the "disk-only, no DB table, lost on container restart" gap. Metadata rich enough that the library
 * LIST views are a pure SQL read (no per-item object fetch); the full IR/HTML is fetched from object
 * storage only for a single-item preview.
 */
import type { HarvestPromotionRecord, HarvestPromotionState } from "../core/harvest/types.js";
export declare function ensureHarvestSchema(): Promise<void>;
export interface HarvestTemplateIndexRow {
    id: string;
    tenantId: string;
    sourceDesignId?: string;
    archetypeId?: string;
    stance?: string;
    fingerprint?: string;
    promotion: HarvestPromotionRecord;
    objectKey: string;
}
/** Upsert a template row (re-harvesting under the same id re-points object_key). */
export declare function insertHarvestedTemplate(row: HarvestTemplateIndexRow): Promise<void>;
export declare function getHarvestedTemplateKey(tenantId: string, id: string): Promise<string | null>;
export interface HarvestTemplateMeta {
    id: string;
    sourceDesignId: string | null;
    archetypeId: string | null;
    stance: string | null;
    fingerprint: string | null;
    promotionState: HarvestPromotionState;
    promotionScore: number;
    createdAt: Date;
}
export declare function listHarvestedTemplateMetas(tenantId: string): Promise<HarvestTemplateMeta[]>;
export interface HarvestComponentIndexRow {
    tenantId: string;
    signature: string;
    id: string;
    type: string;
    tag: string;
    classes?: string[];
    sourceDesignId?: string;
    objectKey: string;
}
/** Insert a component row IF its signature is new for the tenant. Returns true when a row was inserted
 *  (the dedup that turns "every instance" into "distinct styles" — the caller then writes the bytes). */
export declare function insertHarvestedComponentIfNew(row: HarvestComponentIndexRow): Promise<boolean>;
export declare function getHarvestedComponentKey(tenantId: string, signature: string): Promise<string | null>;
export interface HarvestComponentMeta {
    id: string;
    type: string;
    signature: string;
    tag: string;
    classes: string[];
    sourceDesignId: string | null;
}
export declare function listHarvestedComponentMetas(tenantId: string): Promise<HarvestComponentMeta[]>;
//# sourceMappingURL=harvest.d.ts.map