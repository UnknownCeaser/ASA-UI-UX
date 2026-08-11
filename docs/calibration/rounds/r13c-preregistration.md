# Round 13c — the same question, document-mode authors, the r13b mechanisms closed (pre-registered)

Written before any cell is dumped, authored, rendered, or reviewed. Not revisable once results
exist; corrections go to the amendment log.

## What changed since r13b, and why this round exists

r13b fell to 1 surviving on-axis pair on three engine-owed capture mechanisms. All three are
closed at the root and pinned by tests: glyph-class-aware conservative label widths (the r13b
mercury geometry is now a must-refuse fixture), explicit rows in the geometric FeatureGrid's
first-child grid (the h3/p overlap reproduced without icons — B3 was exonerated by A/B probe),
and `V7_MARK_SURFACE_OVERRIDDEN` warning on the mark-pair split that put a CTA at 1:1.

The authoring interface also changes, by the user's decision and r13b's own evidence: **authors
write the IR document directly** (`--phase=replay-document`). Every r13b author built the final
PageDocument in scratch and then reverse-engineered tool calls; the serialization layer (anchor
choreography, batch isolation, const-locked enums) is where their defects lived. In document mode
the deliverable is the document, validated and compiled at FULL enforce — no incremental states,
so every gate enforces, and the rejection channel is the compiler's whole verdict plus the brief
audits.

**Disclosed confound, accepted:** this round therefore varies TWO things against r13b (the engine
fixes and the authoring interface). It does not try to separate them — its primary is the same
slate question as r13/r13b, which neither round could read at all; any surviving board is strictly
more measurement than the arc has. Interface-vs-engine attribution is explicitly out of scope.

## The board — identical design to r13/r13b

8 briefs (`docs/calibration/briefs/r8-briefs.json`) × 2 arms, `dimensional-chrome`; control =
`ASA_V7_DELIVERABLES=off` at dump and replay-document; treatment = default. On-axis set unchanged
(mercury-m, chrome-m, chrome-e, fog-m). Treatment dumps first; manifests + assets copy to control
before its dump (byte-identical catalogs). 16 fresh authors, digest-named neutral dirs (salt
`v7-r13c-author`), identical wrappers, READ-ONLY outside their dir. Authors receive the same
context.json and return `document.json` — the complete PageDocument. ≤2 revision cycles per cell,
fed the rejection text verbatim. Same failure handling; **minimum viable board: 3 surviving
on-axis pairs**; capture refusals drop the pair, reported never repaired.

## Review

One paired batch `v7-r13c-paired` (r13b pairing tool re-based). Two blinded Claude reviewers,
same rubric sequence, whole board each, READ-ONLY. Labels to
`docs/calibration/labels/v7-r13c-paired/`; the validated unbuilt detector runs over them. Human
pass: standing offer, recorded as `reviewer-human`, outside the primary.

## The rules

**Primary (unchanged):** among surviving on-axis pairs, same reviewer both members: treatment
wins on `releaseWorthy` minus control wins strictly positive. **Registered prediction:** near
zero, per r13 finding 2 — the round's pre-committed value is (a) the engine + document mode
holding a full board through capture (engine-owed refusals predicted **0**, a prediction r13b
falsed at 3); (b) the arc's first reviewer labels since r10; (c) document-mode authoring data:
rejection classes, revision counts, changed-node shares.

**Guard (unchanged):** per pair per reviewer, treatment's `broken-layout` +
`broken-or-missing-asset` must not exceed control's.

**Secondary, recorded, non-gating:** unbuilt detector per arm (predicted 0 both); five paired
score deltas; off-axis null check; glyph uptake and alternate-binding rates per arm;
slop-battery and plate-quality findings vs verdicts; `V7_MARK_SURFACE_OVERRIDDEN` warning
frequency and whether authors heed it.

## Amendment log

(none — the round ran exactly as registered)

---

# RESULT — INFEASIBLE AS DESIGNED; no reviewer was run. Third board, third collapse, one pair short again.

**2 surviving on-axis pairs** (chrome-foundry ×2) against the registered minimum of 3. Per the
rules, no reviewer was spent. The collapse mechanisms are again new — and this round finally
separated what works from what keeps failing.

## What document mode proved (the interface hypothesis, validated)

16/16 authors delivered complete PageDocuments; 11 passed the full-enforce compile first try; all
five first-pass rejections were actionable compiler output (2 diagram-feasibility, 1
duplicate-display, 2 artifact-coverage-on-Image); and revisions were near-free — 22 seconds to 3
minutes of targeted edit against a named diagnostic, versus full plan re-serialization in r13b.
**Zero serialization-layer defects**: no guessed anchors, no batch-rollback engineering, no
const-enum dead ends. The authoring interface was never the residual problem again. One
coordination note for the protocol: an author correctly refused to guess MediaSection/Gallery
schemas absent from its context and asked for them verbatim — retrieval visibility for
slot-children (Gallery admits only MediaSection, which scored below the author's catalog cut) is
a discoverability debt document mode inherits from retrieval.

## How the board fell

- Treatment `mercury-atelier-marketing`: still diagram-infeasible after its two registered
  revision cycles (6 collisions → 3 → 1) — dropped by the cycle limit, honestly. The gate taught;
  the author converged; the budget ran out one step short.
- Capture then refused three cells: treatment `parallax-atrium-marketing` and control
  `fog-observatory-marketing` on the SAME new class — **`raised` surface marks reading 1.1–1.2:1
  against their composed ground** — and control `mercury-atelier-marketing` on a diagram overlap
  the sharpened audit still passed ("Coast Line" vs "Saltmere": conservative boxes clear by 2
  units, real glyphs overlap by 1.8 — the register's display face out-runs the per-character
  bound).

## Findings

1. **The dominant capture class is now mark-composition contrast.** r13b's pair-split guard
   indexes register CSS that overrides a marked ground; both `raised` failures are a subclass it
   cannot see — the mark's own composition failing on dark registers, no register override
   involved. The V7_MARK_SURFACE_OVERRIDDEN warning fired where its index applied and was not
   heeded (a registered secondary answered: warnings alone do not steer authors). Owed: a
   deterministic mark-composition contrast floor at compile — the base sheet's mark pairs are
   static; their worst-case composed contrast per register palette is computable without pixels.
2. **The width-estimate model has hit its ceiling.** Two rounds of bound-tightening still leak
   sliver overlaps because governed faces differ per family. Owed: measured per-family character
   advance tables (generate once from the real fonts, ship as data), replacing estimates in both
   the renderer's greedy and the audit — after which audit-vs-capture disagreement on width
   becomes structurally impossible.
3. **Three boards, one pattern.** Every round converts its review budget into named engine fixes
   and never reaches the thesis. That is the calibration system functioning as a defect-finder —
   nine distinct engine mechanisms named and closed across r13/r13b/r13c — but the paired-board
   instrument has now failed to measure the slate three times, twice by exactly one pair. The
   pre-registered prediction held again in the half that could be read: replay-level deliverables
   and provenance were clean in BOTH arms (16/16), consistent with r13 finding 2 that strong
   authors do not need the slate.

## CORRECTION (2026-08-05, while building the owed fix) — finding 1's diagnosis was wrong

Finding 1 above named the capture class "mark-composition contrast" and owed "a static
mark-composition contrast floor at compile — the base sheet's mark pairs are static; their
worst-case composed contrast per register palette is computable without pixels". Building that
table falsified it on first contact: `raised` on parallax-atrium computes **16.65:1** from the
register's own tokens. The proposed instrument would have reported a clean field over two dead
cells.

The real mechanism, measured on the refused page itself: `.asa-v7-cta[data-asa-variant=boxed]`
pairs an accent ground with on-accent ink at (0,2,0); dimensional-chrome's
`[data-asa-surface=raised]` repaints the same box's ground at (0,3,0) and says nothing about
`color`. The dark on-accent ink stood on the dark gradient — h2 `color: rgb(3,21,26)`, composed
ground `rgb(4,6,13)`. An **ink/ground pair-split in the cascade**, not a property of the mark.

Three consequences the round could not have seen:

1. **The mark was never the cause.** The identical split reads 1.09:1 with the mark removed. The
   composed-surface pass walks `[data-asa-surface]` boxes, so a mark was only ever the reason
   anyone LOOKED — those two cells were reporting a defect every unmarked page in those registers
   also had. Finding 1's secondary ("warnings alone do not steer authors") stands, but it was
   warning about the wrong thing.
2. **It was field-wide and pre-existing.** Measuring every register x CTA variant x surface mark in
   a real browser found **166 of 1920 cells below the 3:1 floor**, across ~20 registers, most of
   them mark-independent. r13c did not hit a new class; it hit a standing one.
3. **A second root cause underneath it.** `--asa-color-on-accent` is computed once from the
   identity's token accent and set on `:root`, but 38 register scopes restate
   `--asa-color-accent` in the stylesheet and none recompute the ink that goes on it. Every solid
   button and boxed CTA in those registers wore an ink chosen for a colour the page does not use.

**Shipped:** nine ground-replacing rules restate their ink; `renderRegisterOnAccentCss`
(register-palette.ts) derives per-register on-accent from the sheet, so a new register cannot
forget it; terminal-interactive's `color:inherit` on buttons dropped; neubrutalism's button ink
moved from fg to on-accent; corporate-1997's teal lifted (its body pair was 3.41:1, under AA
before any mark). The field now measures **0 of 2880 below the floor**, held by
`surface-pairing.test.ts` and readable via `npm run v7:surface-pairing`.

**Method note worth keeping.** Both the wrong diagnosis and the first repair pass were caught by
the same discipline and nothing else: validate the instrument against a known failure before
believing it. The token model was discarded when it could not reproduce 1.1:1; a first matrix
reported 12 registers illegible that were not, because one archetype's sheet was measuring all 96
registers' fall-through tokens.

## CORRECTION 2 (2026-08-05, building the second owed fix) — finding 2's diagnosis was wrong too

Finding 2 said "the width-estimate model has hit its ceiling" and owed measured per-family advance
tables to replace the estimates "in both the renderer's greedy and the audit". The tables were
generated — `getComputedTextLength()` on real SVG text, in the capture browser, for all 19 governed
body stacks — and the first thing they showed is that the retired bound was **too wide, not too
narrow**. "Coast Line" measures 4.68em in Futura, the face that page renders in, against 7.56em
under the 0.72/0.9 character-class guess. Width had margin to spare.

The mercury labels overlapped for a different reason: **the stylesheet was overriding the renderer's
per-label `text-anchor`.** `.asa-v7-diagram-node-label{text-anchor:middle}` is a CSS declaration and
beats an SVG presentation attribute, so a label the planner placed to the RIGHT of its node —
`anchor="start"` at x+2.2 — rendered centred on that coordinate instead, half its width inside the
box the planner had reserved for something else. Measured in the browser on the refused page:
`Saltmere` carries `text-anchor="start"`, computes to `middle`, and lands at left 81.3px against
"Coast Line" at right 87.7px. Capture's rect was 81.3..87.7. The audit was never wrong about that
geometry; the page was not drawing it.

So the two-phase soundness argument in diagram-layout.ts held on its own terms and was undone from
outside: it proves the renderer's CHOSEN positions do not collide, and the renderer was not honouring
its own choice. A third round of tightening the width bound would have made the audit refuse more
feasible diagrams while leaving the real defect untouched.

**Shipped:** the node- and edge-label `text-anchor` declarations are gone (region labels keep theirs
— the renderer gives them a fixed offset and no attribute), so placement and rendering agree.
Measured advances replace the class guess in the audit anyway, keyed by the CSS font-family the page
renders labels in and falling back to the widest governed face when no design system is in hand;
`CompileOptions.bodyFamily` carries it, and diagnostics now quote the width a label actually needs
instead of a rule of thumb. The r13b fixture in diagram.test.ts was re-grounded in the author's real
plan after measurement showed the transcribed version had stopped describing its own failure.

**Verification:** the r13c mercury geometry is now a capture-integrity test through the real browser
gate, and it was falsified before being trusted — restoring the CSS rule reproduces the original
"Coast Line" / "Saltmere" refusal exactly, removing it captures clean at all three viewports. A
192-seed corpus sweep refuses none.

**Method note, three for three.** Every owed fix in this round's RESULT named a mechanism that
measurement then overturned: mark composition was a cascade pair-split, and the width ceiling was an
anchor override. Both diagnoses were written from capture messages without reproducing the failure
first. The messages named the symptom accurately and the cause not at all.

## What survives

Five pairs for human calibration on request; all 16 documents persisted; slop battery and plate
audits ran quiet (no findings on this board). The chrome-foundry pair — the only register whose
cells survived all three boards — is itself a datum: its hand-authored plate recipe and
high-contrast palette are what board-surviving looks like.
