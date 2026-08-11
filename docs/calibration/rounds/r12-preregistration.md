# Round 12 — same pages, one renderer: did building deliverables actually help? (pre-registered)

Written before any page is re-rendered and before any reviewer sees anything. Not revisable once
results exist.

## The question

r11 ended in a deliberate confound. Its content slate and five renderer changes shipped together, so
when release-worthiness fell 4/12 → 3/12 while every thesis measure rose with zero regressions, the
round could not say which shipment did what. Its RESULT committed to this round in advance: *"r12
should re-run this board with the two rendering defects fixed and nothing else changed. If
release-worthiness does not move then, the thesis is wrong."*

r11 compared two renderers as much as two authoring regimes: the r10 arm's captures were taken under
the old engine, the r11 arm's under that evening's. The fix is not to re-author anything — **the
authored documents are the frozen experimental material; the renderer is the instrument. Both arms
are re-rendered and re-captured under one engine at HEAD, and reviewed as one batch.**

## What changed in the instrument since r11's captures, applied to BOTH arms

- The ledger caption no longer collapses at 390px (r11's 8-of-8 layout complaint).
- The glyph gate now reads SVG text, and `Diagram` places labels with deterministic collision
  avoidance (r11's other 8-of-8 complaint).
- `Diagram` joined the mark-support table.
- Provenance machinery exists but is warning-only; it changes no rendering and gates nothing here.

The r10 arm benefits from the caption fix too (its cells carry seeded ledgers). That is the point:
same instrument, both arms.

## The board is 3 pairs, 6 items — and why, disclosed before anything renders

Re-rendering requires the authored document, and **the r10 arm's editorial documents were never
persisted**: in both the r8 and r10 authoring roots, only marketing cells hold
`authored-document.json`; editorial cells hold only context and assets. This is an archival defect in
the harness worth its own fix (the replay phase should persist every cell's document), and it costs
this round its editorial pairs — including `chrome-foundry-editorial`, the Common Hours headline
cell. No substitute is used: a re-capture of stored HTML would carry the old stylesheet and
reintroduce the exact confound this round exists to remove.

Of the 4 marketing pairs with documents on both arms:

| pair | status |
|---|---|
| `mercury-atelier-marketing` | on-axis (routes, live status) |
| `chrome-foundry-marketing` | on-axis (service tiers) |
| `fog-observatory-marketing` | on-axis (floor maps) |
| `parallax-atrium-marketing` | control — **expected to drop**: its r11 arm failed capture on a surface-contrast refusal that nothing since has touched. If it fails again it is reported and the pair is excluded, leaving no control on the board. |

A 3-pair all-on-axis board is thin and control-free; it is what the surviving material honestly
supports, and the alternative — mixing frozen old captures into one arm — is worse. Both arms face
the same, stricter, SVG-sighted capture gate; any cell it refuses is reported, not repaired, and its
pair is dropped for symmetry.

## The rule

**Primary — the question r11 could not read, as a paired count:**

> Among the surviving on-axis pairs, scored by the same reviewer on both members:
> **r11-arm wins on `releaseWorthy` minus r10-arm wins must be strictly positive** (a win = one arm
> release-worthy where the other is not).

If it is zero or negative with the renderer held equal, the thesis — that building deliverables makes
pages more shippable — is wrong as stated, whatever the secondary measures say.

**Guard, restated honestly as non-regression:** r10 already carried nonzero `broken-layout`, so the
absolute-zero clause is unavailable. Instead: on each pair, the r11 arm's `broken-layout` and
`broken-or-missing-asset` tag counts must not exceed the r10 arm's. Any pair where they do is a
failure of the slate's own cells and is reported as one.

**Secondary, recorded, non-gating:** the same paired deltas as r11 (fidelity, signature, genericity,
hierarchy, responsive), predicted to hold their r11 direction; `responsiveCoherence` specifically is
predicted to **reverse** (its r11 collapse was the caption bug, now fixed — if it stays negative, the
diagnosis was wrong).

## Reviewers

Two Claude reviewers, blinded as in r11 (opaque ids, viewport-only filenames, no arm or node id
anywhere in the tree). **Plus a third reviewer from a non-Claude model family** via the deepinfra
vision path, same rubric — the arc's first break in the author/reviewer/adjudicator monoculture. If
the cross-family call fails at runtime, that fact is recorded and the round proceeds with two; its
labels are reported alongside but the pre-registered primary is computed over all reviewers that
actually completed the batch.

The r11 assessment's standing caveat applies and is not resolvable by pairing: reviewers are blind to
labels, not to the treatment — a page that carries a route map visibly differs from one that does
not. A human pass over this same board remains the calibration this arc has never had; the tree stays
on disk for it.

## What this round cannot establish

Everything r11 could not (live loop, enforced artifact gate, lexicon recall), plus: nothing about
editorial pages — the lost documents removed that half of the design space; and nothing about
provenance — it warns, and no author has yet responded to the warning.

---

# RESULT — INFEASIBLE AS DESIGNED; no reviewer was run

The board collapsed to **one pair** before any review, and a one-pair board turns the pre-registered
primary into a coin toss. Per r7b's lesson — a rule that cannot fail is not a rule — the dual holds
too: a rule that can only pass or fail by luck measures nothing. The round is declared infeasible
rather than dressed as a measurement, and no blinded review was spent on it.

## What the collapse itself established

**1. Frozen boards rot against a moving instrument — in one engine-generation, not several.**
Of the four r10-arm documents, at HEAD: `mercury-atelier-marketing` and `fog-observatory-marketing`
no longer COMPILE (their SceneField copy — "fixed identifier", "redraw the same way on every visit" —
violates a harness-leak rule added after their board), and `parallax-atrium-marketing` fails capture
on backdrop-contrast. One of four passes. The instrument has ratcheted so far since r10 that r10's
own pages can no longer be measured by it. Combined with the never-persisted editorial documents,
the retrospective re-render design is dead on this corpus.

**2. The sighted gate catches, at capture, exactly what the r11 reviewers caught by eye.**
`fog-observatory-marketing`'s r11 diagram — the floor plan both reviewers flagged for overprinted
labels — is now refused as `glyph-glyph-overlap` on the very node they named. The greedy label
placement could not save this real document (its authored places cluster too tightly for any of the
four candidate positions), and the gate correctly refuses what a reader cannot read. The instrument
now sees the defect class it was blind to; that page's fix is the author's, not the renderer's.

**3. The caption diagnosis is confirmed on the one document that could confirm it.**
`chrome-foundry-marketing`'s r11 document — one of r11's crushed-caption cells — re-rendered under
HEAD and passed the full capture gate at all three viewports, 390px included. Same frozen document,
fixed renderer, clean. The responsiveCoherence collapse r11 attributed to the caption bug was the
caption bug.

## What follows for r13

The retrospective design is unrecoverable, so the prospective one replaces it: **author both arms
fresh, in one session, under one engine**, with the content slate made removable — the r9 doctrine
that a knowledge channel has to be removable to be measurable. The slate currently is not: the
classifier, the seed splice, and the blueprint visibility are always-on. r13's precondition is a
kill switch (`ASA_V7_DELIVERABLES=off`) that restores the pre-slate engine as the control arm, after
which both arms share every gate, every renderer rule, and every capture setting by construction —
no archival dependency at all.

Also carried forward: the harness now records compile failures per cell instead of dying on the
first (`compile-failures.json`, this round's one durable code change), and the replay phase must
persist every cell's authored document — the missing editorials cost this round half its design
space before it began.
