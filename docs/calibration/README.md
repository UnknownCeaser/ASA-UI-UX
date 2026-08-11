# Calibration records

The experimental record for ASA V7's blinded review rounds. Boards, captures and labels are large and
live under the gitignored `output/`; what is kept here is the part that is hard to reconstruct and
easy to lose — what each round asked, what rule it fixed in advance, and what it found.

## The discipline

**A round's decision rule is written before anything is rendered, and is never revised.** The result
is appended below a marker; nothing above it is touched. When a rule turns out to be badly written,
that is recorded too — see r7b, where the guard was satisfiable by zeros and the pre-registration
contradicted its own band. Rounds are only worth running if a bad one can embarrass you afterwards.

Three failures of rule-writing are now on the record and worth not repeating:

- **A rule that cannot fail is not a rule.** r7b's "≥10 of 16 pairings non-negative" was satisfied
  trivially by zeros, and 15 of 16 pairings were exactly zero. Prefer absolute counts of an
  observable event over means with bands.
- **Do not gate on a measure that cannot see the change.** r7 failed on `archetypeFidelity`; r7b then
  showed fidelity moves by 0.06 while the fixes moved `hierarchyUsability` by 0.31. Score the change
  you made, on a measure that responds to it.
- **A composite tag is not one defect.** `broken-or-missing-asset` turned out to be four unrelated
  faults; a rule written against the tag total would have been unpassable for a fix addressing one.
  Read the labels before choosing the outcome.

## Validate the instrument, not just the result

A zero means nothing until the detector has been shown to fire. `tools/r8-analyze.py` was run against
r7b's labels — where the defects are known to be present — before its zero on r8 was believed: it
found 8 of 32 and 7 of 32 there, quoting the reviewers' own sentences, and 0 of 16 on r8. Every
citation it counts is printed in full, because the counts are only as good as the sentences behind
them.

The same rule applies to measurements. r7c's palette measurement carried an invariant control
(photographs, identical bytes across both arms). The control read 11.66 vs 15.72 — impossible — which
exposed lazy images sampling as transparent black and scoring a *perfect* palette match against a
near-black page. Without the control the result would have been reported backwards.

## Layout

- `rounds/` — one file per round: the pre-registration, then the appended result.
- `briefs/` — the per-cell brief maps a board was run against. A board is not reproducible without them.
- `tools/` — reusable harness pieces.
  - `r8-build-blinded.py <packet>` — materializes the blinded review tree. The packet phase writes
    assignments into `canary-manifest.json` only; reviewers need per-`blindId` directories with
    identity-free filenames, plus `mapping.json`.
  - `r8-analyze.py <packet>` — adjudicates a round against its pre-registered rules and prints every
    matched sentence.

## Running a round

`scripts/v7-subagent-authoring.ts` with `--phase=dump`, then subagent authors write `plan.json` per
cell, then `--phase=replay`, then `--phase=packet`, then the two tools above, then two blinded
READ-ONLY reviewers, then adjudication.

Two operational notes, both learned the expensive way:

- **Reviewers must write each label immediately.** Two full reviewer passes were lost to a transient
  connection failure while batching writes to the end. With incremental writes and a "skip blindIds
  that already have a label" resume rule, a failure costs one item.
- **Review subagents must be told READ-ONLY in the strongest terms**, explicitly including no `git
  restore`/`checkout`/`stash`/`clean`. A subagent that resets the tree does so invisibly.
