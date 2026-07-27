import { test } from "node:test";
import assert from "node:assert/strict";
import {
  V7_BENCH_POSITIVE_CONTROL_EMBEDDINGS,
  validateV7BenchPositiveControlEmbeddings,
} from "./bench-positive-control-embedding.js";

test("Bench family controls map once each to semantically compatible ASA registers", () => {
  assert.deepEqual(validateV7BenchPositiveControlEmbeddings(), []);
  assert.equal(V7_BENCH_POSITIVE_CONTROL_EMBEDDINGS.length, 8);
  assert.equal(new Set(V7_BENCH_POSITIVE_CONTROL_EMBEDDINGS.map((item) => item.controlId)).size, 8);
  assert.equal(new Set(V7_BENCH_POSITIVE_CONTROL_EMBEDDINGS.map((item) => item.benchFamilyId)).size, 8);
});
