# ASA V5 — Agent Architecture

The **redesign surface**. This is the current, as-built agent/generation pipeline (grounded in the
code, not aspirational). Edit the Mermaid below to propose a redesign — it renders natively in
VS Code (Markdown preview) and GitHub.

There are exactly **three LLM agents** in the whole path. Everything between them is **deterministic
code** — the design-system resolver is pure (no model), which is *why* the same archetype used to look
identical every time, and where the palette-family fix landed.

```mermaid
flowchart TD
  U([User prompt]) --> API["HTTP API — server/index.ts<br/>POST /generate · /append · /refine · /style-drop"]
  API --> JOB

  %% ─────────────── Orchestrator (deterministic) ───────────────
  subgraph ORCH["Orchestrator — pipeline.ts · deterministic, code-controlled"]
    direction TB
    JOB["job: count, seedPalette"] --> SEL0["selectBatchDirections()"]
    SEL0 --> PLAN["planItem(): flat index →<br/>(archetype, variantSeed, paletteVariant)"]
    PLAN --> POOL{{"runPool — GEN_CONCURRENCY = 4<br/>one worker per vibe"}}
  end

  %% ─────────────── ① Selection Agent (LLM) ───────────────
  SEL0 -. "1 LLM call" .-> SELA
  subgraph SELA["① SELECTION AGENT — archetypes/select.ts"]
    direction TB
    SELM["model role: archetype-select<br/>Haiku 4.5 / glm-5.2 · cheap"]
    SELT["forced tool: submit_archetype_selections<br/>scores all 9 archetypes → top-N"]
    SELF["deterministic fallback · prompt-memoized"]
  end
  SELA --> DIRS["Top-N archetype directions"] --> PLAN

  %% ─────────────── ② Resolver (NO LLM) ───────────────
  PLAN --> RES
  subgraph RES["② DESIGN-SYSTEM RESOLVER — resolve.ts · PURE, no model"]
    direction TB
    TABLES["COLOR_BY_MOOD (palette FAMILIES ← new)<br/>TYPE_BY_STANCE · LAYOUT_BY_STANCE"]
    PERTURB["perturbTokens(variantSeed)<br/>paletteVariant → pick family member"]
    TABLES --> PERTURB --> DS[["DesignSystem<br/>tokens + brief + assets{}"]]
  end
  DS --> COMP
  DS --> BG

  %% ─────────────── ③ Composition Agent (LLM, ×N pooled) ───────────────
  POOL --> COMP
  subgraph COMP["③ COMPOSITION AGENT — vibe-composer.ts · ×N pooled"]
    direction TB
    SYS["System prompt — assembleArchetypeSystemPrompt<br/>archetype · design_system(locked tokens) · page_filters<br/>award_craft · freeze_warp · craft_floor · tools · self_grading"]
    AG["Agent (pi-agent-core)<br/>model role: generation — Sonnet 4.6 / glm-5.2"]
    SCR[("scratch index.html<br/>:root = design tokens")]
    SYS --> AG
    AG -. "read / edit (incremental)" .-> SCR
    AG --> CORE
    AG --> BENCH
  end

  subgraph CORE["Core tools — the whole non-bench surface"]
    direction LR
    T1["read"]
    T2["edit"]
    T3["find_image<br/>stock + logo slot"]
  end

  subgraph BENCH["Bench sub-tools (8) — bespoke on-thesis assets"]
    direction TB
    B1["generate_illustration"]
    B2["generate_cinemagraph"]
    B3["generate_ascii_motion"]
    B4["generate_ascii_art"]
    B5["add_screen_fx · PostFX"]
    B6["add_lens"]
    B7["add_mirror_hero"]
    B8["add_interactive_character"]
  end

  %% Bench tools → Davinci's Bench engines
  B1 --> E_SANJI["Sanji / svg-agent · vector<br/>own model: ASA_BENCH_MODEL"]
  B4 --> E_ASCII["ascii-engine · glyph selectors + PostFX"]
  B5 --> E_ASCII
  B2 --> E_SCOP["Scopper · regl cinemagraph"]
  B8 --> E_RIG["Scopper rig · PixiJS"]

  %% ─────────────── Per-job background jobs ───────────────
  subgraph BG["Per-job background — latency decouple"]
    direction TB
    LOGO["startLogoJob — 1 Sanji mark / job"]
    POOLILLO["illustrationPool — generate-once, reproject-many"]
  end
  LOGO -. "recolor per variant" .-> COMP
  POOLILLO -. "reproject per palette" .-> B1

  %% ─────────────── Output + persistence ───────────────
  COMP --> VIBE[["Vibe: html + designSystem<br/>+ assets: AssetSource[] (reprojectable)"]]
  VIBE --> DB[("Postgres — designs<br/>html · assets · archetype_id")]

  %% ─────────────── ④ Post: workbench + refine ───────────────
  DB --> WB
  subgraph WB["④ WORKBENCH + REFINE — post-generation"]
    direction TB
    EDIT["applyTokenEdit → AssetGenerator registry.reproject<br/>recolor logo / illustration / scopper — deterministic"]
    CRIT["critique-pass — model role: critique · Sonnet / glm"]
    REF["refine AGENT — OpenPencil MCP tool calls"]
  end

  classDef engine fill:#3a2410,stroke:#f0a860,color:#fff;
  classDef store fill:#10243b,stroke:#6cb2f0,color:#eaf4ff;
  classDef agentNode fill:#3b2a5a,stroke:#b79cff,color:#fff;
  class E_SANJI,E_ASCII,E_SCOP,E_RIG engine;
  class DB,SCR,VIBE store;
  class REF agentNode;

  style SELA fill:#241a38,stroke:#b79cff,color:#fff
  style COMP fill:#241a38,stroke:#b79cff,color:#fff
  style WB fill:#241a38,stroke:#b79cff,color:#fff
  style RES fill:#0f2c22,stroke:#5fd6a6,color:#eafff5
```

## How to read it

| Colour | Meaning |
|---|---|
| 🟣 purple | **LLM agent** — a model is in the loop (there are only 3 + the refine agent) |
| 🟢 green | **Pure / deterministic** — no model; reproducible from inputs |
| 🟠 orange | **Bench engine** — generates structured, editable assets (SVG / regl / PixiJS / ascii), not raster |
| 🔵 blue | **State** — scratch file, the Vibe, Postgres |

### The three agents

1. **Selection agent** (`archetypes/select.ts`) — one cheap call, forced single tool, scores the 9
   archetypes → top-N. Falls back to a deterministic picker; memoized by prompt.
2. **Composition agent** (`vibe-composer.ts`) — the workhorse. One `pi-agent-core` Agent **per vibe**,
   run through a concurrency pool of 4. It edits a scratch `index.html` incrementally through
   `read`/`edit`/`find_image` + the 8 bench tools. The system prompt hands it a **locked** design
   system (it cannot invent colours). Its final on-disk file *is* the deliverable.
3. **Refine agent** (`refine.ts`) — post-selection, drives OpenPencil via MCP tool calls to edit a
   chosen vibe.

### Model tiers (per-role routing, `model-config.ts`)

| Role | Anthropic default | Z.ai (GLM) | Where |
|---|---|---|---|
| `archetype-select` | Haiku 4.5 | glm-5.2 | selection agent |
| `generation` | Sonnet 4.6 | glm-5.2 | composition agent |
| `critique` | Sonnet 4.6 | glm-5.2 | critique-pass |
| bench (`ASA_BENCH_MODEL`) | cheap tier | provider cheap tier | Sanji/svg-agent, its own recursive IR loop |

(`brief`, `manifesto` roles exist in `model-config.ts` but are v3-era / not on the archetype path.)

## Where the leverage is (redesign notes)

The current shape is **agent-thin, resolver-thick**: two of the three "creative" decisions (identity,
tool-appropriateness) are made in *deterministic code around* the composition agent, not by it.

- **Identity is chosen before the agent runs** — the resolver (🟢) picks palette/type/layout from
  tables. Palette *families* (just shipped) widened the colour axis; type & layout are still 1:1
  lookups (same over-determinism, next candidates).
- **The composition agent is told what NOT to do more than what to reach for** — the `<tools>` block
  narrates only 6 of 8 tools and a stale ascii param set, and `<self_grading>` rewards archetype
  faithfulness but says nothing about asset richness. (The tool-narrative + archetype→tool-recipe
  wiring is the open item from the earlier discussion.)
- **No feedback edge into the agent** — `critique-pass` runs *after* the vibe is written; the agent
  never sees its own grade mid-loop. A redesign could close that loop (self-critique tool, or a
  generate→judge→revise micro-loop per vibe).

Three redesign directions this diagram makes visible:
1. **Push decisions into the agent** — replace/augment the deterministic resolver with a bounded
   generative identity step (the "option 4" palette-by-prompt-within-guardrails idea).
2. **Make the composition agent capability-aware** — per-archetype signature-tool recipes so the 8
   bench tools get used on-thesis, not ignored.
3. **Add a verify loop** — a judge edge from critique back into the composition agent before persist.
