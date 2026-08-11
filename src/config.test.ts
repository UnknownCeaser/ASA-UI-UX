import assert from "node:assert/strict";
import test from "node:test";
import { v7ShadowConfig } from "./config.js";

function withV7Env(values: Record<string, string>, run: () => void): void {
  const keys = ["ASA_V7_MODE", "ASA_V7_DISTINCTIVENESS_MODE", "ASA_V7_AUTHOR_MODE", "ASA_V7_REGISTER_MODE", "ASA_V7_SEED_MODE", "DESIGNS_ORIGIN_ROUTING"] as const;
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    keys.forEach((key) => delete process.env[key]);
    Object.assign(process.env, values);
    run();
  } finally {
    keys.forEach((key) => {
      const value = previous[key];
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    });
  }
}

test("direct v7 API mode accepts an ungated distinctiveness dial", () => {
  // Formerly a refusal. `measure` keeps every mechanical pixel gate while skipping the judge,
  // repairs, and verdict — the operator's dial for local iteration, warned once rather than blocked.
  withV7Env({ ASA_V7_MODE: "direct", ASA_V7_DISTINCTIVENESS_MODE: "measure" }, () => {
    const config = v7ShadowConfig();
    assert.equal(config.mode, "direct");
    assert.equal(config.distinctivenessMode, "measure");
  });
  withV7Env({ ASA_V7_MODE: "direct", ASA_V7_DISTINCTIVENESS_MODE: "gate" }, () => {
    assert.equal(v7ShadowConfig().mode, "direct");
  });
  withV7Env({ ASA_V7_MODE: "direct", ASA_V7_DISTINCTIVENESS_MODE: "gate", DESIGNS_ORIGIN_ROUTING: "legacy-v6-edge" }, () => {
    assert.throws(() => v7ShadowConfig(), /publication-aware edge/);
  });
});

test("register rollout defaults fail-closed to measure and accepts only governed modes", () => {
  withV7Env({}, () => assert.equal(v7ShadowConfig().registerMode, "measure"));
  withV7Env({ ASA_V7_REGISTER_MODE: "canonical" }, () => assert.equal(v7ShadowConfig().registerMode, "canonical"));
  withV7Env({ ASA_V7_REGISTER_MODE: "measure" }, () => assert.equal(v7ShadowConfig().registerMode, "measure"));
  withV7Env({ ASA_V7_REGISTER_MODE: "active" }, () => assert.equal(v7ShadowConfig().registerMode, "active"));
  withV7Env({ ASA_V7_REGISTER_MODE: "unbounded" }, () => assert.throws(() => v7ShadowConfig(), /ASA_V7_REGISTER_MODE/));
  withV7Env({ ASA_V7_SEED_MODE: "blueprint" }, () => assert.equal(v7ShadowConfig().seedMode, "blueprint"));
  withV7Env({ ASA_V7_SEED_MODE: "brief" }, () => assert.equal(v7ShadowConfig().seedMode, "brief"));
  withV7Env({ ASA_V7_SEED_MODE: "empty" }, () => assert.throws(() => v7ShadowConfig(), /ASA_V7_SEED_MODE/));
});
