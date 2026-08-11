# ASA V7 — The Composition Grammar

**Status:** design north star, agreed 2026-07-28. Records the founding thesis, what the evidence
proved and corrected, the layer architecture everything else builds on, and the build order.
Companion plans: the mark-axes plan (Phase 0 gate = the Field blinded round) and
`ASA_V7_EXPRESSIVE_SUBSTRATE_PLAN.md`.

---

## 1. The founding thesis

A web design decomposes into orthogonal axes — **layout, color, typography, pattern/texture,
imagery & content, animation, special components** — and a design is a *composition of bounded
choices* on those axes, not a blob of HTML.

Three commitments follow:

1. **Agents author in a compact shared grammar over those axes.** HTML is the wrong abstraction
   level for an author: too verbose, too easy to be wrong in.
2. **Components are layout-aware.** The grammar carries enough physics that an agent can make
   correct choices *upfront*, instead of discovering failures downstream.
3. **Constraints are pushed forward as affordances, not just backward as refusals.** The compiler
   remains the fail-closed backstop; the authoring surface tells the author the budget before they
   spend a tool call finding it.

The compact-grammar bet is validated: a V7 node tree is **~334 tokens against a median ~8,100 for a
V5 agent-authored page (24×)**, and live agents negotiate the grammar transactionally — every
accepted operation compiles; refusals carry actionable diagnostics the agent self-corrects against.

## 2. What the evidence corrected

The thesis is the standard grammar-of-graphics argument applied to web design (Vega-Lite's
`mark × encoding` lineage). Its naive form fails in three specific ways, and every blocker this
project has hit falls under one of them:

**Caveat 1 — declaring an axis is cheap; interpreting it is the design work, and that work stays
linear.** A grammar has vocabulary (enum values), composition rules (what is admissible), and
semantics (what each choice *does*, per family). V7 built the first two rigorously; the third is
where the audit found **35 of 68 non-default component variants dead** — no CSS selector, no
renderer branch, nothing. Selected by registers, reachable via `setVariant`, emitted into the DOM,
interpreted nowhere. Expressiveness is the number of *interpreted* combinations, not declared ones.
When composition is unfinished, enumeration fills the vacuum — which is exactly how
24 archetypes × 96 registers of hand-authored CSS happened. The `variant-integrity.test.ts` ratchet
pins the dead set so the debt can only shrink.

**Caveat 2 — axes are not orthogonal at the pixel level.** Layout × typography produced the entire
container-fit family (seven instances). Color × imagery produced the scrim/backdrop-contrast
problem. Texture × legibility produced the Safari grain-filter blanking. Composing independent
axes ships collisions unless something checks the composition: the gate stack is the tax the
thesis pays to be real. The grammar proposes; the physics disposes.

**Caveat 3 — shared interpretation homogenizes.** A design system (Base Web, Astryx, Material) is
one aesthetic voice, themeable within bounds; adopt one directly and every design looks like its
vendor. ASA needs a *meta*-design-system: **axes shared, interpretation per family** — `dense-index`
is a hairline mono rail in Swiss and a riveted band in Steampunk. The register layer is that split,
and it is the part no component library has.

Two amendments the evidence forced on the original axis list:

- **Content is not an axis like the others — it is the payload flowing through the grammar**, and it
  needs its own provenance discipline (intent facts, content obligations, the purpose-as-copy gate,
  the harness-leak gate). Author-facing text and engine internals must be structurally unable to
  become visitor copy.
- **The grammar needs a verifier to be trustworthy.** Component libraries hand you accessible
  components and trust the composition; V7 measures the rendered result. The responsive score
  reaching 4.0 came from the geometry-gate campaign, not from better components.

## 3. Reference systems: Base Web and Astryx

Astryx (Meta, 2026 — shallow-cloned at `~/jays-workspace/astryx`, MIT) supersedes Base Web as the
best-of-kind component library: agent-native by design ("people and the agents working alongside
them", CLI, MCP surface), 150+ accessible components, a real patterns layer (table pages, detail
layouts, form wizards), and multi-brand theming as a first-class concern (seven shipped themes;
themes carry per-component `ComponentStyleMap` overrides and even their own **icon registries** —
identity-grade theming).

Its hard limit is stated in its own docs: a theme is "a set of CSS custom property overrides" —
**tokens only, never structure**. Gothic and y2k are palettes on the same skeleton; per-instance
escape is unbounded `className` CSS. That is caveat 3 (skeleton-sameness = the genericity the
blinded rounds kept filing) plus the escape-hatch anti-pattern the marks plan rejects. Astryx also
has no verifier, no choreography, no geometry-exported contracts, and requires React at runtime
inside what must ship as a self-contained judged artifact.

**Decision: raid, don't adopt.**

1. Steal the **patterns taxonomy** → the template catalog roadmap item.
2. Align **token naming** with its custom-property contract (`--color-*`, `--radius-element` /
   `--radius-container`, typography scale as `{base, ratio}`, motion tokens `{fast, medium, slow,
   ratio}`) — makes DESIGN.md identities portable; continues the V6 DTCG direction.
3. Steal the **icon-registry and ComponentStyleMap ideas** for register identity.
4. Use it as a **calibration foil**: one brief through two Astryx themes vs two ASA registers is a
   controlled demonstration of what structural interpretation adds over token theming.

## 4. The layer architecture

Bottom to top; each layer consumes only the layer below. **Layout is load-bearing** — the blinded
rounds pinned residual genericity on the section skeleton, 94/96 registers shipped one universal
spine until blueprints became authorable, and nearly every hard bug was layout × something.
Typography and color are the *simple* layers — not because they are trivial, but because
**complexity lives at the joints between axes, and layout is the axis with the most joints**; once
layers 1–2 absorb the geometry, type and color reduce to tokens.

```
5  Type & color        token axes; simple because layers 1–2 absorbed their hard parts
4  Choreography        bounded motion annotations on declared stage geometry (judgeable at rest)
3  Per-box marks       surface / edge / seam / emphasis; family-interpreted
2  Geometry contracts  copy budgets, surface-stack contrast, min-measure — physics exported upward
1  Layout grammar      shells, boxes, containment, spans, stage geometry (depth/layers/sticky)
```

### Layer 1 — Layout grammar (the keystone; partially shipped)

Shells contain boxes; containment is recursive; spans/Field publish real column geometry;
blueprints order sections and are authorable. Two additions from this discussion:

- **Stage geometry**: a layout may declare depth planes, layers, and sticky regions —
  *declaratively, real at rest*. This is what choreography later binds to; choreography cannot
  exist without it (enforced by the type system, not convention).
- **Surface inheritance rule**: a box inherits its shell's surface context. When a box's surface
  sits over a shell's surface, the effective backdrop is a **stack**, and text legibility is judged
  against the composed stack, not the box alone (extends backdrop-contrast-v1 beyond image+scrim).
  Written into the grammar early so arbitrary nesting stays safe forever.

### Layer 2 — Geometry-derived contracts (exports, not gates only)

The grammar's boxes know their measure; therefore they can *advertise budgets*:

- **Copy budgets (first slice to build):** every text-bearing slot advertises, at catalog-retrieval
  time, its budget computed from family × placement — `headline: 4–8 words, longest word ≤ 12
  characters at your current placement` — from the same glyph-advance tables `display-fit.ts`
  already owns. Today those numbers exist only in the rejection channel ("Display copy has 9 words;
  this role permits at most 8"; fix-numbers in warnings); the budget moves them *before* the first
  word is written. At a 24-call budget every avoided refusal round-trip is real cost. The compiler
  refusal stays as the fail-closed backstop. Longest-word × family narrow measure closes the
  multi-sweep root (23/96 cells; "photolithography" at display size). No component library does
  this — a governed grammar can, because the compiler knows the copy, the family, and the geometry
  simultaneously.
- Surface-stack contrast (from layer 1's inheritance rule), min-measure, ink-gap — the existing
  gate families, generalized to nested containment.

### Layer 3 — Per-box marks (the existing plan, confirmed)

`PageNode.marks: { surface, edge, seam, emphasis }` — bounded enums, family-interpreted, colour
always token-owned. "A box can have a background texture different from its shell's" *is* the
`surface` axis. Measured clusters back the vocabulary (surface ~660 declarations / 4 kinds; edge
~201 / top-8 = 74%). Phase 0 (the Field blinded round) still gates the rest of the plan.

### Layer 4 — Choreography (decided: annotation, not layout-kind)

**Principle: structure must be judgeable at rest.** Captures don't hydrate; the visual judge, the
pixel gates, and blinded reviewers see static frames; reduced-motion users get the resting state as
their entire experience. Therefore parallax/scroll/pin are **not kinds of layout** — layout
declares the stage geometry (real at rest), and choreography is a bounded annotation on it. The
scroll-affordance-v1 gate (scrolling content must show peek + mask in the static frame) and the
scene runtime (scenes paint once; kenBurns is annotation) are the shipped precedents this
generalizes.

**Two tiers, one runtime, one gate surface** (the Vega-Lite escape-hatch gradient):

- **Tier A — marks:** `scroll: none | reveal | parallax | pin`. One token each; each preset is a
  canned timeline in the IR below, family-interpreted.
- **Tier B — the timeline IR** (GSAP's *semantics* — timeline, tween, scrubbed trigger, stagger,
  ease — as validatable data; never GSAP the library):

```
choreography: [{
  target: "hero_main",                       // resolves like an anchor — dead target = refusal
  trigger: { kind: "scroll", region: "stage_depth", range: [0, 1] },   // or "enter" | "load"
  keyframes: [
    { at: 0.0, transform: { y: "12%", scale: 1.04 }, opacity: 0.6 },
    { at: 1.0, transform: { y: "0%",  scale: 1.0  }, opacity: 1 },
  ],
  ease: "drift",                              // from the family's motion tokens
  stagger: { slot: "items", each: 0.08 },
}]
```

**The five rules that keep it inside the doctrine:**

1. **Compositor-only property whitelist** — `transform`, `opacity` (maybe `filter`); never layout
   properties. Animation is displacement *around* the authored layout; the resting frame stays the
   structural truth; nothing reflows.
2. **Rest state = the layout.** Every timeline resolves to the authored pose at rest;
   `prefers-reduced-motion` compiles to exactly that pose. Meaning never requires motion.
3. **Targets and triggers resolve at compile.** Targets are node ids (anchor doctrine applied to
   motion); scroll triggers bind only to stage geometry layer 1 declared.
4. **Everything from tokens, everything bounded.** Eases/durations from family motion vocabulary;
   displacement amplitudes capped; per-register choreography budget (`allowedChoreography` in
   recipes, like `allowedVariants`). Motion slop — everything animating — is the animation
   equivalent of envelope leak; a budget kills it deterministically.
5. **Gates extend by sampling progress.** A scrubbed timeline is a pure function of progress:
   capture sets progress 0 / 0.5 / 1 and screenshots deterministically — the three-viewports trick
   applied to the time axis (HyperFrames proved the capture side).

**Execution:** small scrub interpreter in the existing hydration runtime (rAF + progress →
transforms); CSS scroll-driven animations (`animation-timeline: scroll()`) as progressive
enhancement once Safari/Firefox support settles. Bench precedents (Scopper kenBurns camera,
interactive rig runtime) are prior in-house bounded motion languages; the IR can later bind
Bench-authored motion natively.

**Family inflection:** `ease: "drift"` is a long soft glide in soft-organic and a staccato
snap-and-settle in bauhaus; `parallax` is deep glass planes in dimensional-chrome, restrained
column drift in broadsheet.

### Layer 5 — Typography & color

Token axes riding on everything below. Their historical hard parts (display type × narrow measure;
color × backdrop) belong to layers 1–2 and are already gated there.

## 5. Standing disciplines (apply to every layer)

- **Bounded enums only.** No free-form values, no arbitrary lengths, colours/stops always from
  tokens. The moment an axis takes an arbitrary value the guarantee is gone (the Astryx
  `className` escape hatch is the counter-example, not the model).
- **Three family interpretations minimum per axis value**, or it is a constant masquerading as an
  axis — enforced by the no-op ratchet (`variant-integrity.test.ts`); the same lint pattern extends
  to marks and choreography.
- **Interpret existing vocabulary before declaring new vocabulary.** The 35 dead variants of the
  seven core components (Hero, FeatureGrid, CTA, EditorialMasthead, StoryIndex, ArticleBody,
  Footer) come before new axes: same work (per-family CSS against a plumbed axis), selection layer
  already shipped, and the round-4 reviewers pinned genericity on exactly that layer.
- **Affordance first, refusal as backstop.** Budgets and admissible options appear in the authoring
  surface; the compiler still refuses, but first-pass success is the default. (Inverse rule also
  holds: never offer options the compiler always refuses.)
- **Structure judgeable at rest.** Anything that requires runtime to be meaningful is either
  annotation on resting structure or it does not ship.
- **Content provenance.** Author instructions (section purposes), engine internals (section/fact
  counts), and envelope vocabulary are three categories of non-visitor text; each has a gate
  (`seed-provenance.test.ts`, harness-leak, obligations). Phrase blacklists ban leaks someone has
  seen; tests ban the category.
- **Fail-closed on the page, fail-open on the scaffolding.**

## 6. Build order

1. **Copy-budget slice** (layer 2; approved direction): per-slot budgets from family × placement
   geometry, surfaced at retrieval and in tool results; longest-word bound; closes the 23/96 sweep
   root.
2. **Core-component variant interpretation** (caveat-1 debt): bring Hero and FeatureGrid variants
   to life first (every page uses them), then CTA/Masthead/StoryIndex/ArticleBody/Footer; ratchet
   shrinks with each.
3. **Seed voice** (content sameness): register-conditioned seed copy; retire the invariant strings
   ("Field evidence", "Details", "Put X to work.", `01/Primary signal`, engine-internal StatBand
   numbers); numbering becomes a family behavior (nav precedent shipped).
4. **Marks** (layer 3): per the existing plan, Phase 0 Field blinded round first.
5. **Stage geometry + choreography** (layers 1+4): declare-then-annotate, presets before IR.
6. **Astryx raid** (background, any time): token alignment, patterns taxonomy, calibration foil.

## 7. Decisions log

- 2026-07-28 — Choreography is a bounded annotation on declared stage geometry, not a layout kind
  ("judgeable at rest" accepted).
- 2026-07-28 — GSAP-style timeline language adopted as governed IR (semantics, not the library);
  two-tier presets-over-IR design.
- 2026-07-28 — Astryx: raid, don't adopt (tokens-only theming cannot carry per-family structural
  interpretation; no verifier; React runtime in the artifact).
- 2026-07-28 — Copy budgets approved as the first build slice; affordance-first shape of the
  display-fit contract upgrade.
- 2026-07-28 — Interpret-before-declare priority: existing dead variants precede new mark axes.
