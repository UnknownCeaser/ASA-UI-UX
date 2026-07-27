# ASA V7 — Expressive Substrate Plan

**Written 2026-07-24.** How V7 stops deferring to V6/V5.

## The framing

`ASA_V7_MODE=direct` already ships V7 first: it retains v6, waits for the v7 result, and selects v7
only after the rendered gate accepts it. Rejected, failed, or integrity-invalid runs leave v6
canonical. So V7 already wins when it succeeds, and V5/V6 exists to catch what it hands back.

"Competing with V5" therefore means one thing: **raising the rate at which V7 can express the page it
was asked for**, without weakening the verification that makes V7 worth having.

Two things assumed to be gaps are not. V7 already carries the full eight-capability bench surface
(`creative-assets.ts` handles `add_lens`, `add_screen_fx`, `add_mirror_hero`,
`add_interactive_character` alongside the four `generate_*`). And V7 genericity has reached `1.125`
(Generative Procedural); Dimensional Chrome's `2.0` is a family-level weakness, not an engine ceiling.

## The actual gap: novelty has nowhere to land

The governance for admitting new expression is **already built and unused**:

- `harvest/promotion.ts` implements a four-state ladder — `quarantined → candidate → trial →
  approved` — requiring known license, accepted source, ≥2 independent source designs, accessibility
  pass, responsive pass, visual-gate pass, distinctiveness ≥75, and an attributable reviewer approval.
- `artistryCapabilityFromApprovedHarvest` (artistry.ts) converts an approved harvest into a governed
  `ArtistryCapabilityDefinition`, pinned to its archetype, register, and allowed target components.
- `assessDistinctiveness` validates `document.artistry.escapeHatch` against that capability:
  approved status, archetype compatibility, register compatibility, target-component membership, and
  the presence of a fallback node.

**But the escape hatch is scoring-only.** Nothing in `compiler.ts` or `renderer-preact.ts` consumes
it, and `artistryCapabilityFromApprovedHarvest` is referenced only by tests. An approved capability
cannot place a single pixel on a page.

That one missing wire is why the model can arrange but never invent, and why the catalog grows only
at the speed of engineering. Closing it is the whole plan.

### The architectural constraint this must respect

`ArtistryIntent` is documented as carrying "intent and evidence, never implementation code." The
document must therefore reference `capabilityId@version` only. The fragment payload lives in the
engine-owned capability catalog, which is governed data, not model output. This keeps the V7
guarantee intact: the model still authors no HTML and no CSS.

## Slices

### Slice 1 — palette-application invariant (shipped)

For any archetype that redefines `--asa-color-bg` / `--asa-color-fg`, some rule in that archetype's
scope must actually apply `background` and `color`. Redefining the palette without painting it means
the V5 root design system paints instead — the Dimensional Chrome v1 defect.

Verified sound before adoption: 21 of 24 archetypes redefine the palette and **all 21 apply it**, so
the invariant holds across the entire passing corpus while failing the real defect.

This is a shift-left gate, not a new guarantee — the capture pipeline already caught this as
`contrast 1.21 < 4.5`. Its value is failing in `npm test` in seconds instead of during packet
generation, and documenting the invariant where it can't be forgotten.

### Slice 2 — the escape-hatch render path (the real work)

1. `ArtistryCapabilityDefinition` gains an optional engine-owned `fragment` (token-bound `html`,
   scoped `css`, content `digest`), populated by `artistryCapabilityFromApprovedHarvest` from the
   approved harvested template and sanitized at registration.
2. `compilePageDocument` accepts the capability catalog, resolves an approved escape hatch, and
   attaches the resolved fragment to the compiled target node.
3. `renderCompiledPage` renders the fragment scoped to the target, and emits its CSS into the page
   stylesheet under a capability scope.
4. **Fail-closed at every step**: unapproved capability, missing fragment, failed sanitization, or
   any rendered-gate finding falls back to the governed node. The required `fallbackNodeId` means the
   page carries the same information in governed form regardless.

### Slice 3 — harvest → capability registration (shipped, minus persistence)

`capability-registry.ts` converts approved harvested templates into capability definitions and
assembles the catalog the compiler consumes. A capability is confined to the governed components
whose editorial job matches the section role it was harvested from, so an approved hero composition
can never be substituted for a footer. Templates that dedupe to one capability id are collapsed;
anything unusable is reported with a reason rather than dropped.

`runV7ShadowGeneration` takes an injectable `loadArtistryCapabilities`, defaulting to the empty
catalog so tests and offline runs stay fail-closed without touching storage. A catalog that fails to
load logs and degrades to governed components only — it never fails a generation.

**Still open:** durable persistence. The catalog is assembled per run from harvest records; it is not
yet stored digest-pinned beside the catalog lockfile, so `capabilityId@version` is reproducible only
as long as the underlying harvest is unchanged. That matters before any document persists a hatch
reference — see the retirement hazard below.

### Slice 4 — family self-repair loop

`human-analysis.json`, both reviewers' labels, and per-item rationales are already structured. A
repair agent reads them and emits a **bounded diff restricted to register CSS and seed variant
maps** — never arbitrary code — after which the packet regenerates and the gates re-run. No proposal
ships without a fresh blinded round. This is the SkillOpt shape (quarantined candidate, blind-review
reward, fail-closed promotion) applied to families instead of skills.

## Rejected during planning

- **Blueprint-uniqueness gate** — falsified by evidence. Nine register pairs across the corpus share
  an identical `sectionBlueprint`, and one of them is Generative Procedural, the *best* genericity
  score in V7 history (`1.125`). Blueprint duplication does not cause genericity; weak per-register
  expression does. Shipping this would have failed the strongest family in the system. It may be
  worth reporting as an advisory metric; it is not an invariant.
- **Per-rule palette lint** — over-broad. 52 of 59 palette-redefining rules "offend" and all render
  correctly, because the archetype rule paints and register rules only redefine the cascading vars.
  Corrected to the archetype-level form in Slice 1.
- **Static font line-box lint** — the metric depends on which font actually resolves on the render
  host, and the existing capture gate already catches the collision (`display lines collide by
  12.7px`). A static table would be host-dependent for a defect that is already gated.
- **Props inference from harvested HTML to mint typed catalog components** — `HarvestedComponent` is
  a concrete instance, not a parameterization; separating content from chrome automatically is a hard
  and failure-prone problem. The escape hatch gets the expressive win without it, because content
  still comes from the target node's governed bindings.

## Semantics discovered while building

The escape hatch turned out to have **two distinct refusal classes**, and conflating them would have
been a design error:

- **Governance refusal** (unapproved status, wrong archetype/register, disallowed target component)
  is a hard compile error. `V7_ARTISTRY_ESCAPE_UNAPPROVED` is deliberately *not* downgraded by
  `distinctivenessGate: "report"`. A document may not reference a capability the engine will not
  honour, and it cannot ship pretending otherwise.
- **Integrity refusal** (digest mismatch, fragment that fails re-sanitization at the compile
  boundary) is a *catalog* fault, not an authoring fault. The document is valid, so it compiles, the
  governed target node renders in the fragment's place, and the refusal surfaces as
  `V7_ARTISTRY_ESCAPE_FRAGMENT_REFUSED` (warning). Falling back silently would have been a silent
  failure in the exact place least likely to be noticed.

### Known hazard: capability retirement

Because governance refusal is a hard error, retiring or removing a capability that a persisted
document references will make that document stop compiling. That is the correct fail-closed
behaviour, but it means retirement needs a migration path (rewrite the document to its
`fallbackNodeId`, or keep retired capabilities resolvable in a read-only state) before capabilities
are widely referenced. Not yet needed — nothing authors a hatch today.

### Security posture of the render path

`renderEscapeFragmentVNode` is the only place the renderer emits markup it did not construct.
Defence is layered and fail-closed:

1. **Allowlist sanitization at registration** — closed structural tag set (layout only: no `script`,
   `iframe`, `object`, `form`, `input`, `svg`, `style`, `link`, `img`, `a`), closed attribute pattern
   (no `on*`, no `href`/`src`/`id`), plus explicit rejection of `javascript:`, numeric entities, HTML
   comments, `expression()`, `@import`, `behavior:`, and any `url()` that is not an inline
   `data:image/`. An unanticipated construction is refused rather than admitted.
2. **Re-verification at the compile boundary** — the catalog is external input to the compiler, so
   sanitization and the content digest are both checked again before a fragment reaches a page.
3. **Provenance** — content originates only from ASA's own generated output that cleared the
   promotion ladder, including human reviewer approval.
4. **Scope confinement** — `scopeFragmentCss` prefixes every selector, including inside
   `@media`/`@supports`/`@container`/`@layer`, so a fragment cannot restyle the page around it.
5. **The code-free CSP profile** V7 already serves under.

The residual limitation worth stating plainly: sanitization is regex-based rather than parser-based,
which is why it is an allowlist and why it is applied twice. A parser-based sanitizer would be
stronger, and is the right upgrade if fragments ever accept third-party rather than ASA-generated
provenance.

## Verification at time of writing

`tsc` clean · node V7 suite **194/194** (the curated `test:v7` script now covers the new invariant
suites) · Chromium browser suite **703/703**. The three failures from `node --test "src/**/*.test.ts"`
are the browser specs run under the wrong runner — pre-existing, and reproduced with all of this work
stashed.

## Slice 5 — standalone V7 generation (shipped)

`standalone-generation.ts` + `POST /v7/generate` generate a page from a prompt with **no V6 run**.
The V6 dependency was never real: `resolveDesignSystem` is a pure synchronous lookup, so the identity
a V7 page needs is derivable from the archetype and prompt alone. The flow is archetype-select (or an
explicit `archetypeId`, which skips the call entirely) → `resolveDesignSystem` → V7 authoring →
design row → publication.

Governance is unchanged and unduplicated: the rendered artistry gate inside `runV7ShadowGeneration`
and `assessV7PublishEligibility` at the publication boundary still decide everything. A standalone
page is held to exactly the bar a V6-paired one is. `ASA_V7_MODE=off` still disables it.

`authorMode: "seed"` is exposed per-request: deterministic authoring with **zero LLM calls**, which is
the instant zero-cost tier.

### Measured on a live server

- Standalone reaches V7 authoring in **~0.45s** with no composition phase, against the V6-paired path
  which spends minutes on identity, logo, and illustration work before V7 starts.
- Seed mode completes authoring and rendering at **$0**, no provider calls at all.

### Blocker found: the distinctiveness gate's blast radius

`evaluateRenderedDistinctiveness` requires 3–24 candidates and renders **sibling archetypes purely as
comparison material** for pairwise distance. `assertLocalRenderSmoke` throws on *any* rendered
candidate, so a geometry defect in an unrelated family fails the subject page's generation. Three
consecutive standalone runs failed this way, every one naming `editorial-kinetic` — never the
requested archetype:

- `editorial-kinetic/wide: feature h3 escapes its card boundary`
- `editorial-kinetic/wide: glyph-glyph-overlap ... ("Northwind" / "Navigate")`

This is not specific to the standalone path — the V6-paired path uses the same gate, so it has the
same false-failure mode whenever `ASA_V7_DISTINCTIVENESS_MODE=gate`. It is newly *visible* because
`direct` + `gate` is now the running configuration.

The fix is to scope the smoke assertion to the subject candidate and treat a comparison candidate's
defect as an exclusion from the distance set rather than a failure of the run. That is a change to
gate semantics and is left for an explicit decision rather than made in passing.

## The subagent-authoring round — model authorship measured for the first time

Every board in this repo judges SEED-authored pages (`v7-local-smoke.ts` calls `createPageSeedDocument`
directly). `scripts/v7-subagent-authoring.ts` puts a model in the loop with no provider, by splitting
the injectable `runAgent` seam into `--phase=dump` (capture the real systemPrompt, tool schemas, and
seed document) and `--phase=replay` (execute a model's tool-call plan through the REAL session, so
every op hits its real validator). `--phase=packet` builds a review packet from authored documents.

Four independent Sonnet authors, one per dimensional-chrome register, marketing page kind.
**19/19 operations applied, zero rejections, 4/4 `agent-authored` and compiling.**

### Result: model authorship did not beat the seed

| metric | v4 seed (marketing subset) | authored | |
|---|---|---|---|
| release | 1.0000 | 0.6250 | worse |
| fidelity | 4.5000 | 4.0000 | worse |
| signature | 4.5000 | 4.3750 | worse |
| genericity ↓ | 2.0000 | 2.2500 | worse |
| hierarchy | 4.0000 | 3.8750 | worse |
| responsive | 4.0000 | 4.0000 | flat |

**But the reviewers split violently on release: A passed 1 of 4, B passed 4 of 4.** Both saw the same
defect; they disagreed only on whether it blocks release — the exact κ≈−0.05 problem the rubric-v4
severity anchor exists to fix, reproduced here. With n=4 pages the release delta is one reviewer's
severity judgement, not a quality measurement.

Both reviewers independently praised the copy — *"reads as authored-for-product rather than filler"*,
*"copy quality is generally strong and product-specific"*. The agent improved the thing the rubric does
not score, and was penalised for a defect it was not permitted to fix.

### Why the agent could not win this board

1. **`Field` is invisible.** It is absent from the 29.8k-char system prompt entirely. Four models, each
   explicitly told to consider it, went looking and could not find it. `retrieveCatalogForIntent` never
   surfaces it, so a shipped, tested, gate-clean component is unreachable in production.
2. **The distinctive components have no safe editing path.** `setProps` is an `anyOf` discriminated by
   `const` nodeId admitting only `nav_main`, `hero_main`, `features_main`, `cta_main`, `footer_main`.
   SceneField, Gallery, Ticker and DataLedger have no schema surfaced. They are reachable by
   `replaceNode` — chrome-foundry proved it, and its calls were accepted — but **three of four models
   judged that too risky and declined.** The lockout is enforced by uncertainty, not policy.
3. **The page was failed for a seed defect inside that lockout.** `createRegisterSceneField` built
   chapters as `[primaryGoal, facts[0], facts[1]]`, and `primaryGoal` is derived FROM `facts[0]`, so
   chapters 01 and 02 always repeated: "Origin: X" / "Field: X". Reviewer A failed three pages on it.
   The one page that passed A is chrome-foundry — the only author that reached into the locked
   component and fixed it. **Fixed** here by deduplicating chapter subjects, with a regression test.

So the agent's action surface is exactly the layer four reviewers have repeatedly called "shared
infrastructure", and it is locked out of the layer that carries register signature.

### A schema class that advertises what the engine cannot render

`hero.metric.value` and `StatBand.items[].value` are declared `Text(80)` while rendering at
`clamp(4rem,10vw,9rem)` (64–144px) and 5rem respectively. They are numeral slots holding `"01"`.
**All three authors who touched that slot chose an unrenderable value** — `6EE846FE`,
`ASA-882D8607`, `True North` — and only mercury was safe, by leaving it untouched. Chrome-foundry
burned two repair rounds on it; in production that is the entire `maxArtistryRepairs` budget spent on
a missing `maxLength`. An audit found 17 text slots rendered at ≥3rem; headlines are governed by the
8-word display budget, the numeral slots are not governed at all.

This reframes the cost work: a meaningful share of authoring spend is repair rounds against
constraints that should have been schema-expressible. Fix the schemas before optimising the loop that
works around them.

### Honest limits of this result

n=4 pages / 8 reviews; Claude rather than the configured grok-4.5; and plan-then-replay gives no
interactive feedback, which understates agent performance. A positive result would have been strong;
this null result is weak evidence about model capability and strong evidence about the action surface.

## Round 2 — the same experiment through an opened action surface

After `f148eef` (Field reclassified `primitive`; `setProps` falls back to the governed catalog for any
node present in the document), the identical experiment was re-run: same registers, same briefs, same
seed documents, same instructions.

**Behavioural change, 4 of 4 authors:** every author now edits `scene_register` — plus `ticker`,
`ledger`, `gallery`, `media` where present — the components all of them previously declined as
"structurally locked". Foundry stated the underlying contradiction exactly: in round 1 it used
`replaceNode` on those nodes, *"which the system prompt explicitly forbids ('Author its content with
setProps'), since all three nodes already have dedicated setProps schemas."* The instructions and the
affordances disagreed; three models obeyed the prompt and did nothing, one disobeyed and produced the
only page a reviewer passed.

| | round 1 (locked) | round 2 (open) |
|---|---|---|
| repair rounds | 4 across 3 pages | **0** |
| gates cleared first attempt | 3 of 4 | **4 of 4** |
| substantive edits per page | 6–9 | 8–9 |
| defects filed (8 reviews) | 3 + severity split | **0** |

### Against the bar

| threshold | bar | locked | open | |
|---|---|---|---|---|
| release rate | 0.75 | 0.6250 | **1.0000** | PASS (was MISS) |
| archetype fidelity | 4.00 | 4.0000 | 4.3750 | PASS |
| signature legibility | 4.00 | 4.3750 | 4.3750 | PASS |
| hierarchy usability | 3.50 | 3.8750 | 3.7500 | PASS |
| responsive coherence | 3.50 | 4.0000 | 4.1250 | PASS |
| genericity | ≤2.00 | 2.2500 | 2.1250 | MISS |

**5 of 6 thresholds, up from 4 of 6.** Release moved 0.625 → 1.000: both reviewers passed every page
and filed no defects at all.

### The one remaining miss is now precisely located

Genericity sits at 2.125 — seven of eight labels are a 2, and both reviewers give the identical
reason. Reviewer B: *"All four pages share the same dimensional-chrome skeleton (nav → hero+stat →
seeded scene → register-specific block → three-part features → CTA band → footer) … hence genericity
2, not 1."* Reaching 1 requires a composition that "would not survive being swapped to another design
family or another product".

The agent can now author **every node's content** and still cannot change **the page's section
sequence** — that is fixed by the register blueprint, and the system prompt discourages recomposing
the seed spine. So the remaining constraint is structural composition, not styling.

**This re-scopes the Vega-Lite work.** The original plan was four per-instance *style* axes
(edge/surface/seam/emphasis). The evidence says styling is not the binding constraint: content
authorship alone took release from 0.625 to 1.000 with zero defects, and left genericity pinned by
the spine. The bounded per-instance override layer should therefore target **spine composition** —
which sections appear, in what order, at what proportion (`Field` belongs here) — not surface
treatment.

### Caveat

Round 2 authors were re-run without clearing round-1 `plan.json` files, and at least two read their
predecessor's draft. The behavioural finding (previously unreachable nodes are now edited) is directly
attributable to the surface change and the authors say so explicitly; the score delta is partly a
second-iteration effect and should not be read as a clean A/B.
