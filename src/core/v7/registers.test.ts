import test from "node:test";
import assert from "node:assert/strict";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { ARCHETYPE_PROFILES } from "./profiles.js";
import { createFallbackIntentPlan } from "./intent.js";
import { createPageSeedDocument } from "./seed.js";
import { compilePageDocument } from "./compiler.js";
import { renderCompiledPage } from "./renderer-preact.js";
import { resolveStyleCommitment, shortlistRegisters, validateStyleCommitment } from "./registers.js";
import { migratePageDocument } from "./migrate.js";
import { findSemanticGeneratedContent } from "./register-expression-expansion.js";

// The fixture briefs carry real figures because seeds only ship a StatBand for real numbers now —
// the four-skeleton guarantee is about what registers OFFER, so the brief must exercise full skeletons.
const MARKETING = createFallbackIntentPlan("Create a marketing site for Atlas Archive, a public system holding 12,000,000 durable records across 40 reading rooms.");
const EDITORIAL = createFallbackIntentPlan("Publish an editorial magazine for Atlas Archive with reports from 40 archives across 12 cities, issue contents, and a complete lead article.");

test("expansion-family generated content is ornament-only", () => {
  assert.deepEqual(findSemanticGeneratedContent(), [], "meaningful telemetry and labels must be governed DOM content");
});

test("ninety-two governed registers have unique ids, valid defaults, and both page-family contracts", () => {
  const registers = ARCHETYPE_PROFILES.flatMap((profile) => profile.registers.map((register) => ({ profile, register })));
  const signatureIds: string[] = [];
  assert.equal(registers.length, 96);
  assert.equal(new Set(registers.map(({ register }) => register.id)).size, 96);
  for (const { profile, register } of registers) {
    assert.deepEqual(register.compatiblePageKinds, ["marketing", "editorial"]);
    assert.deepEqual(validateStyleCommitment(resolveStyleCommitment(register), register), []);
    assert.ok(register.skillRefs.length >= 2 && register.skillRefs.length <= 4);
    assert.ok(Object.keys(register.recipes).length >= 27, `${profile.archetypeId}/${register.id} covers the catalog`);
    assert.ok(register.signatureMoveIds.marketing && register.signatureMoveIds.editorial);
    signatureIds.push(register.signatureMoveIds.marketing, register.signatureMoveIds.editorial);
    assert.match(register.signatureMoveIds.marketing, new RegExp(`^${register.id}-marketing-signature$`));
    assert.match(register.signatureMoveIds.editorial, new RegExp(`^${register.id}-editorial-signature$`));
    assert.ok(register.artistry.signatureMoves.every((move) => move.description.includes(register.label) || register.id === "basel-severe" || register.id === "zurich-constructive"));
    // Required evidence names the components whose PRESENCE the register's signature depends on, so it
    // must be non-empty and must not include furniture every archetype mandates. Navbar and Hero
    // appeared in all 24 archetype policies, which made the gate demand them on every page ever authored
    // and left an agent unable to compose a page that simply has no hero. Variant grammar still applies
    // to those components whenever a page does contain them — that is scored separately.
    for (const kind of ["marketing", "editorial"] as const) {
      const evidence = register.requiredComponentEvidence[kind];
      assert.ok(evidence.length >= 1, `${register.id}/${kind} must prove something`);
      for (const furniture of ["Navbar", "Hero", "EditorialMasthead"]) {
        assert.ok(!evidence.includes(furniture), `${register.id}/${kind} mandates ${furniture}, which every archetype requires and so cannot distinguish one`);
      }
    }
  }
  assert.equal(new Set(signatureIds).size, 192, "every register/page-kind pair must own a distinct signature contract");
});

test("Zurich signatures require geometric media while Basel signatures retain their severe typographic rail", () => {
  const swiss = ARCHETYPE_PROFILES.find((profile) => profile.archetypeId === "swiss-modernist")!;
  const basel = swiss.registers.find((register) => register.id === "basel-severe")!;
  const zurich = swiss.registers.find((register) => register.id === "zurich-constructive")!;
  assert.ok(!basel.requiredComponentEvidence.marketing.includes("MediaSection"));
  assert.ok(zurich.requiredComponentEvidence.marketing.includes("MediaSection"));
  assert.ok(zurich.requiredComponentEvidence.editorial.includes("MediaSection"));
  assert.match(basel.artistry.signatureMoves[0]!.description, /3:9 typographic fracture/);
  assert.match(zurich.artistry.signatureMoves[0]!.description, /constructive poster field/);
});

test("register scoring is deterministic, bounded to two, and keeps an explicit bias eligible", () => {
  const registers = ARCHETYPE_PROFILES[1]!.registers;
  const first = shortlistRegisters(registers, "A photographic editorial report", "editorial", { registerId: "terminal" }, { terminal: 2 });
  const second = shortlistRegisters(registers, "A photographic editorial report", "editorial", { registerId: "terminal" }, { terminal: 2 });
  assert.deepEqual(first, second);
  assert.equal(first.length, 2);
  assert.ok(first.some((candidate) => candidate.register.id === "terminal"));
  assert.ok(first.some((candidate) => candidate.reasons.includes("explicit-bias")));
});

test("batch reuse penalties let sibling registers enter later deterministic fallbacks", () => {
  const registers = ARCHETYPE_PROFILES[1]!.registers;
  const first = shortlistRegisters(registers, "A product information page", "marketing", { registerId: "swiss-gone-feral" });
  const later = shortlistRegisters(registers, "A product information page", "marketing", { registerId: "swiss-gone-feral" }, { "swiss-gone-feral": 3 });
  assert.equal(first[0]?.register.id, "swiss-gone-feral");
  assert.notEqual(later[0]?.register.id, "swiss-gone-feral");
  assert.ok(later.some((candidate) => candidate.register.id === "swiss-gone-feral"), "the user bias must remain shortlisted");
});

test("all 192 register and page-family seeds compile and render their durable style attributes", () => {
  const fingerprints = new Set<string>();
  for (const profile of ARCHETYPE_PROFILES) {
    const archetype = getArchetype(profile.archetypeId);
    assert.ok(archetype);
    for (const register of profile.registers) {
      for (const plan of [MARKETING, EDITORIAL]) {
        const ds = resolveDesignSystem(archetype, { id: `ds_${register.id}_${plan.pageKind}`, prompt: register.description });
        const style = resolveStyleCommitment(register);
        const document = createPageSeedDocument(plan, { archetypeId: profile.archetypeId, designSystemId: ds.meta.id, version: 1 }, style);
        const compiled = compilePageDocument(document, { ...(ds.layout ? { layoutStructure: ds.layout } : {}) });
        assert.equal(compiled.ok, true, `${profile.archetypeId}/${register.id}/${plan.pageKind}: ${compiled.diagnostics.map((item) => item.message).join("; ")}`);
        assert.ok(compiled.page);
        assert.equal(compiled.page.legacyLayout?.variantId, ds.layout?.variantId);
        const rendered = renderCompiledPage(compiled.page, ds);
        assert.match(rendered.body, new RegExp(`data-asa-register="${register.id}"`));
        assert.match(rendered.body, new RegExp(`data-asa-density="${style.axes.density}"`));
        fingerprints.add(`${register.id}/${plan.pageKind}/${compiled.page.distinctiveness.compositionFingerprint}`);
      }
    }
  }
  assert.equal(fingerprints.size, 192);
});

test("responsive expansion blueprints keep the proposition before supporting register furniture", () => {
  const cases = [
    ["newsprint-broadsheet", "tabloid-1977", "media_register"],
    ["newsprint-broadsheet", "contemporary-zine", "gallery_register"],
    ["terminal-interactive", "amber-workstation", "telemetry_register"],
    ["terminal-interactive", "ansi-bbs", "telemetry_register"],
  ] as const;
  for (const [archetypeId, registerId, supportNodeId] of cases) {
    const profile = ARCHETYPE_PROFILES.find((candidate) => candidate.archetypeId === archetypeId)!;
    const register = profile.registers.find((candidate) => candidate.id === registerId)!;
    for (const plan of [MARKETING, EDITORIAL]) {
      const document = createPageSeedDocument(
        plan,
        { archetypeId, designSystemId: `ds_order_${registerId}_${plan.pageKind}`, version: 1 },
        resolveStyleCommitment(register),
      );
      const ids = document.nodes.map((node) => node.id);
      const leadId = plan.pageKind === "marketing" ? "hero_main" : "masthead_main";
      assert.ok(ids.indexOf(leadId) < ids.indexOf(supportNodeId), `${registerId}/${plan.pageKind} must lead with its proposition`);
    }
  }
});

test("every archetype family owns four identity-free composition fingerprints for both page kinds", () => {
  for (const profile of ARCHETYPE_PROFILES) {
    const archetypeId = profile.archetypeId;
    const archetype = getArchetype(archetypeId)!;
    for (const plan of [MARKETING, EDITORIAL]) {
      const fingerprints = new Set<string>();
      for (const register of profile.registers) {
        const ds = resolveDesignSystem(archetype, { id: `ds_fingerprint_${register.id}_${plan.pageKind}`, prompt: register.description });
        const document = createPageSeedDocument(
          plan,
          { archetypeId, designSystemId: ds.meta.id, version: 1 },
          resolveStyleCommitment(register),
        );
        const compiled = compilePageDocument(document, { ...(ds.layout ? { layoutStructure: ds.layout } : {}) });
        assert.equal(compiled.ok, true, `${archetypeId}/${register.id}/${plan.pageKind}`);
        assert.ok(compiled.page);
        fingerprints.add(compiled.page.distinctiveness.compositionFingerprint);
      }
      assert.equal(fingerprints.size, 4, `${archetypeId}/${plan.pageKind} must expose four distinct compositions`);
    }
  }
});

test("v2 documents migrate in memory to each archetype's canonical register without mutating legacy bytes", () => {
  const expected = new Map([
    ["swiss-modernist", "corporate-international"],
    ["brutalist-maximalist", "swiss-gone-feral"],
    ["art-deco-luxe", "gatsby-maximal"],
    ["soft-organic", "nursery-quiet"],
    ["cyberpunk-hud", "milspec-avionics"],
    ["bauhaus-constructivist", "dessau-workshop"],
    ["data-editorial", "swiss-annual-report"],
    ["technical-blueprint", "aerospace-vellum"],
    ["solarpunk", "cathedral-glass"],
    ["collage-motion", "1963-art-department"],
    ["y2k-vaporwave", "corporate-1997"],
    ["editorial-kinetic", "broadsheet-motion"],
    ["living-poster", "a24-hushed"],
    ["fantasy-mythic", "ember-gloom"],
    ["neubrutalism-pop", "corporate-punk"],
    ["newsprint-broadsheet", "gray-lady"],
    ["terminal-interactive", "mainframe-green"],
    ["webgl-experience", "museum-void"],
    ["generative-procedural", "plotter-classical"],
    ["liquid-text", "incunabula"],
    ["glitch-broken", "analog-decay"],
    ["diorama-aquarium", "abyssal-aquarium"],
    ["steampunk", "patent-office-austere"],
    ["dimensional-chrome", "mercury-atelier"],
  ]);
  for (const profile of ARCHETYPE_PROFILES) {
    const source = createPageSeedDocument(MARKETING, {
      archetypeId: profile.archetypeId,
      designSystemId: `legacy_${profile.archetypeId}`,
      version: 1,
    }, resolveStyleCommitment(profile.registers[0]!)) as unknown as Record<string, unknown>;
    source.schemaVersion = 2;
    delete source.style;
    const bytes = JSON.stringify(source);
    const migrated = migratePageDocument(source);
    assert.equal(migrated.ok, true, JSON.stringify(migrated.diagnostics));
    assert.equal(migrated.value?.style.registerId, expected.get(profile.archetypeId));
    assert.equal(migrated.value?.style.selectionSource, "migration");
    assert.equal(JSON.stringify(source), bytes);
  }
});
