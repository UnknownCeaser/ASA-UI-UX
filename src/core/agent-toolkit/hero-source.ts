/**
 * Hero image sourcing for the Scopper cinemagraph (ASA V5, W4b).
 *
 * The Scopper "living-photo" path animates a real subject photo as its immutable base (toScopperSpec's
 * heroImageUrl). To get a SUBJECT-matched still we reuse find_image's provider seam: the ACTIVE image
 * provider (defaultImageProvider) supplies a licensed, subject-matched photo, we fetch its bytes and
 * persist them to a temp file so the scopper CLI can read it synchronously (readFileSync).
 *
 * Money + coherence safety:
 *   - Sourcing INHERITS the image-provider config. It bills ONLY when ASA_IMAGE_PROVIDER=fal (a single
 *     still per cinemagraph, ≤1 cinemagraph/page). Unsplash/Pexels are free. No new key/flag.
 *   - When NO semantic provider is active (Picsum fallback), we return null — a decorative Picsum image
 *     has ZERO semantic relation to the subject, so it must NOT be used as a subject hero. The caller
 *     then falls back to the synth-source spec.
 *   - Exactly ONE image is sourced: find_image asks the provider for its pool, but falProvider returns
 *     exactly one still to control cost, and we only ever fetch the single deterministic pick.
 *
 * Degrades cleanly: no provider / provider miss (Picsum fallback) / fetch failure / write failure all
 * resolve to null (never throw), so the cinemagraph falls back to its synth spec → demo scene.
 *
 * Locality: the returned path is a LOCAL temp file. The scopper CLI (spawn path) reads it directly. If
 * SCOPPER_SERVICE_URL points at a same-machine service the file is still readable; a REMOTE service
 * would NOT see the local path and the render would fall back to the demo scene — so the hero path is
 * best-effort and the caller must degrade gracefully regardless.
 */

import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createFindImageTool, type FindImageDetails } from "./find-image.js";
import { defaultImageProvider, type ImageProvider } from "./image-providers.js";

/** A sourced hero: the local file path the render reads + a cleanup() the caller runs after render. */
export interface SourcedHero {
  /** Absolute path to the persisted image file (readable by the scopper CLI's readFileSync). */
  path: string;
  /** Remove the temp file + its dir. Idempotent; never throws. Run after the render settles. */
  cleanup(): Promise<void>;
}

/** Fetch timeout for the hero still (bytes, not JSON) — a little longer than the provider search. */
const FETCH_TIMEOUT_MS = 10_000;

/**
 * A semantic provider set details.seed to "<provider>:<query>"; Picsum uses a literal seed string like
 * "asa-forest-mist". This tells apart "provider gave us a subject match" from "provider missed/errored
 * and find_image silently fell back to Picsum" — in the latter case the image is NOT subject-matched.
 */
function isSemanticPick(details: FindImageDetails): boolean {
  return details.seed.startsWith(`${details.category}:`);
}

/** Map a content-type to a file extension so the CLI's decoder sees the right container. Default png. */
function extForContentType(contentType: string | null): string {
  const ct = (contentType ?? "").toLowerCase();
  if (ct.includes("jpeg") || ct.includes("jpg")) return "jpg";
  if (ct.includes("webp")) return "webp";
  return "png";
}

/**
 * Source + persist ONE subject-matched hero still for the cinemagraph.
 *
 * @param subject   The subject to match (e.g. the cinemagraph's subject hint or the brand prompt).
 * @param provider  Provider override (tests). `undefined` → the env-configured default; `null` → force
 *                  OFF (no semantic provider → returns null, exactly like a Picsum-only environment).
 * @returns a SourcedHero (local path + cleanup) when a semantic provider supplied a real subject match
 *          and its bytes were fetched + persisted; otherwise null (no provider / miss / fetch error).
 */
export async function sourceHeroImage(
  subject: string,
  provider: ImageProvider | null | undefined = undefined,
): Promise<SourcedHero | null> {
  const q = subject.trim();
  if (!q) return null;

  // NO real semantic provider → do NOT use a random Picsum image as a subject hero. Fall back to synth.
  const active = provider === undefined ? defaultImageProvider() : provider;
  if (!active) return null;

  let dir: string | undefined;
  try {
    // Reuse find_image's provider seam: deterministic subject-matched pick, provider config inherited.
    // The "hero" slot gives a landscape (1600×900) still; the CLI decodes + displaces it. fal returns
    // exactly ONE image (falProvider ignores the pool size) so cost stays at a single still.
    const tool = createFindImageTool({ imageProvider: active });
    const res = await tool.execute("hero-source", { query: q, slot: "hero" });
    const details = res.details as FindImageDetails;

    // A semantic provider was active but find_image fell back to Picsum (empty results / provider error)
    // → the image is subject-IRRELEVANT. Don't animate a random photo; fall back to the synth spec.
    if (!isSemanticPick(details)) return null;

    // Fetch the still's bytes (best-effort, timeout-bounded). Any network/HTTP failure → null (synth).
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), FETCH_TIMEOUT_MS);
    let bytes: Buffer;
    let contentType: string | null;
    try {
      const resp = await fetch(details.url, { signal: ctrl.signal });
      if (!resp.ok) throw new Error(`hero fetch HTTP ${resp.status}`);
      contentType = resp.headers.get("content-type");
      bytes = Buffer.from(await resp.arrayBuffer());
    } finally {
      clearTimeout(timer);
    }
    if (bytes.length === 0) return null;

    // Persist to a temp file the scopper CLI can read synchronously. Its own dir so cleanup is a single
    // recursive rm; kept OUTSIDE scopper.ts's per-render mkdtemp so it survives the whole render.
    dir = await mkdtemp(join(tmpdir(), "asa-hero-"));
    const path = join(dir, `hero.${extForContentType(contentType)}`);
    await writeFile(path, bytes);

    const heroDir = dir;
    return {
      path,
      async cleanup() {
        await rm(heroDir, { recursive: true, force: true }).catch(() => {
          /* best-effort — a leaked temp file must never break the vibe */
        });
      },
    };
  } catch (err) {
    // Any failure (provider throw, fetch error, write error) degrades to the synth spec — never throw.
    console.error(`[asa] hero sourcing for "${q}" failed (synth fallback):`, err instanceof Error ? err.message : err);
    if (dir) await rm(dir, { recursive: true, force: true }).catch(() => {});
    return null;
  }
}

/**
 * Source ONE subject-matched hero image URL (no fetch/persist) — for consumers that need a
 * BROWSER-loadable URL rather than a local file, e.g. the interactive lens fragment whose CSS
 * background-image loads the URL directly. Same provider seam + semantic-pick guard + money-safety as
 * sourceHeroImage: inherits the image-provider config (Unsplash/Pexels free; fal opt-in, one still),
 * returns null when no semantic provider is active (a random Picsum image is NOT a subject match) or on
 * any error. Never throws.
 *
 * @param subject   The subject to match (e.g. the lens subject hint or the brand prompt).
 * @param provider  Provider override (tests). `undefined` → env default; `null` → force OFF (→ null).
 * @returns the subject-matched image URL, or null.
 */
export async function sourceHeroImageUrl(
  subject: string,
  provider: ImageProvider | null | undefined = undefined,
): Promise<string | null> {
  const q = subject.trim();
  if (!q) return null;

  const active = provider === undefined ? defaultImageProvider() : provider;
  if (!active) return null;

  try {
    const tool = createFindImageTool({ imageProvider: active });
    const res = await tool.execute("lens-source", { query: q, slot: "hero" });
    const details = res.details as FindImageDetails;
    // Provider active but find_image fell back to Picsum → subject-IRRELEVANT. Don't use it.
    if (!isSemanticPick(details)) return null;
    return details.url;
  } catch (err) {
    console.error(`[asa] hero URL sourcing for "${q}" failed (pattern fallback):`, err instanceof Error ? err.message : err);
    return null;
  }
}
