# ASA v7 — Component-Authored Generation Engine

**Status:** In progress — durable shadow integration, browser runtime gate, and rendered-distinctiveness measurement implemented; see `ASA_V7_IMPLEMENTATION.md`
**Scope:** Architecture and incremental migration plan
**Primary change:** Agents author a versioned page document from governed components; ASA compiles,
renders, and verifies it deterministically.

## 1. Outcome

ASA v7 turns the current HTML-authoring pipeline into a product-grade composition system:

- the authoring agent selects semantic components, recipes, content, and assets;
- archetypes resolve into tokens, layout recipes, and enforceable constraints;
- a compiler validates and lowers a durable `PageDocument` into a renderer-neutral tree;
- a trusted runtime renders the tree, initially through Preact;
- deterministic checks reject mechanical failures before an LLM verifier sees the result;
- distinctiveness is a release invariant with static composition and rendered cross-archetype gates;
- Storybook is the human-facing catalogue and test laboratory, generated from the same component
  contracts consumed by the agent and compiler.

The v7 source of truth is data, not generated HTML. HTML becomes a build artifact.

## 2. Why v7

The current v5/v6 path already has strong foundations:

- archetype selection and bounded fan-out in `src/core/generation/pipeline.ts`;
- pure identity resolution and DTCG-shaped tokens in `src/core/design-system`;
- detailed creative direction in `src/core/archetypes/library`;
- deterministic page/UI templates in `src/core/templates`;
- harvested structural and component data in `src/core/harvest`;
- reprojectable bench assets and a persisted asset manifest;
- a critique loop with deterministic coherence and effect checks.

Its central product risk is that the composition agent still edits a scratch `index.html`, and the
critique reviser still rewrites complete HTML. That makes component reuse advisory, permits invalid
combinations, couples refinement to markup, and leaves accessibility and responsiveness to prompts.

The harvested component format demonstrates the transition point. Raw `html` plus scoped `css` is
valuable evidence and source material, but it is not yet a stable public contract: selectors can depend
on source-page context and behaviour is not typed.

The existential counter-risk is convergence: a component system can make every page valid while making
ASA artistically irrelevant. That risk is uniquely capable of hiding behind a completely green
correctness suite, so artistry is gated at Phase 2/3 rather than deferred to catalog expansion.

## 3. Design principles

1. **Agents decide intent; code guarantees validity.** Models choose content, hierarchy, components,
   variants, and creative register. Code owns schema, accessibility invariants, rendering, escaping,
   dependencies, and publishing.
2. **Semantic vocabulary, archetypal grammar.** Do not fork every component for every archetype.
   Components express roles; archetypes provide tokens, recipes, constraints, and a small set of
   signature capabilities.
3. **One contract, several projections.** Agent tools, JSON Schema, TypeScript types, Storybook controls,
   documentation, validation, and telemetry derive from one component definition.
4. **Renderer-neutral document, replaceable runtime.** `PageDocument` must not contain Preact nodes,
   Base Web override objects, CSS selectors, or Storybook concepts.
5. **Deterministic gates before model judgement.** Never spend verifier tokens on errors a schema,
   compiler, browser, or accessibility engine can identify precisely.
6. **Version every durable boundary.** Documents, components, recipes, tokens, compiler output, and
   renderer capabilities carry versions and migrations.
7. **No flag-day rewrite.** v6 HTML and v7 documents coexist until v7 meets quality and coverage gates.
8. **Correct but generic is failure.** Every product page declares a creative thesis and signature move;
   rendered candidates must remain measurably separated across archetypes before ranking or publishing.

## 4. Target architecture

```mermaid
flowchart LR
  U[User prompt] --> I[Intent and content plan]
  I --> A[Archetype selection]
  A --> ID[Resolved identity<br/>tokens + recipes + constraints]
  I --> R[Catalog retrieval]
  ID --> R
  R --> F{{Authoring fan-out}}
  F --> D[PageDocument candidates]
  D --> SV[Schema and policy validation]
  SV --> C[Compiler]
  C --> SD{Static distinctiveness gate}
  SD --> RT[Renderer tree]
  RT --> P[Preact runtime]
  P --> B[Browser artifacts<br/>HTML + CSS + assets]
  B --> DV[Deterministic verification]
  DV --> VD{Rendered distinctiveness gate}
  VD --> VV[Visual verifier and ranker]
  VV -->|document repair| F
  VV -->|accepted| O[(Versioned artifact store)]
  DV -->|component defect| Q[Quarantine / catalog issue]
  C -->|compiler defect| E[Engine diagnostic]

  CR[Component contracts] --> R
  CR --> C
  CR --> SB[Storybook]
  CR --> P
  SB --> T[Interaction, accessibility,<br/>responsive and visual tests]
```

### Responsibility boundaries

| Layer | Owns | Must not own |
|---|---|---|
| Intent planner | page kind, audience, goals, content requirements | markup or styling |
| Archetype resolver | identity tokens, recipes, constraints, signature capabilities | page content |
| Component catalog | semantic contracts, variants, slots, behaviours, compatibility | one-off generated CSS |
| Authoring agent | component selection, composition, content, bindings | HTML, arbitrary JS, selectors |
| Artistry gates | thesis evidence, signature commitment, cross-archetype separation, genericity | declaring taste by fiat or bypassing correctness |
| Compiler | validation, defaults, lowering, diagnostics, dependency collection | creative judgement |
| Renderer | safe DOM, hydration, SSR, event wiring, token projection | agent policy |
| Verifiers | mechanical correctness, usability, fidelity, candidate ranking | silent source mutation |

## 5. Durable contracts

### 5.1 PageDocument

The first schema should be deliberately small. It needs stable node IDs so refinement and verifier
feedback can target a subtree without rewriting a page.

```json
{
  "schemaVersion": 2,
  "id": "page_home",
  "kind": "marketing",
  "identity": {
    "archetypeId": "brutalist-maximalist",
    "designSystemId": "ds_123",
    "version": 1
  },
  "route": "/",
  "artistry": {
    "thesis": "A dense proof sheet whose construction is the visual argument.",
    "tensionPair": ["bureaucratic", "volatile"],
    "signatureMoveId": "visible-proof-sheet",
    "evidenceNodeIds": ["nav_main", "hero_main", "features_main"]
  },
  "nodes": [
    {
      "id": "hero_main",
      "component": "Hero",
      "componentVersion": 1,
      "variant": "data-led",
      "props": {
        "eyebrow": "UPDATED 14:32 EST",
        "headline": "READ EVERYTHING.",
        "primaryAction": { "label": "Open the index", "href": "#index" }
      },
      "slots": {}
    }
  ]
}
```

The document may reference registered assets, content bindings, actions, and approved expression
types. It may not contain raw HTML, raw CSS, JavaScript, arbitrary imports, or framework nodes.

### 5.2 ComponentDefinition

Each governed component definition supplies:

- stable name, semantic role, owner, version, and lifecycle state;
- props schema with defaults and content constraints;
- named slots, allowed children, cardinality, and nesting rules;
- variants and capability requirements;
- accessibility invariants and interaction contract;
- responsive behaviour and supported container ranges;
- token dependencies and supported archetype recipes;
- agent-facing description, use-when, avoid-when, and examples;
- renderer implementation mapping;
- Storybook story/test manifest;
- migration functions for breaking versions.

### 5.3 ArchetypeProfile

The prose dossiers remain the creative source. Add a machine-readable companion projection:

- semantic tokens and permitted token ranges;
- component recipes such as `Hero:data-led` or `Nav:dense-index`;
- layout constraints such as density, alignment, grid, and whitespace bounds;
- forbidden treatments;
- content voice and vocabulary;
- preferred asset styles and bench capabilities;
- signature components that are genuinely archetype-specific;
- verifier rubrics and tolerances.

This avoids a component-by-archetype fork. Most components are shared; recipes make them feel native.

### 5.4 Compiler output

Lower `PageDocument` into a normalized renderer tree containing only:

- resolved component versions and defaulted props;
- resolved recipe and token references;
- explicit responsive/container rules;
- asset and behaviour dependencies;
- source-map entries back to document node IDs;
- structured warnings and errors.

The compiler output is cacheable and should be reproducible from the document, catalog lockfile,
identity, and compiler version.

### 5.5 Artistry and distinctiveness evidence

Artistry is durable product data, not a prompt suffix. `PageDocument@2.artistry` records the creative
thesis, tension pair, governed signature move, evidence nodes, and optional escape-hatch reference.
`CompiledPage.distinctiveness` records the static score and composition fingerprint.

Phase 2 fails compilation below the archetype policy threshold. Phase 3 fails candidate acceptance
without three viewport measurements, signature legibility, bounded genericity, and sufficient pairwise
distance from at least two other archetype outputs. See `ASA_V7_ARTISTRY_GATES.md` for thresholds,
failure semantics, and the automated harvest lifecycle.

The Phase 3 measurement path reprojects one semantic document across the supported identities, captures
three fixed responsive frames, and records a structure-weighted image distance per pair and viewport.
Mechanical evidence remains pending until a visual judge supplies rubric scores; pending candidates are
never rankable, and gate mode fails closed. The production adapter verifies image capability, forces a
structured verdict, and constrains findings to declared evidence nodes. Eliminated authored candidates may
enter a bounded typed repair loop; each revision is recaptured and rejudged, never patched at the HTML layer.

An artistry escape hatch references a versioned approved capability plus a governed fallback. It cannot
carry implementation code and cannot reduce visual acceptance thresholds. Harvested compositions enter
that registry only through evidence-based promotion with attributable final approval.

## 6. Component strategy

### Three levels

1. **Primitives:** Button, Link, Input, Text, Heading, Stack, Grid, Surface, Icon, Dialog.
2. **Patterns:** Navbar, Hero, Card, FeatureGrid, PricingTable, Testimonial, FAQ, Footer, DataTable.
3. **Page recipes:** marketing, editorial, product detail, dashboard, onboarding, auth, settings.

Agents normally compose patterns and page recipes. Primitive-level composition is permitted only in
bounded slots; otherwise the search space and invalid-state surface become too large.

### Base Web policy

Base Web is an implementation reference and a candidate primitive substrate, not ASA's public API.

- wrap any adopted Base Web primitive behind an ASA component contract;
- do not expose `overrides`, Styletron internals, or Base Web prop names to documents or agents;
- preserve ASA-owned semantics, accessibility requirements, and visual recipes;
- keep a native implementation path for components that do not survive the Preact compatibility gate;
- copy or vendor source only after an ADR records why ordinary dependency use is insufficient;
- retain upstream copyright and license notices for any vendored code.

### Storybook policy

Storybook is a projection and quality surface, not the canonical registry. Generate or validate stories
against `ComponentDefinition` so the runtime, agent catalog, and workshop cannot drift.

Required story coverage per component:

- every supported variant and interaction state;
- loading, empty, error, disabled, and long-content states where applicable;
- narrow, medium, and wide containers;
- representative archetype recipes, not every Cartesian combination;
- keyboard and interaction tests;
- automated accessibility checks;
- visual baselines for stable components.

## 7. Runtime decision: Preact behind a compatibility gate

Preact is the preferred v7 runtime because the published artifact should be small and the component
workshop supports a Preact/Vite path. It is not accepted solely on bundle-size claims.

Build a vertical compatibility spike with:

- SSR and hydration;
- token/theme injection without a flash of incorrect styling;
- Button, Input/FormControl, Menu, Select, Modal/Drawer, Popover/Tooltip, and DataTable;
- portals, focus return, keyboard navigation, controlled inputs, and event semantics;
- Styletron ordering and server-side style extraction if Base Web is present;
- Storybook interaction and accessibility tests;
- production build size and runtime measurements.

**Exit gate:** no P0 accessibility or hydration defects; no unowned compatibility patches; representative
page JS and CSS budgets agreed from measurements. If the gate fails, keep the `PageDocument` and compiler
unchanged and use a React renderer or ASA-native Preact primitives. The architecture must make that a
runtime decision, not a document migration.

**Measured decision (2026-07-12):** the native ASA Preact runtime passes its hydration, keyboard, and
three-viewport browser gates. Base Web 18.2.0 fails the representative gate because Select interaction
is nondeterministic and Select/DataTable cannot preserve strict SSR markup. ASA-native
Preact components are therefore the v7 runtime path; see `ASA_V7_RUNTIME_GATE.md` for the matrix and
dependency findings.

## 8. Verification and repair

### Deterministic gates

Run in this order:

1. JSON/schema validation and size/depth limits;
2. component/version existence and slot compatibility;
3. archetype/component policy checks;
4. static artistry intent and distinctiveness score;
5. compiler diagnostics and dependency resolution;
6. SSR/hydration smoke test;
7. browser console and network errors;
8. accessibility rules and keyboard journeys;
9. overflow, clipping, text collision, and responsive screenshots;
10. rendered distinctiveness and cross-archetype distance;
11. performance and artifact budgets.

### Model verifier

The visual verifier evaluates only questions that need judgement: hierarchy, content coherence,
archetype fidelity, product suitability, originality, and candidate ranking. Its findings use structured
codes and target document node IDs.

Repair routing is explicit:

- document/content issue -> authoring repair operation;
- invalid catalog contract -> catalog quarantine and maintainer issue;
- compiler failure -> engine diagnostic, never prompt compensation;
- renderer failure -> runtime diagnostic;
- asset failure -> asset pipeline retry or approved fallback.

Repairs are JSON Patch-like document operations or typed authoring tool calls. A verifier never rewrites
the compiled HTML.

## 9. Proposed code organization

Introduce v7 alongside the existing code. A workspace split is preferable once the first vertical slice
proves the boundaries:

```text
asa/
  packages/
    v7-contracts/          PageDocument, definitions, diagnostics, migrations
    v7-catalog/            registry, retrieval index, catalog lockfile
    v7-components/         ASA-owned components and Base Web adapters
    v7-compiler/           validate, normalize, lower, source maps
    v7-renderer-preact/    SSR, hydration, token projection, behaviours
    v7-storybook/          generated stories, docs, interaction/a11y tests
    v7-verifier/           deterministic browser gates and visual rubric
  src/core/v7/
    intent/                intent and content planning
    author/                catalog tools and PageDocument authoring loop
    orchestration/         fan-out, ranking, repair, persistence adapters
    migration/             v6 coexistence and import adapters
```

Do not move existing v6 modules merely to match this layout. New v7 contracts should first consume them
through adapters; extraction follows proven use.

## 10. Delivery phases

### Phase 0 — References, ADRs, and measurements

Deliver:

- pinned Storybook and Base Web reference checkouts;
- license and update notes;
- ADRs for canonical registry, Preact gate, Base Web adoption boundary, styling/SSR, and artifact format;
- baseline measurements for current generation latency, critique pass rate, accessibility defects,
  artifact size, and cost.

Exit: architectural choices are reversible and baseline metrics are reproducible.

### Phase 1 — Contracts and catalogue kernel

Deliver:

- `PageDocument@2` (with v1 migration), `ComponentDefinition@1`, `ArchetypeProfile@1`, and diagnostic schemas;
- runtime validation, migrations, stable IDs, size/depth limits, and catalog lockfile;
- first catalog of roughly 10 primitives and 6 high-value patterns;
- generator that produces agent-facing catalog summaries and Storybook metadata.

Exit: invalid documents fail with stable diagnostic codes; contract round-trip and migration tests pass.

### Phase 2 — One vertical page family

Implement one marketing-page slice end to end:

- Navbar, Hero, FeatureGrid, CTA, Footer;
- three meaningfully different archetype profiles, including `brutalist-maximalist`;
- compiler, SSR renderer, asset bindings, and Storybook;
- narrow/medium/wide render tests and accessibility/interaction checks.
- required artistry thesis/signature evidence and static distinctiveness fingerprints;
- rendered comparison evidence demonstrating that the three identities do not collapse to one template.

Exit: the same semantic document can render coherently under all three identities, with no raw HTML/CSS
in the document, no P0 verification failures, a passing static distinctiveness score, and a passing
three-viewport cross-archetype gate. Correctness alone cannot satisfy the exit.

### Phase 3 — Schema authoring and bounded fan-out

Deliver:

- intent/content planner;
- retrieval over compatible patterns, recipes, and examples;
- constrained authoring tools (`addNode`, `setProps`, `replaceNode`, `moveNode`, `bindAsset`);
- `setArtistryIntent`, governed escape capabilities, and evidence-targeted artistry repair;
- candidate fan-out, cheap static elimination, render, visual ranking, and targeted repair;
- token, latency, retry, rejection, and component-use telemetry.

Exit: authoring produces schema only; every accepted artifact is reproducible from persisted inputs and
catalog lockfile; candidates failing rendered distinctiveness are eliminated before ranking, even when
all correctness gates pass.

### Phase 4 — Verification and refinement migration

Deliver:

- browser verification harness and structured findings;
- document-node source maps;
- verifier repair routing;
- refine operations that mutate `PageDocument`, replacing full-HTML rewrite paths for v7 artifacts;
- fail-closed publishing policy for P0 defects and explicit fail-open rules for degraded aesthetic review.

Exit: a v7 page can be generated, diagnosed, repaired, and republished without editing compiled HTML.

### Phase 5 — Catalog expansion and harvest promotion

Deliver:

- additional page families and interaction patterns;
- harvest analysis that proposes candidate definitions/recipes rather than publishing raw fragments;
- automated lifecycle: quarantined -> candidate -> trial, with attributable approval before visibility;
- approved-harvest conversion into owned, archetype- and target-scoped artistry capabilities;
- usage, failure, and duplication reports guiding catalog investment.

Exit: harvested material cannot enter the agent-visible approved catalog without contract, ownership,
stories, tests, and provenance.

### Phase 6 — Dual-run migration and v7 default

Deliver:

- route/job flag selecting v6 HTML or v7 document generation;
- shadow runs on representative prompts;
- comparison dashboard for quality, cost, latency, failure rate, and diversity;
- rollback switch and immutable v6 artifact support;
- v7 default only after the agreed service-level gates hold.

Exit: v7 meets or exceeds v6 visual acceptance while materially improving reproducibility,
accessibility, editability, and component reuse.

## 11. Migration mapping

| Existing capability | v7 treatment |
|---|---|
| `archetypes/select.ts` | retain behind selection interface |
| archetype Markdown dossiers | retain; compile machine profile companions |
| `resolveDesignSystem` and DTCG tokens | retain and version; add component recipe projection |
| `composeVibe` scratch HTML | replace with one in-memory typed-document session; persist only the final compiled artifact |
| deterministic templates/UI shells | seed page recipes and examples |
| bench asset sources/manifest | retain and extend with governed creative capabilities; bind only registered typed asset references |
| harvested templates/components | treat as quarantined evidence and recipe candidates |
| `critiqueLoop` | split judgement from repair; target document nodes |
| HTML persistence | keep as compiled artifact; persist document and catalog lockfile beside it |
| OpenPencil refine path | adapt operations to document nodes where possible; preserve legacy path |

## 12. Testing and release gates

Each change must be checked at the narrowest useful level:

- schema fixtures and property-based tree tests;
- catalog compatibility and migration tests;
- compiler golden tests and deterministic hashes;
- component unit, interaction, keyboard, and accessibility tests;
- Storybook render and visual tests;
- SSR/hydration and CSP tests;
- three-width page screenshots plus long/localized content;
- static artistry failures, cross-archetype distance, signature legibility, and genericity gates;
- end-to-end generate -> validate -> compile -> render -> verify -> repair;
- v6/v7 shadow comparisons over a fixed prompt corpus.

Initial product gates should include zero known P0 accessibility/hydration failures, zero arbitrary code
in documents, deterministic rebuilds, bounded repair loops, full provenance, a static distinctiveness
score >= 80, rendered signature legibility >= 75, genericity <= 25, pairwise archetype distance >= 0.20,
and measured performance budgets. Shadow data must calibrate these initial artistry thresholds before v7
becomes default; changes require explicit policy evidence.

## 13. Risks and controls

| Risk | Control |
|---|---|
| Component catalogue makes every site look alike while tests stay green | Phase 2 static gate, Phase 3 rendered cross-archetype gate, governed escape capabilities, automated harvest promotion |
| Component x archetype explosion | shared semantics plus archetype recipes; signature components by exception |
| Base Web/Preact incompatibility | vertical spike, wrapper boundary, replaceable renderer |
| Storybook becomes a second source of truth | generate/validate it from component contracts |
| Schema becomes an untyped escape hatch | no raw HTML/CSS/JS; capability allowlist and depth/size limits |
| Compiler bugs trigger agent retry storms | typed diagnostics and owner-based routing |
| Harvest imports hidden coupling | quarantine and promotion workflow with tests/provenance |
| v7 migration stalls feature work | dual-run flag, vertical slices, preserve v6 artifacts and APIs |
| Model verifier changes valid source unpredictably | verifier reports findings; authoring tools apply typed document repairs |

## 14. Reference repositories

The upstream repositories are intentionally outside ASA's dependency tree:

| Project | Local path | Upstream | Checkout |
|---|---|---|---|
| Storybook | `../reference-projects/storybook` | `https://github.com/storybookjs/storybook` | `5e07a71e4debfa06666dd2543ba7e5bdc01c5e9e` (MIT) |
| Base Web | `../reference-projects/baseweb` | `https://github.com/uber/baseweb` | `cf8bb45cff9d65f0d556fec37362214e84134338` (`baseui` 18.2.0, MIT) |

They are reference inputs, not vendored dependencies. Any future update should record the new commit and
rerun the relevant compatibility spike. Any source copied into ASA requires provenance and the upstream
license notice in the destination.

## 15. First implementation slice

Start with the smallest path that tests every architectural claim:

1. write the four v7 contracts and validators;
2. define Stack, Grid, Heading, Text, Button, Navbar, Hero, FeatureGrid, CTA, and Footer;
3. project `swiss-modernist`, `brutalist-maximalist`, and `art-deco-luxe` into recipes;
4. compile and render one marketing `PageDocument` through Preact;
5. expose the components and three recipe views in Storybook;
6. run SSR/hydration, keyboard, accessibility, responsive, and visual checks;
7. let one constrained agent author only that document shape;
8. compare it against the current HTML authoring path on a fixed prompt set.

Do not begin by migrating every archetype or harvesting every existing output. The first slice should
prove that one semantic page can remain structurally valid, visually distinctive, and repairable across
three identities.
