/**
 * Bench tools — the Davinci's Bench generators exposed to the vibe-composer agent as SUBAGENTS.
 *
 * The composer delegates to a bench engine (Picasso illustration, Scopper cinemagraph, ascii motion)
 * the way it delegates image lookup to find_image. Each tool generates a real asset, stores its inline
 * HTML fragment in a per-vibe registry under a short id, and returns a placeholder comment
 * (<!--asa-asset:ID-->). The agent inserts the placeholder where the asset belongs; composeVibe expands
 * every placeholder into the stored fragment after the loop (inlineAssets). This keeps the agent's edits
 * tiny — it never has to reproduce a multi-KB SVG or a base64 cinemagraph by hand.
 *
 * Sanji (logo) is intentionally NOT exposed. These are slow (svg-agent/scopper subprocesses), so calls
 * are capped per vibe — cinemagraph hardest of all (one CPU frame-render).
 */
import type { AgentTool } from "@earendil-works/pi-agent-core";
import type { DesignSystem } from "../design-system/types.js";
import type { BenchClient } from "../bench/client.js";
import type { ScopperClient } from "../bench/scopper.js";
import { type IllustrationPool } from "../bench/illustration-pool.js";
import type { PersistedVibeAsset } from "../../db/client.js";
import type { ImageProvider } from "./image-providers.js";
/** Matches the placeholder the tools return and inlineAssets expands. */
export declare const ASSET_PLACEHOLDER_RE: RegExp;
/**
 * Expand every <!--asa-asset:ID--> placeholder into its fragment. Assets generate CONCURRENTLY: each
 * tool fires its (slow) generation when the agent requests it and registers the in-flight Promise, so
 * they overlap with one another AND with the agent's own text generation. We await them once, here,
 * right before substituting — but ONLY the assets whose placeholder actually landed in the final HTML:
 * an asset the agent requested but never inserted (or edited away) would otherwise stall the vibe on
 * its full generation (up to a 240s Wan tail) for nothing. Used assets behave exactly as before.
 * Unknown ids and failed assets (which resolve to "") drop out.
 */
export declare function inlineAssets(html: string, registry: Map<string, Promise<string>>): Promise<string>;
/**
 * Collect the persisted specs (Phase 1) for the assets whose placeholder ACTUALLY landed in the final
 * HTML — mirrors inlineAssets' "only what the agent kept" filter, so a spec for an asset the agent
 * requested but never inserted (or edited away) is not persisted. Nulls (failed/absent specs) drop out.
 */
export declare function collectAssetSpecs(html: string, assetSpecs: Map<string, Promise<PersistedVibeAsset | null>>): Promise<PersistedVibeAsset[]>;
/**
 * Mutable per-JOB fal spend counters — created ONCE per composeVibes job (createFalJobBudget) and
 * shared by every variant's createBenchTools so a parallel fan-out can't multiply paid Wan videos /
 * rig decomposes. Mutable on purpose: all of a job's toolsets increment the same object.
 */
export interface FalJobBudget {
    /** Paid genmedia videos (Wan I2V cinemagraphs) fired so far / allowed per job. */
    videosUsed: number;
    maxVideos: number;
    /** Rig decomposes (interactive characters) fired so far / allowed per job. */
    rigsUsed: number;
    maxRigs: number;
}
/** Fresh budget with caps from env: ASA_FAL_MAX_VIDEOS_PER_JOB (default 2) / ASA_FAL_MAX_RIGS_PER_JOB
 *  (default 1). 0 is a valid cap (kills the paid path outright); junk values fall back to the default. */
export declare function createFalJobBudget(): FalJobBudget;
export interface BenchToolDeps {
    designSystem: DesignSystem;
    /** id → a Promise of the inline fragment. Assets generate concurrently; inlineAssets awaits them. */
    registry: Map<string, Promise<string>>;
    benchClient: BenchClient;
    scopperClient: ScopperClient;
    /**
     * Per-JOB illustration pool (generate-once, reproject-many). When the fan-out injects one, every
     * variant's generate_illustration draws from the SHARED pool: the first request for a subject pays the
     * one svg-agent generate (LLM), the rest reproject that IR to their palette deterministically — so a
     * wave's illustration LLM spend is O(pool), not O(variants × assets). Omitted (standalone composeVibe /
     * tests) → a per-vibe pool built from designSystem, which only DEDUPES within the page (no cross-variant
     * save) and reprojects to its own palette (identity → today's behaviour).
     */
    illustrationPool?: IllustrationPool;
    /**
     * id → the asset's persisted spec (Phase 1). When present, generate_illustration records the reprojected
     * Picasso AssetSource here alongside its fragment, so composeVibe can carry the assets a variant actually
     * used onto the vibe → designs.assets → (on click-in) the committed system's manifest. Omitted → specs
     * aren't collected (the HTML still inlines the fragment exactly as before).
     */
    assetSpecs?: Map<string, Promise<PersistedVibeAsset | null>>;
    /**
     * A LOCALLY-READABLE hero image (file path or data URI) the cinemagraph should animate as its living-
     * photo BASE. When present, generate_cinemagraph authors a hero-based MotionDocument; otherwise it
     * authors a synth-source spec. Must be readable by the scopper CLI (a remote http URL would fail to
     * render and fall back to the demo scene) — the remote-fetch/genmedia hero wave is deferred + key-gated.
     */
    heroImageUrl?: string;
    /**
     * Semantic image provider used to SOURCE a subject-matched hero for the default Scopper cinemagraph
     * (W4b), mirroring find_image's `imageProvider` seam. `undefined` → the env-configured default
     * (Unsplash/Pexels if a key is set, else none → synth spec); `null` → force OFF (always synth, e.g. in
     * tests); an instance → use it directly. Inherits the money-safety of the image-provider config: free
     * for Unsplash/Pexels, opt-in paid only under fal. Ignored when a caller-supplied heroImageUrl exists.
     */
    heroProvider?: ImageProvider | null;
    /** Total bench assets allowed per vibe (they're slow). Default 4. */
    maxAssets?: number;
    /**
     * Per-JOB fal spend budget shared across a job's variants (create once via createFalJobBudget and
     * pass the SAME object to each variant's createBenchTools). Omitted → a fresh per-vibe budget, where
     * the per-page caps above already bound spend at least as hard (behaviour unchanged).
     */
    jobBudget?: FalJobBudget;
}
/** Name → TypeBox parameters schema for every bench tool — the skill files' exemplar invocations are
 *  validated against these (tool-skills.test.ts), so a skill can never teach an invalid call. */
export declare const BENCH_TOOL_SCHEMAS: {
    readonly generate_illustration: import("@sinclair/typebox").TObject<{
        subject: import("@sinclair/typebox").TString;
        scale: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"sm">, import("@sinclair/typebox").TLiteral<"md">, import("@sinclair/typebox").TLiteral<"lg">]>>;
        transparent: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TBoolean>;
    }>;
    readonly generate_cinemagraph: import("@sinclair/typebox").TObject<{
        subject: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TString>;
        cameraMove: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"hold">, import("@sinclair/typebox").TLiteral<"push-in">, import("@sinclair/typebox").TLiteral<"pull-out">, import("@sinclair/typebox").TLiteral<"pan-left">, import("@sinclair/typebox").TLiteral<"pan-right">, import("@sinclair/typebox").TLiteral<"tilt-up">, import("@sinclair/typebox").TLiteral<"tilt-down">, import("@sinclair/typebox").TLiteral<"orbit">, import("@sinclair/typebox").TLiteral<"drift">]>>;
        aspect: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"1:1">, import("@sinclair/typebox").TLiteral<"4:3">, import("@sinclair/typebox").TLiteral<"16:9">, import("@sinclair/typebox").TLiteral<"3:4">, import("@sinclair/typebox").TLiteral<"9:16">]>>;
        scale: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"sm">, import("@sinclair/typebox").TLiteral<"md">, import("@sinclair/typebox").TLiteral<"lg">]>>;
    }>;
    readonly generate_ascii_motion: import("@sinclair/typebox").TObject<{
        text: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TString>;
        effect: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"typewriter">, import("@sinclair/typebox").TLiteral<"glitch">]>>;
        scale: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"sm">, import("@sinclair/typebox").TLiteral<"md">, import("@sinclair/typebox").TLiteral<"lg">]>>;
    }>;
    readonly add_lens: import("@sinclair/typebox").TObject<{
        subject: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TString>;
        aspect: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"1:1">, import("@sinclair/typebox").TLiteral<"4:3">, import("@sinclair/typebox").TLiteral<"16:9">, import("@sinclair/typebox").TLiteral<"3:4">, import("@sinclair/typebox").TLiteral<"9:16">]>>;
        scale: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"sm">, import("@sinclair/typebox").TLiteral<"md">, import("@sinclair/typebox").TLiteral<"lg">]>>;
    }>;
    readonly add_mirror_hero: import("@sinclair/typebox").TObject<{
        segments: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TInteger>;
        aspect: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"1:1">, import("@sinclair/typebox").TLiteral<"4:3">, import("@sinclair/typebox").TLiteral<"16:9">, import("@sinclair/typebox").TLiteral<"3:4">, import("@sinclair/typebox").TLiteral<"9:16">]>>;
        scale: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"sm">, import("@sinclair/typebox").TLiteral<"md">, import("@sinclair/typebox").TLiteral<"lg">]>>;
        transparent: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TBoolean>;
    }>;
    readonly add_interactive_character: import("@sinclair/typebox").TObject<{
        subject: import("@sinclair/typebox").TString;
        aspect: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"1:1">, import("@sinclair/typebox").TLiteral<"4:3">, import("@sinclair/typebox").TLiteral<"16:9">, import("@sinclair/typebox").TLiteral<"3:4">, import("@sinclair/typebox").TLiteral<"9:16">]>>;
        scale: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"sm">, import("@sinclair/typebox").TLiteral<"md">, import("@sinclair/typebox").TLiteral<"lg">]>>;
        transparent: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TBoolean>;
    }>;
    readonly generate_ascii_art: import("@sinclair/typebox").TObject<{
        subject: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TString>;
        style: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"luminance">, import("@sinclair/typebox").TLiteral<"edge">, import("@sinclair/typebox").TLiteral<"dog">, import("@sinclair/typebox").TLiteral<"dither">, import("@sinclair/typebox").TLiteral<"halftone">, import("@sinclair/typebox").TLiteral<"contour">, import("@sinclair/typebox").TLiteral<"crosshatch">]>>;
        color: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"source">, import("@sinclair/typebox").TLiteral<"quantize">, import("@sinclair/typebox").TLiteral<"gradient">, import("@sinclair/typebox").TLiteral<"pointillism">, import("@sinclair/typebox").TLiteral<"neon">, import("@sinclair/typebox").TLiteral<"palette">]>>;
        retroPalette: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TLiteral<"duotone" | "ember" | "ice" | "gameboy" | "sepia" | "amber" | "heatmap" | "sunset" | "viridis" | "cyberpunk" | "mono">[]>>;
        brick: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TBoolean>;
        cellShape: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"circle">, import("@sinclair/typebox").TLiteral<"line">, import("@sinclair/typebox").TLiteral<"square">]>>;
        aspect: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"1:1">, import("@sinclair/typebox").TLiteral<"4:3">, import("@sinclair/typebox").TLiteral<"16:9">, import("@sinclair/typebox").TLiteral<"3:4">, import("@sinclair/typebox").TLiteral<"9:16">]>>;
        scale: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"sm">, import("@sinclair/typebox").TLiteral<"md">, import("@sinclair/typebox").TLiteral<"lg">]>>;
        transparent: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TBoolean>;
        cover: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TBoolean>;
        ground: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"dark">, import("@sinclair/typebox").TLiteral<"light">]>>;
    }>;
    readonly add_screen_fx: import("@sinclair/typebox").TObject<{
        effect: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<import("@sinclair/typebox").TLiteral<import("../bench/screen-fx.js").ScreenFxPreset>[]>>;
        subject: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TString>;
        intensity: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TNumber>;
        aspect: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"1:1">, import("@sinclair/typebox").TLiteral<"4:3">, import("@sinclair/typebox").TLiteral<"16:9">, import("@sinclair/typebox").TLiteral<"3:4">, import("@sinclair/typebox").TLiteral<"9:16">]>>;
        scale: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"sm">, import("@sinclair/typebox").TLiteral<"md">, import("@sinclair/typebox").TLiteral<"lg">]>>;
    }>;
};
export type BenchToolName = keyof typeof BENCH_TOOL_SCHEMAS;
/**
 * Build the three bench subagent tools bound to one vibe's design system + asset registry.
 */
export declare function createBenchTools(deps: BenchToolDeps): AgentTool<any>[];
//# sourceMappingURL=bench-tools.d.ts.map