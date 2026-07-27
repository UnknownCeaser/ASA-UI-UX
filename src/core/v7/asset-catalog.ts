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
import { deriveLumenAssetPlan } from "./lumen-assets.js";
import type { LumenPictureService } from "../assets/lumen-picture-service.js";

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
export function stockPhotoQuery(intent: IntentPlan): string {
  const category = intent.primaryGoal.replace(/^(?:an?|the)\s+/i, "").replace(/[.]+$/, "").trim();
  return (category || intent.product).split(/\s+/).slice(0, 8).join(" ");
}

/**
 * The zero-API catalog: identical output at dump, replay, and packet by construction, so it needs
 * no persistence to be trustworthy — it is persisted anyway, because one manifest beats two rules.
 */
export async function deriveDeterministicAssets(options: {
  cellId: string;
  archetypeId: string;
  designSystem: DesignSystem;
  intent: IntentPlan;
}): Promise<V7PlannedAsset[]> {
  const planned: V7PlannedAsset[] = deriveLumenAssetPlan({
    cellId: options.cellId,
    archetypeId: options.archetypeId,
    palette: options.designSystem.tokens.color,
  }).map((plan) => ({
    asset: plan.asset,
    source: { provider: "lumen", code: plan.code, width: plan.width, height: plan.height },
  }));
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
