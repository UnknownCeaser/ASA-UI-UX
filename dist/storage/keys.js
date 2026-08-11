/**
 * Object-key scheme. Every generated artifact is stored under `tenants/{tenantId}/…` so R2 keys are
 * naturally isolated per tenant (and a tenant's prefix can be listed/deleted as a unit). Callers use
 * these builders rather than hand-formatting keys, so the layout stays consistent across the app.
 *
 * Until auth lands (Phase 4) callers pass `DEFAULT_TENANT`; the scheme is tenant-shaped from day one so
 * the later switch is a value change, not a key migration.
 */
/** The stand-in tenant used before multi-tenancy is wired. */
export const DEFAULT_TENANT = "default";
const base = (tenantId) => `tenants/${tenantId}`;
/** A design's standalone HTML. */
export const designHtml = (tenantId, designId) => `${base(tenantId)}/designs/${designId}.html`;
/** A committed design-system's bench asset (logo/hero); `slotFile` includes its extension, e.g. `logo.svg`. */
export const vibeAsset = (tenantId, systemId, slotFile) => `${base(tenantId)}/vibes/${systemId}/${slotFile}`;
/** A per-variant fan-out logo. */
export const fanoutLogo = (tenantId, id) => `${base(tenantId)}/vibes/_fanout/${id}.svg`;
/** A harvested template's IR JSON. */
export const harvestedTemplate = (tenantId, id) => `${base(tenantId)}/harvested/${id}.json`;
/** A harvested component's JSON, keyed by its dedup signature. */
export const component = (tenantId, signature) => `${base(tenantId)}/components/${signature}.json`;
/** One immutable ASA v7 run artifact. The manifest is committed last inside this directory. */
export const v7Artifact = (tenantId, runId, file) => `${base(tenantId)}/v7/runs/${runId}/${file}`;
/** All immutable objects belonging to one ASA v7 run. */
export const v7ArtifactPrefix = (tenantId, runId) => `${base(tenantId)}/v7/runs/${runId}/`;
/** Tenant-owned registry record for one sanitized reusable V7 media asset. */
export const v7MediaAsset = (tenantId, assetId) => `${base(tenantId)}/v7/media/${assetId}.json`;
/** Immutable rendered bytes for one editable Workbench asset source revision. */
export const assetRevisionArtifact = (tenantId, systemId, assetId, digest, extension) => {
    const segment = (value) => encodeURIComponent(value);
    const contentId = digest.replace(/^sha256:/, "");
    return `${base(segment(tenantId))}/workbench/systems/${segment(systemId)}/assets/${segment(assetId)}/${contentId}.${extension}`;
};
/** Immutable product-level benchmark/control evidence. The `_asa` namespace is reserved for
 * server-owned evidence and is never derived from a caller-supplied tenant. */
export const controlStudyArtifact = (batchId, sourceTreeDigest, file) => {
    const segment = (value) => encodeURIComponent(value);
    const contentId = sourceTreeDigest.replace(/^sha256:/, "");
    const safeFile = file.split("/").map(segment).join("/");
    return `${base("_asa")}/control-studies/${segment(batchId)}/${contentId}/${safeFile}`;
};
export const controlStudyPrefix = (batchId, sourceTreeDigest) => `${base("_asa")}/control-studies/${encodeURIComponent(batchId)}/${sourceTreeDigest.replace(/^sha256:/, "")}/`;
/** The prefix covering everything a tenant owns (for bulk list/delete). */
export const tenantPrefix = (tenantId) => `${base(tenantId)}/`;
//# sourceMappingURL=keys.js.map