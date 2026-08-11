/**
 * find_image tool — returns a deterministic Picsum URL from a curated seed pool.
 *
 * Picsum's seed strings hash to image IDs deterministically but without semantic
 * correspondence. This tool's "curation" is a hand-picked pool of seed strings
 * we've decided produce visually-pleasant photographs, hashed by (query, slot)
 * so the same query always returns the same URL within a slot category.
 *
 * Future work: replace with Unsplash/Pexels for real semantic search; pre-verify
 * each seed against picsum and prune ugly ones; add an Unsplash fallback when
 * the user provides UNSPLASH_ACCESS_KEY.
 */
import type { AgentTool } from "@earendil-works/pi-agent-core";
import { type Static } from "@sinclair/typebox";
import { type ImageProvider } from "./image-providers.js";
export declare const findImageSchema: import("@sinclair/typebox").TObject<{
    query: import("@sinclair/typebox").TString;
    slot: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"logo">, import("@sinclair/typebox").TLiteral<"hero">, import("@sinclair/typebox").TLiteral<"hero-portrait">, import("@sinclair/typebox").TLiteral<"split-hero">, import("@sinclair/typebox").TLiteral<"card">, import("@sinclair/typebox").TLiteral<"card-small">, import("@sinclair/typebox").TLiteral<"avatar">, import("@sinclair/typebox").TLiteral<"background">]>;
    category: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"nature">, import("@sinclair/typebox").TLiteral<"urban">, import("@sinclair/typebox").TLiteral<"product">, import("@sinclair/typebox").TLiteral<"people">, import("@sinclair/typebox").TLiteral<"abstract">, import("@sinclair/typebox").TLiteral<"texture">]>>;
}>;
type FindImageInput = Static<typeof findImageSchema>;
/**
 * Deterministic curated-Picsum URL for a (query, slot) — same inputs → same URL. This is the
 * synchronous, no-network, no-key fallback path of find_image, exported so non-agent callers (e.g. the
 * deterministic templates) source a real hero image the same way the agent vibes do, instead of an empty
 * placeholder. Category is inferred from the query unless given.
 */
export declare function picsumImageUrl(query: string, slot: FindImageInput["slot"], category?: NonNullable<FindImageInput["category"]>): string;
export interface FindImageDetails {
    url: string;
    alt: string;
    seed: string;
    category: string;
    width: number;
    height: number;
}
/** Options that make find_image asset-aware (ASA V5 locked-system pages). */
export interface FindImageOptions {
    /** The system's bespoke logo URL. When set, slot "logo" returns it instead of a stock image. */
    brandLogoUrl?: string;
    /**
     * Semantic image provider for non-logo slots. `undefined` → use the env-configured default
     * (Unsplash/Pexels if a key is set, else none); `null` → force OFF (always the Picsum pool, e.g.
     * in tests); an instance → use it directly.
     */
    imageProvider?: ImageProvider | null;
}
export declare function createFindImageTool(opts?: FindImageOptions): AgentTool<typeof findImageSchema>;
export {};
//# sourceMappingURL=find-image.d.ts.map