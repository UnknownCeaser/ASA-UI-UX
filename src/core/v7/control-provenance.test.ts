import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { recoverAsaControlProvenance } from "./control-provenance.js";

const digest = (value: string | Buffer) => `sha256:${createHash("sha256").update(value).digest("hex")}`;

test("control provenance is recovered only through digest-bound immutable run lineage", async () => {
  const root = await mkdtemp(join(tmpdir(), "asa-control-provenance-"));
  const studyRoot = join(root, "study");
  const runsRoot = join(root, "runs");
  const runId = "run-1";
  const runRoot = join(runsRoot, runId);
  await mkdir(join(studyRoot, "v7"), { recursive: true });
  await mkdir(runRoot, { recursive: true });
  const html = "<!doctype html><title>control</title>";
  const document = JSON.stringify({ artistry: {}, nodes: [
    { id: "inherited", component: "Hero", props: {} },
    { id: "authored", component: "CTA", variant: "boxed", props: {} },
  ] });
  const compiled = JSON.stringify({ nodes: [
    { id: "inherited", slots: {} }, { id: "authored", slots: {} },
  ] });
  const provenance = JSON.stringify({ runId });
  await writeFile(join(studyRoot, "v7", "page.html"), html);
  await writeFile(join(runRoot, "document.json"), document);
  await writeFile(join(runRoot, "compiled.json"), compiled);
  await writeFile(join(runRoot, "provenance.json"), provenance);
  const runManifest = JSON.stringify({ schemaVersion: 3, status: "complete", runId, tenantId: "calibration_v5", objects: {
    document: { digest: digest(document) }, compiled: { digest: digest(compiled) }, provenance: { digest: digest(provenance) }, html: { digest: digest(html) },
  } });
  await writeFile(join(runRoot, "manifest.json"), runManifest);
  await writeFile(join(studyRoot, "manifest.json"), JSON.stringify({ items: [{ itemId: "item", source: "v7-calibration", runId,
    digest: digest(runManifest), previewPath: "v7/page.html" }] }));
  const recovered = await recoverAsaControlProvenance(studyRoot, runsRoot, "calibration_v5");
  assert.deepEqual(recovered.aggregate, { nodeCount: 2, authoredNodes: 1, inheritedNodes: 1, authoredRatio: 0.5,
    inheritedRatio: 0.5, documents: 1, escapeCount: 0, escapeFrequency: 0 });
  await writeFile(join(runRoot, "document.json"), `${document} `);
  await assert.rejects(() => recoverAsaControlProvenance(studyRoot, runsRoot, "calibration_v5"), /document digest mismatch/);
  assert.notEqual(digest(await readFile(join(runRoot, "document.json"))), recovered.items[0]?.documentDigest);
});
