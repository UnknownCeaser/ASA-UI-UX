/**
 * Projection from v6's persisted bench-asset records into the governed v7 asset manifest.
 *
 * V6 Picasso/Sanji records retain editable IR but fresh feed generations inline their SVG, so they do
 * not normally have a standalone renderedPath. Projection recompiles that existing IR deterministically
 * (zero model calls), bundles the rendered bytes into the immutable v7 manifest, and exposes only bounded
 * metadata to the schema author. Raw IR remains in the v6 record and never enters the v7/browser payload.
 */
import type { PersistedVibeAsset } from "../../db/client.js";
import type { V7ShadowAsset } from "./shadow-generation.js";
export declare const V7_PROJECTED_ASSET_LIMIT = 8;
export declare const V7_PROJECTED_ASSET_MAX_BYTES = 1000000;
export type V7AssetProjectionIssueCode = "duplicate_slot" | "invalid_rendered_path" | "asset_too_large" | "render_failed" | "unsupported_output" | "asset_limit";
export interface V7AssetProjectionIssue {
    code: V7AssetProjectionIssueCode;
    slot: string;
    tool: PersistedVibeAsset["tool"];
    message: string;
}
export interface V7AssetProjectionResult {
    assets: readonly V7ShadowAsset[];
    issues: readonly V7AssetProjectionIssue[];
}
export interface V7AssetProjectionDeps {
    /** Deterministic svg-agent `render` path; it recompiles stored IR and performs no model call. */
    renderVectorSource(source: string): Promise<string>;
    /** Resolve an existing same-origin /vibes capability to immutable bytes. */
    loadRenderedAsset?(renderedPath: string): Promise<{
        body: Buffer;
        contentType: string;
    } | null>;
    /** Production raster boundary: decode, sanitize, derive and persist before manifest admission. */
    ingestRasterAsset?(input: {
        body: Buffer;
        mimeType: string;
        description: string;
    }): Promise<V7ShadowAsset>;
}
/**
 * Project every eligible v6 asset independently. One corrupt/unsupported asset cannot discard its
 * siblings or fail the shadow run; callers receive explicit issues for logs and later telemetry.
 */
export declare function projectV6BenchAssets(legacyDesignId: string, sourceAssets: readonly PersistedVibeAsset[], deps: V7AssetProjectionDeps): Promise<V7AssetProjectionResult>;
//# sourceMappingURL=asset-projection.d.ts.map