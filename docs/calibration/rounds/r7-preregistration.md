# Round 7 — pre-registration

Written **before** the dump phase. Nothing below may be revised once results exist.

## What r7 measures

Whether the seven engine fixes committed in `f253e89` move **archetype fidelity**, the only
dimension the label corpus shows to be both reliable and causally reachable.

Fixes under test: the grid-page margin contract · the register-palette divergence · scene-art
clipping · glow proportionality · caption axis · button label measure · asset-driven media fit and
frame proportion.

## Why fidelity and not release rate

Computed over 79 labelled batches / 2,424 labels (`rubricVersion: 3` subset n=63):

- `genericity` ~ `signatureLegibility` **r = −0.864**; `genericity` ~ `archetypeFidelity` **r = −0.807**.
  Genericity is the negative pole of the fidelity/signature factor, not an independent axis.
- P(batch genericity ≤ 2.0) by fidelity band: **[0,4.0) → 0/16 (0%)** · [4.0,4.5) → 3/18 (17%) ·
  [4.5,5.0] → 35/45 (78%). No board has ever passed the genericity bar below fidelity 4.0.
- `releaseWorthy` inter-reviewer agreement was 4/8 (r6) and 3/8 (r5). Detecting a 0.500→0.625 shift
  needs n≈123 per arm; the board has 16 votes over 8 items. It cannot be the gate.

## The rule

**Primary — pre-registered, one-sided:**

> r7 **passes** if mean `archetypeFidelity` over all 16 labels is **≥ 4.50**.

The threshold is the empirical unlock point for the genericity bar, not a guess. Arc to date:
3.50 → 3.94 → 3.50 → 3.75 → 4.19 → **4.25** (r6).

**Secondary — recorded, not gating:** genericity (expected to fall if fidelity rises; the
correlation predicts ≈2.4 at fidelity 4.5), signature legibility, hierarchy, responsive coherence,
release rate, inter-reviewer agreement, and consensus mechanical-defect count.

**Interpretation, fixed in advance:**

- **fidelity ≥ 4.50** → the engine-defect slate was the binding constraint. Proceed to a genericity
  read at the new fidelity level.
- **4.25 ≤ fidelity < 4.50** → fixes helped but did not clear the unlock point. Build the
  render-in-the-loop critic at initial authoring; do not touch the authoring skill text.
- **fidelity < 4.25** → the slate did not move the measured dimension at all. Stop and re-diagnose
  before spending another round; do not iterate on the same lever.

A single-round move of +0.25 is inside the measurement's minimum detectable effect (≈0.55 rubric
points at 2 raters × 8 items), so **a near-miss is not evidence of improvement** and must not be
read as one. Only ≥4.50 counts.

## Held constant vs r6

Archetype `dimensional-chrome`; registers chrome-foundry / fog-observatory / mercury-atelier /
parallax-atrium; both page kinds; the same eight briefs (`output/scratch/dc-variants-briefs.json`,
byte-identical to r6); rubric v3; two blinded reviewers; the same capture gates.

**Only the engine changed.**
