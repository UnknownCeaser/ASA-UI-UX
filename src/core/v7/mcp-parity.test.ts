import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ASA_MCP_PARITY_BRIEFS, assessAsaMcpParity, compileAsaMcpParityBoard, eligibleForMcpExpressiveRollout,
  asaMcpBenchmarkArmVisualDigest, ASA_MCP_REVIEW_DIMENSIONS, type AsaMcpBenchmarkArm, type AsaMcpBenchmarkComparison, type AsaMcpParityResult } from "./mcp-parity.js";
import { verifyAsaMcpParityArtifacts } from "./mcp-parity-artifacts.js";

const passing = (client: AsaMcpParityResult["client"]): AsaMcpParityResult => ({ client,
  versusFrozenV7: { preferred: 32, total: 48 }, versusV5: { preferredOrTied: 24, total: 48,
    marketing: { preferredOrTied: 12, total: 24 }, editorial: { preferredOrTied: 12, total: 24 } }, p0Failures: 0 });
const digest = (value: string) => `sha256:${createHash("sha256").update(value).digest("hex")}`;

test("MCP parity board is balanced and applies the preregistered thresholds", () => {
  assert.equal(ASA_MCP_PARITY_BRIEFS.length, 24);
  assert.equal(ASA_MCP_PARITY_BRIEFS.filter((brief) => brief.kind === "marketing").length, 12);
  assert.equal(new Set(ASA_MCP_PARITY_BRIEFS.map((brief) => brief.visualFamily)).size, 6);
  assert.equal(new Set(ASA_MCP_PARITY_BRIEFS.map((brief) => brief.complexity)).size, 3);
  assert.ok(ASA_MCP_PARITY_BRIEFS.every((brief) => brief.prompt.length > 30));
  assert.equal(assessAsaMcpParity(passing("codex-cli")).passed, true);
  assert.equal(assessAsaMcpParity({ ...passing("codex-cli"), p0Failures: 1 }).passed, false);
  assert.equal(eligibleForMcpExpressiveRollout([passing("codex-cli"), passing("claude-code")]).eligible, true);
  assert.equal(eligibleForMcpExpressiveRollout([passing("codex-cli")]).eligible, false);
  assert.equal(eligibleForMcpExpressiveRollout([passing("codex-cli"), passing("codex-cli")]).eligible, false);
  assert.equal(assessAsaMcpParity({ ...passing("codex-cli"), versusFrozenV7: { preferred: 1, total: 1 } }).passed, false);
});

test("parity compilation refuses incomplete evidence and requires two blinded reviewers per comparison", () => {
  const dimensions = Object.fromEntries(ASA_MCP_REVIEW_DIMENSIONS.map((dimension) => [dimension, { client: 5, opponent: 3 }])) as AsaMcpBenchmarkComparison["dimensions"];
  const arms: AsaMcpBenchmarkArm[] = ASA_MCP_PARITY_BRIEFS.flatMap((brief) =>
    (["frozen-v5", "governed-v7", "codex-cli"] as const).map((arm) => ({ briefId: brief.id, arm,
      runId: `${brief.id}-${arm}`, viewports: { narrow: digest(`${brief.id}-${arm}-narrow`),
        medium: digest(`${brief.id}-${arm}-medium`), wide: digest(`${brief.id}-${arm}-wide`) },
      viewportArtifacts: { narrow: `artifacts/${brief.id}-${arm}-narrow.png`, medium: `artifacts/${brief.id}-${arm}-medium.png`,
        wide: `artifacts/${brief.id}-${arm}-wide.png` }, p0Failures: [] })));
  const comparisons: AsaMcpBenchmarkComparison[] = ASA_MCP_PARITY_BRIEFS.flatMap((brief) =>
    (["frozen-v5", "governed-v7"] as const).flatMap((opponent) => ["reviewer-a", "reviewer-b"].map((reviewerId, reviewerIndex) => ({
      briefId: brief.id, client: "codex-cli" as const, opponent, reviewerId,
      presentation: { leftDigest: asaMcpBenchmarkArmVisualDigest(arms.find((arm) => arm.briefId === brief.id && arm.arm === (reviewerIndex === 0 ? "codex-cli" : opponent))!),
        rightDigest: asaMcpBenchmarkArmVisualDigest(arms.find((arm) => arm.briefId === brief.id && arm.arm === (reviewerIndex === 0 ? opponent : "codex-cli"))!),
        clientPosition: reviewerIndex === 0 ? "left" as const : "right" as const },
      verdict: "client" as const, dimensions,
    }))));
  const compiled = compileAsaMcpParityBoard("codex-cli", arms, comparisons);
  assert.equal(compiled.complete, true); assert.equal(compiled.result?.versusFrozenV7.total, 48);
  assert.equal(assessAsaMcpParity(compiled.result!).passed, true);
  assert.equal(compileAsaMcpParityBoard("codex-cli", arms, comparisons.slice(1)).complete, false);
  const incompleteDimensions = structuredClone(comparisons); delete (incompleteDimensions[0]!.dimensions as Partial<typeof dimensions>).typography;
  assert.equal(compileAsaMcpParityBoard("codex-cli", arms, incompleteDimensions).complete, false);
  const swappedEvidence = structuredClone(comparisons);
  [swappedEvidence[0]!.presentation.leftDigest, swappedEvidence[0]!.presentation.rightDigest] =
    [swappedEvidence[0]!.presentation.rightDigest, swappedEvidence[0]!.presentation.leftDigest];
  assert.ok(compileAsaMcpParityBoard("codex-cli", arms, swappedEvidence).blockers.some((blocker) => blocker.endsWith("ARTIFACT_MISMATCH")));
  const invalidVerdict = structuredClone(comparisons);
  invalidVerdict[0]!.verdict = "fabricated" as "client";
  assert.ok(compileAsaMcpParityBoard("codex-cli", arms, invalidVerdict).blockers.includes("COMPARISON_ENUM_OR_BRIEF_INVALID"));
});

test("parity evidence verifies viewport bytes rather than trusting SHA-shaped claims", async () => {
  const root = await mkdtemp(join(tmpdir(), "asa-parity-")); await mkdir(join(root, "artifacts"));
  const bytes = Buffer.from("viewport pixels"); await writeFile(join(root, "artifacts", "view.png"), bytes);
  const arm: AsaMcpBenchmarkArm = { briefId: "marketing-01", arm: "codex-cli", runId: "run",
    viewports: { narrow: digest("viewport pixels"), medium: digest("viewport pixels"), wide: digest("viewport pixels") },
    viewportArtifacts: { narrow: "artifacts/view.png", medium: "artifacts/view.png", wide: "artifacts/view.png" }, p0Failures: [] };
  assert.deepEqual(await verifyAsaMcpParityArtifacts([arm], root), { artifactCount: 1, totalBytes: bytes.length });
  arm.viewports.wide = digest("forged");
  await assert.rejects(verifyAsaMcpParityArtifacts([arm], root), /conflicting digests/);
});
