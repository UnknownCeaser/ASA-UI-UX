import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { v7Sha256 } from "./artifacts.js";
import { verifyAsaMcpPerformanceArtifacts } from "./mcp-performance-artifacts.js";
import { assessAsaMcpPerformance, type AsaMcpPerformanceEvidence } from "./mcp-performance.js";

const evidence = (): AsaMcpPerformanceEvidence => ({ schemaVersion: 1,
  deployment: { name: "staging", kind: "staging-production-like", serverVersion: "abc123", client: "codex-cli",
    clientVersion: "1.0.0", configArtifactRef: "config.json", configDigest: `sha256:${"a".repeat(64)}` },
  traceArtifactRef: "trace.jsonl", traceDigest: `sha256:${"b".repeat(64)}`,
  warmPreviewMs: Array.from({ length: 30 }, (_, index) => 1_000 + index),
  coldPreviewMs: Array.from({ length: 10 }, (_, index) => 4_000 + index),
  singleCandidateMs: Array.from({ length: 20 }, (_, index) => 2_000 + index),
  candidateSets: Array.from({ length: 10 }, (_, index) => ({ wallTimeMs: 4_000 + index, candidateCount: 3, concurrent: true,
    usage: index % 2 === 0 ? { inputTokens: 100, outputTokens: 50, costUsd: 0.01 } : null })),
});

test("MCP performance evidence verifies configuration and raw trace bytes", async () => {
  const root = await mkdtemp(join(tmpdir(), "asa-mcp-performance-"));
  const config = Buffer.from('{"pool":3}'); const trace = Buffer.from('{"kind":"warm","ms":1000}\n');
  await Promise.all([writeFile(join(root, "config.json"), config), writeFile(join(root, "trace.jsonl"), trace)]);
  const subject = evidence(); subject.deployment.configDigest = v7Sha256(config); subject.traceDigest = v7Sha256(trace);
  const verified = await verifyAsaMcpPerformanceArtifacts(subject, root);
  assert.equal(verified.artifactCount, 2);
  subject.traceDigest = v7Sha256("different");
  await assert.rejects(verifyAsaMcpPerformanceArtifacts(subject, root), /digest mismatch/);
  subject.traceArtifactRef = "../outside.jsonl";
  await assert.rejects(verifyAsaMcpPerformanceArtifacts(subject, root), /escapes its root/);
});

test("MCP performance evidence enforces preview and concurrent fanout targets", () => {
  const assessed = assessAsaMcpPerformance(evidence());
  assert.equal(assessed.passed, true);
  assert.equal(assessed.metrics?.pricedCandidateSets, 5);
  assert.equal(assessed.metrics?.unpricedCandidateSets, 5);
  const slow = evidence(); slow.warmPreviewMs[28] = 3_001; slow.warmPreviewMs[29] = 3_002; slow.coldPreviewMs[9] = 8_001;
  slow.candidateSets[9]!.wallTimeMs = 6_000;
  const rejected = assessAsaMcpPerformance(slow);
  assert.equal(rejected.passed, false);
  assert.ok(rejected.blockers.includes("WARM_PREVIEW_P95_ABOVE_3_SECONDS"));
  assert.ok(rejected.blockers.includes("COLD_PREVIEW_P95_ABOVE_8_SECONDS"));
  assert.ok(rejected.blockers.includes("CANDIDATE_SET_ABOVE_2_5X_SINGLE_MEDIAN"));
});

test("MCP performance evidence rejects sparse, sequential, and fabricated usage samples", () => {
  const invalid = evidence();
  invalid.warmPreviewMs.length = 2;
  invalid.candidateSets[0]!.concurrent = false;
  invalid.candidateSets[1]!.usage = { inputTokens: -1, outputTokens: 0 };
  const assessed = assessAsaMcpPerformance(invalid);
  assert.equal(assessed.passed, false);
  assert.equal(assessed.metrics, null);
  assert.ok(assessed.blockers.includes("WARM_PREVIEW_SAMPLES_INVALID"));
  assert.ok(assessed.blockers.includes("CANDIDATE_SET_SAMPLES_INVALID"));
  assert.deepEqual(assessAsaMcpPerformance(null as unknown as AsaMcpPerformanceEvidence).blockers, ["EVIDENCE_INVALID"]);
});
