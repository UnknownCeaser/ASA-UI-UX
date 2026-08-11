# Decision: the alternate design language for ASA

## 1. The verdict

**Build Ply's diff-shaped surface syntax with Triptych's named slots grafted in as the universal node handle, and do not build a geometric primitive into the language at all.** Call it **Ply‑N**. The bet is that the language's job is to make the *refusal channel* cheaper and the *authorial diff* measurable — not to close the picture gap, which the repo's own evidence says is not a language problem. The cost of that bet is explicit: Ply‑N buys 2.30x against the persisted document (1.54x minified, 2.45x on non-copy scaffolding), touches zero lines of the renderer, the 591KB stylesheet, the 30-component catalog, the 56 diagnostics or any capture gate — and it leaves "make a picture" exactly as unsolved as it is today.

The honest addendum, which the brief invited: **no proposal is buildable as stated for the thing all three claim to be for.** PLINTH is a renderer and 96-register CSS rewrite wearing a language migration's clothes (verified below). Triptych's `figure` makes node-link drawings, an artifact class no blinded reviewer ever cited, and it hands the figure grammar *and the layout algorithm id* to the register — so it amplifies the sameness it was built to fix. Ply says plainly it does not close the gap and hands off to machinery that was already in the room when the human refused. What *is* buildable for the picture gap is a prop, not a primitive: see §6.

---

## 2. The language

### 2.1 Primitive set

Ply‑N is Ply's line grammar. The vocabulary — 30 components, 107 variants, 5 mark axes, 6 style axes, 48 glyphs — is untouched; that is deliberate and it is what makes the migration free.

| Primitive | Form | Note |
|---|---|---|
| Header | `ply1 <kind> <archetype>/<register> base=<digest> via=<source>` | `base` is the content-addressed catalog+register digest. Non-negotiable: the moment 81% of the spine is inherited, a register edit silently re-renders history and every ratcheted floor (`V7_REGISTERED_SUB_FLOOR`, the 0/2880 surface matrix) measures a page that no longer exists. |
| Document field | `title …` / `thesis …` / `tension a / b` / `ds …` | key, then rest-of-line verbatim. |
| Obligation | `owe <tag> [artifact] <provenance> <fact…>` · `owe <tag> declined <reason…>` | `fact` and the decline survive; a reviewer weighs them. |
| In-copy mark | `[literal]{tag}` | ASCII, Djot/Pandoc/Quarto spelling. Replaces `mustInclude` *and* `coverage.nodeId` — 100% of mustInclude literals were measured verbatim in page copy, and the mark is already sited in the covering node's own props. |
| **Node line** | `<slot>[#id] [.variant] [@anchor] [~placement] [%mark…] [*]` | **The graft.** The slot name is the node id, anchor base, evidence handle, stage endpoint, sourceMap key and DOM handle. `#id` overrides only where a legacy id differs. |
| Prop line | `<key> <rest of line verbatim>` | Key names kept, deliberately. No continuation rule anywhere. |
| Reference | `-> <slot>` | Symbolic; the slot's `@anchor` supplies the emitted slug. |
| List prop | `<key>` then one indented line per item | One form per type. No pipe/line fork. |
| Record array | `<key> :: f1 \| f2 \| f3` header, indented rows | Field names after `::`, always. Last field absorbs the remainder. |
| Nested record | `<key> :: heading + links` | Final field is a deeper-indented run (Footer.columns). |
| Stage bracket | `[<region> <depth> <hold>` … `]` | In place, not a range. An insertion inside is visible locally. |
| Asset | `bg <assetId> \| <alt> \| scrim=strong` | |
| Motion | `move <prop> <from> -> <to> on <region\|enter> [ease]` | Written on the node it targets. |
| Escape | `hatch <capabilityId>@<v> -> #target fallback #node : <justification…>` | Identical contract, terser surface. |

Four changes from Ply as proposed, each fixing a defect a judge verified:

1. **Named slots replace ordinal spine binding.** Ply's `#ticker_register` with no component name relies on "the Nth spine entry binds the Nth blueprint slot" — delete one node and every node after it silently rebinds. That is a surgical-revision landmine bought for 176 bytes on the friendliest page in the corpus. Slots kill it and cost nothing.
2. **`::` means "declare field names," always.** Ply's own flagship sample writes `columns :: Tier | Bench work | Turnaround | Rate` — data after `::` — while writing field names after `::` in three other places. DataLedger has two props (`columns: string[]`, `rows: string[][]`); they get two lines.
3. **ASCII-only syntax; marks and placement carry sigils.** `%` for marks, `~` for placement, `->` never `→`, `[x]{tag}` never `«…»`. Triptych's Unicode arrows fail *silently*: prop values are bare-to-EOL, so a model emitting `->` where the grammar wants U+2192 produces a valid document with a dead literal string, no diagnostic. Sigils also give a decoder a constrainable next-token class.
4. **Build-time assertion, new:** minimum edit distance ≥ 2 across the union of the 15 non-`none` mark values and the 5 placement values. `ruled` (edge) and `rule` (seam) are currently distance 1 and both bare tokens. No proposal caught this.

> Correction on the record: there are **15** non-`none` mark values (4+4+3+2+2), verified in `marks.ts:30-34`. PLINTH asserts 21 twice and builds its terseness argument on it. Ply and Triptych count correctly.

### 2.2 Defaults and cascade model

One precedence list, declared as data, never computed from shape:

```
catalog initial < component defaults < register recipe < register blueprint < node
```

No two sources share a rank, so a field's value is locally determinable — the precondition for an agent self-correcting against a diagnostic. **Explicitly not CSS specificity**: r13c's real defect was a cascade pair-split at (0,3,0), and computed precedence is how it stayed invisible. Totality is a build-time assertion over 24 archetypes × 96 registers (vanilla-extract's `createThemeContract` discipline), so no gate ever handles an absent field.

`componentVersion`, `registerVersion`, `identity.version` and `signatureMoveId` become XML `#FIXED` — *unwritable*, not defaulted. `V7_COMPONENT_VERSION_MISMATCH` becomes unreachable code rather than a live path.

**Presence is a correctness requirement, not an optimization.** The parser emits `{resolved: PageDocument, authored: Set<jsonPointer>}`. Legality gates read `resolved`; taste gates read `authored`. Three gates read authorial choice, not resolved state: the slop battery's all-marked/none-marked rule, `assessDistinctiveness`'s variant-range ≥3, and `compositionFingerprint`. If omission ships before presence, none of them break — they silently become properties of the register and return identical verdicts for every page it produces. That is the worst available failure mode, and it is why presence is milestone M1 and omission is M3.

The payoff is larger than the fix. `compositionFingerprint` is FNV-1a over the *resolved* component.variant tree; on chrome-foundry-marketing the resolved spine is 100% the register's blueprint. Today's cross-page-sameness metric is measuring the register. Fingerprint the authored diff and it measures the author — which is the exact defect three blinded boards refused pages for. **This is the single best idea in the entire proposal set and it is free once M1 lands.**

### 2.3 Geometric floor

There isn't one, and that is the recommendation, not an omission. Ply‑N's contributions to geometry are three bounded, real things:

- **The `::` fold halves the one geometric primitive that exists.** `Diagram.props` is four uniform record arrays (nodes/edges/regions/legend); the measured node is 1,464 bytes, 66% raw `x`/`y`. This is the only place in the catalog where tabular eligibility is near 100%.
- **New governed geometric tokens become cheap to add** — one more sigil-prefixed bare word on a node line (~7 bytes) instead of a nested key (~25).
- **Marks and placement become unrepresentable-if-wrong** rather than refused-if-wrong: the grammar has no numeric production at the placement position, so `contracts.ts`'s warning that a length makes it "CSS authoring with extra steps" is enforced by the parser.

What Ply‑N does *not* do is invent a drawing primitive. Both proposals that did built on a shared misreading. `diagram-layout.ts:13-17` says verbatim: *"A naive 're-run the greedy with wider boxes' is unsound… \[the two-phase design measures\] every box AT THE POSITIONS THE RENDERER WILL CHOOSE. **Sound by construction** under the model…"* PLINTH's strongest claim ("that entire apparatus is deleted, not improved… the unsoundness has no referent") and Triptych's opening line for its geometric floor ("you cannot soundly audit a greedy algorithm by re-running it") both attack the naive version the file explicitly rejects. The incumbent is sound; neither proposal has a reason to retire it.

### 2.4 The sample page

`chrome-foundry-marketing.plyn` — **4,395 bytes measured**, against the real `v7-r13c-treatment/chrome-foundry-marketing/authored-document.json` at **10,092 persisted / 6,760 minified** (both verified; PLINTH's 6,806 is wrong).

```
ply1 marketing dimensional-chrome/chrome-foundry base=7c41a9e2 via=bias
ds ds_subagent_chrome-foundry-marketing
title Halcyon Audio — Vintage Amplifier Restoration
thesis A lit spatial-material system where liquid metal and receding depth planes stage the interface as objects in one governed volume; reflection and parallax are evidence of the light rig, never decoration. The page must make this identity legible through composition, not merely palette and typography.
tension disciplined / disruptive
owe ident brief Halcyon Audio is a repair shop restoring vintage amplifiers.
owe tiers artifact illustrative The page presents the shop's service tiers as a real table a visitor could choose from.
owe turn artifact illustrative Turnaround times are stated per tier alongside the work each tier covers.
owe book brief Visitors can book the bench; booking opens at intake with a written quote.

nav .dense-index *
  brand Halcyon Audio
  links :: label | -> slot
    Service tiers | -> ledger
    The process | -> features
    The pour floor | -> scene
  action Book intake | -> cta

ticker
  label Bench status
  items
    Bench intake open
    Restoring vintage amplifiers
    Turnaround quoted in writing
    Reserve a bench slot

hero .data-led *
  eyebrow Vintage amplifier works
  headline Your amplifier goes back on the bench, then back on stage.
  body Halcyon Audio is a [repair shop]{ident} [restoring vintage amplifiers]{ident} — each one opened, measured, and rebuilt at a single bench. Service tiers, turnaround times, and booking are posted below, and every job is confirmed with a written quote at intake.
  primaryAction Book a bench slot | -> cta
  secondaryAction See service tiers | -> ledger

[production-line layered first

scene @pour-floor ~full-bleed %sunken %rule %parallax *
  eyebrow The pour floor
  heading Metal, heat, and signal
  description Poured metal cools into a lit plate the way a rebuilt chassis settles into spec — heat applied with intent, then held until it proves stable. The bench works to the same discipline.
  seed ASA-73FDF1D2
  interactionHint Turn the plate under the light
  chapters :: label | title
    01 | Intake — the chassis is opened and measured
    02 | The pour — joints reflowed, worn parts replaced
    03 | Proof — the amplifier holds spec under load

ledger .timetable @service-tiers ~offset-start %ruled %raised %strong *
  heading [Service tiers]{tiers} and [turnaround]{turn}
  columns
    Tier
    Bench work
    Turnaround
    Rate
  rows
    01 — Service | Deep clean, bias set to spec, worn passives replaced | 5 bench days | $180 flat
    02 — Overhaul | Power supply rebuilt, out-of-spec parts replaced, transformer load-checked | 2–3 weeks | $420 + parts
    03 — Restoration | Full teardown to bare chassis, period-correct rebuild, cabinet refinished | 6–8 weeks | Quoted at intake
  caption Representative tiers, rates, and turnaround windows — every amplifier is confirmed with a written quote before work begins.

features .ruled-list @process *
  heading How the bench works
  items :: badge | title | body
    01 | Intake and listening test | The amplifier is played, measured, and photographed before a screw turns. You leave with a condition report and a firm written quote.
    02 | Work logged to the chassis | Original parts stay where they measure true; what fails is replaced, and every substitution is entered in the works ledger against your serial.
    03 | Proof before pickup | The rebuilt unit runs a full bench test at rated load, and its final measurements go home with the invoice.

]

cta .band @book ~full-bleed %rule %strong
  headline [Book]{book} your amplifier onto the bench.
  body Booking opens at [intake]{book} — pick the tier that fits, and the bench confirms your slot, rate, and turnaround in writing before any work begins.
  primaryAction Choose your tier | -> ledger
  bg asset_lumen_field | Molten poured metal cooling across an iron plate | scrim=strong

footer .dense-index
  brand Halcyon Audio
  statement A repair shop restoring vintage amplifiers — serviced, overhauled, and restored at one bench.
  columns :: heading + links
    The bench
      Service tiers | -> ledger
      How the bench works | -> features
      The pour floor | -> scene
    Booking
      Reserve intake | -> cta
  legal © Halcyon Audio. Quotes in writing at intake.
```

### 2.5 Honest byte count

| | bytes | ratio |
|---|---|---|
| `authored-document.json` as persisted | 10,092 | 1.00x |
| minified | 6,760 | — |
| **Ply‑N above** | **4,395** | **2.30x persisted / 1.54x minified** |
| irreducible prose inside the Ply‑N file | ~2,770 (63%) | — |
| Ply‑N non-copy scaffolding | ~1,625 | **2.45x** vs 3,990 minified scaffolding |
| with legacy `#id` overrides for corpus fidelity | 4,496 | 2.24x / 1.50x |

Three things to notice. **Sixty-three percent of my file is human copy** — no language beats this one by more than ~1.5x, ever. The brief's census target of ~2,900 minified bytes/page is *below its own stated irreducible floor* (7,171 B/page), and the 3.4x ceiling is arithmetically contradicted by the same census's 50,200-of-71,128 irreducible line, which gives 1.42x. And the 591,020-byte stylesheet — verified byte-identical across all 7 pages — is 94–96% dead per page; pruning it is a 6.7x–25x win requiring **no language at all**. If the goal is a smaller artifact, that work strictly dominates this document. Bytes are not why to do this.

---

## 3. Why this and not the others

| Proposal | Authorability | Expressiveness | Buildability | Mean |
|---|---|---|---|---|
| Ply | **7.5** | 3.0 | **8.0** | 6.2 |
| Triptych | 7.0 | 5.0 | 7.0 | 6.3 |
| PLINTH | 3.5 | **7.0** | 4.0 | 4.8 |

Triptych edges Ply on the mean and loses on the decision, because its two extra points are bought with a primitive that fails its purpose (§6) while its deficits are verified self-contradictions in the acceptance test it proposes to gate on.

**PLINTH is disqualified by a repo fact, not a judgement.** It states "Render: Unchanged… same 591KB governed stylesheet" and, in the same section, `frame → div/section/grid; text → h1..h6/p/span chosen by role`. I verified these are incompatible: `renderer-preact.ts:429` is a 30-case `switch (node.component)`; line 96 emits `class="asa-v7-${component.toLowerCase()} is-${variant}"`; and `register-expression-expansion.ts` — 353,840 bytes carrying all 96 registers' visual expression — is component-keyed (356 `asa-v7-hero`, 273 `asa-v7-story`, 249 `asa-v7-feature`, 225 `asa-v7-editorialmasthead`). The moment PLINTH's Phase 2 gives `hero.data-led` a geometric body of frames and texts, the DOM stops carrying `asa-v7-hero is-data-led` and every one of those selectors goes dead. PLINTH is a rewrite of the renderer, the register expansion and the most defect-scarred artifact in the system — the one where the r13c ink/ground pair-split lived and where 0/2880 was ratcheted. Its own Phase-2 oracle (run every gate twice, keyed on component then on role, until they agree) is structurally blind to this, because the gates read the document and the breakage is in the CSS. Add: positional bodies with no keys (nothing for a decoder to constrain, dropped-line shifts undiagnosable), a 2-vs-3-space continuation discrimination, a def signature deliberately reordered against the schema, a flagship exemplar that drops `Hero.metric` out of expressibility and truncates its own hero body, and the 21-vs-15 mark miscount. It is the only proposal whose showcase page contains **zero instances of its own headline primitive**.

**Triptych fails its own gating test twice.** Its Step-4 acceptance criterion is print → parse → structural equality against the committed JSON. But its vocabulary says "the slot name IS the node id," and the committed corpus carries `scene_register`, `hero_main`, `ledger_register`, `sequence_main`. Those cannot both hold. Node ids are DOM `data-asa-*` handles, sourceMap keys, obligation coverage targets and stage endpoints, and they are baked into `__screenshots__` baselines — so renaming them is not cosmetic. (Ply‑N's `#id` override fixes this for 101 bytes on this page and 0 on new pages.) Second: Triptych exiles `designSystemId`, `id` and `selectionSource` from the language as "orchestration," but `PageDocument.id` is a required schema field and `identity.designSystemId` is what the renderer *throws* on mismatch against — so a `.page` file is not self-identifying and the round-trip cannot close without out-of-band state, which is exactly the self-containment property Triptych correctly protects elsewhere with the base digest. Third: a brand-new component (`figure`) inherits zero per-register CSS expression, so figures render identically across all 96 registers — the sameness defect, reintroduced by the primitive meant to cure it.

**What each proposal contributes to Ply‑N, per the judges' named grafts:** named slots as universal handle (Triptych → Ply, ranked the best surgical-revision property in the set); ASCII sigils (Ply → Triptych); correct DataLedger encoding (Triptych → Ply); sigil-prefixed mark/placement classes and the in-place stage bracket (PLINTH → both); printer-first round-trip as the gating deliverable (Triptych → all); presence-before-omission ordering (Triptych → all); rendered-byte equality rather than gate-verdict equality as the migration oracle (Ply → PLINTH, the graft that would have caught PLINTH's own fatal flaw). Two grafts are **rejected**: PLINTH's `role` tag as a *language* feature (it is a good catalog-side diagnostic enrichment and requires no surface change — take the idea in M4, not the syntax), and Triptych's `figure` (§6).

---

## 4. The tech shortlist

All licenses below were verified from primary sources this session. Nothing here is vendored into the page path.

| Candidate | License | Maturity | Role in Ply‑N | Embedding cost |
|---|---|---|---|---|
| **Penpot `touched` attr-group override** | MPL-2.0 | 58,162★, pushed 2026-08-06 | The verified instance-as-delta mechanism; group-granularity presence tracking → the `authored` set | Doctrine only. Zero. |
| **Protobuf explicit field presence** | BSD-3-Clause | Production | The doctrine governing every omit-if-default; proto3's removed-then-re-added-in-3.15 history is why presence ships before omission | Doctrine only. Zero. |
| **XML 1.0 `#FIXED` / `#IMPLIED`** | W3C Recommendation | Normative | `componentVersion`/`registerVersion`/`identity.version`/`signatureMoveId` unwritable; resolve-before-validate contract | Zero. Ships in M0 alone. |
| **CSS Cascade 5 defaulting (not specificity)** | W3C spec | Normative | The totality property to assert exhaustively. Specificity explicitly refused | Zero. |
| **CUE `*` default-in-disjunction** | Apache-2.0 | 6,217★, pushed 2026-08-05 | Collapses `register.defaults` and `allowedAxes` into one per-axis declaration so they cannot drift | Semantics only. Zero. |
| **Typst numbered spans + set-rule scoping constraint** | Apache-2.0 | 55,308★, pushed 2026-08-04 | Edit-stable span ids for the `spanMap`; the rule that scoped defaults may supply only *optional* params | Mechanism only. **Not embeddable** — HTML export is documented "Do not use for production." |
| **Djot / Pandoc bracketed spans** | Djot MIT / Pandoc GPL-2.0-or-later | Djot 2,023★, pushed 2026-07-01 | `[literal]{tag}` — chosen because the spelling is dense in training data | Convention only. Zero. |
| **TOON tabular folding** | MIT | 25,094★, pushed 2026-08-05 | The `::` record fold, applied only where uniform-record eligibility is real | Concept only. Zero. Its own README says JSON wins below ~40% tabular eligibility. |
| **Hiccup / Pug / Slim selector shorthand** | EPL-1.0 / MIT (npm only, no repo LICENSE) / MIT | All maintained | `.variant` on the node line | Syntax idea only. Zero. |
| **Kubernetes SSA `managedFields` + `patchMergeKey`** | Apache-2.0 | Production | Per-field ownership at scale; `patchMergeKey` is why `sectionBlueprint` must gain stable slot names (RFC 7386 cannot diff an array) | Doctrine only. Zero. |
| **Rive core defs — stable `{int,string}` keys + `alternates`** | MIT | 1,130★, pushed 2026-08-06 | Two-way key registry so a record's positional field still resolves back to a schema name in a diagnostic | Doctrine only. Zero. |
| **Vega-Lite rule-based defaulting** | BSD-3-Clause | 5,439★, npm 6.4.3 | The evidence that compression comes from defaulting, not punctuation. **Replicated exactly**: 633 pairs, 8.55x aggregate, 7.32x median, in verbose JSON | Evidence only. Zero. |
| **Style Dictionary expand-before-you-work (`original` beside `value`)** | Apache-2.0 | 4,761★, npm 5.5.0 | The authored/resolved split, validated by a shipping tool | Discipline only. Zero. |
| **D2 `d2oracle` + `compile()` coordinates** | MPL-2.0 | 24,851★ (org moved to d2lang/d2); npm 0.1.33 | Typed pure edits over a text source of truth, for canvas write-back. **Upgrade over prior surveys**: `compile()` *does* expose `Diagram.shapes[].pos/width/height` and `Connection.route[]` — the caveat that this was unverified is now resolved in D2's favour | Optional, deferred past M5. If used, take coordinates only; never ship its themed SVG. |
| **Panda `staticCss`** | MIT | 6,148★, npm 1.12.0 | The *shape* of the 591KB-stylesheet fix: enumerate (recipe × variant × condition) tuples that `CompiledPage` already computes | Concept only. ASA needs no dependency. |
| **Lightning CSS visitor API** | MPL-2.0 | 7,646★, npm 1.33.0 | Mechanical layer of a stylesheet pruner. Trap: `unusedSymbols` is the wrong tool — ASA's dead bytes are scoped by `[data-asa-register=]` attribute selectors, which it does not prune | Real dependency if the pruner ships. Out of scope here. |
| **Cassowary / nucleic-kiwi** | BSD-3-Clause (LICENSE read verbatim; prior surveys left this unverified) | 776★, pushed 2026-08-04 (C++/Python). JS ports: `@lume/kiwi` BSD-3-Clause, last publish 2024-09-17; `IjzerenHein/kiwi.js` **archived 2021** | **Refused for Ply‑N.** Its authors state "many equally good solutions, any one is a correct answer" — incompatible with byte-comparing replay. The licensing blocker earlier surveys flagged is *not real*; the engineering one (no maintained permissive JS port) is | N/A |
| **Penrose Domain/Substance/Style factoring** | MIT | 7,966★, pushed 2026-08-04 | **Refused for Ply‑N**, cited for its economics only (373 substances @575B mean over 135 styles @5,435B mean — replicated exactly). Its optimizer is exterior-point over L-BFGS reporting "the penalty loop stopped," with **zero of 75 error tags** naming a violated constraint | N/A |
| **Satori + resvg** (picture path, §6) | Satori MPL-2.0; resvg crate Apache-2.0 OR MIT; **`@resvg/resvg-js` npm binding MPL-2.0, no release since 2024-03-26** | Satori 13,742★ npm 0.29.0 (2026-07-23); resvg crate 0.48.1 (2026-08-02) | Only if the asset path ever needs SSR text-to-vector. **Unverified risk nobody tested: whether `embedFont:true` (text as `<path>`) blinds the glyph gate.** | Real dependency; carry the license split. |
| **SVGO** | MIT | 22,619★, npm 4.0.2 | Asset pipeline only. **Unverified: run-to-run determinism was never tested by anyone.** Do not put it under a byte-comparing gate until it is | Real dependency, currently disqualified |

Removed from any shortlist: **Motiff** (discontinued; motiff.com now reads "Motiff has been discontinued"). **Basalt** (does not exist — a 2019 blog post about unreleased work). **Cope and Drag** repos (all 404 now; the arXiv paper 2412.03310 is real and is the only citable artifact). **EDN** (no license declared at all, contrary to prior surveys). **Subform** (PROPRIETARY non-commercial, dead since 2018 — model only, never vendor). **Asymptote** is GPL-3.0, not LGPL — the dynamic-linking fallback prior surveys assumed does not exist.

---

## 5. The migration path

Ply‑N is a bijective codec into `PageDocument`, seated at `migratePageDocument` — which I confirmed really does take `unknown` and dispatch. **Nothing must be rewritten.** Renderer, register CSS expansion, the 591KB stylesheet, `catalog.ts`, `schemas.ts`, `contracts.ts`, the 56 diagnostics, `auditDiagramLabels`, `V7_FONT_ADVANCE_TABLES`, and every capture gate are untouched at every milestone.

**M0 — no language, ships this week, independently.** `#FIXED` on `componentVersion` / `registerVersion` / `identity.version` / `signatureMoveId` (~1,900 corpus bytes and four classes of author error that stop existing). Promote `CatalogLockfile.digest` from compiler output to a required document header and extend it over the register. Give `sectionBlueprint` stable slot names — derive from component name, ordinal-suffixed on repeat; chrome-foundry marketing's eight are already unique, so this is mechanical and edits no register data. *Honest limit found in verification:* `sectionBlueprint` is `Readonly<Record<"marketing"|"editorial", readonly string[]>>` (`contracts.ts:439`) while `PageDocument.kind` has seven values — **blueprint-diff covers 2 of 7 kinds today.**

**M1 — presence, before any omission.** Add `origin` to `CompiledNode` at group granularity (`{variant, marks, placement, copy, structure, binding}`). Declare per gate which it reads. Retro-mark all committed documents "authored" — they all are — so the corpus stays measurable across the transition. **Non-negotiable ordering.** You cannot reconstruct authorial intent from a corpus authored while presence was absent.

**M2 — the printer, first and alone.** `doc2plyn(PageDocument, base) → text`. Then the parser. Acceptance: print every committed document, parse back, deep-equal against the original. A round-trip oracle with no new judgement in it — and it makes the write-back path the refinement canvas needs a *gating deliverable* rather than an assumption. Ship spans here; everything later depends on them.

**M3 — the seam, under `report`.** A `.plyn` branch on `migratePageDocument`. Compile both arms and diff not only the `CompiledPage` outputs but **the rendered HTML bytes** — this is the oracle that catches renderer/CSS divergence, the class of failure that would have sunk PLINTH invisibly. Every gate rides the existing `"enforce" | "report"` switch on `compilePageDocument`'s options bag; flip gate by gate as data supports it.

**M4 — the authoring A/B.** Run the r13c subagent harness in both arms on identical briefs. Measure compile-first-pass rate, repair rounds to green, blinded-board outcome. Budget 3–4 repair rounds. If Ply‑N loses, the codec means nothing is stranded. Optionally add `role` tags to the *catalog* here — as a diagnostic and gate-keying enrichment only, with no surface change.

**M5 — promotion, conditional on M4.** Ply‑N becomes the authoring surface; `PageDocument` stays the persisted, validated, compiled form. The `authored` set must be persisted alongside — otherwise `doc2plyn` after a canvas edit cannot know which fields the author wrote versus which the register supplied, and every round-trip silently collapses authored-equals-default into omitted. This is Ply's one unexamined hole and it makes the presence set part of the persisted format.

**Gates needing rework, exhaustively:** the slop battery's mark-distribution rule, `assessDistinctiveness`'s variant-range, and `compositionFingerprint` must read `authored` (correctness, M1). `V7_CONTENT_OBLIGATION_UNPAID` re-derives `mustInclude`/`coverage` from in-copy marks — **the artifact payload floor is untouched and stays load-bearing** (a mark on "Service tiers" still does not put a table on the page). `V7_CONTENT_ANCHOR_UNRESOLVED` and `V7_MARK_INVALID` move to parse time with a line and column. Three of five stage refusals become unrepresentable. `capability-parity.test.ts` is unchanged and unextended — because Ply‑N adds no capability. `surface-pairing.ts` and the browser matrix are not touched, deliberately: which rule wins `color` versus `background` is a fact about the cascade, and no surface syntax moves that into static analysis.

---

## 6. What this does not solve

**It does not close the picture gap, and the evidence says the gap is not a language problem.** `plate-quality.ts:4-14` states it directly: both r13 release refusals cite the abstract plate ("Weak Abstract asset"; "the abstract Asset used is weak"), and then — *"both arms authored against byte-identical manifests, and the human refused fog-observatory-editorial's TREATMENT while releasing its CONTROL. Same plates, opposite verdicts — so plate-intrinsic weakness is not what separated them; binding and prominence did."*

PLINTH's `path` attacks plate intrinsics. Triptych's `figure` attacks node-link diagrams, which no reviewer mentioned. Ply's handoff to "engine-side generation behind the asset slot" is `creative-assets.ts` plus `lumen-assets.ts` — five procedural SVG generators, LMN1 codes, per-register plate recipes with per-register tuning, MODE_NEIGHBORS dealt alternates — all of it shipped and all of it present in the room when the human refused.

The buildable move, which none of the three proposed, is a **prop, not a primitive**. I verified `registerJitter(registerId)` in `lumen-assets.ts:190`: plate tuning jitter is keyed on the register id, so two pages in one register receive identical mode, identical tuning and identical palette, differing only by a seed hashed from the cell id. Expose `LumenDesign["tuning"]` (gloss, warp, soft, lightAngle, flow, grain, lines, stretch, exposure, contrast, irid) and the `MODE_NEIGHBORS` dealt alternates as **page-level authorable fields on the existing asset binding**. That is a bind-time change of roughly twenty lines that inherits `validateRenderableAssets`, the `mediaRecipe.allowedModes` check, the role fitness check and the required-alt obligation unchanged. It ships identically under today's JSON. It is a better use of a week than any of the three languages.

Also unsolved, stated plainly: the 591KB stylesheet (a pruner is a 6.7x–25x win and needs no language); cross-page sameness itself, of which `lumen-assets.ts:27-29` records that seven unmapped archetype families "silently defaulted to chrome for five boards, which is one third of the 'asset and color reuse make it similar' sameness the human named on three of ten pages"; the interior-prose-with-a-pipe hazard in `items :: badge | title | body`; the fact that a prop string can never contain a newline; and whether frontier-scale models actually beat the ConCodeEval (62.8% JSON / 40.1% YAML / 18.9% XML) and Notation-Matters (89%→53% emitting TOON, +8–11% total tokens after retries) results — no study tested above 32B and ASA runs a 122B MoE. **The evidence for Ply‑N's reliability on ASA does not exist.** That is what §7 is for.

One incidental finding worth escalating independently: a corpus page was reported rendering to three different screenshot byte-lengths from identical input. If true, the byte-comparing capture instrument is already unsound on 1 of 7 pages, and it should be fixed before it is used to grade a language.

---

## 7. The first experiment

**The printer plus a parser-free line-class fidelity probe. One day, no engine change, no parser, and it can kill the recommendation.**

*Morning (~200 lines, `doc2plyn` only).* Print all 8 `v7-r13c-control` documents to Ply‑N. Confirm the byte ratios hold across the corpus, not just on chrome-foundry-marketing — which is the friendliest page in the set (blueprint Levenshtein 0, axes exactly the register defaults). Expect ~1.8–2.0x corpus-wide, not 2.30x; `fog-observatory-editorial` at 23,940 persisted bytes is the honest worst case.

*Afternoon (~60 lines, no resolution).* Hand the authoring model the one-page grammar plus two printed exemplars, and ask it to reproduce each of the remaining six pages from its brief in Ply‑N. Score with a **line classifier** — not a parser: for each emitted line, assign a class (header / node / prop / list-item / table-header / table-row / bracket / obligation) from its first token and indentation, and diff the class sequence against the printed reference's. No resolution, no compilation, no defaults.

That measures exactly the error classes that decide this: dropped sigil, wrong indentation depth, mis-split pipe row, a continuation emitted where a prop was meant, a non-ASCII substitution, a `::` header written with data instead of field names. It yields a per-class count, not a pass/fail.

**Kill criterion, declared in advance:** if the first-pass line-class error rate exceeds the schema-violation rate the same model produces authoring the same six briefs as JSON, stop — the language costs more in repair rounds than it saves in bytes, exactly by the mechanism Notation Matters measured, and the byte win (1.54x minified, 63% of the file irreducible copy) is nowhere near large enough to buy it back.

**Ship-anyway criterion:** M0 is independent of this result and should go in regardless. `#FIXED` on the four dead fields, the base digest promoted to a document header, and stable blueprint slot names are ~1,900 bytes, four extinct error classes, and the prerequisite for anything diff-shaped — and they cost nothing if the language never ships.