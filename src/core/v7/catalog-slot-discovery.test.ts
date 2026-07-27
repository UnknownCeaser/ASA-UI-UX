/**
 * A container component is only usable if the agent knows its slot key: `addNode` addresses children
 * by `{ parentId, slot }`, and the key appears nowhere else in the authoring surface. `CatalogCandidate`
 * carried propsSchema, variants, and assetSlots but not `slots`, so every container was retrievable and
 * unfillable.
 *
 * The round-3 subagent study is the evidence. Of four independent authors given a reachable `Field`:
 * two declined it, both citing undisclosed slot names; one recovered the key by reading
 * `src/core/v7/catalog.ts`; one guessed `"children"` from prose and sequenced the call last to limit the
 * blast radius of being wrong. None of those is the intended surface.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { V7_COMPONENT_CATALOG } from "./catalog.js";
import { retrieveCatalogForIntent } from "./retrieval.js";
import { createFallbackIntentPlan } from "./intent.js";
import { authorPageDocument } from "./authoring-session.js";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { ARCHETYPE_PROFILES } from "./profiles.js";

const PROMPT =
  "Create a marketing site for Trace North, an observability platform that helps engineering teams understand distributed systems, compare incidents, and start a technical trial.";

/** Every catalog component that declares at least one child slot. */
const CONTAINERS = V7_COMPONENT_CATALOG.list().filter((definition) => Object.keys(definition.slots).length > 0);

test("the catalog still has containers to discover", () => {
  // Guards the rest of this file against silently passing if slots are ever removed from the catalog.
  assert.ok(CONTAINERS.length > 0, "no component declares a child slot");
  assert.ok(CONTAINERS.some((definition) => definition.name === "Field"), "Field no longer declares a slot");
});

test("retrieval carries each container's slots verbatim from the definition", () => {
  const plan = createFallbackIntentPlan(PROMPT);
  for (const profile of ARCHETYPE_PROFILES) {
    const result = retrieveCatalogForIntent(plan, profile.archetypeId, { limit: 64 });
    for (const candidate of result.candidates) {
      const definition = V7_COMPONENT_CATALOG.get(candidate.component)!;
      assert.deepEqual(
        candidate.slots,
        definition.slots,
        `${profile.archetypeId}/${candidate.component} does not carry its definition slots`,
      );
    }
  }
});

test("a retrieved container names its slot key, min, max, and permitted children", () => {
  const plan = createFallbackIntentPlan(PROMPT);
  const profile = ARCHETYPE_PROFILES.find((candidate) =>
    Object.keys(candidate.recipes).some((name) => V7_COMPONENT_CATALOG.get(name)?.slots.children))!;
  const result = retrieveCatalogForIntent(plan, profile.archetypeId, { limit: 64 });
  const container = result.candidates.find((candidate) => Object.keys(candidate.slots).length > 0);
  assert.ok(container, `no container was retrieved for ${profile.archetypeId}`);
  const [name, slot] = Object.entries(container.slots)[0]!;
  assert.ok(name.length > 0, "the slot key is what addNode needs; an unnamed slot is unusable");
  assert.ok(slot.description.length > 0);
  assert.ok(Number.isInteger(slot.min) && Number.isInteger(slot.max) && slot.min <= slot.max);
  assert.ok(slot.allowedComponents.length > 0, "a slot admitting nothing cannot be filled");
});

test("the authoring system prompt names every slot key an author would need", async () => {
  // The end-to-end assertion: whatever retrieval carries is worthless if the prompt drops it. Captured
  // through the same runAgent seam the subagent harness uses, so this is the real prompt text.
  const archetypeId = "dimensional-chrome";
  const archetype = getArchetype(archetypeId)!;
  const registerId = ARCHETYPE_PROFILES.find((candidate) => candidate.archetypeId === archetypeId)!.registers[0]!.id;
  resolveDesignSystem(archetype, { id: "ds_slot_discovery", prompt: PROMPT });
  let systemPrompt = "";
  await authorPageDocument({
    prompt: PROMPT,
    intent: createFallbackIntentPlan(PROMPT),
    identity: { archetypeId, designSystemId: "ds_slot_discovery", version: 1 },
    styleIntent: { archetypeId, registerId },
    styleSelectionMode: "lock",
    styleSelectionSource: "bias",
  }, {
    runAgent: async (context) => {
      systemPrompt = context.systemPrompt;
      return { summary: "context capture only", toolCalls: [] };
    },
  });
  assert.ok(systemPrompt.length > 0, "no system prompt was captured");

  // The catalog block is delimited by its own headings; the prompt embeds several other JSON blocks.
  const start = systemPrompt.indexOf("Compatible catalog (lock ");
  assert.notEqual(start, -1, "the prompt no longer labels its catalog block");
  const open = systemPrompt.indexOf("[", start);
  const end = systemPrompt.indexOf("\n\nRequired artistry policy:", open);
  assert.notEqual(end, -1, "the catalog block's terminator moved");
  const catalogued = JSON.parse(systemPrompt.slice(open, end)) as
    Array<{ component: string; slots?: Record<string, { description: string; min: number; max: number }> }>;
  assert.ok(Array.isArray(catalogued) && catalogued.length > 0, "the prompt does not carry a parseable catalog");
  for (const entry of catalogued) {
    const definition = V7_COMPONENT_CATALOG.get(entry.component);
    if (!definition) continue;
    const expected = Object.keys(definition.slots);
    if (expected.length === 0) {
      // Non-containers must not emit an empty object; it is pure prompt noise across 28 components.
      assert.equal(entry.slots, undefined, `${entry.component} emits an empty slots object`);
      continue;
    }
    assert.deepEqual(Object.keys(entry.slots ?? {}), expected, `${entry.component} lost its slot keys in the prompt`);
  }
});

test("a node the author just created is editable, and so is a slot child", async () => {
  // `setProps` pins nodeId to a const union of existing ids. Built once at bundle time it made every
  // `addNode` result permanently uneditable, and slot children unaddressable at any point. Two of four
  // round-4 authors derived this from the schemas and changed their compositions to avoid it.
  const archetypeId = "dimensional-chrome";
  const registerId = ARCHETYPE_PROFILES.find((candidate) => candidate.archetypeId === archetypeId)!.registers[0]!.id;
  const ids: string[] = [];
  await authorPageDocument({
    prompt: PROMPT,
    intent: createFallbackIntentPlan(PROMPT),
    identity: { archetypeId, designSystemId: "ds_live_schema", version: 1 },
    styleIntent: { archetypeId, registerId },
    styleSelectionMode: "lock",
    styleSelectionSource: "bias",
  }, {
    runAgent: async (context) => {
      const tool = (name: string) => context.tools.find((item) => item.name === name)! as unknown as {
        parameters: unknown; execute: (id: string, args: unknown) => Promise<{ content: { text: string }[] }>;
      };
      const addressable = () => JSON.stringify((tool("setProps") as { parameters: unknown }).parameters);
      await tool("commitStyleChoice").execute("c", { registerId, axes: {}, rationale: "live schema check" });
      assert.ok(!addressable().includes("field_live"), "the new ids exist before they were created");
      await tool("addNode").execute("a", {
        node: {
          id: "field_live", component: "Field", componentVersion: 1, variant: "flush",
          props: { spans: [7, 5], gap: "md", align: "stretch" },
          slots: { children: [
            { id: "live_a", component: "Text", componentVersion: 1, props: { text: "A governed paragraph." } },
            { id: "live_b", component: "Text", componentVersion: 1, props: { text: "A second governed paragraph." } },
          ] },
        },
      });
      // Both the created container and its slot child must now be addressable...
      assert.ok(addressable().includes("field_live"), "a created node is still unaddressable");
      assert.ok(addressable().includes("live_a"), "a slot child is still unaddressable");
      // ...and the edit must actually apply, not merely validate.
      const edited = await tool("setProps").execute("s", { nodeId: "live_a", props: { text: "Rebalanced after creation." } });
      ids.push(edited.content[0]!.text);
      return { summary: "live schema check", toolCalls: [] };
    },
  });
  assert.match(ids[0] ?? "", /accepted/, `editing a created node was refused: ${ids[0]}`);
});
