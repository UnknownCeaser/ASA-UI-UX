import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { freezeAsaControlStudy } from "./control-freeze.js";

const digest = (value: string) => `sha256:${createHash("sha256").update(value).digest("hex")}`;

test("control freeze inventories exact bytes and fails closed on incomplete visual evidence", async () => {
  const root = await mkdtemp(join(tmpdir(), "asa-control-freeze-"));
  await mkdir(join(root, "controls"), { recursive: true });
  await mkdir(join(root, "labels", "reviewer-a"), { recursive: true });
  await mkdir(join(root, "labels", "reviewer-b"), { recursive: true });
  const html = "<!doctype html><title>control</title>";
  await writeFile(join(root, "controls", "control.html"), html);
  await writeFile(join(root, "manifest.json"), JSON.stringify({ batchId: "test", models: { author: { id: "a" }, visualJudge: { id: "v" } },
    items: [{ itemId: "control", source: "v5-control", prompt: "Control", previewPath: "controls/control.html", capturePaths: [], digest: digest(html) }] }));
  await writeFile(join(root, "canary-report.json"), JSON.stringify({ authoredCandidateDistributions: { latencyMs: { median: 1 }, costUsd: { median: 0 } } }));
  await writeFile(join(root, "labels", "reviewer-a", "one.json"), "{}");
  const frozen = await freezeAsaControlStudy(root, { v5: 1, governedV7: 0 });
  assert.match(frozen.sourceTreeDigest, /^sha256:[a-f0-9]{64}$/);
  assert.equal(frozen.complete, false);
  assert.ok(frozen.blockers.includes("VISUAL_EVIDENCE_MISSING:control"));
  assert.ok(frozen.blockers.includes("AUTHORSHIP_RATIO_EVIDENCE_MISSING"));
  assert.ok(frozen.blockers.includes("ESCAPE_FREQUENCY_EVIDENCE_MISSING"));
  const repeated = await freezeAsaControlStudy(root, { v5: 1, governedV7: 0 });
  assert.equal(repeated.sourceTreeDigest, frozen.sourceTreeDigest);
});

test("control freeze accepts separately indexed captures without rewriting the historical study manifest", async () => {
  const root = await mkdtemp(join(tmpdir(), "asa-control-freeze-index-"));
  await mkdir(join(root, "controls", "captures", "control"), { recursive: true });
  await mkdir(join(root, "labels", "reviewer-a"), { recursive: true });
  const html = "<!doctype html><title>control</title>";
  const capturePaths = ["controls/captures/control/narrow.png", "controls/captures/control/medium.png", "controls/captures/control/wide.png"];
  await writeFile(join(root, "controls", "control.html"), html);
  for (const path of capturePaths) await writeFile(join(root, path), `pixels:${path}`);
  await writeFile(join(root, "manifest.json"), JSON.stringify({ batchId: "test", models: { author: { id: "a" }, visualJudge: { id: "v" } },
    items: [{ itemId: "control", source: "v5-control", prompt: "Control", previewPath: "controls/control.html", capturePaths: [], digest: digest(html) }] }));
  await writeFile(join(root, "mcp-control-captures.json"), JSON.stringify({ schemaVersion: 1,
    items: [{ itemId: "control", artifactDigest: digest(html), capturePaths }] }));
  await writeFile(join(root, "canary-report.json"), JSON.stringify({ authoredCandidateDistributions: { latencyMs: { median: 1 }, costUsd: { median: 0 } },
    authoredRatio: 0.5, inheritedRatio: 0.5, escapeFrequency: 0 }));
  await writeFile(join(root, "labels", "reviewer-a", "one.json"), "{}");
  const frozen = await freezeAsaControlStudy(root, { v5: 1, governedV7: 0 });
  assert.equal(frozen.complete, true);
  assert.deepEqual(frozen.items[0]?.capturePaths, capturePaths);
  assert.match(frozen.items[0]?.visualDigest ?? "", /^sha256:[a-f0-9]{64}$/);
});

test("control freeze rejects metric-shaped strings and inconsistent ratios", async () => {
  const root = await mkdtemp(join(tmpdir(), "asa-control-freeze-metrics-"));
  await mkdir(join(root, "controls"), { recursive: true });
  await mkdir(join(root, "labels", "reviewer-a"), { recursive: true });
  const html = "<!doctype html><title>control</title>";
  await writeFile(join(root, "controls", "control.html"), html);
  await writeFile(join(root, "controls", "capture.png"), "pixels");
  await writeFile(join(root, "manifest.json"), JSON.stringify({ batchId: "test", models: { author: {}, visualJudge: {} },
    items: [{ itemId: "control", source: "v5-control", prompt: "Control", previewPath: "controls/control.html",
      capturePaths: ["controls/capture.png"], digest: digest(html) }] }));
  await writeFile(join(root, "canary-report.json"), JSON.stringify({ authoredCandidateDistributions: { latencyMs: {}, costUsd: {} },
    authoredRatio: "0.5", inheritedRatio: 0.7, escapeFrequency: "zero" }));
  await writeFile(join(root, "labels", "reviewer-a", "one.json"), "{}");
  const frozen = await freezeAsaControlStudy(root, { v5: 1, governedV7: 0 });
  assert.equal(frozen.evidence.authorshipMetricsPresent, false);
  assert.equal(frozen.evidence.escapeMetricsPresent, false);
  assert.ok(frozen.blockers.includes("AUTHORSHIP_RATIO_EVIDENCE_MISSING"));
  assert.ok(frozen.blockers.includes("ESCAPE_FREQUENCY_EVIDENCE_MISSING"));
});
