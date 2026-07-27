/**
 * Subagent authoring harness — plan-then-replay.
 *
 * Every calibration board in this repo judges SEED-authored pages: `v7-local-smoke.ts` calls
 * `createPageSeedDocument` directly and no model ever touches the document. So the standing evidence
 * measures the substrate's ceiling, not the product's. This harness puts a model in the loop without
 * a provider, by splitting authoring into two phases across the injectable `runAgent` seam:
 *
 *   --phase=dump    writes the REAL systemPrompt, userTurn, and tool schemas for each cell, plus the
 *                   seed document the agent would be editing. A subagent reads only its own dump.
 *   --phase=replay  reads a subagent's tool-call plan and executes it through the REAL authoring
 *                   session, so every op hits its real validator and the real compiler.
 *
 * Governance is unchanged: the tools run normally, invalid ops are refused and reported, and the
 * rendered gates still judge the result. The model supplies decisions, never implementation.
 *
 * Fidelity caveat worth keeping in view: the production loop lets the agent see each tool result and
 * adapt, while a replayed plan is fixed in advance. That understates agent performance, so a positive
 * result here is strong and a null result is weak.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join, resolve } from "node:path";
import { getArchetype } from "../src/core/archetypes/index.js";
import { resolveDesignSystem } from "../src/core/design-system/index.js";
import { authorPageDocument, type AuthoringRunResult } from "../src/core/v7/authoring-session.js";
import { compilePageDocument } from "../src/core/v7/compiler.js";
import { createFallbackIntentPlan } from "../src/core/v7/intent.js";
import { renderCompiledPage } from "../src/core/v7/renderer-preact.js";
import { ARCHETYPE_PROFILES } from "../src/core/v7/profiles.js";
import { computeV7VisualDigest, orderedV7ReviewEvidencePaths } from "../src/core/v7/review-evidence.js";
import { captureVisualCandidatesOffline, type V7VisualCandidate } from "../src/core/v7/visual-evidence.js";
import { createV7BlindedAssignment, type V7ReviewEvidenceView, type V7StudyItem } from "../src/core/v7/calibration-study.js";
import { createHash } from "node:crypto";
import { deriveDeterministicAssets, fetchPexelsAssets, materializeBoundAssets, readV7AssetManifest, writeV7AssetManifest, type V7AssetManifest } from "../src/core/v7/asset-catalog.js";
import { pexelsDetailedProvider } from "../src/core/agent-toolkit/image-providers.js";
import { LumenPictureService } from "../src/core/assets/lumen-picture-service.js";
import type { RenderableV7Asset } from "../src/core/v7/renderer-preact.js";

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((value) => value.startsWith(prefix))?.slice(prefix.length);
}

const phase = option("phase") ?? "dump";
const archetypeId = option("archetype") ?? "dimensional-chrome";
const root = resolve(option("output") ?? `output/v7-subagent-authoring-${archetypeId}`);

/** The same two briefs every prior board used, so this is comparable to the v4 seed board. */
const PROMPTS = {
  marketing: "Create a marketing site for Trace North, an observability platform that helps engineering teams understand distributed systems, compare incidents, and start a technical trial.",
  editorial: "Publish an editorial magazine for Common Field with issue contents, durable public-life reports, and a complete lead article.",
} as const;

/**
 * Per-cell brief overrides, read from a JSON map of cellId → prompt.
 *
 * Every board so far has run one brief across four registers, so "the pages look alike" has never been
 * separable from "the pages are for the same product". Round 6 sharpened the question: given freedom to
 * choose the section sequence, four independent authors picked the SAME new one. That is either the
 * engine still constraining them or models reaching for the same page. Varying the brief while holding
 * the engine fixed is the cheap way to tell.
 */
const briefOverrides: Record<string, string> = await (async () => {
  const file = option("briefs-file");
  if (!file) return {};
  return JSON.parse(await readFile(resolve(file), "utf8")) as Record<string, string>;
})();
const briefFor = (cell: { cellId: string; pageKind: "marketing" | "editorial" }): string =>
  briefOverrides[cell.cellId] ?? PROMPTS[cell.pageKind];

const profile = ARCHETYPE_PROFILES.find((candidate) => candidate.archetypeId === archetypeId);
if (!profile) throw new Error(`Unknown archetype ${archetypeId}.`);
const archetype = getArchetype(archetypeId);
if (!archetype) throw new Error(`Missing archetype ${archetypeId}.`);

interface Cell {
  cellId: string;
  registerId: string;
  pageKind: "marketing" | "editorial";
}

const cells: Cell[] = profile.registers.flatMap((register) =>
  (["marketing", "editorial"] as const).map((pageKind) => ({
    cellId: `${register.id}-${pageKind}`,
    registerId: register.id,
    pageKind,
  })));

/**
 * Every cell carries a pre-minted asset catalog. Round 8's only failure mechanism was spine
 * sections (Gallery/MediaSection) no blind plan could ever fill: a generated asset's id exists only
 * at runtime, so it cannot be planned against. The catalog inverts that with three providers —
 * LumenShaders codes (the code IS the design), Davinci's Bench zero-API SVG (digest-stable ids),
 * and Pexels stock photography (resolved and downloaded ONCE at dump, because search results
 * drift and evidence must not). The dump persists the manifest; replay and packet read it back
 * rather than re-deriving, so all three phases see byte-identical truth.
 */
async function assetManifestFor(cell: Cell): Promise<V7AssetManifest> {
  const persisted = await readV7AssetManifest(join(root, cell.cellId));
  if (persisted) return persisted;
  const designSystem = resolveDesignSystem(archetype!, { id: `ds_subagent_${cell.cellId}`, prompt: briefFor(cell) });
  const assets = await deriveDeterministicAssets({
    cellId: cell.cellId,
    archetypeId,
    designSystem,
    intent: createFallbackIntentPlan(briefFor(cell)),
  });
  return { schemaVersion: 1, cellId: cell.cellId, assets };
}

/** Every asset id the document's bindings reference, at any depth. */
function collectBoundAssetIds(nodes: readonly { bindings?: { assets?: Record<string, { assetId: string }> }; slots?: Record<string, readonly never[]> }[]): Set<string> {
  const bound = new Set<string>();
  const walk = (list: typeof nodes): void => {
    for (const node of list) {
      for (const binding of Object.values(node.bindings?.assets ?? {})) bound.add(binding.assetId);
      for (const children of Object.values(node.slots ?? {})) walk(children as never);
    }
  };
  walk(nodes);
  return bound;
}

let lumenServiceInstance: LumenPictureService | undefined;
const lumenService = (): LumenPictureService => (lumenServiceInstance ??= new LumenPictureService());

async function authorCell(cell: Cell, runAgent: Parameters<typeof authorPageDocument>[1]["runAgent"]) {
  const designSystemId = `ds_subagent_${cell.cellId}`;
  const designSystem = resolveDesignSystem(archetype!, { id: designSystemId, prompt: briefFor(cell) });
  const intent = createFallbackIntentPlan(briefFor(cell));
  const manifest = await assetManifestFor(cell);
  const authored = await authorPageDocument({
    prompt: briefFor(cell),
    intent,
    identity: { archetypeId, designSystemId, version: 1 },
    styleIntent: { archetypeId, registerId: cell.registerId },
    styleSelectionMode: "lock",
    styleSelectionSource: "bias",
    assets: manifest.assets.map((planned) => planned.asset),
  }, { runAgent });
  return { authored, designSystem };
}

await mkdir(root, { recursive: true });

if (phase === "dump") {
  const manifest: unknown[] = [];
  for (const cell of cells) {
    let captured: { systemPrompt: string; userTurn: string; maxToolCalls: number; tools: unknown[] } | undefined;
    // Resolve the full catalog once, before context capture: deterministic providers always, stock
    // photography only when a key is configured — a missing key shrinks the catalog, never the dump.
    {
      const dir = join(root, cell.cellId);
      await mkdir(dir, { recursive: true });
      const manifest = await assetManifestFor(cell);
      // Pexels by name, never defaultImageProvider(): that resolver honors ASA_IMAGE_PROVIDER and
      // can hand back a GENERATIVE provider, whose output must never be described as photography.
      const pexelsKey = process.env["PEXELS_API_KEY"];
      if (pexelsKey && !manifest.assets.some((planned) => planned.source.provider === "pexels")) {
        manifest.assets.push(...await fetchPexelsAssets({
          provider: pexelsDetailedProvider(pexelsKey),
          intent: createFallbackIntentPlan(briefFor(cell)),
          assetsDir: join(dir, "assets"),
        }));
      }
      await writeV7AssetManifest(dir, manifest);
    }
    // The capturing author returns no operations on purpose: this phase only needs the context the
    // real session would have handed a model.
    const { authored } = await authorCell(cell, async (context): Promise<AuthoringRunResult> => {
      captured = {
        systemPrompt: context.systemPrompt,
        userTurn: context.userTurn,
        maxToolCalls: context.maxToolCalls,
        tools: context.tools.map((item) => ({
          name: item.name,
          description: (item as { description?: string }).description ?? "",
          // pi-ai's Tool exposes its TypeBox schema as `parameters`.
          parameters: (item as { parameters?: unknown }).parameters ?? null,
        })),
      };
      return { summary: "context capture only", toolCalls: [] };
    });
    const dir = join(root, cell.cellId);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, "context.json"), `${JSON.stringify({
      cellId: cell.cellId,
      registerId: cell.registerId,
      pageKind: cell.pageKind,
      prompt: briefFor(cell),
      ...captured,
      availableAssets: (await assetManifestFor(cell)).assets.map((planned) => planned.asset),
      seedDocument: authored.document,
    }, null, 2)}\n`, "utf8");
    manifest.push({ cellId: cell.cellId, registerId: cell.registerId, pageKind: cell.pageKind });
  }
  await writeFile(join(root, "cells.json"), `${JSON.stringify({ archetypeId, cells: manifest }, null, 2)}\n`, "utf8");
  console.log(JSON.stringify({ phase: "dump", archetypeId, cells: cells.length, root }, null, 2));
} else if (phase === "replay") {
  const results: unknown[] = [];
  for (const cell of cells) {
    const planPath = join(root, cell.cellId, "plan.json");
    let plan: { toolCalls?: { name: string; args: unknown }[]; summary?: string };
    try {
      plan = JSON.parse(await readFile(planPath, "utf8"));
    } catch {
      results.push({ cellId: cell.cellId, status: "no-plan" });
      continue;
    }
    const applied: unknown[] = [];
    const { authored, designSystem } = await authorCell(cell, async (context): Promise<AuthoringRunResult> => {
      for (const call of plan.toolCalls ?? []) {
        const tool = context.tools.find((item) => item.name === call.name);
        if (!tool) { applied.push({ name: call.name, status: "unknown-tool" }); continue; }
        try {
          // The REAL tool handler runs, so every guard, schema check, and rollback still applies.
          const outcome = await (tool as { execute: (id: string, args: unknown) => Promise<unknown> })
            .execute(`replay-${applied.length}`, call.args);
          applied.push({ name: call.name, status: "applied", outcome });
        } catch (error) {
          applied.push({ name: call.name, status: "rejected", error: error instanceof Error ? error.message : String(error) });
        }
      }
      return { summary: plan.summary ?? "replayed subagent plan", toolCalls: (plan.toolCalls ?? []).map((c) => ({ name: c.name, args: c.args })) };
    });
    const compiled = compilePageDocument(authored.document, { layoutStructure: designSystem.layout });
    // The document may bind pre-minted assets now, and a render with bindings but no renderables is
    // V7_ASSET_UNAVAILABLE by design — so the replay materializes exactly what the packet will.
    const replayAssets = compiled.ok && compiled.page ? await materializeBoundAssets({
      manifest: await assetManifestFor(cell),
      boundIds: collectBoundAssetIds(authored.document.nodes as never),
      assetsDir: join(root, cell.cellId, "assets"),
      lumenService,
    }) : [];
    const html = compiled.ok && compiled.page ? renderCompiledPage(compiled.page, designSystem, replayAssets).html : undefined;
    if (html) await writeFile(join(root, cell.cellId, "authored.html"), html, "utf8");
    await writeFile(join(root, cell.cellId, "authored-document.json"), `${JSON.stringify(authored.document, null, 2)}\n`, "utf8");
    results.push({
      cellId: cell.cellId,
      registerId: cell.registerId,
      pageKind: cell.pageKind,
      classification: authored.authorship.classification,
      acceptedOps: authored.authorship.substantiveAcceptedOperationCount,
      compiled: compiled.ok,
      diagnostics: compiled.diagnostics.map((item) => item.message).slice(0, 6),
      applied,
    });
  }
  await lumenServiceInstance?.dispose();
  await writeFile(join(root, "replay-report.json"), `${JSON.stringify({ archetypeId, results }, null, 2)}\n`, "utf8");
  console.log(JSON.stringify({
    phase: "replay",
    cells: results.length,
    agentAuthored: results.filter((r) => (r as { classification?: string }).classification === "agent-authored").length,
    compiled: results.filter((r) => (r as { compiled?: boolean }).compiled).length,
    root,
  }, null, 2));
} else if (phase === "packet") {
  // Builds a review packet from AUTHORED documents, mirroring v7-local-smoke's packet writer so the
  // resulting board is directly comparable to a seed board judged under the same rubric.
  const batchId = option("batch") ?? `v7-subagent-authored-${archetypeId}-v1`;
  const packetRoot = resolve(option("packet-output") ?? `output/${batchId}`);
  await mkdir(packetRoot, { recursive: true });
  const only = option("cells")?.split(",").map((value) => value.trim()).filter(Boolean);
  const candidates: V7VisualCandidate[] = [];
  const htmlByCandidate = new Map<string, string>();
  for (const cell of cells) {
    if (only && !only.includes(cell.cellId)) continue;
    let document: unknown;
    try {
      document = JSON.parse(await readFile(join(root, cell.cellId, "authored-document.json"), "utf8"));
    } catch { continue; }
    const designSystem = resolveDesignSystem(archetype!, {
      id: `ds_subagent_${cell.cellId}`,
      prompt: briefFor(cell),
    });
    const compiled = compilePageDocument(document, { layoutStructure: designSystem.layout });
    if (!compiled.ok || !compiled.page) throw new Error(`${cell.cellId} does not compile: ${compiled.diagnostics.map((d) => d.message).join("; ")}`);
    // Only bound assets are rendered to pixels: the plan mints codes cheaply, evidence pays for
    // exactly what the author chose to use.
    const renderableAssets: RenderableV7Asset[] = await materializeBoundAssets({
      manifest: await assetManifestFor(cell),
      boundIds: collectBoundAssetIds((document as { nodes: never[] }).nodes),
      assetsDir: join(root, cell.cellId, "assets"),
      lumenService,
    });
    const rendered = renderCompiledPage(compiled.page, designSystem, renderableAssets);
    const register = profile!.registers.find((item) => item.id === cell.registerId)!;
    candidates.push({
      candidateId: cell.cellId,
      archetypeId,
      registerId: cell.registerId,
      html: rendered.html,
      staticAssessment: compiled.page.distinctiveness,
      verifierRubric: register.verifierRubric,
    });
    htmlByCandidate.set(cell.cellId, rendered.html);
  }
  const captured = await captureVisualCandidatesOffline(candidates);
  const studyItems: V7StudyItem[] = [];
  for (const candidate of captured) {
    const html = htmlByCandidate.get(candidate.candidateId)!;
    const htmlPath = join(packetRoot, `${candidate.candidateId}.html`);
    await writeFile(htmlPath, html, "utf8");
    const capturePaths: string[] = [];
    const reviewEvidence: V7ReviewEvidenceView[] = [];
    const bytesByPath = new Map<string, Buffer>();
    for (const capture of candidate.captures) {
      const name = `${candidate.candidateId}-${capture.viewport.id}.png`;
      await writeFile(join(packetRoot, name), capture.png);
      capturePaths.push(name);
      bytesByPath.set(name, capture.png);
      reviewEvidence.push({
        id: `viewport:${capture.viewport.id}`,
        label: `${capture.viewport.id[0]!.toUpperCase()}${capture.viewport.id.slice(1)} viewport`,
        kind: "viewport",
        images: [{ path: name, viewport: capture.viewport.id }],
      });
    }
    const wide = candidate.captures.find((capture) => capture.viewport.id === "wide")!;
    const narrow = candidate.captures.find((capture) => capture.viewport.id === "narrow")!;
    const fullName = `${candidate.candidateId}-wide-full-page.png`;
    await writeFile(join(packetRoot, fullName), wide.fullPagePng!);
    bytesByPath.set(fullName, wide.fullPagePng!);
    reviewEvidence.push({ id: "full-page:wide", label: "Wide full page", kind: "full-page", images: [{ path: fullName, viewport: "wide" }] });
    const wideSections = new Map((wide.reviewSections ?? []).map((section) => [section.nodeId, section]));
    for (const section of narrow.reviewSections ?? []) {
      const pair = wideSections.get(section.nodeId);
      if (!pair) continue;
      const nName = `${candidate.candidateId}-section-${section.nodeId}-narrow.png`;
      const wName = `${candidate.candidateId}-section-${section.nodeId}-wide.png`;
      await writeFile(join(packetRoot, nName), section.png);
      await writeFile(join(packetRoot, wName), pair.png);
      bytesByPath.set(nName, section.png);
      bytesByPath.set(wName, pair.png);
      reviewEvidence.push({
        id: `section:${section.nodeId}`, label: `Section · ${section.nodeId}`, kind: "section", nodeId: section.nodeId,
        images: [{ path: nName, viewport: "narrow" }, { path: wName, viewport: "wide" }],
      });
    }
    const item: V7StudyItem = {
      itemId: candidate.candidateId,
      source: "v7-calibration",
      archetypeId,
      ...(candidate.registerId ? { registerId: candidate.registerId } : {}),
      prompt: briefOverrides[candidate.candidateId] ?? PROMPTS[candidate.candidateId.endsWith("-editorial") ? "editorial" : "marketing"],
      previewPath: `${candidate.candidateId}.html`,
      capturePaths,
      reviewEvidence,
      digest: `sha256:${createHash("sha256").update(html).digest("hex")}`,
    };
    item.visualDigest = computeV7VisualDigest(orderedV7ReviewEvidencePaths(item).map((path) => {
      const bytes = bytesByPath.get(path);
      if (!bytes) throw new Error(`Missing evidence bytes for ${path}.`);
      return bytes;
    }));
    studyItems.push(item);
  }
  const assignments = ["reviewer-a", "reviewer-b"].map((reviewerId) =>
    createV7BlindedAssignment(batchId, reviewerId, studyItems, { includeControls: false, sequenceVersion: "register-canary-whole-page-rubric-v3" }));
  await writeFile(join(packetRoot, "canary-manifest.json"), `${JSON.stringify({
    schemaVersion: 1, batchId, state: "awaiting-human-review", mechanicalGate: "passed", externalApiCalls: 0,
    authorship: "subagent-authored-replay",
    policy: { releaseWorthyRate: 0.75, archetypeFidelity: 4, signatureLegibility: 4, hierarchyUsability: 3.5, responsiveCoherence: 3.5, maximumGenericity: 2 },
    items: studyItems, assignments,
  }, null, 2)}\n`, "utf8");
  await lumenServiceInstance?.dispose();
  console.log(JSON.stringify({ phase: "packet", batchId, items: studyItems.length, root: packetRoot }, null, 2));
} else {
  throw new Error(`Unknown --phase=${phase}. Use dump, replay, or packet.`);
}
