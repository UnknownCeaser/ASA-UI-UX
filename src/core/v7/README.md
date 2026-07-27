# ASA v7 core

The v7 source of truth is a validated `PageDocument`. The dependency direction is:

```text
contracts/schemas -> intent + catalog + profiles -> artistry gate -> retrieval -> authoring operations/session
                                                                    -> compiler -> SSR renderer -> hydration runtime
                                                                              -> visual candidate fan-out/gate
                                                                              -> immutable artifact bundle
                                                                              -> shadow integration
```

Agents and API routes should import the contracts/catalog/compiler. They must not import Preact or
write renderer markup. Renderers consume `CompiledPage`; they do not reinterpret authoring policy.

Product compilation enforces the Phase 2 distinctiveness gate by default. `distinctivenessGate:
"report"` exists only for isolated workshop component renders. Phase 3 captures the same semantic page
at three fixed viewports across the supported archetypes and measures structural distance. Mechanical
measurement remains `pending_judgement`; only an injected visual judge can produce acceptance scores.
Gate mode resolves the configured critique model, requires declared image support, and forces a structured
judgement. Eliminated authored candidates receive at most a bounded number of typed repairs against cited
evidence nodes before complete recapture and rejudgement.

The production adapter now emits rubric-v2 calibration evidence: hierarchy/usability, responsive
coherence, and a non-authoritative release recommendation alongside the existing verifier, signature,
and genericity scores. Valid narrow stacking is not a defect by itself, and a screenshot edge is not
treated as evidence of omitted below-fold content. A negative release recommendation requires a major
visible blocker. Rubric-v1 artifacts remain readable, but only rubric-v2 decisions can enter the current
judge-calibration analysis; neither rubric may mutate `artistry-policy.ts`.

The governed 27-component catalog covers marketing and editorial publication pages. It includes a
semantic `Link` primitive and register-level `MediaSection`, `DataLedger`, `StatBand`, `Gallery`, and
`Ticker` patterns, plus semantic `TelemetryRail` and `DataFigure` patterns, alongside
`EditorialMasthead`, `StoryIndex`, structured `ArticleBody`, and the family-owned `SceneField`,
`FlowField`, `SignalFrame`, `DioramaStage`, and `InstrumentPanel` capabilities. `DataFigure` keeps series,
values, annotations, source, and methodology as selectable DOM text rather than generated decoration.

Run `npm run v7:smoke` for the strict zero-provider register canary. It crosses all 92 registers with
marketing and editorial, blocks every HTTP(S) request and service worker, checks the rendered root,
evidence boxes, page errors, reduced motion, and overflow, then writes 184 HTML previews, 552 exact-viewport
PNGs, a wide full-page PNG and paired narrow/wide crops for every top-level component, two blinded
reviewer assignments, and `canary-manifest.json` under `output/v7-register-canary`.
This mechanical smoke has no judgement authority; human labels remain required for rollout acceptance.
It rejects critical-text contrast failures, clipped display or navigation copy, mid-word fragmentation,
and colliding display lines. Compilation rejects leaked request language, overlong display roles, and
repeated long-form display copy before Chromium is reached.
Use `--archetypes=soft-organic,cyberpunk-hud` to isolate the expansion canary: eight registers × two
page kinds produce 16 previews and 48 exact-viewport captures without changing the historical
three-family calibration corpus.
Use `--archetypes=technical-blueprint,solarpunk`, `--archetypes=collage-motion,y2k-vaporwave`,
`--archetypes=editorial-kinetic,living-poster`, or `--archetypes=fantasy-mythic,neubrutalism-pop`
for prior isolated expansion packets, and `--archetypes=diorama-aquarium,steampunk` for the current
one. Each two-family packet has the same
16-page/48-capture shape and leaves the historical 72-cell calibration corpus unchanged.

Run `npm run v7:bench-positive-controls` for the cross-project Davinci Bench positive-control gate.
It verifies all eight accepted, hash-locked Bench family controls, maps each to a compatible ASA
register, and binds the actual SVG into both `Hero.media` and a below-fold `Image.media`. Offline
Chromium then captures narrow, medium, and wide viewport, full-page, hero, and evidence views while
running glyph/element bounds, layout, overflow, decode, frame containment, image-alt, accessible-name,
duplicate-id, contrast, network, and reduced-motion checks. The resulting 8-page/24-viewport packet is
written under `output/v7-bench-positive-control-embedding-v1`. Its `contain` policy proves complete
asset visibility, not arbitrary-aspect responsive recomposition.
Start the local forms with `npm run v7:review -- --batch=v7-register-canary --reviewer=reviewer-a
--root=output/v7-register-canary --port=4317` and the equivalent `reviewer-b` command on port 4318.
Rubric-v3 packets first show a mandatory genericity calibration. Every viewport, full-page, and paired
section view must then be opened before a label can be saved; its coverage record is bound to the complete
evidence digest. The server persists an auditable pass record under `rubric-calibration/` and rejects
label writes until the reviewer answers all anchors correctly. Rubric-v1/v2 packets and labels remain readable as historical evidence, but label and assignment
rubric versions may never be mixed within one analysis.
After both reviewers finish, `npm run v7:canary:analyze` writes the archetype-average decision to
`human-analysis.json`.

When a repair changes only part of an already-reviewed packet, generate a fresh packet and run
`npm run v7:review:carry-forward -- --from-root=<reviewed-root> --to-root=<fresh-root>`. Carry-forward
is content-addressed: it recomputes the ordered complete-evidence digest and retains a rubric-v3 label
only when every viewport, full page, and section crop is byte-identical. Retained labels carry their source batch,
blind id, judgement timestamp, and visual digest, cannot be overwritten by the review server, and remain
separate from fresh-review counts in analysis. Reviewer ordering uses a stable rubric sequence version,
so repair packets do not introduce batch-specific order drift. The review form automatically skips
retained artifacts and presents only changed evidence after the mandatory visual genericity calibration.

`fixtures.ts` is demonstration/test data, not a production authoring path.

`ASA_V7_MODE=off` is the code-level fallback. The shipped API configuration uses `direct`: it retains
v6, waits for the v7 result, and automatically selects v7 only after the rendered gate accepts it.
`shadow` keeps v6 canonical and commits a separate v7 run under
`tenants/{tenant}/v7/runs/v7_{legacyDesignId}/`. The manifest is written last and
all referenced objects are digest-verified on read. `ASA_V7_DISTINCTIVENESS_MODE=measure` records
pending/accepted/eliminated evidence in artifact v3; `gate` fails closed unless the authored candidate
has passed the complete Phase 3 policy. Repair provenance is chained to the final persisted document digest.
Artifact v4 also commits resolved style, full register-profile digest, selection evidence, fixed-viewport,
full-page, and declared evidence-node PNGs with byte/digest
cross-references plus visual-judge provider/model/rubric/prompt provenance.

Every non-disabled shadow outcome is also indexed in tenant-scoped Postgres telemetry. The index stores
only bounded metadata and a prompt digest; object storage remains authoritative for full evidence. Use
the authenticated `GET /v7/telemetry?days=30&limit=25` comparison view for outcome, latency, measured
cost, artistry calibration, archetype diversity, component usage, and v6 artifact linkage.

The authenticated `GET /v7/designs/:designId` contract powers the per-design v6/v7 comparison surface.
Its preview endpoints serve the verified v7 bundle and preserved v6 HTML separately. `POST
/v7/designs/:designId/publish` is fail-closed: only a digest-verified artifact whose authored rendered
candidate has an `accepted` artistry decision can become active. The append-only publication record pins
the manifest digest, document, candidate, user, and timestamp. `DELETE` on the same publish resource
deactivates that selection, and `/design-file/:designId` immediately falls back to the untouched v6 source.
Active V7 responses use the stricter code-free CSP. `DESIGNS_ORIGIN_ROUTING=legacy-v6-edge` is incompatible
with direct mode; the designs origin must reach the API resolver or a publication-aware edge.

Active V7 refinement starts from the verified parent `PageDocument`, applies typed operations, commits a
new immutable run with parent/turn-digest lineage, reruns Phase 3, and activates only when accepted. User
design deletion inventories every generation/refinement run, erases each tenant/run object prefix, then
removes telemetry and publication history; failed object erasure retains the metadata inventory for retry.

The register calibration is deterministically planned as 12 registers × two page kinds × three repeats.
Run `npm run v7:register-calibration` to inspect all 72 runs without making provider calls. Live execution
requires `--execute`, retains a restart-durable spend ledger, and refuses to reserve work beyond the
$20 default ceiling. `gate` mode
also requires a genuinely image-capable visual-judge route. `GET /v7/calibration?days=90` returns corpus
coverage, quantile distributions, threshold pass rates, and per-archetype results without exposing prompt
text. The report cannot alter policy: `artistry-policy.ts` is the single versioned release-policy source,
and any threshold change additionally requires independent human quality labels and source review.

V6 bench assets enter v7 only through `projectV6BenchAssets`. Existing Picasso/Sanji IR is recompiled
deterministically, never regenerated; safe pre-rendered raster/video assets are read through their
`/vibes` capability. Rendered bytes are capped and bundled as data URIs so isolated Phase 3 capture sees
the same asset without network access. The v7 manifest retains the v6 slot/tool and a source digest, not
the editable IR. The author can bind only registered ids to component slots that allow that asset kind.
The authoring context receives only semantic asset metadata; rendered bytes and provenance never enter
the model prompt or tool output.

V7 authoring is an in-memory virtual-document session. One validated `PageDocument` is seeded at the
start of the agent run; `getDocument` reads that current state and every mutation tool applies a targeted,
transactional change to it. The model does not regenerate a complete page on each call. Only the final
compiled artifact is persisted during ordinary generation, avoiding object-store I/O in the tool loop.
Later user refinement loads the persisted document and produces a new immutable artifact revision.

The author also receives three zero-API governed creative capabilities: token-driven vector illustration,
ASCII artwork, and reduced-motion-safe ambient graphics. These create registered assets outside model
context and return only bounded metadata/ids for `bindAsset`. Existing V6 Picasso/Sanji/image/video assets
continue to enter through projection; arbitrary V6 HTML fragments, screen effects, rigs, lenses, and
mirror widgets remain unavailable until they have explicit V7 component/capability contracts.

Rendered anchors use explicit semantic presentation roles: brand, navigation, editorial, footer, and
button. The shared contract covers hover, pressed, keyboard-focus, visited-safe, reduced-motion, and
minimum target behavior; each archetype then projects its own visual treatment. New renderer components
must use one of these roles rather than emitting an unclassified anchor.
## Creative media

V7 authors media through typed asset identities. Use `Image.media` for informative foreground content;
use the decorative `background` slot on `Hero`, `EditorialMasthead`, `CTA`, or `SceneField` for
atmosphere. Davinci Bench capabilities are exposed through the in-memory creative workspace and never
return editable IR or executable markup to the agent. See `docs/ASA_V7_IMPLEMENTATION.md` for lifecycle,
budget, fallback, and provenance rules.
