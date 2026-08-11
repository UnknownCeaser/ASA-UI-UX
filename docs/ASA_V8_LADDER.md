# The Ladder — how authorship gets returned to the agent

Status: **adopted and built, 2026-08-06.** The instrument (`register-divergence.ts`), **Rung 2's
presence split**, **Rung 2's signature inversion**, **Rung 3 in full** (`drawing.ts` plus the `Plate`
component — wired, styled, audited, reachable in every archetype), and **Rung 4** (authored escape
fragments with post-hoc verification, plus the promotion-candidate return path) are all implemented.
1093 node and 825 browser tests green.

What remains is not a rung: Rung 2's deliberately-narrowed axes omission, and the measurement the
whole ladder exists to earn — **a board run with the instrument on**, which is the only thing that can
say whether returning authorship raises distinctiveness or merely raises variance. Companion to `DESIGN_LANGUAGE_RESEARCH.md`, which asked whether a terser language would
help and concluded that the language was never the binding constraint.

**Shipped so far**

- `register-divergence.ts` + `npm run v7:divergence` — departure measured, not composition hashed.
- `CompiledNodeOrigin` on every `CompiledNode`, stamped at the compiler's single resolution site:
  `variant` reads `authored | inherited`; `marks`, `placement` and `anchor` read `authored | absent`,
  because the register supplies no value for those and pretending otherwise would be a lie in the
  data. `node-origin.test.ts` holds it, including a **ratchet that legality gates keep reading the
  resolved document** — a visitor sees the resolution, so contrast and fit must judge that.
- `createCompositionFingerprint` now contributes `~` for an inherited variant, and the
  distinctiveness gate's variant-range check counts only variants the author chose.

Two corrections earned while building it. The slop battery's mark-distribution rule **did not** need
repointing: `CompiledNode.marks` is populated from `activeMarks(node.marks)` and the register never
supplies a mark, so that gate was already reading authored state. And on the r13c corpus the
fingerprint change moves almost nothing — **151 of 155 nodes already carry an author-written
variant** — which is not a disappointment but the ordering argument made concrete: inheritance is 3%
today precisely because omission is not yet encouraged, and it is Rung 2's remaining work that will
raise it.

## The finding this exists to answer

V7 was built to make authoring cheap, and it succeeded — measured against 19 archived V5-era pages
whose every byte was authored text (0% embedded assets):

| | authored bytes/page |
|---|---|
| V5, free-form HTML | 318,514 |
| V7, PageDocument | 14,749 |
| | **21.6× cheaper** |

That win was real and it should be kept. What was never priced is what it cost. The same 19 pages,
by technique:

| Technique | V5 pages using it | V7 author's surface |
|---|---|---|
| SVG filters (`feTurbulence`…) | 19/19 — 512 occurrences | none — engine-owned |
| CSS `filter` / `backdrop-filter` | 19/19 — 209 | none — register CSS |
| gradients | 19/19 — 234 | none — register CSS |
| inline `<svg>` geometry | 19/19 — 49 | `Diagram` only |
| `<script>` behavior | 19/19 — 76 | none |
| scroll-driven / `IntersectionObserver` | 19/19 — 39 | `scroll` mark: `reveal`, `parallax` |
| `mix-blend-mode` | 19/19 — 39 | none |
| `@keyframes` | 18/19 — 44 | closed choreography budget |
| `<canvas>` | 14/19 | none |
| `mask` | 9/19 | none |

Every V5 page made its own textures, motion, and behavior. A V7 author can express none of it. The
blinded human pass refused pages for "weak abstract asset" and cited cross-item sameness on three of
ten labels — that is this invoice arriving. V5 authors *made* textures; V7 authors *bind* one plate
from a dealt set of three.

The mechanism is not the catalog. It is that governance was made **substitutive** rather than
**additive**: the fast path became the only path. Measured consequences, all verified in this repo:

- **6 of 16** r13c documents have a spine byte-identical to their register's `sectionBlueprint`;
  mean spine distance is 1.75 in the treatment arm and 0.88 in control.
- **95 of 96 axis decisions are taken exactly as supplied.** Across all sixteen documents, exactly
  one page moved a single style axis off its register's default. This is the most-inherited
  dimension in the system by a wide margin.
- Variants, by contrast, are heavily authored: a mean ~75% of nodes carrying a register recipe use a
  non-default variant, and **no page in either arm is fully conformant**.
- Variant coverage is 58% of what is available on the components authors touched, and 100% on the
  semantic components (`ArticleBody`, `CTA`, `EditorialMasthead`, `Navbar`, `StoryIndex`, `Text`).
  Authors are not being timid; they are at the ceiling of what is offered.

Read together those four say something sharper than "authors fill in a form." Authors rearrange
composition freely and take the **visual identity** — axes, palette, type, plate — very nearly
wholesale. That is precisely the dimension a viewer reads as "these look the same," and it is the
dimension the ladder has to reach. A first draft of this document asserted the corpus was largely
blueprint-conformant; the instrument falsified that on its first run, which is the argument for
building the instrument first.
- `signatureMoveIds` is *enforced*: a document whose signature move differs from the register's
  assigned one sets `registerEvidenceValid = false` and fails `V7_DISTINCTIVENESS_GATE_FAILED`
  (`artistry.ts`). **The distinctiveness gate enforces conformance to the register.**
- `createCompositionFingerprint` hashes the resolved `component.variant` tree, so for those 6
  blueprint-identical pages it returns a property of the register. The sameness metric cannot see
  sameness.

The doctrine that was already correct is in `src/core/generation/identity-author.ts`, written in the
V5 era and never imported by V7:

> *"The archetype system used to be a cage: the same archetype always resolved to the same palette,
> faces, and techniques, so every take on a direction looked alike. This pass puts the MODEL in the
> creative-director seat… Determinism starts at commitment, not at conception."*

## The ladder

Four rungs of increasing authorial ownership, after Astryx's model (`className` override → compose
exported internals → swizzle the source). Each rung costs the author more and grants more. **No rung
removes a gate**: checkability is a property of the artifact, not of who decided the design.

### Rung 1 — compose governed components

Today's V7, unchanged, and it stays the default. 21.6× cheap, fully gated, and most pages should
never leave it. Nothing in this document proposes weakening it.

### Rung 2 — the register becomes a theme, not a design

A register currently declares two different kinds of thing, and the codebase already names them
apart. **Bounds** — `allowedAxes`, `allowedMarks`, `allowedStage`, `allowedChoreography`,
`allowedVariants`, `compatiblePageKinds` — constrain without deciding. These are correct and stay
exactly as they are. **Decisions** — `defaults`, `layout.sectionBlueprint`, `layout.navModel`,
`layout.paneTopology`, `recipes.defaultVariant`, `mediaRecipe`, `requiredComponentEvidence`,
`artistry`, `lexicon`, plus the palette, the plate recipe, and 353,840 bytes of component-keyed CSS
— were made before the brief existed.

Changes:

1. **Demote supplied decisions to marked fallback.** `defaults`, `sectionBlueprint`,
   `recipes.defaultVariant`, and `lexicon` stop being silently inherited and become explicitly
   *unauthored* — Astryx's "only overrides what differs from the defaults," applied to registers.
   This is the `authored`-vs-`resolved` split: legality gates read the resolved document; taste
   gates read the authored set. **Presence must ship before omission** — and presence is now built
   (`CompiledNodeOrigin`), with the two gates that needed repointing done.

   The omission work is narrower than first specified, and three of the four candidates were dropped
   on inspection rather than deferred:
   - `recipes.defaultVariant` — **already omissible**; `PageNode.variant` has always been optional.
     Presence merely made the omission legible. Nothing to do.
   - `sectionBlueprint` — **deliberately NOT made omissible.** Letting a document inherit its spine
     makes conformance cheaper than authorship, which is the tax-on-originality problem running
     backwards. The spine stays written, and divergence from it stays measured.
   - `lexicon` — a **seed** concern, not a compile one: the lexicon prefills props before the author
     arrives, so the fix is prop-level provenance out of `seed.ts`, not an inheritance rule in the
     compiler. Filed against the seed, not this rung.
   - `defaults` (the six style axes) — the one real candidate, and the lowest-value one. Authors
     write all six today and take 95 of 96 exactly as offered, so making them declinable buys
     honesty about non-authorship rather than authorship itself. Worth doing after Rung 3, not
     before it.
2. **Invert `signatureMoveIds`. SHIPPED.** The register offers a move; it no longer assigns one.
   Taking the offer is scored exactly as before. Declining it is permitted and priced: the page must
   match **every** component its declared move names — not a prorated share — and at least one such
   component must be present, so a move whose components the page does not contain cannot be claimed
   for free. The bound is kept: an ungoverned move is still `V7_ARTISTRY_INTENT_INVALID`. The verdict
   is now inspectable as `DistinctivenessAssessment.signature` = `{offered, departed, proved}`, so a
   board can count how many pages earned a signature of their own.
   Left deliberately untouched: `requiredComponentEvidence`. It is a second enforcement lever, and
   changing two at once would make the next board's signal unreadable.

### Rung 3 — a drawing slot

This is the buildable form of the geometric floor, and the reason the research doc's PLINTH proposal
was disqualified does not apply to it.

PLINTH failed on a repo fact: `renderer-preact.ts` dispatches on `switch (node.component)` and emits
`class="asa-v7-${component.toLowerCase()} is-${variant}"`, and `register-expression-expansion.ts`
(353,840 bytes, all 96 registers) is keyed on those class names. Replacing a `Hero`'s body with
frames and texts makes every one of those selectors dead. That is a renderer and 96-register CSS
rewrite, not a language change.

`Diagram` already demonstrates the additive form: **a governed component whose props are authored
geometry.** The wrapper still emits its class, the register CSS still matches, and the author draws
inside it. Rung 3 generalizes that.

**The vocabulary comes from Davinci's Bench, not from a new invention.** `svg-agent` (Sanji) already
solved it: a shape union over a normalized `[-1,1]` field, colours expressed as palette REFERENCES
rather than literals, and a seeded PRNG documented as "never Math.random". The second and third are
exactly what ASA needs — governance, and the byte-stability the replay harness compares on — so
`drawing.ts` vendors a governed subset rather than depending on the other project.

**SHIPPED: `drawing.ts` + `drawing.test.ts`.** Eight shape kinds (group, rect, circle, ellipse, line,
polyline, polygon, path), a closed path-command set with arcs excluded, a deterministic renderer at
fixed precision, and `auditDrawing` covering paint legality, shape ceiling, depth, bounds, stroke
weight, jitter range, alt text and emptiness.

Deliberately excluded, each for a reason: **text/outlineText** would bypass copy budgets, display-fit
and the measured font advance tables; **rasterFragment** is the asset-binding path, which is already
governed where it lives; **boolean/offset/extrude/lens** need a geometry engine and are deferred, not
rejected; **symmetry** is wanted and deferred only to keep the first slice auditable.

**Paint is the anti-sameness mechanism, not merely a restriction.** A new component inherits no
per-register CSS — precisely how a proposed `figure` primitive would have rendered identically across
all 96 registers and reintroduced the sameness it meant to cure. Because paint here can only name one
of the six governed tokens, and 38 register scopes restate those tokens, a drawing recolours per
register by construction with no per-register rule written for it. `seed` supplies the continuous
axis that a closed vocabulary otherwise cannot: same drawing, different register, different field.

**WIRED AND REACHABLE.** `Plate` is the 31st catalog component: props carry the drawing, three
variants say how it sits (`inset` / `panel` / `field`, each with real CSS — a brand-new component can
be styled without touching a baseline, unlike the 71 inert variants the set-variant ratchet tracks),
`V7_DRAWING_INVALID` runs the audit at compile with the finding paths quoted, and the renderer emits
the SVG inside the standard `asa-v7-plate` wrapper so no existing selector is disturbed. Surfaces
declared in the parity ratchet: `glyphs: "no-text"` (a drawing carries none, deliberately),
`seed: "never-seeded"` (**a pre-filled picture is a picture the author did not make** — precisely the
dishonesty that table exists to catch), `artifact: "not-evidence"`, `NESTING: "nestable"` (unlike
`Diagram` — a plate's whole use is to sit *inside* something), and marks on every axis but `emphasis`,
which is an ink axis and a plate carries no text to weight.

**The recipe decision, taken as recommended.** A component with no recipe fails
`V7_COMPONENT_ARCHETYPE_INCOMPATIBLE`, so drawing would be unreachable until each archetype admitted
it. `ComponentDefinition.defaultRecipe` grants it at the **catalog** level, as the compiler's last
fallback after register taste and archetype taste. Registers may still narrow it. The parity ratchet's
"every register can build every component" check now accepts a catalog grant, with the reason
recorded in the test: the point is that no component is unreachable, not that 96 registers restate
their taste — and requiring them to would hand the register the decision this rung returns.

**Hardened at the renderer, not only at the gate.** The SVG is injected as raw markup, so
`drawing.ts` will not interpolate a paint value that is not one of the six governed tokens, whatever
upstream validation did or did not do. Every other attribute it emits is numeric, and the alt text
travels as a Preact prop rather than through the injected string.

### Rung 4 — swizzle. SHIPPED.

`ArtistryEscapeHatchRef` now takes either form: `capabilityId` cites something already promoted, or
`authored: {html, css}` is written by the author, who owns it.

**Verification moved after the fact rather than before.** The same fail-closed
`sanitizeArtistryFragment` runs, the fallback node is still mandatory, the schema caps a fragment at
8,000 characters of markup — a fragment is a fragment, and anything larger is a signal the catalog is
missing something structural, which belongs in a component. What changed is who the refusal is
addressed to: `V7_ARTISTRY_ESCAPE_UNSAFE` tells the AUTHOR what is wrong with their markup, where
`V7_ARTISTRY_ESCAPE_UNAPPROVED` could only ever tell them their capability was not on a list.

**One stated invariant was deliberately narrowed, and it is worth being explicit about.** `validate.ts`
forbids `html` / `css` / `innerHTML` anywhere in a PageDocument, because a document carries intent and
never implementation. That rule now exempts exactly one path: `/artistry/escapeHatch/authored`. The
rationale is the rule's own — those keys are forbidden in **props** because putting them there routes
around the catalog with nothing checking the result. The authored escape is the opposite of smuggling:
it is declared, it names a fallback, it is sanitized fail-closed, its size is capped, and every
downstream gate reads what it rendered. Anywhere but that path it remains a hard error.

The exemption is compared as an **absolute path from the document root**, never as a suffix. A
suffix test would exempt any nested object that happened to sit at `…/artistry/escapeHatch/authored`
— a node's props can carry that shape, which would have smuggled `html` through the one guard that
exists to stop precisely that. `swizzle.test.ts` holds the anchoring with a ratchet that plants the
shape inside `props` and asserts it is still refused.

**The return path closes the loop.** `artistryCapabilityFromAuthoredEscape` turns a fragment that
survived sanitization, the gates and capture into a capability **candidate** — `status:
"experimental"`, `source: "authored"`, scoped to the archetype and target component it actually
shipped against, because that is all the evidence covers. Promotion stays a decision a person or a
board makes; the function makes the case, it does not grant it. Before this, the hatch could only
spend capabilities the catalog already held, so the vocabulary could never grow from use and an
author's best work stayed on one page.

**Escapes are now countable.** `DistinctivenessAssessment.escapeHatch` carries `status: "approved" |
"authored"`, and `escapeTelemetryRef` records both rungs through the existing telemetry columns with
no schema migration. This is the Astryx `vibe-test` metric and the number thirteen calibration rounds
never took: they counted refusals, never escapes — and how often an author has to leave the system is
what would have shown the registers were too full long before a human pass had to say so.

### Identity, authored per brief

Restore the `identity-author.ts` creative-director pass into the V7 path. Determinism starts at
commitment — the persisted `DesignSystem` — not at conception.

## Ordering, and why

**Rung 0 — the instrument — ships first, and is implemented.** Every rung above is a claim about
authorship, and none of them can be graded with today's metrics: `compositionFingerprint` measures
the register, and thirteen calibration rounds have counted refusals without ever counting *escapes*
— the number that would have shown the registers were too full. See
`src/core/v7/register-divergence.ts` and `npm run v7:divergence`.

Then, in order: Rung 2's presence split (correctness-critical, must precede any omission), Rung 2's
signature inversion, Rung 3's drawing slot, Rung 4's post-hoc verification and harvest return path.

## What this does not claim

The ladder is a proposal synthesized from measurement, not a validated plan. It predicts that
returning authorship raises distinctiveness without costing the 21.6×, and that prediction is
untested. The divergence instrument exists so that a board can test it: if departure rates rise and
blinded release-worthiness does not, the ladder is wrong and the registers were not the problem.
