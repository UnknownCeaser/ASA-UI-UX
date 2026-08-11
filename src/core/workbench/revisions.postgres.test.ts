import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { closePool, getPool } from "../../db/client.js";
import { runInTenant } from "../../tenancy/context.js";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/resolve.js";
import { marketingFixture } from "../v7/fixtures.js";
import { createDbWorkbenchRevisionStore, WorkbenchRevisionConflict, workbenchDocumentDigest,
  workbenchRenderedDigest } from "./revisions.js";
import { createDbWorkbenchStore } from "./store.js";

const databaseUrl = process.env["ASA_TEST_POSTGRES_URL"];

test("PostgreSQL migration preserves revisions across pools and enforces tenant/CAS boundaries", {
  skip: databaseUrl ? false : "set ASA_TEST_POSTGRES_URL to an isolated PostgreSQL database",
}, async () => {
  const previousDatabaseUrl = process.env["DATABASE_URL"];
  process.env["DATABASE_URL"] = databaseUrl!;
  const systemId = randomUUID();
  const tenantA = `pg-a-${randomUUID()}`;
  const tenantB = `pg-b-${randomUUID()}`;
  try {
    // Model a pre-MCP Workbench before applying the current idempotent migration. The current schema
    // must add tenant and revision pointers without requiring a destructive table rebuild.
    await getPool().query(`
      CREATE TABLE IF NOT EXISTS design_systems (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(), vibe_id UUID, prompt TEXT NOT NULL,
        archetype_id TEXT NOT NULL, ds JSONB NOT NULL, created_at TIMESTAMPTZ DEFAULT now(),
        updated_at TIMESTAMPTZ DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS workbench_pages (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(), system_id UUID NOT NULL REFERENCES design_systems(id) ON DELETE CASCADE,
        idx INTEGER NOT NULL, title TEXT, html TEXT NOT NULL, doc_ref TEXT, created_at TIMESTAMPTZ DEFAULT now()
      );
    `);
    const schema = await readFile(new URL("../../db/schema.sql", import.meta.url), "utf8");
    await getPool().query(schema);
    const workbenches = createDbWorkbenchStore();
    const revisions = createDbWorkbenchRevisionStore();
    const archetype = getArchetype("swiss-modernist")!;
    const system = await runInTenant({ tenantId: tenantA, userId: "owner" }, async () => {
      const created = await workbenches.createSystem({ id: systemId, vibeId: null, prompt: "MCP persistence proof",
        archetypeId: archetype.id, ds: resolveDesignSystem(archetype, { id: systemId }) });
      const page = await workbenches.addPage(created.id, { idx: 0, title: "Home", html: "<p>legacy</p>" });
      return { ...created, pages: [page] };
    });
    const pageId = system.pages[0]!.id;
    const document = marketingFixture();
    const renderedHtml = "<!doctype html><title>immutable run</title>";
    const runId = `pg_${randomUUID()}`;
    const committed = await runInTenant({ tenantId: tenantA, userId: "owner" }, () => revisions.commit({
      runId, systemId, pageId, baseRunId: null, document, renderedHtml,
      documentDigest: workbenchDocumentDigest(document), renderedDigest: workbenchRenderedDigest(renderedHtml),
      provenance: { transport: "mcp" }, clientIdentity: { name: "postgres-conformance", version: "1" },
    }));
    assert.equal(committed.parentRunId, null);

    await assert.rejects(() => runInTenant({ tenantId: tenantA, userId: "owner" }, () => revisions.commit({
      runId: `stale_${randomUUID()}`, systemId, pageId, baseRunId: null, document, renderedHtml,
      documentDigest: workbenchDocumentDigest(document), renderedDigest: workbenchRenderedDigest(renderedHtml),
      provenance: {}, clientIdentity: { name: "stale-client" },
    })), (error: unknown) => error instanceof WorkbenchRevisionConflict && error.actual === runId);

    const secondRunId = `pg_${randomUUID()}`;
    const secondHtml = "<!doctype html><title>second immutable run</title>";
    const second = await runInTenant({ tenantId: tenantA, userId: "owner" }, () => revisions.commit({
      runId: secondRunId, systemId, pageId, baseRunId: runId, document, renderedHtml: secondHtml,
      documentDigest: workbenchDocumentDigest(document), renderedDigest: workbenchRenderedDigest(secondHtml),
      provenance: { transport: "mcp", refinement: true }, clientIdentity: { name: "postgres-conformance", version: "1" },
    }));
    assert.equal(second.parentRunId, runId);
    await runInTenant({ tenantId: tenantA, userId: "owner" }, async () => {
      assert.equal((await revisions.activate(pageId, runId)).runId, runId);
      assert.equal((await workbenches.loadSystem(systemId))?.pages[0]?.html, renderedHtml);
      assert.equal((await revisions.activate(pageId, secondRunId)).runId, secondRunId);
    });

    await runInTenant({ tenantId: tenantB, userId: "intruder" }, async () => {
      assert.equal(await workbenches.loadSystem(systemId), null);
      assert.equal(await revisions.activeRun(pageId), null);
      assert.equal(await revisions.get(runId), null);
      assert.equal(await revisions.get(secondRunId), null);
      assert.deepEqual(await revisions.list(pageId), []);
      await assert.rejects(() => workbenches.addPage(systemId, { idx: 1, html: "foreign page" }), /not found/);
      await assert.rejects(() => workbenches.upsertAsset(systemId, { slot: "logo", tool: "sanji", status: "ready" }), /not found/);
      await assert.rejects(() => revisions.activate(pageId, runId), /not found/);
    });

    await closePool();
    const restartedRevisions = createDbWorkbenchRevisionStore();
    const restartedWorkbenches = createDbWorkbenchStore();
    await runInTenant({ tenantId: tenantA, userId: "owner" }, async () => {
      const rehydrated = await restartedWorkbenches.loadSystem(systemId);
      assert.equal(rehydrated?.pages[0]?.activeV7RunId, secondRunId);
      assert.equal(rehydrated?.pages[0]?.html, secondHtml, "compiled HTML remains derived from the active immutable run");
      assert.equal(await restartedRevisions.activeRun(pageId), secondRunId);
      assert.equal((await restartedRevisions.get(runId))?.renderedHtml, renderedHtml);
      assert.equal((await restartedRevisions.get(secondRunId))?.parentRunId, runId);
      assert.deepEqual(new Set((await restartedRevisions.list(pageId)).map((revision) => revision.runId)), new Set([runId, secondRunId]));
      await restartedRevisions.publish(pageId, secondRunId);
      assert.equal(await restartedRevisions.publishedRun(pageId), secondRunId);
    });

    const foreignChildren = await getPool().query<{ count: string }>(
      `SELECT count(*)::text AS count FROM workbench_pages WHERE system_id=$1 AND tenant_id=$2`, [systemId, tenantB]);
    assert.equal(foreignChildren.rows[0]!.count, "0");
    const foreignAssets = await getPool().query<{ count: string }>(
      `SELECT count(*)::text AS count FROM asset_manifest WHERE system_id=$1 AND tenant_id=$2`, [systemId, tenantB]);
    assert.equal(foreignAssets.rows[0]!.count, "0");
  } finally {
    await getPool().query(`DELETE FROM design_systems WHERE id=$1`, [systemId]).catch(() => undefined);
    await closePool();
    if (previousDatabaseUrl === undefined) delete process.env["DATABASE_URL"];
    else process.env["DATABASE_URL"] = previousDatabaseUrl;
  }
});
