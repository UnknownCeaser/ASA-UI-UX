# Round 10 — did cleaner authoring make better pages? (pre-registered)

Written before any reviewer sees anything. Not revisable once results exist.

## The question

Everything since r8 has been correctness work: anchors an author can declare, undecided links that
degrade instead of failing, unlocatable diagnostics, an opening-tool deadlock, scrim advice that
averaged when it should have looked at the brightest region, and seed numbering that emitted array
indices as decoration. The mechanical result is unambiguous — r8's first pass compiled 4 of 8 at a
16.4% refusal rate and needed a repair cycle on every cell; r10's compiled 8 of 8 with **0 of 127
calls refused**.

None of that is evidence about pages. Compile health is not quality. This round asks whether any of
it reached the visible page.

## Design — paired, within-reviewer, within-brief

One batch of **14 items**: the same 7 briefs authored under r8 and under r10, interleaved with fresh
blind ids so board is not guessable from position. Two reviewers score all 14 on the standing rubric.
Reviewers are told nothing about boards, pairs, or that any page has a counterpart.

Paired within one batch rather than compared across sessions, because r7b established that between-batch
comparison cannot see effects this size — it removes reviewer-level and brief-level variance and tests
the 14 within-pair differences instead.

**The 8th brief is excluded and this is why:** `parallax-atrium-editorial` failed r10's release capture
on an unbound media placeholder — a real authoring miss, reported rather than repaired. Including it
under r8 only would bias the comparison toward r8's board having one more page; excluding the pair
keeps every comparison symmetric.

## The rule

**Primary — non-regression.** The changes were correctness fixes, not quality features, so the claim
under test is that they did not cost quality:

> The r10 board **holds** iff its paired release-worthy count is **not lower** than r8's, AND
> `broken-or-missing-asset` and `broken-layout` both stay at **0 of 14**, as they were on r8.

A drop in either is a real regression and must be reported as one, whatever the mechanical numbers say.

**Secondary, recorded, non-gating:** paired deltas for archetypeFidelity, signatureLegibility,
genericity, hierarchyUsability, responsiveCoherence; the full defect profile; and whether
`weak-hierarchy` — r8's dominant defect at 9/16 — moves at all.

**Explicitly predicted to be flat:** nothing shipped since r8 targets hierarchy or genericity. If those
move, the honest reading is noise or an unmodelled cause, not credit for this slate.

## What this round cannot establish

That the live loop works. Every page here was authored through the replay harness by subagents, which
never retries and never sees a tool result — so the deadlock release, the located diagnostics, and the
undecided-link degradation are all untested by this board. They are live-only defects and need an
in-process provider.

## Interventions on the r10 board, disclosed in advance

Three, all recorded before the review:

1. One obligation's coverage moved to the node that genuinely carries its literals.
2. One scrim raised `medium` → `strong`, because the engine's own advice had told the author `medium`
   was safe and the contrast gate then failed it. The advice is fixed in `053498c`.
3. A binding I added to the excluded 8th cell, then reverted — it introduced a caption collision, and
   repairing my own repair would have corrupted the thing being measured.

r8's board carried a full repair cycle on all 8 cells, so if anything this comparison flatters r8.

---

# RESULT (appended after adjudication; nothing above was altered)

28 labels, two blinded reviewers, one batch of 14 paired items.

## Primary — DOES NOT HOLD

Release-worthy is **8/14 on both boards** — the non-regression half is satisfied, exactly, with 3
pairings better and 3 worse.

But the rule had a second half, and it fails: **`broken-layout` went 0/14 → 1/14.** Reviewer A on
r10's `parallax-atrium-marketing` reports "an unexplained ~85px empty black band between the nav bar
and the hero image" at wide only, absent at medium and narrow.

**Reported as a failure.** The pre-registration says a rise in either measure "is a real regression and
must be reported as one, whatever the mechanical numbers say", and the mechanical numbers this round
are the best of the arc. That is precisely the case the clause was written for.

The defect is real, specific, and reproducible from the capture. It is also a *new* one — nothing on
r8's board showed it — so this slate introduced it.

## Secondary — flat, as predicted

| paired delta (r10 − r8), 14 pairings | |
|---|---|
| archetypeFidelity | +0.000 (2 better, 2 worse, 10 identical) |
| releaseWorthy | +0.000 (3 better, 3 worse, 8 identical) |
| signatureLegibility | +0.143 |
| hierarchyUsability | +0.214 (5 better, 5 worse — churn, not movement) |
| genericity | −0.143 (lower is better) |
| responsiveCoherence | −0.214 (0 better, 3 worse) |

The pre-registration predicted hierarchy and genericity would be flat because nothing shipped since r8
targets them. They are: hierarchy's +0.214 is 5 pairings up and 5 down, which is churn. No secondary
is claimed as a win.

`responsiveCoherence` is the one secondary that moved consistently in one direction — 0 pairings better,
3 worse — and the broken-layout finding is a wide-only defect. Those are likely the same thing.

## What the round actually establishes

**The correctness work did not buy visible quality, and cost one layout defect.** Mechanically the
board is transformed — 4/8 → 8/8 first-pass compile, 16.4% → 0% refusals, 46 → 2 anchor diagnostics,
and no repair cycle where r8 needed one on every cell. On the page, a reviewer cannot tell the two
boards apart, and where they differ r10 is slightly worse on responsive.

That is a coherent and unsurprising result: anchors, degradation, diagnostics and deadlock release all
make authoring *survivable*, not *better*. It is worth having said in advance that this was the
expectation, because the mechanical numbers were tempting to read as progress.

## The dominant defect is unchanged and is not on this slate's axis

`weak-hierarchy` remains the largest tag on both boards (6/14 and 5/14). Both reviewers independently
name the same cause, and it is the content-obligation gaming from r8: pages that NAME a deliverable
rather than showing it. Reviewer B: both Foldspace and both Meridian Transit items — r8 and r10 alike —
"lack any concrete product visualization (no floor map, no route map, no live-status display) despite
those being the explicit deliverables". Reviewer A independently: Common Hours has "no actual lending
data anywhere despite that being a named requirement", Night Shift's "interviews/profile only
described, never delivered".

That defect is identical across both boards by construction, because nothing shipped since r8 touches
it. It is the specified-but-unbuilt obligation `kind` work, and it is now the only thing on the board
that a reviewer consistently punishes.
