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
import { type ImageProvider } from "./image-providers.js";
/** A sourced hero: the local file path the render reads + a cleanup() the caller runs after render. */
export interface SourcedHero {
    /** Absolute path to the persisted image file (readable by the scopper CLI's readFileSync). */
    path: string;
    /** Remove the temp file + its dir. Idempotent; never throws. Run after the render settles. */
    cleanup(): Promise<void>;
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
export declare function sourceHeroImage(subject: string, provider?: ImageProvider | null | undefined): Promise<SourcedHero | null>;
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
export declare function sourceHeroImageUrl(subject: string, provider?: ImageProvider | null | undefined): Promise<string | null>;
//# sourceMappingURL=hero-source.d.ts.map