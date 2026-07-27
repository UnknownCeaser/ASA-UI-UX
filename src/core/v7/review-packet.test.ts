import assert from "node:assert/strict";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import type { V7BlindedAssignment, V7StudyItem } from "./calibration-study.js";
import { loadV7ReviewPacket } from "./review-packet.js";

const item: V7StudyItem = {
  itemId: "basel-severe-marketing",
  source: "v7-calibration",
  archetypeId: "swiss-modernist",
  registerId: "basel-severe",
  prompt: "Build a precise product page.",
  previewPath: "page.html",
  capturePaths: ["narrow.png", "medium.png", "wide.png"],
  digest: "sha256:test",
};
const assignment: V7BlindedAssignment = {
  schemaVersion: 1,
  batchId: "batch-1",
  reviewerId: "reviewer-a",
  rubricVersion: 1,
  items: [{
    blindId: "0123456789abcdef",
    itemId: item.itemId,
    archetypeId: item.archetypeId,
    registerId: "basel-severe",
    prompt: item.prompt,
  }],
};

test("review packet loader reads embedded register-canary assignments", async () => {
  const root = await mkdtemp(join(tmpdir(), "asa-v7-review-"));
  try {
    await writeFile(join(root, "canary-manifest.json"), JSON.stringify({
      schemaVersion: 1,
      batchId: "batch-1",
      state: "awaiting-human-review",
      mechanicalGate: "passed",
      externalApiCalls: 0,
      policy: {},
      items: [item],
      assignments: [assignment],
    }));
    const packet = await loadV7ReviewPacket(root, "batch-1", "reviewer-a");
    assert.equal(packet.kind, "register-canary");
    assert.equal(packet.assignment.items[0]?.registerId, "basel-severe");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("review packet loader remains compatible with calibration-study packets", async () => {
  const root = await mkdtemp(join(tmpdir(), "asa-v7-review-"));
  try {
    await mkdir(join(root, "assignments"));
    await writeFile(join(root, "manifest.json"), JSON.stringify({ schemaVersion: 1, batchId: "batch-1", items: [item] }));
    await writeFile(join(root, "assignments", "reviewer-a.json"), JSON.stringify(assignment));
    const packet = await loadV7ReviewPacket(root, "batch-1", "reviewer-a");
    assert.equal(packet.kind, "calibration-study");
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("review packet loader rejects assignments that reference missing items", async () => {
  const root = await mkdtemp(join(tmpdir(), "asa-v7-review-"));
  try {
    await writeFile(join(root, "canary-manifest.json"), JSON.stringify({
      schemaVersion: 1,
      batchId: "batch-1",
      items: [],
      assignments: [assignment],
    }));
    await assert.rejects(loadV7ReviewPacket(root, "batch-1", "reviewer-a"), /missing from the manifest/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});

test("rubric-v3 packets fail closed without full-page and section evidence", async () => {
  const root = await mkdtemp(join(tmpdir(), "asa-v7-review-"));
  try {
    await writeFile(join(root, "canary-manifest.json"), JSON.stringify({
      schemaVersion: 1, batchId: "batch-1", items: [{ ...item, visualDigest: `sha256:${"a".repeat(64)}` }],
      assignments: [{ ...assignment, rubricVersion: 3 }],
    }));
    await assert.rejects(loadV7ReviewPacket(root, "batch-1", "reviewer-a"), /whole-page evidence/);
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
