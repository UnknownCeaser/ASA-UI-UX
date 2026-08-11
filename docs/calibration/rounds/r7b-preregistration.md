# Round 7b — the engine-isolation experiment (pre-registered)

Written **before** anything is rendered. Not revisable once results exist.

## The question r7 could not answer

r7 ran NEW authoring, so its fidelity delta (4.25 → 4.00) conflates the engine change with
author-to-author variation. This experiment isolates the engine: **the same eight authored documents,
rendered by two different engines, scored by the same reviewers in one batch.**

## Design — paired, within-reviewer, within-document

- **Arm OLD**: r6's eight captures exactly as they shipped (`v7-subagent-authored-dc-variants-v6`).
- **Arm NEW**: r6's eight *authored documents*, byte-identical, re-rendered and re-captured on the
  current engine (`f253e89` + `e10b5e5`).
- The sixteen items go into ONE blinded batch with fresh blind ids, interleaved so arm is not
  guessable from position. Reviewers are told nothing about arms, pairs, or that any page has a
  counterpart. They score all sixteen on the rubric they always use.

Pairing is what buys the power. r7's own numbers put the minimum detectable effect at ≈0.55 rubric
points for two raters over eight items — far larger than the ≈0.25 in question. Comparing two
independent batch means cannot see an effect this size. A paired design removes reviewer-level and
document-level variance and tests the 16 within-pair differences instead.

## The rule

**Primary:** the paired mean of `archetypeFidelity(NEW) − archetypeFidelity(OLD)` across all 16
pairings (8 documents × 2 reviewers).

> The engine slate **moved fidelity** iff that paired mean is **> 0** and at least **10 of 16**
> pairings are non-negative.

Both conditions are required: a mean dragged positive by one or two large swings is not a change in
the engine's contribution, it is a swing.

**Secondary, recorded, non-gating:** paired deltas for genericity, signature, hierarchy, responsive;
release-vote flips; and the defect-tag profile per arm.

**Interpretation, fixed in advance:**

- **Paired mean > 0 with ≥10/16 non-negative** → the engine slate raised fidelity, and r7's drop was
  authoring variation. The lever for the next round is authoring, and the target is copy quality
  (`copy-quality` went 0 → 12 in r7).
- **Paired mean ≈ 0** (within ±0.125, i.e. under a quarter of one reviewer's minimum step on one
  pairing) → the fixes were real defect removals that fidelity does not measure. Stop using fidelity
  as the engine's scoreboard and score the engine on its own gates instead.
- **Paired mean < 0** → a fix regressed the identity. Find which document lost and why before
  anything else.

## Held constant

Same documents, same briefs, same assets, same rubric, same two-reviewer protocol, same blinded-tree
construction. **Only the renderer/compiler differ between arms.**

---

# RESULT (appended after adjudication; nothing above was altered)

**Paired mean fidelity delta: +0.0625. Non-negative pairings: 16/16.**

By the letter of the primary rule (mean > 0 and ≥10/16 non-negative) this reads PASS. **It should not
be reported as one.** Fifteen of the sixteen pairings are exactly **0**; the entire mean is one
pairing (parallax-atrium-marketing, reviewer B, +1). And +0.0625 falls *inside* the ±0.125 band this
same document defines as FLAT — so the rule contradicts itself.

**The guard was written wrong.** "At least 10 of 16 non-negative" was meant to stop a mean being
carried by one or two swings, but zeros satisfy it trivially, so it guarded nothing. It should have
required a minimum count of strictly **positive** pairings.

**Adjudicated honestly: FLAT.** The engine slate did not move archetype fidelity in any way this
rubric can detect.

**But it moved what it actually fixed**, and the paired design shows exactly where:

| paired delta (NEW − OLD) | value |
|---|---|
| hierarchyUsability | **+0.313** |
| responsiveCoherence | +0.125 |
| signatureLegibility | +0.063 |
| archetypeFidelity | +0.063 |
| genericity | −0.063 (better) |

Every non-zero hierarchy delta lands on a page the fixes actually touched: parallax-atrium-marketing
+2/+1, parallax-atrium-editorial +1/+0, mercury-atelier-editorial +0/+1. Reviewer A named the cause
without prompting — one of each parallax pair "collapses to a centred island" while the other has a
normal full-width header, costing hierarchy 4→2 and 3→2. That is the grid-page margin contract, and
parallax-atrium is the only grid-page register in the batch.

**So the pre-registered third branch is the operative one: these were real defect removals that
fidelity does not measure. Stop scoring the engine on fidelity; score it on its own gates.**

## What this experiment could NOT test

The NEW arm reuses r6's asset manifest, because asset planning happens at dump time and the authoring
directory was copied wholesale. Both arms therefore carry r6's plates — inks
`1b1f2a, 8a93a6, b6ff00, e6ebf2, c8d0dc`, including the `#b6ff00` acid green from the archetype token
palette. **The register-palette fix, the largest of the seven, is absent from both arms.**

This is not a footnote: `broken-or-missing-asset` is **13 of 16 in both arms**, the single largest
defect count on the board, and both reviewers independently identify it as the dominant fault — nine
to ten of sixteen pages handing an abstract chrome plate to a brief that asked for a photo series, a
route map, or a floor map. Both reviewers also say the release-worthy pages are distinguished by
exactly one thing: real, credited, on-brief photography.

Testing the palette fix requires re-dumping asset manifests for these documents on the current
engine, which is a separate arm.
