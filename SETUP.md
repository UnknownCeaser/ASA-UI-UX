# ASA — Setup Guide

## Quick Start (Phase 1 — Core Loop)

### 1. Prerequisites

- Node.js 20+
- Python 3.10+
- Docker (for PostgreSQL)
- An Anthropic API key
- The OpenPencil canvas is **embedded** (vendored at `vendor/open-pencil`) — no separate install or `bun` needed

### 2. Environment

```bash
cp .env.example .env
# Edit .env and set ANTHROPIC_API_KEY
```

### 3. Start PostgreSQL

```bash
docker run -d \
  --name asa-postgres \
  -e POSTGRES_PASSWORD=postgres \
  -e POSTGRES_DB=asa_dev \
  -p 5432:5432 \
  postgres:16
```

### 4. Install & Init

```bash
# Backend
npm install
node scripts/db-init.mjs

# Python deps (for Style Dropper — Phase 3 only)
pip3 install -r requirements.txt
playwright install chromium
```

### 5. Run the server

```bash
npm run dev
# Server starts at http://localhost:3721
```

### 6. Run the VS Code extension

```bash
cd ide/vscode-extension
npm install
```

Then open `ide/vscode-extension/` in VS Code and press **F5**. This launches an Extension Development Host with ASA installed.

Use **Command Palette → ASA: Generate Designs** to start generating.

---

## Commands

| Command | What it does |
|---|---|
| `ASA: Generate Designs` | Opens prompt input → starts generation batch |
| `ASA: Open Design Feed` | Opens/focuses the design panel |
| `ASA: New Board` | Creates a named collection |
| `ASA: Style Drop` | Click a card to absorb its style into a preset |
| `ASA: Export React` | Converts selected design to React component (copied to clipboard) |
| `ASA: Open in OpenPencil` | Renders selected vibe into OpenPencil's active document |
| `ASA: Sync from OpenPencil` | Imports current OpenPencil node back into ASA (input docRef) |

---

## API Endpoints

| Method | Path | Description |
|---|---|---|
| `POST` | `/generate` | Start a generation batch `{ prompt, variantCount? }` → `{ jobId }` |
| `GET` | `/stream/:jobId` | SSE stream for job events |
| `GET` | `/designs` | List saved designs (optional `?boardId=`) |
| `GET` | `/design-file/:id` | Serve raw HTML for a design |
| `POST` | `/fork/:id` | Re-generate with same/new prompt |
| `POST` | `/style-drop/:id` | Absorb design style `{ presetName }` |
| `POST` | `/export-react/:id` | Convert to React `{ framework: "react"\|"nextjs" }` |
| `POST` | `/openpencil/create-doc/:vibeId` | Render vibe into OpenPencil's active doc → `{ docRef, canvasUrl }` |
| `POST` | `/openpencil/sync/:docRef` | Pull current OpenPencil node JSX back into ASA |
| `GET` | `/openpencil/health` | Proxy of OpenPencil's connection state |
| `POST` | `/refine/:designId` | (Phase I) Submit a refinement turn — currently returns 501 |
| `POST` | `/boards` | Create board `{ name }` |
| `GET` | `/boards` | List boards |
| `GET` | `/style-presets` | List style presets |
| `GET` | `/health` | Health check |

---

## OpenPencil (Embedded canvas)

OpenPencil is ASA's editing surface — and it's **vendored in-tree** at
`vendor/open-pencil` (MIT). There is nothing to clone, no `bun`, and no separate
app to launch: ASA builds the OpenPencil PWA, serves it same-origin at
`/openpencil-app`, and manages its MCP server as a child process on boot.

First-time setup (installs the vendored tree's deps, then builds its PWA):

```bash
npm run openpencil:install   # one-time (installs vendor/open-pencil deps)
npm run build                # runs tsc AND builds the OpenPencil PWA
```

`npm run build` already chains `openpencil:build`, so the PWA is (re)built with
the rest of ASA. The canvas is **on by default** — set `OPENPENCIL_ENABLED=false`
in `.env` to disable it (the Preview tab still works). No auth token is needed:
the managed server is token-less and the embedded PWA (iframed with `?embed`)
registers its own token, which ASA reads from `/health`.

On `npm run dev`/`start`, ASA spawns the vendored MCP server (HTTP `:7600` / WS
`:7601`) automatically; the workbench Canvas tab iframes the embedded PWA.

---

## Updating CSV Data / Search Engine

```bash
# Pull latest data from ui-ux-pro-max-skill
cp ../ui-ux-pro-max-skill/src/ui-ux-pro-max/data/*.csv ./data/
cp -r ../ui-ux-pro-max-skill/src/ui-ux-pro-max/data/stacks/ ./data/stacks/
cp ../ui-ux-pro-max-skill/src/ui-ux-pro-max/scripts/search.py ./scripts/
cp ../ui-ux-pro-max-skill/src/ui-ux-pro-max/scripts/core.py ./scripts/
# Review diffs — preserve any local CSV customizations before committing
```

---

## Build Phases

| Phase | Status | What's needed |
|---|---|---|
| 1 — Core Loop | ✅ Built | Anthropic API key + server running |
| 2 — Parallel + SSE | ✅ Built | Phase 1 + Docker PostgreSQL |
| 3 — Style Dropper | ✅ Built | Phase 2 + `pip install playwright colorthief` |
| 4 — Boards & Fork | ✅ Built | Phase 2 |
| 5 — OpenPencil (v4) | ✅ Built | Phase 1 + `npm run openpencil:install` (canvas is vendored in-tree, no external app) |
