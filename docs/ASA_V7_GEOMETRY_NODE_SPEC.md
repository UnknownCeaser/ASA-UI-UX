# ASA V7 — Geometry Node Spec

**Written 2026-07-24.** A typed way for the agent to compose asymmetry.

## Why

V7's purpose is to hand the agent an editable component library so it never starts from a blank HTML
page. It succeeds at *what* goes on a page and *which look* it wears. It has almost nothing to say
about **how the page is arranged**.

The agent's complete spatial vocabulary today:

| component | expressible |
|---|---|
| `Stack` | `gap` (5 values), `align` (4 values), vertical or horizontal |
| `Grid` | `columns` 1–6 — **equal cells only** — `gap` (3 values) |

Against that, register CSS carries **260 asymmetric geometry declarations** the agent cannot reach:
`grid-template-columns: 7fr 5fr` (19×), `grid-column: 1/8`, `9/-1`, `8/-1`, `5/-1`, `1/9`, `6/-1`, and
so on.

Every asymmetry that makes a register distinctive is hardcoded per-register, and the one arrangement
lever the agent *does* have — equal columns — produces the most template-like result available. This
is a sufficient explanation for agent-authored runs sitting at genericity `2.0` while hand-authored
registers reach `1.125`: the model is not failing to be expressive, it has no way to say the
expressive thing.

## The key observation

`grid-template-columns: 7fr 5fr` and `grid-column: 1/8` are the same statement: **a span over a
column field**. `StanceLayout.columns` already defines that field (typically 12). So the typed
vocabulary is not a new abstraction — it is a direct lift of the CSS registers already write.

This matters for governance: spans are integers over a known field, which makes them trivially
validatable, unlike free-form `fr` strings or percentages.

## The component

```
Field — "Places governed children across the identity's column field with authored proportion."
  props:
    spans:  number[]              // parallel to children; each >= 1; sum <= layout.columns
    gap?:   "sm" | "md" | "lg"
    align?: "start" | "center" | "end" | "stretch"
  slots:
    children: 2..6 nodes, allowedComponents: ALL_COMPONENTS
  variants:
    "flush"    — children meet at the field's own gutter
    "ruled"    — a hairline rides the seam between spans
    "stepped"  — successive children drop by one rhythm step (the Deco/stepped-spine move)
```

`spans: [7, 5]` over a 12-column field is the Swiss wide-column-against-index-rail. `spans: [3, 6, 3]`
is the triptych. `spans: [9, 3]` is the broadsheet with a margin rail. Each is one line of typed
intent that the agent can currently only get by accident.

**Why `spans` lives on the parent, not the children:** a child's span is a fact about its placement in
*this* field, not about the child. Putting it on the parent keeps every existing component schema
untouched and puts the whole constraint in one validatable place.

## Compiler validation

All of it is arithmetic over declared values — no rendering required:

1. `spans.length === children.length` — otherwise the mapping is ambiguous.
2. every `span >= 1` and `sum(spans) <= layoutStructure.columns`.
3. **Minimum legible span.** A text-bearing child below a threshold span (~3 of 12) will fragment
   words — the exact defect the capture gate reports as `h1 word "observability" fragments across
   lines`. Refuse it at compile time instead of spending a render to discover it.
4. **Topology compatibility.** `paneTopology` is already a closed vocabulary
   (`single-column | split | triptych | master-detail | modular-grid | canvas`) and every register
   already declares one. A `Field` in a `single-column` register is a contradiction and must be a
   compile error, not a silent override of the identity.

Failures are `Diagnostic`s in the existing idiom, so an invalid geometry never reaches a page.

## Responsive behaviour is the engine's, not the agent's

Below the governed breakpoint, spans collapse to full width in source order. The agent authors the
wide composition only; the engine owns the collapse. This is exactly what the hand-written register
CSS already does (`@media(max-width:980px)` unroll rules), and it preserves the V7 guarantee: the
model never expresses a breakpoint, so it cannot author a responsive failure.

## The gates already cover this

Geometry is where clipping and overlap come from, which is precisely why this is the safe axis to
open — the verification is built and proven. In one session the existing gates caught, unprompted:

- `h1 word "observability" fragments across lines`
- `feature h3 escapes its card boundary`
- `glyph-glyph-overlap ... ("Northwind" / "Navigate")`

`glyph-bounds-v2` (overlap, ancestor clip, viewport escape), `layout-alignment-v1`, and
`auditGovernedCss` need no changes: a `Field` renders to the same governed CSS shapes they already
inspect. **The unusual position here is that verification is idle waiting for expression, rather than
expression outrunning verification.**

One addition worth making, in the `governed-css-audit.ts` idiom: assert the emitted field is a
transparent track container with per-child hairlines rather than a filled container with a positive
gap — the ink-gap anti-pattern would otherwise be easy to reintroduce at a seam.

## Register governance

`Field` is a governed component like any other, so it inherits the existing controls:

- profiles list it in `recipes` with allowed variants, so a family that should never use asymmetry
  simply does not admit it;
- `requiredEvidence` can pin a register to a specific field variant, exactly as dimensional-chrome
  pins its `SceneField` variants;
- registers keep the right to restyle the seam (`ruled` hairline colour, stepped rhythm) per family,
  so the same typed intent still reads as *that* family.

## Rollout

1. **Catalog + compiler + renderer + validation**, with node tests for every refusal above.
2. **Seed adoption for one family.** Give one register a `Field`-based blueprint and regenerate its
   provider-free packet — zero API calls, directly comparable to its existing captures.
3. **A blinded calibration round** against the family's current board. Genericity is the metric that
   should move; it is the metric the missing vocabulary explains.
4. **Only then** expose it to agent authoring, with a prompt-side note that asymmetric fields are the
   register's signature move rather than decoration.

Sequenced this way, the seed tier proves the vocabulary is *renderable and gate-clean* before the
agent is asked to use it — the same discipline every family expansion has followed.

## Risks

- **An open vocabulary would reinvent CSS authoring with extra steps.** Spans are bounded integers
  over a declared field and validated against it; the moment they become free-form
  ratios/percentages, the guarantee is gone. This is the constraint to defend.
- **Asymmetry is not automatically distinctive.** A `7:5` used everywhere becomes the new template.
  The blinded round in step 3 is what distinguishes "the agent can now compose" from "the agent found
  a new default".
- **Nested fields** multiply the constraint space. v1 should refuse a `Field` inside a `Field` and
  revisit only with evidence.

## Explicitly out of scope for v1

Offsets and empty leading tracks, overlap/z-composition, per-viewport span overrides (the engine owns
the collapse), and free-form ratio strings. Each is a plausible extension; none is needed to express
the 260 declarations that motivated this.

## Step 2 — seed adoption (dimensional-chrome), shipped

Registers declare their own proportional pairings via `layout.sectionFields`; the seed lifts the named
sections into a governed `Field`. The register owns its asymmetry, so two registers sharing a section
blueprint no longer share a spine — the residual "template-shaped bones" finding on every family board.

| register | pairing | spans | seam |
|---|---|---|---|
| chrome-foundry | Hero + DataLedger | 7:5 | ruled |
| parallax-atrium | SceneField + MediaSection | 7:5 | flush |
| fog-observatory | SceneField + DataLedger | 5:7 | ruled |
| mercury-atelier | *(none)* | — | — |

Mercury deliberately gets no field: its signature is centered ceremony, and a flat spine against three
paired siblings is itself a differentiating structural choice.

### The display-majority rule, discovered by measurement

The static span floor shipped in step 1 was too permissive, and every tightening came from a capture
the gate refused rather than from reasoning:

- a 4-of-12 Hero fractures `"Understand"` at the wide viewport — caught while the body-copy floor of
  3 admitted it;
- 5-of-12 fractures; 6-of-12 fractures; 7-of-12 renders clean.

The rule that falls out is worth stating plainly: **a display-bearing section must hold the majority
of the field.** A hero paired as the minor partner always fractures its clamped type. This is now
`MIN_LEGIBLE_DISPLAY_SPAN_RATIO`, separate from the body-copy floor, and it is why two of the three
registers pair non-display sections instead.

### Two engine-owned adaptations this forced

- **Fields collapse below 980px, not 760px.** The governed medium viewport is 768px, so a field that
  only collapsed at 760 stayed split exactly where a clamped heading no longer fits its track. A
  proportional field is a wide composition; it must not survive into medium.
- **Sections nested in a field adapt their internals.** A `SceneField` in a 7-of-12 track overflowed
  its caption (`259 > 239`), because its internal split assumes a full-width spine. The engine now
  stacks nested scene internals, relaxes nested hero minimums, and drops nested ledger margins — for
  the same reason it owns the responsive collapse: the agent expressed a proportion, not an internal
  layout, and must not be able to author an overflow.

### Evidence

`output/v7-family-expansion-dimensional-chrome-field-v1` — 8 documents, 24 captures, **zero API
calls**, all gates clean. tsc clean; node v7 223/223; Chromium 703/703.

**Not yet judged.** The board this must be compared against is
`v7-family-expansion-dimensional-chrome-v4` (release 1.0, fidelity 4.5, signature 4.44, genericity
2.00). Genericity is the metric the missing vocabulary explains, so genericity is the metric that
should move. No rollout authority until a blinded round says so.

## Step 3 — the blinded round: NULL RESULT. Thesis not supported.

`v7-family-expansion-dimensional-chrome-field-v1`, 16 fresh reviews, two independent blinded
reviewers, adjudicated by `v7-register-canary-review.ts` against the v4 board.

| metric | v4 (no fields) | field-v1 | delta |
|---|---|---|---|
| release rate | 1.0000 | 0.9375 | **−0.0625** |
| fidelity | 4.5000 | 4.7500 | +0.2500 |
| signature | 4.4375 | 4.4375 | 0.0000 |
| **genericity (lower better)** | **2.0000** | **2.0625** | **+0.0625 worse** |
| hierarchy | 4.0000 | 3.8750 | **−0.1250** |
| responsive | 4.0000 | 4.0000 | 0.0000 |

**Adjudicator: passed = false** (v4 passed = true). The family now fails where it previously passed.

The decision rule was fixed before the round: genericity must improve or we stop and re-diagnose.
It did not improve. **Phases 1–4 of the mark-axis plan are cancelled**, not deferred.

### Why — both reviewers converged, and not on the spine

- Reviewer A: *"underlying components (detail cards, CTA banner, footer, stories/article grid) are
  clearly shared/governed, landing every item at genericity=2."*
- Reviewer B, on the one genericity-3 item: *"reused item1's hero/feature-grid/CTA/footer skeleton
  **and feature-card copy almost verbatim**, differentiating mainly through color and motif rather
  than composition."*

The residual genericity is in **shared component internals and identical copy**, not in the top-level
spine that `Field` restructures. The axis was aimed one layer too high.

### A methodological confound this exposes

`v7-local-smoke.ts` renders **every register against the same two fixed intent plans**. All four
marketing pages therefore carry identical headlines and feature copy by construction, and both
reviewers read that repetition as genericity. This caps achievable genericity in *every* family board
ever run, independent of the engine. Any future attempt to move genericity should first vary content
per register in the packet, or the metric is measuring the harness.

### What did move

Fidelity rose (+0.25) and reviewer B tied the strongest signature scores to *spatial* moves —
parallax-atrium's staggered/offset placement and mercury-atelier's centre-alignment discipline —
noting registers "are most convincingly distinctive when they change spatial arrangement, not just
color." So arrangement matters; two-column proportional pairing was simply not the high-leverage
form of it. Offset, stagger, and alignment discipline are the candidates that earned marks.

### Regression to resolve

The adoption hurt fog-observatory specifically: scene-before-hero ordering combined with the new
pairing buried the headline, costing a `weak-hierarchy` refusal and the release rate. The `Field`
component itself is sound — shipped, tested, gate-clean, fidelity-positive. The fault is in the
adoption choices, not the capability.

## Step 4 — the copy-confound round: also refuted, and in the opposite direction

Hypothesis: genericity sat pinned at 2.0 because `v7-local-smoke.ts` renders every register against the
same two fixed prompts, so identical copy was being read as sameness. Test: revert the field adoption
(restoring the v4 structure) and vary the brief per register, assigned by a stable hash of the register
id — deliberately NOT theme-matched, since pairing a foundry brief to the foundry register would
smuggle "content tailored to identity" into a test of "content distinct from siblings".

| round | structure | copy | release | fidelity | signature | genericity↓ | hierarchy | responsive | passed |
|---|---|---|---|---|---|---|---|---|---|
| v4 | flat spine | shared | 1.0000 | 4.5000 | 4.4375 | **2.0000** | 4.0000 | 4.0000 | yes |
| field-v1 | fields | shared | 0.9375 | 4.7500 | 4.4375 | 2.0625 | 3.8750 | 4.0000 | no |
| copy-v1 | flat spine | **distinct** | 0.8125 | 4.0625 | 3.8125 | **2.4375** | 3.6875 | 3.6875 | no |

Distinct copy made genericity **worse**, not better. Identical copy was *masking* the shared skeleton,
not inflating it: when four pages say the same thing you cannot separate content sameness from
structural sameness, so reviewers score a charitable 2. Give each page its own product and the fact
that a rail operator, an amp-repair shop and an observability platform all land in the same
nav → hero → scene → manifest → 3-card grid → CTA → footer becomes glaring.

**Caveat on this round, stated plainly:** it is not a clean single-variable test. Reviewer B: *"verb-phrase
prompts produce grammatically awkward sentences when spliced into template copy ('…for understand
distributed systems'), and some card headlines truncate oddly."* The fidelity and signature drops are
partly an artifact of extractor brittleness rather than of design. The genericity movement is the part
that should be trusted.

### Converged finding across 3 rounds and 4 independent reviewers

The genericity floor is **the shared section skeleton and shared component internals** — not the
top-level spine (`Field` refuted) and not content variety (copy-v1 refuted). Every reviewer located it
in the same place unprompted. Any future attempt must vary what the components *are*, not how they are
proportioned or what they say.

### Two defects this surfaced that the gates cannot see

1. **Margin collapse revealing the root background.** `parallax-atrium` set `margin-block` on its direct
   children at all widths, but its `display:grid` only applies at `min-width:981px`. Below that the page
   is `display:block`, the first child's top margin collapses *through* the page element, and the V5 root
   background shows as a pale band above the navbar — narrow and medium only, invisible at wide.
   Reproducible in both parallax items, caught by a human, invisible to `glyph-bounds-v2`,
   `layout-alignment-v1`, contrast, and overflow. **Fixed**: the margin is now scoped to the grid that
   owns the rhythm.
2. **The intent extractor is brittle.** `REQUEST_PREFIX` accepts only six nouns
   (`site|website|page|magazine|publication|journal`) — a brief saying "publish an editorial *review*"
   silently fails to parse and every downstream field degrades to `Explore <entire prompt>`. The first
   clause must also stay ≤8 words or the display-copy gate refuses the page. Six of eight new editorial
   briefs hit the first limit; two marketing briefs hit the second. Real user prompts will hit both
   constantly, and the failure is silent rather than diagnostic. This materially qualifies the claim that
   the seed tier is shippable as-is: it is only as good as the prompts it was tuned against.

`--briefs=per-register` is retained in `v7-local-smoke.ts` as an opt-in harness capability (default
unchanged), because varying content per register is the correct way to expose structural sameness even
though it did not produce the hoped-for result.
