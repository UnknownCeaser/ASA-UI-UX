# Round 9 — do dossiers teach? (pre-registered)

Written before any page is authored. Not revisable once results exist.

## The question

`04fadea` gave V7 a knowledge channel: a per-register craft manual delivered on commitment. The arc's
standing caution is that **every prompt-side lever tried so far has moved less than a structural
gate**, so this round is built to be capable of showing it did nothing.

## Why this is not a reviewer round

The dossier makes a specific, checkable claim. `parallax-atrium`'s manual opens by saying the
register is a room, that depth must be **staged** before a `parallax` mark can read it, and that two
or three planes is the composition. Whether an author does that is a property of the authored
document — binary, deterministic, free to measure, and it needs no rubric and no reviewer.

Scoring craft advice with a rubric mean would repeat the r7 mistake: gating on a measure that cannot
see the change. This measures exactly what the dossier says.

## Design

One variable. Same brief, same locked register, same engine, same harness, same author model and
prompt template. The arms differ only by `ASA_REGISTER_DOSSIERS=off`.

- **Arm CONTROL** — dossiers disabled at load.
- **Arm DOSSIER** — `parallax-atrium.md` delivered in the locked-register prompt.

Cells: `parallax-atrium-marketing` and `parallax-atrium-editorial`. **Two independent authors per
cell per arm** — 4 documents per arm, 8 authors total. Each author sees only its own dump.

## The rule

**Primary — staged depth expressed as motion.** A document *expresses the register's signature* when
it does BOTH:

1. declares a stage region whose `depth` is `layered` or `deep` and which contains **≥2 nodes**, and
2. carries `marks.scroll === "parallax"` on a node inside that region.

> The dossier teaches iff **DOSSIER ≥ 3 of 4** and **CONTROL ≤ 1 of 4**.

Both halves are required. A treatment arm that scores well while the control also does has taught
nothing — the engine's own refusal already forces staging once parallax is attempted, and that
refusal shipped in `d738d9c`, not here.

With 4 per arm, 3-vs-1 or better is Fisher exact p ≤ 0.21 one-sided — weak on its own, which is why
the result is reported as a **direction with its exact p**, never as significance. This round is a
cheap screen: strong enough to kill the idea, not strong enough to crown it.

**Secondary, recorded, non-gating:** stage regions declared at all; planes per region (the manual says
two or three, "five is a fog"); `SceneField` used once vs more than once; `MediaSection` at
`full-bleed`; rejection count at first replay; whether any page names depth in copy without staging
it — the "conceit with no content" failure the manual explicitly warns against.

**Explicitly not measured:** rubric scores, release rate, genericity. No reviewers run this round.

## What would refute the whole idea

CONTROL ≥ 3 of 4 — the authors already do this and the manual is redundant prose. That outcome is
worth as much as the positive one and is the reason the control arm exists.

## Held constant

Engine at `04fadea` + the `ASA_REGISTER_DOSSIERS` switch. Briefs from
`docs/calibration/briefs/r8-briefs.json`. `styleSelectionMode: "lock"`, so the register is fixed and
the dossier arrives in the prompt rather than on commitment — the commitment path is the same content
by construction and is not what this round tests.

---

# RESULT (appended after measurement; nothing above was altered)

**PRIMARY: MET. CONTROL 0 of 4, DOSSIER 4 of 4.** Fisher exact one-sided p = **0.0143**.

Per the pre-registration this is reported as a direction with its exact p, not as significance: four
per arm is a screen, and one clean split is not a body of evidence.

## The mechanism is not the one the rule assumed

The rule tested staging AND a parallax mark. **Staging was never the differentiator — all eight
documents, both arms, declared exactly one qualifying region of three planes.** The authors already
compose the room. What separated the arms was entirely the mark:

| arm / cell | setStage at | parallax setMarks at | order |
|---|---|---|---|
| control-a / marketing | 14 | 11 | **marked before staging** |
| control-a / editorial | 14 | 12 | **marked before staging** |
| control-b / marketing | 9 | — | no parallax attempted |
| control-b / editorial | 13 | — | no parallax attempted |
| dossier-a / marketing | 6 | 8 | stage first |
| dossier-a / editorial | 10 | 12 | stage first |
| dossier-b / marketing | 6 | 8 | stage first |
| dossier-b / editorial | 7 | 9 | stage first |

Both dossier authors put `setStage` before the mark in both cells. Both control authors did not:
one marked first and had the mark refused, the other never reached for parallax at all.

## So the round found an engine defect, and it is the more valuable result

`control-a` ends with a document that would be perfectly legal — a three-plane deep region with a
parallax mark inside it. It does not have one, because the mark was refused at the moment it was
made, when the region had not been declared yet, and a refused operation is gone. **The gate shipped
in `d738d9c` validates each operation against the document as it stands rather than as it ends, so a
plan that arrives at a valid composition can still lose the operation that expresses it.**

That is the same class as the transactional-batch cascade r8 found: an ordering accident costing an
author work they actually did correctly. And it means the dossier's measured win is partly the
dossier teaching authors to route around an engine defect.

**The structural fix outranks the prose.** If `setMarks` deferred the staging check to compile — or
if the refusal named the ordering, or if the region could be declared before the mark without the
author knowing to — control-a would have scored on the primary without reading anything. The honest
reading of 4/4 vs 0/4 is therefore: **the dossier demonstrably changes authoring behaviour, and the
first thing it taught points at something the compiler should not have required teaching.**

## Recorded, non-gating

- Qualifying stage regions: 8/8 documents, one region of three planes each — the manual's "two or
  three planes is the composition, five is a fog" is already satisfied corpus-wide without it.
- First-pass replay: 3 of 8 documents compiled before repair (control 1/4, dossier 2/4); all 8 after
  one bounded href-and-obligation repair, which was forbidden from touching `setStage`, `setMarks`,
  `setPlacement`, `setVariant` or `bindAsset` and provably did not.
- `V7_MARK_INVALID` fired twice, both in control-a, never in the dossier arm.
- Both dossier authors cited manual-specific reasoning unprompted: dropping `cards` for `ruled-list`
  because cards "compete" with the depth read, and deviating from the register's `geometric` default
  to `photographic` because a real archival photograph was available.

## What this does not establish

That dossiers improve pages. This round measured one register's one structural claim on four
documents per arm. It says the channel works — an author reads a manual and composes differently —
not that the resulting page is better. Nothing here was reviewed.

---

# ADDENDUM — the defect is fixed, and it revises what this round measured

`a1ea4b0` gives staged motion the same treatment content obligations already had: warning while
authoring, error at release (`stagedMotionGate`). The mid-flight diagnostic now states that the stage
may arrive after the mark.

**Re-replaying the CONTROL arm's UNCHANGED plans on the fixed engine moves it 0/4 → 2/4** on this
round's own pre-registered primary. The two recovered cells are exactly the two that had marked
before staging; the two that never reached for parallax at all correctly still score zero.

So the honest final accounting of CONTROL 0/4 vs DOSSIER 4/4 is:

| source of the gap | cells | now |
|---|---|---|
| author marked before staging, refusal was permanent | 2 | **fixed in the engine — free to everyone** |
| author never reached for the register's signature | 2 | still open; a knowledge problem prose may own |

Half of the dossier's measured advantage was teaching authors to route around an engine defect. That
half is gone, which is the correct outcome: **a knowledge channel whose lesson can be deleted by a
compiler change should have it deleted.** The remaining half is the honest case for dossiers, and it
is half the size this round first reported.

The corresponding paragraph in `parallax-atrium.md` — "depth must be staged before a parallax mark
can read it" — is now advice about composition rather than a workaround for an ordering trap, and
should be rewritten as such when the dossier is next revised.
