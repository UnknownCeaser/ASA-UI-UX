/**
 * Vibe Composer — v4.1 tool-using single-archetype HTML composition.
 *
 * One call produces one Vibe. The composing model is now an Agent with three
 * tools (read, edit, find_image) operating on a real per-vibe scratch file.
 * The agent edits incrementally — the final HTML is whatever lives on disk
 * after the loop ends.
 *
 * Architecture:
 *   1. Create output/scratch/<vibeId>/index.html with a minimal skeleton.
 *   2. Build the toolkit pointed at that scratch dir.
 *   3. Construct an Agent with the toolkit and run agent.prompt(...).
 *   4. Read the scratch file as the final HTML, copy it to output/designs/.
 *
 * The path-constrained schemas mean the agent can only touch index.html,
 * and the find_image tool only emits picsum URLs — there is no shell, no
 * arbitrary write, no exfiltration surface.
 *
 * Primitive bundling: the prompt assembler still injects primitive import
 * hints. detectPrimitives parses the final HTML to record which actually
 * landed in the output.
 */

import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Agent } from "@earendil-works/pi-agent-core";
import { streamSimple, type SimpleStreamOptions } from "@earendil-works/pi-ai/compat";
import { v4 as uuidv4 } from "uuid";
import type { Archetype, Primitive, Vibe } from "../archetypes/types.js";
import { resolvePlaybook } from "../archetypes/index.js";
import type { ProductContext } from "../../types.js";
import { buildVibeToolkit, VIBE_SCRATCH_FILENAME } from "../agent-toolkit/index.js";
import { createBenchTools, inlineAssets, collectAssetSpecs, type FalJobBudget } from "../agent-toolkit/bench-tools.js";
import type { IllustrationPool } from "../bench/illustration-pool.js";
import type { JobCostMeter } from "./cost-meter.js";
import { authorIdentity, mergeAuthoredIdentity } from "./identity-author.js";
import type { PersistedVibeAsset } from "../../db/client.js";
import { createInProcessBenchClient } from "../bench/inprocess.js";
import { createInProcessScopperClient } from "../bench/scopper.js";
import { resolveDesignSystem, toCssVars } from "../design-system/index.js";
import type { DesignSystem } from "../design-system/index.js";
import { renderTemplatePage, renderCompositePage, deriveTemplateContent, renderUIPage, uiTemplateCombos } from "../templates/index.js";
import { generateTemplateCopy, templateCopyLlmEnabled } from "../templates/copy.js";
import { buildPageFilterRegistry } from "../bench/lens.js";
import type { PageEffect } from "../bench/lens.js";
import { buildCraftPack } from "../bench/craft-pack.js";
import type { CraftFeature } from "../bench/craft-pack.js";
import type { ScreenFxPreset } from "../bench/screen-fx.js";
import { buildFreezeWarp } from "../bench/freeze-warp.js";
import { getAsaApiKey, getAsaModel } from "./model-config.js";

/** Bench subagent tools (Picasso/Scopper/ascii) are in the fan-out by default; set false to revert to
 *  the cheap fan-out (no bench generation per variant — much faster). */
const FANOUT_BENCH_TOOLS = process.env["ASA_FANOUT_BENCH_TOOLS"] !== "false";
import {
  assembleArchetypeSystemPrompt,
  assembleArchetypeUserPrompt,
} from "./prompt-assembler.js";
import { finalizeDesignHtml } from "./css-compat.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const OUTPUT_DIR = resolve(__dirname, "../../../output/designs");
const SCRATCH_ROOT = resolve(__dirname, "../../../output/scratch");

// Skeleton the agent starts editing. Intentionally tiny — head metadata only,
// empty body. Forces the agent to call `edit` to make any meaningful page.
// ASA V5: the resolved design-system tokens are injected as :root CSS custom
// properties so the page builds its identity from the SAME tokens that brief
// every bench-generated asset (the coherence spine).
//
// W0+W1 page effects are OPT-IN: when `filterRegistry` is provided (and non-empty),
// the skeleton also carries a hidden <svg><defs> of named SVG filters plus the CSS
// that binds `.asa-fx-<name>` classes to them. When it is absent/empty the skeleton
// is byte-identical to the effect-free baseline — a page with no effects pays nothing.
//
// The award-craft pack (kinetic type / cursor / reveals / smooth-scroll / marquee) and the freeze-warp
// transition plug in the SAME way. To keep this from growing a parameter per module, the skeleton takes
// ONE injection bundle: any `defs` (hidden <svg><defs>) land at the top of <body>, any `css` joins the
// <style>, any `js` (<script> blocks) go before </body>. Every module is independently opt-in — an empty
// bundle leaves the skeleton byte-identical to the bare baseline (a page paying for nothing it didn't use).
interface SkeletonInjections {
  defs?: string;
  css?: string;
  js?: string;
}
function starterSkeleton(cssVars: string, injections: SkeletonInjections = {}): string {
  const css = injections.css ?? "";
  const defs = injections.defs ?? "";
  const js = injections.js ?? "";
  const styleBlock = css ? `${cssVars}\n${css}\n` : cssVars;
  const defsBlock = defs ? `\n${defs}` : "";
  const jsBlock = js ? `\n${js}` : "";
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>Untitled</title>
<style>
${styleBlock}</style>
</head>
<body>${defsBlock}
${jsBlock}</body>
</html>
`;
}

// ─── Primitive-usage detection ────────────────────────────────────────────────

function detectPrimitives(html: string): Primitive[] {
  const found = new Set<Primitive>();
  const lowered = html.toLowerCase();

  if (lowered.includes("/primitives/pretext") || lowered.includes("@chenglou/pretext")) {
    found.add("pretext");
  }
  if (
    lowered.includes("three.module.js") ||
    lowered.includes('"three"') ||
    lowered.includes("'three'")
  ) {
    found.add("threejs");
  }
  if (lowered.includes("/primitives/renders/") || lowered.includes("remotion")) {
    found.add("remotion");
  }
  if (
    lowered.includes("getcontext('2d')") ||
    lowered.includes('getcontext("2d")') ||
    lowered.includes("getcontext('webgl") ||
    lowered.includes('getcontext("webgl')
  ) {
    found.add("canvas");
  }
  if (
    lowered.includes("<filter") &&
    (lowered.includes("fedisplacementmap") ||
      lowered.includes("feturbulence") ||
      lowered.includes("fecolormatrix"))
  ) {
    found.add("svg-filter");
  }

  if (found.size === 0) {
    found.add("css-only");
  }

  return [...found];
}

// ─── Slug helpers ─────────────────────────────────────────────────────────────

function slugify(input: string, limit = 40): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, limit)
    .replace(/-+$/, "");
}

// ─── The composer ─────────────────────────────────────────────────────────────

export interface ComposeVibeOptions {
  /** Fit reasoning from the selection step, injected into the prompt as <selection_reasoning>. */
  fitReasoning?: string;
  /**
   * V6 orthogonalization — the classified product-type (llm-classifier taxonomy) whose ProductPlaybook
   * overlays the archetype's own (via `resolvePlaybook`): the product axis steers the implied
   * primitives/assets + section workflow while the archetype supplies only the aesthetic identity. Omitted
   * → the archetype's bundled playbook (byte-identical to V5). The design system is UNAFFECTED (it reads
   * only the aesthetic triple), so this changes what's MADE, not the identity it's made in.
   */
  playbookProductType?: string;
  /** Shared per-JOB fal spend budget (paid videos / rig decomposes) — the fan-out passes the SAME
   *  object to every variant so caps are per-job, not per-variant. Omitted (standalone/test) → a fresh
   *  per-vibe budget. */
  jobBudget?: FalJobBudget;
  /** Shared per-JOB illustration pool (generate-once, reproject-many) — the fan-out passes the SAME object
   *  to every variant so a subject's svg-agent generate is paid once and reprojected per palette. Omitted
   *  (standalone/test) → createBenchTools builds a per-vibe pool (dedupe only, no cross-variant save). */
  illustrationPool?: IllustrationPool;
  /** Per-job cost meter — records this composition agent's whole transcript so the pipeline can sum
   *  one dollar figure across the fan-out. Omit (standalone/test) → this vibe's cost isn't metered. */
  costMeter?: JobCostMeter;
  /** Override the output directory (tests, custom runs). Defaults to asa/output/designs/. */
  outputDir?: string;
  /** Override the scratch root. Defaults to asa/output/scratch/. */
  scratchRoot?: string;
  /**
   * Phase 3 — compose a page WITHIN a committed system: use this exact (already-resolved) design
   * system instead of resolving a fresh one from the archetype, and treat its brief as FIXED
   * art-direction (the page must read as a sibling of the existing pages).
   */
  lockedDesignSystem?: DesignSystem;
  /** The system's bespoke logo URL — exposed to find_image's "logo" slot so pages reuse the mark. */
  brandLogoUrl?: string;
  /**
   * Intra-archetype divergence seed (see resolveDesignSystem). 0/undefined → the canonical take;
   * k ≥ 1 → a distinct-but-coherent variant of the SAME archetype. Ignored when lockedDesignSystem
   * is set (a page within a committed system must match, not diverge).
   */
  variantSeed?: number;
  /**
   * Which member of the archetype mood's curated palette FAMILY to use (see resolveDesignSystem). This
   * is what makes two takes on the same archetype land on different-but-on-mood colour stories instead
   * of the identical palette. 0/undefined → the canonical member. Ignored when lockedDesignSystem is set
   * (a sibling page must match the committed identity) or when seedPalette pins the colours explicitly.
   */
  paletteVariant?: number;
  /**
   * Which curated skeleton VARIANT of the stance's layout grammar to resolve (see resolveDesignSystem).
   * This is what makes two takes on one archetype land on different skeletons. 0/undefined → the
   * canonical. An authored layout pick (identity author) OUTRANKS this fan-out index.
   */
  layoutVariant?: number;
  /** Style-seed palette pinning the base colours before perturbation. Ignored when lockedDesignSystem
   *  is set. */
  seedPalette?: { bg?: string; fg?: string; accent?: string; muted?: string; surface?: string };
  /**
   * W0+W1 — opt-in page-scope SVG post-effects. When set, a hidden <defs> of the named filters plus
   * the `.asa-fx-<name>` class CSS are injected into the starter skeleton, and the composer agent is
   * told the class convention (with the legibility + reduced-motion guards). Omit/empty → no effects
   * are offered and the skeleton stays byte-identical to the effect-free baseline.
   */
  filterPresets?: PageEffect[];
  /**
   * Award-craft pack — opt-in interaction-craft (kinetic type, magnetic cursor, scroll reveals,
   * smooth-scroll, marquee). When set, the skeleton carries the pack's CSS + one idempotent IIFE, and
   * the composer agent is taught the `.asa-<feature>` class conventions (with the reduced-motion +
   * keep-the-skeleton-script guards). Omit/empty → no craft is offered and the skeleton stays baseline.
   */
  craftFeatures?: CraftFeature[];
  /**
   * Freeze-warp — opt-in one-shot cinematic warp-in transition. When true, the skeleton carries the
   * ripple filter + `.asa-warp-in` settle CSS + the reveal IIFE, and the agent is told to add
   * `class="asa-warp-in"` to the hero/main for a lens-warp entrance. Reduced-motion-safe. Default false.
   */
  warpIn?: boolean;
  /**
   * The director-chosen cinematic hero FINISH (screen-fx). When set (and bench tools are available), the
   * prompt gains a <finishing_touch> block naming the exact preset so the agent applies it to the hero
   * via the already-registered add_screen_fx tool. No skeleton injection — it is agent-applied. Absent →
   * no finishing block (this identity takes no cinematic finish). */
  screenFx?: { preset: ScreenFxPreset; intensity: number };
}

export async function composeVibe(
  archetype: Archetype,
  prompt: string,
  productCtx: ProductContext,
  options: ComposeVibeOptions = {},
): Promise<Vibe> {
  const id = uuidv4();
  const scratchRoot = options.scratchRoot ?? SCRATCH_ROOT;
  const outDir = options.outputDir ?? OUTPUT_DIR;

  const scratchDir = resolve(scratchRoot, id);
  const scratchFile = resolve(scratchDir, VIBE_SCRATCH_FILENAME);

  // Identity authoring — the model riffs a distinct take on the archetype (palette / face /
  // techniques / voice) BEFORE the lock. Fail-open: null → the canonical archetype, exactly as
  // before. Skipped for pages within a committed system (the identity is already locked) — and an
  // explicit batch style-seed palette outranks the authored one (the user pinned a reference).
  const authoredTake = options.lockedDesignSystem
    ? null
    : await authorIdentity(archetype, prompt, {
        ...(options.costMeter ? { meter: options.costMeter } : {}),
      });
  const identity = authoredTake ? mergeAuthoredIdentity(archetype, authoredTake) : archetype;

  // Resolve the identity into the vibe's LOCKED design system (the click-in identity contract,
  // deterministic + cheap). Its tokens drive both the page CSS (via :root vars) and every bench
  // asset (via projections), so the whole vibe is one coherent identity. For a page added to an
  // already-committed system (Phase 3), reuse THAT system's design instead of resolving a new one.
  const designSystem =
    options.lockedDesignSystem ??
    resolveDesignSystem(identity, {
      id,
      prompt,
      ...(options.variantSeed !== undefined ? { variantSeed: options.variantSeed } : {}),
      ...(options.paletteVariant !== undefined ? { paletteVariant: options.paletteVariant } : {}),
      // Authored layout pick OUTRANKS the fan-out index (like seedPalette outranks paletteVariant).
      ...(authoredTake?.layoutVariant !== undefined
        ? { layoutVariant: authoredTake.layoutVariant }
        : options.layoutVariant !== undefined
          ? { layoutVariant: options.layoutVariant }
          : {}),
      ...(options.seedPalette
        ? { palette: options.seedPalette }
        : authoredTake?.palette
          ? { palette: authoredTake.palette }
          : {}),
    });
  if (authoredTake && !options.lockedDesignSystem) {
    // Post-resolve identity patches: the authored display face wins over the perturb sibling swap,
    // and the authored voice/anti-patterns ride the DesignSystem (V6 fields → design.md + composer).
    if (authoredTake.displayFace) {
      const fam = designSystem.tokens.typography.displayFamily;
      designSystem.tokens.typography.displayFamily = {
        ...fam,
        family: [authoredTake.displayFace, ...fam.family.slice(1)],
      };
    }
    if (authoredTake.voice) designSystem.voice = authoredTake.voice;
    if (authoredTake.antiPatterns) designSystem.antiPatterns = authoredTake.antiPatterns;
  }
  const binding = options.lockedDesignSystem !== undefined;
  // V6: overlay the product playbook (implied primitives/assets + section workflow) onto the identity for
  // the PROMPT only — the design system above is untouched. Default (no product-type) →
  // playbookOf(archetype), so the effective archetype is field-identical to the (authored) identity.
  // The playbook overlays from the RAW archetype (product axis); the authored take supplies the
  // aesthetic fields (name/techniques) the prompt-assembler reads.
  const effectiveArchetype: Archetype = { ...identity, ...resolvePlaybook(archetype, options.playbookProductType) };
  // W0+W1: build the opt-in page-effect registry (empty when no presets → skeleton stays baseline).
  const filterRegistry = buildPageFilterRegistry(options.filterPresets ?? []);
  // Award-craft pack: opt-in interaction-craft (empty when no features → skeleton stays baseline).
  const craftPack = buildCraftPack(options.craftFeatures ?? []);
  // Freeze-warp: opt-in one-shot warp-in transition (empty when off → skeleton stays baseline).
  const freezeWarp = buildFreezeWarp(options.warpIn ?? false);
  // One injection bundle: all defs → top of <body>, all css → <style>, all js → before </body>.
  const skeleton = starterSkeleton(toCssVars(designSystem, { selector: ":root" }), {
    defs: [filterRegistry.defs, freezeWarp.defs].filter(Boolean).join("\n"),
    css: [filterRegistry.css, craftPack.css, freezeWarp.css].filter(Boolean).join("\n"),
    js: [craftPack.js, freezeWarp.js].filter(Boolean).join("\n"),
  });

  await mkdir(scratchDir, { recursive: true });
  await writeFile(scratchFile, skeleton, "utf8");

  // Bench subagents (Picasso illustration / Scopper cinemagraph / ascii motion) the composer can call
  // to embed real, on-thesis assets inline. They write fragments into this registry under short ids and
  // hand back a placeholder; we expand the placeholders after the loop (keeps the agent's edits tiny).
  const assetRegistry = new Map<string, Promise<string>>();
  // Parallel to assetRegistry (fragments): the reprojectable AssetSource specs the composer used, so the
  // vibe can persist them (Phase 1) → designs.assets. Populated by the bench tools; harvested post-loop.
  const assetSpecs = new Map<string, Promise<PersistedVibeAsset | null>>();
  const benchTools = FANOUT_BENCH_TOOLS
    ? createBenchTools({
        designSystem,
        registry: assetRegistry,
        assetSpecs,
        benchClient: createInProcessBenchClient(),
        scopperClient: createInProcessScopperClient(),
        ...(options.jobBudget ? { jobBudget: options.jobBudget } : {}),
        ...(options.illustrationPool ? { illustrationPool: options.illustrationPool } : {}),
      })
    : [];

  const systemPrompt = assembleArchetypeSystemPrompt(
    effectiveArchetype,
    productCtx,
    options.fitReasoning,
    designSystem,
    {
      binding,
      benchTools: benchTools.length > 0,
      ...(options.brandLogoUrl ? { brandLogoUrl: options.brandLogoUrl } : {}),
      ...(filterRegistry.effects.length > 0 ? { pageEffects: filterRegistry.effects } : {}),
      ...(craftPack.features.length > 0 ? { craftFeatures: craftPack.features } : {}),
      ...(options.warpIn ? { warpIn: true } : {}),
      ...(options.screenFx ? { screenFx: options.screenFx } : {}),
    },
  );
  const userPrompt = assembleArchetypeUserPrompt(prompt, effectiveArchetype);
  const model = getAsaModel("generation");
  const explicitApiKey = getAsaApiKey("generation");

  const { tools } = buildVibeToolkit(scratchDir, {
    ...(options.brandLogoUrl ? { brandLogoUrl: options.brandLogoUrl } : {}),
    extraTools: benchTools,
  });

  let hasSuccessfulEdit = false;
  type ToolAwareStreamOptions = SimpleStreamOptions & { toolChoice?: "required" };
  const agent = new Agent({
    initialState: { systemPrompt, model, tools, thinkingLevel: "off" },
    ...(explicitApiKey ? { getApiKey: () => explicitApiKey } : {}),
    toolExecution: "sequential",
    // A composition cannot succeed without mutating its scratch file. Require tool use until the first
    // successful edit, then return to the provider's normal auto mode so it can finish naturally.
    // Earendil's OpenAI/Anthropic adapters both forward `required`; the compat type currently omits it.
    streamFn: (requestModel, context, options) => {
      const next: ToolAwareStreamOptions = {
        ...options,
        ...(!hasSuccessfulEdit ? { toolChoice: "required" as const } : {}),
      };
      return streamSimple(requestModel, context, next);
    },
  });

  // Reasoning models occasionally finish a turn without calling a tool (DeepInfra's Qwen3.5 can
  // spend the whole response in reasoning_content and return an empty visible answer). The modern
  // Pi loop supports queued follow-ups, so recover in the same transcript instead of accepting a
  // no-op as a completed composition. File state is the source of truth: once any edit has landed,
  // a final text-only "done" turn is legitimate. Keep retries bounded to avoid a runaway agent.
  let noProgressRecoveries = 0;
  const maxNoProgressRecoveries = 2;
  agent.subscribe(async (event) => {
    if (event.type === "tool_execution_end" && event.toolName === "edit" && !event.isError) {
      hasSuccessfulEdit = true;
      return;
    }
    if (event.type !== "turn_end" || event.toolResults.length > 0) return;
    const current = (await readFile(scratchFile, "utf8")).trim();
    if (current !== skeleton.trim() || noProgressRecoveries >= maxNoProgressRecoveries) return;

    noProgressRecoveries++;
    agent.followUp({
      role: "user",
      content:
        "No file edit was made. Stop planning and call the edit tool now. Make one concrete, valid edit to index.html before doing anything else; do not answer with prose.",
      timestamp: Date.now(),
    });
  });

  await agent.prompt(userPrompt);

  // Meter the composition agent's whole transcript (every assistant turn = one billed call). This is
  // the dominant per-job cost — the pipeline sums it across the fan-out into one $/generation figure.
  options.costMeter?.recordMessages("generation", model.id, agent.state.messages);

  // Final HTML is whatever the agent left on disk, with bench-asset placeholders expanded inline.
  const html = await inlineAssets((await readFile(scratchFile, "utf8")).trim(), assetRegistry);
  // Harvest the reprojectable specs for the assets whose placeholder actually landed (same filter as
  // inlineAssets) — these persist to designs.assets so the workbench can re-theme them after click-in.
  const usedAssets = await collectAssetSpecs(html, assetSpecs);

  if (!html || html === skeleton.trim()) {
    throw new Error(
      `composeVibe(${archetype.id}): agent returned without modifying the scratch file`,
    );
  }

  const looksLikeHtml =
    html.toLowerCase().startsWith("<!doctype") ||
    html.toLowerCase().startsWith("<html");
  if (!looksLikeHtml) {
    console.warn(
      `[asa] composeVibe(${archetype.id}): HTML doesn't start with DOCTYPE — may render incorrectly`,
    );
  }

  const filename = `${archetype.id}-${slugify(prompt)}-${id.slice(0, 8)}.html`;
  const filepath = resolve(outDir, filename);

  await mkdir(outDir, { recursive: true });
  // Safari-compat: stamp a static fallback before every color-mix()/backdrop-filter the page emits, so
  // older Safari (which drops color-mix in oklab → collapses the palette) still renders. The live
  // color-mix + var() are kept, so the workbench runtime-var re-theme is untouched. No-op if nothing matches.
  const deliveredHtml = finalizeDesignHtml(html, designSystem);
  // Persist the INLINED html (bench-asset fragments expanded) — not the scratch file (placeholders).
  await writeFile(filepath, deliveredHtml, "utf8");

  const primitiveBundle = detectPrimitives(html);

  return {
    id,
    archetypeId: archetype.id,
    html: deliveredHtml,
    filepath,
    primitiveBundle,
    prompt,
    designSystem,
    ...(usedAssets.length > 0 ? { assets: usedAssets } : {}),
    ...(options.fitReasoning ? { fitReasoning: options.fitReasoning } : {}),
  };
}

// ─── Template mode — the deterministic ($0, or one cheap copy call) fast path ─────────────────────

/** Options for composeTemplateVibe. Mirrors the identity-relevant subset of ComposeVibeOptions so a
 *  template vibe resolves the SAME design system (palette family + seed) as an agent vibe would. */
export interface ComposeTemplateVibeOptions {
  variantSeed?: number;
  paletteVariant?: number;
  /** Which curated skeleton VARIANT of the stance's layout grammar to resolve onto ds.layout. The $0
   *  lanes never call the identity author, so this fan-out index is the sole driver of skeleton variety
   *  here (rotates like paletteVariant). */
  layoutVariant?: number;
  seedPalette?: { bg?: string; fg?: string; accent?: string; muted?: string; surface?: string };
  /** Compose within a committed system (Phase 3) — use this exact identity instead of resolving one. */
  lockedDesignSystem?: DesignSystem;
  /** Which skeleton of the stance's family to render (rotates like paletteVariant). */
  templateVariant?: number;
  /**
   * Use the COMPOSITE template — bind the design-as-code asset templates (logo mark + hero motif) onto
   * the layout for a fully code-native design (no stock photo, no LLM). Defaults to the
   * ASA_TEMPLATE_COMPOSITE env flag; a plain layout render (Picsum hero) otherwise.
   */
  composite?: boolean;
  fitReasoning?: string;
  outputDir?: string;
  /** Per-job cost meter — records the copy pass when ASA_TEMPLATE_COPY_LLM is on (else nothing). */
  costMeter?: JobCostMeter;
}

/**
 * Compose one vibe from a deterministic layout TEMPLATE instead of the agent loop. Resolves the same
 * identity (so it re-themes and reads as a sibling of agent vibes), fills the copy slots — deterministic
 * by default, one cheap call when ASA_TEMPLATE_COPY_LLM=true — and renders a standalone page. Returns the
 * SAME Vibe shape as composeVibe so the fan-out persists/emits it unchanged. No bench, no logo job: this
 * is the cheap end of the spectrum (see docs/AGENT_ARCHITECTURE.md redesign levers).
 */
export async function composeTemplateVibe(
  archetype: Archetype,
  prompt: string,
  options: ComposeTemplateVibeOptions = {},
): Promise<Vibe> {
  const id = uuidv4();
  const outDir = options.outputDir ?? OUTPUT_DIR;

  const designSystem =
    options.lockedDesignSystem ??
    resolveDesignSystem(archetype, {
      id,
      prompt,
      ...(options.variantSeed !== undefined ? { variantSeed: options.variantSeed } : {}),
      ...(options.paletteVariant !== undefined ? { paletteVariant: options.paletteVariant } : {}),
      ...(options.layoutVariant !== undefined ? { layoutVariant: options.layoutVariant } : {}),
      ...(options.seedPalette ? { palette: options.seedPalette } : {}),
    });

  // Deterministic copy by default ($0); one cheap call when enabled (falls back to derived on failure).
  let content = deriveTemplateContent(prompt, designSystem);
  if (templateCopyLlmEnabled()) {
    const filled = await generateTemplateCopy(prompt, designSystem, archetype, options.costMeter);
    content = { ...content, ...filled };
  }

  // Composite = bind the templated logo mark + hero motif onto the layout (fully code-native, no photo).
  const useComposite = options.composite ?? process.env["ASA_TEMPLATE_COMPOSITE"] === "true";
  const renderOpts = {
    ...(options.templateVariant !== undefined ? { templateVariant: options.templateVariant } : {}),
    content,
  };
  const { html } = useComposite
    ? renderCompositePage(designSystem, archetype.layoutStance, renderOpts)
    : renderTemplatePage(designSystem, archetype.layoutStance, renderOpts);

  // Safari-compat: same fallback stamp as the agent path (older Safari drops color-mix in oklab).
  const deliveredHtml = finalizeDesignHtml(html, designSystem);

  const filename = `${archetype.id}-tpl-${slugify(prompt)}-${id.slice(0, 8)}.html`;
  const filepath = resolve(outDir, filename);
  await mkdir(outDir, { recursive: true });
  await writeFile(filepath, deliveredHtml, "utf8");

  return {
    id,
    archetypeId: archetype.id,
    html: deliveredHtml,
    filepath,
    primitiveBundle: detectPrimitives(html),
    prompt,
    designSystem,
    ...(options.fitReasoning ? { fitReasoning: options.fitReasoning } : {}),
  };
}

/**
 * Compose one vibe from a deterministic UI TEMPLATE (shell × region, src/core/templates/ui) — the
 * ui-intent fan-out's fast path. Resolves the same identity as an agent vibe (palette family +
 * divergence seed, so it re-themes and reads as a sibling), rotates through the shell×region combos
 * by seed, and derives domain-aware content from the prompt ($0, no LLM). Returns the SAME Vibe
 * shape as composeVibe so the fan-out persists/emits it unchanged.
 */
export async function composeUiTemplateVibe(
  archetype: Archetype,
  prompt: string,
  options: ComposeTemplateVibeOptions = {},
): Promise<Vibe> {
  const id = uuidv4();
  const outDir = options.outputDir ?? OUTPUT_DIR;

  const designSystem =
    options.lockedDesignSystem ??
    resolveDesignSystem(archetype, {
      id,
      prompt,
      ...(options.variantSeed !== undefined ? { variantSeed: options.variantSeed } : {}),
      ...(options.paletteVariant !== undefined ? { paletteVariant: options.paletteVariant } : {}),
      ...(options.layoutVariant !== undefined ? { layoutVariant: options.layoutVariant } : {}),
      ...(options.seedPalette ? { palette: options.seedPalette } : {}),
    });

  // Rotate the shell×region combo deterministically: templateVariant walks the feed, variantSeed
  // walks the run — the same prompt re-run lands on a different surface, an append never repeats.
  const combos = uiTemplateCombos();
  const comboIndex =
    (((options.templateVariant ?? 0) + (options.variantSeed ?? 0)) % combos.length + combos.length) % combos.length;
  const combo = combos[comboIndex]!;

  const { html, shellId, regionId } = renderUIPage(designSystem, {
    ...combo,
    prompt,
    ...(designSystem.layout ? { structure: designSystem.layout } : {}),
  });
  const deliveredHtml = finalizeDesignHtml(html, designSystem);

  const filename = `${archetype.id}-ui-${slugify(prompt)}-${id.slice(0, 8)}.html`;
  const filepath = resolve(outDir, filename);
  await mkdir(outDir, { recursive: true });
  await writeFile(filepath, deliveredHtml, "utf8");

  const uiNote = `Deterministic UI surface — ${shellId} × ${regionId} on the ${archetype.name} identity.`;
  return {
    id,
    archetypeId: archetype.id,
    html: deliveredHtml,
    filepath,
    primitiveBundle: detectPrimitives(deliveredHtml),
    prompt,
    designSystem,
    fitReasoning: options.fitReasoning ? `${options.fitReasoning} ${uiNote}` : uiNote,
  };
}
