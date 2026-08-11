# ASA

ASA is an MCP-native design engine that turns product intent into structured, reviewable interface
systems. Claude Code, Codex, Gemini CLI, Cursor, and custom MCP hosts provide model intelligence;
ASA remains authoritative for identity, `PageDocument` drafts, rendering, assets, validation,
immutable Workbench history, and publication.

The project combines an authoring workspace, a governed design-system runtime, asynchronous
generation jobs, media tooling, and calibrated visual evaluation. Its central goal is not simply
to generate a page, but to produce editable artifacts with enough evidence and control for a human
to review, refine, and publish intentionally.

## What it demonstrates

- Multi-tenant projects, generation jobs, and asset ownership
- Queue-backed worker execution with BullMQ and Redis
- PostgreSQL persistence and S3-compatible object storage
- A Preact design-system runtime and embedded authoring canvas
- MCP authoring over stdio or authenticated Streamable HTTP with explicit tools and bounded operations
- Visual evidence capture, review packets, calibration, and repair loops
- Governed media projection across raster, motion, illustration, and spatial treatments
- Storybook, browser, integration, and deterministic contract tests

## Architecture

```text
MCP client / Authoring UI
            |
            v
ASA MCP commands + Express API
            |
      +-----+--------------------+
      |                          |
      v                          v
PostgreSQL                  Redis / BullMQ
                                     |
                                     v
                              Generation worker
                                     |
                     +---------------+---------------+
                     |                               |
                     v                               v
             Design-system runtime           Asset/media services
                     |                               |
                     +---------------+---------------+
                                     |
                                     v
                         Evidence + human review
```

## Repository guide

- `src/server` — HTTP API and application services
- `src/mcp` — MCP tools, resources, prompts, stdio, and Streamable HTTP transport
- `src/core/commands` — transport-neutral authorized design commands
- `src/worker` — asynchronous generation worker
- `src/core/v7` — authoring, rendering, review, calibration, and publishing pipeline
- `src/core/design-system` — design-system model and downstream projections
- `src/core/bench` — optional asset-generation and media adapters
- `web` — product interface
- `ide/vscode-extension` — IDE integration
- `storybook-v7` and `.storybook` — component review environment
- `deploy` — database and deployment support
- `docs` — implementation plans and design decisions

Generated designs and review artifacts under `output/` are intentionally excluded from version
control.

## Local development

Requirements:

- Node.js 22 or newer
- PostgreSQL
- Redis
- S3-compatible object storage

```bash
cp .env.example .env
npm install
npm run migrate
npm run dev
```

Run a worker separately:

```bash
npm run worker:dev
```

Run ASA as a local stdio MCP server:

```bash
npm run mcp:stdio
```

Configure an MCP host in this repository with command `node` and arguments
`--env-file=.env --import tsx src/mcp/stdio.ts` (or invoke `npm --silent run mcp:stdio`). The server
uses the same PostgreSQL-backed Workbench as the HTTP service and requires the normal `.env`. Hosted
clients connect to `POST /mcp`; production requires `ASA_AUTH_MODE=jwt`, OIDC/JWKS settings, and an
exact `ASA_MCP_ALLOWED_ORIGINS` allowlist for browser clients. The protected-resource metadata is at
`/.well-known/oauth-protected-resource/mcp`.

The normal authoring sequence is `asa_begin_draft` → granular mutations → `asa_preview_page` /
`asa_inspect_node` → `asa_validate_draft` → `asa_commit_draft`. Publication is deliberately separate:
`asa_prepare_publish` followed by `asa_publish_run` with its short-lived digest confirmation.

Governed authoring is the default. Expressive drafts require an exact MCP
`clientInfo.name@clientInfo.version` entry in `ASA_MCP_EXPRESSIVE_CLIENTS` after conformance and visual
certification. Sampling with tool support enables candidate orchestration but does not itself prove
image-review capability. Bare names and wildcard certification are deliberately rejected.

Build and test:

```bash
npm run build
npm test
```

Some optional Bench capabilities integrate with separate local tools. Their locations are
configurable through environment variables such as `SVG_AGENT_DIR`, `SCOPPER_DIR`, and
`SCOPPER_RIG_RUNTIME_PATH`; those external repositories are not included here.

## Status

Near launch and under active development. The repository exposes the product architecture and
engineering approach, but generated output, real tenant data, credentials, and private external
tools are deliberately excluded.

## Author

Built by [Bukola Oludiran](https://github.com/UnknownCeaser).
