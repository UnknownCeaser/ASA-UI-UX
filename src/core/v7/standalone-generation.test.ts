/**
 * The standalone path's whole point is that V7 reaches a served page without V6. These tests pin
 * that (no V6 call is reachable from here at all), and pin every refusal path, because a generator
 * that silently publishes an ungated page would be worse than the coupling it replaces.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { runStandaloneV7Generation, type StandaloneV7Deps } from "./standalone-generation.js";
import { JobCostMeter } from "../generation/cost-meter.js";

const COST = new JobCostMeter().snapshot();

function artifactResult(overrides: Record<string, unknown> = {}) {
  return {
    status: "complete" as const,
    artifact: { manifest: { runId: "v7_test" }, manifestKey: "key/manifest.json" },
    authoring: null,
    visualDistinctiveness: null,
    artistryRepairs: [],
    cost: COST,
    ...overrides,
  };
}

/** Every external effect is captured rather than performed. */
function harness(extra: Partial<StandaloneV7Deps> = {}) {
  const calls = { saved: [] as unknown[], published: [] as unknown[], persisted: [] as unknown[], generated: [] as unknown[] };
  const deps: StandaloneV7Deps = {
    mode: "direct",
    registerMode: "active",
    createIdentityTake: async () => null,
    chooseArchetype: async () => "swiss-modernist",
    runGeneration: (async (input: unknown) => {
      calls.generated.push(input);
      return artifactResult();
    }) as never,
    readArtifact: async () => ({
      html: "<!doctype html><html><body>v7</body></html>",
      document: { id: "page_1", identity: { archetypeId: "swiss-modernist" }, style: { registerId: "basel-severe" } },
      artistry: { decision: "accepted", rendered: { candidates: [{ archetypeId: "swiss-modernist", candidateId: "c1", status: "accepted" }] } } as never,
      manifest: { runId: "v7_test" },
    }),
    persistDesignHtml: async (id, html) => { calls.persisted.push({ id, bytes: html.length }); return `designs/${id}.html`; },
    saveDesignRow: async (params) => { calls.saved.push(params); },
    publish: async (params) => { calls.published.push(params); },
    manifestDigest: () => "sha256:testdigest",
    ...extra,
  };
  return { deps, calls };
}

test("generates from a prompt alone and publishes, with no v6 run", async () => {
  const { deps, calls } = harness();
  const result = await runStandaloneV7Generation({ prompt: "a marketing site for a telemetry product" }, deps);
  assert.equal(result.status, "complete");
  if (result.status !== "complete") return;
  assert.equal(result.published, true);
  assert.equal(result.archetypeId, "swiss-modernist");
  assert.equal(calls.saved.length, 1);
  assert.equal(calls.published.length, 1);
  // The generator received a resolved design system it produced itself — not one handed over by v6.
  const generated = calls.generated[0] as { designSystem?: { meta?: { archetypeId?: string } }; prompt?: string };
  assert.equal(generated.designSystem?.meta?.archetypeId, "swiss-modernist");
  assert.equal(generated.prompt, "a marketing site for a telemetry product");
});

test("an explicit archetype skips selection entirely (no LLM call for the family)", async () => {
  let chooseCalled = 0;
  const { deps } = harness({ chooseArchetype: async () => { chooseCalled += 1; return "swiss-modernist"; } });
  const result = await runStandaloneV7Generation({ prompt: "p", archetypeId: "steampunk" }, deps);
  assert.equal(chooseCalled, 0);
  assert.equal(result.status === "complete" && result.archetypeId, "steampunk");
});

test("the same prompt and seed resolve the same identity; a different seed diverges", async () => {
  const runs: Record<string, unknown>[] = [];
  const { deps } = harness({
    runGeneration: (async (input: Record<string, unknown>) => { runs.push(input); return artifactResult(); }) as never,
  });
  await runStandaloneV7Generation({ prompt: "p", archetypeId: "swiss-modernist", designId: "d1", variantSeed: 0 }, deps);
  await runStandaloneV7Generation({ prompt: "p", archetypeId: "swiss-modernist", designId: "d1", variantSeed: 0 }, deps);
  await runStandaloneV7Generation({ prompt: "p", archetypeId: "swiss-modernist", designId: "d1", variantSeed: 3 }, deps);
  const tokensOf = (index: number) => JSON.stringify((runs[index] as { designSystem: { tokens: unknown } }).designSystem.tokens);
  assert.equal(tokensOf(0), tokensOf(1), "same seed must resolve the same identity");
  assert.notEqual(tokensOf(0), tokensOf(2), "a different seed must diverge");
});

test("the creative-director take is locked into the standalone V7 design system", async () => {
  const { deps, calls } = harness({
    createIdentityTake: async () => ({
      name: "Telemetry in Red",
      concept: "One signal line cuts through the field",
      techniques: ["Offset evidence rail", "Overscale trace labels"],
      palette: { bg: "#ffffff", fg: "#111111", accent: "#cc0000", muted: "#555555", surface: "#f4f4f4" },
      displayFace: "Arial",
      voice: { tone: "precise and terse" },
      antiPatterns: ["generic dashboard cards"],
      layoutVariant: 1,
    }),
  });
  const result = await runStandaloneV7Generation({ prompt: "p", archetypeId: "swiss-modernist", designId: "authored" }, deps);
  assert.equal(result.status, "complete");
  const generated = calls.generated[0] as { designSystem: {
    meta: { name: string };
    brief: string;
    tokens: { color: { accent: { hex: string } }; typography: { displayFamily: { family: string[] } } };
    voice?: { tone?: string };
    antiPatterns?: string[];
    layout?: { variantId?: string };
  } };
  assert.equal(generated.designSystem.meta.name, "Telemetry in Red");
  assert.match(generated.designSystem.brief, /One signal line cuts through the field/);
  assert.equal(generated.designSystem.tokens.color.accent.hex, "#cc0000");
  assert.equal(generated.designSystem.tokens.typography.displayFamily.family[0], "Arial");
  assert.equal(generated.designSystem.voice?.tone, "precise and terse");
  assert.deepEqual(generated.designSystem.antiPatterns, ["generic dashboard cards"]);
  assert.ok(generated.designSystem.layout?.variantId);
});

test("an unknown archetype is refused before any generation", async () => {
  let generated = 0;
  const { deps } = harness({ runGeneration: (async () => { generated += 1; return artifactResult(); }) as never });
  const result = await runStandaloneV7Generation({ prompt: "p", archetypeId: "not-a-family" }, deps);
  assert.equal(result.status, "skipped");
  assert.equal(generated, 0);
});

test("mode=off disables the standalone path too (the kill switch stays honoured)", async () => {
  const { deps, calls } = harness({ mode: "off" });
  const result = await runStandaloneV7Generation({ prompt: "p", archetypeId: "swiss-modernist" }, deps);
  assert.equal(result.status, "disabled");
  assert.equal(calls.generated.length, 0);
});

test("a gate-rejected run still writes an inspectable design row and never publishes", async () => {
  const { deps, calls } = harness({
    runGeneration: (async () => ({
      status: "rejected" as const,
      reason: "failed the Phase 3 rendered distinctiveness gate",
      artifact: { manifest: { runId: "v7_test" }, manifestKey: "key/manifest.json" },
      authoring: null,
      visualDistinctiveness: {},
      artistryRepairs: [],
      cost: COST,
    })) as never,
  });
  const result = await runStandaloneV7Generation({ prompt: "p", archetypeId: "swiss-modernist" }, deps);
  assert.equal(result.status, "rejected");
  assert.equal(result.status === "rejected" && result.published, false);
  assert.equal(calls.saved.length, 1, "the row must exist so a refusal can be inspected");
  assert.equal(calls.published.length, 0, "a rejected run must never reach publication");
});

test("a generation failure reports the error and publishes nothing", async () => {
  const { deps, calls } = harness({
    runGeneration: (async () => ({ status: "failed" as const, error: "provider exploded" })) as never,
  });
  const result = await runStandaloneV7Generation({ prompt: "p", archetypeId: "swiss-modernist" }, deps);
  assert.equal(result.status, "failed");
  assert.equal(result.status === "failed" && result.error, "provider exploded");
  assert.equal(calls.published.length, 0);
});

test("a thrown dependency becomes a failed status, never an exception", async () => {
  const { deps } = harness({ persistDesignHtml: async () => { throw new Error("object store down"); } });
  const result = await runStandaloneV7Generation({ prompt: "p", archetypeId: "swiss-modernist" }, deps);
  assert.equal(result.status, "failed");
  assert.match(result.status === "failed" ? result.error : "", /object store down/);
});

test("an artifact with no renderable html fails rather than writing an empty design", async () => {
  const { deps, calls } = harness({ readArtifact: async () => undefined });
  const result = await runStandaloneV7Generation({ prompt: "p", archetypeId: "swiss-modernist" }, deps);
  assert.equal(result.status, "failed");
  assert.equal(calls.saved.length, 0);
  assert.equal(calls.published.length, 0);
});

test("register mode 'measure' blocks publication even when the artifact passed the gate", () => {
  // The publication boundary is independent of the rendered gate: an accepted artifact still may not
  // become the active customer-facing design until the operator has opted the registers in.
  return (async () => {
    const { deps, calls } = harness({ registerMode: "measure" });
    const result = await runStandaloneV7Generation({ prompt: "p", archetypeId: "swiss-modernist" }, deps);
    assert.equal(result.status, "complete");
    assert.equal(result.status === "complete" && result.published, false);
    assert.deepEqual(result.status === "complete" ? result.publishBlockers : [], ["REGISTER_MODE_MEASURE"]);
    assert.equal(calls.published.length, 0);
    assert.equal(calls.saved.length, 1, "the design is still written; only publication is withheld");
  })();
});
