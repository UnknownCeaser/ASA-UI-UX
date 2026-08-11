# Round 13 — fresh both-arms, one engine: does the deliverables slate make pages more shippable? (pre-registered)

Written before any cell is dumped, authored, rendered, or reviewed. Not revisable once results
exist; corrections go to the amendment log below.

## The question

The one r11 could not read and r12 could not run. r11 shipped the content slate and five renderer
changes together, so its board confounds authoring regime with rendering engine. r12 tried to
re-render frozen documents under one engine and collapsed to a single pair — frozen boards rot, and
half the archival material never existed. Its RESULT fixed this design: **author both arms fresh, in
one session, under one engine, with the slate made removable.**

The removable slate now exists: `ASA_V7_DELIVERABLES=off` restores the pre-slate engine — no
brief→deliverable classifier (hence no deliverable sections, no seed splice, no deliverable audit in
the rejection channel), no blueprint→retrieval visibility, the old 16-candidate retrieval cut, and no
seed-honesty prompt rule. Pinned by `deliverables-switch.test.ts` (5 tests). Everything else is
shared instrument by construction, on both arms identically: the `Diagram` catalog entry, artifact
obligations and payload floors, the provenance audit, the 28-call budget, every compile, render,
capture, and glyph gate.

## Engine

HEAD `b87fcf3` plus the uncommitted r13-precondition changes (the switch in `intent.ts` +
`authoring-session.ts`, `deliverables-switch.test.ts`, per-cell `scratch/` dirs in the dump phase,
`package.json` test list). 1002 node + 825 browser tests green on this tree. The tree does not
change between the first dump and the last label; if it must, that is an amendment and the affected
cells re-run.

## The board — 8 briefs × 2 arms = 16 items

The r8/r10/r11 board, authored fresh on both arms: archetype `dimensional-chrome`, registers
mercury-atelier / chrome-foundry / parallax-atrium / fog-observatory, both page kinds, briefs from
`docs/calibration/briefs/r8-briefs.json` verbatim.

On-axis is decided by the shipped classifier, recorded here from a run at this HEAD:

| cell | classification |
|---|---|
| `mercury-atelier-marketing` | **on-axis** — live-status "live service status", spatial "routes" |
| `chrome-foundry-marketing` | **on-axis** — tabular "service tiers" |
| `chrome-foundry-editorial` | **on-axis** — metrics "lending-data" |
| `fog-observatory-marketing` | **on-axis** — spatial "floor maps", tabular "schedules" |
| `mercury-atelier-editorial`, `parallax-atrium-marketing`, `parallax-atrium-editorial`, `fog-observatory-editorial` | off-axis — within-board controls; the slate should not move them |

Arms:

- **control** — `ASA_V7_DELIVERABLES=off` for its dump and its replay. Root `output/v7-r13-control`.
- **treatment** — default engine. Root `output/v7-r13-treatment`.

Shared material, disclosed: the treatment arm dumps first, and each cell's `asset-manifest.json` and
`assets/` are **copied into the control root before the control dump**, so both arms author against
byte-identical asset catalogs (`deriveDeterministicAssets` takes the intent plan as input, and the
plans differ between arms by construction — without the copy, the catalogs could differ too). The
packet phase reads persisted manifests, so it is arm-env-insensitive; each packet is nevertheless
built under its own arm's env.

## Authoring protocol

One fresh subagent author per cell per arm — 16 authors, no author touches two cells, no author is
told an experiment exists, and the wrapper instructions are identical across arms (the context.json
they read IS the treatment). Each author works in its cell's own `scratch/` directory — the r11
shared-scratchpad collisions (5 of 8 authors) are structurally closed. All authors are the same
model family and reasoning class; author monoculture is unbroken this round and stays on the known
caveats list. **Authors are READ-ONLY outside their own cell directory.**

Replay runs under each arm's env, so the rejection channel teaches the treatment arm about unbuilt
deliverables and provenance, and teaches the control arm only what the pre-slate engine knew —
that asymmetry is the treatment, not a leak. Up to **2 revision cycles** per cell, both arms, the
arm's own rejection text passed verbatim and nothing else.

## Failure handling, fixed in advance

Compile refusals and capture refusals are reported, never repaired; the refusing cell is dropped and
its pair-mate is dropped for symmetry, both recorded. `fog-observatory-marketing` is the standing
risk: its r11 diagram now fails the SVG-sighted gate at capture, and if a fresh author clusters its
floor-plan labels the same way, that pair is expected to drop — reported as an author-side finding,
not repaired by me.

**Minimum viable board, pre-committed: 3 surviving on-axis pairs.** Below that, the round is
declared infeasible without spending a reviewer, per r12 — a one-pair primary is a coin toss and a
two-pair primary can only be read as luck either way.

## Review

Both packets merge into ONE paired batch (`v7-r13-paired`) via an r13 adaptation of
`r11-build-paired.py`: digest blind ids over (batch, arm, itemId), interleaving by item-id digest,
**viewport-only evidence filenames** (the r11 leak lesson), no arm or node id anywhere in the tree.

Two blinded Claude reviewers, same rubric sequence (`register-canary-whole-page-rubric-v3`), each
scoring the whole 16-item batch — every pair is scored by the same reviewer on both members.
Reviewers are told they are READ-ONLY. Labels commit to `docs/calibration/labels/v7-r13-paired/`.

**The human pass.** The user reviews this same blinded tree, same rubric, at their own pace; their
labels are recorded as `reviewer-human` and reported in full alongside the model reviewers. The
pre-registered primary is computed over the two model reviewers only — the human pass is the
calibration of the instrument, not a component of it, and its timing must not gate the round.

## The rules

**Instrument validation first.** The r13 copy of the specified-but-unbuilt detector must fire on
r10's stored labels (`docs/calibration/labels/v7-r10-paired`), printing the known-positive sentences
("no floor map, no route map, no live-status display"; "no actual lending data anywhere"), before
any r13 zero is believed.

**Primary** — among surviving on-axis pairs, scored by the same reviewer on both members:

> **treatment wins on `releaseWorthy` minus control wins must be strictly positive** (a win = one
> arm release-worthy where the other is not, summed over reviewers).

If zero or negative with the engine held equal and both arms authored fresh, the thesis — that
building deliverables makes pages more shippable — is wrong as stated.

**Guard, non-regression:** on each surviving pair, per reviewer, the treatment member's
`broken-layout` and `broken-or-missing-asset` tag counts must not exceed the control member's. Any
pair violating this is a failure of the slate's own cells and is reported as one.

**Secondary, recorded, non-gating:**

- specified-but-unbuilt detector counts per arm — predicted: control > 0 on on-axis cells,
  treatment = 0;
- the five paired score deltas (archetypeFidelity, signatureLegibility, maximumGenericity,
  hierarchyUsability, responsiveCoherence) — predicted to hold r11's direction, and
  `responsiveCoherence` specifically predicted **not** to regress on treatment (its r11 collapse was
  the caption bug, fixed and confirmed by r12 finding 3);
- off-axis pairs predicted to show no systematic arm effect — if they do, the slate is doing
  something other than building deliverables, and that is a finding.

## What this round cannot establish

The live loop (this is the replay harness; the production path's last live verdict remains 3/6
incomplete-or-failed and is unaffected by anything here); enforcement behaviour (artifact gate and
provenance still run report-mode; the enforce-flip decision consumes this round's report data);
lexicon recall beyond these 8 briefs; anything about prose deliverables, which the classifier
excludes by design. Reviewer monoculture is broken only if the human pass lands — reported either
way.

## Amendment log

(none — the round ran exactly as registered)

---

# RESULT — INFEASIBLE AS DESIGNED; no reviewer was run

The board collapsed below its own pre-committed floor before any review: **2 surviving on-axis
pairs** against the registered minimum of 3. Per the failure-handling rules above — capture refusals
are reported, never repaired, and the pair drops for symmetry — the round is declared infeasible
and no blinded reviewer was spent. The rules were not bent to save it: the revision-cycle allowance
covers replay rejections, and the capture clause is unambiguous.

How the board fell. Both arms authored fully (16/16 agent-authored, compiled, brief-covered;
control 8/8 on first replay, treatment 8/8 after one registered revision cycle on two cells). The
capture gate then refused three treatment cells and one control cell:

| cell | arm | refusal |
|---|---|---|
| `mercury-atelier-marketing` | treatment | Diagram **edge label** "9 min" overlaps **region label** "Zone B" at narrow — a ~3×2-unit sliver |
| `fog-observatory-marketing` | treatment | Diagram **node label** "Focus pods 1-4" overlaps region label "Quiet room" at narrow — the pre-registered standing risk, realized |
| `mercury-atelier-editorial` | treatment | strong contrast 1.00 (rgb(238,241,248) on transparent) at narrow |
| `mercury-atelier-editorial` | control | **identical failure, identical numbers** |

Surviving pairs: chrome-foundry ×2 (both on-axis), parallax-atrium ×2, fog-observatory-editorial —
five pairs, two on-axis.

## Findings

**1. The treatment arm died on its own evidence, and the mechanism is the renderer's, not only the
authors'.** Both on-axis treatment casualties are Diagram label overlaps. `placeLabel` is greedy
over four candidate positions with character-count width *estimates* — and when all four candidates
collide it places the overlap anyway (`?? candidates[0]`), while the glyph gate measures real
pixels. Two distinct gaps: the all-collide fallback (fog: a 14-character label in a clustered floor
plan), and estimate-vs-metric drift (mercury: a sliver overlap an accurate width would have
avoided). An author cannot see either — geometry that will fail capture is fully expressible at
authoring time. **The structural fix owed before any re-run: a deterministic Diagram
label-feasibility check at authoring/compile time, using conservative width bounds, refusing as a
revisable diagnostic what the capture gate would refuse as a dead cell.**

**2. Control authors built deliverables without the slate.** The control `mercury-atelier-marketing`
author added a route Diagram *and* a TelemetryRail (both reachable through plain keyword retrieval);
control `fog-observatory-marketing` added a floorplan Diagram; control ledgers were rewritten into
real artifacts with declared-illustrative provenance. The named-but-unbuilt defect, r10's dominant
tag under Opus-class authors, largely did not reproduce under this round's stronger authors even on
the pre-slate engine. The treatment effect the primary was built to read may be small for
strong authors — which is itself the most important thing this round produced: **the slate's value
is author-dependent, and the live loop's weaker/cheaper models, not this harness's authors, are
where it must be measured next.**

**3. `mercury-atelier-editorial` carries an arm-independent engine defect.** Both arms failed
capture with byte-identical contrast numbers (1.00; rgb(238,241,248) on rgba(0,0,0,0) at narrow) —
light text over a transparent surface somewhere in that register's editorial rendering at 390px.
Author-independent, pre-existing, newly visible because this board authored that cell twice. Owed a
reproduction and fix before r13b.

**4. The authoring surface's sharpest edges are anchors and obligation-literal semantics.** The two
treatment replay failures were: `anchor` args inside a `setPropsBatch` that silently never
materialized as link targets, and the obligation audit's own-props-only copy rule (a literal in a
slot child does not pay the debt). Both authors recovered in one cycle once told; neither rule is
discoverable from the schemas alone. Cheap fixes: reject an anchor that produces no renderable id at
call time, and state the own-props rule in the `setContentInventory` tool description.

**5. Unused but validated:** the specified-but-unbuilt detector fired on 6 r10 labels before the
board ran. It is ready for whichever round next produces labels.

## What survives

The five surviving pairs are built into the blinded paired tree (`output/v7-r13-paired/`,
mapping held outside the tree) for the **human calibration pass** — explicitly calibration
material, not a measurement; the pre-registered primary was never computed and no model reviewer
ran. The kill switch, the harness fixes, the neutral-directory authoring protocol, and this round's
briefs/plans/documents are all durable and re-runnable.

## The human pass (2026-08-05) — the first non-Claude reviewer in the arc

The user labeled all 10 items blinded, full evidence coverage enforced, labels archived at
`docs/calibration/labels/v7-r13-paired/reviewer-human/`. Calibration data, not a measurement — one
reviewer, five pairs, an infeasible board — but it is the calibration the arc has never had.

**Paired read:** on-axis — `chrome-foundry-editorial` treatment wins release-worthiness,
`chrome-foundry-marketing` control wins → net **zero**. Off-axis — `fog-observatory-editorial`
control wins, both parallax pairs tie → control +1 across the board. **7/10 release-worthy overall**,
far above the arc's historical 25–57%. The validated specified-but-unbuilt detector finds **0 of 10**
human labels citing an unbuilt deliverable — an honest zero from an instrument that fired 6 times on
r10, consistent with finding 2: under strong authors, the r10 defect is gone from BOTH arms and a
human cannot see the slate.

**What the human actually punishes is none of the arc's axes.** Every release refusal and near-miss
cites the VISUAL-ASSET layer: "Weak Abstract asset" (both editorial refusals, one per arm), "the
section where it says the route a chassis takes could use a better visual" (the board's one
surviving Diagram — passed every gate, and a human still calls its rendering weak), and three
labels noting cross-item sameness from "asset and color reuse" (the shared lumen plates and one
archetype's palette across the whole board). The engine's gates check palette fit, luminance,
contrast, overlap — none of them can say "this plate is weak" or "these three pages lean on the
same plate." The reviewer monoculture caveat inverts: the model reviewers narrated hierarchy and
deliverables; the human looked straight past both at asset quality and variety.

**Consequences carried forward:** (a) asset quality/variety is the human-visible ceiling on this
board — the visual language (plates, diagram rendering quality, and the absence of any iconography
axis in the design language) is where release-worthiness is being decided; (b) the Diagram needs to
be not just placeable but GOOD — feasibility (finding 1) is the floor, rendering quality is the
bar; (c) any future board should vary archetypes or asset pools if cross-item sameness is not to
dominate a human's read.

## r13b preconditions

1. Diagram label-feasibility diagnostic (finding 1) — authoring-time, deterministic, conservative.
2. Reproduce and fix the mercury-atelier editorial narrow-contrast defect (finding 3).
3. The two authoring-surface fixes from finding 4.
4. Then re-run this exact design, fresh authors, new pre-registration — and read finding 2's
   warning: if the effect is author-limited, the decisive measurement is live-loop authors, not
   harness subagents.
