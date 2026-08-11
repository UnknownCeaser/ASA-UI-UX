# Round 7c — the register-palette arm, and two bugs it uncovered on the way

## What was run, and one deliberate departure

r7b could not test the register-palette fix: both its arms reused r6's asset manifest, minted before
the fix existed, so both carried `#b6ff00` plates. This round builds the missing arm.

**Arm PAL** = r7b's NEW arm with the lumen plates re-cut on the current engine. Everything else is
held: same eight authored documents (verified **byte-identical** to the baseline after replay), same
engine, same Pexels photographs carried over verbatim with the same asset ids, same briefs read from
the same `dc-variants-briefs.json` the original dump used. Asset ids are palette-independent, so
every binding resolves unchanged. Plate pixels are the only thing that moves.

**The departure: no reviewer round.** The expected next step was a third blinded arm. I did not run
one, for a reason r7b itself pre-registered — *score the engine on its own gates, not on fidelity.*
Before writing a decision rule I checked what `broken-or-missing-asset` is actually made of across
r7b's 26 tagged labels, and it is four different defects:

| cause | ≈pairings | does the palette fix address it? |
|---|---|---|
| plate colour foreign to the page ("the lime appears nowhere else") | 13 | **yes, directly** |
| plate is abstract where the brief asked for a photo series | 12 | no |
| Pexels photograph off-brief (a paper diary for a desk-booking tool) | 6 | no |
| image letterboxed inside its frame, ~75px black bars | 7 | no |

Making the tag count the primary outcome would have been the r7b mistake in a new costume: a rule
the fix cannot pass even when it works perfectly. So the primary evidence here is deterministic and
measures exactly the property the fix controls. A reviewer round remains available and is now better
targeted, because two of the other three causes were diagnosed in the course of this one.

## Primary result — plate/page palette coherence

Measured in-browser (`r7c-palette-coherence.ts`): load the page, read `--asa-color-*` off the live
`.asa-v7-page` after the full cascade, sample every bound plate, and compute each pixel's CIELAB
distance to its nearest palette colour. 13 plates per arm, paired by construction.

| | BASE | PAL | |
|---|---|---|---|
| mean ΔE to nearest page colour | 19.39 | **12.26** | −37% |
| foreign-pixel share (ΔE > 25) | 0.19 | **0.08** | −58% |
| mean plate luminance | 0.75 | **0.25** | page bg is 0.02–0.06 |
| photographs (control, identical bytes) | 18.14 | 18.14 | exactly equal, as required |

Per cell:

| cell | BASE ΔE | PAL ΔE | BASE foreign | PAL foreign | BASE lum | PAL lum |
|---|---|---|---|---|---|---|
| parallax-atrium-editorial | 78.26 | **10.86** | 0.89 | 0.06 | 0.79 | 0.73 |
| fog-observatory-marketing | 23.23 | 19.95 | 0.34 | 0.27 | 0.25 | 0.29 |
| fog-observatory-editorial | 19.25 | 13.93 | 0.24 | 0.10 | 0.36 | 0.18 |
| parallax-atrium-marketing | 17.66 | 12.84 | 0.14 | 0.06 | 0.72 | 0.43 |
| mercury-atelier-editorial | 15.33 | 10.18 | 0.19 | 0.03 | 0.85 | 0.17 |
| mercury-atelier-marketing | 14.62 | 12.85 | 0.15 | 0.06 | 0.84 | 0.21 |
| chrome-foundry-marketing | 9.36 | 8.20 | 0.02 | 0.03 | 0.89 | 0.13 |
| chrome-foundry-editorial | 9.93 | **11.56** | 0.02 | 0.10 | 0.84 | 0.17 |

`parallax-atrium-editorial` is the plate both reviewers named as the single loudest off-palette
element on the board — "a saturated acid-lime and yellow fluted panel ... appears nowhere else in the
navy-and-cyan palette". 89% of its pixels were foreign; 6% remain.

The luminance column is the other half of the complaint and it is uniform: plates went from a mean of
0.75 on pages whose ground is 0.02–0.06 — the "near-white slab pasted onto a black page" — to 0.25.

**The one cell that moves the wrong way, and why.** `chrome-foundry-editorial` rises 9.93 → 11.56.
This is a known bias of the metric, not a regression: it measures distance to five *anchor points*,
not to the gamut those anchors span, so a legitimate gradient between two palette colours reads as
foreign. chrome-foundry's rendered palette is a saturated orange accent (`#ff8c3a`) over near-black,
and the mid-tones between them are far from all five anchors. Its luminance tells the real story:
0.84 → 0.17. A hull-distance metric would remove this artefact; it is the right form for the gate.

**Verdict: the register-palette fix does what it was built to do**, on a measure that is repeatable,
free, and needs no reviewer.

## Two bugs found while building the arm

### 1. A brief can ask for photography from a register that structurally forbids it

`mercury-atelier` and `chrome-foundry` do not admit `photographic` media. `chrome-foundry-editorial`'s
brief asks for "a reading-room photo series". The author's only legal move was abstract plates, and
all four of that cell's r7b labels failed it for exactly that — "the publication about a library
contains no library imagery at all".

`auditBriefRegisterFit` exists to refuse this pairing at dump time. It returns **0 findings**, because
its detector is `/\bphotograph\w*|\bphotography\b|\bphoto archive\b|\bfilm stills?\b/i` — a list of
the literal phrases one earlier board happened to surface. "photo series" matches none of them.

The fix is to admit the bare noun (`\bphotos?\b`). Checked against all eight briefs: it newly catches
`chrome-foundry-editorial`, and the two other briefs it newly matches — "archival photo feature",
"documentary photo sequence" — sit on registers that allow photography, so there are no false
positives on this board.

### 2. Author-set `fit:"contain"` letterboxes assets that should never be contained

Every letterbox complaint on the r7b board maps to a binding whose author set `fit:"contain"`, and no
complaint lands on one that set `cover`:

- 8 of 16 bindings set `contain`; parallax-atrium set `cover` throughout and drew zero letterbox
  complaints across four labels.
- `mercury-atelier-editorial` is the natural experiment: `gallery_field_01` is `cover`,
  `gallery_field_02` is `contain`, and both reviewers independently reported that asymmetry —
  "the left image fills its box edge to edge while the right image sits inset inside a visible black
  matte".

`assetIntrinsicFit` (shipped in `f253e89`) already knows a lumen plate and a photograph are
continuous fields that must be covered — but it is skipped by construction whenever the author sets a
fit (`renderer-preact.ts:240`), and the doc comment says so deliberately: "an explicit author fit
outranks all of it". The author, however, is blind: it cannot see the frame's proportion against the
asset's, so `contain` is a guess that puts dead bars inside a framed slot.

This is the shape the engine already prefers elsewhere — refuse structurally rather than hope the
author chooses right. `fit:"contain"` on an asset whose intrinsic fit is `cover` has no legitimate
use; it should be refused with a diagnostic naming the asset, or accepted only when the asset carries
its own bounds (diagram, data, typographic).

## Artefacts

- `output/v7-subagent-authoring-r6docs-palette-arm/` — arm PAL, documents verified byte-identical
- `output/scratch/r7c-build-palette-arm.ts` — arm builder (photography carried, ids asserted stable)
- `output/scratch/r7c-palette-coherence.ts` — the measurement
- `output/scratch/r7c-palette-probe.ts` — token vs rendered palette per register

A note on the measurement's own correctness: the photograph control initially read 11.66 vs 15.72
across arms, which is impossible — the bytes are identical and the page palette does not differ. The
cause was lazy images sampling as transparent black, which scores a *perfect* palette match against a
near-black page and would have flattered whichever arm had more of them. Decoding each source through
a detached `Image` fixed it, and the control now reads exactly 18.14 in both arms. The number to trust
is the second one.

---

# SHIPPED (appended after the fixes; nothing above was altered)

Three changes, all verified, suites green: tsc clean · **335** node (+8) · **824** browser (+1) ·
96/96 sweep clean.

## 1. The audit now recognises the bare noun

`brief-audit.ts` — detector widened from a list of literal phrases to `\bphotos?\b`. Re-checked
against all eight r6 briefs: chrome-foundry-editorial is now correctly refused; the two other newly
matched briefs sit on registers that allow photography, so no false positives. Test pins the
"reading-room photo series" case and a brief with no pictorial commitment.

## 2. The letterbox was mine, not the author's

Measured before writing anything. Every barred frame was pinned at exactly **700px = 70vh**, and its
real ratio had drifted to ~1.97-2.01 while its own `data-asa-media-ratio` attribute said 1.778:
`max-height:70vh` clamped the height while `width:100%` held, silently discarding the aspect-ratio
the rule had just declared. `object-fit:contain` then paid the difference.

The cap now bounds **width** instead — `width:min(100%,calc(70vh * var(--asa-v7-media-ratio)))` — so
the box holds the picture's shape at every size and the cap costs a narrower frame rather than dead
bars. Re-measured on the same eight pages:

| node | bars before | bars after |
|---|---|---|
| chrome-foundry-editorial / figure_pour_plate | 160px | **0** |
| chrome-foundry-editorial / figure_pour_field | 83px | **0** |
| fog-observatory-marketing / hero_main | 70px | **0** |
| chrome-foundry-marketing / hero_main | 69px | **0** |
| parallax-atrium-marketing / hero_main | frame 1.989 vs asset 1.778 (cropping) | **1.778, exact** |

The author's explicit `fit` still outranks the asset's, as documented — it simply no longer has bars
to expose. Residual: mercury's two gallery frames render at 1.600 against a 1.556 asset (9px), which
is grid stretch inside the gallery, not the cap. Left alone deliberately rather than risk gallery
layout across 96 registers.

## 3. The fix now has a gate

`palette-coherence.ts` + `auditLumenPlatePalette`, refusing at dump time — before any author sees the
catalog — beside the existing unsatisfiable-cell refusal.

**The metric measures distance to the palette's 1-skeleton, not to its inks.** A shader shades and
mixes; a smooth blend from ground to accent is what a plate in the page's palette should look like.
The anchor form called those mid-tones foreign, which is exactly why r7c's first pass showed
chrome-foundry-editorial *rising* — a saturated orange accent over near-black puts every mid-tone far
from both. Under the shipped segment form that cell reads 4.78 → 2.01, an improvement, and the
artefact is gone. A unit test pins the distinction directly.

Re-measured with the shipped metric:

| | BASE (token palette) | PAL (rendered palette) |
|---|---|---|
| mean distance | min 2.76 · p50 **9.27** · max **76.63** | min 0.91 · p50 1.18 · max **3.19** |
| foreign share | p50 0.07 · max 0.87 | **0.00 on all thirteen plates** |
| photographs (control) | 10.48 | 10.48 |

Limits calibrated from that, not chosen: `meanDistance > 6` (≈2× the worst passing plate, well under
BASE's median) or `foreignShare > 0.25`. Photography is never judged — a stock photograph has no
obligation to sit in the page's palette, and only a plate generated *from* the palette can be held to
it.

**End-to-end verification: the gate refuses 8/8 r6 cells (21 of 24 plates individually, worst 76.3)
and 0/8 re-cut cells.** It would have caught r6 before a single page was authored.

## Still open

- The two causes no fix here touches: a plate standing in for a photo series the register cannot
  bind (now refused upstream by fix 1, which is the honest place), and an off-brief stock photograph
  (fog-observatory's paper diary for a desk-booking tool) — a query-relevance problem, not a rendering one.
- A reviewer round is now worth running and is better targeted than it would have been before: the
  three defects that dominated r7b are addressed at their source, so what remains should surface
  whatever is actually next.
