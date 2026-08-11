/**
 * Object-key scheme. Every generated artifact is stored under `tenants/{tenantId}/…` so R2 keys are
 * naturally isolated per tenant (and a tenant's prefix can be listed/deleted as a unit). Callers use
 * these builders rather than hand-formatting keys, so the layout stays consistent across the app.
 *
 * Until auth lands (Phase 4) callers pass `DEFAULT_TENANT`; the scheme is tenant-shaped from day one so
 * the later switch is a value change, not a key migration.
 */
/** The stand-in tenant used before multi-tenancy is wired. */
export declare const DEFAULT_TENANT = "default";
/** A design's standalone HTML. */
export declare const designHtml: (tenantId: string, designId: string) => string;
/** A committed design-system's bench asset (logo/hero); `slotFile` includes its extension, e.g. `logo.svg`. */
export declare const vibeAsset: (tenantId: string, systemId: string, slotFile: string) => string;
/** A per-variant fan-out logo. */
export declare const fanoutLogo: (tenantId: string, id: string) => string;
/** A harvested template's IR JSON. */
export declare const harvestedTemplate: (tenantId: string, id: string) => string;
/** A harvested component's JSON, keyed by its dedup signature. */
export declare const component: (tenantId: string, signature: string) => string;
/** One immutable ASA v7 run artifact. The manifest is committed last inside this directory. */
export declare const v7Artifact: (tenantId: string, runId: string, file: string) => string;
/** All immutable objects belonging to one ASA v7 run. */
export declare const v7ArtifactPrefix: (tenantId: string, runId: string) => string;
/** Tenant-owned registry record for one sanitized reusable V7 media asset. */
export declare const v7MediaAsset: (tenantId: string, assetId: string) => string;
/** Immutable rendered bytes for one editable Workbench asset source revision. */
export declare const assetRevisionArtifact: (tenantId: string, systemId: string, assetId: string, digest: string, extension: string) => string;
/** Immutable product-level benchmark/control evidence. The `_asa` namespace is reserved for
 * server-owned evidence and is never derived from a caller-supplied tenant. */
export declare const controlStudyArtifact: (batchId: string, sourceTreeDigest: string, file: string) => string;
export declare const controlStudyPrefix: (batchId: string, sourceTreeDigest: string) => string;
/** The prefix covering everything a tenant owns (for bulk list/delete). */
export declare const tenantPrefix: (tenantId: string) => string;
//# sourceMappingURL=keys.d.ts.map