/**
 * Presence — the authored/inherited split, and the line between the two kinds of gate.
 *
 * The ratchet at the bottom of this file is the important one: LEGALITY must keep reading the
 * resolved document. A visitor sees the resolution, so a contrast or fit check that started reading
 * `origin` would stop checking the page that ships. Only TASTE reads what was authored.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import type { PageNode } from "./contracts.js";
import { compilePageDocument } from "./compiler.js";
import { marketingFixture } from "./fixtures.js";
import { getArchetypeRegister } from "./profiles.js";

const ARCHETYPE = "brutalist-maximalist";

function compiled(mutate: (nodes: PageNode[]) => void = () => {}) {
  const document = marketingFixture(ARCHETYPE);
  mutate(document.nodes);
  const result = compilePageDocument(document);
  const page = result.ok ? result.page : undefined;
  if (!page) throw new Error("fixture is expected to compile");
  return page;
}

function heroVariants(): readonly string[] {
  const register = getArchetypeRegister(ARCHETYPE, marketingFixture(ARCHETYPE).style.registerId);
  const recipe = register?.recipes["Hero"];
  if (!recipe) throw new Error("the fixture register is expected to carry a Hero recipe");
  return [recipe.defaultVariant, ...recipe.allowedVariants];
}

test("an omitted variant is inherited; a written one is authored", () => {
  const inherited = compiled();
  assert.equal(inherited.nodes[1]?.origin.variant, "inherited");

  const chosen = heroVariants()[1] ?? heroVariants()[0]!;
  const authored = compiled((nodes) => {
    nodes[1]!.variant = chosen;
  });
  assert.equal(authored.nodes[1]?.origin.variant, "authored");
});

test("restating the register's own default is still authorship — presence, not divergence", () => {
  const page = compiled((nodes) => {
    nodes[1]!.variant = heroVariants()[0]!;
  });
  assert.equal(page.nodes[1]?.origin.variant, "authored");
  // Whether that choice DEPARTED from the register is a different question, answered by
  // register-divergence.ts. Conflating the two is how "the author typed it" became "the author
  // decided it".
});

test("marks read absent until one actually changes the rendering", () => {
  assert.equal(compiled().nodes[0]?.origin.marks, "absent");
  assert.equal(
    compiled((nodes) => {
      nodes[0]!.marks = { edge: "none", emphasis: "none" };
    }).nodes[0]?.origin.marks,
    "absent",
    "an axis explicitly set to none is the default and is not a decision",
  );
  assert.equal(
    compiled((nodes) => {
      nodes[0]!.marks = { edge: "ruled" };
    }).nodes[0]?.origin.marks,
    "authored",
  );
});

test("flow placement is the absence of a placement decision", () => {
  assert.equal(compiled().nodes[0]?.origin.placement, "absent");
  assert.equal(
    compiled((nodes) => {
      nodes[0]!.placement = "flow";
    }).nodes[0]?.origin.placement,
    "absent",
  );
  assert.equal(
    compiled((nodes) => {
      nodes[0]!.placement = "full-bleed";
    }).nodes[0]?.origin.placement,
    "authored",
  );
});

test("a declared anchor is authorship", () => {
  assert.equal(compiled().nodes[2]?.origin.anchor, "absent");
  assert.equal(
    compiled((nodes) => {
      nodes[2]!.anchor = "process";
    }).nodes[2]?.origin.anchor,
    "authored",
  );
});

test("slot children carry origin too — resolution reaches all the way down", () => {
  const page = compiled((nodes) => {
    nodes.push({
      id: "stack_probe",
      component: "Stack",
      componentVersion: 1,
      props: { gap: "md", align: "start" },
      slots: {
        children: [
          {
            id: "text_probe",
            component: "Text",
            componentVersion: 1,
            variant: "caption",
            props: { text: "A probe paragraph long enough to read as real supporting copy on the page." },
          },
        ],
      },
    });
  });
  const stack = page.nodes.find((node) => node.id === "stack_probe");
  assert.equal(stack?.origin.variant, "inherited");
  assert.equal(stack?.slots.children?.[0]?.origin.variant, "authored");
});

test("RATCHET: legality still reads the resolved document, not the authored set", () => {
  const page = compiled();
  const hero = page.nodes[1];
  assert.equal(hero?.origin.variant, "inherited");
  // The variant is inherited and the compiled node still carries the RESOLVED value, because that is
  // what renders and therefore what every legality gate must judge. If this ever reads undefined or
  // a sentinel, a whole class of gate has quietly stopped checking the page that ships.
  assert.equal(typeof hero?.variant, "string");
  assert.ok((hero?.variant?.length ?? 0) > 0);
  assert.ok(hero?.recipe.allowedVariants.includes(hero.variant));
});
