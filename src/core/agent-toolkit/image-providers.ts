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

import { falTextToImage, falEnabled } from "./fal-client.js";

export interface ImageProvider {
  readonly name: string;
  /** Up to `count` image URLs for `query`, sized to w×h. Returns [] on no results. */
  search(query: string, w: number, h: number, count: number): Promise<string[]>;
}

const TIMEOUT_MS = 6000;

async function getJson<T>(url: string, headers: Record<string, string>): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { headers, signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

interface UnsplashResp {
  results?: { urls?: { raw?: string } }[];
}

/** Unsplash search. Sizes via the raw URL's imgix params (crop to the slot's aspect). */
export function unsplashProvider(accessKey: string): ImageProvider {
  return {
    name: "unsplash",
    async search(query, w, h, count) {
      const orientation = w >= h ? "landscape" : "portrait";
      const url =
        `https://api.unsplash.com/search/photos?query=${encodeURIComponent(query)}` +
        `&per_page=${Math.min(count, 30)}&content_filter=high&orientation=${orientation}`;
      const data = await getJson<UnsplashResp>(url, { Authorization: `Client-ID ${accessKey}`, "Accept-Version": "v1" });
      return (data.results ?? [])
        .map((r) => r.urls?.raw)
        .filter((u): u is string => typeof u === "string")
        .map((raw) => `${raw}&w=${w}&h=${h}&fit=crop&crop=entropy&auto=format&q=80`);
    },
  };
}

interface PexelsResp {
  photos?: { src?: { original?: string }; alt?: string; photographer?: string }[];
}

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
export function pexelsDetailedProvider(apiKey: string): DetailedImageProvider {
  return {
    name: "pexels",
    async searchDetailed(query, w, h, count) {
      const orientation = w >= h ? "landscape" : "portrait";
      const url =
        `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}` +
        `&per_page=${Math.min(count, 30)}&orientation=${orientation}`;
      const data = await getJson<PexelsResp>(url, { Authorization: apiKey });
      return (data.photos ?? [])
        .filter((p): p is { src: { original: string }; alt?: string; photographer?: string } => typeof p.src?.original === "string")
        .map((p) => ({
          url: `${p.src.original}?auto=compress&cs=tinysrgb&fit=crop&w=${w}&h=${h}`,
          alt: (p.alt ?? "").trim(),
          photographer: (p.photographer ?? "").trim(),
        }));
    },
  };
}

/** Pexels search. Sizes via the original URL's query params. */
export function pexelsProvider(apiKey: string): ImageProvider {
  return {
    name: "pexels",
    async search(query, w, h, count) {
      const orientation = w >= h ? "landscape" : "portrait";
      const url =
        `https://api.pexels.com/v1/search?query=${encodeURIComponent(query)}` +
        `&per_page=${Math.min(count, 30)}&orientation=${orientation}`;
      const data = await getJson<PexelsResp>(url, { Authorization: apiKey });
      return (data.photos ?? [])
        .map((p) => p.src?.original)
        .filter((u): u is string => typeof u === "string")
        .map((orig) => `${orig}?auto=compress&cs=tinysrgb&fit=crop&w=${w}&h=${h}`);
    },
  };
}

/** fal.ai text-to-image (generated stills), sized to the slot. PAID — opt-in via ASA_IMAGE_PROVIDER=fal. */
export function falProvider(): ImageProvider {
  return {
    name: "fal",
    async search(query, w, h, _count) {
      // Generation BILLS per image, so ignore find_image's pool size — generate exactly ONE (find_image
      // then "picks" from a pool of 1). Requesting the pool (count 12) would 422 and cost 12×.
      return falTextToImage(query, { width: w, height: h, count: 1 });
    },
  };
}

let memo: ImageProvider | null | undefined;

/**
 * The env-configured provider, memoized. Stock (Unsplash → Pexels) is the default; fal.ai generation is
 * opt-in ONLY via ASA_IMAGE_PROVIDER=fal (it bills per image, so it is never selected silently).
 * ASA_IMAGE_PROVIDER may also force "unsplash" | "pexels". null when nothing is configured.
 */
export function defaultImageProvider(): ImageProvider | null {
  if (memo !== undefined) return memo;
  const pref = process.env["ASA_IMAGE_PROVIDER"];
  const u = process.env["UNSPLASH_ACCESS_KEY"];
  const p = process.env["PEXELS_API_KEY"];
  if (pref === "fal") memo = falEnabled() ? falProvider() : null;
  else if (pref === "unsplash") memo = u ? unsplashProvider(u) : null;
  else if (pref === "pexels") memo = p ? pexelsProvider(p) : null;
  else memo = u ? unsplashProvider(u) : p ? pexelsProvider(p) : null;
  return memo;
}
