/**
 * Asset STYLE recipes — named looks achieved by PIPELINES, the layer above single-tool manuals.
 *
 * A tool manual teaches one engine; a style recipe teaches a LOOK that crosses tools and providers:
 * "pixel-art fantasy vista" = a fal-generated painted key-art pushed through generate_ascii_art's
 * square-mosaic screen; "crt chrome hero" = a sourced render finished with add_screen_fx crt. The
 * recipe carries the full chain — subject phrasing, the exact invocation(s), wrapper/composite HTML,
 * and the degradation when a paid provider is off.
 *
 * Format: `styles/<style>.md` — frontmatter:
 *   style:   kebab id
 *   tools:   [bench tool names]          (validated against BENCH_TOOL_SCHEMAS)
 *   match:   [lowercase keywords]        (matched against archetype id/name/mood/stances/techniques
 *                                         AND the user prompt — "make it pixelated" pulls pixel styles)
 *   requires: fal-images                 (optional — recipe only surfaces when ASA_IMAGE_PROVIDER=fal
 *                                         with a FAL_KEY; paid providers are never taught silently)
 *   summary: one line
 * Body: the recipe. Exemplar ```json invocations are machine-validated against the real TypeBox
 * schemas (asset-styles.test.ts), same trust gate as the tool manuals.
 *
 * Injection stays lean: the top-2 matching recipes (capped) land in <asset_styles>; nothing matches →
 * no section. Loading is fail-soft: bad files warn at boot, never crash.
 */
/** Every tool a style recipe may pipeline: the bench engines PLUS find_image (recipes like the
 *  immersive backdrop source a generated image first, then transform/grade it). Exemplars in the
 *  recipe files are validated against these schemas (asset-styles.test.ts). */
export declare const STYLE_TOOL_SCHEMAS: {
    readonly find_image: import("@sinclair/typebox").TObject<{
        query: import("@sinclair/typebox").TString;
        slot: import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"logo">, import("@sinclair/typebox").TLiteral<"hero">, import("@sinclair/typebox").TLiteral<"hero-portrait">, import("@sinclair/typebox").TLiteral<"split-hero">, import("@sinclair/typebox").TLiteral<"card">, import("@sinclair/typebox").TLiteral<"card-small">, import("@sinclair/typebox").TLiteral<"avatar">, import("@sinclair/typebox").TLiteral<"background">]>;
        category: import("@sinclair/typebox").TOptional<import("@sinclair/typebox").TUnion<[import("@sinclair/typebox").TLiteral<"nature">, import("@sinclair/typebox").TLiteral<"urban">, import("@sinclair/typebox").TLiteral<"product">, import("@sinclair/typebox").TLiteral<"people">, import("@sinclair/typebox").TLiteral<"abstract">, import("@sinclair/typebox").TLiteral<"texture">]>>;
    }>;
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
export interface AssetStyle {
    style: string;
    tools: string[];
    match: string[];
    requires?: "fal-images";
    summary?: string;
    body: string;
}
export declare function parseAssetStyle(source: string, fileName: string, errors: string[]): AssetStyle | null;
export declare function listAssetStyles(): readonly AssetStyle[];
/** Rank recipes against the vibe by how DELIBERATE the signal is, in strict TIERS:
 *   1. multi-word phrases in the user's own prompt ("background image", "pixel art") — an
 *      unambiguous style instruction;
 *   2. single words in the user's prompt ("pixelate") — direction, but could be subject matter;
 *   3. hits in the archetype's ambient text (world-words like "mythic", technique prose).
 *  A recipe with any tier-1 hit outranks EVERY recipe with none, however many weaker hits those
 *  have — the user explicitly asking for a form always beats sharing the world. Exported for tests. */
export declare function matchAssetStyles(archetypeText: string, userPrompt?: string, styles?: readonly AssetStyle[]): AssetStyle[];
/** The `<asset_styles>` prompt section: full (capped) recipes for the top matches; "" when none. */
export declare function assembleAssetStyles(archetypeText: string, userPrompt: string | undefined): string;
//# sourceMappingURL=asset-styles.d.ts.map