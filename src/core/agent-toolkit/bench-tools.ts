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
import { type Static, Type } from "@sinclair/typebox";
import type { DesignSystem } from "../design-system/types.js";
import type { BenchClient } from "../bench/client.js";
import type { ScopperClient } from "../bench/scopper.js";
import { createIllustrationPool, type IllustrationPool } from "../bench/illustration-pool.js";
import type { PersistedVibeAsset } from "../../db/client.js";
import { buildCinemagraphFragment, buildVideoCinemagraphFragment } from "../bench/cinemagraph.js";
import { buildAsciiMotionFragment, generateAsciiMotion } from "../bench/ascii.js";
import { buildLensFragment, tokenLensPatternDataUri } from "../bench/lens-fragment.js";
import { buildMirrorHeroFragment } from "../bench/mirror-hero.js";
import { buildRigFragment } from "../bench/rig-fragment.js";
import { renderAsciiArt, PALETTE_NAMES, type AsciiArtSelector } from "../bench/ascii-art.js";
import { getAssetFormat } from "../assets/asset-format.js";
import { encodeTextFramesToGif, gifDataUri } from "../assets/encode-gif.js";
import { MONO_STACK } from "../assets/rasterize.js";
import { buildScreenFxFragment, SCREEN_FX_PRESETS, SCREEN_FX_PRESET_NAMES, scaleChain } from "../bench/screen-fx.js";
import { aspectRatioCss, toWanAspect, pickScale, type Aspect, type ArtifactScale } from "../bench/artifact-size.js";
import { readFile } from "node:fs/promises";
import { createCanvas } from "@napi-rs/canvas";
import type { MotionDocument } from "../design-system/projections/toScopperBrief.js";
import { toScopperBrief, toScopperSpec } from "../design-system/projections/toScopperBrief.js";
import { toAsciiBrief } from "../design-system/projections/toAsciiBrief.js";
import { falCinemagraph, falEnabled } from "./fal-client.js";
import { sourceHeroImage, sourceHeroImageUrl } from "./hero-source.js";
import type { ImageProvider } from "./image-providers.js";

/** Matches the placeholder the tools return and inlineAssets expands. */
export const ASSET_PLACEHOLDER_RE = /<!--asa-asset:([a-z0-9]+)-->/g;

/**
 * Expand every <!--asa-asset:ID--> placeholder into its fragment. Assets generate CONCURRENTLY: each
 * tool fires its (slow) generation when the agent requests it and registers the in-flight Promise, so
 * they overlap with one another AND with the agent's own text generation. We await them once, here,
 * right before substituting — but ONLY the assets whose placeholder actually landed in the final HTML:
 * an asset the agent requested but never inserted (or edited away) would otherwise stall the vibe on
 * its full generation (up to a 240s Wan tail) for nothing. Used assets behave exactly as before.
 * Unknown ids and failed assets (which resolve to "") drop out.
 */
export async function inlineAssets(html: string, registry: Map<string, Promise<string>>): Promise<string> {
  const ids = [...registry.keys()].filter((id) => html.includes(`<!--asa-asset:${id}-->`));
  const fragments = await Promise.all(ids.map((id) => registry.get(id)!));
  const resolved = new Map<string, string>(ids.map((id, i) => [id, fragments[i] ?? ""]));
  return html.replace(ASSET_PLACEHOLDER_RE, (_m, id: string) => resolved.get(id) ?? "");
}

/**
 * Collect the persisted specs (Phase 1) for the assets whose placeholder ACTUALLY landed in the final
 * HTML — mirrors inlineAssets' "only what the agent kept" filter, so a spec for an asset the agent
 * requested but never inserted (or edited away) is not persisted. Nulls (failed/absent specs) drop out.
 */
export async function collectAssetSpecs(
  html: string,
  assetSpecs: Map<string, Promise<PersistedVibeAsset | null>>,
): Promise<PersistedVibeAsset[]> {
  const ids = [...assetSpecs.keys()].filter((id) => html.includes(`<!--asa-asset:${id}-->`));
  const specs = await Promise.all(ids.map((id) => assetSpecs.get(id)!));
  return specs.filter((s): s is PersistedVibeAsset => s != null);
}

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
export function createFalJobBudget(): FalJobBudget {
  const cap = (env: string, dflt: number): number => {
    const n = Number(process.env[env] ?? dflt);
    return Number.isFinite(n) ? Math.max(0, n) : dflt;
  };
  return { videosUsed: 0, maxVideos: cap("ASA_FAL_MAX_VIDEOS_PER_JOB", 2), rigsUsed: 0, maxRigs: cap("ASA_FAL_MAX_RIGS_PER_JOB", 1) };
}

export interface BenchToolDeps {
  designSystem: DesignSystem;
  /** id → a Promise of the inline fragment. Assets generate concurrently; inlineAssets awaits them. */
  registry: Map<string, Promise<string>>;
  benchClient: BenchClient; // Picasso illustration (svg-agent generate)
  scopperClient: ScopperClient; // cinemagraph render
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

// Shared size/aspect controls (fresh schema objects per tool). `aspect` shapes the artifact; `scale`
// sizes it (sm/md/lg). Each tool applies them in the way that's native to it.
const aspectField = () =>
  Type.Optional(
    Type.Union(
      [Type.Literal("1:1"), Type.Literal("4:3"), Type.Literal("16:9"), Type.Literal("3:4"), Type.Literal("9:16")],
      { description: "Aspect ratio: 1:1 square · 4:3 / 16:9 landscape · 3:4 / 9:16 portrait. Default varies by tool." },
    ),
  );
const scaleField = () =>
  Type.Optional(
    Type.Union([Type.Literal("sm"), Type.Literal("md"), Type.Literal("lg")], {
      description: "Relative size — sm / md / lg. Default md.",
    }),
  );
const transparentField = () =>
  Type.Optional(
    Type.Boolean({
      description: "Render with a TRANSPARENT background so the asset composites over page content (a hero, a section) instead of sitting in a solid block. Default false.",
    }),
  );

const illustrationSchema = Type.Object({
  subject: Type.String({
    description: "What to illustrate, 2–6 words (e.g. 'a steaming teacup', 'mountain range at dawn').",
  }),
  scale: scaleField(),
  transparent: transparentField(),
});
const cinemagraphSchema = Type.Object({
  subject: Type.Optional(
    Type.String({ description: "Optional subject hint; the motion character derives from the identity." }),
  ),
  cameraMove: Type.Optional(
    Type.Union(
      [
        Type.Literal("hold"),
        Type.Literal("push-in"),
        Type.Literal("pull-out"),
        Type.Literal("pan-left"),
        Type.Literal("pan-right"),
        Type.Literal("tilt-up"),
        Type.Literal("tilt-down"),
        Type.Literal("orbit"),
        Type.Literal("drift"),
      ],
      {
        description:
          "Deliberate Ken-Burns camera move for the loop. push-in = slow cinematic dolly · drift · orbit · pan-left/right · tilt-up/down · pull-out · hold (locked). Omit → the archetype's signature move.",
      },
    ),
  ),
  aspect: aspectField(),
  scale: scaleField(),
});
const asciiSchema = Type.Object({
  text: Type.Optional(Type.String({ description: "Text to animate. Defaults to the brand name / prompt." })),
  effect: Type.Optional(
    Type.Union([Type.Literal("typewriter"), Type.Literal("glitch")], {
      description: "Motion effect: typewriter (reveal + blinking cursor) or glitch (resolves out of corruption). Omit → the archetype's signature.",
    }),
  ),
  scale: scaleField(),
});
const lensSchema = Type.Object({
  subject: Type.Optional(
    Type.String({ description: "Optional subject for the lens image (2–5 words). Defaults to the brand / hero subject." }),
  ),
  aspect: aspectField(),
  scale: scaleField(),
});
const mirrorHeroSchema = Type.Object({
  segments: Type.Optional(
    Type.Integer({ minimum: 4, maximum: 16, description: "Kaleidoscope mirror-segment count (4–16). Default 8." }),
  ),
  aspect: aspectField(),
  scale: scaleField(),
  transparent: transparentField(),
});
const interactiveCharacterSchema = Type.Object({
  subject: Type.String({
    description: "The character to bring to life, 2–6 words (e.g. 'a coiled dragon', 'a paper crane'). A full-body subject on a plain background rigs best.",
  }),
  aspect: aspectField(),
  scale: scaleField(),
  transparent: transparentField(),
});
/** Warm off-white ground for a 'light' source-colour ASCII vista (ink-on-paper legibility for shadows). */
const LIGHT_ASCII_GROUND = "#f4f1ea";

const asciiArtSchema = Type.Object({
  subject: Type.Optional(
    Type.String({ description: "Subject to render as ASCII art (2–5 words). Defaults to the brand monogram." }),
  ),
  style: Type.Optional(
    Type.Union(
      [
        Type.Literal("luminance"),
        Type.Literal("edge"),
        Type.Literal("dog"),
        Type.Literal("dither"),
        Type.Literal("halftone"),
        Type.Literal("contour"),
        Type.Literal("crosshatch"),
      ],
      {
        description:
          "Glyph strategy. luminance = classic tonal · edge = oriented-stroke contours · dog = line-art · dither = fine Bayer stipple · halftone = clustered-dot newspaper screen · contour = topographic iso-lines · crosshatch = pen-engraving hatching. Default luminance.",
      },
    ),
  ),
  color: Type.Optional(
    Type.Union(
      [
        Type.Literal("source"),
        Type.Literal("quantize"),
        Type.Literal("gradient"),
        Type.Literal("pointillism"),
        Type.Literal("neon"),
        Type.Literal("palette"),
      ],
      {
        description:
          "How glyphs are coloured. source = keep the SOURCE image's OWN full colours — a true-colour ASCII illustration that reads as itself (the default for illustrative/scenic archetypes; use it whenever the ASCII IS a scene or subject, e.g. a full-colour fantasy vista as a background). Identity-coherent (locks the art into the brand palette — use for a faint texture that should melt into the page, NOT a full illustration): quantize = snap each to the nearest brand token · gradient = smooth luminance sweep across the tokens. Engine colourings (its own palette): pointillism = pure-hue dabs · neon = vivid cyan/magenta/yellow · palette = a named retro ramp (see retroPalette).",
      },
    ),
  ),
  retroPalette: Type.Optional(
    Type.Union(
      PALETTE_NAMES.map((n) => Type.Literal(n)),
      {
        description:
          "Named retro ramp for color:'palette' — gameboy · sepia · amber · ice · duotone · heatmap · sunset · viridis · cyberpunk · ember · mono. Ignored for other colour modes.",
      },
    ),
  ),
  brick: Type.Optional(
    Type.Boolean({
      description: "Stagger alternate rows a half-cell to the right (masonry / brick offset). Default false.",
    }),
  ),
  cellShape: Type.Optional(
    Type.Union(
      [Type.Literal("circle"), Type.Literal("line"), Type.Literal("square")],
      {
        description:
          "GEOMETRIC screen instead of glyph text — renders an editable, scalable SVG of the subject on-palette. circle = true halftone DOTS (dot size tracks tone) · line = a rotated LINE-SCREEN (weight tracks tone) · square = a colour MOSAIC / pixelate. Overrides `style` (glyph). Omit → classic ASCII text, or the archetype's signature screen. Great for a poster hero or a print-style texture.",
      },
    ),
  ),
  aspect: aspectField(),
  scale: scaleField(),
  transparent: transparentField(),
  cover: Type.Optional(
    Type.Boolean({
      description:
        "Full-bleed BACKGROUND cover mode. The <pre> pins itself position:absolute;inset:0 and sizes its glyphs to FILL the viewport in BOTH axes (cropping the overflow) — so the scene fills the page instead of leaving a tall grid clipped to its top slice. Set TRUE whenever the ASCII IS the page backdrop (pair with transparent + a wrapper at position:absolute;inset:0;z-index:0). Default false (on for archetypes whose ASCII role is 'background').",
    }),
  ),
  ground: Type.Optional(
    Type.Union(
      [Type.Literal("dark"), Type.Literal("light")],
      {
        description:
          "The ground a source-colour ASCII VISTA sits on. dark (default, RECOMMENDED) = the vibe's dark bg — a bright, saturated scene GLOWS as luminous glyphs; this is the right choice for almost every vista. light = a warm off-white ground (ink-on-paper). Use light ONLY for a deliberately DARK / low-key scene (a night sky, a silhouette), where dark glyphs read as ink on paper — a BRIGHT scene on a light ground washes out to a faint texture. (light forces an opaque ground, overriding transparent.)",
      },
    ),
  ),
});

const screenFxSchema = Type.Object({
  effect: Type.Optional(
    Type.Union(
      SCREEN_FX_PRESET_NAMES.map((n) => Type.Literal(n)),
      {
        description:
          "The cinematic finish. crt = scanlines + RGB fringe + bloom + vignette · bloom = dreamy glow · film = warm grade + grain + vignette · vhs = heavy chroma smear + grain · dreamy = soft bloom + cool wash · grade = pure colour grade. Default crt.",
      },
    ),
  ),
  subject: Type.Optional(
    Type.String({ description: "Subject for the hero image the effect processes (2–5 words). Defaults to the brand/hero subject." }),
  ),
  intensity: Type.Optional(
    Type.Number({ minimum: 0.2, maximum: 1.5, description: "Effect strength dial — 0.2 subtle … 1.5 heavy. Default 1 (as authored)." }),
  ),
  aspect: aspectField(),
  scale: scaleField(),
});

/** Name → TypeBox parameters schema for every bench tool — the skill files' exemplar invocations are
 *  validated against these (tool-skills.test.ts), so a skill can never teach an invalid call. */
export const BENCH_TOOL_SCHEMAS = {
  generate_illustration: illustrationSchema,
  generate_cinemagraph: cinemagraphSchema,
  generate_ascii_motion: asciiSchema,
  add_lens: lensSchema,
  add_mirror_hero: mirrorHeroSchema,
  add_interactive_character: interactiveCharacterSchema,
  generate_ascii_art: asciiArtSchema,
  add_screen_fx: screenFxSchema,
} as const;

export type BenchToolName = keyof typeof BENCH_TOOL_SCHEMAS;

type TextResult = { content: { type: "text"; text: string }[]; details: Record<string, unknown> };
const msg = (text: string, details: Record<string, unknown> = {}): TextResult => ({
  content: [{ type: "text", text }],
  details,
});
const inserted = (id: string, what: string): TextResult =>
  msg(
    `Generated ${what}. Insert this EXACT placeholder where it should appear (it is replaced with the inline asset after you finish): <!--asa-asset:${id}-->`,
    { assetId: id },
  );

/**
 * Build the three bench subagent tools bound to one vibe's design system + asset registry.
 */
export function createBenchTools(deps: BenchToolDeps): AgentTool<any>[] {
  const maxAssets = deps.maxAssets ?? 4;
  let total = 0;
  let cineCount = 0;
  let lensCount = 0;
  let mirrorCount = 0;
  let characterCount = 0;
  let screenFxCount = 0;
  let illoCount = 0; // per-page illustration slot index (→ "illustration:N" manifest slot)
  const nextId = (): string => `a${++total}`;
  const capped = (): boolean => total >= maxAssets;
  // Generate-once, reproject-many. Use the fan-out's shared per-job pool when injected; otherwise a
  // per-vibe pool anchored to THIS design system (dedupes repeats within the page; reprojecting to its own
  // palette is an identity, so standalone behaviour is unchanged bar the dedupe).
  const illustrationPool =
    deps.illustrationPool ??
    createIllustrationPool({ benchClient: deps.benchClient, baseDs: deps.designSystem, maxSubjects: maxAssets });
  // Per-JOB fal spend budget (paid videos / rig decomposes) — shared across the job's variants when
  // the caller passes one; else scoped to this vibe (the per-page caps already bound that harder).
  const budget = deps.jobBudget ?? createFalJobBudget();
  const capMsg = (): TextResult =>
    msg(`Bench-asset limit reached (${maxAssets} per page). Finish the layout with what you have.`, { capped: true });

  const illustration: AgentTool<typeof illustrationSchema> = {
    name: "generate_illustration",
    label: "generate_illustration",
    description:
      "Generate a bespoke VECTOR ILLUSTRATION (Picasso) in THIS identity's palette + style. Not just flat spot art — it renders editorial illustration, iconographic motifs, textured/material surfaces and skeuomorphic objects (soft dual-shadow cards, inked emblems, paper-cut scenes; material follows the archetype). Your DEFAULT for hero art, section motifs and anything you'd otherwise stock-photo — prefer it over find_image. Returns a placeholder to insert. No per-page cap.",
    parameters: illustrationSchema,
    execute: async (_tid, args: Static<typeof illustrationSchema>) => {
      if (capped()) return capMsg();
      const id = nextId();
      const slot = `illustration:${illoCount++}`;
      // Vector scales freely; `scale` just caps the display width (sm/md/lg).
      const illoMax = pickScale(args.scale, { sm: "360px", md: "560px", lg: "880px" });
      // Generate-once, reproject-many: acquire from the pool (one svg-agent generate per distinct subject
      // per job; every other request reprojects deterministically). ONE acquire drives BOTH the inline
      // fragment (registry) and the persisted spec (assetSpecs) — never two generations.
      const acquired = illustrationPool.acquire(args.subject, deps.designSystem, {
        ...(args.transparent ? { transparent: true } : {}),
      });
      // Fire-and-defer: hand the agent its placeholder immediately so the (possibly slow) base generation
      // overlaps the agent's text generation and other assets. A failure resolves to "" (placeholder drops).
      deps.registry.set(
        id,
        acquired
          .then((res) =>
            res ? `<figure class="asa-illustration" style="margin:0;max-width:min(100%, ${illoMax});display:inline-block">${res.svg}</figure>` : "",
          )
          .catch((e) => {
            console.error(`[asa] illustration "${args.subject}" failed (dropped):`, e instanceof Error ? e.message : e);
            return "";
          }),
      );
      // Record the reprojected Picasso spec so composeVibe can persist the assets this variant used (→
      // designs.assets → the committed manifest). Only assets whose placeholder actually lands are kept.
      deps.assetSpecs?.set(
        id,
        acquired
          .then((res) =>
            res ? ({ slot, tool: "picasso", source: res.source, tokensConsumed: res.tokensConsumed } satisfies PersistedVibeAsset) : null,
          )
          .catch(() => null),
      );
      return inserted(id, `a vector illustration of "${args.subject}"`);
    },
  };

  const cinemagraph: AgentTool<typeof cinemagraphSchema> = {
    name: "generate_cinemagraph",
    label: "generate_cinemagraph",
    description:
      "Generate an animated CINEMAGRAPH hero (Scopper) whose motion IS this identity — drifting mist, breathing key-art, a slow Ken-Burns push, a rack-focus pull. Optionally author the camera via cameraMove (push-in / drift / orbit / pan / tilt / pull-out / hold); omit → the archetype's signature move. Use it for the main hero when the identity should feel alive. Returns a placeholder to insert. One per page (owns the page's focal moment).",
    parameters: cinemagraphSchema,
    execute: async (_tid, args: Static<typeof cinemagraphSchema>) => {
      if (capped()) return capMsg();
      if (cineCount >= 1) return msg("A cinemagraph already exists on this page (limit one). Reuse its placeholder.", { capped: true });
      const id = nextId();
      cineCount++;
      // Size/aspect controls. aspectCss shapes the display box (cover-fit); wanAspect steers the Wan I2V
      // generation onto its nearest supported shape; cineSize scales the Scopper render buffer (square —
      // the CSS aspect box crops it). Omitted → today's square 320 canvas / 16:9 video defaults.
      const aspectCss = args.aspect ? aspectRatioCss(args.aspect) : undefined;
      const wanAspect = args.aspect ? toWanAspect(args.aspect) : undefined;
      const cineSize = pickScale(args.scale, { sm: 240, md: 320, lg: 420 });
      const cineFrag = (frames: Uint8Array[], fps: number): string =>
        buildCinemagraphFragment(frames, { fps, width: cineSize, height: cineSize, id, ...(aspectCss ? { aspectCss } : {}) });
      // A caller-supplied hero (BenchToolDeps.heroImageUrl, e.g. the deferred genmedia wave) still wins;
      // otherwise the Scopper path sources its OWN subject-matched hero below (W4b). The genmedia branch
      // and its fallback use a synth-authored spec — hero sourcing enriches ONLY the default Scopper path.
      const synthSpec = toScopperSpec(deps.designSystem, args.subject, deps.heroImageUrl, cineSize, args.cameraMove);
      // The demo brief is the graceful fallback (render failure / no scopper → `demo <name>`). ITS
      // frames still need the post overlay tint (the palette isn't baked into the generic scene); the
      // spec frames do NOT (palette is in the pixels). We can't know at author-time which path rendered,
      // so we only tint when the spec is NOT hero/palette-baked — i.e. never, since the spec always
      // bakes the palette. The tint is therefore reserved for the pure-demo call path (server hero).
      const brief = toScopperBrief(deps.designSystem, args.subject);

      const renderSpec = (spec: MotionDocument, kind: string, intent: string): Promise<string> =>
        deps.scopperClient
          .renderCinemagraph({ spec, demo: brief.demo, size: cineSize, maxFrames: 24 })
          .then(({ frames, fps }) => cineFrag(frames, fps))
          .catch((e) => {
            console.error(`[asa] cinemagraph (${kind}/${intent}) failed (dropped):`, e instanceof Error ? e.message : e);
            return "";
          });

      // W4(c) OPT-IN: decompose the hero into named parts → a per-part-animated cinemagraph (each part
      // moves independently; occluded parts reveal their inpainted pixels). Gate: ASA_CINEMAGRAPH_PROVIDER
      // =rig AND the client exposes renderSubjectCinemagraph. Returns null (NOT a throw) on ANY failure —
      // no hero decompose (a real photo yields < 2 parts → the CLI exits non-zero), render error, missing
      // capability — so scopperPath falls through to the living-photo (b) baseline. Never throws the vibe.
      const rigOn = process.env["ASA_CINEMAGRAPH_PROVIDER"] === "rig";
      const tryRig = async (heroPath: string): Promise<string | null> => {
        if (!rigOn || !deps.scopperClient.renderSubjectCinemagraph) return null;
        try {
          const { frames, fps } = await deps.scopperClient.renderSubjectCinemagraph({ heroPath, size: cineSize, maxFrames: 24 });
          return cineFrag(frames, fps);
        } catch (e) {
          console.error(`[asa] rig cinemagraph failed; falling back to living-photo:`, e instanceof Error ? e.message : e);
          return null;
        }
      };

      // The DEFAULT Scopper path (W4b): BEFORE authoring the spec, try to source + persist a real
      // subject-matched hero still (inherits the image-provider config; bills only under fal). When one
      // is sourced the render becomes a living-photo of the subject; when not (no semantic provider /
      // fetch fail) we fall back to the synth-source spec, unchanged. The temp file is cleaned up after
      // the render settles (success OR failure) via finally. This is ALSO the genmedia fallback.
      const scopperPath = async (): Promise<string> => {
        // A caller-supplied hero already baked heroImageUrl into synthSpec — don't double-source.
        if (deps.heroImageUrl) return renderSpec(synthSpec.spec, synthSpec.kind, synthSpec.intent);
        const hero = await sourceHeroImage(args.subject ?? deps.designSystem.meta.name, deps.heroProvider);
        if (!hero) return renderSpec(synthSpec.spec, synthSpec.kind, synthSpec.intent);
        try {
          // W4(c): with the rig provider opted in, try the per-part rigged cinemagraph FIRST (each part
          // animates independently). On any failure tryRig returns null → fall through to living-photo (b).
          const rig = await tryRig(hero.path);
          if (rig) return rig;
          const heroSpec = toScopperSpec(deps.designSystem, args.subject, hero.path, cineSize, args.cameraMove);
          return await renderSpec(heroSpec.spec, heroSpec.kind, heroSpec.intent);
        } finally {
          // The spec's source.src referenced this file only through the render; safe to remove now.
          await hero.cleanup();
        }
      };

      // Genmedia gate — STRICT + money-safe: the PAID fal path (still → Wan 2.2 video) runs ONLY when
      // a fal key is set AND the operator has explicitly opted in via ASA_CINEMAGRAPH_PROVIDER=fal.
      // Flag unset (or no key) → this whole branch is skipped and behaviour is byte-identical to before.
      const genmediaOn = falEnabled() && process.env["ASA_CINEMAGRAPH_PROVIDER"] === "fal";

      // Fire-and-defer (see generate_illustration): the render overlaps the agent + other assets. The
      // per-job video budget bounds the PAID branch: once spent, degrade to Scopper exactly as if the
      // fal provider were disabled (never a hard error into the composer).
      if (genmediaOn && budget.videosUsed < budget.maxVideos) {
        budget.videosUsed++;
        deps.registry.set(
          id,
          falCinemagraph(deps.designSystem, args.subject, wanAspect ? { aspectRatio: wanAspect } : {})
            .then((videoUrl) =>
              videoUrl
                ? buildVideoCinemagraphFragment(videoUrl, {
                    id,
                    label: `${deps.designSystem.meta.name} cinemagraph`,
                    ...(aspectCss ? { aspectCss } : {}),
                  })
                : // fal returned null (no key / no still / error) → fall back to the Scopper spec path.
                  scopperPath(),
            )
            .catch((e) => {
              // Any unexpected genmedia throw ALSO degrades to Scopper (never throw the vibe).
              console.error(`[asa] genmedia cinemagraph failed; falling back to Scopper:`, e instanceof Error ? e.message : e);
              return scopperPath();
            }),
        );
      } else {
        if (genmediaOn) console.error(`[asa] fal video budget reached (${budget.maxVideos}/job) — cinemagraph degrades to Scopper`);
        deps.registry.set(id, scopperPath());
      }
      // kind/intent are deterministic; whether a subject hero is sourced is resolved asynchronously in
      // scopperPath (deferred), so the placeholder describes the motion character (+ a caller hero).
      return inserted(id, `a cinemagraph (${synthSpec.kind} / ${synthSpec.intent} motion${synthSpec.heroBased ? ", hero image" : ""})`);
    },
  };

  const ascii: AgentTool<typeof asciiSchema> = {
    name: "generate_ascii_motion",
    label: "generate_ascii_motion",
    description:
      "Generate animated ASCII MOTION of a short text in this identity — effect: typewriter (reveal + blinking cursor) or glitch (text resolves out of corruption); omit → the archetype's signature. A kinetic HEADER, a section DIVIDER / horizontal rule, or (wrapped in an .asa-marquee) a scrolling terminal TICKER, not only a headline. Fast + deterministic, already transparent so it composites over content. Returns a placeholder to insert. No per-page cap.",
    parameters: asciiSchema,
    execute: async (_tid, args: Static<typeof asciiSchema>) => {
      if (capped()) return capMsg();
      const id = nextId();
      const brief = toAsciiBrief(deps.designSystem);
      const text = args.text?.trim() || brief.text;
      const effect = args.effect ?? brief.effect;
      const frames = generateAsciiMotion(text, { effect, frames: 36 });
      const fg = deps.designSystem.tokens.color.accent.hex;
      const monoFamily = deps.designSystem.tokens.typography.monoFamily.family.join(", ");
      const fontMax = pickScale(args.scale, { sm: 28, md: 40, lg: 64 });
      const editableFragment = (): string =>
        buildAsciiMotionFragment(frames, { fps: 12, fg, fontFamily: monoFamily, id, fontMax });

      // Raster delivery: compile the frames to a portable, no-JS animated GIF (transparent, so it composites
      // over content exactly like the <pre> cycler). Fail-safe — any encode error (incl. no monospace font
      // resolving) falls back to the <pre>, so raster motion can never break a page.
      const buildFragment = (): string => {
        if (getAssetFormat() !== "raster") return editableFragment();
        try {
          // Bake with the design mono if it's actually installed for canvas, else a guaranteed system mono
          // (design mono families are usually WEBfonts absent on the server — measureMonoCell would throw).
          const gif = encodeTextFramesToGif(frames, { fg, fontFamily: `${monoFamily}, ${MONO_STACK}`, fontSize: fontMax, fps: 12, transparent: true });
          return `<img id="asa-ascii-motion-${id}" class="asa-ascii-motion asa-ascii-motion-gif" role="img" alt="ascii ${effect} motion" src="${gifDataUri(gif)}" style="margin:0;display:block;max-width:100%;height:auto">`;
        } catch (e) {
          console.error(`[asa] ascii-motion GIF failed (fell back to <pre>):`, e instanceof Error ? e.message : e);
          return editableFragment();
        }
      };
      // ascii is synchronous + fast; wrap in a resolved promise for the uniform deferred registry.
      deps.registry.set(id, Promise.resolve(buildFragment()));
      return inserted(id, `ascii ${effect} motion of "${text}"`);
    },
  };

  const lens: AgentTool<typeof lensSchema> = {
    name: "add_lens",
    label: "add_lens",
    description:
      "Add a bounded INTERACTIVE magnifier lens over a hero image — a cursor-following glass loupe that optically magnifies the art beneath it (a premium, tactile 'thousand-dollar' interaction). Returns a placeholder to insert (e.g. over the hero). At most ONE per page. Cross-browser, no GPU/key; touch-safe (fine pointers only) + reduced-motion-aware.",
    parameters: lensSchema,
    execute: async (_tid, args: Static<typeof lensSchema>) => {
      if (capped()) return capMsg();
      if (lensCount >= 1) return msg("A lens already exists on this page (limit one). Reuse its placeholder.", { capped: true });
      const id = nextId();
      lensCount++;
      const c = deps.designSystem.tokens.color;
      const accent = c.accent.hex;
      const pattern = (): string => tokenLensPatternDataUri({ bg: c.bg.hex, accent, fg: c.fg.hex });
      // scale → loupe diameter; aspect → the figure's shape (cover-fit base, cover-aware loupe).
      const diameter = pickScale(args.scale, { sm: 140, md: 190, lg: 260 });
      const lensAspectCss = args.aspect ? aspectRatioCss(args.aspect) : undefined;
      const lensOpts = { id, accent, diameter, ...(lensAspectCss ? { aspectCss: lensAspectCss } : {}) };

      // Fire-and-defer (see generate_illustration): source a subject-matched hero URL (money-safe — Pexels/
      // Unsplash free, fal opt-in), else fall back to the always-available on-brand token pattern (a smooth
      // photo-less gradient magnifies to nothing, so the pattern supplies the magnifiable detail). The
      // interactive loupe needs a BROWSER-loadable URL, so this uses the URL-only sourcing seam (NOT the
      // local-file heroImageUrl, which the scopper CLI reads but the browser cannot). Never throws the vibe.
      const buildFrag = async (): Promise<string> => {
        try {
          const url = (await sourceHeroImageUrl(args.subject ?? deps.designSystem.meta.name, deps.heroProvider)) ?? pattern();
          return buildLensFragment(url, { ...lensOpts, label: `${deps.designSystem.meta.name} lens` });
        } catch (e) {
          console.error(`[asa] lens failed (pattern fallback):`, e instanceof Error ? e.message : e);
          try {
            return buildLensFragment(pattern(), lensOpts);
          } catch {
            return "";
          }
        }
      };
      deps.registry.set(id, buildFrag());
      return inserted(id, `an interactive magnifier lens${args.subject ? ` over "${args.subject}"` : ""}`);
    },
  };

  const mirrorHero: AgentTool<typeof mirrorHeroSchema> = {
    name: "add_mirror_hero",
    label: "add_mirror_hero",
    description:
      "Add a WebGL MIRROR HERO — a live kaleidoscopic banner rendered by a fragment shader in THIS identity's palette (a slowly-turning mirror-pattern; the signature 'wow' hero). Returns a placeholder to insert (e.g. as the hero background band). At most ONE per page. Reduced-motion → a still frame; no-WebGL → an on-brand CSS gradient fallback.",
    parameters: mirrorHeroSchema,
    execute: async (_tid, args: Static<typeof mirrorHeroSchema>) => {
      if (capped()) return capMsg();
      if (mirrorCount >= 1) return msg("A mirror hero already exists on this page (limit one). Reuse its placeholder.", { capped: true });
      const id = nextId();
      mirrorCount++;
      const c = deps.designSystem.tokens.color;
      // Synchronous build; wrap in a resolved promise for the uniform deferred registry. Never throws.
      const frag = (() => {
        try {
          return buildMirrorHeroFragment({
            id,
            bg: c.bg.hex,
            accent: c.accent.hex,
            fg: c.fg.hex,
            label: `${deps.designSystem.meta.name} hero pattern`,
            height: pickScale(args.scale, { sm: 320, md: 460, lg: 640 }),
            ...(args.segments ? { segments: args.segments } : {}),
            ...(args.aspect ? { aspectCss: aspectRatioCss(args.aspect) } : {}),
            ...(args.transparent ? { transparent: true } : {}),
          });
        } catch (e) {
          console.error(`[asa] mirror hero failed (dropped):`, e instanceof Error ? e.message : e);
          return "";
        }
      })();
      deps.registry.set(id, Promise.resolve(frag));
      return inserted(id, `a WebGL mirror hero (${args.segments ?? 8}-segment kaleidoscope)`);
    },
  };

  const interactiveCharacter: AgentTool<typeof interactiveCharacterSchema> = {
    name: "add_interactive_character",
    label: "add_interactive_character",
    description:
      "Add an INTERACTIVE RIGGED CHARACTER — a subject (e.g. a dragon) decomposed into parts and MESH-rigged so it FOLLOWS THE CURSOR, flaps/curls on hover, and reacts to scroll/click (organic Live2D/Rive-style motion in the browser, NOT a video). Returns a placeholder to insert (e.g. as a hero centerpiece). At most ONE per page (WebGL). Needs a real decompose backend + a full-body subject image; degrades out cleanly if unavailable. Reduced-motion → rest pose; no-WebGL → poster.",
    parameters: interactiveCharacterSchema,
    execute: async (_tid, args: Static<typeof interactiveCharacterSchema>) => {
      if (capped()) return capMsg();
      if (characterCount >= 1) return msg("An interactive character already exists on this page (limit one). Reuse its placeholder.", { capped: true });
      if (!deps.scopperClient.exportRig) return msg("Interactive characters aren't available in this build (no rig transport).", { unavailable: true });
      // Per-job rig budget: once spent, degrade to the documented no-rig message (never a hard error).
      if (budget.rigsUsed >= budget.maxRigs) {
        console.error(`[asa] fal rig budget reached (${budget.maxRigs}/job) — interactive character degrades out`);
        return msg("Interactive characters aren't available (rig budget reached). Finish the layout without one.", { unavailable: true });
      }
      budget.rigsUsed++;
      const id = nextId();
      characterCount++;
      const c = deps.designSystem.tokens.color;

      // Fire-and-defer: source a full-body subject photo (money-safe — Pexels/Unsplash free, fal opt-in),
      // decompose + export a rig bundle via the scopper CLI, and embed the interactive runtime. Any
      // failure (no image, decompose < 2 parts, no real backend) drops the asset — the layout survives.
      const buildFrag = async (): Promise<string> => {
        const hero = await sourceHeroImage(args.subject, deps.heroProvider);
        const heroPath = hero?.path ?? (deps.heroImageUrl && !/^https?:/i.test(deps.heroImageUrl) ? deps.heroImageUrl : null);
        if (!heroPath) {
          console.error(`[asa] interactive character: no subject image (need a provider or local hero) — dropped`);
          return "";
        }
        try {
          const bundle = await deps.scopperClient.exportRig!({
            heroPath,
            ...(process.env.SCOPPER_DECOMPOSE_BACKEND ? { backend: process.env.SCOPPER_DECOMPOSE_BACKEND } : {}),
            bones: 6,
            // Lean prompt: the ANIMATABLE appendages (wing/tail) + head/body. Legs/horns stay baked into
            // the static whole-creature body part rather than becoming static clutter layers (the "3 legs"
            // the dragon showed). The scopper CLI's per-label caps bound any extras a caller adds.
            prompts: "wing,tail,head,body",
          });
          return await buildRigFragment({
            id,
            bundle,
            bg: c.bg.hex,
            label: `${deps.designSystem.meta.name} — ${args.subject}`,
            height: pickScale(args.scale, { sm: 340, md: 480, lg: 640 }),
            ...(args.aspect ? { aspectCss: aspectRatioCss(args.aspect) } : {}),
            ...(args.transparent ? { transparent: true } : {}),
          });
        } catch (e) {
          console.error(`[asa] interactive character failed (dropped):`, e instanceof Error ? e.message : e);
          return "";
        } finally {
          if (hero) await hero.cleanup();
        }
      };
      deps.registry.set(id, buildFrag());
      return inserted(id, `an interactive rigged character ("${args.subject}")`);
    },
  };

  const asciiArt: AgentTool<typeof asciiArtSchema> = {
    name: "generate_ascii_art",
    label: "generate_ascii_art",
    description:
      "Render a subject as bespoke IMAGE→ASCII ART using the real ascii engine — editable <pre> (not a raster). Seven glyph styles (luminance tonal / edge oriented-strokes / dog line-art / dither stipple / halftone dots / contour iso-lines / crosshatch hatching); colour by source (keep the image's OWN full colours — a true-colour illustration; the default for illustrative/scenic archetypes and what you want for a full-colour scene) · quantize (snap to brand tokens) · gradient (token sweep — for a faint on-palette texture). Use it in THREE roles, not just as a figure: (1) BACKGROUND — a full-bleed backdrop (the page's main scene) or a low-opacity glyph-texture layer behind content. For a full-bleed backdrop pass cover:true so the scene FILLS the viewport (not a top slice), transparent:true, and wrap in position:absolute;inset:0;z-index:0 (aria-hidden); for a faint texture layer add opacity:.12–.25;mix-blend-mode:soft-light;pointer-events:none; (2) FOREGROUND — transparent glyphs over a find_image photo with mix-blend-mode:screen; (3) a figural HERO. dither/halftone/crosshatch give the best even textures. OR set cellShape to render a GEOMETRIC vector screen instead of text — circle (true halftone dots), line (rotated line-screen), square (colour mosaic / pixelate) — an editable, scalable SVG that reads like a Morflax effect; ideal for a poster hero or a print-texture panel. A bright source-colour vista GLOWS best on the default dark ground; ground:\"light\" (ink-on-paper) is opt-in for deliberately DARK/low-key scenes only. Sources a subject photo (money-safe) or the brand monogram. No per-page cap.",
    parameters: asciiArtSchema,
    execute: async (_tid, args: Static<typeof asciiArtSchema>) => {
      if (capped()) return capMsg();
      const id = nextId();
      const c = deps.designSystem.tokens.color;
      const palette = [c.accent.hex, c.fg.hex, c.muted.hex, c.surface.hex];
      const brief = toAsciiBrief(deps.designSystem);
      const selector: AsciiArtSelector = args.style ?? brief.artSelector;
      const color = args.color ?? brief.artColor;
      const retroPalette = args.retroPalette ?? brief.retroPalette;
      const cellShape = args.cellShape ?? brief.cellShape; // geometric screen (SVG) overrides the glyph selector
      const cover = args.cover ?? brief.role === "background"; // full-bleed backdrop → fill the viewport (no top-slice clip)

      // Ground: 'light' renders a source-colour vista on a warm off-white so its shadows read (ink-on-paper),
      // instead of the vibe's dark bg where dark scene areas vanish. A light ground is opaque by construction
      // (a transparent light vista would just show the dark page through the shadows, defeating the point).
      const ground = args.ground ?? brief.ground ?? "dark";
      const lightGround = ground === "light";
      const background = lightGround ? LIGHT_ASCII_GROUND : c.bg.hex;
      const transparent = lightGround ? false : args.transparent === true;

      // The subject to source the art from: the agent's explicit subject, else the identity's default scene
      // (scenic archetypes name a VISTA so source-colour art reads as a scene), else the brand name.
      const artSubject = args.subject ?? brief.artSubject ?? deps.designSystem.meta.name;

      // Fire-and-defer: source a subject photo (bytes on disk, money-safe — Pexels/Unsplash free, fal
      // opt-in) else draw the brand monogram to a canvas so there's always a decodable, on-brand source.
      const buildFrag = async (): Promise<string> => {
        const hero = deps.heroImageUrl ? null : await sourceHeroImage(artSubject, deps.heroProvider);
        try {
          const bytes = hero ? await readFile(hero.path) : brandMonogramRaster(deps.designSystem);
          const { fragment } = await renderAsciiArt(bytes, {
            id,
            cols: pickScale(args.scale, { sm: 64, md: 100, lg: 150 }),
            selector,
            palette,
            background,
            label: `${deps.designSystem.meta.name} ascii art`,
            color,
            // Delivery format (editable <pre>/SVG vs compiled WebP <img>). Under raster (ASA_ASSET_FORMAT)
            // the cutover is node-count-aware: fragments over RASTER_NODE_THRESHOLD nodes compile — glyph
            // <pre> AND the geometric cellShape screens; leaner ones ship live either way.
            format: getAssetFormat(),
            ...(retroPalette ? { retroPalette } : {}),
            ...(cellShape ? { cellShape } : {}),
            ...(args.brick ? { brick: true } : {}),
            ...(args.aspect ? { aspect: args.aspect } : {}),
            ...(transparent ? { transparent: true } : {}),
            ...(cover ? { cover: true } : {}),
          });
          return fragment;
        } catch (e) {
          console.error(`[asa] ascii-art (${selector}) failed (dropped):`, e instanceof Error ? e.message : e);
          return "";
        } finally {
          if (hero) await hero.cleanup();
        }
      };
      deps.registry.set(id, buildFrag());
      return inserted(id, `ascii art (${selector}, "${artSubject}")`);
    },
  };

  const screenFx: AgentTool<typeof screenFxSchema> = {
    name: "add_screen_fx",
    label: "add_screen_fx",
    description:
      "Apply the CINEMATIC FINISH to a hero image (Davinci's Bench PostFX) — this is how a hero stops reading as a flat placement and starts reading as 'shot on a lens'. Presets: crt (scanlines + RGB fringe + bloom + vignette) · film (warm grade + grain + vignette) · vhs (chroma smear + grain) · bloom · dreamy · grade, with an intensity dial (0.2 subtle … 1.5 heavy). Self-contained animated <canvas>. Returns a placeholder to insert (over the hero IMAGE, never over text). One per page. Reduced-motion → one static pass; image/context failure → the plain photo shows through. (No screen-curvature warp — needs WebGL, not built.)",
    parameters: screenFxSchema,
    execute: async (_tid, args: Static<typeof screenFxSchema>) => {
      if (capped()) return capMsg();
      if (screenFxCount >= 1) return msg("A screen effect already exists on this page (limit one). Reuse its placeholder.", { capped: true });
      const id = nextId();
      screenFxCount++;
      const preset = args.effect ?? "crt";
      const chain = scaleChain(SCREEN_FX_PRESETS[preset], args.intensity ?? 1);
      const c = deps.designSystem.tokens.color;
      const aspectCss = args.aspect ? aspectRatioCss(args.aspect) : undefined;
      const height = pickScale(args.scale, { sm: 320, md: 460, lg: 640 });

      // Fire-and-defer: source a browser-loadable hero (money-safe — Pexels/Unsplash free, fal opt-in),
      // else fall back to the always-available on-brand token pattern (the effect needs a raster source).
      const buildFrag = async (): Promise<string> => {
        try {
          const url =
            (await sourceHeroImageUrl(args.subject ?? deps.designSystem.meta.name, deps.heroProvider)) ??
            tokenLensPatternDataUri({ bg: c.bg.hex, accent: c.accent.hex, fg: c.fg.hex });
          return buildScreenFxFragment({
            id,
            imageUrl: url,
            chain,
            bg: c.bg.hex,
            height,
            label: `${deps.designSystem.meta.name} — ${preset} screen effect`,
            ...(aspectCss ? { aspectCss } : {}),
          });
        } catch (e) {
          console.error(`[asa] screen-fx (${preset}) failed (dropped):`, e instanceof Error ? e.message : e);
          return "";
        }
      };
      deps.registry.set(id, buildFrag());
      return inserted(id, `a ${preset} screen effect`);
    },
  };

  return [illustration, cinemagraph, ascii, lens, mirrorHero, asciiArt, interactiveCharacter, screenFx];
}

/** A decodable, on-brand fallback source: the brand monogram drawn large in the accent on the bg. */
function brandMonogramRaster(ds: DesignSystem): Buffer {
  const W = 900, H = 640;
  const cv = createCanvas(W, H);
  const x = cv.getContext("2d");
  x.fillStyle = ds.tokens.color.bg.hex;
  x.fillRect(0, 0, W, H);
  const initials =
    ds.meta.name
      .split(/\s+/)
      .map((w) => w[0])
      .filter(Boolean)
      .join("")
      .slice(0, 3)
      .toUpperCase() || "ASA";
  x.fillStyle = ds.tokens.color.accent.hex;
  x.font = "bold 320px sans-serif";
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText(initials, W / 2, H / 2);
  return Buffer.from(cv.toBuffer("image/png"));
}
