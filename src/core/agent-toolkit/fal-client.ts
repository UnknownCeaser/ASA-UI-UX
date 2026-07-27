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
import { toScopperBrief } from "../design-system/projections/toScopperBrief.js";

const SYNC_BASE = "https://fal.run";
const QUEUE_BASE = "https://queue.fal.run";
const TIMEOUT_MS = Math.max(5_000, Number(process.env["FAL_TIMEOUT_MS"] ?? 60_000));

export function falKey(): string | undefined {
  return process.env["FAL_KEY"] || process.env["FAL_API_KEY"] || undefined;
}

/** True when a fal key is configured — callers gate the paid path on this. */
export function falEnabled(): boolean {
  return !!falKey();
}

function authHeaders(key: string): Record<string, string> {
  return { Authorization: `Key ${key}`, "content-type": "application/json" };
}

const MAX_RETRIES = Math.max(0, Number(process.env["FAL_MAX_RETRIES"] ?? 6));

async function req<T>(url: string, key: string, init: RequestInit, attempt = 0): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { ...init, headers: authHeaders(key), signal: ctrl.signal });
    // fal caps concurrent requests (10); a parallel batch (2 vibes × images + video + a rigged-character
    // decompose) bursts past it → 429. Back off + retry rather than dropping the asset. Also retry 5xx.
    if ((res.status === 429 || res.status === 503 || res.status === 502) && attempt < MAX_RETRIES) {
      clearTimeout(timer);
      await new Promise((r) => setTimeout(r, Math.min(20_000, 1500 * 2 ** attempt) + attempt * 300));
      return req<T>(url, key, init, attempt + 1);
    }
    if (!res.ok) throw new Error(`fal ${res.status}: ${(await res.text().catch(() => "")).slice(0, 200)}`);
    return (await res.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}

interface FalImageResult {
  images?: { url?: string }[];
}

/**
 * Generate `count` images for `prompt`, sized w×h, via a fal text-to-image model (synchronous run).
 * Returns the generated image URLs, or [] on no key / error.
 */
export async function falTextToImage(
  prompt: string,
  opts: { width?: number; height?: number; count?: number; model?: string } = {},
): Promise<string[]> {
  const key = falKey();
  if (!key) return [];
  const model = opts.model ?? process.env["FAL_IMAGE_MODEL"] ?? "fal-ai/flux/schnell";
  // fal text-to-image models cap num_images at 4 (and bill per image) — clamp so a find_image pool
  // request (count 12) can't 422 or run up cost. Callers that only need one should pass count: 1.
  const body: Record<string, unknown> = { prompt, num_images: Math.min(Math.max(1, opts.count ?? 1), 4) };
  if (opts.width && opts.height) body["image_size"] = { width: opts.width, height: opts.height };
  try {
    const data = await req<FalImageResult>(`${SYNC_BASE}/${model}`, key, { method: "POST", body: JSON.stringify(body) });
    return (data.images ?? []).map((i) => i.url).filter((u): u is string => typeof u === "string");
  } catch (e) {
    console.error("[asa] fal textToImage failed:", e instanceof Error ? e.message : e);
    return [];
  }
}

interface FalQueueSubmit {
  status_url?: string;
  response_url?: string;
}
interface FalQueueStatus {
  status?: string;
}
interface FalVideoResult {
  video?: { url?: string };
}

/**
 * Generate a video from `imageUrl` + `prompt` via a fal image-to-video model (async queue; default
 * Wan 2.2). Submits, polls the queue, then fetches the result. Returns the video URL, or null on no
 * key / error / timeout. (Used by the Scopper subject-cinemagraph path.)
 */
export async function falImageToVideo(
  imageUrl: string,
  prompt: string,
  opts: { model?: string; pollMs?: number; maxWaitMs?: number; aspectRatio?: string; resolution?: string } = {},
): Promise<string | null> {
  const key = falKey();
  if (!key) return null;
  const model = opts.model ?? process.env["FAL_VIDEO_MODEL"] ?? "fal-ai/wan/v2.2-a14b/image-to-video";
  const pollMs = Math.max(1_000, opts.pollMs ?? 3_000);
  const maxWaitMs = Math.max(10_000, opts.maxWaitMs ?? 240_000);
  // Wan's distributed GPU endpoint only accepts fixed aspect ratios (16:9 / 9:16 / 1:1); 'auto' resolves
  // odd sizes it rejects (422). Default to 16:9 (hero) and feed it a matching still. Override via env.
  const aspectRatio = opts.aspectRatio ?? process.env["FAL_VIDEO_ASPECT"] ?? "16:9";
  // Wan bills by resolution TIER and defaults to the priciest (720p) when the key is omitted — pin the
  // mid 580p tier unless overridden (opts.resolution / FAL_VIDEO_RESOLUTION; 480p/720p also valid, an
  // unknown value falls back to 580p). Sent only to Wan models — other endpoints may reject the key.
  const wantRes = opts.resolution ?? process.env["FAL_VIDEO_RESOLUTION"] ?? "580p";
  const resolution = ["480p", "580p", "720p"].includes(wantRes) ? wantRes : "580p";
  const body: Record<string, unknown> = { prompt, image_url: imageUrl, aspect_ratio: aspectRatio };
  if (model.includes("wan")) body["resolution"] = resolution;
  try {
    const job = await req<FalQueueSubmit>(`${QUEUE_BASE}/${model}`, key, {
      method: "POST",
      body: JSON.stringify(body),
    });
    const { status_url: statusUrl, response_url: responseUrl } = job;
    if (!statusUrl || !responseUrl) throw new Error("fal queue: missing status/response url");
    const deadline = Date.now() + maxWaitMs;
    for (;;) {
      if (Date.now() > deadline) throw new Error("fal queue: timed out");
      await new Promise((r) => setTimeout(r, pollMs));
      const st = await req<FalQueueStatus>(statusUrl, key, { method: "GET" });
      if (st.status === "COMPLETED") break;
      if (st.status && st.status !== "IN_QUEUE" && st.status !== "IN_PROGRESS") {
        throw new Error(`fal queue status: ${st.status}`);
      }
    }
    const result = await req<FalVideoResult>(responseUrl, key, { method: "GET" });
    return result.video?.url ?? null;
  } catch (e) {
    console.error("[asa] fal imageToVideo failed:", e instanceof Error ? e.message : e);
    return null;
  }
}

// ─── Genmedia cinemagraph: on-brand still → subtle looping video ─────────────────────────────────

/** The named intent → a short mood/atmosphere phrase for the ON-BRAND still prompt. */
const INTENT_MOOD: Record<string, string> = {
  reveal: "cinematic, unfolding, quietly dramatic light",
  tense: "moody, high-contrast, charged atmosphere",
  epic: "grand, sweeping, majestic scale",
  dreamy: "soft, ethereal, hazy dreamlike glow",
  product: "clean, precise, studio-lit clarity",
  melancholy: "wistful, muted, quiet stillness",
};

/** The named intent → the subtle looping MOTION the image-to-video pass should breathe into the still. */
const INTENT_MOTION: Record<string, string> = {
  reveal: "a slow cinematic push-in reveal, subtle parallax, seamless loop",
  tense: "a tight held frame with a slow charged drift, seamless loop",
  epic: "a grand slow sweeping motion, majestic drift, seamless loop",
  dreamy: "a gentle floating hazy drift, soft shimmer, seamless loop",
  product: "a subtle clean orbit, precise glint, seamless loop",
  melancholy: "an almost-still quiet drift, faint breeze, seamless loop",
};

/**
 * Genmedia cinemagraph: compose an ON-BRAND still from the DesignSystem (subject + palette + mood),
 * generate it via falTextToImage (default FLUX schnell), then animate it via falImageToVideo (default
 * Wan 2.2, Apache-licensed output) with a subtle looping motion matched to the identity's intent.
 *
 * Returns the video URL, or null on no key / no still / any error — so the caller degrades to the
 * Scopper path. Wrap the call in falEnabled() + the ASA_CINEMAGRAPH_PROVIDER gate; this helper does NOT
 * check the provider flag (the underlying fal calls no-op without a key, but the gate is the caller's).
 */
export async function falCinemagraph(
  ds: DesignSystem,
  subject?: string,
  opts: { aspectRatio?: "16:9" | "1:1" | "9:16" } = {},
): Promise<string | null> {
  if (!falKey()) return null;
  const brief = toScopperBrief(ds, subject);
  const p = brief.palette;
  const mood = INTENT_MOOD[brief.intent] ?? INTENT_MOOD["reveal"]!;
  const motion = INTENT_MOTION[brief.intent] ?? INTENT_MOTION["reveal"]!;
  const focus = subject?.trim() || ds.meta.prompt?.trim() || ds.meta.name;
  // ON-BRAND still prompt: subject + mood + the identity's palette (as hex anchors) so the generated
  // still already wears the design system's colours before it becomes a living photo.
  const prompt =
    `${focus}, ${mood}. Hero photograph for a "${ds.meta.name}" visual identity. ` +
    `Colour palette: background ${p.bg}, foreground ${p.fg}, accent ${p.accent}, ` +
    `muted ${p.muted}, surface ${p.surface}. Rich, atmospheric, editorial composition.`;
  // Generate the still at the target aspect so it matches Wan's supported aspects (avoids the
  // 'unsupported output size' 422 when the still aspect doesn't map to 16:9 / 9:16 / 1:1).
  const aspectRatio = opts.aspectRatio ?? "16:9";
  const stillDims =
    aspectRatio === "1:1" ? { width: 1024, height: 1024 } : aspectRatio === "9:16" ? { width: 720, height: 1280 } : { width: 1280, height: 720 };
  const stills = await falTextToImage(prompt, { ...stillDims, count: 1 });
  const still = stills[0];
  if (!still) return null;
  return falImageToVideo(still, motion, { aspectRatio });
}
