# syntax=docker/dockerfile:1
# ASA — ONE image, TWO roles (ASA_ROLE=api|worker). Phase 5 fleet topology: the HTTP surface and the
# generation workers deploy as SEPARATE, independently-scaled services off the same image.
#
# ── BUILD-CONTEXT CAVEAT (read before `docker build`) ─────────────────────────────────────────────────
# package.json has `file:` deps on ../pi-mono (@mariozechner/pi-agent-core, @mariozechner/pi-ai). `npm ci`
# can only resolve them if those packages are in the build context. Either:
#   • build from the monorepo root so the sibling is present:
#       docker build -f ASA_UI_UX/asa/Dockerfile -t asa:latest ASA_UI_UX/asa   # after vendoring pi-mono in, OR
#       (adjust COPY paths + context to include ../pi-mono), OR
#   • publish/vendor the pi-* packages and switch the file: deps to registry versions.
#
# ── WORKER RUNTIME DEPS ───────────────────────────────────────────────────────────────────────────────
# Generation shells out to ffmpeg / Python / a headless browser (Playwright) and uses @napi-rs/canvas
# (prebuilt binary). The slim runtime below covers the Node app + canvas. For a WORKER-capable image,
# uncomment the WORKER EXTRAS block (kept out of the API image so the API stays small).

FROM node:22-bookworm AS build
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci
COPY tsconfig.json ./
COPY src ./src
# Compile TS → dist/ (plain ESM JS; runs on node without --experimental-strip-types), then drop dev deps
# so the node_modules we carry to the runtime is production-only. ABI-compatible: same base as runtime.
RUN npx tsc -p tsconfig.json && npm prune --omit=dev

FROM node:22-bookworm-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production ASA_ROLE=api PORT=8080
# ── WORKER EXTRAS (uncomment for the worker image) ──
# RUN apt-get update && apt-get install -y --no-install-recommends ffmpeg python3 ca-certificates \
#     && rm -rf /var/lib/apt/lists/* \
#     && npx --yes playwright install --with-deps chromium
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
COPY src/db/schema.sql ./src/db/schema.sql
COPY deploy ./deploy
USER node
EXPOSE 8080
# Default = api. The worker service overrides env ASA_ROLE=worker + CMD ["node","dist/worker/index.js"].
# Schema is applied once per deploy by the migrate step (deploy/migrate.mjs), NOT here.
CMD ["node", "dist/server/index.js"]
