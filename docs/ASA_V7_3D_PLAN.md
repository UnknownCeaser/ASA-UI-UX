# ASA V7 — 3D / Spatial SFX Plan

Dated 2026-07-24. Motivated by Variant.com parity analysis: feed-grade "3D" is three things —
shader-gradient heroes, CSS depth (tilt/parallax/perspective), and occasional canned embedded
scenes. Almost none of it is authored 3D. ASA can match the visible bar cheaply and then exceed it
with capability no feed tool has. Three tiers, each governed, each gated before rollout authority.

## Current inventory

- `SceneField` (V7, shipped): 8 engine-owned deterministic variants painted by
  `drawSceneField` (seeded canvas-2D, `runtime-preact.ts`) with a complete static fallback,
  semantic caption, visible seed, and regenerate control. The webgl-experience and
  generative-procedural families passed blinded review on these.
- `primitives/threejs.ts` (V5 era): pinned three.js 0.161 importmap via jsDelivr CDN. Dormant
  (zero importers). The CDN origin violates the V7 CSP stance (dotLottie slice: same-origin only,
  public-CDN fallback never selected) — do not adopt as-is.
- `bench/screen-fx.ts`: 2D post chains (crt/bloom/film/vhs/dreamy/grade) via `add_screen_fx`.
- `usd-scene-tool` (separate checkout configured through `USD_SCENE_TOOL_DIR`): LLM-native typed USD scene
  authoring + web viewer + timeline/states/behavior + Rapier physics + Play Mode. Complete
  through its Tier-2. The real 3D authoring engine for Tier C.

## Tier A — engine-owned depth and fluid vocabulary (no new trust surface)

Grow the `SceneField` variant vocabulary with deterministic canvas-2D painters in the existing
idiom (seeded random only; no Date/Math.random; complete static fallback; reduced-motion keeps
one deterministic frame):

- `depth-planes`: receding perspective planes with a fog horizon and floating slabs; bounded
  pointer-parallax tilt (CSS custom-prop transform on the canvas, ±7°/±5°), installed only when
  `prefers-reduced-motion` is not set. The "3D feel" axis.
- `liquid-chrome`: seeded liquid-metal field — merging chrome forms with stable specular
  topology. The shader-gradient-hero axis, deterministic.

Wire-up per variant: catalog `variants` entry → runtime painter branch → variant-scoped CSS
(tilt transform + reduced-motion kill) → `SceneField` recipe `allowedVariants`. Registers adopt
in a follow-up slice (new registers need recipes, axes, seeds, and a family calibration pass
before rollout authority — same discipline as every family).

V5-side sibling (separate slice): a "depth" craft pack (pointer-tilt cards, scroll parallax,
perspective hero) alongside the award-craft pack — opt-in injections, palette-driven from the
locked DS. Feeds the deterministic feed tier at $0 marginal.

## Tier B — governed `scene3d` asset slice (the dotLottie playbook)

Mirror the governed dotLottie runtime slice exactly:

- New asset kind `scene3d`: bounded typed scene spec (camera, palette-mapped materials, one of N
  scene grammars) + REQUIRED poster image; bindable to `Hero.background`, `SceneField.background`,
  `MediaSection.media`. Bindings carry fit/focal/scrim only — never code, URLs, or shader text.
- Vendor three.js into the v7-runtime build as a lazy chunk (like the dotLottie player + WASM);
  retire the jsDelivr importmap. Same-origin everything; CSP unchanged in spirit.
- Lifecycle fail-closed: `pending`/`failed`/`unresolved` scenes cannot bind or release; poster
  shows until a successful player load; reduced-motion users stay on the poster and never
  download the runtime.
- Deterministic gates before any review round: no-external-origin gate, poster-present gate,
  byte/complexity budget, reduced-motion contract, Chromium mount/teardown assertions.
- Perf guardrails from prior slices: viewport-gated mounting (refinement-canvas precedent) and a
  raster-fallback threshold (RASTER_NODE_THRESHOLD precedent) so a feed never mounts N WebGL
  contexts.

## Tier C — authored 3D via usd-scene-tool (the moat)

Expose a ninth Bench capability, `generate_scene`: the composition agent supplies intent; the
Bench authors a typed USD scene (usd-scene-tool IR — never freeform code); materials/lighting are
projected from the vibe's locked DesignSystem so the scene is identity-coherent the same way
illustrations are; the result compiles to a bounded self-contained asset + poster and enters V7
through the Tier-B `scene3d` binding. Editable (art-as-editable-code), reprojectable, optionally
interactive via the rig/play runtime. Per the standing directive, the capability is exposed and
the agent chooses.

Differentiation: feed tools ship canned effects; this ships authored, brand-coherent, editable
3D with physics. No feed-tool competitor has an answer.

## Sequencing and authority

1. Tier A slice 1 (this change): `depth-planes` + `liquid-chrome` end-to-end, mechanical suites
   green. Registers/seeds adoption + family calibration = slice 2.
2. Tier B behind its gates; no review round until the provider-free packet reports zero findings.
3. Tier C once the Tier-B binding exists to receive it.

Nothing in this plan grants rollout authority; family expansion and promotion follow the standing
calibration protocol (fail-closed, blinded, digest-bound carry-forward).
