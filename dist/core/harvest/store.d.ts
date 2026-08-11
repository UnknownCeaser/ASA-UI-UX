/**
 * Harvest store — durable persistence for harvested templates + the component library.
 *
 * Scale-out: the JSON BYTES live in object storage (R2 in prod, local-fs in dev) under tenant-prefixed
 * keys; a Postgres index (`src/db/harvest.ts`) makes the libraries listable, dedup-able, and
 * tenant-scoped — closing the old "disk-only, no DB table, lost on restart" gap. LIST reads hit only
 * Postgres (metadata); a single-item read fetches the full IR from object storage.
 */
import type { HarvestComponentMeta, HarvestTemplateMeta } from "../../db/harvest.js";
import type { HarvestedTemplate, HarvestedComponent } from "./types.js";
import { type EvaluateHarvestPromotionOptions } from "./promotion.js";
export type { HarvestComponentMeta, HarvestTemplateMeta } from "../../db/harvest.js";
export declare function saveHarvest(t: HarvestedTemplate, tenantId?: string, promotionOptions?: EvaluateHarvestPromotionOptions): Promise<string>;
export declare function getHarvest(id: string, tenantId?: string): Promise<HarvestedTemplate | null>;
/** Library list — metadata only (no IR bytes fetched). */
export declare function listHarvests(tenantId?: string): Promise<HarvestTemplateMeta[]>;
/** Save components, skipping any whose signature already exists for the tenant. Returns the count of
 *  NEW components added — bytes are written to object storage only for the genuinely-new ones. */
export declare function saveComponents(comps: HarvestedComponent[], tenantId?: string): Promise<number>;
export declare function getComponent(signature: string, tenantId?: string): Promise<HarvestedComponent | null>;
/** Library list — metadata only. */
export declare function listComponents(tenantId?: string): Promise<HarvestComponentMeta[]>;
//# sourceMappingURL=store.d.ts.map