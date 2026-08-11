/**
 * The unified pre-minted asset catalog — every provider the study can reach, one manifest.
 *
 * Round 8 established the discipline: under plan-then-replay an asset is usable only if its id
 * exists at dump time, and evidence is honest only if the same bytes are reachable at packet time.
 * Three providers satisfy that discipline three different ways:
 *
 *   lumen        — the LumenShaders picture service: an LMN1 code IS the design, so the id is
 *                  pre-render by construction and pixels are minted only for bound assets.
 *   bench-local  — Davinci's Bench zero-API capabilities (creative-assets.ts): deterministic SVG
 *                  from the identity's palette with digest-stable ids; the renderable is small
 *                  enough to live in the manifest itself.
 *   pexels       — stock photography via the agent-toolkit image provider. Search results DRIFT,
 *                  so the dump resolves the search once, downloads the bytes beside the manifest,
 *                  and replay/packet never touch the network again. No key, no pexels assets —
 *                  the catalog degrades to the deterministic providers, never fails.
 *
 * The manifest is the single source of truth: dump writes it, replay registers exactly its assets,
 * packet materializes exactly what the authored document bound.
 */
import { createHash } from "node:crypto";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import type { DesignSystem } from "../design-system/types.js";
import type { DetailedImageProvider } from "../agent-toolkit/image-providers.js";
import type { AvailableAuthoringAsset } from "./authoring-session.js";
import type { IntentPlan } from "./intent.js";
import type { RenderableV7Asset } from "./renderer-preact.js";
import { createLocalCreativeAssetSurface } from "./creative-assets.js";
import { deriveLumenAssetPlan, SCRIM_ADVICE_PATTERN, scrimAdviceForLuminance, STRAND_MODES } from "./lumen-assets.js";
import { renderV7Css } from "./renderer-preact.js";
import { resolveRenderedPalette, type V7Palette } from "./register-palette.js";
import { measurePaletteCoherence, hexToRgb, srgbToLab, type V7Lab } from "./palette-coherence.js";
import { judgePlateQuality, measurePlateQuality, type PlateQualityMetrics } from "./plate-quality.js";
import { LUMEN_MODES, type LumenPictureService } from "../assets/lumen-picture-service.js";

export type V7PlannedAssetSource =
  | { provider: "lumen"; code: string; width: number; height: number }
  | { provider: "bench-local"; renderable: RenderableV7Asset }
  | { provider: "pexels"; url: string; query: string; file: string; width: number; height: number };

export interface V7PlannedAsset {
  asset: AvailableAuthoringAsset;
  source: V7PlannedAssetSource;
}

export interface V7AssetManifest {
  schemaVersion: 1;
  cellId: string;
  assets: V7PlannedAsset[];
}

/** Two brief-derived illustration subjects: the product itself and the audience's situation. */
function benchSubjects(intent: IntentPlan): string[] {
  return [intent.product, intent.audience].filter((value) => value.trim().length > 0).slice(0, 2);
}

/**
 * Stock queries come from the category, never the brand. Round 9's foundry author caught the flaw
 * from the description alone: intent.product is "Halyard", and Pexels obligingly returned sailing
 * rope. primaryGoal is the intent plan's own category sentence — strip its article and it reads as
 * the query a person would type.
 */
/**
 * Words that name the DELIVERABLE, not the subject. Round r3's fog editorial searched "Worker
 * interviews" and Pexels answered literally: bright daytime job-interview stock on a night-shift
 * documentary brief — both reviewers called that single substitution unshippable. The photos a
 * page needs depict what the publication is ABOUT, never the editorial format it ships in.
 */
const DELIVERABLE_WORDS = new Set([
  "a", "an", "and", "the", "with", "for", "one", "two", "three", "on", "of", "in",
  "interview", "interviews", "photo", "photos", "photograph", "photographs", "photography",
  "sequence", "series", "feature", "features", "profile", "profiles", "essay", "essays",
  "report", "reports", "article", "articles", "investigation", "issue", "contents", "story", "stories",
  "editorial", "magazine", "journal", "quarterly", "lead", "long-form", "documentary", "archival",
  "complete", "durable", "site", "publish", "published",
  // Offer vocabulary matches literally too: r4's "free pilot" fetched an airplane cockpit.
  "free", "pilot", "trial", "booking", "demo", "start",
]);

const subjectWords = (text: string): string[] =>
  text.replace(/[.,;:]+/g, " ").split(/\s+/)
    .filter((word) => word && !DELIVERABLE_WORDS.has(word.toLowerCase()));

export function stockPhotoQuery(intent: IntentPlan): string {
  const seen = new Set<string>();
  const subject = [...subjectWords(intent.primaryGoal), ...intent.facts.flatMap(subjectWords)]
    .filter((word) => !seen.has(word.toLowerCase()) && (seen.add(word.toLowerCase()), true));
  // An editorial's title is usually its subject ("Night Shift", "Harbour Quarterly"); a marketing
  // product name is a brand, and searching a brand returns junk or someone else's brand.
  const title = intent.pageKind === "editorial" ? subjectWords(intent.product).filter((word) => !seen.has(word.toLowerCase())) : [];
  const terms = [...subject, ...title];
  return (terms.length > 0 ? terms : intent.product.split(/\s+/)).slice(0, 8).join(" ");
}

/**
 * A plate is made from the colours the page RENDERS, not from the archetype's token defaults. Most
 * registers state their identity colours in the stylesheet, so reading the tokens alone produced
 * plates in a palette the page never shows — r6 failed an acid yellow-green slab on a navy page for
 * exactly this. See register-palette.ts for why the stylesheet is the source of truth here.
 *
 * The plan and the gate that checks the plan both resolve through here, so "the colours this plate
 * should be in" cannot come to mean two different things.
 */
function renderedPaletteOf(designSystem: DesignSystem, archetypeId: string, registerId?: string): V7Palette {
  return resolveRenderedPalette({
    css: renderV7Css(designSystem),
    tokens: {
      bg: designSystem.tokens.color.bg.hex,
      fg: designSystem.tokens.color.fg.hex,
      accent: designSystem.tokens.color.accent.hex,
      muted: designSystem.tokens.color.muted.hex,
      surface: designSystem.tokens.color.surface.hex,
    },
    archetypeId,
    ...(registerId ? { registerId } : {}),
  });
}

/**
 * The gate on the fix. `register-palette.ts` made plates come out in the page's own colours; this
 * refuses to hand the author one that did not. r6 shipped an acid yellow-green slab onto a navy
 * page and both reviewers of that cell failed it, and across r7b's board "an image whose colour
 * appears nowhere else" was the largest single defect — 13 of 16 labels. The property is measurable,
 * so it is measured rather than reviewed.
 *
 * Limits are calibrated against r7c's two arms, not chosen by taste: every plate cut from the token
 * palette scored a mean of 2.76-76.63 (median 9.27), every plate cut from the rendered palette
 * scored 0.91-3.19 with a foreign share of exactly 0 on all thirteen. The mean limit sits at roughly
 * twice the worst passing plate. Photography is never judged — a stock photograph has no obligation
 * to sit in the page's palette (measured at 10.48 on this board), and only a plate generated FROM
 * the palette can be held to it.
 */
export const V7_PLATE_PALETTE_LIMITS = { meanDistance: 6, foreignShare: 0.25 } as const;

export interface V7PlatePaletteFinding {
  assetId: string;
  meanDistance: number;
  foreignShare: number;
  evidence: string;
}

export async function auditLumenPlatePalette(options: {
  manifest: V7AssetManifest;
  designSystem: DesignSystem;
  archetypeId: string;
  registerId?: string | undefined;
  lumenService: () => LumenPictureService;
}): Promise<V7PlatePaletteFinding[]> {
  const palette = Object.values(renderedPaletteOf(options.designSystem, options.archetypeId, options.registerId));
  const findings: V7PlatePaletteFinding[] = [];
  for (const planned of options.manifest.assets) {
    if (planned.source.provider !== "lumen") continue;
    const pixels = await options.lumenService().samplePixels({ code: planned.source.code });
    const measured = measurePaletteCoherence(pixels, palette);
    if (measured.meanDistance <= V7_PLATE_PALETTE_LIMITS.meanDistance
      && measured.foreignShare <= V7_PLATE_PALETTE_LIMITS.foreignShare) continue;
    findings.push({
      assetId: planned.asset.id,
      meanDistance: measured.meanDistance,
      foreignShare: measured.foreignShare,
      evidence: `plate "${planned.asset.id}" sits ${measured.meanDistance.toFixed(1)} from anything ` +
        `[${palette.join(", ")}] can mix, with ${(measured.foreignShare * 100).toFixed(0)}% of its pixels foreign — ` +
        "it was not cut from the palette this page renders in",
    });
  }
  return findings;
}

/**
 * Plate quality, report-only — the human pass's "weak abstract asset", measured. See
 * plate-quality.ts for why the floors are first-principles rather than r13-calibrated (both arms
 * shared manifests, so the human's verdicts cannot separate plate-intrinsic weakness) and why this
 * audit must not throw: an uncalibrated floor that refuses is taste wearing a gate's clothes.
 * Findings ride the dump log and the board record so r13b can correlate metrics with fresh labels.
 */
export interface V7PlateQualityFinding {
  assetId: string;
  metrics: PlateQualityMetrics;
  evidence: string;
}

export async function auditLumenPlateQuality(options: {
  manifest: V7AssetManifest;
  designSystem: DesignSystem;
  archetypeId: string;
  registerId?: string | undefined;
  lumenService: () => LumenPictureService;
}): Promise<V7PlateQualityFinding[]> {
  const palette = renderedPaletteOf(options.designSystem, options.archetypeId, options.registerId);
  const findings: V7PlateQualityFinding[] = [];
  for (const planned of options.manifest.assets) {
    if (planned.source.provider !== "lumen") continue;
    const decoded = JSON.parse(Buffer.from(planned.source.code.slice("LMN1.".length).replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8")) as unknown[];
    const mode = LUMEN_MODES[decoded[1] as number]!;
    const pixels = await options.lumenService().samplePixels({ code: planned.source.code, width: 96, height: 54 });
    const metrics = measurePlateQuality(pixels, 96, 54, {
      inks: [palette.fg, palette.muted, palette.accent, palette.surface],
      bg: palette.bg,
    });
    const verdict = judgePlateQuality(metrics, STRAND_MODES.has(mode) ? "strand" : "fill");
    if (!verdict.weak) continue;
    findings.push({ assetId: planned.asset.id, metrics, evidence: `plate "${planned.asset.id}" (${mode}): ${verdict.evidence}` });
  }
  return findings;
}

/**
 * Board-level plate variety — the only audit that can see what the human saw: "asset and color
 * reuse make it similar to previous designs" is a claim about the BOARD, and every other audit is
 * per-cell. Two tiers with different consequences, both decode-based and deterministic:
 * `duplicates` (two different-register cells whose lead plates share mode AND ink order — always a
 * defect, the harness throws on it) and `similar` (cells whose full ink palettes sit within a
 * small Lab distance, or a board on a single mode — reported, because sibling registers may
 * legitimately share a family material; the board reviewer decides).
 */
export interface V7PlateVarietyReport {
  duplicates: { cells: [string, string]; evidence: string }[];
  similar: { cells: [string, string]; meanInkDistance: number; evidence: string }[];
  singleMode?: string;
}

export const V7_PLATE_VARIETY_LIMITS = {
  /** Mean pairwise Lab distance between two cells' five-ink sets under which they read as one
   *  palette. Measured against the r13 board (the one a human flagged for "asset and color
   *  reuse"): mercury/parallax/fog cross-register pairs measure 6.3-9.3 — the family-wide palette
   *  convergence the human saw — while chrome-foundry's rotated orange palette stands clear above
   *  12 against every other register. The floor sits between those two populations. */
  meanInkDistance: 12,
} as const;

export function auditPlateVariety(
  manifests: readonly { cellId: string; registerId?: string; assets: readonly V7PlannedAsset[] }[],
): V7PlateVarietyReport {
  const decode = (code: string): unknown[] =>
    JSON.parse(Buffer.from(code.slice("LMN1.".length).replace(/-/g, "+").replace(/_/g, "/"), "base64").toString("utf8")) as unknown[];
  const leads = manifests.flatMap((manifest) => {
    const lead = manifest.assets.find((planned) => planned.source.provider === "lumen" && planned.asset.id === "asset_lumen_field");
    if (!lead || lead.source.provider !== "lumen") return [];
    const decoded = decode(lead.source.code);
    return [{
      cellId: manifest.cellId,
      registerId: manifest.registerId,
      mode: decoded[1] as number,
      inks: decoded.slice(3, 8) as string[],
    }];
  });
  const report: V7PlateVarietyReport = { duplicates: [], similar: [] };
  const labOf = (hex: string): V7Lab | undefined => {
    const rgb = hexToRgb(`#${hex.replace(/^#/, "")}`);
    return rgb ? srgbToLab(rgb[0], rgb[1], rgb[2]) : undefined;
  };
  for (let a = 0; a < leads.length; a += 1) {
    for (let b = a + 1; b < leads.length; b += 1) {
      const left = leads[a]!;
      const right = leads[b]!;
      const sameRegister = left.registerId !== undefined && left.registerId === right.registerId;
      if (!sameRegister && left.mode === right.mode && left.inks.join("|") === right.inks.join("|")) {
        report.duplicates.push({
          cells: [left.cellId, right.cellId],
          evidence: `${left.cellId} and ${right.cellId} lead with byte-identical material (same mode, same ink order) across different registers`,
        });
        continue;
      }
      const pairs = left.inks.map((ink, index) => [labOf(ink), labOf(right.inks[index] ?? "")] as const)
        .filter((pair): pair is [V7Lab, V7Lab] => Boolean(pair[0] && pair[1]));
      if (pairs.length === 0) continue;
      const mean = pairs.reduce((sum, [x, y]) => sum + Math.hypot(x[0] - y[0], x[1] - y[1], x[2] - y[2]), 0) / pairs.length;
      if (!sameRegister && mean < V7_PLATE_VARIETY_LIMITS.meanInkDistance) {
        report.similar.push({
          cells: [left.cellId, right.cellId],
          meanInkDistance: mean,
          evidence: `${left.cellId} and ${right.cellId} cut plates from palettes ${mean.toFixed(1)} Lab apart — a reviewer reads them as one`,
        });
      }
    }
  }
  const modes = new Set(leads.map((lead) => lead.mode));
  if (leads.length >= 3 && modes.size === 1) {
    report.singleMode = `all ${leads.length} cells lead with one shader mode — the board reads as one material`;
  }
  return report;
}

/**
 * The zero-API catalog: identical output at dump, replay, and packet by construction, so it needs
 * no persistence to be trustworthy — it is persisted anyway, because one manifest beats two rules.
 */
export async function deriveDeterministicAssets(options: {
  cellId: string;
  archetypeId: string;
  registerId?: string;
  designSystem: DesignSystem;
  intent: IntentPlan;
  /**
   * The bench illustrations are the provider-free degrade path: they guarantee a gallery can always
   * be filled when nothing else exists. On authored boards they are a liability — r4's foundry
   * editorial captioned the generator's abstract geometry as "reading-room bench seating studies"
   * and both reviewers called the image/caption contradiction a shipping blocker. Harnesses with
   * richer providers (lumen + stock photography) opt out.
   */
  includeBenchIllustrations?: boolean;
}): Promise<V7PlannedAsset[]> {
  const rendered = renderedPaletteOf(options.designSystem, options.archetypeId, options.registerId);
  const planned: V7PlannedAsset[] = deriveLumenAssetPlan({
    cellId: options.cellId,
    archetypeId: options.archetypeId,
    pageKind: options.intent.pageKind,
    ...(options.registerId ? { registerId: options.registerId } : {}),
    palette: {
      bg: { hex: rendered.bg },
      fg: { hex: rendered.fg },
      accent: { hex: rendered.accent },
      muted: { hex: rendered.muted },
      surface: { hex: rendered.surface },
    },
  }).map((plan) => ({
    asset: plan.asset,
    source: { provider: "lumen", code: plan.code, width: plan.width, height: plan.height },
  }));
  if (options.includeBenchIllustrations === false) return planned;
  const surface = createLocalCreativeAssetSurface(options.designSystem);
  for (const subject of benchSubjects(options.intent)) {
    const registered = await surface.generator.generate({ capability: "generate_illustration", subject, alt: subject });
    // The generator's return is the bounded author view; the surface holds the full renderable.
    const generated = surface.assets.find((candidate) => candidate.id === registered.id)!;
    // One generated object, two honest projections: the bounded author view and the renderable.
    planned.push({
      asset: {
        id: generated.id,
        kind: generated.kind,
        // Round 9's board judged one of these in a hero: "flat clip-art". Diagram grade is what the
        // generator actually produces, so diagram grade is what the description claims.
        description: `${generated.description} — flat geometric bench illustration, diagram grade: ` +
          "suited to supporting and evidence sections, not hero media.",
        altRequired: generated.altRequired,
        ...(generated.lifecycle !== undefined ? { lifecycle: generated.lifecycle } : {}),
        ...(generated.semantics !== undefined ? { semantics: generated.semantics } : {}),
      },
      source: {
        provider: "bench-local",
        renderable: {
          id: generated.id,
          kind: generated.kind,
          src: generated.src,
          ...(generated.mimeType !== undefined ? { mimeType: generated.mimeType } : {}),
          ...(generated.width !== undefined ? { width: generated.width } : {}),
          ...(generated.height !== undefined ? { height: generated.height } : {}),
          ...(generated.lifecycle !== undefined ? { lifecycle: generated.lifecycle } : {}),
          ...(generated.semantics !== undefined ? { semantics: generated.semantics } : {}),
          ...(generated.provenance !== undefined ? { provenance: generated.provenance } : {}),
        },
      },
    });
  }
  return planned;
}

/**
 * Resolve stock photography once, at dump. Queries come from the intent plan, bytes land beside the
 * manifest, and a missing provider or a failed search shrinks the catalog instead of failing the
 * dump — photography is an option the author may take, never a dependency.
 */
export async function fetchPexelsAssets(options: {
  provider: DetailedImageProvider;
  intent: IntentPlan;
  assetsDir: string;
  count?: number;
  width?: number;
  height?: number;
}): Promise<V7PlannedAsset[]> {
  // Provenance is a claim the page makes to its visitors. This function describes its results as
  // stock photography, so it refuses any provider that is not actually Pexels — the first live dump
  // ran under ASA_IMAGE_PROVIDER=fal and labeled an AI-generated building (garbled pediment text and
  // all) as a photograph, which is exactly the lie the guard exists to make impossible.
  if (options.provider.name !== "pexels") {
    throw new Error(`fetchPexelsAssets requires the pexels provider; received "${options.provider.name}".`);
  }
  const width = options.width ?? 1280;
  const height = options.height ?? 720;
  const query = stockPhotoQuery(options.intent);
  let photos: Awaited<ReturnType<DetailedImageProvider["searchDetailed"]>> = [];
  try {
    photos = await options.provider.searchDetailed(query, width, height, options.count ?? 2);
  } catch {
    return [];
  }
  const planned: V7PlannedAsset[] = [];
  await mkdir(options.assetsDir, { recursive: true });
  for (const { url, alt, photographer } of photos) {
    try {
      const response = await fetch(url);
      if (!response.ok) continue;
      const bytes = Buffer.from(await response.arrayBuffer());
      if (bytes.length < 1_000 || bytes.length > 1_000_000) continue; // respect the renderer's data-URI budget
      const id = `asset_photo_${createHash("sha256").update(url).digest("hex").slice(0, 8)}`;
      const file = `${id}.jpg`;
      await writeFile(join(options.assetsDir, file), bytes);
      planned.push({
        asset: {
          id,
          kind: "image",
          // The photo's own alt is the only honest basis for binding an image sight-unseen.
          description: `Stock photograph (Pexels${photographer ? `, by ${photographer}` : ""}): ${alt || `matching "${query}"`}. ` +
            "Licensed for use; describe only what this states — never invent what the photo shows.",
          altRequired: true,
          lifecycle: "ready",
          semantics: { visualMode: "photographic", role: "evidence" },
        },
        source: { provider: "pexels", url, query, file, width, height },
      });
    } catch {
      // One unreachable photo never blocks the catalog.
    }
  }
  return planned;
}

/**
 * Replace each lumen plan's estimated brightness sentence with one measured from the plate's real
 * pixels. Palette heuristics cannot see the shader's own shading — a silk plate over pale inks still
 * renders mostly dark — and the whole point of the sentence is that blind authors choose scrims by
 * it. Deterministic: the code fully determines the pixels. Callers that cannot afford a browser
 * simply skip this; the heuristic sentence remains.
 */
export async function annotateLumenPlateLuminance(
  manifest: V7AssetManifest,
  lumenService: () => LumenPictureService,
): Promise<void> {
  for (const planned of manifest.assets) {
    if (planned.source.provider !== "lumen") continue;
    const measured = await lumenService().measureLuminance({ code: planned.source.code });
    planned.asset.description = planned.asset.description.replace(SCRIM_ADVICE_PATTERN, scrimAdviceForLuminance(measured));
  }
}

export async function writeV7AssetManifest(directory: string, manifest: V7AssetManifest): Promise<void> {
  await writeFile(join(directory, "asset-manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
}

export async function readV7AssetManifest(directory: string): Promise<V7AssetManifest | undefined> {
  try {
    const parsed = JSON.parse(await readFile(join(directory, "asset-manifest.json"), "utf8")) as V7AssetManifest;
    return parsed.schemaVersion === 1 && Array.isArray(parsed.assets) ? parsed : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Pixels for exactly the ids the authored document bound. Lumen renders through the shared service,
 * bench-local ships its manifest-resident renderable, pexels reads the bytes the dump captured.
 */
export async function materializeBoundAssets(options: {
  manifest: V7AssetManifest;
  boundIds: ReadonlySet<string>;
  assetsDir: string;
  lumenService: () => LumenPictureService;
}): Promise<RenderableV7Asset[]> {
  const renderable: RenderableV7Asset[] = [];
  for (const planned of options.manifest.assets) {
    if (!options.boundIds.has(planned.asset.id)) continue;
    const source = planned.source;
    if (source.provider === "lumen") {
      const webp = await options.lumenService().render({ code: source.code, width: source.width, height: source.height });
      renderable.push({
        id: planned.asset.id,
        kind: "image",
        src: `data:image/webp;base64,${webp.toString("base64")}`,
        mimeType: "image/webp",
        width: source.width,
        height: source.height,
        lifecycle: "ready",
        // The renderer needs to know this is a crop-safe material plate, not a diagram: registers
        // whose media recipe says contain (right for diagrams) letterbox these into dark gutters.
        provenance: {
          origin: "lumen",
          sourceDigest: `sha256:${createHash("sha256").update(source.code).digest("hex")}`,
        },
      });
    } else if (source.provider === "bench-local") {
      renderable.push(source.renderable);
    } else {
      const bytes = await readFile(join(options.assetsDir, source.file));
      renderable.push({
        id: planned.asset.id,
        kind: "image",
        src: `data:image/jpeg;base64,${bytes.toString("base64")}`,
        mimeType: "image/jpeg",
        width: source.width,
        height: source.height,
        lifecycle: "ready",
        ...(planned.asset.semantics !== undefined ? { semantics: planned.asset.semantics } : {}),
        provenance: {
          origin: "pexels",
          sourceDigest: `sha256:${createHash("sha256").update(bytes).digest("hex")}`,
          sourceUrl: source.url,
        },
      });
    }
  }
  return renderable;
}
