import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";
import { LocalObjectStore } from "../../storage/local-store.js";
import type { PutOptions } from "../../storage/types.js";
import { canonicalV7Json } from "./artifacts.js";
import { archiveAsaControlStudy } from "./control-archive.js";
import { freezeAsaControlStudy } from "./control-freeze.js";

const digest = (value: string) => `sha256:${createHash("sha256").update(value).digest("hex")}`;

test("control archive verifies source bytes and commits the freeze manifest last", async () => {
  const scratch = await mkdtemp(join(tmpdir(), "asa-control-archive-"));
  const root = join(scratch, "study");
  await mkdir(join(root, "controls"), { recursive: true });
  await mkdir(join(root, "labels", "reviewer-a"), { recursive: true });
  const html = "<!doctype html><title>control</title>";
  await writeFile(join(root, "controls", "control.html"), html);
  await writeFile(join(root, "controls", "capture.png"), "capture");
  await writeFile(join(root, "manifest.json"), JSON.stringify({ batchId: "test", models: { author: {}, visualJudge: {} },
    items: [{ itemId: "control", source: "v5-control", prompt: "Control", previewPath: "controls/control.html",
      capturePaths: ["controls/capture.png"], digest: digest(html) }] }));
  await writeFile(join(root, "canary-report.json"), JSON.stringify({ authoredCandidateDistributions: { latencyMs: {}, costUsd: {} },
    authoredRatio: 0.5, inheritedRatio: 0.5, escapeFrequency: 0 }));
  await writeFile(join(root, "labels", "reviewer-a", "one.json"), "{}");
  const frozen = await freezeAsaControlStudy(root, { v5: 1, governedV7: 0 });
  class RecordingStore extends LocalObjectStore {
    readonly puts: string[] = [];
    override async put(key: string, body: Buffer | string, options?: PutOptions): Promise<void> {
      this.puts.push(key);
      await super.put(key, body, options);
    }
  }
  const store = new RecordingStore(join(scratch, "objects"));
  const receipt = await archiveAsaControlStudy(store, root, frozen);
  assert.equal(receipt.complete, true);
  assert.equal(receipt.files, frozen.files.length);
  assert.ok(store.puts.at(-1)?.endsWith("freeze-manifest.json"));
  assert.equal((await store.get(`${receipt.objectPrefix}freeze-manifest.json`))?.toString(), canonicalV7Json(frozen));
  const firstPutCount = store.puts.length;
  const repeated = await archiveAsaControlStudy(store, root, frozen);
  assert.deepEqual(repeated, receipt);
  assert.equal(store.puts.length, firstPutCount);
  await writeFile(join(root, "controls", "control.html"), "changed");
  await assert.rejects(() => archiveAsaControlStudy(store, root, frozen), /source changed before archive/);
});
