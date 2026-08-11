/**
 * Semantic image providers behind find_image (Phase 4).
 *
 * The curated Picsum pool is decoratively coherent but subject-IRRELEVANT — a "mountain" query never
 * returns a mountain. When the operator sets UNSPLASH_ACCESS_KEY (preferred) or PEXELS_API_KEY, these
 * providers return subject-matched, licensed photos sized to the slot; find_image picks one
 * deterministically and falls back to the Picsum pool on no key / no results / any error.
 *
 * (The later half of the "phased imagery" plan — bench-generated palette-coherent raster via fal.ai —
 * slots in behind this same ImageProvider interface as falProvider, no find_image change.)
 */
export interface ImageProvider {
    readonly name: string;
    /** Up to `count` image URLs for `query`, sized to w×h. Returns [] on no results. */
    search(query: string, w: number, h: number, count: number): Promise<string[]>;
}
/** Unsplash search. Sizes via the raw URL's imgix params (crop to the slot's aspect). */
export declare function unsplashProvider(accessKey: string): ImageProvider;
export interface PexelsPhotoResult {
    url: string;
    /** Pexels' own description of the photo — the only honest source of alt text for an image the
     *  consumer has not seen. */
    alt: string;
    photographer: string;
}
export interface DetailedImageProvider {
    readonly name: string;
    searchDetailed(query: string, w: number, h: number, count: number): Promise<PexelsPhotoResult[]>;
}
/** Pexels search that keeps the metadata the plain provider drops. Round 9's authors refused to
 *  bind photos they could not see because captioning one would mean inventing facts — and they were
 *  right; the alt was there all along and this interface carries it through. */
export declare function pexelsDetailedProvider(apiKey: string): DetailedImageProvider;
/** Pexels search. Sizes via the original URL's query params. */
export declare function pexelsProvider(apiKey: string): ImageProvider;
/** fal.ai text-to-image (generated stills), sized to the slot. PAID — opt-in via ASA_IMAGE_PROVIDER=fal. */
export declare function falProvider(): ImageProvider;
/**
 * The env-configured provider, memoized. Stock (Unsplash → Pexels) is the default; fal.ai generation is
 * opt-in ONLY via ASA_IMAGE_PROVIDER=fal (it bills per image, so it is never selected silently).
 * ASA_IMAGE_PROVIDER may also force "unsplash" | "pexels". null when nothing is configured.
 */
export declare function defaultImageProvider(): ImageProvider | null;
//# sourceMappingURL=image-providers.d.ts.map