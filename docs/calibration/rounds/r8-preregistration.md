# Round 8 — pre-registered, written before anything is dumped or rendered

Not revisable once results exist.

## What changed since the board this is compared to

r7b's board (16 labels, two arms of the same eight documents) is the baseline. Since then, `052e2f2`
shipped three fixes, each verified deterministically rather than by review:

1. **Off-palette plates** — `auditLumenPlatePalette` refuses at dump time. Measured: refuses 8/8 of
   r6's cells, 0/8 of the re-cut ones.
2. **Letterboxing** — the frame's height cap was discarding the declared aspect-ratio. Measured:
   160px / 83px / 70px / 69px of gutter all go to zero.
3. **Unsatisfiable photography** — `auditBriefRegisterFit` now catches "photo series", so a brief
   demanding photography from a register that forbids it is refused before authoring.

## The rule

**Primary — falsification.** Fixes 1 and 2 predict an observable absence. Both defects were measured
to zero on the shipped engine, so a reviewer seeing either one refutes the measurement.

> The fixes hold iff **zero of 16 labels cite an image whose colour is foreign to the page**, and
> **zero of 16 cite a bound image letterboxed or pillarboxed inside its frame.**
>
> In r7b these were cited in ~13 and ~7 labels respectively. One citation of either is a refutation
> of that fix and is reported as such, named and quoted.

**Secondary — effect.** `broken-or-missing-asset` was tagged on **13 of 16** r7b labels.

> The slate moved the dominant defect iff that tag falls to **≤ 8 of 16.**

8 is chosen, before seeing anything, from the composition of the r7b tag: roughly 6 of its 26
citations were off-brief *stock photography*, which none of these three fixes touches. A floor near
6 is expected, so ≤8 is a real reduction and >8 means the tag was never mostly about what was fixed.

**Explicitly not a gate this round: `archetypeFidelity`.** r7b established it cannot see engine
changes of this kind — 15 of 16 pairings were exactly 0 while hierarchy moved +0.313. It is recorded,
not gated. Using it again would repeat a mistake this arc has already paid for twice.

**Recorded, non-gating:** all rubric means, release rate, reviewer agreement, and — the question the
round actually exists to answer — **which defect is dominant once these three are gone.**

### The guard, written to be capable of failing

r7b's guard ("≥10 of 16 pairings non-negative") was satisfied trivially by zeros and guarded nothing;
+0.0625 then landed inside the same document's own FLAT band, so the rule contradicted itself. Both
rules above are absolute counts of an observable event with no band and no averaging, so neither can
be satisfied by absence of signal. The primary can be refuted by a single label.

## Held constant

Same archetype (dimensional-chrome), same four registers, same two page kinds, same rubric v3, same
two-reviewer blinded protocol, same capture viewports, same READ-ONLY instruction to reviewers.

## The one deliberate change to the board

`chrome-foundry-editorial`'s r6 brief asks for "a reading-room photo series" from a register that
admits no photographic media. **Fix 3 now refuses that cell at dump.** That is the gate working, so
the brief is re-paired to something the register can actually satisfy rather than the gate disabled.
The other seven briefs are unchanged.

This is recorded here, before the round, because re-pairing a cell after seeing a bad result would be
indistinguishable from moving the goalposts. The refusal is demonstrated first, then the brief is
changed, and both are shown.

---

# RESULT (appended after adjudication; nothing above was altered)

16 labels, two blinded reviewers, adjudicated by `output/scratch/r8-analyze.py` — a script written
before any label existed.

## Primary — HOLDS

**0 of 16 labels cite an image colour foreign to the page. 0 of 16 cite a letterboxed image.**

The detector is validated rather than trusted: the identical script run against r7b's labels fires
**8 of 32** for foreign colour and **7 of 32** for letterboxing, quoting "~160px black bars",
"roughly 75px of black gutter", "the lime is absent from the rest of the palette". It detects these
defects when they are present. On r8 it finds none.

Under the null that the r7b rates were unchanged, P(0 of 16) = **0.010** for foreign colour and
**0.019** for letterboxing. Neither fix is refuted; both are corroborated by blinded reviewers who
were told nothing about them.

## Secondary — MET, and by more than the rule asked

`broken-or-missing-asset`: **26/32 → 0/16.** The rule required ≤ 8/16. P(0 of 16) = 2.3e-12.

`broken-layout`, not a pre-registered rule but the second-largest defect on the board, went
**21/32 → 0/16.** P = 3.8e-08.

## Recorded, non-gating

| | r7b | r8 |
|---|---|---|
| archetypeFidelity | 3.78 | **4.50** |
| signatureLegibility | 3.47 | **4.00** |
| genericity (lower better) | 2.47 | 2.56 |
| hierarchyUsability | 3.41 | 3.50 |
| responsiveCoherence | 3.38 | **4.94** |
| releaseWorthy | 2/32 | **8/16** |

`archetypeFidelity` reached 4.50 — the exact gate r7 failed at 4.00. It is reported, not claimed as
the round's result: r7b established this measure cannot see engine changes of this kind, and it was
explicitly de-gated in advance. It is also not a clean comparison — r8 is freshly authored with one
re-paired brief, where r7b re-rendered r6's documents.

## What the round is actually evidence for

The three fixes removed three defect classes from a blinded board, completely, and the two that were
measured deterministically beforehand were confirmed by reviewers who could not have known to look.
The engine's remaining faults are now elsewhere: **weak-hierarchy 6/32 → 9/16** and
`generic-composition` steady, which is the arc's oldest problem resurfacing as the loudest one now
that the picture layer is quiet.

## The new finding, unprompted and from both reviewers

Both reviewers, independently and on the same page (`chrome-foundry-editorial`):

- A: the promised pieces are "repeated near-verbatim five times"; the long-form slot "is itself a
  4-card summary".
- B: "The exact same three-item list — essays, lending-data study, lead investigation — is restated
  nearly verbatim five separate times"; the page's "one long-form slot, is a four-cell grid".

A also finds it on `fog-observatory-editorial`: "only the photo sequence is actually delivered — the
interviews and the profile" are nav items with outbound arrows, "confirming the promised content
lives off-page and was never authored".

That is the **content-obligation gate being gamed**. It is satisfied by a literal string appearing in
a node, so an author can pay the debt by naming the deliverable five times instead of writing it —
and naming it repeatedly is *cheaper* than writing it. The gate built to stop silent omission has a
loophole that produces a worse page than omission would: a page that advertises what it does not
contain. B adds the sharpest form of it — the "lending-data study" is "named three times but no
chart, graph, or numeric table of actual lending figures ever appears" — on a register whose
preferred media mode is `data` and which ships a DataLedger component.

This is the next thing to fix, and the round found it rather than assuming it. Note the irony worth
keeping: this is the cell whose brief I re-paired *because* fix 3 refused the old one. The gate did
its job; the next gate down the line did not.
