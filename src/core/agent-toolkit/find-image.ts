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
import { type Static, Type } from "@sinclair/typebox";
import { defaultImageProvider, type ImageProvider } from "./image-providers.js";

export const findImageSchema = Type.Object({
  query: Type.String({
    description:
      "Subject of the image in 2-5 words. e.g. 'mountain sunrise', 'minimalist office desk', 'abstract neon geometry'. Drives the deterministic seed selection.",
  }),
  slot: Type.Union(
    [
      Type.Literal("logo"),
      Type.Literal("hero"),
      Type.Literal("hero-portrait"),
      Type.Literal("split-hero"),
      Type.Literal("card"),
      Type.Literal("card-small"),
      Type.Literal("avatar"),
      Type.Literal("background"),
    ],
    {
      description:
        "Where the image will be used. 'logo' returns the system's own bespoke brand mark when one exists (use it for the brand logo — do not invent a wordmark). Others are stock photos sized: hero=1600x900, hero-portrait=900x1200, split-hero=1200x600, card=600x400, card-small=400x300, avatar=128x128, background=2400x1600.",
    },
  ),
  category: Type.Optional(
    Type.Union(
      [
        Type.Literal("nature"),
        Type.Literal("urban"),
        Type.Literal("product"),
        Type.Literal("people"),
        Type.Literal("abstract"),
        Type.Literal("texture"),
      ],
      {
        description:
          "Optional category hint to constrain the seed pool. Omit for automatic categorization from the query keywords.",
      },
    ),
  ),
});

type FindImageInput = Static<typeof findImageSchema>;

const SLOT_DIMENSIONS: Record<FindImageInput["slot"], { w: number; h: number }> = {
  logo: { w: 400, h: 400 }, // fallback dims only — a real brand logo (when present) returns its own URL
  hero: { w: 1600, h: 900 },
  "hero-portrait": { w: 900, h: 1200 },
  "split-hero": { w: 1200, h: 600 },
  card: { w: 600, h: 400 },
  "card-small": { w: 400, h: 300 },
  avatar: { w: 128, h: 128 },
  background: { w: 2400, h: 1600 },
};

// Curated seed pool. Each string is fed to https://picsum.photos/seed/<seed>/...
// which deterministically hashes to an image. Pool is grouped by category so we
// can keep visual cohesion within a vibe. v1 is unverified — future work eyeballs
// each one and prunes ugly hits, then upgrades to picsum numeric IDs.
const SEED_POOL: Record<NonNullable<FindImageInput["category"]>, string[]> = {
  nature: [
    "asa-forest-mist",
    "asa-mountain-dawn",
    "asa-coastal-cliff",
    "asa-alpine-lake",
    "asa-redwood-canopy",
    "asa-desert-dune",
    "asa-northern-lights",
  ],
  urban: [
    "asa-rooftop-skyline",
    "asa-street-night",
    "asa-bridge-fog",
    "asa-subway-platform",
    "asa-gallery-corridor",
    "asa-rainy-window",
  ],
  product: [
    "asa-studio-minimal",
    "asa-workspace-warm",
    "asa-desk-flatlay",
    "asa-tech-still",
    "asa-objects-grouped",
  ],
  people: [
    "asa-portrait-quiet",
    "asa-lifestyle-walk",
    "asa-collab-table",
    "asa-hands-craft",
    "asa-silhouette-window",
  ],
  abstract: [
    "asa-geo-soft",
    "asa-gradient-haze",
    "asa-prism-shift",
    "asa-noise-warm",
    "asa-shapes-overlap",
  ],
  texture: [
    "asa-paper-grain",
    "asa-marble-veined",
    "asa-concrete-raw",
    "asa-fabric-linen",
    "asa-glass-frosted",
  ],
};

const CATEGORY_KEYWORDS: Record<NonNullable<FindImageInput["category"]>, string[]> = {
  nature: ["mountain", "ocean", "forest", "lake", "river", "sky", "tree", "sunset", "sunrise", "beach", "desert", "snow", "valley", "cliff", "canyon", "wilderness", "garden", "flower", "leaf"],
  urban: ["city", "street", "building", "skyline", "rooftop", "subway", "bridge", "metro", "downtown", "alley", "neon", "billboard", "architecture", "rain", "night-life"],
  product: ["product", "object", "studio", "desk", "workspace", "tool", "device", "gadget", "tech", "minimal", "bottle", "shoe", "watch"],
  people: ["person", "portrait", "human", "face", "team", "lifestyle", "hand", "silhouette", "crowd", "community"],
  abstract: ["abstract", "geometric", "gradient", "shape", "pattern", "graphic", "color", "neon", "prism"],
  texture: ["texture", "grain", "paper", "marble", "fabric", "concrete", "wood", "stone", "metal", "linen", "leather"],
};

function categorize(query: string): NonNullable<FindImageInput["category"]> {
  const q = query.toLowerCase();
  const scores: Record<string, number> = {};
  for (const [cat, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    scores[cat] = keywords.reduce((acc, kw) => (q.includes(kw) ? acc + 1 : acc), 0);
  }
  const best = Object.entries(scores).sort((a, b) => b[1] - a[1])[0];
  if (!best || best[1] === 0) return "abstract"; // safe default
  return best[0] as NonNullable<FindImageInput["category"]>;
}

function hashToIndex(input: string, modulo: number): number {
  // FNV-1a 32-bit; deterministic across platforms.
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return Math.abs(hash) % modulo;
}

/**
 * Deterministic curated-Picsum URL for a (query, slot) — same inputs → same URL. This is the
 * synchronous, no-network, no-key fallback path of find_image, exported so non-agent callers (e.g. the
 * deterministic templates) source a real hero image the same way the agent vibes do, instead of an empty
 * placeholder. Category is inferred from the query unless given.
 */
export function picsumImageUrl(
  query: string,
  slot: FindImageInput["slot"],
  category?: NonNullable<FindImageInput["category"]>,
): string {
  const { w, h } = SLOT_DIMENSIONS[slot];
  const cat = category ?? categorize(query);
  const pool = SEED_POOL[cat];
  const seed = pool[hashToIndex(`${query}|${slot}`, pool.length)] ?? pool[0]!;
  return `https://picsum.photos/seed/${encodeURIComponent(seed)}/${w}/${h}`;
}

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

/** Session cache of provider results, keyed by provider+query+size, so repeated calls within a run
 *  are stable and don't re-hit the API. */
const providerCache = new Map<string, string[]>();

export function createFindImageTool(opts: FindImageOptions = {}): AgentTool<typeof findImageSchema> {
  const provider = opts.imageProvider === undefined ? defaultImageProvider() : opts.imageProvider;
  return {
    name: "find_image",
    label: "find_image",
    description:
      "Find a deterministic image URL for use in <img src=\"...\"> tags. Returns a Picsum URL from a curated pool — except slot \"logo\", which returns the system's own bespoke brand mark when one exists. Same (query, slot) always returns the same URL — safe to call repeatedly.",
    parameters: findImageSchema,
    execute: async (_toolCallId, args: FindImageInput) => {
      // Asset-aware: the brand logo is a real generated asset — reuse it across pages rather than
      // fabricating a wordmark or pulling a stock image. Falls through to a stock placeholder only
      // when no bespoke logo exists yet.
      if (args.slot === "logo" && opts.brandLogoUrl) {
        const { w, h } = SLOT_DIMENSIONS.logo;
        const details: FindImageDetails = {
          url: opts.brandLogoUrl,
          alt: "Brand logo",
          seed: "brand-logo",
          category: "brand",
          width: w,
          height: h,
        };
        return {
          content: [
            { type: "text", text: JSON.stringify({ url: opts.brandLogoUrl, alt: "Brand logo", dimensions: `${w}x${h}` }) },
          ],
          details,
        };
      }

      const { w, h } = SLOT_DIMENSIONS[args.slot];
      const alt = args.query.charAt(0).toUpperCase() + args.query.slice(1);

      // Semantic provider (when a key is configured): a subject-matched licensed photo, picked
      // deterministically from the results. Falls through to the curated Picsum pool on any miss.
      if (provider) {
        try {
          const key = `${provider.name}|${args.query}|${w}x${h}`;
          let results = providerCache.get(key);
          if (!results) {
            results = await provider.search(args.query, w, h, 12);
            providerCache.set(key, results);
          }
          if (results.length > 0) {
            const url = results[hashToIndex(`${args.query}|${args.slot}`, results.length)]!;
            const details: FindImageDetails = {
              url,
              alt,
              seed: `${provider.name}:${args.query}`,
              category: provider.name,
              width: w,
              height: h,
            };
            return {
              content: [{ type: "text", text: JSON.stringify({ url, alt, dimensions: `${w}x${h}` }) }],
              details,
            };
          }
        } catch (err) {
          console.error(`[asa] ${provider.name} image search failed; falling back to Picsum:`, err);
        }
      }

      const category = args.category ?? categorize(args.query);
      const pool = SEED_POOL[category];
      const seed = pool[hashToIndex(`${args.query}|${args.slot}`, pool.length)] ?? pool[0]!;
      const url = `https://picsum.photos/seed/${encodeURIComponent(seed)}/${w}/${h}`;

      const details: FindImageDetails = { url, alt, seed, category, width: w, height: h };

      return {
        content: [
          {
            type: "text",
            text: JSON.stringify({ url, alt, dimensions: `${w}x${h}` }),
          },
        ],
        details,
      };
    },
  };
}
