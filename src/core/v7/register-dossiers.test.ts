/**
 * Register dossiers: the loader, and the ratchet that keeps a dossier from teaching an illegal move.
 *
 * The guarantee borrowed from the bench tool skills is the whole reason this is a system rather than
 * a pile of advice — a tool skill's exemplars are validated against the real TypeBox schema, so a
 * skill can never teach an invalid call. A register dossier is held to the same standard against the
 * live register: every component and variant it names has to be one this register actually admits.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  allRegisterDossiers,
  formatRegisterDossier,
  parseRegisterDossier,
  renderRegisterDossier,
  V7_DOSSIER_CHAR_CAP,
} from "./register-dossiers.js";
import { ARCHETYPE_PROFILES } from "./profiles.js";
import { V7_COMPONENT_CATALOG } from "./catalog.js";

const REGISTERS = ARCHETYPE_PROFILES.flatMap((profile) => profile.registers);
const REAL = REGISTERS[0]!.id;

function parse(source: string) {
  const errors: string[] = [];
  return { dossier: parseRegisterDossier(source, "probe.md", errors), errors };
}

test("a dossier needs frontmatter, a real register, and a body", () => {
  const good = parse(`---\nregister: ${REAL}\nsummary: One line\n---\nCompose it like this.`);
  assert.deepEqual(good.errors, []);
  assert.equal(good.dossier?.register, REAL);
  assert.equal(good.dossier?.summary, "One line");
  assert.equal(good.dossier?.body, "Compose it like this.");

  // Each rejection names its own cause, because these surface as boot warnings a human has to act on.
  assert.equal(parse("no frontmatter at all").dossier, null);
  assert.match(parse("no frontmatter at all").errors[0]!, /frontmatter/i);

  const unknown = parse("---\nregister: not-a-real-register\n---\nBody.");
  assert.equal(unknown.dossier, null);
  assert.match(unknown.errors[0]!, /not a register in the corpus/);

  const empty = parse(`---\nregister: ${REAL}\n---\n   `);
  assert.equal(empty.dossier, null);
  assert.match(empty.errors[0]!, /teaches nothing/);
});

test("a dossier is capped, and an absent one costs nothing at all", () => {
  const long = { register: REAL, body: "x".repeat(V7_DOSSIER_CHAR_CAP + 500) };
  const rendered = formatRegisterDossier(long);
  assert.ok(rendered.length < V7_DOSSIER_CHAR_CAP + 200, "a dossier may not crowd out the catalog");
  assert.match(rendered, /…$/, "truncation must be visible, not silent");

  // The zero state: no dossier means the prompt is byte-identical to one written before this existed.
  assert.equal(renderRegisterDossier("not-a-real-register"), "");
  assert.equal(renderRegisterDossier(undefined), "");
});

/**
 * The ratchet. A dossier that names a component the register cannot use, or a variant it does not
 * admit, is teaching a move the compiler will refuse — advice that costs the author a rejection.
 * Vacuous while no dossiers ship, real the moment one does.
 */
test("no dossier teaches a move its own register cannot make", () => {
  const definitions = V7_COMPONENT_CATALOG.list();
  const componentNames = new Set(definitions.map((entry) => entry.name));
  for (const dossier of allRegisterDossiers()) {
    const register = REGISTERS.find((candidate) => candidate.id === dossier.register)!;
    assert.ok(register, `${dossier.register} has no register`);

    // Backticked identifiers are the dossier's claims about the surface; prose is free.
    for (const match of dossier.body.matchAll(/`([A-Za-z][A-Za-z0-9_-]*)`/g)) {
      const claim = match[1]!;
      if (componentNames.has(claim)) {
        assert.ok(register.recipes[claim], `${dossier.register} names component "${claim}" which its recipes do not admit`);
        continue;
      }
      // A backticked token that matches a variant of a component this register admits must be one of
      // THAT component's allowed variants — the check that stops a manual recommending dead variants.
      for (const [component, recipe] of Object.entries(register.recipes)) {
        const known = V7_COMPONENT_CATALOG.get(component);
        // variants are definition OBJECTS, not strings: comparing the raw array to a string
        // silently matches nothing and the ratchet checks air.
        if (!known?.variants.some((variant) => variant.id === claim)) continue;
        assert.ok(recipe.allowedVariants.includes(claim),
          `${dossier.register} names variant "${claim}" of ${component}, which it does not allow`);
      }
    }
  }
});

test("every dossier belongs to a distinct register", () => {
  const seen = new Set<string>();
  for (const dossier of allRegisterDossiers()) {
    assert.ok(!seen.has(dossier.register), `two dossiers claim ${dossier.register}`);
    seen.add(dossier.register);
  }
});
