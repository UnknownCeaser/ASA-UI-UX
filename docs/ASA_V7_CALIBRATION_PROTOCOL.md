# ASA v7 judged calibration protocol

## Calibration-instrument authority (2026-07-21)

The browser calibration instrument is now `glyph-bounds-v2`. In addition to literal glyph intersections,
clipping, viewport/component escape, painted-element occlusion, and ornament crossings, it measures the
remaining ink clearance between text in separate direct branches of declared grid and flex layouts. A
`glyph-layout-clearance` finding is raised when a declared row or column gap is visually consumed below a
bounded 4–8px minimum. Findings are deduplicated by layout-branch pair and axis.

This change invalidates the *clearance-clean* claim of packets captured with `glyph-bounds-v1`; it does not
invalidate their pixels, human judgements, or other recorded mechanical evidence. The V2 audit turns the
reviewed Riso Print Restrained editorial collision into a deterministic negative control and exposes four
additional affected layout branches across Data Essay Motion editorial and Scrollytelling Essay editorial.
The remaining 60-register marketing/editorial viewport matrix is clear.

Do not launch another paid or human distinctiveness round until all V2 findings are repaired and a new
provider-free packet reports zero findings under `glyph-bounds-v2`. Changed screenshots require fresh
digest-bound labels; unchanged evidence may only be carried forward under the existing exact-digest rules.

That mechanical condition is now satisfied. `output/asa-v7-fifteen-family-geometry-validation-v2`
passes 120 documents and 360 captures across all 15 families with zero V2 glyph or alignment findings.
The bounded review packet at `output/v7-calibration-instrument-v2-repair-v1` carries forward 38/48 exact
rubric-v3 labels and requires ten fresh independent labels over five changed pages before the next
distinctiveness round may begin. This restores mechanical authority; it does not pre-approve the changed
visual evidence.

The subsequent review found no consensus mechanical defect, but identified one concrete wide Data Essay
utilization failure and residual genericity in both Scrollytelling pages and three Neubrutalism Pop pages.
`output/v7-composition-repair-v2` is the bounded response: 24 documents, 72 viewport captures, zero V2
glyph/alignment findings, and zero external API calls. Exact-digest carry-forward preserves 36/48 labels;
only the six changed pages require twelve fresh decisions. Aggregate acceptance remains fail-closed until
both reviewer boards are complete and analyzed.

Those boards are now complete. All three family aggregates pass, with no analyzer-classified consensus
mechanical defect. Both reviewers nevertheless reject Toybox Rounded marketing because its responsive
source order places the gallery before the hero and CTA. Treat the packet's aggregate pass as family-level
authority only: Toybox marketing remains a page-level release exception pending a bounded order repair and
two fresh exact-digest labels. The other five fresh composition decisions are closed.

The Toybox exception is closed in `output/v7-composition-repair-v3`. The governed blueprint now places
Hero before Gallery in source order while its wide grid preserves the reviewed object tray. The packet
reports zero mechanical findings, carries 46/48 exact-digest labels, and contains two fresh independent
release-worthy Toybox decisions with no defects. Its 48/48 analysis passes all three family aggregates;
there is no remaining page-level exception in this bounded three-family board.

## Status

The source-controlled corpus remains 12 prompts × 3 archetypes × 2 repeats = 72 required
agent-authored runs. Five immutable six-run Grok canaries were executed on the
`developer-observability` case on 2026-07-13. None satisfied the pre-registered clean-canary rule, so
the full launch remains blocked and every policy threshold remains unchanged.

| Batch | Accepted judged runs | Rejected | Operational failures | Spend | Median latency |
| --- | ---: | ---: | ---: | ---: | ---: |
| v1 | 0/4 | 4 | 2 | `$1.080946` | ~238 s |
| v2 | 2/6 | 4 | 0 | `$1.132900` | ~217 s |
| v3 | 4/5 | 1 | 1 | `$0.655224` | ~114 s |
| v4 | 4/6 | 2 | 0 | `$1.033358` | ~216 s |
| v5 | 3/5 | 2 | 1 | `$0.814138` | ~190 s |

Cumulative paid spend is `$4.716566` against the user-approved `$20` ceiling. No further paid run is
authorized by this packet.

The evidence has narrowed the remaining risk:

- Swiss passed every judged v3/v4 run and the judged v5 run after its fracture, metric-cell, and
  responsive-composition corrections.
- Art Deco passed both v4 runs and one v5 run. The other v5 run passed verifier, signature, and
  structural distance, but was rejected at genericity 34.
- Brutalist remained unstable: v3 passed 1/2, v4 passed 0/2, and v5 passed 1/2. Its rejected v5 run
  passed verifier, signature, and structural distance but scored genericity 32.
- Every judged authored candidate in v4/v5 passed the 0.20 mechanical distance floor. The remaining
  rejection signal is subjective genericity, which is why independent human labels are required.
- Grok still occasionally returns an empty `stop:error` response. The adapter now retries that exact
  transport class twice and never retries ordinary missing-tool output, but v5 still observed one
  zero-cost exhausted failure.
- Repair-heavy cells remain too slow: v4 reached 315 seconds and v5 reached 292 seconds.

The next decision is human adjudication, not threshold tuning or another paid canary. The full 72-run
batch must not start until the blinded v5 review is complete and the model/human disagreement is
understood.

## Completed human adjudication

Reviewer A completed all 12 V5 controls and 5 current V7 artifacts. Reviewer B independently
completed the same 5 V7 artifacts. Both reviewers rejected all five V7 artifacts as not
release-worthy:

- overlapping items: 5;
- observed release decision agreement: `1.0`;
- Cohen's kappa: `1.0`;
- disputed items: 0;
- model true accepts: 0;
- model false accepts: 3;
- model true rejects: 2;
- model false rejects: 0;
- false-accept rate: `0.60`;
- accepted-design precision in this canary: `0`.

Reviewer A accepted 9 of 12 V5 controls but 0 of 5 V7 artifacts. Mean primary-review scores were:

| Source | Archetype fidelity | Signature legibility | Generic/template likeness | Hierarchy/usability | Responsive coherence |
| --- | ---: | ---: | ---: | ---: | ---: |
| V5 controls | 4.17 | 4.17 | 1.50 | 4.17 | 4.33 |
| V7 current | 4.20 | 4.20 | 3.20 | 3.60 | 3.20 |

Generic/template likeness uses `1 = distinctive`, `5 = generic`. The human result therefore does not
say that V7 failed to express the named archetypes. Fidelity and signature scores matched the V5
panel. It says the output remained an under-authored skeleton: reviewers repeatedly cited bare
canvases, missing imagery or graphics, missing motion, insufficient finish, and repeated layouts.
No reviewer marked a broken-layout or implementation defect; the release failures were product-level
visual completeness failures.

This exposes a gate omission. The current model judge can accept recognizable, structurally distinct
archetypes that humans still consider too bare to ship. The next architecture slice must add a
first-class visual-completeness concern—meaningful media/graphic participation, motion where the
archetype calls for it, within-archetype composition variation, and finish—before another canary.

## Frozen inputs

The current runtime study packet is under `output/calibration/asa-v7-calibration-v5-canary/` and
contains:

- `manifest.json` — repository/tree, corpus, catalog, policy, model, control, and budget provenance;
- `spend-ledger.json` — resumable per-run metered spend;
- `canary-report.json` — descriptive automated report;
- `model-decisions.json` — kept away from human-review API responses;
- `controls/` — a deterministic 12-item diversity panel copied from `ASA_V5_Outputs`;
- `v7/` — blinded review copies of the five immutable current-code canary artifacts and captures;
- `assignments/` and `labels/` — reviewer-specific mappings and local labels.

The V5 panel is an unpaired historical reference panel. It is not presented as a same-prompt causal
A/B comparison because the historical prompts do not match the V7 corpus.

## Commands

Prepare or deliberately re-freeze a new study only before paid runs begin:

```sh
npm run v7:study -- prepare \
  --batch=asa-v7-calibration-v5-canary \
  --max-cost-usd=16.09 \
  --reserve-per-run-usd=2
```

Refresh review artifacts and create blinded assignments:

```sh
npm run v7:study -- refresh \
  --batch=asa-v7-calibration-v5-canary \
  --tenant=calibration_v5

npm run v7:study -- assign \
  --batch=asa-v7-calibration-v5-canary \
  --reviewer=reviewer-a \
  --overlap-reviewer=reviewer-b
```

Run the localhost-only reviewer. Replace the pseudonym with the reviewer identifier supplied for the
study:

```sh
npm run v7:review -- \
  --batch=asa-v7-calibration-v5-canary \
  --reviewer=reviewer-a \
  --port=4317
```

The reviewer API exposes blind IDs, the brief, target archetype, and visual evidence. It does not
expose source generation, internal item IDs, model scores, model decisions, or repair history.

After labels are collected:

```sh
npm run v7:study -- analyze --batch=asa-v7-calibration-v5-canary
```

The analysis refuses labels that do not belong to a reviewer assignment, rejects duplicate reviewer
labels, leaves tied human votes disputed, and reports model/human confusion plus reviewer agreement.

## Resume rule

Do not weaken policy thresholds to make the model pass. The two blinded reviews are complete and
unanimous. Before the next canary:

1. add a governed visual-completeness score and threshold so bare but archetypally recognizable pages
   cannot pass;
2. make meaningful imagery, illustration, data graphics, or an explicitly justified no-media
   composition part of the authored PageDocument contract;
3. add governed motion participation for archetypes whose Markdown guidance depends on movement or
   processional continuity, while preserving reduced-motion behavior;
4. add more than one materially different composition fingerprint per archetype and reject repeated
   same-layout siblings;
5. calibrate the revised visual judge against these human labels and a second approved VLM;
6. add a bounded per-cell latency policy before any larger paid batch.

After those decisions, freeze a new batch ID and require a successful six-run canary before launching
the remaining corpus. Early stopping may reject a batch; it may never grant early success.

## V5 stopped-batch ruling (2026-07-15)

`asa-v7-register-calibration-v5` is permanently classified as `stopped-early-failed`. Its eight valid
judgments are retained as negative regression evidence for Basel Severe and Zurich Constructive; the two
operational failures remain failures rather than inferred labels. The panel must not be padded, imputed,
or treated as a partially passing calibration.

The artifacts were produced before each register owned an independent signature contract. They may guide
implementation, but their judgments cannot be attached to new captures after the contract and layout
repairs. A future paid run, if separately authorized, must use a new batch ID and begin with a fresh local
smoke plus a bounded canary. Rejected and failed V5 artifacts are ineligible for harvest promotion.

## Historical evidence reuse

Run `npm run v7:history` to rebuild the content-addressed historical evidence index without provider,
browser, database, or object-store calls. The index is descriptive and assigns one of five authority
classes:

- `human-gold`: a human judgment tied to an exact archived visual digest;
- `mechanical-regression`: a deterministic clipping, collision, overflow, or geometry failure;
- `judge-only`: model visual evidence without a matching independent human decision;
- `operational-only`: provider, credit, transport, or authoring-budget evidence;
- `quarantined-positive`: a historically model-accepted artifact eligible only for inspection and fresh
  qualification.

Carry-forward labels count once per visual digest and reviewer judgment. A second reviewer is independent;
a copied label is not. Historical human labels remain authoritative only for their exact archived pixels,
and no historical class grants current release or harvest-promotion authority. Model scores may be grouped
only when provider, model, rubric, prompt digest, and code/evidence identity match; otherwise they remain
separate descriptive series.

## Current-code register canary ruling (2026-07-15)

`v7-register-canary-v5-measure-repair-v4` is the accepted local register canary. It passed the
provider-free 24-page/72-capture mechanical gate with zero API calls. Exact-digest carry-forward retained
46 prior labels, and both independent reviewers supplied a fresh rubric-v2 judgment for the structurally
repaired `zurich-constructive-editorial` page, completing 48/48 decisions.

The unchanged archetype-average policy passes all families: Art Deco Luxe `100%`, Brutalist Maximalist
`100%`, and Swiss Modernist `93.75%` release-worthy. Both reviewers confirm that the formerly truncated
caption is now complete at narrow, medium, and wide widths. One reviewer rejects the page because the
DOM-present `Edition 01` folio is absent in the 1440px capture; the other accepts it. The disagreement is
retained as exact-digest measure-phase debt rather than being imputed or discarded.

This ruling supports the fail-closed `shadow + measure` rollout and does not authorize `active` promotion.
The prior paid V5 batch remains `stopped-early-failed`; this passing local canary does not repair, complete,
or retrospectively relabel it.

## Agentic authorship qualification (2026-07-15)

An audit of the register-calibration artifacts found that the existing paid 72-cell attempts cannot prove
agentic authorship. The V3 archive contains 57 persisted artifacts and the V5 archive contains 8; every
persisted artifact reports zero authoring tool calls. Those pixels remain valid renderer, register-fidelity,
mechanical, and judge-behavior evidence, but they are deterministic seed controls—not evidence of author
quality, tool effectiveness, or model-produced variation.

The authoring boundary now emits immutable evidence with:

- initial, post-style-commit baseline, and final PageDocument digests;
- accepted operation totals split across style, content, structure, component, and asset categories;
- the accepted style-commit sequence;
- `seed-retained`, `agent-authored`, or `failed` classification;
- machine-checkable prompt requirements, including which were absent from the seed and added by the author.

Controlled calibration runs fail before browser capture or vision judging unless classification is
`agent-authored` and prompt coverage is complete. A zero-operation result remains valid product behavior,
but it cannot occupy an agent-authored calibration cell.

`npm run v7:authoring-pilot` exercised the durable in-memory tool path over 12 registers × 2 page kinds.
All 24 deterministic fixture-author cells committed style first, made a substantive validated mutation,
added evidence absent from the seed, compiled, and rendered with zero API calls. The report is at
`output/calibration/asa-v7-authoring-pilot-v1/authoring-pilot-report.json`.

This pilot qualifies the instrumentation, not a language model. The next evidence-bearing sequence is:

1. a six-cell real-author/no-vision canary covering all three archetypes and both page kinds;
2. a 24-cell real-author register panel, still without paid visual judging;
3. a six-cell judged canary only if authorship and mechanical gates pass;
4. the 72-cell judged treatment corpus, analyzed separately from deterministic controls.

## Grok 4.5 real-author canary attempt (2026-07-15)

The requested xAI/Grok 4.5 author-only canary was attempted with vision and browser calls disabled. It
did not produce a valid quality sample, so it creates no negative ruling about Grok's design ability.
The attempts instead exposed three adapter defects in sequence:

1. provider `stop:error` messages could fall through as zero-operation authoring;
2. xAI rejected the legacy tuple form in the artistry tool schema;
3. generic `setProps` exposed node IDs and an untyped property bag, causing repeated contract rejection.

The final bounded diagnostic proved that Grok committed `corporate-international` on its first attempt,
then exhausted the six-call cap through rejected generic property edits. Four metered provider turns cost
`$0.044156`; no visual calls were made. An earlier 24-tool diagnostic occurred before failure-path
metering moved into `finally`, so its actual provider spend is unknown and must not be reported as `$0`.

The local repair now uses literal locked-register schemas, node-discriminated partial component prop
schemas, sequential tool execution, forced governed opening tools, explicit provider-error propagation,
and failure-safe metering. The complete V7 suite passes 114 tests and TypeScript is clean. No further
provider call is authorized by this attempt until the unknown spend is reconciled or the user supplies a
new ceiling. Exact attempt details are retained in
`output/calibration/asa-v7-grok45-authoring-canary-attempt-summary.json`.

### Repaired canary result

After the user supplied a new `$4` ceiling, V5 established the remaining operational defect: four of six
cells passed, while the two longest editorial sessions crossed the eight-tool cap after otherwise valid
content work. V5 cost `$0.560282` and made no browser or vision calls.

The artistry tool boundary was then constrained to the exact register/page signature move and existing
document evidence-node IDs, eliminating invented signature retries. The uniform authoring allowance was
raised to ten tool calls and verified locally before a fresh immutable V6 batch.

V6 passed all six canonical archetype/page-kind cells for `$0.486980`:

- every cell is classified `agent-authored`;
- every cell has complete prompt-requirement coverage;
- every cell has five to seven substantive accepted operations;
- all documents compile and render;
- browser calls: `0`; vision calls: `0`.

V5 and V6 used `$1.047262` of the new `$4` authorization. The authoritative report is
`output/calibration/asa-v7-grok45-authoring-canary-v6/authoring-canary-report.json`. This passes the
real-author/no-vision canary gate; it does not provide visual-quality evidence. The next evidence-bearing
step is the 24-cell real-author register panel without paid visual judging.

## Grok 4.5 real-author register panel (2026-07-15)

The 12-register × 2-page-kind authoring panel passed all 24 cells under a `$2.75` immutable ledger
ceiling. Total spend was `$2.545202`, including `$0.484606` consumed by five failed first attempts. Those
failures were operational—two provider connection errors and three tool-budget overruns—and all five
cells passed on one controlled retry. The final accepted cells cost `$2.060596`.

Every accepted panel cell:

- is classified `agent-authored`;
- has complete explicit prompt-requirement coverage;
- records five to eight substantive accepted operations;
- carries the exact governed register/page signature;
- compiles and renders with a unique composition fingerprint.

The exact authored documents then passed a provider-free offline Chromium smoke: 24 documents × narrow,
medium, and wide viewports produced 72 accepted captures with reduced motion enabled and external network
access blocked. The smoke checks critical overflow/clipping, text contrast, display and component-copy
collisions, artistry evidence-node visibility, page errors, and network isolation.

Authoritative evidence:

- `output/calibration/asa-v7-grok45-authoring-panel-v1/authoring-canary-report.json`
- `output/calibration/asa-v7-grok45-authoring-panel-v1/authoring-spend-ledger.json`
- `output/calibration/asa-v7-grok45-authoring-panel-v1/mechanical-smoke/mechanical-smoke-report.json`

Browser calls were local and provider-free; vision calls were `0`. This passes the full real-author panel
and mechanical gate. It does not constitute a visual-quality judgement. The next evidence-bearing step is
a six-cell vision-judged canary over agent-authored outputs before any 72-cell treatment run.

## Agent-authored human canary (2026-07-16)

The first six-cell human canary isolated one release blocker in `swiss-gone-feral/marketing`: both
reviewers independently found that the oversized `TRACE` metric clipped and collided with its caption at
all three viewports. The failure also exposed a mechanical-smoke blind spot because metric values and
captions were not part of the critical-text selector.

The renderer now gives that register a bounded responsive metric track, and the offline smoke treats
metric values and captions as critical clipping evidence. Three explicit 390/768/1440 browser regressions
were added. The repaired artifact passed the exact offline capture path; the full V7 unit suite passed
114/114 and the complete browser suite passed 52/52.

The V2 packet carried forward ten rubric-v2 labels only where ordered visual digests remained identical.
Both reviewers reassessed the changed page and marked it release-worthy with no defects. The completed
human gate passes every archetype:

- Art Deco Luxe: 100% release-worthy; fidelity 5.0; signature 4.75; hierarchy 4.0; responsive 4.5; genericity 2.0.
- Brutalist Maximalist: 100% release-worthy; fidelity 5.0; signature 4.5; hierarchy 4.0; responsive 4.25; genericity 2.0.
- Swiss Modernist: 100% release-worthy; fidelity 5.0; signature 4.0; hierarchy 5.0; responsive 4.5; genericity 2.0.

Authoritative human analysis:
`output/calibration/asa-v7-agentic-visual-canary-v2/human-analysis.json`.
No paid API or vision calls were made. The next gate remains a six-cell vision-judge comparison using the
V2 captures.

## Grok 4.5 six-cell vision canary (2026-07-16)

The exact 18 V2 captures were judged by the configured xAI/Grok 4.5 vision route after their mechanical
gate and 12 independent human labels were complete. The resumable harness verified every visual digest,
compared only like-for-like page kinds across the three archetypes, required priced structured evidence,
and enforced a `$2` ceiling with a `$0.30` pre-call reserve. All six calls completed without an
operational failure for `$0.054588` total.

The judge did not calibrate to the human release decision:

- humans accepted 6/6 cells; Grok accepted 0/6;
- release-decision agreement was 0%;
- Grok's mean verifier/signature/genericity scores were `79.67 / 72.67 / 38.00`;
- 4/6 cells passed the verifier threshold, 1/6 passed signature legibility, and 0/6 passed the
  genericity maximum;
- the 17 findings comprised six responsive, six signature, three composition, and two genericity
  findings; two were major and fifteen minor.

The human packet uses rubric v2 and the production Phase 3 model adapter records rubric v1. Consequently,
release-decision agreement is the primary calibration signal. The report's 1–5 human score normalization
is a descriptive crosswalk, not evidence that the two score scales are interchangeable.

The model repeatedly penalized responsive recomposition—especially stacked narrow layouts—as loss of
the wide-screen signature, while the reviewers treated the same bounded reflow as coherent and
release-worthy. This is useful judge-behavior evidence, not authority to reject the accepted V2 pages or
change source-controlled thresholds. Grok 4.5 remains shadow-only at the current rubric. Do not start the
72-cell paid treatment corpus until the disagreement is adjudicated against human-labeled positive and
negative examples.

Authoritative evidence:

- `output/calibration/asa-v7-agentic-visual-canary-v2/vision-judge-grok45-v1/vision-judge-report.json`
- `output/calibration/asa-v7-agentic-visual-canary-v2/vision-judge-grok45-v1/vision-spend-ledger.json`

## Rubric-v2 adjudication panel (2026-07-16)

The model contract was aligned locally with the human rubric without changing the Phase 3 policy
thresholds. Rubric v2 adds hierarchy/usability, responsive coherence, and a release recommendation. The
recommendation is calibration evidence only; publication continues to use source-controlled gates.

The provider-free fixture builder validates exact PNG digests and independent rubric-v2 consensus. Its
current panel contains six positive V2 pages and four rejected controls. The old Grok rubric-v1 replay
remains ineligible: it covers only the positives, rejects all six, and has the wrong rubric version.

Promotion criteria for a new judge canary are:

- at least six positives and three negatives;
- negative coverage across every represented archetype;
- complete rubric-v2 model decisions;
- positive recall ≥75%, negative recall ≥90%, and overall agreement ≥80%;
- false-accept rate ≤10%.

Both blinded reviewers rejected the controlled `gatsby-maximal` heading-clipping specimen for the
intended visible, release-blocking clipping defect while preserving high Art Deco fidelity scores. The
rebuilt ten-fixture panel therefore closes the last negative-archetype coverage gap and reports
`ready-for-rubric-v2-canary`. The provider-free baseline remains intentionally ineligible because its
only model decisions are the incomplete rubric-v1 positive replay; the next evidence-producing step is
a bounded rubric-v2 model run over all ten fixtures. No external API calls were made in this slice.

## Whole-page evidence correction (2026-07-16)

The proposed ten-fixture model run is paused. The previous human visual digests covered three fixed-height
viewport images per page. Although the reviewer UI exposed a scrollable live preview, it neither required
nor recorded below-fold inspection, and the model replay received only those same three images. Existing
labels remain valid for the visible viewport slices but do not establish whole-page release readiness.

Human rubric v3 replaces that evidence boundary. Every new packet must include and content-address:

- narrow, medium, and wide viewport captures;
- one wide full-page capture;
- paired narrow/wide crops for every direct PageDocument node;
- an exact reviewer coverage record proving every required evidence view was opened.

No rubric-v2 label may be carried into rubric v3, and no v3 label may be carried unless the complete
ordered evidence digest is byte-identical. `v7-register-canary-v6-whole-page` passed the expanded local
mechanical gate across all 24 register/page-kind cells with zero external API calls and has no copied
labels. Two fresh independent reviews are required before rebuilding positive judge fixtures or making
any whole-page rollout claim.

The first complete rubric-v3 repair analysis remained fail-closed because Swiss Modernist achieved only
50% release-worthy and 3.375/5 responsive coherence. `v7-register-canary-v6-whole-page-repair-v3`
contains the resulting scoped repairs. Thirty-two labels carry forward by exact ordered visual digest;
the eight changed pages require two fresh human labels each. Model judging and threshold changes remain
paused until this human board passes.

Archetype averaging never overrides consensus mechanical evidence. If both reviewers attach any of
`broken-layout`, `overflow-or-clipping`, `illegible-text`, `broken-or-missing-asset`,
`responsive-collapse`, or `interaction-confusion` to the same page, the register canary is vetoed even
when all archetype means pass. Repair-v3 demonstrated this boundary with both Basel Severe pages;
repair-v4 removes their global spine and requires fresh labels only for changed visual digests.

`v7-register-canary-v6-whole-page-repair-v4` passes this rule and every aggregate threshold. It contains
48/48 rubric-v3 labels, no missing items, and no consensus mechanical defects; all three archetypes are
100% release-worthy. This is the accepted human whole-page baseline for the subsequent 12-register ×
2-page-kind × 3-repeat calibration. Production threshold changes still require the repeated judged
corpus and independent human labels specified above.

## Complete-page agentic calibration pilot (2026-07-17)

The paid 72-cell treatment is stopped early as a budget-feasibility failure. The runner orders Swiss,
Brutalist, and Art Deco marketing/editorial cells before a second register or repeat, sends the model
judge narrow/medium/wide viewports plus the wide full page and targeted evidence crops, and keeps an
append-only `$12` ledger.

Eight of 72 cells produced decision-bearing evidence: six completed; Basel Severe editorial and Zurich
Constructive editorial were correctly rejected by Phase 3 after bounded repair. The 23 total attempts
cost `$2.698838`. Mean decision-bearing cost is `$0.175891`. Completing the remaining 64 cells would
require a mean of at most `$0.145331`, including all future failures.

A transactional `setPropsBatch` tool reduced the normal authoring loop from 12 provider calls to seven;
one clean Zurich Constructive marketing cell completed for `$0.145378`. That result leaves only
no headroom: if every remaining cell exactly matched it, the batch would finish at `$12.003030` before
another failure. This is not a credible operating plan.
The next Zurich editorial cell demonstrated the tail: authoring, two rounds of complete-page judging,
and repair consumed `$0.263518` before the per-call guard correctly refused another request. The batch
therefore cannot support a production-threshold decision and must not be represented as a completed
calibration.

The pilot also exposed and locally repaired generated-copy mechanical gaps in Basel feature rails,
canonical-Swiss metric values, Zurich 768px media headings, and Zurich wide media captions. Bounded xAI
same-session recovery preserves accepted in-memory edits across one transport failure, while fresh-page
opening tools are now distinct from evidence-targeted repair tools.

A single structured multi-candidate visual-judge request was then implemented. It preserves all three
archetype projections, all 18 labeled viewport/full-page/evidence images, independent per-candidate
findings, and the existing Phase 3 thresholds. Provider-free contracts passed and the Grok probe reduced
one repair-path cell from seven visual calls to two. It did not materially reduce image-token spend:
the two calls still cost `$0.110360`; total cell cost was `$0.229358`. The cell returned a valid
rejection after one repair.

The current treatment therefore remains stopped. The technically viable next protocol is a first-pass
generation/judge corpus with zero repair iterations, with repair effectiveness and cost measured in a
separate study. That is a material protocol change and requires an explicit decision before a successor
ledger is created; it must not be mixed silently into this 23-attempt ledger.

Authoritative pilot ledger:
`output/calibration/asa-v7-complete-page-calibration-v1/register-spend-ledger.json`.

Authoritative feasibility decision:
`output/calibration/asa-v7-complete-page-calibration-v1/feasibility-decision.json`.

## Complete-page first-pass successor (2026-07-17)

The explicitly approved successor protocol is complete. It separates first-pass generation quality from
repair effectiveness: every new cell uses `maxArtistryRepairs=0`, one structured multi-candidate visual
judge call, complete-page evidence, and the same mechanical/Phase 3 gates. Six accepted zero-repair pilot
artifacts were carried only after their artistry and capture digests were revalidated. The remaining 66
cells were generated and judged under a fresh tenant and append-only ledger.

All 72 register × page-kind × repeat cells now have decision-bearing evidence. Forty-seven were accepted
and 25 rejected, for 65.3% first-pass acceptance. Marketing is 23/36 and editorial is 24/36. Results are
not stable across repeats: repeat 1 is 19/24, repeat 2 is 18/24, and repeat 3 is 10/24. Archetype results
are Swiss Modernist 9/24, Brutalist Maximalist 22/24, and Art Deco Luxe 16/24. Corporate International,
Contemporary Revival, and Engraved Stationery each accept only 1/6; Terminal, Newsprint,
Swiss-gone-feral, Gatsby Maximal, and Metropolis Noir accept 6/6.

The retired pilot and successor together cost `$11.711084` against the approved `$12` ceiling, leaving
`$0.288916`. Successor spend is `$9.012246`; `$0.656182` of that is attributable to 11 operational
failure attempts. The run also exposed and locally repaired complete-page generated-copy defects in
Newsprint, Corporate International, Terminal, Zurich Constructive, Net-art, and canonical sibling
projections. All 66 successor artifacts and six carried artifacts pass object/digest validation, and
their stored artistry decisions match the ledger.

This is a completed descriptive calibration, not rollout authorization. `ASA_V7_REGISTER_MODE` remains
`canonical`: overall first-pass acceptance is below the planned 75% policy, Swiss and Art Deco are below
75%, and the repeat-3 collapse indicates prompt/case sensitivity. No production threshold may change
until independent human labels are attached and repair effectiveness is measured as a separate paired
study.

Authoritative successor ledger:
`output/calibration/asa-v7-complete-page-first-pass-v1/register-spend-ledger.json`.

Authoritative completion report:
`output/calibration/asa-v7-complete-page-first-pass-v1/completion-report.json`.

## First-pass independent human review (2026-07-17)

Both independent reviewers completed all 72 pages under rubric v3: 144/144 fresh labels have exact
narrow, medium, wide, wide-full-page, and paired narrow/wide top-level-section coverage. The review
board is complete but remains fail-closed. Overall human release-worthiness is 80.56%; 51 cells have
two positive votes, seven have two negative votes, and 14 are disputed. Reviewer release agreement is
80.56% (`κ = 0.3913`).

Brutalist Maximalist passes its archetype averages. Art Deco Luxe misses release-worthiness at 70.83%,
driven by Engraved Stationery at 33.33%. Swiss Modernist reaches 85.42% release-worthiness but misses
signature legibility at 3.9792/5 and genericity at 2.2292/5. The overall board is additionally vetoed
by ten pages with independently confirmed mechanical defects. Overflow or clipping dominates: 32
reviewer mentions across 22 pages, with ten consensus cases. The repeated defects are concentrated in
Engraved Stationery desktop navigation/divider behavior and Net-art floating-window/text collisions;
Corporate International contributes one confirmed wide feature-grid overlap.

The first-pass model is conservative rather than release-safe: relative to two-reviewer consensus, it
has one false accept, 17 false rejects, 12 accepted-but-disputed cells, and two rejected-but-disputed
cells. No model threshold should be loosened before the confirmed mechanical defects are repaired and
the changed evidence is relabeled. The next bounded slice is therefore a deterministic CSS/layout
repair over the repeated defect families, followed by exact-digest label carry-forward for unchanged
pages and fresh review only for changed pages. Repair-effectiveness and model-threshold calibration
remain separate studies.

Authoritative human decision report:
`output/calibration/asa-v7-complete-page-first-pass-v1/human-decision-report.json`.

### Deterministic repair study

Repair-v1 replayed the same 72 immutable compiled documents through bounded renderer and local-asset
repairs. Exact ordered visual digests carried 52 labels across 26 unchanged pages; both reviewers then
completed the 92 fresh labels required by the other 46 pages. Release-worthiness rose from 80.56% to
95.14%. Human consensus moved from 51 accepted / seven rejected / 14 disputed to 65 accepted / zero
rejected / seven disputed. Consensus mechanical vetoes fell from ten to zero. Brutalist Maximalist and
Art Deco Luxe pass every archetype-average gate.

The repair-v1 board remains fail-closed because Swiss Modernist genericity is 2.1875/5 against the
required maximum of 2.0; its other means pass. The seven disputed pages identify bounded residual
mechanics in Gatsby Maximal story underlines, narrow Art Deco story metadata, Zurich Constructive media
cropping, Corporate International narrow label rails, and Engraved Stationery navigation spacing.
Reviewer agreement is 90.28%; Cohen's kappa is not informative here (`-0.05`) because 137 of 144
release decisions are positive and the negative marginal is nearly absent.

Repair-v2 fixes those residual mechanics and strengthens the three weak Swiss composition families
without changing topology, visitor copy, or asset identity: Basel gains a severe serial rail and
cascading article field, Corporate International gains a content-inventory ledger, and Contemporary
Revival gains a staggered editorial module field. Its provider-free replay changes 28 pages and carries
88 labels across the 44 exact-digest matches. Both reviewers completed the remaining 56 fresh labels.
The final board contains 144/144 judgements over complete-page evidence: all 72 pages are consensus
accepted, no page is disputed or consensus-rejected, and no page has a consensus mechanical defect.
All three archetypes pass the approved average policy. Swiss Modernist clears genericity exactly at the
`2.0` ceiling; Art Deco Luxe averages `1.9375` and Brutalist Maximalist `1.6667`.

Repair-v2 is therefore the accepted deterministic full-page human baseline. Three pages contain one
non-consensus, release-worthy defect mention each: Swiss-gone-feral editorial metadata spacing, Gatsby
Maximal wide navigation spacing, and Corporate International narrow footer-link attribution. These are
tracked as bounded cleanup rather than gate failures. The renderer cleanup is protected by Chromium
regressions and does not inherit the repair-v2 labels because its pixels change.

The human baseline authorizes the fail-closed `measure` rollout, not publication. The default
`ASA_V7_REGISTER_MODE` is advanced to `measure`; `REGISTER_MODE_MEASURE` continues to block activation
and publishing. `active` remains an explicit later promotion requiring the governed rendered gate. The
repair lineage makes only 13 human-reviewed cells pixel-identical to the earlier machine evidence; all
13 were accepted by both machine and humans. The other 59 cells changed, including every one of the 25
historical machine rejections, so those outcomes are explicitly incomparable rather than false rejects.
The judge remains shadow evidence: recalibration requires fresh decisions over the repaired positive
captures and controlled-negative complete-page fixtures before it can become release authority.

Authoritative repair-v1 decision report:
`output/calibration/asa-v7-complete-page-first-pass-v1/human-review-v2-repair-v1/human-decision-report.json`.

Repair-v2 audit and review package:
`output/calibration/asa-v7-complete-page-first-pass-v1/human-review-v3-repair-v2/repair-audit.json`.

Authoritative repair-v2 decision report:
`output/calibration/asa-v7-complete-page-first-pass-v1/human-review-v3-repair-v2/human-decision-report.json`.

## Rubric-v4 release-severity anchor (2026-07-24)

The Diorama Aquarium and Steampunk boards exposed a calibration failure distinct from the earlier
score-anchor drift. On both families the two reviewers *agreed on the defects* — each independently
found the same instrument ghost cell, the same museum wide-column collapse, the same invisible closing
control — yet split on whether those defects blocked release. Diorama-Steampunk V1 recorded observed
release agreement `0.31` and Cohen's kappa `-0.05` while defect detection converged. The variance was
not perceptual; `releaseWorthy` simply had no operational definition, so it absorbed each reviewer's
private strictness. A boolean with no severity rule cannot carry release authority, and any release
rate computed from it is only comparable to another rate scored by the same reviewer.

Rubric-v4 keeps the six rubric-v3 scored fields and their anchors unchanged. It adds one rule that binds
the recorded `defects[]` to the release decision, so both reviewers apply the same threshold:

A page is **not release-worthy** when it carries at least one **blocking** defect. A defect is blocking
when it does any of:

1. makes visitor-facing text unreadable or effectively invisible (illegible contrast, occlusion, or
   clipping that removes words);
2. breaks or hard-collapses the layout (phantom/painted empty cells, container overflow that severs
   content, a responsive collapse that destroys the composition rather than recomposing it);
3. makes an interactive control non-functional in appearance (no visible chrome, a target that reads as
   plain text, a control overlapped past use).

Mapping onto the server defect enum: `illegible-text`, `broken-layout`, `overflow-or-clipping`,
`responsive-collapse`, and `interaction-confusion` are **blocking by default**. `generic-composition`,
`weak-hierarchy`, and `archetype-mismatch` are **distinctiveness** findings — they lower the relevant
rubric score and can fail the fidelity/signature/genericity aggregates, but do not by themselves flip
the release boolean. `broken-or-missing-asset` is **never** blocking under the standing missing-imagery
directive: absent illustration/photography is expected in the provider-free corpus and must not be filed
against this family of families at all.

Purely cosmetic issues that impair neither reading nor use — minor dead whitespace, a slightly oversized
box, a hairline misalignment within tolerance — must still be recorded in `defects[]` for the repair log
but do **not** block release. The reviewer records the defect and marks the page release-worthy; the
distinction between "recorded" and "blocking" is the whole point of the anchor.

A reviewer who believes a non-blocking-class defect is nonetheless severe enough to block (or a
blocking-class defect is cosmetic in context) must say so explicitly in the rationale. The default
mapping stands unless the rationale argues the exception; a bare boolean that contradicts the mapping is
treated as an anchor miss, not a signal.

Rollout is non-breaking. Saved labels remain `rubricVersion: 3`; this anchor does not restate their
scores and does not invalidate any board. Rubric-v4 governs the interpretation of the release boolean on
**new** boards from this date, and a future `rubricVersion: 4` code bump — with its own carry-forward
invalidation — is required before the server enforces the mapping mechanically. Until then the anchor is
carried in the reviewer brief and adjudicated by hand. Kappa on the release decision is not a meaningful
instrument reading until a board has been scored under this anchor; the Diorama-Steampunk `-0.05` is
recorded as the motivating negative control, not as reviewer unreliability.
