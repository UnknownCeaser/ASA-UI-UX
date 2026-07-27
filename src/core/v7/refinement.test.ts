import { test } from "node:test";
import assert from "node:assert/strict";
import { createCanvas } from "@napi-rs/canvas";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import type { ObjectMeta, ObjectStore, PutOptions, UrlOptions } from "../../storage/types.js";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { loadV7Artifact, persistV7Artifact } from "./artifacts.js";
import { marketingFixture } from "./fixtures.js";
import { createFallbackIntentPlan } from "./intent.js";
import { projectV7DocumentStyle, runV7Refinement, v7NodeIdFromSelector, v7RefinementTurnDigest } from "./refinement.js";
import { renderPageDocument } from "./render-page-document.js";
import { evaluateRenderedDistinctiveness, type V7CandidateCapturer } from "./visual-evidence.js";

class MemoryObjectStore implements ObjectStore {
  readonly values = new Map<string, Buffer>();
  async put(key: string, body: Buffer | string, _opts?: PutOptions): Promise<void> {
    this.values.set(key, Buffer.isBuffer(body) ? Buffer.from(body) : Buffer.from(body));
  }
  async get(key: string): Promise<Buffer | null> {
    const value = this.values.get(key);
    return value ? Buffer.from(value) : null;
  }
  async getText(key: string): Promise<string | null> { return (await this.get(key))?.toString("utf8") ?? null; }
  async head(key: string): Promise<ObjectMeta | null> {
    const value = this.values.get(key);
    return value ? { size: value.byteLength } : null;
  }
  async delete(key: string): Promise<void> { this.values.delete(key); }
  async list(prefix: string): Promise<string[]> { return [...this.values.keys()].filter((key) => key.startsWith(prefix)); }
  async url(key: string, _opts?: UrlOptions): Promise<string> { return `/objects/${key}`; }
}

function tool(tools: readonly AgentTool<any>[], name: string): AgentTool<any> {
  const found = tools.find((candidate) => candidate.name === name);
  assert.ok(found, `missing tool ${name}`);
  return found;
}

function patternedPng(width: number, height: number, pattern: number): Buffer {
  const canvas = createCanvas(width, height);
  const context = canvas.getContext("2d");
  context.fillStyle = "#f8f4ea";
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#111";
  const shape = pattern % 24;
  if (shape === 0) context.fillRect(0, 0, Math.floor(width * 0.72), height);
  else if (shape === 1) context.fillRect(Math.floor(width * 0.28), 0, width, height);
  else if (shape === 2) {
    for (let x = 0; x < width; x += Math.max(12, Math.floor(width / 8))) {
      context.fillRect(x, 0, Math.max(6, Math.floor(width / 16)), height);
    }
  } else if (shape === 3) context.fillRect(0, 0, width, Math.floor(height * .42));
  else if (shape === 4) context.fillRect(0, Math.floor(height * .58), width, Math.ceil(height * .42));
  else if (shape === 5) context.fillRect(Math.floor(width * .32), Math.floor(height * .12), Math.floor(width * .36), Math.floor(height * .76));
  else if (shape === 6) {
    context.fillRect(Math.floor(width * .45), 0, Math.floor(width * .1), height);
    context.fillRect(0, Math.floor(height * .45), width, Math.floor(height * .1));
  } else if (shape === 7) {
    const cellWidth = Math.ceil(width / 4);
    const cellHeight = Math.ceil(height / 4);
    for (let row = 0; row < 4; row += 1) {
      for (let column = 0; column < 4; column += 1) {
        if ((row + column) % 2 === 0) context.fillRect(column * cellWidth, row * cellHeight, cellWidth, cellHeight);
      }
    }
  } else if (shape === 8) {
    context.fillRect(0, 0, Math.floor(width * .32), Math.floor(height * .38));
    context.fillRect(Math.floor(width * .68), Math.floor(height * .62), Math.ceil(width * .32), Math.ceil(height * .38));
  } else if (shape === 9) {
    context.fillRect(0, 0, width, Math.floor(height * .14));
    context.fillRect(0, Math.floor(height * .43), width, Math.floor(height * .14));
    context.fillRect(0, Math.floor(height * .86), width, Math.ceil(height * .14));
  } else if (shape === 10) {
    const edge = Math.max(8, Math.floor(Math.min(width, height) * .12));
    context.fillRect(0, 0, width, edge);
    context.fillRect(0, height - edge, width, edge);
    context.fillRect(0, edge, edge, height - edge * 2);
    context.fillRect(width - edge, edge, edge, height - edge * 2);
  } else if (shape === 11) {
    context.beginPath();
    context.moveTo(0, height);
    context.lineTo(Math.floor(width * .42), 0);
    context.lineTo(width, 0);
    context.lineTo(Math.floor(width * .58), height);
    context.closePath();
    context.fill();
  } else if (shape === 12) {
    context.beginPath();
    context.arc(width / 2, height / 2, Math.min(width, height) * .34, 0, Math.PI * 2);
    context.fill();
  } else if (shape === 13) {
    context.fillRect(0, 0, Math.floor(width * .38), height);
    context.fillRect(Math.floor(width * .62), Math.floor(height * .24), Math.ceil(width * .38), Math.ceil(height * .52));
  } else if (shape === 14) {
    context.fillRect(0, Math.floor(height * .72), Math.floor(width * .33), Math.ceil(height * .28));
    context.fillRect(Math.floor(width * .33), Math.floor(height * .48), Math.floor(width * .34), Math.ceil(height * .52));
    context.fillRect(Math.floor(width * .67), Math.floor(height * .2), Math.ceil(width * .33), Math.ceil(height * .8));
  } else if (shape === 15) {
    context.fillRect(0, 0, Math.floor(width * .22), height);
    context.fillRect(Math.floor(width * .3), 0, Math.ceil(width * .7), Math.floor(height * .25));
    context.fillRect(Math.floor(width * .3), Math.floor(height * .38), Math.ceil(width * .7), Math.ceil(height * .62));
  } else if (shape === 16) {
    context.fillRect(0, 0, Math.floor(width * .38), Math.floor(height * .38));
    context.fillRect(Math.floor(width * .62), Math.floor(height * .62), Math.ceil(width * .38), Math.ceil(height * .38));
    context.fillRect(Math.floor(width * .46), 0, Math.floor(width * .08), height);
  } else if (shape === 17) {
    context.beginPath();
    context.arc(width / 2, height / 2, Math.min(width, height) * .42, 0, Math.PI * 2);
    context.strokeStyle = "#111";
    context.lineWidth = Math.max(4, Math.floor(width * .04));
    context.stroke();
    context.fillRect(Math.floor(width * .48), 0, Math.floor(width * .04), height);
  } else if (shape === 18) {
    for (let index = 0; index < 9; index += 1) {
      context.fillRect(Math.floor(index * width / 9), Math.floor((index % 3) * height / 5), Math.max(5, Math.floor(width / 18)), Math.floor(height * .6));
    }
  } else if (shape === 19) {
    context.beginPath();
    context.arc(Math.floor(width * .3), Math.floor(height * .5), Math.min(width, height) * .27, 0, Math.PI * 2);
    context.fill();
    for (let row = 0; row < 6; row += 1) context.fillRect(Math.floor(width * .58), Math.floor(height * (.12 + row * .14)), Math.floor(width * (.34 - row * .025)), Math.max(4, Math.floor(height * .035)));
  } else if (shape === 20) {
    context.fillRect(0, 0, width, height);
    context.fillStyle = "#37e6be";
    context.fillRect(0, Math.floor(height * .17), Math.floor(width * .68), Math.floor(height * .07));
    context.fillRect(Math.floor(width * .28), Math.floor(height * .46), Math.ceil(width * .72), Math.floor(height * .12));
    context.fillRect(Math.floor(width * .08), Math.floor(height * .82), Math.floor(width * .52), Math.floor(height * .035));
  } else if (shape === 21) {
    context.lineWidth = Math.max(8, Math.floor(width * .06));
    context.beginPath();
    context.moveTo(0, 0);
    context.lineTo(width, height);
    context.moveTo(width, 0);
    context.lineTo(0, height);
    context.stroke();
  } else if (shape === 22) {
    const inset = Math.max(6, Math.floor(Math.min(width, height) * .07));
    context.lineWidth = inset;
    context.strokeStyle = "#111";
    for (let ring = 0; ring < 4; ring += 1) {
      const pad = inset * (ring * 2 + 1);
      if (width - pad * 2 <= inset || height - pad * 2 <= inset) break;
      context.strokeRect(pad, pad, width - pad * 2, height - pad * 2);
    }
  } else {
    const cell = Math.max(8, Math.floor(Math.min(width, height) / 11));
    for (let row = 0; row * cell < height; row += 1) {
      for (let column = 0; column * cell < width; column += 1) {
        if ((row + column) % 2 === 0) context.fillRect(column * cell, row * cell, cell, cell);
      }
    }
  }
  context.fillStyle = "#ef3e2f";
  context.fillRect(Math.floor(width * 0.12), Math.floor(height * 0.42), Math.floor(width * 0.76), Math.max(10, Math.floor(height * 0.08)));
  return canvas.toBuffer("image/png");
}

const capture: V7CandidateCapturer = async (candidates, viewports) => candidates.map((candidate, candidateIndex) => ({
  candidateId: candidate.candidateId,
  archetypeId: candidate.archetypeId,
  captures: viewports.map((viewport, viewportIndex) => ({
    viewport,
    png: patternedPng(viewport.width, viewport.height, candidateIndex),
    fullPagePng: patternedPng(viewport.width, viewport.height + 80, candidateIndex),
    evidenceNodes: candidate.staticAssessment.evidenceNodeIds.map((nodeId, nodeIndex) => ({
      nodeId,
      png: patternedPng(96, 56, candidateIndex + viewportIndex + nodeIndex),
    })),
  })),
}));

function judge() {
  return async () => ({
    verifierScore: 94,
    signatureLegibilityScore: 92,
    genericityScore: 6,
    findings: [],
    provenance: {
      judgeKind: "human" as const,
      provider: "asa-local-test",
      modelId: "deterministic-fixture",
      api: "in-process",
      rubricVersion: 1 as const,
      promptDigest: `sha256:${"a".repeat(64)}`,
      judgedAt: "2026-07-13T12:00:00.000Z",
    },
  });
}

test("V7 selector targeting resolves only stable component node selectors", () => {
  assert.equal(v7NodeIdFromSelector('[data-asa-node="hero_main"]'), "hero_main");
  assert.equal(v7NodeIdFromSelector("[data-asa-node='cta_main']"), "cta_main");
  assert.equal(v7NodeIdFromSelector("section:nth-of-type(2) h1"), undefined);
  assert.equal(v7NodeIdFromSelector('[data-asa-node="../../escape"]'), undefined);
});

test("exact register refinement preserves ids, order, content, slots, bindings, and assets", () => {
  const parent = marketingFixture("swiss-modernist");
  parent.nodes[1]!.bindings = { assets: { media: { assetId: "hero_asset", alt: "A governed diagram" } } };
  const before = structuredClone(parent);
  const projected = projectV7DocumentStyle(parent, {
    registerId: "zurich-constructive",
    axes: { motion: "still", mediaMode: "typographic" },
  });
  const semantic = (document: typeof parent) => document.nodes.map((node) => ({
    id: node.id,
    component: node.component,
    componentVersion: node.componentVersion,
    props: node.props,
    bindings: node.bindings,
    slots: node.slots,
  }));
  assert.deepEqual(semantic(projected), semantic(before));
  assert.deepEqual(parent, before, "the parent revision must remain byte-for-byte equivalent in memory");
  assert.equal(projected.style.registerId, "zurich-constructive");
  assert.equal(projected.style.selectionSource, "refinement");
});

test("V7 refinement creates a gated immutable PageDocument revision with parent lineage", async () => {
  const store = new MemoryObjectStore();
  const tenantId = "tenant_refine";
  const designSystem = resolveDesignSystem(getArchetype("swiss-modernist")!, { id: "ds_refine", prompt: "Archive" });
  const document = marketingFixture();
  const intent = createFallbackIntentPlan("A governed archive for research teams");
  const rendered = renderPageDocument(document, designSystem);
  assert.equal(rendered.ok, true);
  if (!rendered.ok) return;
  await persistV7Artifact({
    runId: "parent_run",
    document,
    intent,
    rendered: rendered.rendered,
  }, { store, tenantId });
  const loadedParent = await loadV7Artifact("parent_run", { store, tenantId });
  assert.equal(loadedParent.ok, true, JSON.stringify(loadedParent.diagnostics));
  if (!loadedParent.ok) return;

  const turn = "Make the proposition specific to evidence-backed research.";
  const result = await runV7Refinement({
    legacyDesignId: "legacy_refine",
    runId: "revision_run",
    turn,
    parent: loadedParent.artifact,
    designSystem,
    targetNodeId: "hero_main",
  }, {
    maxArtistryRepairs: 0,
    visualJudge: judge(),
    runAgent: async (context) => {
      assert.match(context.userTurn, /hero_main/);
      await tool(context.tools, "setProps").execute("refine-hero", {
        nodeId: "hero_main",
        props: { headline: "Research connected to every piece of evidence." },
      });
      return {
        summary: "Sharpened the evidence proposition.",
        toolCalls: [{ name: "setProps", args: { nodeId: "hero_main" } }],
      };
    },
    evaluateVisual: (candidates, options) => evaluateRenderedDistinctiveness(candidates, { ...options, capture }),
    persist: (input) => persistV7Artifact(input, { store, tenantId }),
  });
  assert.equal(result.status, "complete", result.status === "failed" ? result.error : result.status === "rejected"
    ? `${result.reason} ${JSON.stringify(result.visualDistinctiveness.candidates.find((candidate) => candidate.archetypeId === "swiss-modernist")?.assessment)}`
    : undefined);
  if (result.status !== "complete") return;
  assert.equal(result.artifact.provenance.source.parentRunId, "parent_run");
  assert.equal(result.artifact.provenance.source.refinementTurnDigest, v7RefinementTurnDigest(turn));
  assert.equal(result.artifact.provenance.source.targetNodeId, "hero_main");

  const revision = await loadV7Artifact("revision_run", { store, tenantId });
  assert.equal(revision.ok, true, JSON.stringify(revision.diagnostics));
  if (!revision.ok) return;
  assert.equal(revision.artifact.artistry.decision, "accepted");
  assert.equal(revision.artifact.document.nodes.find((node) => node.id === "hero_main")?.props.headline,
    "Research connected to every piece of evidence.");
  assert.ok(revision.artifact.captures);

  const parentAgain = await loadV7Artifact("parent_run", { store, tenantId });
  assert.equal(parentAgain.ok, true);
  if (parentAgain.ok) {
    assert.notEqual(parentAgain.artifact.document.nodes.find((node) => node.id === "hero_main")?.props.headline,
      "Research connected to every piece of evidence.");
  }
});
