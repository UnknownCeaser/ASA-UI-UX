# ASA v7 — Artistry, Distinctiveness, and Catalog Growth Gates

**Status:** Phase 2 enforced; Phase 3 browser measurement and fail-closed acceptance wired
**Decision:** A page that is valid, accessible, responsive, and generic is a failed ASA artifact.

## Product invariant

Artistry is not a late verifier preference. Every product-bound v7 page must carry a durable creative
thesis, name one governed archetype signature move, cite the document nodes that realize it, and pass
both the static and visual distinctiveness gates. A green correctness suite cannot override a failed
distinctiveness gate.

The static score is deliberately not called “art quality.” It proves commitment and traceability. The
visual gate determines whether the rendered result actually escapes convergence.

## Phase 2 — static composition gate

`PageDocument@2` requires `artistry`; legacy v1 documents migrate deterministically through the
selected archetype policy:

- a bounded creative thesis;
- a tension pair that prevents a safe single-note interpretation;
- one signature move declared by the selected `ArchetypeProfile`;
- stable node IDs that visibly carry the move;
- an optional governed escape-hatch reference.

The compiler evaluates this before producing an accepted `CompiledPage`. It scores thesis, tension,
valid evidence, required component/variant matches, and composition range. Each profile currently
requires at least 80/100. Failure returns `V7_ARTISTRY_INTENT_INVALID` or
`V7_DISTINCTIVENESS_GATE_FAILED`; authoring mutations remain transactional and roll back.

Isolated component stories may opt into report-only mode because one component cannot prove a page
composition. Product compilation remains fail-closed by default.

## Phase 3 — rendered distinctiveness gate

Candidate acceptance requires a `VisualDistinctivenessEvidence@1` record and all of these conditions:

- narrow, medium, and wide render evidence;
- visual verifier score >= 80;
- signature-move legibility >= 75;
- genericity <= 25;
- comparison with at least two other archetype outputs;
- minimum pairwise archetype distance >= 0.20;
- a passing Phase 2 static assessment.

ASA renders the same semantic page through all three supported archetype profiles at fixed 390×844,
768×900, and 1440×1000 viewports. `asa-structural-distance-v1` compares normalized edge placement,
contrast silhouette, tone, and chroma. Structure owns 82% of the metric, so palette replacement alone
cannot clear the 0.20 threshold. The least-distinct viewport is the pair's recorded distance.

Mechanical measurement does not invent the three judgement scores. Without a configured visual judge,
every candidate is persisted as `pending_judgement` and is ineligible for ranking. `measure` mode is for
shadow calibration; `gate` mode fails closed unless the authored candidate is explicitly `accepted`.

In `gate` mode ASA resolves the dedicated `visual-judge` model role and verifies that its declared inputs include
images before sending any screenshot. The judge receives three labeled PNGs, the profile rubric,
signature move, declared evidence node IDs, and mechanical distances. It must call one forced structured
tool with bounded scores and visible findings. Text-only providers fail the gate; image placeholders or
text-only approximations are forbidden.

An eliminated authored candidate may enter at most `ASA_V7_MAX_ARTISTRY_REPAIRS` repair rounds (default
2, hard maximum 4). Each round can use only `getDocument`, `getCatalog`, `setProps`, `replaceNode`, and
`moveNode`; mutation targets are restricted to evidence node IDs cited by the judge. The agent never sees
or edits compiled HTML. ASA recompiles, rerenders all candidates, and reruns the complete visual gate
after every change.

An escape hatch does not lower these thresholds. The numerical thresholds are initial policy constants;
shadow telemetry must calibrate them before v7 becomes the default, but weakening one requires a policy
change and recorded evidence—not an authoring prompt.

## Governed escape hatch

The escape hatch expands composition vocabulary without reopening raw HTML/CSS/JavaScript:

1. the document references a capability ID and version;
2. the capability registry must mark it approved;
3. archetype and target component must be compatible;
4. an existing governed fallback node is mandatory;
5. a bounded justification and an owner are attributable;
6. the compiler records the accepted capability in the distinctiveness assessment.

Production starts with an empty capability registry. Unknown, experimental, retired, mismatched, or
fallback-free capabilities fail with `V7_ARTISTRY_ESCAPE_UNAPPROVED`.

## Automated harvest promotion

Every saved harvested template is evaluated immediately and its lifecycle evidence is persisted in
object storage and the Postgres index.

| State | Automated requirement | Agent-visible |
|---|---|---|
| `quarantined` | Unsafe or insufficient structural/provenance evidence | No |
| `candidate` | Static promotion score >= 65 | No |
| `trial` | Score >= 80, accepted and licensed source, two independent source designs, accessibility and responsive passes, and a passing visual distinctiveness gate >= 75 | No |
| `approved` | Trial evidence plus attributable reviewer and timestamp | Yes |

Automation performs extraction, scoring, deduplication, candidate discovery, and trial qualification.
It cannot self-approve. Only an approved harvest can be converted into an
`ArtistryCapabilityDefinition`; that conversion preserves source candidate ID, archetype compatibility,
target component allowlist, and owner.

This is intentionally stricter than “the model liked it.” Repeated success and browser evidence are
required before a one-off composition can influence future authoring.

## Failure and telemetry semantics

- Static failure rejects compilation or the authoring mutation that caused it.
- Visual failure eliminates a candidate before ranking; repair targets the declared evidence nodes.
- Harvest failure quarantines the material and records findings; it never silently enters retrieval.
- Distinctiveness score, fingerprint, signature move, escape capability, pairwise distances, genericity,
  and promotion transition are required shadow telemetry dimensions.

## Current boundary

The compiler gate, three-archetype semantic fan-out, deterministic browser capture, structural image
measurement, elimination-before-ranking boundary, authoring tool, escape registry, promotion evaluator,
approved-harvest bridge, and tests are implemented. Artifact v2 persists static and rendered artistry
records plus screenshot digests, responsive distances, and pending/accepted/eliminated status.

The structured visual-judge adapter and bounded evidence-targeted repair loop are implemented. Artifact
v2 persists the final judgement plus every repair finding, attempted tool call, target set, summary, and
chained before/after document digest. The current dynamic DeepInfra model route declares text-only input,
so it is suitable for authoring/repair but intentionally cannot satisfy the visual gate. A genuinely
vision-capable `ASA_VISUAL_JUDGE_PROVIDER` / `ASA_VISUAL_JUDGE_MODEL` pair must be configured for gate-mode shadow runs.

The database-indexed comparison telemetry boundary is now implemented: run outcomes, static and rendered
artistry dimensions, fan-out candidates, fingerprints, governed escape use, repair counts, component use,
latency, measured model cost, and v6 linkage are tenant-scoped and queryable through `GET /v7/telemetry`.
The fixed 12-brief corpus, deterministic 72-run case/identity/repeat plan, dry-run-by-default execution
harness, raw digest-matched telemetry export, distribution analysis, and `GET /v7/calibration` report are
implemented. Coverage fails closed unless every case/identity cell has two judged authored results.
Observed quantiles and pass rates are descriptive only: the report always retains the source-controlled
baseline, and threshold changes require independent human labels plus an explicit policy-version review.
Full evidence remains immutable in object storage. The remaining product boundary is executing the full
corpus with a vision-capable provider, human labeling, a human-facing visualization, and wiring accepted
evidence into an explicit publish decision. No live vision-provider calibration was performed in this slice.
