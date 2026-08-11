/**
 * purpose-is-not-copy — a seeded page may never render its own authoring instructions.
 *
 * The first live V7 pages shipped "Explain the strongest differentiated capabilities." as a feature
 * card, verbatim from the intent plan's section `purpose` — an instruction to the author, not prose
 * for the visitor. The marketing seed back-filled feature cards from section purposes whenever the
 * brief yielded fewer than three facts, so every short prompt leaked. The editorial seed had already
 * been fixed (its `AUTHORING_SCAFFOLD_COPY` blacklist is the scar), but a phrase blacklist only bans
 * the leaks someone has seen; this test bans the category. Purposes are compared against the rendered
 * page for every seeded page kind, so a new section purpose can never become visitor copy silently.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { compilePageDocument } from "./compiler.js";
import { renderCompiledPage } from "./renderer-preact.js";
import { createPageSeedDocument } from "./seed.js";
import { createFallbackIntentPlan } from "./intent.js";
import { getArchetype } from "../archetypes/index.js";
import { ARCHETYPE_PROFILES } from "./profiles.js";
import { resolveStyleCommitment } from "./registers.js";
import { resolveDesignSystem } from "../design-system/index.js";

const PROMPTS: ReadonlyArray<{ label: string; prompt: string }> = [
  {
    label: "two-fact marketing brief (the live leak shape)",
    prompt:
      "Design a landing page for Driftwood, a specialty coffee roaster that ships single-origin beans on a flexible subscription, roasted to order every Tuesday.",
  },
  { label: "minimal marketing brief (zero extractable facts)", prompt: "Make a landing page for Acme." },
  { label: "editorial brief", prompt: "Create a magazine issue for Meridian, reporting on the people restoring urban rivers." },
];

const normalize = (value: string) => value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();

function renderSeed(prompt: string): { html: string; purposes: string[] } {
  const plan = createFallbackIntentPlan(prompt);
  const archetype = getArchetype("dimensional-chrome")!;
  const ds = resolveDesignSystem(archetype, { id: `ds_seed_provenance_${plan.pageKind}`, prompt });
  const document = createPageSeedDocument(plan, { archetypeId: "dimensional-chrome", designSystemId: ds.meta.id, version: 1 });
  const compiled = compilePageDocument(document, { distinctivenessGate: "report" });
  assert.equal(compiled.ok, true, compiled.diagnostics.map((item) => item.message).join("; "));
  return { html: renderCompiledPage(compiled.page!, ds).html, purposes: plan.sections.map((section) => section.purpose) };
}

test("no seeded page renders a section purpose as visitor copy", () => {
  for (const { label, prompt } of PROMPTS) {
    const { html, purposes } = renderSeed(prompt);
    const page = normalize(html);
    for (const purpose of purposes) {
      assert.ok(!page.includes(normalize(purpose)), `${label}: section purpose "${purpose}" leaked into the rendered page`);
    }
  }
});

test("feature cards are fed from brief facts, not padding", () => {
  // Positive control: the same short brief that leaked must still carry its real facts to the page.
  const { html } = renderSeed(PROMPTS[0]!.prompt);
  const page = normalize(html);
  assert.ok(page.includes(normalize("roasted to order every Tuesday")));
  assert.ok(page.includes(normalize("single-origin beans")));
});

/**
 * scaffold-voice sameness — two archetypes seeding the same brief must not share one scaffold script.
 *
 * Before phase 3, every register rendered identical scaffold sentences ("Primary signal", "Details",
 * "Put X to work.", "Navigate" over System/Start) whatever the family, so finished pages read as one
 * template however different they looked. Scaffold copy now speaks in the archetype's voice family;
 * this test seeds one brief through six archetypes chosen to span the six families and requires the
 * targeted slots to actually vary — while the nav hrefs stay pinned to the two anchors the renderer
 * emits, because only the labels may speak.
 */
const VOICE_ARCHETYPES = [
  "swiss-modernist",        // precise
  "terminal-interactive",   // operational
  "fantasy-mythic",         // ceremonial
  "soft-organic",           // warm
  "neubrutalism-pop",       // playful
  "newsprint-broadsheet",   // editorial
] as const;

function marketingSeedNodes(archetypeId: string, prompt: string) {
  const plan = createFallbackIntentPlan(prompt);
  const document = createPageSeedDocument(plan, { archetypeId, designSystemId: `ds_voice_${archetypeId}`, version: 1 });
  const byComponent = (component: string) => document.nodes.find((node) => node.component === component);
  return { document, byComponent };
}

test("scaffold copy varies by archetype voice while anchors stay pinned", () => {
  const prompt = "Create a marketing site for Trace North, an observability platform for engineering teams.";
  const slots = new Map<string, Set<string>>();
  const record = (slot: string, value: unknown) => {
    if (!slots.has(slot)) slots.set(slot, new Set());
    slots.get(slot)!.add(String(value));
  };
  for (const archetypeId of VOICE_ARCHETYPES) {
    const { byComponent } = marketingSeedNodes(archetypeId, prompt);
    const hero = byComponent("Hero")!;
    const features = byComponent("FeatureGrid")!;
    const cta = byComponent("CTA")!;
    const footer = byComponent("Footer")!;
    const navbar = byComponent("Navbar")!;
    record("hero eyebrow", hero.props.eyebrow);
    record("features heading", features.props.heading);
    record("cta headline", cta.props.headline);
    record("footer heading", (footer.props.columns as Array<{ heading: string }>)[0]!.heading);
    const links = navbar.props.links as Array<{ label: string; href: string }>;
    assert.deepEqual(links.map((link) => link.href), ["#system", "#start"], `${archetypeId}: nav anchors moved`);
  }
  for (const [slot, values] of slots) {
    assert.ok(values.size >= 3, `scaffold slot "${slot}" barely varies across voice families: ${[...values].join(" | ")}`);
  }
});

test("the stat band carries real brief numbers or does not ship", () => {
  // Numeric brief: values come from the prompt's own figures, not engine internals.
  // brutalist's canonical register (swiss-gone-feral) requests a StatBand in its marketing blueprint.
  const numeric = marketingSeedNodes(
    "brutalist-maximalist",
    "Create a marketing site for Nightshift, a festival with twenty-two artists across three stages over two days in a disused shipyard.",
  );
  const band = numeric.byComponent("StatBand");
  assert.ok(band, "a numeric brief should seed a StatBand for registers that request one");
  const items = band!.props.items as Array<{ value: string; label: string }>;
  assert.ok(items.length >= 2);
  const values = items.map((item) => item.value);
  assert.ok(values.includes("22"), `expected the brief's 22 in ${values.join(",")}`);
  // Numberless brief: the band is omitted rather than padded with fabricated or internal counts.
  const numberless = marketingSeedNodes("brutalist-maximalist", "Create a marketing site for Ora, a tea house.");
  assert.equal(numberless.byComponent("StatBand"), undefined, "a numberless brief must not fabricate stats");
});

test("no seeded card body or story summary echoes its own title", () => {
  // The blinded round's most-named defect: short brief facts fed both the title and the body of the
  // same card ("Service tiers / Service tiers."). This bans the category across page kinds.
  const key = (value: string) => value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const prompts = [
    "Create a marketing site for Meridian Transit, a regional rail operator showing routes, live service status, and season ticket options.",
    "Publish an editorial journal for Night Shift with worker interviews, a documentary photo sequence, and one long-form profile.",
  ];
  for (const archetypeId of VOICE_ARCHETYPES) {
    for (const prompt of prompts) {
      const plan = createFallbackIntentPlan(prompt);
      const document = createPageSeedDocument(plan, { archetypeId, designSystemId: `ds_echo_${archetypeId}_${plan.pageKind}`, version: 1 });
      for (const node of document.nodes) {
        const items = (node.props as { items?: Array<{ title?: string; body?: string; summary?: string }> }).items;
        if (!Array.isArray(items)) continue;
        for (const item of items) {
          if (typeof item.title !== "string") continue;
          const body = typeof item.body === "string" ? item.body : typeof item.summary === "string" ? item.summary : undefined;
          if (body === undefined) continue;
          assert.notEqual(key(body), key(item.title), `${archetypeId}/${node.component}: "${item.title}" echoes as its own body`);
        }
      }
    }
  }
});

test("seeded copy never repeats one sentence or one frame across a page", () => {
  // Round v3, both reviewers verbatim: article sections repeated an identical sentence twice in a
  // row, and every card on a page closed with the same elaboration formula. Two bans: no consecutive
  // duplicate paragraphs anywhere, and a page's fallback-elaborated bodies must not be one frame.
  const key = (value: string) => value.toLocaleLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim();
  const prompts = [
    "Publish an editorial journal for Harbour Quarterly with shipping histories.",
    "Create a marketing site for Foldspace, a desk-booking tool with floor maps.",
  ];
  for (const archetypeId of VOICE_ARCHETYPES) {
    for (const prompt of prompts) {
      const plan = createFallbackIntentPlan(prompt);
      const document = createPageSeedDocument(plan, { archetypeId, designSystemId: `ds_repeat_${archetypeId}_${plan.pageKind}`, version: 1 });
      for (const node of document.nodes) {
        const sections = (node.props as { sections?: Array<{ paragraphs?: string[] }> }).sections;
        if (!Array.isArray(sections)) continue;
        const flat = sections.flatMap((section) => section.paragraphs ?? []);
        for (let i = 1; i < flat.length; i += 1) {
          assert.notEqual(key(flat[i]!), key(flat[i - 1]!), `${archetypeId}/${plan.pageKind}: consecutive duplicate paragraph "${flat[i]}"`);
        }
      }
    }
  }
});

test("registers within a family speak their own scaffold script", () => {
  // Round v3: reviewers read "one skeleton" as much from shared copy beats as from section order —
  // voice is per-archetype, so all four dimensional-chrome registers ran one script ("Inside the
  // issue" / "Lead report" / "Put X to work"). Register lexicons must actually diverge those beats.
  const profile = ARCHETYPE_PROFILES.find((candidate) => candidate.archetypeId === "dimensional-chrome")!;
  const slots = new Map<string, Set<string>>();
  const record = (slot: string, value: unknown) => {
    if (!slots.has(slot)) slots.set(slot, new Set());
    slots.get(slot)!.add(String(value));
  };
  for (const register of profile.registers) {
    const marketing = createFallbackIntentPlan("Create a marketing site for Meridian Transit, a regional rail operator showing routes.");
    const marketingDoc = createPageSeedDocument(marketing, { archetypeId: "dimensional-chrome", designSystemId: `ds_lexicon_m_${register.id}`, version: 1 }, resolveStyleCommitment(register));
    const editorial = createFallbackIntentPlan("Publish an editorial magazine for Harbour Quarterly with shipping histories.");
    const editorialDoc = createPageSeedDocument(editorial, { archetypeId: "dimensional-chrome", designSystemId: `ds_lexicon_e_${register.id}`, version: 1 }, resolveStyleCommitment(register));
    const find = (doc: typeof marketingDoc, component: string) => doc.nodes.find((node) => node.component === component);
    record("hero eyebrow", (find(marketingDoc, "Hero")!.props as { eyebrow: string }).eyebrow);
    record("features heading", (find(marketingDoc, "FeatureGrid")!.props as { heading: string }).heading);
    record("cta headline", (find(marketingDoc, "CTA")!.props as { headline: string }).headline);
    record("masthead category", (find(editorialDoc, "EditorialMasthead")!.props as { category: string }).category);
    record("stories heading", (find(editorialDoc, "StoryIndex")!.props as { heading: string }).heading);
    record("article kicker", (find(editorialDoc, "ArticleBody")!.props as { kicker: string }).kicker);
  }
  for (const [slot, values] of slots) {
    assert.equal(values.size, profile.registers.length, `scaffold slot "${slot}" is shared within the family: ${[...values].join(" | ")}`);
  }
});

test("envelope metadata never renders as visitor copy", () => {
  // Both v4 boards flagged the fallback intent's audience formula wherever it surfaced — hero
  // decks, tickers, ledger rows, card frames ("documented for visitors evaluating X"). The phrase
  // is envelope vocabulary; a page may speak about its visitors, never about its evaluation.
  const prompts = [
    "Create a marketing site for Foldspace, a desk-booking tool with floor maps, team schedules, and a free pilot.",
    "Make a landing page for Acme.",
  ];
  for (const archetypeId of VOICE_ARCHETYPES) {
    for (const prompt of prompts) {
      const plan = createFallbackIntentPlan(prompt);
      const document = createPageSeedDocument(plan, { archetypeId, designSystemId: `ds_envelope_${archetypeId}_${plan.pageKind}`, version: 1 });
      const rendered = JSON.stringify(document.nodes).toLocaleLowerCase();
      assert.ok(!rendered.includes("visitors evaluating"), `${archetypeId}: envelope audience phrase leaked into seeded copy`);
      assert.ok(!rendered.includes("audience:"), `${archetypeId}: raw audience metadata row leaked into seeded copy`);
    }
  }
});

test("the editorial byline belongs to the publication, not the engine", () => {
  for (const archetypeId of VOICE_ARCHETYPES) {
    const plan = createFallbackIntentPlan("Publish an editorial magazine for Harbour Quarterly with shipping histories and a lead essay on port towns.");
    const document = createPageSeedDocument(plan, { archetypeId, designSystemId: `ds_byline_${archetypeId}`, version: 1 });
    const masthead = document.nodes.find((node) => node.component === "EditorialMasthead");
    assert.ok(masthead, `${archetypeId}: editorial seed has no masthead`);
    const byline = String(masthead!.props.byline);
    assert.ok(!/\bASA\b/i.test(byline), `${archetypeId}: engine name leaked into the byline "${byline}"`);
    assert.ok(byline.includes("Harbour Quarterly"), `${archetypeId}: byline "${byline}" does not name the publication`);
  }
});
