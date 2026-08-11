import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  archiveAsaMcpClientCertification,
  certifyAsaMcpClient,
  type AsaMcpClientConformanceRun,
  type AsaMcpConformanceEvidence,
} from "./conformance.js";
import { verifyAsaMcpCertificationArtifacts } from "./conformance-artifacts.js";
import { v7Sha256 } from "../core/v7/artifacts.js";

const complete: AsaMcpConformanceEvidence = { stdio: true, streamableHttp: true, authentication: true,
  imageResults: true, visualSampling: false, resources: true, prompts: true, cancellation: true,
  structuredErrors: true, draftIsolation: true, restartRecovery: true };

test("client certification distinguishes governed and expressive visual capability", () => {
  assert.equal(certifyAsaMcpClient("codex-cli", complete).expressiveCertified, true);
  const textOnly = certifyAsaMcpClient("gemini-cli", { ...complete, imageResults: false });
  assert.equal(textOnly.governedCertified, true);
  assert.equal(textOnly.expressiveCertified, false);
  assert.ok(textOnly.blockers.includes("VISUAL_REVIEW_UNAVAILABLE"));
  const sampling = certifyAsaMcpClient("gemini-cli", { ...complete, imageResults: false, visualSampling: true });
  assert.equal(sampling.expressiveCertified, true);
});

function archivedRun(): AsaMcpClientConformanceRun {
  const check = (passed = true) => ({ passed, artifactRef: "artifacts/mcp/codex-cli/transcript.jsonl",
    artifactDigest: `sha256:${"a".repeat(64)}`, recordedAt: "2026-08-06T18:02:00.000Z" });
  return {
    schemaVersion: 1,
    protocolVersion: "2025-11-25",
    client: "codex-cli",
    clientVersion: "0.144.1",
    serverVersion: "0.1.0",
    startedAt: "2026-08-06T18:00:00.000Z",
    completedAt: "2026-08-06T18:03:00.000Z",
    checks: {
      stdio: check(), streamableHttp: check(), authentication: check(), imageResults: check(),
      visualSampling: check(false), resources: check(), prompts: check(), cancellation: check(),
      structuredErrors: check(), draftIsolation: check(), restartRecovery: check(),
    },
  };
}

test("real-client certification evidence is complete, immutable, and content-addressed", () => {
  const run = archivedRun();
  const first = archiveAsaMcpClientCertification(run);
  const second = archiveAsaMcpClientCertification(structuredClone(run));
  assert.equal(first.runDigest, second.runDigest);
  assert.match(first.runDigest, /^sha256:[a-f0-9]{64}$/);
  assert.equal(first.certification.expressiveCertified, true);

  const missing = structuredClone(run) as unknown as { checks: Record<string, unknown> };
  delete missing.checks.cancellation;
  assert.throws(() => archiveAsaMcpClientCertification(missing as unknown as AsaMcpClientConformanceRun), /complete conformance matrix/);

  const forged = archivedRun();
  forged.checks.stdio.artifactDigest = "sha256:not-a-digest";
  assert.throws(() => archiveAsaMcpClientCertification(forged), /stdio is incomplete/);

  const extra = archivedRun() as AsaMcpClientConformanceRun & { trustedBy?: string };
  extra.trustedBy = "synthetic-flag";
  assert.throws(() => archiveAsaMcpClientCertification(extra), /unknown or missing fields/);
});

test("client certification verifies referenced artifact bytes inside one trusted root", async () => {
  const root = await mkdtemp(join(tmpdir(), "asa-certification-"));
  await mkdir(join(root, "artifacts", "mcp", "codex-cli"), { recursive: true });
  const transcript = Buffer.from("real host transcript\n");
  await writeFile(join(root, "artifacts", "mcp", "codex-cli", "transcript.jsonl"), transcript);
  const run = archivedRun();
  for (const check of Object.values(run.checks)) check.artifactDigest = v7Sha256(transcript);
  const verified = await verifyAsaMcpCertificationArtifacts(run, root);
  assert.equal(verified.artifactCount, 1, "one shared raw bundle is hashed once");
  assert.equal(verified.totalBytes, transcript.length);

  run.checks.stdio.artifactDigest = `sha256:${"b".repeat(64)}`;
  await assert.rejects(verifyAsaMcpCertificationArtifacts(run, root), /conflicting digests/);

  const escape = archivedRun();
  for (const check of Object.values(escape.checks)) {
    check.artifactRef = "../outside.jsonl"; check.artifactDigest = v7Sha256(transcript);
  }
  await assert.rejects(verifyAsaMcpCertificationArtifacts(escape, root), /escapes its root/);
});
