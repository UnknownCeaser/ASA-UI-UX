# ASA V7 — Expressiveness Parity Assessment

**Written 2026-08-06.** Product and architecture assessment comparing ASA V7 with ASA V5,
OpenPencil, and OpenDesign.

**Status:** Directional proposal, not an approved implementation plan.

**Related:** [ASA V7 Expressive Substrate Plan](./ASA_V7_EXPRESSIVE_SUBSTRATE_PLAN.md),
[ASA V7 Re-architecture](./ASA_V7_REARCHITECTURE.md), and
[ASA V5 Agent Architecture](./AGENT_ARCHITECTURE.md).

## Executive conclusion

V7's design-quality gap is structural. V7 has become a highly governed page compiler, while
OpenPencil and OpenDesign give agents genuinely expressive authoring surfaces.

V7 does not primarily need more archetypes, registers, or predefined components. It needs:

1. a larger creative action space;
2. visual perception inside the authoring loop;
3. composition-first generation rather than template completion;
4. editable creative asset sources;
5. composable design skills and persistent designer sessions; and
6. evaluation against external quality baselines rather than only V7's own grammar.

The governing product decision is:

> V7's catalog should be the safe foundation and fallback, not the complete boundary of what the
> agent is allowed to imagine.

This preserves V7's strengths—reproducibility, accessibility, provenance, deterministic rendering,
and immutable revisions—while restoring the creative latitude that makes V5 competitive.

## Why V7 feels less expressive

### V5 gives the agent a medium

V5 gives the composition agent a nearly blank HTML document and lets it invent layout, CSS, SVG,
animation, hierarchy, and composition directly. The final state of `index.html` is the artifact.
Filesystem access is constrained without constraining the visual vocabulary. See
`src/core/generation/vibe-composer.ts` and `src/core/agent-toolkit/scratch-tools.ts`.

V5 therefore combines:

- an open HTML/CSS composition surface;
- incremental read/edit authoring;
- detailed archetype direction;
- generated identity and design-system tokens;
- bespoke Bench assets; and
- direct control over the final visual implementation.

### V7 gives the agent a governed selection space

V7 reverses that relationship:

- the source of truth is a validated `PageDocument`;
- the renderer is closed to the agent;
- the catalog contains 27 governed components for marketing and editorial pages;
- the agent may choose only retrieved components, registered assets, predefined variants, marks,
  placements, and registers;
- HTML, CSS, JavaScript, raw SVG, framework nodes, and raw asset URLs are forbidden; and
- every mutation must leave the document valid immediately.

This produces a strong combinatorial design system, but not an open-ended design medium.

The most revealing internal finding is already recorded in `authoring-session.ts`: 94 of 96
registers shared the same universal five-section spine, accounting for 71% of each page, and five
blinded review rounds identified residual genericity there. `commitBlueprint` makes the register's
blueprint replaceable, but the replacement is still limited to components that register permits.
The model may rearrange the vocabulary; it cannot invent a new visual sentence.

### The visual judge is downstream of authorship

V7 captures and judges rendered work after authoring, then permits bounded repairs. This is valuable
quality control, but it does not enlarge the original author's expressive surface.

The repair agent:

- receives textual findings rather than the actual rendered page as an authoring surface;
- cannot inspect or edit HTML/CSS;
- may target only declared evidence nodes; and
- is restricted to a small mutation set such as `setProps`, `replaceNode`, and `moveNode`.

A visual judge can reject generic work. It cannot make a restricted author expressive.

## Reference-model comparison

| System | Primary authoring surface | Why it is expressive |
|---|---|---|
| ASA V5 | A real HTML/CSS scratch file | The agent can invent implementation and composition directly. |
| OpenPencil | A live vector document exposed through 100+ granular MCP tools | The agent can inspect and manipulate geometry, layout, fills, components, variables, and exports in a visual medium. |
| OpenDesign | A persistent filesystem workspace driven by an existing coding-agent CLI | The agent owns its normal loop and can use files, skills, design systems, code, assets, and iterative preview. |
| ASA V7 | A validated `PageDocument` over a closed component/register catalog | The agent selects and configures approved expressions but cannot freely create new ones. |

The contrast is not “typed versus untyped.” OpenPencil is strongly structured and still expressive.
The contrast is whether the structure exposes enough atomic primitives for new compositions to emerge.

## Required architectural changes

### 1. Introduce a hybrid document model

Keep `PageDocument` for semantics, accessibility, content provenance, persistence, and responsive
guarantees. Add expressive, renderer-neutral node types beneath it:

- **`CustomComposition`** — arbitrary constraint-based nesting, grid tracks, overlap, transforms,
  masks, clipping, and responsive rules;
- **`VectorScene`** — editable paths, type, geometry, gradients, patterns, filters, and generated
  illustration IR; and
- **`MotionScene`** — timelines, scroll relationships, states, transitions, and a required
  reduced-motion fallback.

These should be safe declarative IR, not unrestricted executable JavaScript.

```text
PageDocument
├── semantic components
├── governed catalog components
├── CustomComposition
├── VectorScene
└── MotionScene
```

This is the path toward OpenPencil-like expressiveness without abandoning V7's auditability.

Approved escape fragments from the existing Expressive Substrate Plan remain useful as harvested
examples and safe fallbacks. They are not sufficient as the only novelty mechanism because the model
still cannot create or transform the underlying visual grammar.

### 2. Put visual perception inside authoring

Add first-class author tools:

- `renderPreview(viewport)`;
- `capturePage(viewport)`;
- `captureNode(nodeId, viewport)`;
- `inspectComputedLayout(nodeId)`;
- `inspectOverflow()`;
- `compareBeforeAfter()`; and
- `annotateScreenshot()`.

The original author should see narrow, medium, and wide renders during composition. Visual feedback
must not be reserved for the release judge.

The desired loop is:

```text
author operation
  -> validate hard invariants
  -> render draft
  -> inspect visual result
  -> revise composition
  -> repeat
  -> release judgement
```

### 3. Make generation composition-first

Stop beginning from a mostly completed register page. A seed should provide identity and constraints,
not the answer.

The default flow should be:

1. produce three substantially different composition plans;
2. render low-cost visual drafts;
3. select the strongest composition visually;
4. author content, assets, interaction, and responsive behavior into it;
5. run iterative visual critique; and
6. commit only after legality checks pass.

Use `brief` or a near-empty seed by default. Require an authored composition decision before the
agent receives a completed section spine.

### 4. Support draft transactions

Transactional validation is appropriate for committed state, but requiring every intermediate
mutation to compile inhibits exploratory construction. Add:

- `beginDraft`;
- multiple temporarily incomplete operations;
- `previewDraft`;
- `validateDraft`;
- `commitDraft`; and
- `discardDraft`.

Hard constraints apply at commit. During drafting, missing bindings, incomplete stages, unresolved
anchors, and temporarily invalid layout relationships should be actionable warnings.

This preserves deterministic output while allowing several interdependent pieces to be assembled
before the whole becomes valid.

### 5. Expose editable creative asset IR

V7 currently projects Bench output into bounded metadata and asset IDs. That is safe, but it prevents
the page author from art-directing the asset as part of the composition.

Add operations to:

- inspect and edit illustration layers;
- recolor or restyle an asset using identity tokens;
- alter logo geometry;
- change crop, composition, focal point, depth, and masks;
- revise a motion scene or rig;
- regenerate only one region or layer; and
- bind source parameters to design-system tokens.

The safe solution is not to hide the IR. It is to define typed, editable IR and validate it.

### 6. Add a composable skill system

V7's centralized archetype policies should be complemented by file-based, project-selectable design
skills containing instructions, references, examples, and assets. Useful initial skills include:

- editorial art direction;
- experimental typography;
- information visualization;
- spatial web composition;
- interaction choreography;
- luxury product imagery;
- diagram design;
- conversion-oriented landing pages; and
- responsive recomposition.

Skills should include visual references and working examples, not only prose. A project-level
`DESIGN.md`-equivalent should carry the identity contract across pages and sessions.

### 7. Make designer sessions persistent

Generation should become a durable design session with:

- conversation and tool history;
- selected-node context;
- reusable identity and asset libraries;
- multi-page awareness;
- undoable operations;
- page-to-page visual references; and
- user edits treated as first-class state.

This is the common advantage behind OpenPencil's live document and OpenDesign's persistent workspace.
It turns one-shot generation into a design practice.

### 8. Broaden the agent runtime

V7 may retain its in-process authoring agent, but the authoring contract should also support capable
external agents through ACP or an adapter layer. The runtime must be able to:

- resume a design session;
- retain context and visual evidence;
- use native skills;
- stream tool activity;
- request permissions; and
- work against a narrowly scoped project or document workspace.

This should be an additional execution option, not a reason to surrender V7's compiler and publication
boundaries.

## Separate legality from taste

V7's hard guarantees are valuable and should remain hard:

- schema integrity;
- safe rendering;
- accessibility invariants;
- content provenance;
- responsive containment;
- asset compatibility;
- deterministic compilation; and
- publication integrity.

Taste constraints should usually be advisory during drafting:

- genericity;
- preferred section structure;
- density and ornament preferences;
- signature strength;
- composition similarity; and
- whether a visual move is sufficiently archetypal.

Taste gates may still determine publication, but they should not unnecessarily remove operations from
the authoring language. A system cannot evaluate its way into expressiveness.

## Evaluation required for parity

The existing V7 gates primarily measure whether a page satisfies V7's own grammar. They do not establish
parity with V5, OpenPencil, or OpenDesign.

Build a blinded benchmark in which the same briefs are produced by:

- ASA V5;
- current V7;
- hybrid/expressive V7;
- OpenDesign; and
- an OpenPencil-assisted coding agent.

Use pairwise preference rather than isolated rubric scores. Evaluate:

- originality;
- composition;
- art-direction coherence;
- typography;
- responsive quality;
- brief specificity;
- perceived authorship;
- interaction quality; and
- editability.

The release metric should be a human preference win rate against V5 and the external references, not
only “passed V7 distinctiveness policy.”

## Recommended implementation order

### Phase 1 — restore feedback and composition

1. Add in-loop screenshots, node captures, and computed-layout inspection.
2. Default to brief/near-empty seeds.
3. Generate and visually rank multiple composition candidates.
4. Add draft transactions.

### Phase 2 — enlarge the authoring language

5. Introduce `CustomComposition`.
6. Introduce `VectorScene` and editable Bench IR.
7. Introduce `MotionScene` with deterministic reduced-motion fallbacks.

### Phase 3 — build the design workspace

8. Add composable skills and a durable identity file.
9. Add persistent multi-page designer sessions and selected-node refinement.
10. Add ACP/external-agent execution as an alternative authoring runtime.

### Phase 4 — prove parity

11. Run blinded pairwise benchmarks against V5, OpenDesign, and OpenPencil-assisted agents.
12. Promote the hybrid path only when it wins on design preference without regressing V7's hard
    guarantees.

## Non-goals

- Do not return wholesale to unrestricted, unreviewed HTML as the only durable source of truth.
- Do not weaken security, accessibility, provenance, or publication integrity to improve screenshots.
- Do not require every expressive primitive to become a bespoke top-level catalog component.
- Do not treat more registers or a lower genericity score as proof of parity.
- Do not let a downstream judge substitute for visual feedback during authorship.

## Decision summary

V5, OpenPencil, and OpenDesign are expressive because their agents can work in a medium: code, a canvas,
or a persistent filesystem. V7 currently lets its agent work in a product catalog.

The route to parity is a hybrid system:

- semantic and governed at the page boundary;
- visually observable during authoring;
- open-ended within safe declarative composition, vector, and motion substrates;
- persistent across refinement and pages; and
- judged against external creative baselines.

That is the smallest architectural change that can plausibly retain V7's reliability while recovering
V5-level authorship.
