import { test } from "node:test";
import assert from "node:assert/strict";
import type { ObjectMeta, ObjectStore, PutOptions, UrlOptions } from "../storage/types.js";
import { getArchetype } from "../core/archetypes/index.js";
import { resolveDesignSystem } from "../core/design-system/index.js";
import { persistV7Artifact } from "../core/v7/artifacts.js";
import { runV7ShadowGeneration } from "../core/v7/shadow-generation.js";
import type { V7RenderedDistinctivenessReport } from "../core/v7/visual-evidence.js";
import { buildV7ShadowTelemetryRecord } from "./v7-telemetry.js";

class MemoryObjectStore implements ObjectStore {
  readonly values = new Map<string, Buffer>();
  async put(key: string, body: Buffer | string, _options?: PutOptions): Promise<void> {
    this.values.set(key, Buffer.isBuffer(body) ? Buffer.from(body) : Buffer.from(body));
  }
  async get(key: string): Promise<Buffer | null> { return this.values.get(key) ?? null; }
  async getText(key: string): Promise<string | null> { return (await this.get(key))?.toString("utf8") ?? null; }
  async head(key: string): Promise<ObjectMeta | null> {
    const value = this.values.get(key);
    return value ? { size: value.byteLength } : null;
  }
  async delete(key: string): Promise<void> { this.values.delete(key); }
  async list(prefix: string): Promise<string[]> { return [...this.values.keys()].filter((key) => key.startsWith(prefix)); }
  async url(key: string, _options?: UrlOptions): Promise<string> { return `/__store/${key}`; }
}

function designSystem() {
  const archetype = getArchetype("swiss-modernist");
  assert.ok(archetype);
  return resolveDesignSystem(archetype, { id: "telemetry_legacy", prompt: "A private archive" });
}

test("v7 telemetry indexes bounded artistry and component dimensions without storing the prompt", async () => {
  const store = new MemoryObjectStore();
  const input = {
    legacyDesignId: "8a531f53-18df-47ca-a3b3-9b8b5cd6cf20",
    prompt: "A private archive for research teams",
    designSystem: designSystem(),
  };
  const generated = await runV7ShadowGeneration(input, {
    mode: "shadow",
    authorMode: "seed",
    distinctivenessMode: "off",
    persist: (artifact) => persistV7Artifact(artifact, { store, tenantId: "tenant_telemetry" }),
  });
  assert.equal(generated.status, "complete", generated.status === "failed" ? generated.error : undefined);
  if (generated.status !== "complete") return;

  const viewports = [
    { id: "narrow", width: 390, height: 844 },
    { id: "medium", width: 768, height: 900 },
    { id: "wide", width: 1440, height: 1000 },
  ] as const;
  const archetypes = ["swiss-modernist", "brutalist-maximalist", "art-deco-luxe"];
  const report: V7RenderedDistinctivenessReport = {
    schemaVersion: 1,
    algorithm: "asa-structural-distance-v1",
    viewports,
    candidates: archetypes.map((archetypeId, index) => ({
      candidateId: `candidate_${index}`,
      archetypeId,
      status: "pending_judgement" as const,
      staticAssessment: {
        ...generated.artifact.compiled.distinctiveness,
        compositionFingerprint: `sha256:${String(index).repeat(64)}`,
      },
      captures: viewports.map((viewport) => ({
        viewport: viewport.id,
        width: viewport.width,
        height: viewport.height,
        digest: `sha256:${String(index).repeat(64)}`,
        bytes: 128,
      })),
      pairwise: archetypes.filter((other) => other !== archetypeId).map((other) => ({
        archetypeId: other,
        distance: 0.2 + index / 10,
        byViewport: { narrow: 0.2, medium: 0.3, wide: 0.4 },
      })),
    })),
    acceptedCandidateIds: [],
    eliminatedCandidateIds: [],
    pendingCandidateIds: ["candidate_0", "candidate_1", "candidate_2"],
  };
  const result = {
    ...generated,
    visualDistinctiveness: report,
    cost: {
      totalUsd: 0.041,
      roles: [{
        role: "generation", calls: 1, input: 120, output: 30, cacheRead: 80, cacheWrite: 0, costUsd: 0.041,
      }],
      unpriced: [],
    },
  };
  const telemetry = buildV7ShadowTelemetryRecord(input, result, {
    tenantId: "tenant_telemetry",
    authorMode: "seed",
    distinctivenessMode: "measure",
    latencyMs: 1234.6,
  });

  assert.equal(telemetry.runId, `v7_${input.legacyDesignId}`);
  assert.equal(telemetry.artistryDecision, "unassessed");
  assert.equal(telemetry.latencyMs, 1235);
  assert.match(telemetry.promptDigest, /^sha256:[a-f0-9]{64}$/);
  assert.ok(!JSON.stringify(telemetry).includes(input.prompt));
  assert.equal(telemetry.candidates.length, 3);
  assert.equal(telemetry.cost?.costUsd, 0.041);
  assert.equal(telemetry.candidates[0]?.minimumPairwiseDistance, 0.2);
  assert.ok(telemetry.components.some((usage) => usage.component === "Hero" && usage.uses === 1));
  assert.ok(telemetry.components.reduce((sum, usage) => sum + usage.uses, 0) > 4);
});

test("v7 telemetry records skip/failure reasons and keeps them bounded", () => {
  const input = { legacyDesignId: "legacy failure", prompt: "secret prompt" };
  const failed = buildV7ShadowTelemetryRecord(input, { status: "failed", error: `provider\n${"x".repeat(3_000)}` }, {
    tenantId: "tenant_a", authorMode: "agent", distinctivenessMode: "gate", latencyMs: -4,
  });
  assert.equal(failed.outcome, "failed");
  assert.equal(failed.artistryDecision, null);
  assert.equal(failed.latencyMs, 0);
  assert.equal(failed.failureReason?.length, 2_000);
  assert.ok(!failed.failureReason?.includes("\n"));
  assert.match(failed.runId, /^v7_legacy_failure_[a-f0-9]{12}$/);

  const skipped = buildV7ShadowTelemetryRecord(input, { status: "skipped", reason: "missing_identity" }, {
    tenantId: "tenant_a", authorMode: "seed", distinctivenessMode: "measure", latencyMs: 1,
  });
  assert.equal(skipped.outcome, "skipped");
  assert.equal(skipped.failureReason, "missing_identity");
  assert.deepEqual(skipped.components, []);
});
