/**
 * Projection from v6's persisted bench-asset records into the governed v7 asset manifest.
 *
 * V6 Picasso/Sanji records retain editable IR but fresh feed generations inline their SVG, so they do
 * not normally have a standalone renderedPath. Projection recompiles that existing IR deterministically
 * (zero model calls), bundles the rendered bytes into the immutable v7 manifest, and exposes only bounded
 * metadata to the schema author. Raw IR remains in the v6 record and never enters the v7/browser payload.
 */

import { createHash } from "node:crypto";
import type { PersistedVibeAsset } from "../../db/client.js";
import type { V7ShadowAsset } from "./shadow-generation.js";
import { inferV7MediaSemantics } from "./media-choreography.js";
import type { V7MediaSemantics } from "./contracts.js";

export const V7_PROJECTED_ASSET_LIMIT = 8;
export const V7_PROJECTED_ASSET_MAX_BYTES = 1_000_000;

export type V7AssetProjectionIssueCode =
  | "duplicate_slot"
  | "invalid_rendered_path"
  | "asset_too_large"
  | "render_failed"
  | "unsupported_output"
  | "asset_limit";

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
  loadRenderedAsset?(renderedPath: string): Promise<{ body: Buffer; contentType: string } | null>;
  /** Production raster boundary: decode, sanitize, derive and persist before manifest admission. */
  ingestRasterAsset?(input: { body: Buffer; mimeType: string; description: string }): Promise<V7ShadowAsset>;
}

function digest(value: string): string {
  return `sha256:${createHash("sha256").update(value).digest("hex")}`;
}

function safeIdPart(value: string): string {
  return value.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 40) || "asset";
}

function assetId(legacyDesignId: string, asset: PersistedVibeAsset): string {
  const identity = `${legacyDesignId}\u0000${asset.slot}\u0000${asset.tool}\u0000${digest(asset.source)}`;
  return `asset_v6_${safeIdPart(asset.slot)}_${createHash("sha256").update(identity).digest("hex").slice(0, 16)}`;
}

function sameOriginVibePath(value: string): boolean {
  try {
    const url = new URL(value, "https://asa.invalid");
    return url.origin === "https://asa.invalid" && url.pathname.startsWith("/vibes/");
  } catch {
    return false;
  }
}

function extension(value: string): string {
  try {
    const pathname = new URL(value, "https://asa.invalid").pathname.toLowerCase();
    return pathname.slice(pathname.lastIndexOf("."));
  } catch {
    return "";
  }
}

function mediaType(
  asset: PersistedVibeAsset,
  renderedPath: string,
): { kind: V7ShadowAsset["kind"]; mimeType: string } | null {
  const ext = extension(renderedPath);
  if (asset.tool === "picasso" && ext === ".svg") return { kind: "illustration", mimeType: "image/svg+xml" };
  if (asset.tool === "sanji" && ext === ".svg") return { kind: "logo", mimeType: "image/svg+xml" };
  if ([".mp4", ".webm"].includes(ext)) return {
    kind: "video",
    mimeType: ext === ".mp4" ? "video/mp4" : "video/webm",
  };
  if ([".png", ".jpg", ".jpeg", ".webp"].includes(ext)) {
    const mime = ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : `image/${ext.slice(1)}`;
    return { kind: "image", mimeType: mime };
  }
  return null;
}

function bundledSource(body: Buffer, mimeType: string): string {
  return `data:${mimeType};base64,${body.toString("base64")}`;
}

function description(asset: PersistedVibeAsset): string {
  const label = asset.slot.replace(/[:_-]+/g, " ").trim();
  if (asset.tool === "picasso") return `Generated vector illustration from the v6 ${label || "illustration"} slot.`;
  if (asset.tool === "sanji") return `Generated brand mark from the v6 ${label || "logo"} slot.`;
  if (asset.tool === "scopper") return `Generated motion media from the v6 ${label || "motion"} slot.`;
  return `Generated image media from the v6 ${label || "asset"} slot.`;
}

function projectedSemantics(asset: PersistedVibeAsset, kind: V7ShadowAsset["kind"], value: string): V7MediaSemantics {
  if (asset.tool === "picasso") return { visualMode: "geometric", role: "diagram" };
  if (asset.tool === "ascii") return { visualMode: "typographic", role: "diagram" };
  if (asset.tool === "scopper") return { visualMode: "photographic", role: "hero" };
  if (asset.tool === "sanji") return { visualMode: "typographic", role: "hero" };
  return inferV7MediaSemantics(value, kind);
}

function issue(asset: PersistedVibeAsset, code: V7AssetProjectionIssueCode, message: string): V7AssetProjectionIssue {
  return { code, slot: asset.slot, tool: asset.tool, message };
}

/**
 * Project every eligible v6 asset independently. One corrupt/unsupported asset cannot discard its
 * siblings or fail the shadow run; callers receive explicit issues for logs and later telemetry.
 */
export async function projectV6BenchAssets(
  legacyDesignId: string,
  sourceAssets: readonly PersistedVibeAsset[],
  deps: V7AssetProjectionDeps,
): Promise<V7AssetProjectionResult> {
  const assets: V7ShadowAsset[] = [];
  const issues: V7AssetProjectionIssue[] = [];
  const slots = new Set<string>();

  for (const asset of sourceAssets) {
    if (assets.length >= V7_PROJECTED_ASSET_LIMIT) {
      issues.push(issue(asset, "asset_limit", `The v7 projected-asset limit is ${V7_PROJECTED_ASSET_LIMIT}.`));
      continue;
    }
    if (slots.has(asset.slot)) {
      issues.push(issue(asset, "duplicate_slot", `V6 asset slot "${asset.slot}" is duplicated.`));
      continue;
    }
    slots.add(asset.slot);

    const renderedPath = asset.renderedPath;
    if (renderedPath !== undefined && !sameOriginVibePath(renderedPath)) {
      issues.push(issue(asset, "invalid_rendered_path", "The persisted rendered path is not an ASA /vibes capability URL."));
      continue;
    }
    let body: Buffer | undefined;
    let type: { kind: V7ShadowAsset["kind"]; mimeType: string } | null = null;
    if (!renderedPath && (asset.tool === "picasso" || asset.tool === "sanji")) {
      try {
        const svg = await deps.renderVectorSource(asset.source);
        if (!/^\s*<svg(?:\s|\/?>)/i.test(svg)) throw new Error("deterministic renderer returned non-SVG output");
        body = Buffer.from(svg);
        type = {
          kind: asset.tool === "picasso" ? "illustration" : "logo",
          mimeType: "image/svg+xml",
        };
      } catch (error) {
        issues.push(issue(
          asset,
          "render_failed",
          `Stored ${asset.tool} source could not be projected: ${error instanceof Error ? error.message : String(error)}`.slice(0, 500),
        ));
        continue;
      }
    }
    if (!renderedPath && !body) {
      issues.push(issue(asset, "unsupported_output", `${asset.tool} has no browser-safe rendered media output to project.`));
      continue;
    }
    if (renderedPath) {
      type = mediaType(asset, renderedPath);
      if (!type) {
        issues.push(issue(asset, "unsupported_output", `The ${extension(renderedPath) || "unknown"} output is not a governed v7 media type.`));
        continue;
      }
      try {
        const loaded = await deps.loadRenderedAsset?.(renderedPath);
        if (!loaded) throw new Error("rendered asset bytes are unavailable");
        const actualType = loaded.contentType.split(";", 1)[0]!.trim().toLowerCase();
        if (actualType !== type.mimeType) throw new Error(`rendered asset content type ${actualType || "unknown"} does not match ${type.mimeType}`);
        if (type.mimeType === "image/svg+xml" && !/^\s*<svg(?:\s|\/?>)/i.test(loaded.body.toString("utf8"))) {
          throw new Error("rendered SVG asset has invalid bytes");
        }
        body = loaded.body;
      } catch (error) {
        issues.push(issue(
          asset,
          "render_failed",
          `Rendered ${asset.tool} output could not be bundled: ${error instanceof Error ? error.message : String(error)}`.slice(0, 500),
        ));
        continue;
      }
    }
    if (!body || !type) continue;
    if (body.byteLength > V7_PROJECTED_ASSET_MAX_BYTES) {
      issues.push(issue(asset, "asset_too_large", `Rendered asset exceeds the ${V7_PROJECTED_ASSET_MAX_BYTES}-byte v7 projection limit.`));
      continue;
    }
    if (type.kind === "image" && deps.ingestRasterAsset) {
      try {
        assets.push(await deps.ingestRasterAsset({ body, mimeType: type.mimeType, description: description(asset) }));
      } catch (error) {
        issues.push(issue(
          asset,
          "render_failed",
          `Rendered raster output failed governed ingestion: ${error instanceof Error ? error.message : String(error)}`.slice(0, 500),
        ));
      }
      continue;
    }
    const projectedDescription = description(asset);
    assets.push({
      id: assetId(legacyDesignId, asset),
      kind: type.kind,
      src: bundledSource(body, type.mimeType),
      mimeType: type.mimeType,
      description: projectedDescription,
      altRequired: type.kind !== "logo",
      semantics: projectedSemantics(asset, type.kind, projectedDescription),
      lifecycle: "ready",
      provenance: {
        origin: "v6-bench",
        legacySlot: asset.slot,
        tool: asset.tool,
        sourceDigest: digest(asset.source),
        ...(renderedPath ? { legacyRenderedPath: renderedPath } : {}),
      },
    });
  }

  return { assets, issues };
}
