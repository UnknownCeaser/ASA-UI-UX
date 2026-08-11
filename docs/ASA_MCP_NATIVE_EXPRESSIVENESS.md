# ASA MCP-Native Expressiveness

## Product boundary

ASA V7 is a server-authoritative MCP design engine. MCP clients provide model intelligence; ASA owns tenant identity, governed `PageDocument` state, ephemeral drafts, rendering, assets, validation, immutable revision history, and publication.

```text
MCP client
  -> ASA tools, resources, and prompts
  -> session-scoped PageDocument draft
  -> preview and inspect
  -> validate and immutable commit
  -> explicit prepare/publish confirmation
```

The legacy in-process author remains a control/compatibility path. It is not the primary product boundary and does not own MCP command logic.

## Implemented architecture

- `AsaCommandService` is the transport-neutral authorization and transaction boundary. Stdio and Streamable HTTP invoke the same typed commands.
- Local clients use stdio. Hosted clients use stateful Streamable HTTP at `/mcp` with MCP protocol `2025-11-25`.
- Hosted requests enforce OAuth/OIDC scope claims, tenant/user binding, Origin validation, MCP session and protocol headers, rate limits, and session cleanup.
- Expressive access fails closed. ASA admits an expressive draft only for an explicitly certified `clientInfo.name@clientInfo.version`; bare names, wildcards, and sampling capability advertisements are rejected as certification substitutes.
- Advertised MCP input schemas are enforced at the transport boundary for ordinary and sampled calls. Every mutating result adds `accepted`, structured diagnostics, revision identifiers, and operation provenance while retaining its operation-specific top-level fields.
- The SDK conformance fixture exercises a real spawned stdio server and a live Streamable HTTP server, including signed OIDC scope denial and cross-principal session rejection.
- Supported scopes are `asa:read`, `asa:author`, `asa:assets`, `asa:publish`, and `asa:admin`.
- `PageDocument` is authoritative for V7 pages. Compiled HTML is stored as derived output on immutable `WorkbenchPageRevision` records.
- Drafts are deliberately ephemeral and disappear on discard, process failure, or MCP session close.
- Commits use compare-and-swap against `baseRunId`; stale drafts cannot replace newer work. Existing immutable runs can be reactivated without rewriting them.
- Publication is digest-bound and two-step. A short-lived confirmation from `asa_prepare_publish` is required by `asa_publish_run`.
- Editable asset revisions persist deterministic rendered bytes under tenant/system/asset-scoped content-addressed object keys. Preview and commit verify the object reference, byte length, and digest, then embed those exact bytes; a revisioned binding never follows the mutable legacy `renderedPath`.

## Authoring workflow

1. Discover an identity and create or select a Workbench system.
2. Call `asa_begin_draft` for one page. Omit `qualityTier` for governed authoring or pass `expressive` when the client can review image evidence.
3. Read `asa_get_document` and use the granular structural, content, placement, style, mark, and asset tools.
4. Use `asa_preview_page` for a narrow/medium/wide contact sheet and `asa_inspect_node` for node-level geometry and clipping evidence.
5. Call `asa_validate_draft` and repair hard diagnostics.
6. Call `asa_commit_draft` to create an immutable run, or `asa_discard_draft` to abandon the transaction.
7. Prepare and explicitly confirm publication.

Each draft permits three page previews, six node inspections, and the existing bounded mutation budget. Preview evidence is invalidated by every accepted mutation. Two consecutive capture failures invalidate expressive generation without changing committed state.

Governed commits retain the fast typed validation/publication path and do not pretend to have visual evidence. Expressive commits fail closed unless the exact document has a successful preview. Candidate creation upgrades its isolated drafts to expressive automatically; publication validates winner acceptance when candidate metadata is present.

Async mutation/commit work holds a per-draft exclusive stream. A document mutation that races a visual capture causes the capture evidence to be rejected instead of attaching stale pixels to the new document. MCP cancellation closes only the isolated Chromium context and leaves the warm browser pool usable.

## Candidate orchestration

`asa_create_candidate_set` creates exactly three isolated drafts from the same committed brief and identity. Manual clients author each candidate with the normal tools.

`asa_sample_candidate_set` is available only when the connected client advertises MCP sampling with tool support. ASA then opens three fresh model contexts through that client, exposes only bounded authoring/inspection tools, forwards visual captures as MCP image blocks, reports progress, and honors cancellation. It never falls back to an ASA-owned model provider.

Ranking accepts only compilable candidates with ASA-owned preview evidence and a client judgement bound to the exact preview digest. Exact and near-duplicate composition fingerprints are rejected. Only the promoted winner can be refined or committed. Missing client usage is recorded as unpriced, never as zero cost.

Existing authored nodes also accept an optional renderer-neutral composition record: bounded grid/layer tracks, overlap offsets, transforms, clipping, masks, and narrow/medium/wide overrides. Schema, compiler, deterministic CSS, authoring, and three-viewport runtime tests share this closed vocabulary. Existing documents omit it and retain legacy output.

## Resources and prompts

Resources cover systems, design systems, pages, immutable runs, editable asset revisions, identities, archetype dossiers, and curated design skills. Large visual results are returned once as image content; durable artifacts are referenced through resources.

Resource discovery is cursor-paginated and emits `notifications/resources/list_changed` after a system, immutable run, or asset revision is created.

The built-in prompt workflows cover starting an expressive design, reviewing responsive composition, comparing candidates, and refining a selected run. The skill registry contains eight bounded local skills, permits one project overlay, selects at most four skills, rejects scripts and remote references, and caps each injected body at 2,200 characters.

## Compatibility

`asa_list_identities`, `asa_resolve_identity`, and `asa_render_ascii_art` remain available. Legacy HTML-only pages and asset bindings without a revision remain readable through explicit null/legacy defaults. REST and the internal generation runner remain compatibility surfaces while MCP client certification proceeds.

## Verification and rollout gates

The repository includes transport-neutral command tests, MCP in-memory and real stdio/HTTP tests, signed OIDC authorization and tenant-isolation checks, transaction/CAS tests, real Chromium cancellation/recovery tests, candidate isolation and sampling-context tests, skill and parity-threshold tests, plus the existing V7 Node and browser suites.

Code readiness is distinct from rollout evidence. Expressive advertising still requires the planned external work:

- run the eight-brief, two-reviewer visual-loop canary;
- collect real latency and cost percentiles from representative deployments;
- execute the stdio/HTTP conformance matrix against Claude Code, Codex CLI, and Gemini CLI;
- complete the 24-brief blinded V5/frozen-V7/MCP parity board;
- promote only after at least two clients meet every preregistered quality and P0-safety threshold.

Until those gates pass, MCP governed authoring is production-capable, while expressive certification remains evidence-gated per client.
