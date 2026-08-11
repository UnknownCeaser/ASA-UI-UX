/**
 * fal.ai genmedia client — REST, no SDK. The bench's key-gated "genmedia" layer.
 *
 *  - falTextToImage: bespoke, palette-coherent STILLS (default FLUX schnell) — the later half of the
 *    phased-imagery plan, sitting behind the same ImageProvider seam as Unsplash/Pexels.
 *  - falImageToVideo: image→video (default Wan 2.2, whose weights AND output are Apache-licensed, so it's
 *    shippable) — the path to Scopper cinemagraphs that are the actual subject footage.
 *
 * Key from FAL_KEY (or FAL_API_KEY). Every call degrades cleanly (returns []/null + logs) on no-key /
 * error / timeout so callers never hard-fail. Model ids are env-overridable (fal renames endpoints).
 *
 * Sync run  : POST https://fal.run/<model>           → { images: [{ url }] }
 * Async job : POST https://queue.fal.run/<model>     → { status_url, response_url }; poll → fetch result
 * Auth      : Authorization: Key <FAL_KEY>
 */
import type { DesignSystem } from "../design-system/types.js";
export declare function falKey(): string | undefined;
/** True when a fal key is configured — callers gate the paid path on this. */
export declare function falEnabled(): boolean;
/**
 * Generate `count` images for `prompt`, sized w×h, via a fal text-to-image model (synchronous run).
 * Returns the generated image URLs, or [] on no key / error.
 */
export declare function falTextToImage(prompt: string, opts?: {
    width?: number;
    height?: number;
    count?: number;
    model?: string;
}): Promise<string[]>;
/**
 * Generate a video from `imageUrl` + `prompt` via a fal image-to-video model (async queue; default
 * Wan 2.2). Submits, polls the queue, then fetches the result. Returns the video URL, or null on no
 * key / error / timeout. (Used by the Scopper subject-cinemagraph path.)
 */
export declare function falImageToVideo(imageUrl: string, prompt: string, opts?: {
    model?: string;
    pollMs?: number;
    maxWaitMs?: number;
    aspectRatio?: string;
    resolution?: string;
}): Promise<string | null>;
/**
 * Genmedia cinemagraph: compose an ON-BRAND still from the DesignSystem (subject + palette + mood),
 * generate it via falTextToImage (default FLUX schnell), then animate it via falImageToVideo (default
 * Wan 2.2, Apache-licensed output) with a subtle looping motion matched to the identity's intent.
 *
 * Returns the video URL, or null on no key / no still / any error — so the caller degrades to the
 * Scopper path. Wrap the call in falEnabled() + the ASA_CINEMAGRAPH_PROVIDER gate; this helper does NOT
 * check the provider flag (the underlying fal calls no-op without a key, but the gate is the caller's).
 */
export declare function falCinemagraph(ds: DesignSystem, subject?: string, opts?: {
    aspectRatio?: "16:9" | "1:1" | "9:16";
}): Promise<string | null>;
//# sourceMappingURL=fal-client.d.ts.map