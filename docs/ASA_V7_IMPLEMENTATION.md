# ASA v7 — Implementation Ledger

This ledger records what exists in code versus what remains architectural intent in
`ASA_V7_REARCHITECTURE.md`.

## 2026-07-12 — First vertical slice

### Implemented

- `PageDocument@1`, identity references, stable node IDs, named slots, diagnostics, and the versioned
  migration choke-point in `src/core/v7/contracts.ts`, `schemas.ts`, `validate.ts`, and `migrate.ts`.
- Document safety gates for raw HTML/CSS/JavaScript/import fields, unsupported schema versions,
  duplicate IDs, unsafe/cyclic values, string size, tree depth, and total node count.
- Ten governed component contracts in `src/core/v7/catalog.ts`:
  Stack, Grid, Heading, Text, Button, Navbar, Hero, FeatureGrid, CTA, and Footer.
- Browser-safe deterministic catalog lockfile and agent-facing component summaries.
- Machine-readable recipes for `swiss-modernist`, `brutalist-maximalist`, and `art-deco-luxe` in
  `src/core/v7/profiles.ts`.
- Deterministic compiler with component prop validation, version checks, recipe/variant policy,
  slot cardinality/child checks, normalized output, defaults, and node source maps.
- Preact SSR renderer with escaped content, safe-link contracts, identity token projection,
  archetype-specific treatments, responsive rules, reduced-motion handling, and palette-aware
  accessible action contrast.
- Storybook 10.5 Preact/Vite workshop with one canonical sample for every catalog component and an
  archetype control that compiles through the production v7 catalog.
- Vitest/Playwright Storybook browser tests with accessibility failures treated as errors.

### Commands

```sh
npm run test:v7
npm run test:storybook
npm run storybook:build
npm run storybook
```

The browser suite needs permission to bind a local loopback port and launch headless Chromium.

### Current architectural boundary

- v6 generation routes and persistence are unchanged.
- v7 currently has a programmatic fixture and renderer; no production route invokes it yet.
- Base Web is not a runtime dependency. It remains a pinned reference until the explicit
  Base Web/Preact/Styletron compatibility spike.
- HTML is deterministic output for v7, but `PageDocument` persistence and catalog lockfile persistence
  are not wired into the database yet.
- Storybook validates render and accessibility behaviour. Dedicated hydration, keyboard-journey,
  three-viewport screenshot, localization/overflow, and performance budgets remain to be added.

### Next implementation slice

1. Persist `PageDocument`, intent, compiled provenance, and catalog lockfile beside the HTML artifact.
2. Add a v7 generation flag that dual-runs without changing the default v6 path.
3. Add hydration and keyboard browser tests plus narrow/medium/wide screenshot checks.
4. Run the Base Web compatibility spike on the specified interactive primitives before adopting it.
5. Add bounded candidate fan-out, deterministic elimination, visual ranking, and targeted repair.

## 2026-07-12 — Schema authoring slice

### Implemented

- Versioned `IntentPlan@1` schema, validation, duplicate-section protection, and a deterministic
  zero-cost fallback planner for the seven declared page families.
- Archetype-aware catalog retrieval that ranks compatible definitions and reports uncovered intent
  sections instead of pretending unsupported families are complete.
- A valid marketing seed document generated from the intent and requested identity.
- Immutable, transactional `addNode`, `setProps`, `replaceNode`, `moveNode`, and `bindAsset`
  operations. Every accepted mutation revalidates and recompiles the whole document.
- Rollback on rejected mutations, subtree-cycle prevention, insertion bounds, stable operation
  history, and a configurable operation budget.
- Registered-asset enforcement and required alternative text at the authoring-session boundary.
- Seven schema-authoring tools: `getDocument`, `getCatalog`, and the five mutation operations.
- Provider-safe bounded node schemas with no recursive JSON Schema `$ref` values.
- A schema-only authoring runner with an injectable model boundary, real ASA generation-model adapter,
  catalogue/intent grounding, tool-call budget, event hook, and final compilation gate.

### Verification

- 22 v7 contract/compiler/renderer/authoring tests pass.
- 10 Storybook Chromium accessibility tests pass.
- TypeScript validation and the Storybook production build pass.

### Current boundary

- The authoring loop is callable programmatically but is not exposed by an HTTP job or worker yet.
- The default model adapter has not been exercised against a live provider in this slice; tests inject
  a deterministic runner and execute the real tool bundle.
- Asset bindings are durable document metadata, but the renderer does not consume bound asset manifests yet.
- Only the marketing family has a valid seed and complete governed pattern set. Other intent kinds are
  recognized and retrieval can report their missing coverage, but they are not authorable product paths.

## 2026-07-12 — Durable shadow-integration slice

### Implemented

- Immutable object-store bundles for `PageDocument`, `IntentPlan`, compiled output, catalog lockfile,
  renderable asset manifest, authoring provenance, and HTML.
- Commit-last `manifest.json` semantics: incomplete writes are not readable as accepted artifacts,
  committed run IDs cannot be overwritten, and every object is checked with SHA-256 on load.
- Tenant/run-path validation on artifact reads so a manifest cannot redirect a load into another run.
- Catalog-declared asset slots. The first governed slot is `Hero.media`, accepting image,
  illustration, or video assets with mandatory alternative text.
- Trusted-manifest asset resolution in the Preact renderer, including safe URL policy, asset-kind
  checks, intrinsic dimensions, native video controls, and structured missing-asset diagnostics.
- Agent catalog retrieval now exposes legal asset slots alongside prop schemas and variants.
- Rollback-safe server integration through `ASA_V7_MODE=off|shadow`; `off` remains the default.
  Shadow mode leaves v6 HTML and rows canonical and commits v7 under
  `tenants/{tenant}/v7/runs/v7_{legacyDesignId}/`.
- Shadow work is tracked in the background so it cannot delay the existing `vibe_complete` event, with
  a bounded graceful-shutdown drain and commit-last protection for interrupted writes.
- `ASA_V7_AUTHOR_MODE=agent|seed` separates real schema-authoring shadow evaluation from a deterministic
  infrastructure smoke path. The health response reports the active mode.
- Storybook's Hero story now compiles and renders a registered illustration binding.

### Verification

- 27 v7 contract/compiler/renderer/authoring/persistence/integration tests pass.
- Persistence tests cover commit ordering, immutability, round-trip provenance, missing manifests, and tamper rejection.
- 10/10 Storybook Chromium accessibility tests, the Storybook production build, TypeScript validation,
  and whitespace checks pass.
- The full repository suite passes 605/605: 603 passed in the sandbox, and the two expected svg-agent
  IPC tests passed in the targeted permission-enabled rerun.

### Current boundary

- Shadow artifacts have deterministic object keys but no database index, listing API, retention policy,
  or comparison dashboard yet.
- Existing v6 bench asset records are not projected into the v7 renderable asset manifest; the renderer
  supports the contract, but the production shadow seam currently authors without assets.
- Only three archetype profiles and the marketing family enter shadow generation. Other v6 results are
  explicitly skipped, never coerced into an incompatible profile.
- No live provider call was made during implementation. When agent shadow mode is enabled, it uses ASA's
  configured generation provider (including the Deep configuration); tests use seed/injected paths.

### Next implementation slice

1. Add SSR/hydration, keyboard-journey, and narrow/medium/wide browser verification with screenshot baselines.
2. Run the Base Web/Preact compatibility spike for Button, Input/FormControl, Menu, Select, Modal/Drawer,
   Popover/Tooltip, and DataTable.
3. Add a database artifact index and shadow telemetry for latency, cost, skip/failure reasons, component use,
   and v6/v7 comparison.
4. Project existing bench assets into registered v7 asset manifests.
5. Add bounded candidate fan-out, static elimination, visual ranking, and targeted document repair.

## 2026-07-12 — Browser runtime and compatibility-gate slice

### Implemented

- A browser-safe Preact hydration entry and hydratable SSR document wrapper. The serialized payload
  escapes script-breaking characters and the runtime is loaded from an engine-owned same-origin URL.
- A standalone production runtime build that excludes the compiler and catalog. The measured entry is
  21,020 bytes uncompressed and 7,458 bytes gzip.
- Real Chromium gates for stable SSR hydration, console errors, same-page action activation, logical
  keyboard order, horizontal overflow, and screenshot baselines at 390x844, 768x900, and 1440x1000.
- An isolated Base Web 18.2.0/Styletron compatibility story and executable browser matrix covering
  Button, Input/FormControl, Menu, Select, Modal, Popover/Tooltip, and DataTable.
- An explicit runtime decision in `ASA_V7_RUNTIME_GATE.md`: native Preact remains the production path;
  Base Web is not adopted wholesale.

### Compatibility result

- Button, controlled Input/FormControl, Menu, Modal portal/focus return, Popover, and Tooltip remain
  operable after Preact hydration.
- Select fails the gate: its Styletron class changes after hydration and identical Chromium runs have
  alternated between accepting keyboard selection and remaining closed.
- DataTable retains the Preact root but replaces its SSR fallback with measurement-dependent virtualized
  DOM, so it fails strict SSR parity.
- Base Web installs React/React DOM 19 transitively and leaves invalid legacy peer ranges in three
  virtualization/identity dependencies. The package remains development-only compatibility evidence.

### Verification

- 7/7 v7 Chromium runtime and compatibility tests pass, including executable assertions for the known
  Base Web incompatibilities.
- 27/27 v7 Node contract/compiler/renderer/authoring/persistence/integration tests pass.
- 11/11 Storybook Chromium accessibility tests pass and the Storybook production build completes.
- The native hydration entry builds at 21.02 kB / 7.54 kB gzip. The isolated Base Web Storybook chunk
  is 1,172.95 kB / 297.93 kB gzip; this is workshop evidence rather than a production bundle budget.
- TypeScript validation and whitespace checks pass.

### Next implementation slice

1. Add a database artifact index and shadow telemetry for latency, cost, skip/failure reasons,
   component use, and v6/v7 comparison.
2. Project existing bench assets into registered v7 asset manifests.
3. Add bounded candidate fan-out, static elimination, visual ranking, and targeted document repair.
4. Add long/localized-content screenshot cases and set performance budgets from collected shadow data.

## 2026-07-13 — Artistry and distinctiveness gate slice

### Implemented

- `PageDocument@2` with a deterministic v1 migration and required `artistry`: creative thesis, tension pair, governed signature move,
  stable evidence node IDs, and an optional governed escape-hatch reference.
- Archetype-owned signature policies for Swiss Modernist, Brutalist Maximalist, and Art Deco Luxe.
- A fail-closed Phase 2 compiler assessment with stable artistry diagnostics, score threshold, evidence
  validation, required recipe/variant matches, and a deterministic composition fingerprint.
- `setArtistryIntent` as a typed transactional authoring tool. A weak or invalid change rolls back like
  every other document mutation.
- A Phase 3 rendered acceptance policy requiring narrow/medium/wide evidence, verifier and signature
  scores, bounded genericity, and pairwise distance from at least two other archetype outputs.
- A versioned artistry capability registry. Production starts empty; escape references require approved
  status, owner, archetype compatibility, target allowlist, justification, and governed fallback.
- Automated harvest evaluation on every save, with persisted `quarantined`, `candidate`, `trial`, and
  `approved` lifecycle evidence in object storage and the Postgres index.
- Automated promotion through trial when provenance, repeated-source, accessibility, responsive, and
  visual evidence pass. Agent visibility still requires attributable reviewer approval.
- A fail-closed bridge that converts only approved harvests into owned, scoped artistry capabilities.

### Verification

- 43/43 v7 Node tests pass, including v1 migration, static/visual gate failures, real-distance invariants,
  artifact evidence, and escape-hatch rejection/acceptance.
- 21/21 harvest extraction, component, and promotion tests pass.
- 7/7 v7 Chromium runtime tests and 11/11 Storybook Chromium accessibility tests pass.
- The Storybook and 21.02 kB / 7.54 kB gzip native runtime production builds complete.
- TypeScript validation and whitespace checks pass.

### Current boundary

- Phase 2 static artistry assessment is enforced in every product compilation. Isolated component
  stories explicitly use report-only mode because a single component cannot prove page composition.
- Phase 3 now fans the same semantic page through all three supported identities, captures fixed
  narrow/medium/wide frames, measures real structural image distance, and persists the report. A report
  without subjective verifier scores is explicitly pending and cannot claim acceptance.
- Harvest saves automatically discover candidates. Promotion to trial waits for real browser/visual
  evidence and multiple independent source designs; no current harvest is silently agent-visible.

### Next implementation slice

1. Add the database artifact index and comparison dashboard dimensions for artistry score, fingerprint,
   genericity, pairwise distance, signature move, and escape capability.
2. Project existing bench assets into registered v7 asset manifests.
3. Calibrate the 0.20 threshold and visual-judge score distributions over the fixed prompt corpus.
4. Add long/localized-content cases and connect the proven shadow gate to an explicit publish decision.

## 2026-07-13 — Rendered distinctiveness measurement slice

### Implemented

- Bounded semantic fan-out across Swiss Modernist, Brutalist Maximalist, and Art Deco Luxe. Sibling
  projections preserve content while resolving their own governed recipes and artistry intent.
- One-browser deterministic capture at 390×844, 768×900, and 1440×1000 with reduced/frozen motion and
  the existing SSRF network guard.
- `asa-structural-distance-v1`, weighted toward edge placement and contrast silhouette so color-only
  variation cannot satisfy the distinctiveness floor. The minimum responsive distance is authoritative.
- Candidate states `pending_judgement`, `accepted`, and `eliminated`; only accepted candidates are exposed
  to ranking. Missing judges and invalid/NaN scores fail closed.
- `ASA_V7_DISTINCTIVENESS_MODE=off|measure|gate`. Shadow defaults to `measure`; `gate` requires full
  subjective evidence and rejects pending or eliminated authored candidates.
- Artifact bundle v2 with digest-verified `artistry.json`, while the reader remains compatible with v1.
  Shadow logs report candidate counts, status counts, capture count, algorithm, and minimum distance.

### Calibration observation

One real local Chromium pass over the current marketing fixture produced all-viewport minimum distances
of 0.2279 (Swiss/Brutalist), 0.2348 (Swiss/Art Deco), and 0.2998 (Brutalist/Art Deco). This is a smoke
calibration, not sufficient evidence to change the 0.20 policy threshold.

## 2026-07-13 — Vision judge and evidence-targeted repair slice

### Implemented

- A provider-capability-gated visual judge using a dedicated `visual-judge` model role. It sends three labeled PNG
  blocks only when the resolved model declares image input and forces one structured judgement tool call.
- Bounded `VisualJudgement@2` findings with category, severity, affected viewports, suggested governed
  action, and evidence-node targets. Invalid scores, missing findings for failed thresholds, prose-only
  responses, and targets outside the declared artistry evidence fail closed.
- A typed repair agent restricted to sequential `PageDocument` reads and mutations on cited evidence
  nodes. It cannot add arbitrary nodes, change artistry intent, bind new assets, or edit implementation code.
- A render/judge/repair/rerender loop capped at two rounds by default and four absolutely. Acceptance is
  reevaluated from fresh captures; a repaired document cannot inherit the prior verdict.
- Immutable repair provenance in artifact v2: findings, target allowlist, attempted operations, summary,
  and sequential before/after document digests. The last digest must match the persisted document.
- Gate-mode shadow wiring. `measure` remains LLM-free by default; `gate` automatically resolves the vision
  judge and performs bounded repair when eliminated. Both accepted and rejected decisions are persisted
  as immutable evidence bundles, while only accepted candidates are rankable.

### Provider boundary

ASA's current dynamic DeepInfra/Qwen route honestly declares text-only input and therefore fails the visual
gate before any screenshot is sent. It remains usable for schema authoring and repair. Gate mode requires a
vision-capable critique provider/model; this slice used injected model responses for deterministic tests and
did not make a live vision-model call.

## 2026-07-13 — Artifact index and comparison telemetry slice

### Implemented

- A tenant-scoped Postgres index for every non-disabled shadow outcome: complete, rejected, failed, and
  skipped. Prompts are stored only as SHA-256 digests; failure text is whitespace-normalized and bounded.
- Run-level artifact linkage and v6 design linkage, author/distinctiveness modes, latency, decision,
  repair/candidate counts, Phase 2 score, signature move, composition fingerprint, and governed escape use.
- Normalized fan-out candidate rows for status, static thresholds, verifier/signature/genericity scores,
  minimum and per-archetype pairwise distances, capture/findings counts, and unique-fingerprint analysis.
- Normalized component/version/variant use rows so catalog investment can be measured without reading
  immutable bundles one by one.
- Transactional, retry-safe upserts: a run and all candidate/component children change atomically. Index
  failure is fail-open to the already-completed v6 design and does not weaken the object-store commit.
- Cost-meter propagation through v7 authoring, visual judging, and evidence-targeted repair. Seed and
  injected runs remain honestly unmeasured rather than being reported as zero-cost provider runs.
- Authenticated `GET /v7/telemetry?days=1..365&limit=1..100`, returning outcome totals, calibration
  averages, archetype distributions, component usage, recent artifact decisions, and v6 presence.
- Idempotent boot schema plus the deploy-time `schema.sql` migration path.

### Verification

- 43/43 v7 Node tests pass, including visual-judge cost capture.
- 2/2 telemetry tests pass for prompt minimization, bounded failure data, artistry/candidate dimensions,
  component counting, latency, cost, and skipped/failed outcomes.
- 7/7 dedicated v7 Browser Mode tests and the TypeScript/OpenPencil production build pass. The generic
  Node glob reports the two Browser Mode specs plus their `.test.ts`-suffixed screenshot directory as
  expected failures outside Vitest; its other 628 tests pass, including the permission-sensitive
  svg-agent IPC case.
- TypeScript validation and whitespace checks pass. No database URL was present for a live migration run.

### Current boundary

- The comparison API is the stable dashboard data contract; a human-facing chart/table surface is not yet
  built. Full screenshots, findings, and repair evidence remain in immutable object storage by design.
- Provider cost is measured for authoring, visual judging, and typed repair. Browser compute and external
  bench-agent costs are not yet priced, so cost coverage is reported explicitly via `costMeasuredRuns`.

### Next implementation slice

1. Project existing v6 bench assets into registered v7 asset manifests.
2. Run the fixed prompt corpus through a genuinely vision-capable judge and calibrate the 0.20 distance
   threshold plus verifier/signature/genericity score distributions from this index.
3. Add long/localized-content cases and a human-facing comparison surface over `/v7/telemetry`.
4. Connect accepted evidence to an explicit publish decision while preserving the rollback switch.

## 2026-07-13 — V6 bench-asset projection slice

### Implemented

- Production shadow generation now receives the bench assets already used by its v6 source design.
  `ASA_V7_MODE=off` still performs no projection work.
- A bounded v6-to-v7 projector for Picasso/Sanji editable vector sources and safe pre-rendered image/video
  outputs. Vector IR is recompiled through svg-agent's deterministic render path with zero model calls.
- Immutable rendered-byte bundling. Projected media is stored as a size-capped data URI in `assets.json`,
  so the isolated Phase 3 browser sees exactly the same asset without depending on an API host, DNS, or a
  mutable `/vibes` object during capture.
- Privacy-preserving provenance: v7 retains the legacy slot, tool, optional prior rendered path, and a
  SHA-256 source digest. Raw editable IR remains only in the v6 asset record.
- Per-run limits of eight projected assets and 1 MB per rendered asset, deterministic asset ids, duplicate
  slot rejection, same-origin `/vibes` validation, MIME/extension agreement, SVG shape checking, and
  explicit issues for unsupported HTML widgets or unavailable bytes.
- Registered projected assets are exposed to the schema author through `getCatalog`; binding remains a
  typed `bindAsset` operation. The model sees only id, kind, description, and alt requirement—never the
  data URI or provenance. The tool rejects a registered asset whose kind is illegal for the target
  component slot before the document can reach rendering.
- Artifact/runtime validation for bounded asset ids, supported kinds, intrinsic dimensions, safe data
  sources, and digest-shaped v6 projection provenance.

### Verification

- 47/47 v7 Node tests pass. New coverage proves deterministic IR projection, safe existing-media reuse,
  per-asset failure isolation, limits, raw-IR exclusion, author binding, rendered HTML delivery, and
  immutable artifact provenance.
- 8/8 dedicated Chromium tests pass, including nonzero intrinsic dimensions for bundled SVG media before
  and after hydration. The TypeScript/OpenPencil production build and whitespace checks pass.

### Current boundary

- V6 self-contained HTML motion widgets are intentionally not projected: v7 has no governed iframe/widget
  asset slot, and relabeling HTML as video would bypass the renderer and security contract.
- Fresh v6 feed persistence currently contributes Picasso illustrations. The projector also handles safe
  raster/video outputs and Sanji marks when those records carry a browser-safe representation, but the
  current v7 catalog has no logo-specific component slot.

### Next implementation slice

1. Configure a genuinely vision-capable judge and execute the now-versioned corpus harness; collect two
   judged authored results for every case/identity cell and commission independent human quality labels.
2. Add localized-content browser cases and asset-heavy responsive cases.
3. Build the human-facing comparison surface and connect accepted evidence to an explicit publish decision.

## 2026-07-13 — Fixed-corpus calibration harness slice

### Implemented

- One versioned 12-brief synthetic marketing corpus covering 12 domains and seven pressure dimensions:
  technical, data-led, conversion, editorial, asset-led, long-copy, and luxury.
- A deterministic matrix across all three supported identities with two required repeats: 72 judged
  authored runs for minimum complete coverage. Case and corpus digests make telemetry matching stable
  without copying prompt text into Postgres or API responses.
- `npm run v7:calibration`, dry-run by default. `--execute` is required before model, browser, object-store,
  or database work; filters and limits permit controlled pilot batches. Gate mode uses the production
  authoring, three-identity fan-out, vision judgement, bounded repair, immutable artifact, and telemetry path.
- `GET /v7/calibration?days=1..365`, returning corpus/cell coverage, outcomes, interpolated metric
  distributions, current-threshold pass rates, latency/repair/cost distributions, and per-archetype results.
- A single immutable `artistry-policy.ts` contract now owns Phase 3 thresholds used by both the acceptance
  gate and visual-judge validation. Calibration has no write or environment-override path into policy.
- A deliberately governed decision: incomplete coverage reports `insufficient_evidence`; complete coverage
  reports `baseline_retained`. Neither state authorizes a threshold change. Independent human quality labels
  and an explicit source-controlled policy revision/version increment are mandatory.

### Verification and current boundary

- 52/52 v7 Node tests pass, including corpus validity, plan determinism, quantiles, incomplete coverage,
  complete coverage, and the no-auto-policy-change invariant. TypeScript validation passes, and the CLI
  dry-run proves it makes no model/browser/storage/database calls.
- The existing DeepInfra dynamic route is text-only, so no honest live visual calibration was run. The next
  evidence-producing action is to configure `ASA_VISUAL_JUDGE_PROVIDER` / `ASA_VISUAL_JUDGE_MODEL` with
  declared image input, run the 72-cell-minimum plan, and attach human labels before reviewing any threshold.

## 2026-07-13 — Governed comparison and publication slice

### Implemented

- A human-facing, per-design v6/v7 comparison route reachable from every completed generation card. Both
  previews are fetched through authenticated endpoints and rendered as isolated blob documents, so bearer
  credentials never enter the generated page and activating v7 does not erase the v6 comparison source.
- Phase 2 and Phase 3 evidence surfaced together: static threshold, verifier, signature-legibility,
  genericity and pairwise-distance scores, findings, repair summaries, component count, measured cost,
  and end-to-end shadow latency.
- A fail-closed publication boundary shared by UI and API. Publication requires a committed bundle that
  passes manifest/object digest verification, an `accepted` artistry decision, and exactly one accepted
  rendered candidate matching the authored archetype. Direct API calls cannot bypass these checks.
- Append-only, tenant-scoped publication history pinned to run id, manifest digest, document id, candidate
  id, user, and timestamp. A partial unique index permits exactly one active source per design.
- Canonical `/design-file/:id` resolution now serves the selected immutable v7 artifact when active and
  reports the engine in `X-ASA-Design-Engine`; otherwise it preserves the existing v6 blob path.
- Explicit rollback deactivates the v7 publication and immediately restores v6 without deleting either
  the v7 evidence bundle or its publication history.

### Verification

- Backend TypeScript validation and the frontend production build pass.
- Publication-boundary tests prove both the accepted path and fail-closed rejection of an eliminated
  authored candidate. The test is now part of `npm run test:v7`.
- Schema changes are represented in both the idempotent boot path and deploy-time `schema.sql`.

### Current boundary and next slice

- The comparison surface is per-design. The aggregate `/v7/telemetry` and `/v7/calibration` contracts do
  not yet have a fleet-level dashboard.
- Production deployments whose designs-origin edge worker serves `/design-file` ahead of the API must add
  the active-publication lookup there before enabling v7 publication outside the API origin.
- Next: migrate refinement operations from v6 HTML targeting to typed PageDocument operations, add
  localized/asset-heavy browser cases, then expand the catalog and automate governed harvest promotion.

## 2026-07-13 — Release-closeout slice

### Implemented

- Artifact v3 stores complete visual evidence: fixed viewports, full-page captures, and every declared
  signature-node crop. Every image and the capture index is content-addressed and verified on read.
- Production visual judgements persist provider, model, API, rubric version, prompt digest, and timestamp.
- Active V7 refinement now creates a typed `PageDocument` revision with immutable parent lineage. Rejected
  revisions remain indexed but never replace the active publication.
- Locale/direction metadata flows through document, compiler, SSR, and hydration. Browser gates cover long
  RTL/localized content, the maximum 32-asset manifest, DOM/payload/hydration budgets, and narrow overflow.
- V7 serving uses a code-free CSP profile; direct mode rejects a declared legacy v6-only edge route.
- `ArticleBody` expands the catalog to 13 governed components with bounded long-form content, semantic
  headings, three archetype recipes, responsive styling, retrieval, seed, and Storybook coverage.
- `/v7-operations` exposes aggregate acceptance/failure, cost, latency, diversity, archetype gate scores,
  component use, and recent runs. Refinement attempts are included in telemetry.
- User design deletion now has an explicit retention contract: erase all linked immutable run prefixes
  before deleting their telemetry/publication inventory, retaining metadata when object cleanup needs retry.

### Remaining release evidence

- Execute the fixed 72-run calibration corpus with an approved image-capable judge and independent human
  labels. The local smoke and automated suites deliberately cannot manufacture this evidence.
- Confirm the production designs-origin topology is API-routed or genuinely publication-aware before rollout.

## 2026-07-13 — v7 primary API configuration

- Added `ASA_V7_MODE=direct` as the primary API/worker mode. V6 is persisted first as the rollback source;
  the completion event then waits for v7 authoring, compilation, rendered verification, and activation.
- Direct mode cannot start unless `ASA_V7_DISTINCTIVENESS_MODE=gate`. This prevents a deployment typo from
  making unassessed output canonical.
- Accepted artifacts are re-read through the immutable manifest verifier before automatic activation and
  are recorded through the same append-only publication boundary as an explicit human selection.
- Rejected, unsupported, failed, or integrity-invalid v7 runs leave v6 canonical and still complete the
  generation. Direct mode is therefore v7-primary, not v7-or-nothing.
- Local `.env`, the checked-in `.env.example`, and Railway API/worker examples now select direct agent
  authoring, the rendered gate, and the configured DeepInfra Claude Sonnet 5 visual judge.
- Verification: 63/63 v7 tests pass, including direct-mode configuration enforcement and immutable direct
  provenance; backend TypeScript validation and whitespace checks pass.

## 2026-07-13 — Editorial family and offline visual smoke slice

### Implemented

- The first governed editorial publication/catalog family, built from reused `Navbar`/`Footer` patterns
  plus new `EditorialMasthead` and `StoryIndex` contracts. Each profile owns distinct variants and a
  family-specific signature move; default artistry selection now chooses a move whose required component
  set is actually present.
- Page-kind-aware retrieval keeps editorial patterns out of marketing prompts. Editorial intent now flows
  through generic seed selection in both schema authoring and direct/shadow generation, while the other
  five unsupported families continue to skip explicitly.
- Preact SSR and responsive styling for Swiss modular covers, Brutalist proof ledgers, and Art Deco
  ceremonial editions, including semantic headings, lists, article links, byline metadata, and
  `data-asa-kind` provenance.
- Storybook samples for all 12 governed components and Swiss editorial browser baselines at narrow,
  medium, and wide viewports.
- `npm run v7:smoke`: a provider-free three-identity Chromium run. Its strict capturer blocks all HTTP(S)
  requests and service workers, validates the rendered root, archetype, evidence boxes, page errors,
  horizontal overflow, and exact PNG dimensions, then writes nine screenshots to the system temp folder.
- Smoke evidence is deliberately non-authoritative. Without a visual judge, every result remains
  `pending_judgement`, `phase3AcceptedCandidateIds` is empty, and publication remains impossible.

### Verification and boundary

- 68/68 targeted v7 Node tests pass, including zero-cost editorial intent → seed → compile → render →
  immutable persistence → digest-verified reload.
- 11/11 runtime Chromium tests pass, including three editorial responsive screenshot baselines.
- 13/13 Storybook Chromium component/accessibility tests pass.
- The strict offline visual smoke passes with nine captures and zero external API calls. Advisory visual
  review found no functional blocker; its Brutalist mobile-navigation and Art Deco ceremonial-spine
  findings were applied before the final rerun. This review is not recorded as Phase 3 acceptance.
- This slice supports magazine/publication catalogs. A governed long-form `ArticleBody` pattern is still
  required before ASA can honestly claim complete single-article editorial support.

## 2026-07-13 — In-memory agentic authoring and creative-tool parity slice

### Implemented

- V7's agentic editing model remains intentionally memory-first: one typed `PageDocument` survives the
  complete tool loop, and each tool call applies a small validated operation rather than asking the model
  to reproduce a full page or HTML file.
- Ordinary generation performs no per-operation object-store writes. The final compiled document,
  rendered page, catalog lock, evidence, and assets are committed together as the immutable artifact.
- Later refinements start from that persisted `PageDocument` and create a separate immutable revision
  with parent lineage; they never rewrite the published artifact in place.
- Three local, governed creative tools close the highest-value portion of the V6 author-tool gap:
  token-driven illustration, ASCII artwork, and reduced-motion-safe ambient motion graphics. Generated
  SVG bytes stay outside model context; tools return only bounded semantic metadata and a registered id.
- Generated assets flow through the existing `bindAsset`, renderer validation, isolated visual capture,
  and immutable asset manifest. The surface uses no external APIs and enforces a four-asset run budget.

### Verification and boundary

- 81/81 V7 Node tests pass, including transactional in-memory authoring, creative-tool visibility,
  raw-byte exclusion from tool results, semantic binding, and Preact rendering.
- TypeScript validation passes.
- This is governed parity, not blind API parity. V6's raw-HTML lens, mirror, rig, and screen-effect tools
  are intentionally not exposed to V7. Each still needs an owned component/capability contract, semantic
  placement rules, a reduced-motion fallback, and visual/browser tests before promotion.

## 2026-07-13 — Governed link presentation slice

### Implemented

- Semantic renderer roles for brand, navigation, editorial-story, and footer links instead of relying on
  inherited browser-anchor presentation.
- Shared underline, hover, pressed, keyboard-focus, visited-safe, and reduced-motion behavior. Navigation
  and footer links have a minimum 44px interactive target, while button links retain their existing
  governed component treatment.
- Distinct archetype projections: boxed/inverting proof-sheet links for Brutalist Maximalist, measured
  grid-line expansion for Swiss Modernist editorial links, and double-rule/ornamental details for Art
  Deco Luxe.
- Footer links explicitly communicate outbound movement without changing their accessible names. Link
  hover treatments preserve foreground contrast and use the identity accent for decoration rather than
  assuming the accent is safe as body text.

### Verification

- 82/82 V7 Node tests pass, including semantic link-role and complete state-contract assertions.
- 15/15 V7 Chromium tests pass, including computed keyboard focus, hover behavior, 44px targets, and the
  intentionally updated responsive screenshot baselines.
- 14/14 Storybook Chromium component/accessibility tests and the production build pass.

## 2026-07-13 — Archetype-family expression slice

### Implemented

- `PageDocument@3`, `ArchetypeProfile@2`, and artifact v4 with a durable resolved register, six bounded
  axes, register-profile digest, deterministic selection evidence, and in-memory v1/v2 migration.
- Twelve reviewed registers across Swiss Modernist, Brutalist Maximalist, and Art Deco Luxe. Each owns
  prompt signals, page-family compatibility, defaults/bounds, a section grammar, component fallbacks,
  signature requirements, verifier rubric, and 2–4 targeted ASA skill references.
- Deterministic top-two scoring with explicit-register bias, bounded per-batch reuse penalties, a
  committed fallback, and a mandatory `commitStyleChoice` gate before new-document mutation. Committing
  a sibling register rebuilds the in-memory seed against that register before authoring continues.
- Exact cosmetic register refinement that preserves node IDs, order, props/content, slots, bindings, and
  assets while replacing register recipes, axes, and artistry evidence. Failed Phase 3 revisions remain
  immutable and unpublishable with diagnostics.
- V6 `LayoutStructure` now survives compilation as a secondary bounded input; the committed register
  grammar remains authoritative. The renderer emits register, axes, register topology, and legacy layout
  attributes for deterministic provenance.
- `Link`, `MediaSection`, `DataLedger`, `StatBand`, `Gallery`, and `Ticker`, including bounded props and
  slots, asset policy, semantic/focus behavior, responsive layouts, and reduced-motion ticker fallback.
- Public generation/refinement style-intent contracts, 400-class ownership validation, resolved-style
  SSE/card metadata, and the frontend’s advanced Style range controls.
- `ASA_V7_REGISTER_MODE=canonical|measure|active`. The initial fail-closed default was `canonical`; the
  accepted complete-page repair-v2 human baseline advances the current default to publication-blocked
  `measure`.
- Register-aware Phase 2 evidence, Phase 3 judge prompts, register-scoped escape hatches and harvested
  capabilities, a provider-free 24-page/72-capture canary, blinded two-reviewer archetype-average policy,
  and a guarded 72-run register calibration command with a $20 ceiling.

### Verification

- `npm run test:v7`, root/web TypeScript checks, Storybook production build, and Storybook accessibility
  browser tests pass.
- `npm run test:v7-browser` passes after the intentional register baseline update; its narrow Brutalist
  proof-ledger test caught and now guards the mobile `swiss-gone-feral` recomposition.
- `npm run v7:smoke` compiles 24 documents and captures 72 provider-free viewports with no horizontal
  overflow or external requests. Mechanical success does not substitute for the two human reviews.
- `npm run v7:register-calibration -- --batch=<id>` dry-runs exactly 72 planned cells and performs no API,
  storage, browser, or database work until `--execute` is explicitly supplied.

## 2026-07-13 — Human-canary repair slice

### Implemented

- Converted the first 48 human labels into permanent regression requirements. The failed canary showed
  strong archetype recognition but weak register legibility and deterministic typography/layout defects.
- Editorial fallback planning now separates publication, audience, issue theme, masthead, ticker, and
  article roles instead of echoing authoring instructions through the page.
- The compiler rejects leaked magazine/site instructions, repeated long-form display copy, and display
  roles that exceed their governed word budget.
- The renderer uses length-aware headline scales, safe leading, atomic navigation/folio labels, inward
  asymmetry, register-owned semantic colors, and breakpoint-safe Swiss geometry.
- Terminal, Newsprint, Engraved Stationery, and Zurich Constructive received targeted contrast,
  typography, column, ornament, and geometry repairs.
- The provider-free browser gate now rejects critical-text clipping, insufficient contrast, mid-word
  fragmentation, and colliding display lines in addition to page overflow and network access.

### Verification

- `npm run test:v7`: 99 passing tests.
- `npm run test:v7-browser`: 15 passing tests with reviewed responsive screenshot baselines.
- The repaired `v7-register-canary-v2` packet compiles 24 documents and captures 72 viewports with the
  strengthened mechanical gate and zero external API calls.

## 2026-07-14 — Calibrated final-canary slice

### Implemented

- Promoted the human review rubric to v2 with explicit anchors for release worthiness, archetype
  fidelity, signature legibility, genericity, hierarchy/usability, responsive coherence, and confidence.
- Added a required three-scenario genericity calibration. Rubric-v2 label writes fail closed until the
  reviewer passes; the server stores a separate timestamped calibration record for auditability.
- Preserved rubric-v1 packet and label parsing while rejecting assignment/label rubric mismatches during
  canary analysis.
- Repaired the Streamline Moderne marketing signature marker so `S–M / 36` owns a separate layout region
  and cannot collide with the call to action at narrow, medium, or wide viewports.

### Verification

- `npm run test:v7`: 100 passing tests.
- `npm run test:v7-browser`: 15 passing tests.
- `npm run test:storybook`: 20 passing tests.
- `v7-register-canary-v4-2-final` compiles 24 documents and captures 72 Chromium viewports locally with
  zero external API calls. Both blinded 24-item assignments require rubric v2.

## 2026-07-14 — V4.3 evidence-directed composition repair

### Implemented

- Kept the approved genericity ceiling unchanged and translated the calibrated V4.2 rationales into
  register-owned spatial grammar rather than surface-level palette changes.
- Basel Severe editorial now uses a vertical issue spine and single ruled story ledger instead of a
  familiar two-column card index.
- Contemporary Revival marketing/editorial now expose an offset responsive module grid, internal copy
  grid, fractured signal panels, and asymmetric media rhythm.
- Newsprint marketing/editorial now use broadsheet rules, publication furniture, internal columns, and a
  journal rail rather than generic hero-plus-card arrangements.
- Streamline Moderne editorial now uses warm machine-age metal, horizontal speed bands, an aerodynamic
  fan, and a period label while retaining collision-safe headline leading at all viewports.
- Metropolis Noir editorial replaces disconnected negative-offset rules with one connected nested frame.
- Added seven browser assertions that make these composition signatures and defect repairs durable.

### Verification

- `npm run test:v7`: 100 passing tests.
- `npm run test:v7-browser`: 22 passing tests.
- `npm run test:storybook`: 20 passing tests.
- `v7-register-canary-v4-3-final` compiles 24 documents and captures 72 Chromium viewports locally with
  zero external API calls; both fresh 24-item assignments require rubric v2.

## 2026-07-14 — V4.4 focused repair and content-addressed review

### Implemented

- Repaired Basel Severe’s medium editorial issue heading and moved the wide marketing divider clear of
  display copy. Both defects now have browser-level geometry assertions.
- Strengthened Newsprint’s Brutalist Maximalist reading with a governed proof strip, offset hard shadows,
  dense black/red evidence blocks, a folio treatment, and responsive fallbacks while preserving its
  broadsheet grammar.
- Added an ordered three-viewport visual digest to every study item and a stable rubric sequence version
  to blinded assignments. Batch identifiers still produce fresh blind IDs but no longer reshuffle the
  reviewer sequence.
- Added exact-evidence label carry-forward with source batch, blind id, judgement timestamp, rubric, and
  digest provenance. The review server rejects edits to inherited evidence, skips retained artifacts, and
  reports pending versus retained work.
- Added visual genericity calibration anchors for bespoke, system-led distinctive, and familiar
  compositions. The focused reviewer task remains rubric v2 and requires only changed pages.

### Verification

- `npm run test:v7`: 102 passing tests.
- `npm run test:v7-browser`: 23 passing tests.
- `npm run test:storybook`: 20 passing tests.
- `v7-register-canary-v4-4-final` compiles 24 documents and captures 72 Chromium viewports locally with
  zero external API calls.
- Exact digest comparison with the reviewed V4.3 packet retained 40 labels across 20 unchanged pages.
  Only Basel Severe and Newsprint, marketing and editorial, require fresh labels: four pages and eight
  reviewer decisions total. Until those decisions are complete, the formal canary remains incomplete.

## 2026-07-14 — V4.5 final register-composition repair

### Implemented

- Replaced Terminal’s sparse linear presentation with a dense control-room grid: command chrome, a
  side-by-side system ledger, scan-line field, runtime status, and page-family-specific pane placement.
- Replaced Net-art’s conventional main/sidebar split with overlapping browser windows, source-view
  chrome, checkerboard canvas, hard offset layers, and breakpoint-safe stacked windows.
- Recast Corporate International as an operational report plate. The system index is now a structural
  rail beside the marketing hero or editorial cover rather than a generic full-width table section.
- Pulled Zurich Constructive’s poster geometry into the editorial masthead so its circle, diagonals,
  black field, and construction marker are visible in the opening viewport.
- Rebuilt Contemporary Revival marketing as an offset modular stage with a live-module label, clipped
  structural bay, and an independently positioned signal module.
- Added browser assertions for all eight changed page/register combinations and removed screenshot
  flakiness caused by retained pointer hover state.

### Verification

- `npm run test:v7`: 102 passing tests.
- `npm run test:v7-browser`: 30 passing tests.
- `npm run test:storybook`: 20 passing tests.
- `v7-register-canary-v4-5-final` compiles 24 documents and captures 72 Chromium viewports locally with
  zero external API calls.
- Exact visual-digest comparison with V4.4 retained 32 labels across 16 unchanged pages. Eight repaired
  pages require 16 fresh reviewer decisions; the formal canary remains incomplete until those labels are
  present and the unchanged archetype-average policy is evaluated.

## 2026-07-14 — V4.6 single-artifact geometry repair

### Implemented

- Corrected the Contemporary Revival marketing grid-area containing block so the absolute red signal
  module sits wholly inside its black structural bay at wide viewports.
- Added browser geometry assertions requiring horizontal clearance from both the tagline and CTA, and
  containment inside the hero boundary.
- Audited a one-off 144-pixel Zurich antialias variance by repeat capture. The repeat reproduced the
  reviewed Zurich evidence byte-for-byte and kept the repaired Revival capture stable; no evidence was
  manually copied or relabelled.

### Verification

- `npm run test:v7-browser`: 30 passing tests.
- The V4.6 review packet passes the 24-document/72-capture provider-free smoke with zero external API
  calls.
- Exact visual-digest comparison retained 46 labels across 23 unchanged pages. Only Contemporary Revival
  marketing requires two fresh judgments before the already-passing human canary can become mechanically
  unconditional.

## 2026-07-15 — V3 calibration sibling-projection repair

### Findings

- The guarded V3 register calibration stopped at 71/72 cells after spending $7.55290325 of its $7.63
  batch ceiling. It produced 16 accepted, 41 rejected, and 14 failed outcomes; the final Metropolis Noir
  editorial repeat was not started because the required $0.25 reserve no longer fit beneath the ceiling.
- Thirteen failures were mechanical and all named the canonical Swiss sibling projection. Nine repeated
  the same `Ticker` item contraction at wide width; four reported display-line collisions. The remaining
  failure was a visual-judge provider connection error.
- Exact provider-free replay showed that the ticker itself was healthy. Corporate International's
  12-column root composition had explicit placement only for its canonical blueprint, so a topology-
  preserving `Ticker` retained from Terminal, Net-art, or Streamline Moderne auto-placed into one grid
  track. The 68px label was consequently constrained to a 56px content box.

### Implemented

- Added a governed full-row fallback for every otherwise-unassigned top-level component in Corporate
  International. More-specific canonical ledger, hero, masthead, index, article, CTA, and footer recipes
  retain their existing placements.
- Raised Corporate International marketing and editorial display leading to `1.14`, keeping restrained
  Swiss typography clear under the full range of agent-authored line breaks and production font metrics.
- Added seven provider-free Chromium regressions covering retained tickers from Terminal, Net-art, and
  Streamline Moderne plus Corporate International marketing/editorial display geometry at medium and wide
  viewports.

### Verification

- Exact offline Phase 3 replay passes all seven previously affected source-topology fixtures at narrow,
  medium, and wide viewports without a model or provider call.
- `npm run test:v7`: 103 passing tests.
- TypeScript `--noEmit`: clean.
- `npm run test:v7-browser`: 46 passing tests. The two intentional Swiss editorial baselines were visually
  inspected before update.
- `npm run v7:smoke -- --output=output/v7-register-smoke-v3-repair`: 24 documents and 72 captures passed
  with zero external API calls.

## 2026-07-15 — V5 early-failure conversion and Swiss signature repair

### Batch disposition

- The guarded V5 paid run was stopped after 10 attempts and $1.898846 of its $8 ceiling. Eight runs
  received valid visual judgments and all eight were rejected; two attempts failed operationally. No
  paid call is required to interpret or repair this batch.
- The eight judged runs covered only Basel Severe and Zurich Constructive across marketing/editorial.
  Their means were 86.875 verifier, 68.5 signature legibility, 35.25 genericity, and 0.2071125 minimum
  pairwise distance. Every judged run exhausted two repairs.
- Findings repeated across the panel: signature (9), responsive (8), genericity (8), and composition
  (1). This is decisive early-failure evidence, but it is not the 72-run corpus and cannot calibrate or
  change production thresholds.
- The frozen machine-readable disposition is
  `output/calibration/asa-v7-register-calibration-v5/failed-batch-summary.json`.

### Root causes and implementation

- Fixed a contract defect that gave every register in an archetype the same archetype-level signature.
  All 12 registers now own distinct marketing and editorial signature IDs, descriptions, component
  evidence, and register-specific verifier guidance. Zurich additionally requires `MediaSection`
  evidence; it is no longer judged against Basel's typographic fracture.
- Rebuilt Basel's narrow projection around a persistent index rail. The B—01 marker, hero fracture,
  vertical details label, and editorial issue ledger remain structural instead of collapsing into a
  conventional single-column stack.
- Rebuilt Zurich as a poster canvas. Wide/medium hero or masthead and geometric media overlap on a
  12-column field; narrow layouts preserve a two-track axis, media collision, and the visible
  `KONSTRUKTION` marker.
- Added repair effectiveness stopping: after the first repair, a still-rejected candidate receives no
  further paid repair when verifier, signature, genericity, and pairwise-distance evidence all fail to
  improve materially.
- Added an explicit harvest regression: reviewer approval cannot promote a source whose generation was
  rejected or whose visual gate failed.

### Provider-free verification

- `npm run test:v7`: 105 passing tests.
- `node --import tsx --test src/core/harvest/promotion.test.ts`: 5 passing tests.
- TypeScript `--noEmit`: clean.
- `npm run test:v7-browser`: 47 passing Chromium tests, including narrow Basel/Zurich composition and
  overflow assertions.
- `npm run v7:smoke -- --output=output/v7-register-smoke-v5-failed-batch-repair`: 24 documents and 72
  captures passed with zero external API calls.

## 2026-07-15 — Historical evidence warehouse

### Implemented

- Added `npm run v7:history`, a provider-free indexer for every historical register spend ledger,
  immutable run artifact, structured visual judgment, responsive capture digest, canary manifest, and
  human label currently under `output/`.
- Classified evidence fail-closed as `human-gold`, `mechanical-regression`, `judge-only`,
  `operational-only`, or `quarantined-positive`. Every record explicitly has no current release authority.
- Deduplicated carried-forward reviews by exact visual digest and reviewer judgment. Independent reviewers
  remain independent; disagreement remains disputed instead of being averaged into acceptance.
- Made retry joins outcome-aware. A failed ledger attempt that shares its deterministic run ID with a later
  retry cannot borrow the retry's immutable artifact or visual judgment.
- Recorded provider/model/rubric provenance without pooling their scores. The current archive contains 23
  Claude Sonnet 5, 110 Grok 4.3, and 8 Grok 4.5 judged register artifacts.

### Indexed evidence

- 195 register attempts, $19.95819735 measured spend, and 141 immutable judged artifacts.
- 31 mechanical regressions, 113 judge-only negative records, 23 operational-only failures, and 28
  quarantined positive candidates.
- 546 human-label files reduce to 424 unique judgments across 218 exact visual benchmarks: 164 consensus
  release-worthy, 40 consensus rejected, and 14 disputed.
- The generated index and report are under `output/historical-evidence/asa-v7-history-v1/`. Re-running the
  indexer produces the same source digest when the source evidence is unchanged.

### Verification

- Historical evidence unit tests cover run parsing, classification, carry-forward deduplication,
  disagreement, determinism, and fail-closed release authority.
- TypeScript `--noEmit` is clean.
- The local index completed with `externalApiCalls: 0` and source digest
  `sha256:aa583c9511e433f7ddc8569d828b14c3dcd1e77a36f14e1b51d547e20998252a`.

## 2026-07-15 — Current-code register canary acceptance

### Evidence

- Froze `v7-register-canary-v5-current` from the current provider-free runtime: 24 documents across all
  12 registers and both page kinds, with 72 Chromium captures and zero external API calls. Every
  mechanical viewport gate passed.
- Compared the ordered three-viewport digest for every page with all 218 human-gold visual benchmarks in
  the historical evidence index. No exact visual digest matched, so no historical judgment was copied.
- Both independent rubric-v2 reviewers completed all 24 assignments. The final analysis contains 48/48
  fresh judgments and no missing, duplicated, or carried-forward labels.

### Decision

- The unchanged archetype-average canary policy passes all three families. Art Deco Luxe and Brutalist
  Maximalist are 100% release-worthy; Swiss Modernist is 87.5% release-worthy. Fidelity, signature,
  hierarchy/usability, responsive coherence, and genericity all clear their registered thresholds.
- Both Swiss rejections identify the same `zurich-constructive-editorial` visual: its caption truncates at
  medium and wide viewports. This remains explicit non-blocking rollout debt under the approved average
  policy and must not be generalized into acceptance evidence for changed Zurich pixels.
- This canary satisfies the local mechanical and independent-human prerequisites for register-aware
  rollout. It does not silently change deployment configuration: `ASA_V7_REGISTER_MODE=canonical`
  remains the default until an operator explicitly promotes the environment to `measure` or `active`.

### Artifacts

- `output/v7-register-canary-v5-current/canary-manifest.json`
- `output/v7-register-canary-v5-current/historical-match-report.json`
- `output/v7-register-canary-v5-current/human-analysis.json`

## 2026-07-15 — Safe-measure rollout preparation

### Implemented

- Repaired the concordant Zurich Constructive editorial defect from the accepted canary. The black deck
  now owns non-overlapping structural grid columns instead of extending beneath the sibling media panel.
  A Chromium regression checks the deck and every text fragment against the masthead and media boundaries
  at medium and wide widths.
- Made `ASA_V7_REGISTER_MODE=measure` a centralized publication blocker. Automatic direct activation,
  manual `POST /v7/designs/:id/publish`, artifact publishability summaries, and accepted refinement
  activation all use the same policy and report `REGISTER_MODE_MEASURE`.
- Changed the local and deployment-example profiles to `ASA_V7_MODE=shadow`,
  `ASA_V7_REGISTER_MODE=measure`, and `ASA_V7_DISTINCTIVENESS_MODE=measure`. This records agent-authored
  register selection and browser evidence while retaining V6 as the published source and avoiding
  vision-judge calls.
- Exposed distinctiveness and register modes through `/health` so operators can verify the effective
  rollout posture rather than inferring it from deployment configuration.

### Evidence boundary

- The Zurich repair intentionally changes the reviewed visual digest. The prior 48-label canary remains
  valid for its archived pixels, but its Zurich labels cannot be attached to the repaired capture. A
  focused fresh two-reviewer Zurich judgment is required before a later `active` promotion; it does not
  block the fail-closed `measure` rollout.

### Verification

- `npm run test:v7`: 111 passing tests.
- TypeScript `--noEmit`: clean.
- `npm run test:v7-browser`: 49 passing Chromium tests, including direct text-fragment clearance from
  the overlapping Zurich media panel at medium and wide widths.
- `v7-register-canary-v5-measure-repair-v4`: 24 documents and 72 captures passed with zero external API
  calls. Exact visual-digest carry-forward retained 46 labels across 23 pages; both reviewers supplied a
  fresh judgment for `zurich-constructive-editorial`, completing 48/48 labels.
- The unchanged aggregate policy passes: Art Deco Luxe `100%`, Brutalist Maximalist `100%`, and Swiss
  Modernist `93.75%` release-worthy. Both reviewers confirm the caption is complete at all three widths.
- One reviewer rejects the page because `Edition 01` is absent from the 1440px capture while present in
  the DOM and smaller captures; the other reviewer accepts it. This exact-digest disagreement remains
  explicit measure-phase debt and is not a blocker under the registered archetype-average policy.

## 2026-07-15 — Agentic authorship evidence gate

### Implemented

- Added cryptographically bound seed-versus-final authorship evidence to the in-memory authoring result
  and immutable artifact provenance. Accepted operations are classified as style, content, structure,
  component, or asset work; style commitment has an explicit sequence number.
- Added fail-closed `seed-retained`, `agent-authored`, and `failed` classifications. Style commitment alone
  is a retained seed, and a missing required commitment is a failure even when the fallback seed compiles.
- Added calibration-only prompt requirements and baseline/final coverage evidence. Requirements must be
  absent from the deterministic seed and present in the final document to count as author-added evidence.
- Made register calibration stop before visual capture or judging when agentic authorship or prompt
  coverage fails, preventing another deterministic document from consuming a judged treatment cell.
- Added `npm run v7:authoring-pilot`, a zero-provider 24-cell instrumentation pilot spanning every register
  and both supported page kinds.

### Evidence and boundary

- The local pilot passed 24/24 cells and wrote
  `output/calibration/asa-v7-authoring-pilot-v1/authoring-pilot-report.json`.
- The pilot uses a deterministic fixture author. It proves transactional durability, provenance,
  compilation, and rendering; it does not prove that the configured generation model makes useful edits.
- Prior V3/V5 judged register artifacts with zero authoring operations are retained as deterministic
  controls and cannot be counted as agent-authored calibration treatments.

### Next gate

The six-cell real-author/no-vision canary and the 24-cell real-author register panel now pass. Run a
six-cell vision-judged canary over agent-authored outputs before spending on a 72-cell treatment corpus.

## 2026-07-15 — Grok 4.5 author-adapter hardening

- Added a guarded `npm run v7:authoring-canary` command with dry-run default, canonical six-cell matrix,
  append-only ledger, per-run reserve, hard ceiling, resumability, and no vision/browser work.
- Surfaced provider error/abort stops instead of accepting them as no-op authoring and moved metering into
  a `finally` path so budget failures retain usage.
- Forced the governed opening sequence for xAI: accepted `commitStyleChoice`, followed by an accepted
  substantive mutation. State advances only from authoritative tool-result evidence.
- Replaced provider-hostile tuple output with a fixed-length homogeneous array only at the authoring-tool
  boundary; PageDocument retains its local tuple contract.
- Replaced generic `setProps` provider input with a node-discriminated union whose partial prop schema is
  derived from each node's catalog component contract. Tool batches execute sequentially.
- Constrained `setArtistryIntent` to the exact governed signature move for the selected register and page
  family, plus literal evidence-node IDs from the current document.
- The final provider call stopped after `$0.044156`; an earlier 24-tool attempt has unknown spend because
  it predated failure-path metering. No visual calls occurred and no model-quality decision was made.
- Provider-free verification: 114/114 V7 tests pass and TypeScript is clean.

### Repaired canary evidence

- V5 passed four of six cells and isolated the remaining failures to the eight-tool cap; it cost
  `$0.560282` with zero browser and vision calls.
- V6 used the exact artistry schema and a ten-tool allowance. It passed 6/6 cells for `$0.486980`.
- All V6 cells are `agent-authored`, have complete explicit-requirement coverage, and contain five to
  seven substantive accepted operations.
- V5 plus V6 cost `$1.047262` under the user's new `$4` authorization.
- Authoritative report:
  `output/calibration/asa-v7-grok45-authoring-canary-v6/authoring-canary-report.json`.
- This is authoring/contract evidence only; no visual-quality ruling was made.

## 2026-07-15 — Grok 4.5 full register authoring panel

- Extended `v7:authoring-canary` with an immutable `register-panel` mode covering 12 registers ×
  marketing/editorial while retaining canonical-ledger compatibility.
- The panel passed 24/24 accepted cells for `$2.545202` under a `$2.75` ceiling. Five failed first
  attempts cost `$0.484606`; two were connection errors and three were bounded authoring-loop failures.
  Every failed cell passed on one controlled retry.
- All final cells are `agent-authored`, have complete requirement coverage, contain five to eight
  substantive accepted operations, use exact governed signatures, and have 24 unique composition
  fingerprints.
- Added `npm run v7:authoring-panel-smoke` to replay the exact accepted documents through offline local
  Chromium. All 72 narrow/medium/wide captures passed with reduced motion and network isolation.
- No vision calls were made. Authoritative reports are under
  `output/calibration/asa-v7-grok45-authoring-panel-v1/`.

## 2026-07-16 — Agent-authored human canary repair and acceptance

- The first human canary failed only `swiss-gone-feral/marketing`; both reviewers found the same `TRACE`
  metric clipping/caption collision at narrow, medium, and wide viewports.
- Repaired the register-specific metric grid without suppressing overflow, added metric value/caption
  coverage to the offline mechanical detector, and added explicit 390/768/1440 browser regressions.
- Verification passes 114/114 V7 tests and 52/52 V7 browser tests.
- The V2 review packet regenerated three captures, reused fifteen, and carried forward ten human labels
  only across identical visual digests. Both fresh reassessments marked the repair release-worthy with no
  defects.
- The six-cell human canary now passes every archetype under the approved archetype-average policy.
- Authoritative result:
  `output/calibration/asa-v7-agentic-visual-canary-v2/human-analysis.json`.

## 2026-07-16 — Grok 4.5 vision-judge calibration canary

- Added `npm run v7:agentic-canary-judge`, a resumable exact-capture judge harness with digest checks,
  same-page-kind pairwise comparisons, structured provenance, independent-human comparison, diagnostic
  gating, per-cell ledger persistence, and a pre-call spend reserve.
- The six V2 cells completed with six priced Grok 4.5 vision calls for `$0.054588` under the approved
  `$2` ceiling. No generation or browser calls were made.
- Both humans accepted all six cells; Grok rejected all six under the current Phase 3 thresholds. Mean
  model scores were verifier `79.67`, signature `72.67`, and genericity `38.00`.
- The report explicitly records the human-rubric-v2/model-rubric-v1 crosswalk; release-decision agreement
  is authoritative for calibration, while normalized per-dimension differences are descriptive.
- Grok remains a shadow judge. The result blocks promotion of this model/rubric combination and blocks a
  72-cell paid treatment expansion until the human/model disagreement is adjudicated; it does not undo
  the passed mechanical and human gates.
- Authoritative result:
  `output/calibration/asa-v7-agentic-visual-canary-v2/vision-judge-grok45-v1/vision-judge-report.json`.

## 2026-07-16 — Provider-free judge rubric-v2 alignment

- Upgraded the structured visual-judge response with hierarchy/usability, responsive coherence, and a
  non-authoritative release recommendation. Immutable rubric-v1 evidence remains valid and readable.
- Added explicit responsive instructions: stacking and topology changes are not defects by themselves;
  screenshot edges are not proof of missing below-fold content; clipping requires visible content loss;
  and a negative release recommendation requires a major visible blocker.
- Added a fail-closed calibration analyzer. Promotion requires rubric v2, complete decisions, at least six
  positive and three negative human-consensus fixtures, ≥75% positive recall, ≥90% negative recall,
  ≥80% overall agreement, ≤10% false accepts, and negative coverage for every represented archetype.
- Built a digest-verified provider-free fixture panel with six V2 positives and four human-consensus
  negatives. Model-only rejections and duplicate carried labels are excluded.
- Both blinded reviewers rejected the controlled Gatsby display-clipping specimen for the intended
  release-blocking clipped-heading defect while rating its Art Deco fidelity highly. The rebuilt
  ten-fixture panel now has negative coverage across Art Deco Luxe, Brutalist Maximalist, and Swiss
  Modernist and reports `ready-for-rubric-v2-canary`. No model calls or policy-threshold changes occurred.
- Evidence:
  `output/calibration/asa-v7-judge-rubric-v2-fixtures/fixture-manifest.json` and
  `output/calibration/asa-v7-judge-art-deco-negative-v1/canary-manifest.json`.

## 2026-07-16 — Whole-page human-evidence correction

- Audited the certified canary and confirmed that its content-addressed reviewer evidence contained only
  three fixed-height viewport PNGs. A scrollable live preview existed, and the browser capturer generated
  full-page bytes transiently, but neither was part of auditable label coverage. Historical canary labels
  are therefore reclassified as fixed-viewport evidence rather than whole-page release authority.
- Added human rubric v3. Each page now persists three viewport captures, one wide full-page capture, and
  paired narrow/wide crops for every direct PageDocument node. Reviewers must open every evidence view;
  the server rejects a label unless its coverage record exactly matches the complete visual digest.
- Extended the provider-free mechanical gate across all top-level nodes, visitor-text clipping ancestors,
  horizontal section containment, and footer reachability. The new checks exposed and repaired clipped
  metric caps in Zurich Constructive and Contemporary Revival, an over-wide full-bleed media section, a
  rotated Net Art gallery leaving the viewport, and Swiss Gone Feral feature rows clipping at all widths.
- Generated `v7-register-canary-v6-whole-page`: 24 documents and 72 viewport captures, plus 24 full-page
  captures and paired crops for every top-level section. The complete Chromium mechanical gate passes
  with zero external API calls, and the packet contains zero carried-forward labels.
- The prior ten-cell judge panel is paused. Its positive labels remain historical above-fold evidence and
  cannot be promoted or carried into a whole-page judge calibration until the new two-reviewer human gate
  completes.
- Evidence: `output/v7-register-canary-v6-whole-page/canary-manifest.json`.

## 2026-07-17 — Whole-page repair-v3 canary

- The first complete rubric-v3 repair board received all 48 required labels. Art Deco Luxe passed at
  87.5% release-worthy and Brutalist Maximalist at 100%; Swiss Modernist remained fail-closed at 50%,
  with responsive coherence below threshold at 3.375/5. The overall canary therefore did not pass.
- Direct section evidence confirmed three shared defect families: Basel's narrow page spine crossed CTA
  and footer copy, Swiss marketing cards retained a constrained three-column mobile track, and wrapped
  Streamline Moderne/Engraved Stationery story links placed underlines against the following line.
  Zurich's narrow editorial media order was also ambiguous.
- Repaired those families without changing document topology, added feature-card containment checks and
  focused browser regressions, and passed 121 provider-free V7 tests plus 70 Chromium browser tests.
- Froze `v7-register-canary-v6-whole-page-repair-v3` with 24 documents, 72 viewport captures, complete
  full-page/section evidence, and zero external API calls. Exact visual digests retained 32/48 labels;
  eight changed pages require 16 fresh independent judgements.
- Evidence: `output/v7-register-canary-v6-whole-page-repair-v3/canary-manifest.json` and
  `output/v7-register-canary-v6-whole-page-repair-v3/carry-forward-report.json`.

## 2026-07-17 — Consensus mechanical veto and repair-v4

- Repair-v3 restored every archetype-average threshold: Art Deco Luxe and Brutalist Maximalist reached
  100% release-worthy, while Swiss Modernist reached the 75% floor with 4.0 responsive coherence.
- The board is nevertheless not release-authoritative. Both reviewers independently rejected both Basel
  Severe pages for the same wide/medium mechanical defect: the global one-pixel register spine crossed
  article, CTA, feature-heading, and footer glyphs. This violates the plan's requirement that every
  register pass mechanical/accessibility gates even when release decisions are averaged by archetype.
- The canary analyzer now records `consensusMechanicalDefectItemIds` and vetoes promotion whenever two
  independent labels identify a mechanical defect on the same page. Repair-v3 is therefore correctly
  recorded as failed with the two Basel pages listed.
- Removed Basel's global page-spanning ornament while retaining its local hero, feature, and story rails;
  expanded ornament collision checks to actual glyph ranges; and passed 121 V7 plus 70 Chromium tests.
- Froze `v7-register-canary-v6-whole-page-repair-v4` provider-free. Exact digests carried 42/48 labels;
  Basel editorial, Basel marketing, and one antialias-changed Zurich marketing capture require six fresh
  labels before the final decision.

## 2026-07-17 — Whole-page register canary accepted

- Repair-v4 received all 48 required rubric-v3 labels: 42 exact-digest carry-forwards and six fresh
  independent judgements over the two repaired Basel pages and Zurich marketing.
- Every archetype achieved 100% release-worthy. Art Deco Luxe scored 5.0 fidelity, 4.8125 signature,
  4.0 hierarchy, and 4.0 responsiveness; Brutalist Maximalist matched those values; Swiss Modernist
  scored 5.0 fidelity, 4.3125 signature, 4.125 hierarchy, and 4.375 responsiveness. All mean genericity
  scores remained at the required maximum of 2.0.
- No page has a consensus mechanical defect. Both reviewers explicitly confirmed the Basel spine stays
  clear of visitor glyphs at narrow, medium, and wide widths.
- `v7-register-canary-v6-whole-page-repair-v4` is the first accepted complete-page register canary. It
  authorizes the next calibration stage but does not by itself change production thresholds or activate
  register-aware publishing.
- Authority: `output/v7-register-canary-v6-whole-page-repair-v4/human-analysis.json`.

## 2026-07-18 — Complete-page first-pass repair baseline accepted

- Both independent rubric-v3 reviewers completed the repair-v2 board: 144/144 labels over 72 immutable
  register × page-kind × repeat cells, including narrow, medium, wide, wide-full-page, and per-section
  evidence. All 72 pages are consensus accepted with zero disputes and zero consensus mechanical vetoes.
- Art Deco Luxe, Brutalist Maximalist, and Swiss Modernist each pass the approved archetype-average gate.
  Swiss genericity reaches the allowed maximum exactly (`2.0`); every other aggregate has margin.
- Closed the three isolated, non-consensus cleanup notes with bounded CSS and Chromium regressions:
  Swiss-gone-feral category/date separation, Gatsby Maximal wide nav/brand spacing, and Corporate
  International narrow footer-link mark attachment.
- Advanced the unset `ASA_V7_REGISTER_MODE` fallback from `canonical` to `measure`, matching local and
  deployment example profiles. `measure` remains a centralized hard publication blocker; this change
  collects register-aware shadow evidence and does not activate V7 output.
- Kept the automated artistry decision non-authoritative and made machine/human comparison digest-aware.
  Only 13 final human cells retain the machine-judged pixels, and all 13 agree as accepted. The other 59
  changed during repair, including all 25 historical machine rejections, so they cannot be counted as
  false rejects. Recalibration needs fresh repaired-positive and controlled complete-page-negative model
  decisions; the accepted positive board alone is insufficient for safe threshold fitting.
- Authority:
  `output/calibration/asa-v7-complete-page-first-pass-v1/human-review-v3-repair-v2/human-decision-report.json`.

## 2026-07-18 — Soft Organic and Cyberpunk HUD family expansion

- Added two V6-derived families as governed V7 profiles without carrying V6 labels or release authority.
  Soft Organic contains Nursery Quiet, Aurora Electric, Lab Organic, and Toy Clay. Cyberpunk HUD contains
  Milspec Avionics, Street Neon, Corporate Black ICE, and Retro Terminal.
- V7 now exposes five profiles and 20 unique registers across contracts, deterministic selection,
  migration, Storybook controls, API style intent, and the frontend Style Range panel. Each new register
  owns bounded axes, layout grammar, component recipes, signatures, evidence requirements, and targeted
  skill references.
- Added an isolated expression module so the new families materially change composition and component
  arrangement as well as tokens. Soft Organic uses structural radius, breathing islands, specimen grids,
  twilight canvases, and clay modules. Cyberpunk HUD uses acquisition brackets, telemetry rails, split
  trust planes, neon canvas fields, and amber VDU bands. All animated states have composed reduced-motion
  fallbacks.
- Preserved the accepted historical benchmark exactly: `planV7RegisterCalibration` still returns the
  original 12 × 2 × 3 = 72 cells. The expansion is evaluated by a separate provider-free 16-page canary
  and remains measure-only until independent human review passes.
- `output/v7-family-expansion-v1` contains 16 HTML previews, 48 narrow/medium/wide captures, 16 wide
  full-page captures, and paired narrow/wide crops for every top-level section. The offline Chromium gate
  passed with zero external API calls after catching and repairing a navigation-index contrast defect.
- Verification: 130/130 V7 contract/integration tests, 130/130 Chromium tests, clean TypeScript, and the
  complete 16-document provider-free canary.

## 2026-07-18 — Expansion artistry and generated-content repair

- The first two-family review passed Soft Organic's release-worthiness, hierarchy, and responsiveness
  thresholds, but failed signature legibility and genericity. Cyberpunk HUD passed every aggregate except
  genericity, and both reviewers independently identified one Milspec Avionics mechanical defect: CSS-
  generated telemetry overlapped the marketing headline. The board therefore remained fail-closed.
- Replaced generated telemetry with the governed semantic `TelemetryRail` pattern. Its bounded schema,
  four register recipes, accessible definition list, responsive wrapping, and reduced-motion-safe layout
  are shared by all Cyberpunk HUD registers. Generation-time identity fan-out may insert required register
  supplements; exact refinement remains topology-preserving.
- Added an expansion-family invariant that rejects alphanumeric CSS generated content. Pseudo-elements
  may draw ornament only; visitor-facing status and telemetry must remain selectable DOM text covered by
  clipping, contrast, and collision checks.
- Strengthened Nursery Quiet's petal field, Aurora Electric's staggered light canvas, Lab Organic's
  specimen tray, and Street Neon's signal mosaic across both marketing and editorial pages. Toy Clay was
  deliberately unchanged because it already passed as unmistakable.
- Froze `output/v7-family-expansion-repair-v1` with 16 documents, 48 fixed-viewport captures, 16 wide
  full-page captures, complete paired section evidence, and zero external API calls. Its mechanical gate
  passes. Exact visual-digest carry-forward retained only the four Toy Clay reviews; 28 fresh independent
  reviews remain required before the two families can gain release authority.
- Verification: clean TypeScript, 131/131 V7 contract/integration tests, and 130/130 Chromium tests.

## 2026-07-18 — Deterministic glyph-overlap gate

- Added a browser-native `glyph-bounds-v1` mechanical gate before every screenshot. It walks every visible
  visitor text node, assigns a stable DOM owner, measures horizontal token ink with the element's computed
  canvas font metrics, and measures vertical writing per grapheme with rotated ink thickness.
- The gate deterministically rejects visible glyph ink escaping the viewport or governed component,
  clipping by hidden/clip ancestors, glyph-on-glyph intersections, and crossings with explicit governed
  ornament surfaces. It also checks independent painted DOM backgrounds, images, and border strips using
  the browser's actual stacking order, catching empty elements that occlude text. Diagnostics name both
  owners, both text fragments, and the exact intersection and boundary coordinates. Line boxes,
  whitespace, natural font overhang, and painted surfaces behind text are not treated as collisions.
- The smoke report now records the versioned inspector result and glyph/element/ornament counts for every
  viewport. Screenshots cannot be written until the inspector returns an empty finding set.
- The first complete run exposed previously missed Lab Organic article collisions at medium and wide
  widths. Its specimen records now use a number rail with stacked title/prose cells and a bounded medium
  fallback; no reviewer or screenshot comparison was needed to locate the failure.
- Verification: all five families, 20 registers, 40 pages, and 120 narrow/medium/wide captures pass the
  provider-free gate with zero external API calls. The synthetic browser regressions prove deterministic
  text-on-text, clipped-glyph, ornament-crossing, and painted-element occlusion detection. Authority:
  `output/asa-v7-overlap-gate-validation-v1/report.json`.

## 2026-07-18 — Below-fold hit testing and layout-alignment invariant

- Corrected `glyph-element-overlap` stacking checks to convert the inspector's captured rectangles into
  document coordinates, sort intersections by document Y, temporarily scroll each point into the fixed
  viewport, and restore the original scroll exactly once. The viewport is never resized, so `vh` layouts
  retain the geometry being judged. The hit test samples the overlap centroid and inset corners.
- Added a browser regression with occluded text at y=1800 in a 390x844 viewport. It fails against the old
  `elementsFromPoint` call and passes only with the scroll-aware hit test. The existing above-fold,
  glyph/glyph, clipping, and governed-ornament cases remain covered.
- Added the separate `layout-alignment-v1` invariant instead of overloading glyph geometry. Governed
  multi-column containers reject sibling baseline desynchronization, and governed ArticleBody sequences
  reject unexplained heading-to-body dead gaps beyond their computed grid/flex gap and margins. Expressive
  scatter/staircase grids remain outside this invariant unless they opt in with `data-asa-alignment-grid`.
- The corrected overlap gate immediately exposed a real below-fold Street Neon editorial collision at
  768px. Replacing its visually offset second-card transform with layout-participating margin preserves
  the stagger while preventing card paint from occluding the following row; narrow layouts reset it.
- Verification: clean TypeScript, 131/131 V7 tests, 138/138 Chromium tests, and a provider-free five-family
  corpus of 40 documents / 120 captures with zero glyph or alignment findings and zero external API calls.
  Authority: `output/asa-v7-geometry-gate-validation-v1/report.json`.

## 2026-07-18 — Painted-range visibility and family Repair V3

- Visual glyph eligibility no longer treats `aria-hidden` as invisible: ARIA changes accessibility-tree
  semantics, not rendered pixels. Text collection now separates inherited style visibility from owner-box
  dimensions, so a zero-width grid/flex item with a non-empty painted Range remains measurable. Explicit
  governed ornament subtrees remain excluded from ordinary glyph/surface collection and retain their own
  crossing rule.
- Added a zero-width, visibly painted `aria-hidden` collision regression. It reproduces the exact Nursery
  Quiet failure where the decorative index and `SECTION` label shared pixels despite both owner spans
  reporting zero-width element boxes.
- The corrected gate reproduced the human finding as `glyph-glyph-overlap` at the first Nursery story.
  Root cause was CSS specificity: its page-kind-qualified 12-column family rule beat the narrow fallback,
  reducing petal cards to 50px and content boxes to zero width. A page-kind-qualified narrow override now
  produces full-width readable petals for both editorial and marketing.
- Verification: clean TypeScript, 131/131 V7 tests, 139/139 Chromium tests, and all five families / 40
  documents / 120 captures passing with zero external API calls. Authority:
  `output/asa-v7-geometry-gate-validation-v2/report.json`.
- Froze `output/v7-family-expansion-repair-v3` with 16 documents and 48 captures. Exact visual-digest
  carry-forward retained 22/32 reviews. Nursery Quiet marketing/editorial, Street Neon
  marketing/editorial, and Lab Organic marketing require ten fresh independent labels.

## 2026-07-18 — Semantic-row and sibling-overlap gate; family Repair V4

- Extended `layout-alignment-v1` beyond container-top alignment. Horizontally related article columns now
  compare the painted baseline of their corresponding semantic body regions, catching the Lab Organic
  case where CSS Grid row stretching left the second record body 73.7px below its peer even though both
  section boxes began at the same coordinate.
- Added a governed sibling-element overlap invariant for feature and story collections. It uses
  scroll-aware browser hit testing across the intersection rather than rectangle contact alone, so it
  rejects actual painted stacking such as Aurora Electric's 344×24px card collision without treating
  every transformed bounding-box intersection as a defect. Intentional Nursery Quiet petals, Lab Organic
  specimen fields, Toy Clay scatter, and Zurich Constructive poster contact declare explicit bounded
  overlap allowances.
- Repaired Aurora Electric's stagger with layout-participating margin instead of transform displacement.
  Repaired Lab Organic's editorial records with a stable 2:3 inner column grid whose sections align their
  content to the start, preserving the intended asymmetry while synchronizing semantic rows.
- Corrected the human-analysis acceptance predicate to derive the expected family count from the exact
  packet instead of requiring three hard-coded archetypes. A complete two-family board can now pass when
  both declared families satisfy the approved aggregate policy; a partial or empty packet still fails.
- Verification: clean TypeScript, 132/132 V7 contract/integration tests, 141/141 Chromium tests, and all
  five families / 40 documents / 120 captures passing the provider-free geometry gate with zero external
  API calls. Authority: `output/asa-v7-geometry-gate-validation-v3/report.json`.
- Froze `output/v7-family-expansion-repair-v4` with 16 documents and 48 captures. Exact visual-digest
  carry-forward retained 24/32 labels (12 per reviewer). Aurora Electric and Lab Organic marketing and
  editorial pages require eight fresh independent labels before the expansion decision is recomputed.

## 2026-07-18 — Soft Organic and Cyberpunk HUD expansion accepted

- Both independent rubric-v3 reviewers completed Repair V4: 32/32 labels comprising 24 exact-digest
  carry-forwards and eight fresh judgements over Aurora Electric and Lab Organic marketing/editorial.
  The packet is complete and has no consensus mechanical defect.
- Cyberpunk HUD is unanimous at 100% release-worthy, with mean fidelity 4.9375, signature legibility
  4.6875, hierarchy/usability 4.4375, responsive coherence 4.9375, and genericity 2.0.
- Soft Organic passes the approved archetype-average policy at 87.5% release-worthy, with mean fidelity
  4.75, signature legibility 4.3125, hierarchy/usability 4.0625, responsive coherence 4.5, and genericity
  2.0. Reviewer B withheld release on Aurora Electric editorial and Lab Organic editorial with hierarchy
  scores of 3; Reviewer A accepted both. Neither judgement identified a mechanical defect or supplied a
  defect note, so this is bounded aesthetic dissent rather than a repair mandate under the selected policy.
- The two expansion families and all eight registers have therefore earned local release authority. This
  acceptance does not silently advance the global `ASA_V7_REGISTER_MODE`; V7 remains in `measure` until a
  separate activation decision is made.
- Authority: `output/v7-family-expansion-repair-v4/human-analysis.json` (`passed: true`).

## 2026-07-18 — Bauhaus Constructivist and Data Editorial family expansion

- Added two more V6-derived archetype families as governed V7 profiles. Bauhaus Constructivist contains
  Dessau Workshop, Agit Constructivist, Bauhaus-Swiss Inheritor, and Bauhaus Stage. Data Editorial
  contains Broadsheet 1982, Terminal Desk, Scrollytelling Essay, and Swiss Annual Report. V7 now exposes
  seven profiles and 28 unique registers through contracts, deterministic selection, migration,
  Storybook controls, API style intent, and the frontend Style Range panel.
- Gave all eight registers distinct composition grammars rather than palette-only skins. Bauhaus spans
  modular workshop geometry, a red/black diagonal agit field, an inherited visible grid, and a stage-like
  proscenium. Data Editorial spans sourced broadsheet charts, phosphor terminal small multiples, a complete
  static scrollytelling sequence, and a cool annual-report grid.
- Added the governed `DataFigure` component, expanding the catalog to 21 components. Its bounded schema
  supports three to twelve series values plus direct display labels, annotations, source, and methodology.
  All visitor information is semantic DOM text; plot marks are presentation, and reduced-motion layouts
  remain complete without animation. Cross-archetype projection inserts required DataFigure, TelemetryRail,
  or MediaSection evidence without weakening topology-preserving exact refinement.
- Expanded bounded Phase 3 fan-out from six to eight candidates so all seven supported identities can be
  compared while still preventing unbounded provider work. The original 12-register, 72-cell calibration
  plan remains frozen and unchanged; these new families use an isolated provider-free canary until they
  earn independent-human authority.
- The glyph, element-overlap, clipping, contrast, overflow, alignment, accessibility, and reduced-motion
  gates caught seven responsive defects during packet construction, including fragmented Bauhaus display
  type and implicit-grid clipping in two Data registers. Each was repaired before evidence was frozen.
- Verification: clean TypeScript, 132/132 V7 contract/integration tests, 173/173 Chromium tests, the
  isolated 16-document/48-capture packet at `output/v7-family-expansion-bauhaus-data-v1`, and a complete
  seven-family regression of 56 documents / 168 captures at
  `output/asa-v7-seven-family-geometry-validation-v1`. Both smoke runs made zero external API calls.
- Release status: mechanical gates pass, but Bauhaus Constructivist and Data Editorial remain pending
  two independent rubric-v3 human reviews. Existing five-family authority and global `measure` mode are
  unchanged.

## 2026-07-18 — Bauhaus and Data family human-canary Repair V1

- The first 32-label board failed closed despite passing its mechanical smoke. Bauhaus Constructivist
  cleared release-worthiness, fidelity, signature, hierarchy, and responsiveness but missed genericity
  at 2.125; Data Editorial missed release-worthiness at 68.75% and genericity at 2.3125. Both reviewers
  independently found the Agit Editorial page diagonal crossing article glyphs and the Swiss Annual
  Report Editorial issue heading colliding with its summary.
- Enrolled every StoryIndex intro in deterministic governed sibling-overlap inspection and added a
  synthetic browser reproduction for the escaped Swiss collision. Agit Editorial now has an opaque,
  register-owned reading plane with a red signal rail; browser invariants require that shield at narrow
  and wide widths. These close the two exact mechanical escape paths rather than relying on visual review.
- Removed the fallback seed's action label masquerading as an ArticleBody pull quote. Empty “Explore”
  display rows no longer appear in any generated editorial page. Scrollytelling annotations now occupy
  a named two-row grid area anchored beneath their data bar, preserve whole words, and retain direct DOM
  association with the annotated series item.
- Strengthened the page-level composition of Dessau Editorial, Bauhaus-Swiss Editorial, Broadsheet
  Editorial, Scrollytelling, and Swiss Annual Report with register-specific modular rails, story fields,
  chart-led split sequencing, and ledger structure. The repairs remain bounded CSS/layout projections;
  semantic content, governed component schemas, and the historical 72-cell calibration stay unchanged.
- Verification: clean TypeScript, 132/132 V7 contract/integration tests, 179/179 Chromium tests, a
  provider-free 16-document/48-capture repair packet at
  `output/v7-family-expansion-bauhaus-data-repair-v1`, and all seven families / 56 documents / 168
  captures passing at `output/asa-v7-seven-family-geometry-validation-repair-v1` with zero external API
  calls.
- Exact visual-digest carry-forward retained 12/32 labels for six unchanged marketing pages. Ten changed
  pages require 20 fresh independent reviews before the expansion decision can be recomputed.

## 2026-07-19 — Bauhaus and Data family human-canary Repair V2

- Repair V1's complete 32-label board moved Bauhaus Constructivist above every archetype-average threshold.
  Data Editorial cleared release-worthiness, fidelity, signature, hierarchy, and responsiveness, but its
  mean genericity remained 2.0625 against the maximum 2.0. Reviewer B identified both Scrollytelling pages
  as polished but compositionally familiar. The same review also exposed two non-consensus media defects:
  Agit's clipped polygon sliced its own right frame edge, and Dessau's 18rem placeholder failed to fill its
  governed 32rem wide frame.
- Removed the frame from Agit's clipped poster plane while retaining the diagonal composition. Dessau now
  resolves one responsive media-height variable for both frame and placeholder, so its geometry fills the
  wide and narrow containers. Browser regressions assert viewport-safe unframed Agit media and full-frame
  Dessau artwork at 390 and 1440 pixels.
- Reauthored Scrollytelling as an offset chapter-spine system at wide widths: the navigation, opening,
  figure, statistics, narrative, index/CTA, and footer occupy a deliberate sequence of distinct horizontal
  alignments around a persistent signal rail. Below 980px the rail is removed and every chapter returns to
  a bounded single-column reading order. The static chart, semantic DOM, reduced-motion behavior, and
  governed component topology remain unchanged.
- Verification: clean TypeScript, 132/132 V7 contract/integration tests, 185/185 Chromium tests, a
  provider-free 16-document/48-capture packet at
  `output/v7-family-expansion-bauhaus-data-repair-v2`, and all seven families / 56 documents / 168 captures
  passing at `output/asa-v7-seven-family-geometry-validation-repair-v2`, with zero external API calls.
- Exact visual-digest carry-forward retained 20/32 labels across ten unchanged pages. Agit, Dessau, and
  Scrollytelling marketing/editorial pages changed. Two independent GPT-5.6 Luna reviewer stand-ins then
  supplied all 12 fresh judgements after opening every required evidence view; all six changed pages were
  release-worthy for both reviewers with no categorical defects.
- The completed 32-label authority at
  `output/v7-family-expansion-bauhaus-data-repair-v2/human-analysis.json` passes both families. Bauhaus
  Constructivist achieved 100% release-worthiness, fidelity 5.0, signature 4.8125, genericity 1.375,
  hierarchy 4.6875, and responsiveness 4.5625. Data Editorial achieved 100% release-worthiness, fidelity
  5.0, signature 4.5, genericity 1.6875, hierarchy 4.75, and responsiveness 4.625. There were no consensus
  mechanical defects. This is agent-review canary authority; it should remain distinguishable from a board
  labeled by independent people in external release claims.

## 2026-07-19 — Technical Blueprint and Solarpunk family expansion V1

- Added Technical Blueprint and Solarpunk as governed V7 archetype families, bringing the runtime to nine
  profiles and 36 unique registers. Technical Blueprint contains Patent Figure, Aerospace Vellum,
  Instrument Spec, and Naval Survey. Solarpunk contains Cathedral Glass, Ghibli Pastoral, Workshop
  Almanac, and Verdigris Industrial. All eight registers are exposed through deterministic selection,
  migration, API style intent, Storybook controls, and the frontend Style Range panel.
- Implemented distinct marketing and editorial composition grammars for every register. Technical
  Blueprint spans engraved patent sheets, cyanotype aerospace plans, orange instrument service manuals,
  and bathymetric survey layouts. Solarpunk spans ceremonial stained glass, open pastoral fields,
  hand-kept workshop almanacs, and copper/verdigris industrial systems.
- Expanded bounded Phase 3 visual fan-out from eight to ten candidates so all nine supported family
  identities can participate in cross-archetype comparison. The deterministic candidate builder now
  supplements canonical projections with every required governed evidence component and binds the
  required signature move to the requested page kind, closing a real Technical Blueprint Phase 3
  compilation gap. Immutable capture archives now admit up to 256 entries for the larger evidence set.
- Strengthened the mechanical contract with per-family composition-fingerprint uniqueness tests, a full
  three-viewport browser matrix for the eight new registers, glyph-bound and layout-alignment inspection,
  and a direct editorial-folio non-overlap regression. Responsive fixes cover Technical display type,
  editorial folio placement, implicit Instrument/Ghibli/Workshop grids, Solar button geometry, and
  register-specific contrast tokens.
- Verification: 133/133 V7 contract and integration tests, 265/265 Chromium tests, and an isolated
  provider-free packet of 16 documents / 48 captures at
  `output/v7-family-expansion-blueprint-solarpunk-v1`, all with zero external API calls. The complete
  nine-family regression also passes 72 documents / 216 narrow, medium, and wide captures at
  `output/asa-v7-nine-family-geometry-validation-v1`, with zero external API calls.
- Release status: all mechanical, accessibility, responsive, and deterministic distinctiveness checks
  pass. Technical Blueprint and Solarpunk still require two complete independent rubric-v3 review boards;
  this expansion does not silently change the global register mode or the authority of earlier families.

## 2026-07-20 — Technical Blueprint and Solarpunk agent-review board V1

- Two isolated GPT-5.6 Sol visual-review agents completed the blinded rubric-v3 board as stand-ins after
  the requested GPT-5.6 Luna model was unavailable in the active agent runtime. Both agents passed rubric
  calibration, inspected every required whole-page, viewport, and paired section view, and submitted
  32/32 fresh labels with complete evidence coverage. No labels were carried forward.
- Technical Blueprint passes the approved archetype-average policy with 93.75% release-worthiness,
  fidelity 4.6875, signature legibility 4.5625, genericity 1.6875, hierarchy/usability 4.1875, and
  responsive coherence 3.875. Reviewer B rejected Naval Survey editorial because its wide story cards
  constrain text into near-vertical columns; Reviewer A accepted it. The family aggregate still passes,
  but the concrete layout finding should be repaired.
- Solarpunk does not pass. Its 87.5% release-worthiness clears the rate threshold, but fidelity 3.75,
  signature legibility 3.875, and genericity 2.375 miss their respective 4.0, 4.0, and maximum-2.0 gates.
  Reviewer A rejected both Workshop Almanac pages for generic composition and weak family/register
  identity. Reviewer B accepted them, while independently rating Cathedral Glass and Ghibli Pastoral as
  familiar or only moderately distinctive. The evidence therefore indicates a family-wide expression
  weakness rather than a single broken page.
- There are no consensus mechanical vetoes. The overall packet fails closed because Solarpunk misses the
  artistry thresholds. Technical Blueprint and Solarpunk remain outside release authority and global
  register activation is unchanged. Authority:
  `output/v7-family-expansion-blueprint-solarpunk-v1/human-analysis.json` (`passed: false`).

## 2026-07-20 — Technical Blueprint and Solarpunk Repair V2

- Corrected Naval Survey editorial at the grammar boundary. Its three-track record grid had been applied
  to each list item even though the list item contains one article, collapsing that article into the 4rem
  index track. The list item is now a normal block and the inner article owns explicit index, heading, and
  summary tracks. A 1440px regression requires every heading track to be at least 190px, every summary
  track to be at least 280px, and both glyph and alignment inspectors to remain clean.
- Replaced the shared abstract Solarpunk media treatment with four register-owned living systems:
  Cathedral Glass uses a rose-window/nave field; Ghibli Pastoral uses separate cultivated-land and water
  landscapes; Workshop Almanac uses ruled specimen sheets, seed marks, indexed field records, and a
  tool-led ledger composition; Verdigris Industrial uses a copper turbine/greenhouse lattice. A browser
  contract requires all four computed media/layout fingerprints to remain distinct.
- Reworked Workshop marketing and editorial collections from generic rounded cards into an indexed
  field-note grid with a fixed section rail at wide widths and a clean single-column narrow fallback.
  Ghibli records now follow a bounded landscape rhythm, while Cathedral and Verdigris carry their own
  register-specific structural fields across the complete page.
- Verification: clean TypeScript, 133/133 V7 contract and integration tests, 267/267 Chromium tests, and
  the focused provider-free packet of 16 documents / 48 captures at
  `output/v7-family-expansion-blueprint-solarpunk-repair-v2`. The complete nine-family regression also
  passes 72 documents / 216 captures at `output/asa-v7-nine-family-geometry-validation-repair-v2`. Both
  runs made zero external API calls and reported no glyph or alignment findings.
- Exact visual-digest carry-forward retained 14/32 labels: seven unchanged Technical Blueprint pages for
  both reviewers. All eight Solarpunk pages plus Naval Survey editorial changed and require 18 fresh
  independent rubric-v3 judgements. Authority:
  `output/v7-family-expansion-blueprint-solarpunk-repair-v2/carry-forward-report.json`.

## 2026-07-20 — Technical Blueprint and Solarpunk Repair V2 accepted

- Two isolated GPT-5.6 Sol reviewer stand-ins completed all 18 fresh judgements over the nine changed
  pages after inspecting every required whole-page, viewport, and paired section view. Together with 14
  immutable exact-digest carry-forwards, the authority contains 32/32 labels with complete rubric-v3
  evidence coverage, no missing items, and no consensus mechanical vetoes.
- Both reviewers accepted every changed page. Naval Survey editorial's index, heading, and summary tracks
  are now readable at wide and narrow widths. Cathedral Glass, Ghibli Pastoral, Workshop Almanac, and
  Verdigris Industrial each present a distinct responsive signature rather than the former shared abstract
  media system.
- Solarpunk passes with 100% release-worthiness, mean fidelity 4.5, signature legibility 4.625, genericity
  1.75, hierarchy/usability 4.0, and responsive coherence 4.5. Technical Blueprint passes with 100%
  release-worthiness, fidelity 4.8125, signature legibility 4.6875, genericity 1.625,
  hierarchy/usability 4.3125, and responsive coherence 4.125.
- Technical Blueprint and Solarpunk therefore earn local agent-review canary authority. This remains
  explicitly distinguishable from a board labeled by independent people and does not silently change the
  global `ASA_V7_REGISTER_MODE`. Authority:
  `output/v7-family-expansion-blueprint-solarpunk-repair-v2/human-analysis.json` (`passed: true`).

## 2026-07-20 — Collage Motion and Y2K Vaporwave family expansion V1

- Added Collage Motion and Y2K Vaporwave as governed V7 archetype families, bringing the runtime to
  eleven profiles, 44 unique registers, and 88 deterministic marketing/editorial seeds. Collage Motion
  contains 1963 Art Department, Punk Zine, Contemporary Studio, and Scrapbook Warm. Y2K Vaporwave
  contains Corporate 1997, Mall-Goth Vaporwave, Millennium-Bug Chrome, and Geocities Maximalism.
- Implemented eight responsive composition grammars rather than palette-only projections. Collage
  registers use bounded physical-paper planes, paste-up boards, torn editorial fields, indexed studio
  systems, and warm scrapbook layers. Y2K registers use governed operating-system chrome, desktop
  windows, folios, web-era navigation, chrome panels, and register-specific media treatments.
- Expanded bounded Phase 3 visual fan-out from ten to twelve candidates so all eleven supported family
  identities participate in cross-archetype comparison. The glyph inspector narrowly excludes only the
  duplicate, animated, `aria-hidden` ticker track; visibly painted `aria-hidden` text remains measured.
- Strengthened contracts with register-default validation, migration coverage, distinct composition
  fingerprints for both page kinds, all eight three-viewport register identities, glyph and alignment
  inspection, safe responsive folios, bounded motion, and reduced-motion fallbacks.
- Verification: clean core and web TypeScript, 133/133 V7 contract and integration tests, and 315/315
  Chromium tests. The isolated provider-free packet passes 16 documents / 48 captures at
  `output/v7-family-expansion-collage-y2k-v1`. The complete eleven-family regression passes 88 documents /
  264 narrow, medium, and wide captures at `output/asa-v7-eleven-family-geometry-validation-v1`. Both
  paths made zero external API calls and reported no glyph, alignment, accessibility, unsafe-link,
  overflow, broken-asset, or reduced-motion findings.
- Release status: the mechanical and deterministic gates pass. Collage Motion and Y2K Vaporwave still
  require two complete independent rubric-v3 review boards. This expansion does not silently change the
  global `ASA_V7_REGISTER_MODE` or the authority of previously accepted families.

## 2026-07-20 — Collage Motion and Y2K Vaporwave agent-review board V1

- Two isolated GPT-5.6 Sol visual-review agents completed the blinded rubric-v3 board as stand-ins because
  the requested GPT-5.6 Luna model was unavailable in the active agent runtime. Both passed calibration,
  inspected every required whole-page, viewport, and paired section view, and submitted 32/32 fresh
  labels with complete evidence coverage. No labels were carried forward.
- The archetype-average artistry metrics pass for both families. Collage Motion achieved 75%
  release-worthiness, fidelity 4.125, signature legibility 4.0, genericity 1.75,
  hierarchy/usability 3.625, and responsive coherence 4.25. Y2K Vaporwave achieved 100%
  release-worthiness, fidelity 4.1875, signature legibility 4.25, genericity 2.0,
  hierarchy/usability 4.0, and responsive coherence 4.8125.
- Both reviewers independently rejected Punk Zine editorial for the same mechanical defect: the black
  masthead polygon obscures live deck copy across responsive views, with narrow evidence also losing
  edition metadata. Reviewer A additionally rejected both 1963 Art Department pages for weak
  archetype/signature correspondence; Reviewer B judged those pages strongly faithful.
- The packet therefore fails closed despite both family aggregates passing, because
  `punk-zine-editorial` has a consensus mechanical veto. Collage Motion and Y2K Vaporwave remain outside
  release authority and global register activation is unchanged. Authority:
  `output/v7-family-expansion-collage-y2k-v1/human-analysis.json` (`passed: false`).

## 2026-07-20 — Collage Motion and Y2K Vaporwave Repair V2/V3 accepted

- Repair V2 moved Punk Zine editorial's folio and deck onto explicit opaque pasted-paper surfaces above
  the register's black masthead polygon. This restored the deck and edition metadata at all three
  viewports, but both independent reviewers found the headline still disappeared into the polygon at the
  768px medium viewport. The packet remained rejected rather than averaging away the new consensus
  defect.
- Repair V3 gives the medium headline its own bounded cream/red paper strip. A three-viewport browser
  regression now measures the actual headline, deck, and edition glyph runs against their opaque material
  bounds; it also caught and corrected brush-font ascenders extending beyond the nominal line box.
- Exact evidence-digest carry-forward retained 30/32 labels. Both reviewers independently inspected the
  changed Punk Zine editorial evidence and accepted it with no defects, confirming complete headline,
  deck, and metadata legibility at narrow, medium, and wide widths.
- The accepted authority contains 32/32 labels: 30 immutable carry-forwards and two fresh judgements,
  with no consensus mechanical defects. Collage Motion passes with 87.5% release-worthiness, fidelity
  4.125, signature legibility 4.0, genericity 1.75, hierarchy/usability 3.875, and responsive coherence
  4.625. Y2K Vaporwave passes with 100% release-worthiness, fidelity 4.1875, signature legibility 4.25,
  genericity 2.0, hierarchy/usability 4.0, and responsive coherence 4.8125.
- Verification: clean core and web TypeScript, 133/133 V7 contract and integration tests, 318/318
  Chromium tests, an isolated provider-free 16-document / 48-capture packet at
  `output/v7-family-expansion-collage-y2k-repair-v3`, and a complete provider-free 88-document /
  264-capture eleven-family gate at `output/asa-v7-eleven-family-geometry-validation-repair-v3`.
- Collage Motion and Y2K Vaporwave therefore earn local agent-review canary authority. This remains
  distinguishable from a board labeled by independent people and does not silently change the global
  `ASA_V7_REGISTER_MODE`. Authority:
  `output/v7-family-expansion-collage-y2k-repair-v3/human-analysis.json` (`passed: true`).

## 2026-07-20 — Editorial Kinetic and Living Poster family expansion V1

- Added Editorial Kinetic and Living Poster as governed V7 archetype families, bringing the runtime to
  thirteen profiles, 52 unique registers, and 104 deterministic marketing/editorial seeds. Editorial
  Kinetic contains Broadsheet Motion, Riso Zine, Data Essay Motion, and Literary Quarterly. Living Poster
  contains Bass Modernist, A24 Hushed, Trailer-House Maximal, and Archival Print.
- Implemented eight responsive composition grammars rather than palette projections. Editorial Kinetic
  owns broadsheet columns, two-ink physical-zine fields, data-led reading sequences, and quiet literary
  spreads. Living Poster owns cut-paper title frames, held indie-film key frames, trailer bands, and
  archival-emulsion programs. The static composition remains complete without animation; governed
  optical motion has explicit reduced-motion fallbacks.
- Expanded bounded Phase 3 visual fan-out to fourteen candidates so all thirteen supported family
  identities participate in cross-archetype comparison. Profile-aware selection, canonical migration,
  register defaults, UI controls, and Storybook controls now expose all eight registers.
- Full-page inspection found and repaired defects absent from synthetic above-the-fold fixtures: whole-word
  headline fragmentation, narrow and medium gallery overflow, an invalid two-column/12-line masthead
  coordinate system, Riso navigation-index contrast, broadsheet story/footer/folio collisions, and bounded
  title measures across the poster family. These repairs are encoded at family/register breakpoints rather
  than captured as one-off screenshot exceptions.
- Verification: clean core and web TypeScript, 133/133 V7 contract and integration tests, and 368/368
  Chromium tests. The isolated provider-free packet passes 16 documents / 48 captures at
  `output/v7-family-expansion-editorial-poster-v1`. The complete thirteen-family regression passes
  104 documents / 312 narrow, medium, and wide captures at
  `output/asa-v7-thirteen-family-geometry-validation-v1`. Both paths made zero external API calls and
  reported no glyph, alignment, accessibility, unsafe-link, overflow, broken-asset, or reduced-motion
  findings.
- Release status: mechanical and deterministic gates pass. Editorial Kinetic and Living Poster still
  require two complete independent rubric-v3 review boards; no global register-mode or production
  authority change is implied by this provider-free expansion packet.

## 2026-07-20 — Fantasy Mythic and Neubrutalism Pop family expansion V1

- Added Fantasy Mythic and Neubrutalism Pop as governed V7 archetype families, bringing the runtime to
  fifteen profiles, 60 unique registers, and 120 deterministic marketing/editorial seeds. Fantasy Mythic
  contains Illuminated Manuscript, Ember Gloom, Ink Cavern, and Heroic Cartography. Neubrutalism Pop
  contains Candy Shop Maximal, Riso Print Restrained, Corporate Punk, and Toybox Rounded.
- Implemented eight register-specific composition grammars. Fantasy Mythic spans ceremonial manuscript,
  cinematic ember tableau, subterranean index, and mapped lore systems without reusing Solarpunk's
  Ghibli register. Neubrutalism Pop spans chromatic shop-board, bounded two-ink print, severe corporate
  ledger, and rounded toy-object systems with hard keylines, zero-blur shadows, and pressable controls.
- Expanded bounded Phase 3 fan-out to sixteen candidates so all fifteen supported family identities
  participate in every cross-archetype comparison. Canonical migration, deterministic selection,
  profile recipes, UI controls, Storybook controls, artifact capture bounds, and visual-judge batch
  bounds now include the new families.
- The real-content corpus caught and repaired issues beyond the synthetic fixtures: manuscript and map
  navigation contrast, medium cinematic and pop headline measures, heavy-display glyph leading, Riso
  accent contrast, Toybox gallery overflow and folio contact, and Corporate Punk editorial rows whose
  content was technically in bounds but visually compressed. All repairs are encoded as governed family
  or register breakpoints rather than screenshot exceptions.
- Verification: clean core and web TypeScript, 133/133 V7 contract and integration tests, 419/419 V7
  Chromium tests, and 21/21 Storybook tests. The isolated provider-free packet passes 16 documents / 48
  captures at `output/v7-family-expansion-fantasy-pop-v13`, with complete wide full-page and paired
  section evidence and zero external API calls. The complete fifteen-family regression passes 120
  documents / 360 narrow, medium, and wide captures at
  `output/asa-v7-fifteen-family-geometry-validation-v1`, also with zero external API calls.
- Release status: mechanical, accessibility, and deterministic gates pass. Fantasy Mythic and
  Neubrutalism Pop still require two complete independent rubric-v3 review boards; this expansion does
  not change global register mode or production authority.

## 2026-07-21 — Fantasy Mythic and Neubrutalism Pop repair V5

- The first complete review board rejected both families at 62.5% release-worthiness. Fantasy Mythic's
  Illuminated Manuscript, Ink Cavern, and Heroic Cartography registers lacked sufficiently legible
  register-specific signatures; Neubrutalism Pop's Candy Shop Maximal, Riso Print Restrained, and
  Toybox Rounded registers allowed narrow media shadows to collide with captions.
- Rebuilt the three weak Fantasy signatures as materially different systems: manuscript illumination
  gains parchment fields, geometric medallions, miniature media, and decorated card corners; Ink Cavern
  gains deep-indigo cavern architecture, gold rules, arched surfaces, and ink-pool media; Heroic
  Cartography gains contour fields, routes, map points, compass metrics, and mapped ledger composition.
- Added deterministic narrow caption clearance for the three affected Pop registers. Six browser tests
  measure the real frame, hard-shadow, caption, and figure bounds at 390px; three additional tests assert
  the repaired Fantasy signature evidence and glyph containment.
- Verification: 133/133 V7 contract and integration tests, 428/428 Chromium tests, 21/21 Storybook
  tests, and a provider-free 16-document / 48-capture repair packet at
  `output/v7-family-expansion-fantasy-pop-repair-v5`. Visual inspection covered complete wide pages for
  all repaired Fantasy registers and the six repaired narrow Pop media/gallery sections.
- Exact evidence-digest carry-forward retained eight prior labels covering the byte-identical Ember Gloom
  and Corporate Punk pages. The remaining twelve changed pages require 24 fresh rubric-v3 judgements.
  No family receives release authority until that reduced board is complete and passes the existing
  archetype-average thresholds.
- The completed board contains 32/32 labels: eight exact-digest carry-forwards and 24 fresh judgements.
  It reports no consensus mechanical defect, and both families clear the release-worthiness, fidelity,
  signature-legibility, hierarchy/usability, and responsive-coherence gates. Fantasy Mythic reaches
  93.75% release-worthiness with fidelity 4.375 and signature legibility 4.125; Neubrutalism Pop reaches
  100% release-worthiness with fidelity 4.5625 and signature legibility 3.9375.
- The packet remains rejected solely by the genericity gate. Fantasy Mythic averages 2.125 and
  Neubrutalism Pop 2.5625 against the required maximum of 2.0. Review rationales repeatedly identify the
  shared hero/cards/CTA-or-report/footer topology as the remaining source of familiarity, even where the
  register styling is unmistakable. One reviewer also found a broken alignment in Illuminated
  Manuscript's marketing CTA; it is not a consensus veto, but the next repair must address it rather than
  average it away. Authority remains withheld. Analysis:
  `output/v7-family-expansion-fantasy-pop-repair-v5/human-analysis.json` (`passed: false`).

## 2026-07-21 — Fantasy Mythic and Neubrutalism Pop composition repair V1

- Repaired the V5 board's sole family-level failure at the document-composition layer rather than adding
  more surface styling. Each of the eight registers now commits explicit component variants and a
  register-owned marketing/editorial section sequence. Six weak registers also project distinct wide
  spatial grammars: cavern portal/index, cartographic manifest/field, candy gallery/shop board, Riso
  proof rail, corporate ledger/work area, and toybox object tray.
- Replaced the former composition fingerprint with an identity-free ordered component/variant/slot-tree
  digest. Archetype names, register ids, axes, and signature labels can no longer make identical document
  structures appear distinct. The stronger gate exposed four pre-existing collisions outside this pair;
  Metropolis Noir editorial, Naval Survey editorial, and both Archival Print page kinds now have distinct
  governed sequences as well.
- Corrected Illuminated Manuscript's marketing CTA alignment and encoded line-edge measurement at narrow
  and wide widths. Production-token smoke subsequently found and converted into browser regressions an
  Ink Cavern headline fragment, Candy/Riso side-panel content-box pressure, and Toybox display-line and
  panel-boundary contact. Full-page audit also replaced squeezed three-line rail actions in Riso,
  Corporate Punk, and Toybox with non-shrinking single-line controls without removing the narrow CTA rail.
- Verification passes clean TypeScript, 133/133 V7 contract and integration tests, 452/452 Chromium
  tests, and 21/21 Storybook tests. The immutable provider-free packet at
  `output/v7-family-expansion-fantasy-pop-composition-repair-v1` contains 16 documents, 48 viewport
  captures, complete wide full pages, paired narrow/wide section evidence, zero external API calls, and
  no glyph, alignment, overflow, contrast, unsafe-link, broken-asset, or reduced-motion findings.
- Exact visual-evidence carry-forward retained only the four labels for byte-identical Ember Gloom pages.
  The other fourteen pages changed and require 28 fresh rubric-v3 judgements. Release authority remains
  withheld until both independent reviewers complete that reduced board and the existing family-average
  thresholds pass.

## 2026-07-21 — Fantasy Mythic and Neubrutalism Pop composition repair V2

- Replaced Riso Print Restrained's residual split-hero/card stack with a governed two-sheet imposition
  document. Both page kinds now commit a static proof ticker, an eight/four column seam, registration
  marks, and ruled proof annotations. Marketing pairs hero/features and media/CTA across the seam;
  editorial holds a story proof rail beside the masthead, media field, and full-width reading sheet.
  The register contract now requires `Ticker/status` plus `FeatureGrid/ruled-list` or
  `StoryIndex/proof-ledger`, so the signature is present in the durable document and composition
  fingerprint rather than CSS alone.
- Closed the three independent whole-page geometry findings from the V1 board: Illuminated Manuscript
  suppresses the upper-left editorial illumination at narrow width so `Edition 01` remains clear;
  Corporate Punk gives story metadata a stable seven-rem vertical folio column; and Toybox Rounded
  presents both wide gallery cards in a contained two-column object tray instead of clipping the second
  card and caption in a horizontal scroller.
- Added production-browser regressions for the Riso proof topology and glyph bounds, manuscript
  ornament/folio clearance, Corporate Punk metadata separation, and complete Toybox gallery containment.
  Verification passes TypeScript/build, 133/133 V7 contract and integration tests, 458/458 Chromium
  tests, and 21/21 Storybook tests.
- The immutable provider-free packet at
  `output/v7-family-expansion-fantasy-pop-composition-repair-v2` contains 16 documents, 48 viewport
  captures, complete wide full pages, paired narrow/wide section evidence, zero external API calls, and
  zero glyph-bounds or alignment findings. Exact visual-evidence carry-forward retained 18 labels across
  nine unchanged pages; seven changed pages require 14 fresh rubric-v3 judgements. Release authority
  remains withheld until both reduced boards complete and the family-average policy is re-evaluated.

### V2 human-review result

- Both rubric-v3 boards are complete: 32/32 labels, comprising 18 exact visual-evidence carry-forwards
  and 14 fresh judgements. Fantasy Mythic passes with 100% release-worthiness, 4.625 fidelity, 4.5
  signature legibility, 1.9375 genericity, 4.3125 hierarchy/usability, and 4.75 responsive coherence.
- Neubrutalism Pop passes every threshold except genericity: 93.75% release-worthiness, 4.4375 fidelity,
  4.0625 signature legibility, 2.3125 genericity, 4.0625 hierarchy/usability, and 4.8125 responsive
  coherence. Reviewer A rated all eight Pop pages at genericity 2. Reviewer B retained 2 for the three
  unchanged Candy/Corporate pages but rated all five freshly reviewed Riso, Toybox, and Corporate
  editorial pages at 3. The family is five score-points above the aggregate ceiling.
- Reviewer B also rejected Riso Print Restrained editorial for a wide-only collision in the StoryIndex
  introduction: the oversized `Inside the issue` heading crosses into the adjacent intro paragraph. The
  narrow reflow is clean, and the second reviewer did not veto it, so it is not a consensus mechanical
  defect under the analyzer policy; the screenshot is nevertheless direct evidence of a real defect and
  must be repaired. The browser glyph gate's clean result exposes a detection gap for visitor-copy
  collisions inside a governed overlap container.
- Overall packet status remains rejected (`passed: false`). Fantasy Mythic has human authority for this
  canary, while Neubrutalism Pop remains withheld pending a bounded composition/distinctiveness repair
  and a regression for the missed intra-component collision. Analysis:
  `output/v7-family-expansion-fantasy-pop-composition-repair-v2/human-analysis.json`.

## 2026-07-21 — Calibration instrument V2

- Root-cause inspection confirmed that the reviewed Riso defect was not a literal glyph intersection.
  The wide Editorial `StoryIndex` declares a 40px two-column gutter, but the oversized `issue` word
  consumes 37.8px of it and leaves only 2.2px before `Reports,`. The former glyph gate correctly reported
  no ink intersection while remaining blind to this visually collapsed reading boundary.
- Upgraded the browser-native detector to `glyph-bounds-v2`. It now emits a distinct
  `glyph-layout-clearance` finding when text in separate direct branches of a grid or flex layout erodes
  its declared row or column gap below a bounded 4–8px minimum. Literal intersections remain
  `glyph-glyph-overlap`; the new finding does not inflate every glyph rectangle or weaken the existing
  overlap semantics. Findings are deduplicated per layout-branch pair and axis.
- Added synthetic positive and negative controls for a collapsed 40px gutter and a healthy 40px gutter.
  The production browser corpus also asserts the exact reviewed Riso failure as a negative control:
  `issue` / `Reports,`, 2.2px actual clearance versus an 8px minimum.
- A complete 60-register × two-page-kind × three-viewport audit bounded the detector's spread. It found
  only the reviewed Riso editorial defect plus three repeated Data Essay Motion editorial metadata gaps
  (`01`/`02`/`03` beside `Section`, 2.5px versus 4px) and one Scrollytelling Essay editorial footer gap
  (`Common` beside `Edition`, 1.1px versus 8px). Those are explicit known-negative regressions; every
  other audited register/page/viewport remains clear. The full Chromium suite passes 460/460 by asserting
  those exact failures rather than treating the affected pages as mechanically clean.
- All packets generated with `glyph-bounds-v1`, including the composition-repair V2 review packet, retain
  authority for their actual pixels, human labels, literal overlaps, clipping, overflow, and other
  recorded checks. They do not carry clearance authority under V2. No additional distinctiveness round
  should begin until the five V2 clearance findings are repaired, the provider-free smoke corpus is
  regenerated with `glyph-bounds-v2`, and the repaired pages receive fresh digest-bound review labels.

### Instrument V2 repair outcome

- Repaired all five affected layout branches without weakening the detector or flattening the register
  grammars. Riso Print Restrained stacks the intro heading and paragraph within its narrow wide-screen
  proof rail; Data Essay Motion increases the tracked metadata gutter; and Scrollytelling Essay presents
  its narrow colophon as a vertical footer rather than forcing the display brand beside its link groups.
- Converted every known-negative production assertion back to a zero-finding gate and added structural
  checks for Riso's stacked proof intro, Data Essay's metadata gap, and Scrollytelling's one-column
  colophon. Verification passes clean TypeScript, the focused 20-test browser slice, and the complete
  460/460 Chromium suite.
- The bounded provider-free repair packet at `output/v7-calibration-instrument-v2-repair-v1` contains 24
  documents and 72 viewport captures across Data Editorial, Editorial Kinetic, and Neubrutalism Pop. Its
  report declares `glyph-bounds-v2`, records zero glyph or alignment findings, and made zero external API
  calls.
- The complete provider-free authority packet at
  `output/asa-v7-fifteen-family-geometry-validation-v2` passes all 15 archetype families, 60 registers,
  120 marketing/editorial documents, and 360 viewport captures under the same V2 instrument with zero
  glyph or alignment findings and zero external API calls.
- Multi-source exact-digest carry-forward retained 38/48 rubric-v3 labels from the three previously
  reviewed family packets. Five pages require ten fresh labels: Data Essay Motion editorial, Riso Print
  Restrained editorial, both Scrollytelling Essay page kinds, and Toybox Rounded editorial. Toybox is
  included because its current visual digest no longer matches its reviewed evidence; the discrepancy is
  preserved rather than imputed. A new distinctiveness round remains gated only on those fresh labels.

### Instrument V2 human-review result

- Both boards are complete with 48/48 rubric-v3 labels: 38 exact-digest carry-forwards and ten fresh
  decisions. There are no missing labels and no analyzer-classified consensus mechanical defects.
  Editorial Kinetic passes. Data Editorial and Neubrutalism Pop fail only the aggregate genericity ceiling,
  each at 2.1875 against the required maximum of 2.0.
- The fresh repair evidence is stronger than the family aggregate suggests. Riso Print Restrained
  editorial and Toybox Rounded editorial are unanimously release-worthy and score genericity 2 from both
  reviewers. Their clearance and digest-mismatch review obligations are closed.
- Both reviewers independently describe the same wide Data Essay Motion editorial defect: story headings
  and summaries are squeezed into a narrow fraction of otherwise wide cards, producing excessive wrapping
  and dead space. Reviewer A marked `weak-hierarchy` but still released it; Reviewer B marked
  `broken-layout` and `responsive-collapse` and rejected it. The current analyzer's exact defect-tag
  intersection therefore reports no consensus mechanical defect even though the rationales agree on the
  underlying geometry. The page requires repair rather than being averaged away.
- Both Scrollytelling Essay page kinds are release-worthy and mechanically clean, but all four fresh labels
  score genericity 3. Reviewers consistently describe the rail + chart + familiar content skeleton as a
  reused data-journalism system. Reducing those four scores to 2 after a genuine composition repair would
  bring Data Editorial below the family ceiling.
- Neubrutalism Pop's remaining excess comes entirely from carried evidence: Corporate Punk editorial,
  Riso Print Restrained marketing, and Toybox Rounded marketing each retain a 2/3 reviewer split. The three
  excess score-points are exactly the amount keeping the family above 2.0. Fresh Riso and Toybox editorial
  evidence introduced no new genericity debt. Authority:
  `output/v7-calibration-instrument-v2-repair-v1/human-analysis.json` (`passed: false`).

### Composition repair V2 review packet

- Data Essay Motion editorial now lays each wide edition entry out as an explicit metadata/title/summary
  row. The content occupies the ruled card instead of wrapping inside its first third; a Chromium
  regression checks all three columns, full summary utilization, glyph clearance, and alignment.
- Scrollytelling Essay now has separate wide grammars by page kind. Marketing pairs the opening chapter
  with a signal-index dashboard before a full-width causal figure and split details/action row. Editorial
  uses a full-width evidence figure followed by a two-column issue/report spread. The persistent spine is
  retained and mechanically clear.
- The three residual Neubrutalism Pop pages are now different page objects rather than palette variants:
  Corporate Punk editorial uses a redline docket with an alternating evidence stack; Riso marketing uses
  an uneven imposition table; and Toybox marketing reverses the object tray and action field.
- The provider-free packet at `output/v7-composition-repair-v2` contains the same 24 documents and 72
  viewport captures as the preceding three-family packet, plus complete-page and narrow/wide section
  evidence. All captures report zero glyph and alignment findings under `glyph-bounds-v2`; external API
  calls remain zero.
- Exact visual-digest carry-forward retained 36/48 labels. The twelve fresh decisions are bounded to six
  changed pages: Data Essay Motion editorial, both Scrollytelling Essay page kinds, Corporate Punk
  editorial, Riso Print Restrained marketing, and Toybox Rounded marketing. The packet is awaiting those
  human labels; no aggregate release conclusion is inferred before they exist.
- Verification: 461/461 Chromium tests, 133/133 V7 contract tests, 21/21 Storybook tests, and the full
  TypeScript/OpenPencil production build.

### Composition repair V2 human-review result

- Both independent boards are complete: 48/48 labels, comprising 36 exact-digest carry-forwards and
  twelve fresh judgements. The approved archetype-average policy passes all three families. Data
  Editorial finishes at genericity `1.6875`, Editorial Kinetic at `1.125`, and Neubrutalism Pop exactly
  at the `2.0` ceiling. Release-worthiness is `100%`, `100%`, and `87.5%` respectively.
- The repairs achieved their intended result. Both reviewers release Data Essay Motion editorial, both
  Scrollytelling Essay page kinds, Corporate Punk editorial, and Riso Print Restrained marketing. Their
  fresh genericity judgements are all `1` or `2`; no changed page received a genericity defect.
- Both reviewers independently reject Toybox Rounded marketing for the same responsive information-order
  problem: narrow and medium layouts place the two tall gallery cards before the hero/proposition and CTA.
  The page is mechanically clean and unmistakably Toybox, but it opens on supporting material rather than
  the primary visitor task. This is a bounded source-order/visual-order repair, not grounds to reopen the
  other five decisions.
- Aggregate status is `passed: true` under the selected family-average policy, but Toybox remains a known
  consensus page-level release exception until its narrow/medium order is repaired and the changed digest
  receives two fresh labels. Authority: `output/v7-composition-repair-v2/human-analysis.json`.

### Composition repair V3 final closure

- Repaired Toybox Rounded marketing in the governed register blueprint rather than with viewport-only CSS.
  `Hero` now precedes `Gallery` in durable source order, so assistive reading order and narrow/medium visual
  order both encounter the proposition, primary action, and signal before supporting cards. The explicit
  wide grid preserves the approved side-by-side object-tray composition.
- Added narrow and medium Chromium regressions for source order, visual order, primary action presence,
  glyph bounds, and alignment. Verification passes 463/463 Chromium tests, 133/133 V7 tests, 21/21
  Storybook tests, and the complete production build.
- `output/v7-composition-repair-v3` freezes 24 documents and 72 viewport captures with zero V2 glyph or
  alignment findings and zero external API calls. Exact-digest carry-forward retains 46/48 labels; only
  the repaired Toybox marketing page receives two fresh independent decisions.
- Both reviewer stand-ins release the repaired page with archetype fidelity `5`, signature legibility `5`,
  genericity `2`, hierarchy/usability `5`, responsive coherence `5`, confidence `5`, and no defects.
  The final board is 48/48 complete with no consensus mechanical defects. All three family aggregates pass;
  Neubrutalism Pop improves to `100%` release-worthy while retaining genericity exactly at `2.0`.
  Authority: `output/v7-composition-repair-v3/human-analysis.json`.

## 2026-07-21 — Newsprint Broadsheet and Terminal Interactive expansion

- Added four governed Newsprint Broadsheet registers (`gray-lady`, `yellow-press`, `tabloid-1977`,
  `contemporary-zine`) and four Terminal Interactive registers (`mainframe-green`,
  `amber-workstation`, `ansi-bbs`, `terminal-refusal`). The runtime baseline is now 17 archetype
  profiles, 68 unique registers, and 136 deterministic marketing/editorial seeds. Every new page-kind
  projection owns a distinct identity-free composition fingerprint.
- Added register-owned profiles, axes, signatures, recipes, fallbacks, preview tokens, seed topologies,
  responsive compositions, and catalog evidence. Newsprint uses broadsheet rules, headline hierarchy,
  columns, tickers, ledgers, statistics, and media treatments; Terminal uses session rails, scanlines,
  dense ledgers, ANSI panels, and an intentionally restrained refusal register.
- Terminal pages now expose real keyboard operation at the page root: `J`/ArrowDown and `K`/ArrowUp
  move between governed interactive targets, Enter activates the current target, form controls retain
  native key handling, and focus/reduced-motion states remain explicit.
- Increased the bounded Phase 3 comparison fan-out to 18 so all 17 supported archetype identities can
  participate without silently truncating a candidate. Contract coverage verifies that style commitment
  still precedes mutation and that all new registers and variants remain catalog-bound.
- Corrected the shared V7 CSS font-stack serializer so generic families such as `monospace`, `serif`,
  and `sans-serif` remain CSS keywords rather than quoted nonexistent font names. The corrected local
  fallback exposed and closed a real Terminal Refusal multiline glyph collision; the packet was
  regenerated after the repair instead of carrying forward the invalid evidence.
- The provider-free review packet at `output/v7-family-expansion-newsprint-terminal-v1` freezes 16
  documents, 48 narrow/medium/wide viewport captures, complete wide pages, and paired narrow/wide
  section evidence. It passes `glyph-bounds-v2`, layout alignment, overflow, contrast, reduced-motion,
  and whole-page evidence checks with zero external API calls. Its manifest remains
  `awaiting-human-review`; no release decision is inferred from the mechanical pass.
- Final verification passes TypeScript, 134/134 V7 contract/integration tests, 512/512 Chromium tests,
  and 21/21 Storybook interaction/accessibility tests.

### Newsprint and Terminal V1 human-review result

- Both independent rubric-v3 boards completed all 32 required labels. Newsprint Broadsheet reached only
  50% release-worthiness and Terminal Interactive 43.75%, despite very strong family fidelity,
  signature legibility, and genericity results. The failure was therefore bounded to hierarchy and
  responsive information order rather than insufficient archetype expression.
- Contemporary Zine, Tabloid 1977, ANSI BBS, and Amber Workstation placed tall supporting gallery,
  media, telemetry, or ledger furniture ahead of the proposition or editorial masthead at narrow and
  medium widths. Terminal Refusal marketing rendered its solid hero and closing actions as black text
  on black controls. Both reviewers independently identified the action defect; the source-order holds
  varied slightly by page but converged on the same register-level cause.
- Authority: `output/v7-family-expansion-newsprint-terminal-v1/human-analysis.json` (`passed: false`).

### Newsprint and Terminal V2 repair closure

- Reordered the four affected register blueprints in durable document source order so the Hero or
  EditorialMasthead precedes supporting register furniture. Explicit wide grid coordinates preserve
  the approved broadsheet, zine, workstation, and BBS multi-panel compositions; narrow and medium now
  inherit a useful semantic and visual order without CSS-only reordering.
- Terminal Refusal solid actions now explicitly use the foreground/background contrast pair. Added
  browser regressions for readable action labels and for proposition-first source plus visual order at
  narrow and medium across all four affected registers and both page kinds.
- The provider-free V2 packet at `output/v7-family-expansion-newsprint-terminal-v2` freezes 16 documents,
  48 viewport captures, complete wide pages, and paired section evidence with zero external API calls
  and zero glyph or alignment findings. Exact-digest carry-forward retained 14 decisions across seven
  unchanged pages; the two reviewers supplied 18 fresh decisions for the nine changed pages.
- Both families pass the approved aggregate policy with 100% release-worthiness and zero consensus
  mechanical defects. Newsprint Broadsheet scores fidelity `5.0`, signature legibility `5.0`, genericity
  `1.375`, hierarchy/usability `4.875`, and responsive coherence `5.0`. Terminal Interactive scores
  fidelity `4.875`, signature legibility `5.0`, genericity `1.375`, hierarchy/usability `4.3125`, and
  responsive coherence `5.0`.
- Final verification passes TypeScript, 135/135 V7 tests, 529/529 Chromium tests, and 21/21 Storybook
  tests. Authority: `output/v7-family-expansion-newsprint-terminal-v2/human-analysis.json`
  (`passed: true`).

## 2026-07-21 — WebGL Experience and Generative Procedural expansion

- Added four governed WebGL Experience registers (`museum-void`, `arcade-neon`,
  `atmospheric-cinematic`, `wireframe-schematic`) and four Generative Procedural registers
  (`plotter-classical`, `shader-maximal`, `particle-swarm`, `data-austere`). The runtime baseline is
  now 19 archetype profiles, 76 unique registers, and 152 deterministic marketing/editorial seeds.
- Added the bounded `SceneField` catalog capability and register-owned recipes, signatures, axes,
  fallbacks, preview tokens, source-order blueprints, and responsive compositions. WebGL registers use
  spatial scene grammars; Generative registers use deterministic rule/seed grammars instead of serving
  as palette aliases of the same composition.
- Added a network-free runtime scene renderer. Its local 2D canvas output is deterministically derived
  from the committed seed, while the semantic caption, chapter controls, CSS fallback, keyboard focus,
  and reduced-motion behavior remain usable without JavaScript or an external rendering service.
- Increased the bounded Phase 3 comparison fan-out to 20 so all 19 supported identities remain eligible.
  The Storybook catalog now exposes the SceneField variants and derives its archetype/register controls
  directly from the governed profiles rather than a stale manual list.
- The provider-free packet at `output/v7-family-expansion-webgl-generative-v1` freezes 16 documents,
  48 narrow/medium/wide viewport captures, 16 complete wide pages, and paired narrow/wide section
  evidence. It passes `glyph-bounds-v2`, layout alignment, overflow, contrast, reduced-motion, and
  whole-page evidence checks with zero external API calls.
- The smoke pass closed real hero, article-heading, source-grid, and SceneField intrinsic-overflow defects.
  The text instrument now measures SceneField leaf copy rather than treating a semantic `figcaption`
  wrapper's descendant block boxes as glyph rectangles; no visitor-facing text category was excluded.
- Final verification passes TypeScript, 135/135 V7 tests, 577/577 Chromium tests, and 23/23 Storybook
  interaction/accessibility tests. The packet manifest remains `awaiting-human-review`; the mechanical
  pass does not imply a release decision.

### WebGL and Generative V1 agent-review result

- Two isolated reviewer agents completed the full rubric-v3 board: 32/32 fresh labels over 16 pages,
  including 178 required evidence entries and 292 rendered images per board. Reviewer A released all
  16 pages. Reviewer B released eight and applied `responsive-collapse` to the other eight.
- Reviewer B's failures share one precise cause: the constrained wide SceneField caption splits
  `governed` on marketing pages and `movements` on editorial pages inside the word. The affected pages
  are both page kinds for `wireframe-schematic`, `plotter-classical`, `particle-swarm`, and
  `data-austere`. Reviewer A saw the same constrained typography as aggressive stacking but did not
  consider it release-blocking, so the official report correctly records no consensus mechanical defect.
- WebGL Experience passes the family-average policy at 87.5% release-worthiness, fidelity `4.75`,
  signature legibility `4.75`, genericity `1.625`, hierarchy/usability `4.75`, and responsive coherence
  `4.625`. Generative Procedural fails only release-worthiness at 62.5%; its other means are fidelity
  `5.0`, signature legibility `4.875`, genericity `1.125`, hierarchy/usability `4.625`, and responsive
  coherence `4.25`.
- The combined expansion therefore remains failed pending a bounded SceneField wide-caption repair and
  fresh digest-bound review of the eight changed pages. Authority:
  `output/v7-family-expansion-webgl-generative-v1/human-analysis.json` (`passed: false`).

### WebGL and Generative V2 typography repair

- Replaced the permissive SceneField `overflow-wrap:anywhere` behavior with whole-word wrapping and a
  bounded wide-caption scale for the four constrained registers. SceneField headings are now part of the
  deterministic critical-copy word-fragmentation gate, with browser coverage across both page kinds and
  all three viewports.
- The V2 packet carried forward 16/32 exact-digest labels and collected 16 fresh labels for the eight
  changed pages. Both families passed the aggregate policy: WebGL Experience reached 100%
  release-worthiness and Generative Procedural 87.5%. Both reviewers confirmed the original mid-word
  SceneField failure was gone.
- One reviewer identified a distinct Plotter Classical evidence problem: its horizontal wide gallery
  placed the second `Selected fields` card outside the visible five-column slot. Although the family
  aggregate passed and the other reviewer did not veto it, inspection confirmed the page-level issue and
  triggered a bounded final repair. Authority:
  `output/v7-family-expansion-webgl-generative-v2/human-analysis.json` (`passed: true`).

### WebGL and Generative V3 final closure

- Plotter Classical now uses a vertical two-card field stack at every viewport, removes the strip card's
  inherited minimum width, and keeps both cards inside the gallery content box. A Chromium regression
  asserts two cards, no hidden horizontal gallery content, and card bounds inside the section.
- The V3 packet carried forward 28/32 exact-digest labels. Both independent reviewers freshly inspected
  Plotter marketing and editorial and released both with no defects; they confirmed whole-word SceneField
  wrapping and both `Selected fields` cards in the complete-page and section evidence.
- Both families finish at 100% release-worthiness. Generative Procedural scores fidelity `5.0`, signature
  legibility `4.875`, genericity `1.125`, hierarchy/usability `5.0`, and responsive coherence `5.0`.
  WebGL Experience scores fidelity `4.75`, signature legibility `4.75`, genericity `1.625`,
  hierarchy/usability `4.875`, and responsive coherence `4.875`.
- Final verification passes TypeScript, 135/135 V7 tests, 577/577 Chromium tests, and 23/23 Storybook
  tests. Authority: `output/v7-family-expansion-webgl-generative-v3/human-analysis.json`
  (`passed: true`).

## 2026-07-21 — Liquid Text and Glitch Broken expansion

- Added four governed Liquid Text registers (`incunabula`, `concrete-poetry`, `lab-demo`,
  `editorial-luxury`) and four Glitch Broken registers (`analog-decay`, `digital-violence`,
  `fashion-broken`, `terminal-haunt`). The runtime baseline is now 21 archetype profiles, 84 unique
  registers, and 168 deterministic marketing/editorial seeds.
- Added the bounded `FlowField` and `SignalFrame` catalog contracts, bringing the governed catalog to
  24 components. `FlowField` keeps one selectable semantic passage in source order and uses CSS
  `shape-outside` for the register contour; `SignalFrame` confines channel splits and bounded display
  corruption to one stable frame while visitor copy remains intact.
- Both components hydrate locally without provider calls. Flow contours expose a deterministic
  released/settled state; signal frames expose a deterministic stable/fractured state. Reduced motion,
  keyboard focus, accessible status copy, and topology-preserving fallbacks are part of their contracts.
- Register expressions include distinct warm-folio, calligram, annotated-lab, fashion-editorial,
  analog-tape, hard-digital, premium-fracture, and phosphor-haunt compositions. Concrete Poetry and
  Digital Violence preserve proposition-first source order at narrow and medium viewports while wide
  CSS grid placement retains their asymmetric field compositions.
- Extended the Phase 3 comparison bound to 22 identities and added the two family projections to the
  deterministic fan-out. Critical-copy checks now include FlowField and SignalFrame headings and body
  text; browser coverage verifies semantic flow, intact glitch copy, runtime state, glyph bounds,
  alignment, contrast, overflow, and full-page evidence.
- The provider-free packet at `output/v7-family-expansion-liquid-glitch-v1` freezes 16 documents, 48
  narrow/medium/wide captures, 16 complete wide pages, and paired narrow/wide section evidence. It
  passes the mechanical gate with zero external API calls and remains `awaiting-human-review` for both
  16-item blinded assignments.
- Verification passes TypeScript, 135/135 V7 contract/integration tests, 625/625 Chromium tests, and
  25/25 Storybook interaction/accessibility tests.

### Liquid Text and Glitch Broken V1 review and V2 repair

- The completed V1 board contained 32/32 fresh rubric-v3 labels. Both families missed the release
  policy on genericity despite strong fidelity and usability: Liquid Text averaged `2.4375` and Glitch
  Broken `2.3125`, above the allowed `2.0`. Reviewers also found concrete mechanical failures in
  Concrete Poetry editorial and Fashion Broken marketing. Authority:
  `output/v7-family-expansion-liquid-glitch-v1/human-analysis.json` (`passed: false`).
- V2 carries the register grammar through the supporting shell instead of concentrating it in the
  signature component. Incunabula uses manuscript rows, marginal rails, and double rules; Concrete
  Poetry uses staggered typographic blocks and a bounded article grid; Analog Decay extends scan lines
  and tape-like bands through cards, article, CTA, and footer; Fashion Broken uses a high-contrast
  black/white/red editorial card system with bounded signal ornament and explicit readable surfaces.
- Deterministic browser regressions now cover the detached Concrete Poetry initial, story-heading
  decoration, Fashion Broken signal-bar containment, signal-table width, and card/control contrast.
  The first V2 full-page capture correctly rejected a below-fold Concrete Poetry heading/prose
  clearance of `0.8px`; the article grammar was repaired and the packet regenerated only after the
  whole-page gate passed.
- The provider-free V2 packet at `output/v7-family-expansion-liquid-glitch-v2` contains 16 documents,
  48 viewport captures, 16 complete wide pages, and paired section evidence with zero API calls.
  Exact visual-digest matching carried forward 14/32 labels; 18 labels across nine changed pages
  received fresh independent review. Mechanical validation passes TypeScript, 135/135 V7 tests,
  625/625 Chromium tests, and 25/25 Storybook tests.
- Both blinded boards completed at 16/16 without cross-reviewer inspection. Both families reached 100%
  release-worthiness with no consensus mechanical defects. Liquid Text scores fidelity `4.5`, signature
  legibility `4.5625`, genericity `1.4375`, hierarchy/usability `4.75`, and responsive coherence `4.875`.
  Glitch Broken scores fidelity `5.0`, signature legibility `4.9375`, genericity `1.5`,
  hierarchy/usability `4.875`, and responsive coherence `4.875`. Authority:
  `output/v7-family-expansion-liquid-glitch-v2/human-analysis.json` (`passed: true`).

## 2026-07-22 — Diorama Aquarium and Steampunk expansion

- Added four governed Diorama Aquarium registers (`abyssal-aquarium`, `victorian-terrarium`,
  `museum-habitat`, `toy-diorama`) and four Steampunk registers (`patent-office-austere`,
  `engine-room-brute`, `salon-opulent`, `aetheric-weird`). The runtime baseline is now 23 archetype
  profiles, 92 unique registers, and 184 deterministic marketing/editorial seeds.
- Added the bounded `DioramaStage` and `InstrumentPanel` contracts, bringing the catalog to 26
  components. DioramaStage retains selectable specimen identity and state beside an aria-hidden,
  layered glass habitat; InstrumentPanel retains labelled DOM gauges, mechanism descriptions, state,
  and controls independently of its decorative machinery.
- All eight registers own distinct recipes, axes, signatures, preview tokens, source-order blueprints,
  responsive composition, hydration behavior, and reduced-motion fallbacks. The final wide-screen
  Engine Room repair preserves its asymmetric hero/instrument split while giving long-form articles and
  feature grids a full-width content field.
- Mechanical validation passes TypeScript, 135/135 V7 contract/integration tests, 673/673 Chromium
  tests, and 27/27 Storybook interaction/accessibility tests. The provider-free 16-page review packet
  must pass its whole-page evidence gate before either family receives rollout authority.

### Diorama Aquarium and Steampunk V1 review and V2 repair

- The completed V1 board contained 32/32 fresh rubric-v3 labels. Reviewers agreed on seven mechanical
  defect pages but differed on whether four of those defects blocked release. The governed result still
  failed: Diorama Aquarium reached only 50% release-worthiness with genericity `2.25`; Steampunk reached
  43.75%, genericity `2.1875`, and responsive coherence `3.375`. Authority:
  `output/v7-family-expansion-diorama-steampunk-v1/human-analysis.json` (`passed: false`).
- V2 repairs shared causes rather than reviewer decisions. Instrument mechanisms become a true
  single-column sequence at narrow widths; Engine Room labels remain inside bounded bezels; Museum
  feature copy uses explicit grid placement; three-story boards fill one wide row; Patent, Museum, Toy,
  and Aetheric lower stages no longer reserve empty split columns; closing accent bands use contrasting
  action surfaces; and Toy footer highlights hug their links.
- Deterministic seeds now reject duplicate gallery captions, vary Diorama specimens by page context,
  and adapt Aetheric gauges and mechanism labels to marketing/editorial intent. This preserves each
  register's signature grammar while removing byte-identical content reuse across unrelated pages.
- The provider-free V2 packet at `output/v7-family-expansion-diorama-steampunk-v2` contains 16
  documents, 48 viewport captures, 16 complete wide pages, and paired section evidence with zero API
  calls. Its whole-page gate caught and forced a final Toy lower-stage width repair before passing.
  Because every page's visual evidence changed, content-addressed carry-forward correctly retained
  0/32 labels; both V2 boards require fresh review.
- Final mechanical verification passes TypeScript, 135/135 V7 tests, 673/673 Chromium tests, and 27/27
  Storybook tests. V2 remains `awaiting-human-review`; no V1 release judgement carries authority over
  the changed evidence.

### Diorama Aquarium and Steampunk V3 targeted repair

- The V2 board passed both archetype-average score policies, but remained fail-closed because the two
  reviewers independently reported page-level defects on both Toy Diorama pages. Reviewer B also
  identified empty generic gallery fields in Victorian Terrarium and Toy Diorama, plus a clipped-looking
  Engine Room apparatus frame. These six pages form the bounded V3 repair set.
- Engine Room now uses a contained solid machine bezel with explicit inset rings instead of browser
  `ridge` corners. Victorian and Toy galleries render distinct deterministic botanical and cut-paper
  scenes while keeping all meaningful labels in governed DOM captions. The Toy navbar shadow can no
  longer occlude the following ticker.
- Browser contracts assert the Engine border construction, distinct authored gallery projections, and
  ticker glyph containment. The CSS-generated-content guard also proves that the new scene pseudo-elements
  remain ornament-only.
- The provider-free V3 packet at `output/v7-family-expansion-diorama-steampunk-v3` contains 16 documents
  and 48 viewport captures with zero API calls. Content-addressed carry-forward retained 20/32 V2 labels
  across the ten byte-identical pages; only the six changed pages require two fresh reviews.
- Mechanical verification passes TypeScript, 135/135 V7 tests, 673/673 Chromium tests, and 27/27
  Storybook tests. Both boards are complete at 32/32 labels (20 carried, 12 fresh). Reviewer A accepted
  all six repaired pages; Reviewer B accepted both Engine Room pages but retained a missing-asset objection
  on the four Victorian/Toy gallery pages. Because no page has consensus mechanical defects, the governed
  archetype-average policy passes: Diorama Aquarium reaches exactly 75% release-worthiness with fidelity
  `5.0`, signature `4.75`, genericity `1.25`, hierarchy `4.75`, and responsive coherence `4.875`;
  Steampunk reaches 100% with fidelity/signature/hierarchy/responsive coherence `5.0` and genericity
  `1.75`. Authority: `output/v7-family-expansion-diorama-steampunk-v3/human-analysis.json`
  (`passed: true`). The disagreement remains recorded and is not treated as consensus acceptance of the
  gallery asset treatment.
## 2026-07-22 — Creative media and Davinci Bench parity

V7 media authoring uses durable typed bindings rather than implementation fragments. `Image` is the
required semantic foreground primitive; `Hero`, `EditorialMasthead`, `CTA`, and `SceneField` also own
an optional decorative `background` slot. Bindings may select only governed fit, focal point, loading,
scrim, and blend values. They cannot carry CSS, URLs, HTML, JavaScript, or provider payloads.

The authoring workspace exposes Davinci's eight Bench capabilities under their original names:
`generate_illustration`, `generate_cinemagraph`, `generate_ascii_motion`, `generate_ascii_art`,
`add_screen_fx`, `add_lens`, `add_mirror_hero`, and `add_interactive_character`. Each returns a bounded
asset identity to the agent. The renderer-only workspace retains bytes, intrinsic dimensions,
lifecycle, and provenance. A page may create four assets; expensive focal capabilities are limited to
one use each.

`createLocalCreativeAssetSurface` provides deterministic, provider-free `authored-fallback` assets for
all eight capabilities. `createDavinciBenchAssetSurface` is the real Bench adapter boundary and rejects
raw HTML/widget output. This intentionally leaves V6 self-contained interactive HTML outside V7 until
there is a native governed component contract for that behavior.

Media lifecycle is `ready | authored-fallback | pending | failed | unresolved`. New generated assets
always declare a state; absent state is accepted only for legacy artifacts and means `ready`. Binding or
releasing `pending`, `failed`, or `unresolved` media fails closed. `authored-fallback` is a deliberate,
complete static result and is persisted with capability and source-digest provenance. Motion
backgrounds are decorative, muted, non-interactive, and hidden under reduced motion while the governed
background surface remains complete.

Coverage includes the full eight-capability provider-free workspace, unsafe Bench-widget rejection,
required foreground bindings, focal/scrim rendering, lifecycle release rejection, a catalog story for
`Image`, the complete Storybook catalog, and Chromium responsive media assertions.

### Governed dotLottie runtime slice

V7 now accepts `animation` as a distinct asset kind for `Hero.media`, `Hero.background`,
`MediaSection.media`, and the existing decorative background slots. An animation is a same-origin
`.lottie` package with `application/zip+dotlottie`, intrinsic dimensions, bounded playback flags, and a
required image/illustration poster in the same durable manifest. HTTPS animation sources, missing or
unavailable posters, unbounded state-machine identifiers, and animation metadata on non-animation
assets fail artifact validation.

SSR emits the semantic media wrapper, poster, and inert canvas. The Preact runtime dynamically loads
`@lottiefiles/dotlottie-web` only for validated animations and reveals the canvas only after a successful
player load. Reduced-motion users remain on the poster without downloading the player. Load/render
failure also retains the poster; removed subtrees destroy their player and media-query listener. State
machines are restricted to a manifest-declared ID and receive an empty URL whitelist, so they cannot
open external destinations. The player WASM is emitted with the runtime and explicitly configured to a
same-origin URL; the upstream public-CDN fallback is never selected.

Animation-bearing artifacts use the hydratable V7 shell and reference `/v7/runtime/v7-runtime.js`.
The API serves that build directory (including its lazy player chunk and same-origin WASM) as cached,
public, engine-owned assets. Static-only artifacts retain their existing byte shape and do not pay the
hydration cost. The standard production build now emits the V7 runtime before building OpenPencil.
The V7 preview CSP permits same-origin `connect-src` for the validated `.lottie` and WASM fetches while
continuing to forbid cross-origin connections.

The Davinci Bench adapter can return one `.lottie` result plus its poster as one generation-budget unit;
the author sees only the primary governed asset ID. Focused Node coverage proves manifest/persistence
and fail-closed behavior; focused Chromium coverage proves poster-first hydration, URL-policy lockdown,
reduced-motion behavior, and cleanup.

### Provider-free Bench compiler and durable commit

`compileBenchMotionToDotLottie` now provides the first native Bench executor. It compiles
`generate_cinemagraph` and `generate_ascii_motion` into deterministic vector-only dotLottie v2
packages: a Deflate ZIP containing root `manifest.json` and one animation under `a/`. Packages are
fixed at 1200×720, 30 fps, and six seconds, and are rejected when they exceed 512 KB, twelve seconds,
32 layers, safe ZIP-entry limits, or the no-external-assets rule. The reader verifies traversal,
duplicates, compression method, uncompressed sizes, CRCs, manifest identity, dimensions, frame rate,
and animation count before the compiler returns any bytes.

The remaining six Bench capabilities compile through the existing deterministic SVG programs. The
server uses `createPersistentDavinciBenchExecutor` for agent-mode V7 runs. Candidate SVG, animation,
and poster bytes remain in memory during the authoring tool loop; planned URLs are content-addressed
and same-origin. After the final `PageDocument` is known, only bound generated asset IDs are committed
to object storage. Selecting an animation commits its required poster as part of the same logical
bundle, rolling the poster back if the package write fails. Unbound experiments never enter the
artifact asset manifest or durable storage.

This executor intentionally does not import StretchyStudio meshes, Spine/Live2D models, sprite sheets,
raster footage, fonts, audio, expressions, or dotLottie state machines. Those are separate governed
import adapters; the initial compiler establishes the safe package, storage, and authoring seams they
must target. Chromium coverage also loads a package emitted by this compiler through the real
same-origin dotLottie player and WASM runtime; the lifecycle fakes are not the only render evidence.

### Sanitized responsive raster pipeline

V7 now has an authenticated image-ingestion boundary at `POST /v7/assets/images`. It accepts raw PNG,
JPEG, or WebP bytes up to 10 MB, verifies the declared MIME against byte signatures, decodes the source,
and rejects images above 12,000 pixels on either axis or 24 megapixels. Every accepted source is drawn
onto a fresh canvas and re-encoded as WebP, removing input EXIF, comments, profiles, trailing payloads,
and format-specific metadata. GIF and AVIF are not accepted in this slice; animated media remains an
explicit animation/video concern rather than silently becoming a still image.

The compiler emits bounded 480, 960, 1600, and at-most-1920-pixel derivatives without upscaling. Each
derivative has its own digest and immutable content-addressed `/vibes` path. A tenant-private registry
record is the authority for reuse: `/generate` accepts at most eight `asset_media_*` IDs, reloads the
record under the current tenant, and verifies every derivative digest before exposing semantic metadata
to the author. Queue payloads and durable job rows preserve those IDs so append operations retain the
same media after a worker or API restart.

The asset manifest carries governed responsive-image metadata. Foreground `Image`, `Hero.media`,
`MediaSection.media`, and Gallery child media receive intrinsic dimensions and `srcset`; decorative
background slots receive `srcset`, a 100vw delivery hint, focal/crop behavior, and a mandatory light,
medium, or strong text scrim. The prompt dock and command modal can upload, preview, remove, and attach up
to eight images. Unbound registered inputs remain reusable in the tenant media registry but are excluded
from the final immutable page artifact. Production projection also routes eligible V6 PNG/JPEG/WebP
outputs through this ingestion path instead of embedding their original bytes.

Provider-free tests cover signature/MIME mismatch, decode failure, derivative dimensions, metadata
removal, tenant isolation, digest tampering, responsive foreground/background SSR, scrim enforcement,
unbound-asset exclusion, and real Chromium WebP decode at responsive viewport width.

### Register-owned media choreography

Images and Bench outputs now carry bounded semantic metadata in addition to their coarse asset kind:
one visual mode (`typographic`, `geometric`, `photographic`, `illustrative`, or `data`) and one role
(`hero`, `evidence`, `product`, `portrait`, `diagram`, `atmosphere`, or `texture`). Uploads and migrated
assets are classified deterministically without a provider call; native Bench capabilities declare their
semantics directly. The author sees those two fields plus the existing description and asset ID, never
the bytes, URL, source prompt, or renderer payload.

Every register now compiles a `mediaRecipe` alongside its layout and component recipes. It records the
allowed and preferred media modes, foreground/background roles, register treatment, fit, and blend
defaults. The authoring `bindAsset` tool rejects an incompatible mode or a decorative asset used as
informative foreground content (and vice versa). Immutable artifact validation independently repeats
the same checks, so bypassing the author tool cannot publish an incompatible composition. Legacy asset
entries without semantic metadata remain valid when projected into a current regenerated artifact.

The Preact root exposes `data-asa-media-treatment` and resolved media variables. Current governed
treatments are neutral, geometric, halftone, duotone, dither, cinematic, blueprint, botanical,
ornamental, and signal. They project both foreground and background media while preserving explicit,
bounded focal-point and presentation overrides. Consequently the same source image can remain one
durable asset while Newsprint renders it as high-contrast evidence, Technical Blueprint projects a
drafting treatment, Solarpunk keeps a botanical treatment, and cinematic registers apply a held key-
frame treatment.

Focused coverage verifies recipe completeness, deterministic semantic classification, author/release
rejection for mode and role mismatch, SSR treatment provenance, browser-computed treatment, V6 vector
projection, and responsive raster rendering.

### Image-bearing media choreography canary

`npm run v7:media-review` builds the provider-free review instrument for register-owned media. It
selects one representative register for each of the ten governed treatments and crosses those ten
registers with marketing and editorial pages. Every page receives a deterministic sanitized raster in
its opening media slot plus a second top-level `Image` below the opening, so both atmospheric and
evidence roles are exercised without a model or image-provider call.

The frozen `v7-media-choreography-canary-v1` packet contains 20 blinded items, 60 fixed-viewport
captures, 20 wide full-page captures, and narrow/wide section evidence. Both reviewers receive all 20
items under the rubric-v3 whole-page protocol. The packet records the resolved treatment, media mode,
asset IDs, responsive glyph/layout measurements, and `externalApiCalls: 0`; its mechanical gate must
pass before the review server will load it.

The first exhaustive capture found two integration failures that non-media fixtures could not expose:
an Art Deco flex hero collapsed when a real hero asset became its third child, and a Gray Lady
top-level image auto-placed into one broadsheet grid column, colliding its caption and credit. Media-
bearing Deco heroes now use a single bounded grid column with a wrap-safe heading; top-level `Image`
components span the root grid and captions wrap as a unit. A focused Chromium regression covers both
conditions in addition to the full canary's glyph, overlap, overflow, contrast, reduced-motion, and
whole-page evidence checks.

### Davinci Bench positive-control embedding gate

`npm run v7:bench-positive-controls` consumes the provider-free Bench capability audit rather than
recreating its artwork inside ASA. Eight source-hash-locked controls—one per Bench art family—are mapped
through `bench-positive-control-embedding.ts` to ASA registers that explicitly allow their visual mode
and both hero/evidence roles. The mapping is a reviewed compatibility bridge between an asset taxonomy
and a page taxonomy; it does not imply that either taxonomy owns the other.

Each control is embedded as the real SVG data in `Hero.media` and again in a required below-fold
`Image.media` slot. Both use a centered `contain` policy. The frozen
`v7-bench-positive-control-embedding-v1` run passes eight pages and 24 narrow/medium/wide viewports,
with 24 full-page captures, 24 hero crops, and 24 below-fold evidence crops. Chromium remains offline
and additionally rejects undecoded media, foreground media outside its governed frame, missing
informative alt text, unnamed controls, duplicate DOM ids, glyph/element overlap, layout drift,
overflow, contrast failure, and reduced-motion violations. `externalApiCalls` is zero.

This completes the Bench family-level Phase 3 embedding gate. It proves that canonical square controls
survive ASA composition without clipping; it does not upgrade Bench's square authoring document into a
responsive arbitrary-aspect canvas. Register-level visual distinctiveness remains the separate Phase 4
canary.

### Exhaustive media projection and agent-authored canary

`npm run v7:media-projection` is the provider-free mechanical projection gate for the complete current
register catalog. It crosses all 92 registers with marketing and editorial documents, injects both
opening and below-the-fold media, and inspects the resulting 184 pages at narrow, medium, and wide
viewports. The command deliberately omits review crops and full-page evidence images so the 552-capture
mechanical sweep remains practical, but it still loads every complete page and runs the glyph-bounds,
element-overlap, layout-alignment, overflow, asset, contrast, network, accessibility, and reduced-motion
checks before accepting each fixed-viewport capture.

The frozen `v7-media-choreography-projection-all-v1` run completed all 184 documents and 552 captures
without a remaining failure and without a model or media-provider call. Its first two attempts exposed
conditions outside the representative ten-treatment matrix: a real Nursery Quiet hero asset collapsed
the narrow hero-copy column, and Naval Survey's offset top-level image pushed its caption beyond the
medium page edge. The repaired behavior is now covered in the focused Chromium regression alongside
the earlier Gatsby Maximal and Gray Lady cases.

`npm run v7:media-authoring-canary` is the next, intentionally smaller, integration gate. Its default is
a dry run: ten cells cover the ten treatments with a balanced five marketing/five editorial split. Each
cell locks one representative register, names the locally implemented creative capability that produces
the register's preferred media mode, requires the agent to make a separate substantive content edit,
and requires the returned asset ID to be bound into the durable in-memory `PageDocument`. Execution is
opt-in through `--execute` and retains a hard spend ledger. A cell fails if the model does not call the
declared capability, if no accepted binding mutation carries the generated ID, if no generated asset survives into the
compiled page, or if its semantic visual mode differs from the register recipe. Only selected assets are
written beside the accepted document and rendered page; generated-but-unbound assets are discarded.

The frozen `v7-agent-authored-media-canary-v1` execution passed all ten cells on `xai/grok-4.5`.
It produced ten agent-authored documents and ten uniquely selected generated assets across all ten media
treatments for `$1.423562`, below its `$2` ceiling. The first Signal attempt exposed an instrumentation
error rather than an authoring failure: the agent created a compatible asset and bound it inside an
accepted `addNode` mutation, while the gate counted only standalone `bindAsset` operations. Binding
provenance now recognizes `bindAsset`, `addNode`, and `replaceNode` mutations that carry the generated
asset ID; the corrected retry passed inside the original immutable spend ledger.

The selected-asset-aware offline browser pass then inspected all ten authored pages at three viewports.
Its 30 captures pass with no external calls. Content-sensitive copy exposed three latent layout defects
that deterministic fixture copy had not reached: unsafe Collage Motion section-heading leading, unsafe
multi-line ArticleBody heading/pull-quote leading, and Street Neon's implicit one-column placement for a
fourth StoryIndex item. Those rules are repaired at the component/family level, and the complete V7
provider-free and Chromium suites remain green.

## 2026-07-24 — Ink-gap container gate and instrument/telemetry ghost-cell root fix

- The Diorama/Steampunk repair lineage removed the instrument-mechanism ghost cell per-viewport
  (`grid-template-columns:1fr` at narrow) without removing its cause. The cause is an ink-gap
  container: a grid/flex box that fills itself with `currentColor` and reveals the fill through a
  positive `gap`, so any track a child does not occupy paints a solid phantom cell. Static audit
  found the identical construction latent in a second component, `.asa-v7-telemetryrail dl`, which no
  review board had happened to exercise.
- Both containers are fixed at the root: the container fill is removed and each child carries a
  `box-shadow:0 0 0 1px currentColor` hairline instead. A transparent container cannot paint an
  unoccupied track at any column count, archetype, or viewport, so the fix is construction-level
  rather than an enumerated per-register/per-breakpoint patch. The narrow single-column rule is
  retained as a legibility choice, not as the ghost-cell remedy.
- `governed-css-audit.ts` adds `findInkGapContainers`/`auditGovernedCss`, a deterministic static
  invariant over emitted stylesheet text, in the idiom of `findSemanticGeneratedContent`. It is
  enforced by `governed-css-audit.test.ts`: the lint is proven to flag a known-bad fixture and both
  real pre-fix rules, and the CSS emitted by `renderV7Css` for steampunk, diorama-aquarium,
  swiss-modernist, and terminal-interactive now reports zero findings. A regression fails `npm test`
  instead of surfacing on a paid or human board.
- The companion CTA-invisibility invariant was already lifted into a rendered-DOM gate during the V2
  repair (`runtime.browser.test.ts` asserts the closing button background differs from its band).
  Rubric-v4's release-severity anchor (calibration protocol, 2026-07-24) records the release-boolean
  calibration gap the same board exposed.

## 2026-07-24 — 3D/spatial SFX Tier A: depth-planes and liquid-chrome SceneField variants

- `docs/ASA_V7_3D_PLAN.md` records the three-tier 3D plan (A: engine-owned depth/fluid vocabulary;
  B: governed `scene3d` asset slice on the dotLottie pattern with vendored same-origin three.js;
  C: authored 3D via usd-scene-tool as the ninth Bench capability). Motivated by the Variant.com
  parity analysis: feed-grade "3D" is shader heroes + CSS depth + canned scenes, and the dormant
  V5 `primitives/threejs.ts` jsDelivr importmap is explicitly not adoptable under the V7
  same-origin CSP stance.
- Tier A slice 1 ships two new governed SceneField variants in the deterministic canvas-2D idiom
  (seeded random only, complete static fallback, visible seed, regenerate control):
  `depth-planes` — receding perspective planes under a fog horizon with floating slabs — and
  `liquid-chrome` — a seeded liquid-metal field with stable specular topology.
- `depth-planes` adds the study's first bounded pointer-parallax: passive pointermove/pointerleave
  listeners set `--asa-scene-tilt-x/y` (clamped ±7°/±5°) consumed by a variant-scoped perspective
  transform on the canvas. The listener is installed only when `prefers-reduced-motion` is unset,
  and a global reduced-motion rule hard-kills the transform and its transition.
- Wire-up: catalog variant entries, runtime painter branches (+ both variants join the dark-ground
  list), variant-scoped CSS in the renderer, and `SceneField` recipe `allowedVariants`. No register
  binds the new variants yet: register adoption (recipes, axes, seeds) plus a family calibration
  pass is slice 2, per the standing fail-closed protocol. Authors may already select the variants
  through the governed catalog.
- Mechanical verification: TypeScript clean, node V7 suites green, and the full Chromium browser
  suite passes 679/679 (this run also retro-validates the ink-gap container fix from the
  2026-07-24 governed-css-audit entry, whose browser-suite confirmation had been pending).

## 2026-07-24 — Dimensional Chrome family expansion (3D plan slice 2: register adoption)

- New archetype `dimensional-chrome` adopts the Tier-A SceneField variants into governed registers.
  The runtime baseline is now 24 archetype profiles, 96 unique registers, and 192 deterministic
  seeds. Four registers: `mercury-atelier` (liquid-chrome as silvered atelier centerpiece),
  `chrome-foundry` (molten alloy beside cast-iron ledgers), `parallax-atrium` (airy receding-plane
  volume with bounded pointer parallax), and `fog-observatory` (survey-deck depth under banded fog).
- Full wiring: V5-side archetype constant + `library/dimensional-chrome.md` dossier (registry order
  deliberately appends the new family last), V7 profile with two signature moves requiring the new
  variants, four register seeds with distinct marketing/editorial signature contracts and
  requiredEvidence pinning, canonical register (`mercury-atelier`), seed component-variant maps,
  scene seed variant routing, expansion CSS (palettes, scene fallbacks, register treatments), and
  preview palette/fonts. The 24-candidate bound in `evaluateRenderedDistinctiveness` is now exactly
  full — it must be raised before a 25th archetype.
- The deterministic gates caught and forced three real fixes during bring-up: (1) gallery-strip
  captions clipped at narrow/medium until the family received the strip-unroll rule the
  diorama/steampunk families carry; (2) display-type glyph overlap — Futura-class ink height
  (~1.12em) intersects at any sub-1.1 leading, fixed by a metrics-safe Avenir-Next-led display
  stack plus family leading floors (h1 1.04; scene caption/story titles 1.12); (3) the browser
  family-grammar matrix needed a scene-archetype branch admitting `dimensional-chrome` with
  variant-pinning and live depth-plane transform assertions.
- Mechanical verification: TypeScript clean; node V7 suites green (90/90 plus design-system and
  archetype loader/select suites); full Chromium suite 703/703 (24 new family-grammar cases).
  No rollout authority: the family requires its provider-free review packet and a blinded
  two-reviewer calibration round under the standing fail-closed protocol before any release claim.

## 2026-07-24 — Dimensional Chrome provider-free review packet (calibration round v1 opened)

- Packet `v7-family-expansion-dimensional-chrome-v1` generated via `v7-local-smoke.ts
  --archetypes=dimensional-chrome`: 8 documents (4 registers × marketing/editorial), 24 viewport
  captures plus wide full-page and per-section narrow/wide crops, zero external API calls, zero
  findings under glyph-bounds-v2 and layout-alignment.
- Packet generation exposed three defects the browser suite could not see, because the packet
  path uses the real V5 `resolveDesignSystem` while the browser suite uses the preview design
  system:
  1. The archetype block declared its palette custom properties but never applied
     `background`/`color` on `.asa-v7-page`, so text inherited the V5 root design-system ink
     (`#1b1f2a`) over the family's dark registers (nav contrast 1.21). Fixed by anchoring
     `background:var(--asa-color-bg);color:var(--asa-color-fg)` at archetype scope — the same
     idiom the diorama/steampunk blocks use.
  2. The V5 design system also injects a Futura-led `--asa-font-display`; beyond the known ink
     trap, measurement showed Avenir Next's line box is 1.375em, colliding 12.7px at the family's
     1.08 leading under the 18% overhang allowance. The display stack is now pinned at archetype
     scope to `"Helvetica Neue",Helvetica,Arial,sans-serif` (1.19em box — passes at 1.04/1.08),
     mirrored in the preview design system. Standing lesson extended: gate-visible display-leading
     floors depend on the face's line-box height, not just ink height, and the V5 DS font can
     differ from the preview DS — expansion families must pin `--asa-font-display` if they carry
     tight leading.
  3. Three register backgrounds used gradient-only `background:` shorthands, resetting
     `background-color` to transparent so contrast compositing (and any pre-paint frame) fell
     through to the V5 root's light body. Each gradient now carries its anchor color layer.
- A latent 24th-family fixture pin also surfaced: `refinement.test.ts`'s `patternedPng` had
  exactly 23 shapes (`pattern % 23`), so candidate 24 rendered identically to candidate 1 and
  pairwise distance hit 0. Extended to 24 shapes. This is the same class as the
  `evaluateRenderedDistinctiveness` 24-candidate cap — both must scale before family #25.
- Verification after fixes: TypeScript clean; V7 node suites 157/157; Chromium suite 703/703.
- Blinded calibration round v1 opened: review servers on 127.0.0.1:4317 (reviewer-a) and :4318
  (reviewer-b), rubric v3 with the rubric-v4 severity anchor in the reviewer brief. Release
  authority remains fail-closed pending adjudication.

## 2026-07-24 — Dimensional Chrome calibration v1 verdict FAILED → targeted repairs → v2 round opened

- v1 blinded round (two independent Sonnet reviewers, rubric v3 + rubric-v4 severity anchor):
  16/16 release-worthy verdicts, zero defects that block release, and the official analyzer
  (`v7-register-canary-review.ts`) still fails the batch — releaseWorthyRate 1.0 ✓,
  meanArchetypeFidelity 4.125 ✓, meanHierarchyUsability 4.0 ✓, meanResponsiveCoherence 3.75 ✓,
  but meanSignatureLegibility 3.9375 < 4 ✗ and meanGenericity 2.1875 > 2 ✗. Both reviewers, on
  independently blinded IDs, converged on the same culprits: parallax-atrium (both kinds) reads as
  color-swap with "flat static gray bars" in the depth stage, and fog-observatory marketing reads
  as a reused skeleton; recurring cosmetic note: a large empty band above the hero at the medium
  viewport (bottom-anchored 75vh hero under this family's dense nav/ticker stacks).
- Key packet-mechanics finding: provider-free packet pages carry NO runtime script by design
  (worst-case no-JS state, consistent with all prior family reviews), so reviewers judge the
  `.asa-v7-scene-fallback` plus the generic `.asa-v7-scene-layer-a/b/c` composition — canvas
  painter quality is invisible to this evidence. Register signature must therefore be carried by
  the static scene composition, structure, and page grammar.
- Repairs (all consensus-grounded):
  1. `depth-planes` canvas painter rebuilt as a one-point-perspective portal corridor (converging
     colonnade rays, perspective floor grid, nested portal frames, sheared suspended slabs) — for
     live/runtime pages.
  2. parallax-atrium: static scene-fallback added (nested inset-ring portal corridor); the three
     generic scene layers restyled register-scoped as suspended slabs at staggered depths with
     under-glow; wide-viewport 12-column page grid staggering FeatureGrid/StoryIndex (cols 1–9)
     against MediaSection/DataLedger (cols 5–12) and centering CTA/ArticleBody (3–11) as hung
     floor plates with cyan depth shadows (aetheric-weird precedent).
  3. fog-observatory: marketing sectionBlueprint reordered SceneField-before-Hero (the only
     scene-first macro-structure in the family — "sight the horizon before the report"), survey
     graticule + horizon rule on the hero, instrument-housing shading on the DataLedger; marketing
     signature line updated to bind the scene-first structure.
  4. Family-wide medium fix: `min-height:auto` + tightened hero padding at ≤980px.
- Stale-bundle note: `dist-v7-runtime/` (Jul 22) predates the Tier-A variants; in that bundle the
  new variants would fall to the generic else-painter. Irrelevant to review packets (no runtime)
  but `npm run v7:runtime:build` must run before any served/live use of the new variants.
- Verification: tsc clean; V7 node suites 157/157; Chromium 703/703; v2 packet
  `v7-family-expansion-dimensional-chrome-v2` passes all mechanical gates first try (8 docs, 24
  captures, 0 API calls, 0 glyph-bounds/layout findings). v2 blinded round opened on 4317/4318.

## 2026-07-24 — Dimensional Chrome calibration v2 verdict FAILED (genericity only) → v3 scene de-duplication

- v2 blinded round: 16/16 release-worthy, zero defects filed. Analyzer: meanArchetypeFidelity 4.5 ✓,
  meanSignatureLegibility 4.1875 ✓, meanHierarchyUsability 4.0 ✓, meanResponsiveCoherence 4.0 ✓,
  releaseWorthyRate 1.0 ✓ — but meanGenericity 2.125 > 2 ✗. The parallax-atrium repair validated
  emphatically (both reviewers 5/5 fidelity/signature on both page kinds; one called the atrium
  scene "genuinely novel"). The residual genericity came from two labels: fog-observatory marketing
  ("reads mainly through color") and mercury-atelier editorial ("centered convention is the weakest
  move"), plus a decisive cross-register observation: the generic scene-layer wireframe motif
  "repeats near-identically across chrome-foundry and fog-observatory, just recolored" — only
  parallax-atrium had received a register-specific static scene.
- v3 repairs (register-scoped CSS only): every register now owns its static scene composition —
  mercury-atelier = two specular mercury beads under a lamp glow; chrome-foundry = molten pour
  descending into a glowing crucible with a spark-tick band; fog-observatory = fog strata, a bright
  horizon rule, and a sighting reticle on the horizon (parallax-atrium keeps its nested portal
  corridor + suspended slabs). Structural additions: fog-observatory FeatureGrid restructured as a
  ruled survey log (index column + entry, single-column rows; collapses to one column ≤760px);
  mercury-atelier editorial gets a double-rule framed masthead and matted exhibit plates
  (inset outline) on story items.
- Verification: tsc clean; node 157/157; Chromium 703/703; v3 packet passes all mechanical gates
  (8 docs, 24 captures, 0 API calls, 0 findings). v3 blinded round opened on 4317/4318.

## 2026-07-24 — Dimensional Chrome calibration v3 verdict FAILED (genericity 2.125 again) → v4

- v3 blinded round: 16/16 release-worthy. The scene de-duplication validated: signature rose to
  4.8125 (from 4.1875) and both reviewers described all four scene motifs as unmistakable and
  register-specific; fidelity 4.375; hierarchy 3.875; responsive 3.9375. Genericity held at 2.125
  (threshold ≤ 2) — the excess now concentrated in two labels naming the SHARED marketing bones
  ("surrounding hero/cards/CTA/footer read as fairly standard SaaS composition").
- Own-goal caught by consensus: BOTH reviewers independently filed weak-hierarchy on the v3
  fog-observatory survey log. Root cause: the feature `li` renders three children
  (badge/h3/p) and the 2-column grid auto-placed the description into row 2 column 1, detaching
  it from its heading at wide. Lesson: when restyling a governed component's internal layout,
  count its children — auto-placement is not a layout policy.
- v4 repairs: fog survey log now a Swiss-precedent 3-column single-row ruled ledger
  (badge/index → col 1, title → col 2, description → col 3, baseline-aligned; single column
  ≤760px with explicit placement resets). Mercury-atelier marketing bones get the atelier
  treatment: matted specimen-plate outlines on feature cards, a machined double-edged CTA plate
  with silver bloom, and a lamp-glow hero backdrop that points into the scene below.
- Verification: tsc clean; node 157/157; Chromium 703/703; v4 packet passes all mechanical gates.
  v4 blinded round opened on 4317/4318.

## 2026-07-24 — Dimensional Chrome calibration v4 PASSED — family release authority granted

- Official analyzer verdict on `v7-family-expansion-dimensional-chrome-v4`: passed = true.
  releaseWorthyRate 1.0 · meanArchetypeFidelity 4.5 · meanSignatureLegibility 4.4375 ·
  meanGenericity 2.0 (threshold ≤ 2) · meanHierarchyUsability 4.0 · meanResponsiveCoherence 4.0.
  16/16 fresh reviews, zero defects filed by either reviewer, full evidence coverage.
- Arc summary (all provider-free, zero API calls, two blinded Sonnet reviewers per round):
  v1 FAIL (signature 3.94, genericity 2.19 — parallax-atrium depth illegible, fog marketing a
  skeleton swap) → v2 FAIL (genericity 2.125 — scene motif duplicated across registers) →
  v3 FAIL (genericity 2.125 — shared marketing bones; consensus caught the survey-log
  auto-placement bug) → v4 PASS after per-register static scene identities, structural register
  moves (scene-first fog marketing, atrium plate stagger, survey-log ledger, atelier plates/CTA),
  and the family hero-void fix.
- The dimensional-chrome family (mercury-atelier canonical, chrome-foundry, parallax-atrium,
  fog-observatory) now carries release authority under the standing per-family protocol. Runtime
  bundle rebuilt (dist-v7-runtime) so live pages get the perspective painters.

## 2026-07-24 — Expressive substrate: the escape hatch renders

- Slice 1: `findUnpaintedPalettes` in `governed-css-audit.ts`. An archetype that redefines
  `--asa-color-bg`/`--asa-color-fg` must apply `background` and `color` in its own scope, or the V5
  root design system paints the page instead (the Dimensional Chrome v1 defect). Verified sound
  before adoption: 21 of 24 archetypes redefine the palette and all 21 apply it.
- Slice 2: the escape hatch now renders. `ArtistryCapabilityDefinition` gained an engine-owned
  `fragment` (token-bound html, scoped css, content digest); `compilePageDocument` resolves an
  approved hatch into `CompiledPage.escapeFragment`; `renderCompiledPage` emits it at its target with
  provenance attributes and scope-confined css. The PageDocument still references
  `capabilityId@version` only — it carries intent, never implementation code.
- Slice 3: `capability-registry.ts` builds the catalog from approved harvests, confining each
  capability to components matching its harvested section role. `runV7ShadowGeneration` accepts an
  injectable loader; the empty catalog remains the fail-closed default.
- Two refusal classes, deliberately different: governance refusal is a hard compile error;
  integrity refusal compiles, falls back to the governed node, and warns via
  `V7_ARTISTRY_ESCAPE_FRAGMENT_REFUSED`. Neither is silent.
- Rejected on evidence: a blueprint-uniqueness gate (falsified — Generative Procedural shares
  blueprints and holds the best genericity in V7 history at 1.125), a per-rule palette lint
  (over-broad by 52/59), and a static font line-box lint (host-dependent, already gated at capture).
- Verification: tsc clean, node V7 194/194, Chromium 703/703. See ASA_V7_EXPRESSIVE_SUBSTRATE_PLAN.md.

## 2026-07-24 — Slice 4: family self-repair brief, and a governance bug it surfaced

- `family-repair.ts` + `npm run v7:family-repair` turn a reviewed batch into a bounded,
  evidence-carrying brief: per-register per-axis shortfalls (the analyzer is archetype-level only),
  ranked worst-first, with reviewer rationales attached and named failure patterns
  (shared-skeleton / single-register-drag / page-kind-specific / blocking-defect / family-wide).
- The brief declares the edit surface a repair may touch (register CSS, seed variant maps, register
  seeds, preview design system) and the surface it may not (engine, gates, calibration policy, any
  test, reviewer labels). A repair loop must never be able to pass a family by weakening what judges
  it.
- Validated by replay: the v1 brief independently ranks parallax-atrium worst, the v3 brief names
  shared-skeleton plus the fog-observatory and mercury-atelier marketing pages — the same diagnosis
  reached by hand, which is exactly what the v4 repair acted on — and the passing v4 round yields an
  empty brief.
- **Governance bug found and fixed.** `broken-or-missing-asset` was in
  `V7_CONSENSUS_MECHANICAL_DEFECTS`, contradicting the rubric-v4 anchor, which says it is *never*
  blocking because absent imagery is expected in a provider-free corpus. Consensus requires only that
  every reviewer filed *some* mechanical defect, not the same one, so one reviewer noting a missing
  image combined with another's genuine finding to manufacture a consensus neither reached.
  `v7-family-expansion-diorama-steampunk-v2` failed on exactly this: both its consensus items paired
  reviewer-a's `overflow-or-clipping` with reviewer-b's `broken-or-missing-asset`, while every
  aggregate axis passed (diorama 5.0/4.75/1.25, steampunk 5.0/5.0/1.75). Under the documented
  protocol that batch should have passed and the v3 round was unnecessary. Regression test added.
- Verification: tsc clean, node v7 202/202, Chromium 703/703.
