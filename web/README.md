# ASA — Web Frontend

Browser client for the ASA design generation engine. Peer of the VSCode
extension at [`../ide/vscode-extension`](../ide/vscode-extension), talks to
the same backend at `http://localhost:3721`.

## Why a separate client

The VSCode extension wedges every state into one panel (library + picker +
refinement) and can't surface multiple in-flight runs or persistent
navigation. The web client reshapes the IA into:

- **Left rail** — Runs (multiple in-flight), Boards, Browse
- **Main workspace** — route-driven: `/` library · `/b/:id` board ·
  `/g/:jobId` picker · `/d/:id` refinement
- **Right inspector** — selected design metadata, fork, save-to-board

Refinement is a **resizable split pane** instead of a full-screen takeover
— rail and library stay reachable while you iterate.

## Run locally

Requires the ASA backend up (see [`../SETUP.md`](../SETUP.md)).

```bash
npm install
npm run dev    # http://localhost:5174
```

Vite proxies all backend paths (`/generate`, `/stream`, `/designs`,
`/boards`, `/refine`, `/fork`, `/design-file`, `/openpencil`, `/health`)
to `http://localhost:3721` so the browser sees same-origin and SSE works
without backend CORS config.

Override the backend URL with `VITE_ASA_SERVER_URL` in `.env.local`.

## Clerk authentication

ASA enables Clerk automatically when `VITE_CLERK_PUBLISHABLE_KEY` is present. Without it, the SPA keeps
the existing local/stub-auth behaviour. Copy `.env.example` to `.env.local` and set:

```bash
VITE_CLERK_PUBLISHABLE_KEY=pk_test_...
VITE_ASA_SERVER_URL=http://localhost:3721
```

The app then requires sign-in, exposes the active organization switcher, and sends a freshly issued
session token on every JSON and SSE request. Switching organizations clears all tenant-scoped query and
in-flight run state before the new organization loads.

Configure the API for Clerk session-token v2:

```bash
ASA_AUTH_MODE=jwt
AUTH_JWKS_URL=https://<instance>.clerk.accounts.dev/.well-known/jwks.json
AUTH_ISSUER=https://<instance>.clerk.accounts.dev
AUTH_TENANT_CLAIM=o.id
AUTH_USER_CLAIM=sub
```

The active organization lives at `o.id`; users without an active organization retain ASA's isolated
`user:<sub>` personal tenant. If you intentionally use a Clerk custom JWT template, put its name in
`VITE_CLERK_JWT_TEMPLATE` and configure `AUTH_AUDIENCE` only when that template emits a matching `aud`.

## Build

```bash
npm run typecheck    # tsc -b
npm run build        # tsc -b && vite build → dist/
npm run preview      # serve dist/
```

The production bundle is ~89KB gzipped (React + router + state + Radix
primitives + Tailwind).

## Architecture

| Layer | Lib | Purpose |
|---|---|---|
| Routing | react-router-dom | 4 routes + `*` catch-all |
| Server cache | @tanstack/react-query | designs, boards, design-by-id |
| UI state | zustand | runs map, selection, toasts, ⌘K open |
| Streaming | native `EventSource` via `useRunStream` / `useRefinementStream` | jobs and refinement turns |
| Dialogs | @radix-ui/react-dialog | ⌘K prompt modal |
| Icons | lucide-react | line-only, 12–14px |
| Styling | tailwindcss 3 (installed, not CDN) | dark theme tokens in `tailwind.config.ts` |

### Source layout

```
src/
  main.tsx              bootstrap (StrictMode + QueryClientProvider + BrowserRouter)
  App.tsx               ⌘K binding + health probe + routes
  routes/               LibraryRoute, BoardRoute, GenerationRoute, RefinementRoute
  components/           AppShell, LeftRail, TopBar, RightInspector, PromptModal,
                        DesignCard, VibeCard, DesignPreviewIframe, ResizableSplit,
                        RefinementChat, Toasts
  api/                  client.ts (fetch helpers), types.ts, events.ts (SSE union),
                        sse.ts (typed EventSource), designs/boards/generate/refine
  state/                store.ts (zustand), queryClient.ts, useRunStream,
                        useRefinementStream
  lib/                  cn (clsx), previewScale (1440×960 iframe transform),
                        explainServerError (ported from panel.ts)
```

### SSE protocol

Verbatim mirror of the backend events emitted by `GET /stream/:jobId`.
See `src/api/events.ts` for the discriminated unions. The union is split
in two — generation vs. refinement — depending on which POST opened the
job (`/generate` vs. `/refine/:designId`).

## Keyboard shortcuts

- `⌘K` / `Ctrl+K` — open the prompt modal
- `↵` — generate (from the modal)
- `Esc` — close the modal

## What's intentionally NOT here (yet)

- **Style Drop** — backend endpoint exists; UI is parked
- **Export React** — backend endpoint exists; UI is parked
- **OpenPencil embedded canvas** — refinement view shows the raw preview
  iframe only; OpenPencil canvas mode + push-to-canvas is deferred to a
  follow-up

The VSCode extension still hosts all three; this frontend deliberately
scopes to the core loop first.
