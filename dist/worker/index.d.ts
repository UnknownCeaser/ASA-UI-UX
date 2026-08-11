/**
 * Dedicated generation-worker entrypoint (Phase 5) — the `worker` half of the one-image/two-roles split.
 *
 * ASA_ROLE=worker is set by the runner (the `worker` npm script / the container CMD) BEFORE the process
 * starts — ESM imports are hoisted, so it can't be set in this module ahead of the import below. Importing
 * the shared server module runs its boot, which in the worker role stands up the BullMQ consumer + the
 * SSE-publish bus (so progress reaches API instances over Redis) and skips the HTTP surface entirely.
 *
 * Deploy the API and this worker as SEPARATE, independently-scaled services pointed at the same Redis /
 * Postgres / object store; scale the worker fleet to generation load without touching API capacity.
 *
 * Run: `ASA_ROLE=worker node dist/worker/index.js` (prod) or `npm run worker` / `npm run worker:dev`.
 */
import "../server/index.js";
//# sourceMappingURL=index.d.ts.map