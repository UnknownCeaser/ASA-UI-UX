# Round 11 — does the page now build what the brief promised? (pre-registered)

Written before any page is rendered and before any reviewer sees anything. Not revisable once
results exist.

## The question

Round 10 left one defect standing, and both reviewers reached it independently and unprompted: pages
**name** a deliverable instead of building it. Reviewer B on Meridian Transit — "there is still no
route map, no line diagram, no live-status indicator, and no ticket/fare table anywhere on the page".
Reviewer A on Common Hours — the edition's contents "described entirely in the abstract … without
ever stating a single" figure. It was the largest tag on both boards (`weak-hierarchy`, 6/14 and
5/14) and identical across them by construction, because nothing shipped since r8 touched its cause.

This round asks whether the slate below moved it.

## What shipped, and the one thing worth knowing before reading any result

Seven changes, in the order they had to land:

1. Retrieval surfaces every component the page is built from, carrying propsSchema, variants and an
   example. Previously a `pattern` component no section role named scored exactly 10 and the
   `score <= 10` cut dropped it.
2. The authoring prompt says a seeded evidence node is a placeholder holding an index of the brief,
   not data.
3. A governed `Diagram` component, so a spatial promise has an honest destination. Never seeded.
4. `briefDeliverables` — a pure lexicon that appends a section for what the brief promises to show.
5. The seeded spine unions in a component that can hold each promise, additively.
6. `kind: "artifact"` obligations, which a literal cannot pay: the covering node must render evidence
   and carry a real payload.
7. The deliverable audit rides the replay loop's rejection channel, the only thing authors read
   between attempts.

**The disclosure that most changes how a result should be read:** the missing component was often
already on the page. `chrome-foundry-editorial` shipped a `DataLedger` on r10 reading `01 |
Public-library essays. / 02 | A lending-data study of one year of borrowing.` — the engine's own
scaffold, filled from the brief's noun phrases. 58 of 96 marketing blueprints and 47 of 96 editorial
ones already carried a data component. So this was never mainly a missing-vocabulary problem, and a
reader who assumes step 5 did the work will credit the wrong change.

## Design — paired, within-reviewer, within-brief

One batch of **14 items**: the same 7 briefs authored under r10 and under r11, interleaved with fresh
blind ids. Two reviewers score all 14 on the standing rubric, told nothing about boards, pairs, or
that any page has a counterpart. Paired within one batch because r7b established that between-batch
comparison cannot see effects this size.

**On-axis and off-axis, fixed now.** Four cells carry a deliverable under the shipped lexicon:

| cell | promise | which step it tests |
|---|---|---|
| `mercury-atelier-marketing` | routes, live service status | 1, 2, 5, 6, 7 — the only cell testing step 5's splice |
| `fog-observatory-marketing` | floor maps | 1, 2, 6, 7 — spatial, so step 3 (`Diagram`) is the destination |
| `chrome-foundry-editorial` | lending data | 1, 2, 6, 7 — already had a ledger |
| `chrome-foundry-marketing` | service tiers | 1, 2, 6, 7 — already had a ledger |

`parallax-atrium` (both), `mercury-atelier-editorial` and `fog-observatory-editorial` carry none and
are the **within-board control**.

**Amended before any page was rendered — see the amendment log at the foot of this file.** The control
isolates steps 4 and 5 (the classifier, the section, the seed splice) and nothing else. Steps 1, 2, 6
and 7 are global: every cell on the r11 arm gets the widened catalog, the seed-honesty rule, the
artifact-aware tool description, and the deliverable audit. A control cell moving is therefore
evidence about the global steps, not evidence of noise.

## The rule

**Primary — an absolute count of an observable event.**

> Across the 4 on-axis cells on the r11 arm, **0 of 4 may carry a reviewer sentence of the
> specified-but-unbuilt form**, as counted by `tools/r11-unbuilt.py`.

**AND r10's guard, retained verbatim:** `broken-or-missing-asset` and `broken-layout` both stay at
**0 of 14**. r10 failed on exactly this clause while its mechanical numbers were the best of the arc,
and the clause is kept for the same reason it was written.

**Secondary, recorded, non-gating:** paired deltas for archetypeFidelity, signatureLegibility,
genericity, hierarchyUsability, responsiveCoherence; the full defect profile; and whether
`weak-hierarchy` moves.

**Explicitly predicted to be flat:** `archetypeFidelity` and `genericity`. Nothing here targets
either. If they move, the honest reading is noise or an unmodelled cause, not credit for this slate.

**Predicted to move less than the others:** `fog-observatory-marketing`. Its promise is spatial, and
a `Diagram` must be *authored* — geometry cannot be inferred from a brief, so nothing seeds one. That
cell tests whether an author reaches for a new component it has never been given before, which is a
strictly harder ask than filling a ledger that is already on the page. Saying so in advance is what
makes a null there interpretable.

## The instrument was validated before this round existed

A zero from a detector that has never fired means nothing. `tools/r11-unbuilt.py --validate` was run
against r10's stored labels (`docs/calibration/labels/v7-r10-paired/`, committed in `422c9d6`) —
where the defect is known present in both reviewers' own words — **before** any r11 page was
rendered. Result, recorded here so it cannot be re-tuned later:

```
labels: 28
=== specified-but-unbuilt: 6 of 28 labels ===
```

and the cells it cited were exactly `fog-observatory-marketing`, `mercury-atelier-marketing`,
`chrome-foundry-editorial`, `chrome-foundry-marketing` — the same four named on-axis above, arrived
at independently. Every matched sentence is printed in full by the tool, because the regex is my
classification of the reviewers' prose and not theirs.

## What this round cannot establish

- **That the live loop works.** Every page is authored through the replay harness by subagents, which
  never retry and never see a tool result. Step 7's audit rides the rejection channel *between*
  attempts, so a single-pass board tests it weakly at best.
- **That the artifact gate is enforced.** It runs in report mode. Flipping
  `contentObligationGate` to enforce for the artifact rule is deliberately held until this board shows
  whether declining, rather than building, is the dominant response.
- **That the lexicon has adequate recall.** It fires on 4 of 7 briefs by construction. A brief phrased
  outside it is invisible to every step from 4 onward, and this board cannot see that class at all.

## Interventions on the r11 board, disclosed in advance

**None. Nothing was repaired, re-authored, or hand-edited.** Two cells lost operations to the budget
ceiling during replay and are being **reported rather than repaired**, following r10's handling of its
own failing cell.

Replay: 8 of 8 agent-authored, 8 of 8 compiled on the first pass, no repair cycle. 144 operations,
**7 rejected (4.9%)**, every one of them the same cause — `Authoring operation budget of 24 has been
exhausted` — and none a validation failure:

| cell | rejected | lost |
|---|---|---|
| `mercury-atelier-editorial` | 6 | `setStage`, `setPlacement`, 4× `setMarks` |
| `chrome-foundry-editorial` | 1 | `setContentInventory` |

Consequences a reviewer may see, stated before they see them:

- `mercury-atelier-editorial` renders **flatter than authored** — its staged volume and four of its
  section marks never landed. Any remark about that page sitting on one plane is about the budget,
  not about composition.
- `chrome-foundry-editorial` carries its 12-point `DataFigure` and 4×9 ledger on the page, but **no
  content obligations at all**, because the inventory was the last call and the budget was gone.
  The artifacts are visible; nothing binds them. The artifact gate is therefore untested on this
  cell.

**The finding worth keeping.** Building an artifact costs operations that naming one does not. The
24-operation ceiling was calibrated against pages that describe their deliverables, and the two cells
that overran it are the two that built the most. `setPropsBatch` compounds this — each of its updates
counts separately, so a plan of 19 tool calls can be a plan of 24 operations. If r11 shows the slate
works, raising that ceiling is the immediate follow-on; if it shows nothing, budget starvation is a
candidate explanation that has to be ruled out before any other.

Also worth recording: the compiler passed `chrome-foundry-editorial` with zero diagnostics. The
deliverable audit from step 7 is the only instrument that noticed its obligations had vanished, which
is the first evidence that the audit catches something the gates do not.

### Capture: one cell dropped, and five renderer fixes the board forced

**`parallax-atrium-marketing` is excluded from the board — reported, not repaired.** It failed release
capture at narrow:

> surface-contrast for h2 ("Start with one service") reads at 1:1 against its composed surface
> (surface:inverted), under the 3:1 floor

A `surface: inverted` mark composed against the register's own CTA palette and produced invisible
text. Whether the root cause is the cascade (a mark is an explicit authorial override and arguably
should beat a component's register palette) or the authoring choice (inverting a CTA that already
inverts itself via accent colours) is **unresolved and deliberately left so** — it deserves its own
change with its own tests, not a hurried cascade edit to force a board through. It is a **control**
cell, so the primary rule's four on-axis cells are intact. The board is 7 items per arm, not 8.

The harness now captures per-candidate and records failures to `capture-failures.json` rather than
aborting the whole board, which is what makes "report rather than repair" possible at all.

**Five renderer defects were fixed to get the board captured. All five are legibility, none is
quality**, and all are disclosed because they change what a reviewer sees on the r11 arm only (r10's
captures already exist and were not re-rendered):

| fix | the defect |
|---|---|
| `Diagram`: hidden `<ul>` → SVG `<desc>` | my 1px clipped list rendered glyphs outside their own ancestor |
| `TelemetryRail`: container-fit sizing, dropped `overflow-wrap:anywhere` | "Delays" fragmented mid-word — `StatBand` already had this pattern and the rail did not |
| `TelemetryRail`: flex-wrap, shrinkable value | the unit label overlapped the value by 4px |
| `DataLedger`: caption pinned to the scroller | a caption inherits the table's width, not the node's, and ran past the component edge |
| `DataLedger`: stacked reflow below 640px | a 4-column table cannot fit a 390px viewport; it scrolled, and scrolled content renders outside its component |

### The board is 12 items, not the pre-registered 14

Recorded before the tree was built and before any reviewer saw anything. The two arms each lost a
different cell to a capture refusal:

- r10 excluded `parallax-atrium-editorial` (unbound media placeholder, its own disclosed exclusion).
- r11 excludes `parallax-atrium-marketing` (surface-contrast, above).

Only **6 briefs therefore have both arms**, and r10's own rule applies unchanged — *"including it
under one arm only would bias the comparison toward that board having one more page; excluding the
pair keeps every comparison symmetric"*. So both unpaired cells are dropped and the batch is 6 pairs,
12 items.

**The primary rule is unaffected: all four on-axis cells survive the pairing.** Both casualties are
controls, leaving 4 on-axis pairs and 2 control pairs (`mercury-atelier-editorial`,
`fog-observatory-editorial`). The control arm is thinner than intended, which weakens the secondary
reading of global-step effects — not the primary count.

**The finding worth keeping.** These components were never exercised with real content, because until
this slate nothing ever put real content in them. Two-column ledgers of restated brief phrases fit
anywhere; a four-column table of actual fares does not. Every one of these defects was latent in the
engine and only a page that genuinely builds its deliverable could surface them. That is a cost of
this work and also a small vindication of it.

---

# AMENDMENT LOG

Written while the board was being authored, **before any page was rendered, captured, or reviewed**,
and before any result existed. The decision rule above is untouched — these correct two factual errors
in the design description and record one hazard in the board's construction. Recorded rather than
silently fixed, because a pre-registration nobody can catch out is worth nothing.

### 1. The control list was short by one cell

I named three control cells. There are four: `fog-observatory-editorial` (Night Shift) also carries no
deliverable under the shipped lexicon. Classifier output for all eight cells, run before authoring:

| cell | classified |
|---|---|
| `mercury-atelier-marketing` | live-status: "live service status", spatial: "routes" |
| `chrome-foundry-marketing` | tabular: "service tiers" |
| `chrome-foundry-editorial` | metrics: "lending-data" |
| `fog-observatory-marketing` | spatial: "floor maps", tabular: "schedules" |
| `mercury-atelier-editorial` | none |
| `parallax-atrium-marketing` | none |
| `parallax-atrium-editorial` | none |
| `fog-observatory-editorial` | none |

### 2. "If the controls move, the cause is not this slate" was wrong

Only steps 4 and 5 are cell-specific. Steps 1, 2, 6 and 7 reach every cell on the arm, so a control
cell can move *because of this slate* and the original sentence would have led me to read that as
noise — the exact error the README warns about under "do not gate on a measure that cannot see the
change", inverted.

It was already falsified while I was writing this. `parallax-atrium-editorial`, a control, used the
new artifact obligation to **decline** the brief's archival photographs with a reason rather than fake
them with an abstract plate. That is step 6 working on a cell the deliverable mechanism never touched.

### 3. Authoring-environment hazard: shared scratchpad collisions

The eight cells were authored by eight concurrent agents sharing one scratchpad directory. Two
independently reported that sibling agents overwrote their extracted `systemPrompt.md` / `tools.json`
/ `seed.json` mid-read, briefly exposing another cell's content. Both re-extracted under a private
namespace and re-verified against their own `context.json`.

Blinding matters here: each page must be authored from its own brief alone. A mechanical check runs
over every `plan.json` for any of the seven foreign product names (Meridian Transit, Common Field,
Halcyon Audio, Common Hours, Trace North, Harbour Quarterly, Foldspace, Night Shift). **Any cell whose
plan names a foreign product is re-authored in isolation and that fact is recorded here**, rather than
kept and hoped over. Result of the sweep across all eight cells is appended below before review
begins.

**Sweep result — all 8 cells clean, no cell re-authored.** Two independent checks, run before replay:

- *Foreign product names:* zero. Every plan names its own product and none of the other seven.
- *Node-id provenance:* zero orphans. Every `nodeId` / `parentId` / `targetNodeId` a plan references
  exists in that cell's **own** seed document or is created by that plan's own `addNode`. This is the
  sharper of the two checks — an author working from a sibling's seed would reference ids that do not
  exist in its own, and none does.

Five of the eight agents reported the collision independently, in five distinct forms including a
case-insensitive `userTurn.txt` / `userturn.txt` clash. All five detected it, re-extracted under a
private namespace, and re-verified against their own `context.json`. The hazard was real and the
outputs are not contaminated. The harness fix — cell-scoped scratch paths written by the dump phase
rather than chosen by each agent — lands after adjudication, for the same
do-not-change-the-engine-mid-round reason as item 4.

### 4. `Diagram` shipped without mark support — a defect in the arm being measured

Found while authoring, disclosed before any page was rendered. `Diagram` was never added to the
mark-support table in `marks.ts`, so it falls through to the default and supports only `emphasis`:

| component | supported mark axes |
|---|---|
| `DataLedger`, `DataFigure`, `StatBand`, `TelemetryRail`, `Gallery` | edge, surface, seam, emphasis, scroll |
| **`Diagram`** | **emphasis only** |

A `Diagram` is a full-width section-level component exactly like a `DataLedger`, and there is no
reason for it to be treated as inline ink. The `mercury-atelier-marketing` author hit this directly
and confined its marks to the CTA as a result.

**Not fixed before this board runs.** Changing the engine between a round's authoring and replay
phases would mean replaying plans against something other than what their authors were shown, which
is the drift that makes a result uninterpretable. So the r11 arm carries this constraint, and any
reviewer remark about a diagram sitting flat or unbounded on the page should be read against it
rather than as evidence about the deliverable work. The fix lands after adjudication.

### 5. The capture gate is structurally blind to text inside a `Diagram`

Found after the board was captured and **before adjudication**, from a reviewer remark about diagram
labels colliding.

`glyph-bounds.ts:416` classifies `svg` as a replaced element, alongside `img` and `video`. A replaced
element is registered as an opaque painted surface and its contents are never collected as glyphs.
Every other component in the catalog renders its text as HTML, which the gate measures for
overlap, clipping and contrast — so the guarantee "no illegible text ships" has held for all of them.

`Diagram` is the first component to put meaningful text inside an SVG. **Its labels were therefore
subject to no legibility enforcement whatsoever on this board.** The gate refused five other defects
during capture and could not see this class at all.

Consequence for reading the result: any reviewer remark about a diagram's labels overprinting,
colliding, or failing to share a baseline is **a defect of the component I shipped, not evidence about
whether building deliverables helps**. Those two things have to be scored separately, and the
pre-registered primary rule counts sentences about deliverables that are *absent*, not about drawings
that are *badly drawn*. A page that builds its floor plan and draws it illegibly has still built it —
and is still, correctly, not release-worthy.

The fix — collecting SVG `<text>` as glyphs so diagrams are held to the same bar as every other
component — lands after adjudication, with the other deferred items.

---

# RESULT (appended after adjudication; nothing above is to be altered)

24 labels, two blinded reviewers, one batch of 12 paired items (6 briefs × 2 arms).

## Primary — HOLDS

**0 of 8 on-axis labels on the r11 arm cite a specified-but-unbuilt deliverable.** The rule is met
exactly as written.

The detector fired 3 times across the batch and **all three are on the r10 arm**: Meridian Transit's
"two abstract mercury plates" standing in for routes and live status; Common Hours' ledger that
"contains no data whatsoever"; Foldspace's hero showing "a stock photograph of a hand and a wooden
ruler on a paper world atlas" on a page whose claim is real floor maps.

The instrument was validated on r10's stored labels before this board existed (6 of 28), and its
verdict line as shipped is arm-blind — it counts every label in the batch. The pre-registered rule is
scoped to the on-axis cells of the r11 arm, and that scoping is applied here as written, not revised:
the per-arm breakdown is printed above so the reading can be checked rather than trusted.

`weak-hierarchy`, r10's dominant defect, fell **5 → 1**.

## Guard — FAILS. The round is reported as a failure.

The retained clause required `broken-or-missing-asset` and `broken-layout` to stay at zero. They did
not, on either arm, and r11 is far worse:

| tag | r10 | r11 |
|---|---|---|
| `broken-layout` | 4/12 | **10/12** |
| `broken-or-missing-asset` | 3/12 | **8/12** |

Per the clause — *"a rise in either is a real regression and must be reported as one, whatever the
mechanical numbers say"* — this is a failure, and the fact that every measure of the thesis moved the
right way does not change that. It is the same clause that failed r10 while its mechanical numbers
were the best of the arc.

**The cause is mine, not the slate's.** Two defects, both introduced tonight while forcing the board
through capture:

1. **The ledger caption collapses at 390px** — 8 of 8 reports, every one on a cell carrying a
   `DataLedger`, zero on r10. Reviewer B: *"renders the schedule intro one word per line — 'Held /
   bookings / for the / current / week' — a hard break at 390px, while the table rows beneath it use
   full width."* The rows reflow correctly; the caption does not. It is my `position:sticky` +
   `max-width:100cqi` caption rule interacting with my own `table{display:block}` narrow reflow —
   two fixes from tonight, each sound alone, breaking each other.
2. **Diagram and figure labels are illegible** — 8 of 8 reports, zero on r10: a floor plan
   overprinting its own room labels, a route map colliding "11 min" with "Zone A", a twelve-month
   chart whose bars share no baseline so the annotated strongest month renders shortest. This is
   amendment 5: the capture gate cannot see inside an SVG, so these shipped with no legibility
   enforcement at all.

## Secondary — the thesis is supported, and it was not enough

Paired, same reviewer, same brief, 12 pairings:

| measure | delta | split |
|---|---|---|
| signatureLegibility | **+0.917** | 10 better, 0 worse |
| hierarchyUsability | **+0.833** | 7 better, 0 worse |
| genericity (lower better) | **−0.917** | 10 better, 0 worse |
| archetypeFidelity | +0.583 | 6 better, 0 worse |
| responsiveCoherence | **−1.083** | 1 better, 8 worse |
| releaseWorthy | −0.083 | 4/12 → 3/12 |

Four measures moved in one direction with **zero regressions among 12 pairings each** — not churn,
which is how r10's hierarchy movement was correctly dismissed. `responsiveCoherence` moved hard the
other way, in exactly the direction the caption bug predicts.

Reviewer B, unprompted, described the batch as splitting into pages that "actually deliver evidence"
and pages that "wear the costume of evidence while withholding it". That is the distinction this
slate was built to create, arrived at independently by someone who did not know the arms existed.

**And release-worthiness still went down, 4 to 3.** The content got better and the pages got worse,
because I broke the rendering while making the board capturable. That is the honest headline.

## What this round establishes

- Pages now build what their briefs promise. The defect that survived r8 and r10 unchanged is at zero
  on the treated arm, and the dominant tag fell 5 → 1.
- Building deliverables improves signature, hierarchy and genericity together, with no regressions.
- **None of that reaches a reader through a broken layout.** Two rendering defects I introduced in one
  evening cost more than the content work gained.
- The engine's guarantees are narrower than they appear: five latent legibility defects only surfaced
  once pages carried real content, and a sixth class — text inside SVG — has never been guarded at all.

## What it does not establish

The live loop (replay only), the enforced artifact gate (report mode), and the lexicon's recall (4 of
7 briefs by construction) — all as pre-registered. Added by the round itself: nothing here separates
the content slate from the rendering regression, because they shipped together. **r12 should re-run
this board with the two rendering defects fixed and nothing else changed.** If release-worthiness
does not move then, the thesis is wrong; if it does, this round measured the cost of my own haste.
