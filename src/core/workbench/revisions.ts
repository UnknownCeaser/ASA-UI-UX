import { createHash } from "node:crypto";
import { getPool } from "../../db/client.js";
import { currentTenant } from "../../tenancy/context.js";
import type { PageDocument } from "../v7/contracts.js";
import type { WorkbenchPageRevision } from "./types.js";

export interface CommitWorkbenchRevision {
  runId: string;
  systemId: string;
  pageId: string;
  baseRunId: string | null;
  document: PageDocument;
  renderedHtml: string;
  documentDigest: string;
  renderedDigest: string;
  provenance: Record<string, unknown>;
  clientIdentity: { name: string; version?: string };
}

export class WorkbenchRevisionConflict extends Error {
  readonly code = "ASA_STALE_BASE_RUN";
  constructor(readonly expected: string | null, readonly actual: string | null) {
    super(`Page changed while the draft was open (base ${expected ?? "legacy"}, active ${actual ?? "legacy"}).`);
  }
}

export class WorkbenchRevisionIntegrityError extends Error {
  readonly code = "ASA_REVISION_INTEGRITY";
}

const sha256 = (value: string) => `sha256:${createHash("sha256").update(value).digest("hex")}`;
function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.entries(value as Record<string, unknown>)
    .filter(([, child]) => child !== undefined)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, child]) => `${JSON.stringify(key)}:${canonical(child)}`)
    .join(",")}}`;
}

/** Stable across JSONB key reordering and shared by capture, commit, reload, and publication. */
export const workbenchDocumentDigest = (document: PageDocument): string => sha256(canonical(document));
export const workbenchRenderedDigest = (html: string): string => sha256(html);

function verified(revision: WorkbenchPageRevision): WorkbenchPageRevision {
  const canonicalDigest = workbenchDocumentDigest(revision.document);
  const legacyDigest = sha256(JSON.stringify(revision.document));
  if ((revision.documentDigest !== canonicalDigest && revision.documentDigest !== legacyDigest) ||
      revision.renderedDigest !== workbenchRenderedDigest(revision.renderedHtml)) {
    throw new WorkbenchRevisionIntegrityError(`Immutable run ${revision.runId} failed digest verification.`);
  }
  return revision;
}
function verifyCommit(input: CommitWorkbenchRevision): void {
  if (input.documentDigest !== workbenchDocumentDigest(input.document) || input.renderedDigest !== workbenchRenderedDigest(input.renderedHtml)) {
    throw new WorkbenchRevisionIntegrityError(`Immutable run ${input.runId} supplied inconsistent digests.`);
  }
}

export interface WorkbenchRevisionStore {
  activeRun(pageId: string): Promise<string | null>;
  publishedRun(pageId: string): Promise<string | null>;
  get(runId: string): Promise<WorkbenchPageRevision | null>;
  list(pageId: string, limit?: number): Promise<WorkbenchPageRevision[]>;
  commit(input: CommitWorkbenchRevision): Promise<WorkbenchPageRevision>;
  activate(pageId: string, runId: string): Promise<WorkbenchPageRevision>;
  publish(pageId: string, runId: string): Promise<void>;
}

type RevisionRow = {
  run_id: string;
  system_id: string;
  page_id: string;
  parent_run_id: string | null;
  document: PageDocument;
  rendered_html: string;
  document_digest: string;
  rendered_digest: string;
  provenance: Record<string, unknown>;
  client_identity: { name: string; version?: string };
  created_at: Date;
};

const fromRow = (row: RevisionRow): WorkbenchPageRevision => ({
  runId: row.run_id,
  systemId: row.system_id,
  pageId: row.page_id,
  parentRunId: row.parent_run_id,
  document: row.document,
  renderedHtml: row.rendered_html,
  documentDigest: row.document_digest,
  renderedDigest: row.rendered_digest,
  provenance: row.provenance,
  clientIdentity: row.client_identity,
  createdAt: row.created_at,
});

export function createDbWorkbenchRevisionStore(): WorkbenchRevisionStore {
  return {
    async activeRun(pageId) {
      const { rows } = await getPool().query<{ active_v7_run_id: string | null }>(
        `SELECT active_v7_run_id FROM workbench_pages WHERE id = $1 AND tenant_id = $2`,
        [pageId, currentTenant()],
      );
      return rows[0]?.active_v7_run_id ?? null;
    },
    async publishedRun(pageId) {
      const { rows } = await getPool().query<{ published_v7_run_id: string | null }>(
        `SELECT published_v7_run_id FROM workbench_pages WHERE id = $1 AND tenant_id = $2`, [pageId, currentTenant()]);
      return rows[0]?.published_v7_run_id ?? null;
    },
    async get(runId) {
      const { rows } = await getPool().query<RevisionRow>(
        `SELECT * FROM workbench_page_revisions WHERE run_id = $1 AND tenant_id = $2`,
        [runId, currentTenant()],
      );
      return rows[0] ? verified(fromRow(rows[0])) : null;
    },
    async list(pageId, limit = 100) {
      const { rows } = await getPool().query<RevisionRow>(
        `SELECT * FROM workbench_page_revisions WHERE page_id = $1 AND tenant_id = $2 ORDER BY created_at DESC LIMIT $3`,
        [pageId, currentTenant(), Math.max(1, Math.min(500, limit))],
      );
      return rows.map(fromRow).map(verified);
    },
    async commit(input) {
      verifyCommit(input);
      const client = await getPool().connect();
      try {
        await client.query("BEGIN");
        const page = await client.query<{ active_v7_run_id: string | null }>(
          `SELECT active_v7_run_id FROM workbench_pages
           WHERE id = $1 AND system_id = $2 AND tenant_id = $3 FOR UPDATE`,
          [input.pageId, input.systemId, currentTenant()],
        );
        if (!page.rows[0]) throw new Error("Workbench page not found.");
        const actual = page.rows[0].active_v7_run_id;
        if (actual !== input.baseRunId) throw new WorkbenchRevisionConflict(input.baseRunId, actual);
        const { rows } = await client.query<RevisionRow>(
          `INSERT INTO workbench_page_revisions
           (run_id, tenant_id, system_id, page_id, parent_run_id, document, rendered_html,
            document_digest, rendered_digest, provenance, client_identity)
           VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *`,
          [input.runId, currentTenant(), input.systemId, input.pageId, input.baseRunId,
            JSON.stringify(input.document), input.renderedHtml, input.documentDigest, input.renderedDigest,
            JSON.stringify(input.provenance), JSON.stringify(input.clientIdentity)],
        );
        await client.query(
          `UPDATE workbench_pages SET active_v7_run_id = $1, html = $2
           WHERE id = $3 AND system_id = $4 AND tenant_id = $5`,
          [input.runId, input.renderedHtml, input.pageId, input.systemId, currentTenant()],
        );
        await client.query("COMMIT");
        return fromRow(rows[0]!);
      } catch (error) {
        await client.query("ROLLBACK").catch(() => undefined);
        throw error;
      } finally {
        client.release();
      }
    },
    async activate(pageId, runId) {
      const revision = await this.get(runId);
      if (!revision || revision.pageId !== pageId) throw new Error("Revision not found for this page.");
      const result = await getPool().query(
        `UPDATE workbench_pages SET active_v7_run_id = $1, html = $2
         WHERE id = $3 AND system_id = $4 AND tenant_id = $5`,
        [runId, revision.renderedHtml, pageId, revision.systemId, currentTenant()],
      );
      if (result.rowCount !== 1) throw new Error("Workbench page not found.");
      return revision;
    },
    async publish(pageId, runId) {
      const result = await getPool().query(`UPDATE workbench_pages SET published_v7_run_id=$1
        WHERE id=$2 AND tenant_id=$3 AND active_v7_run_id=$1`, [runId, pageId, currentTenant()]);
      if (result.rowCount !== 1) throw new WorkbenchRevisionConflict(runId, await this.activeRun(pageId));
    },
  };
}

/** Deterministic test/local store; production uses the transactional PostgreSQL implementation. */
export class MemoryWorkbenchRevisionStore implements WorkbenchRevisionStore {
  readonly revisions = new Map<string, WorkbenchPageRevision>();
  readonly active = new Map<string, string | null>();
  readonly published = new Map<string, string | null>();
  constructor(private readonly now: () => Date = () => new Date()) {}
  async activeRun(pageId: string) { return this.active.get(pageId) ?? null; }
  async publishedRun(pageId: string) { return this.published.get(pageId) ?? null; }
  async get(runId: string) { const revision = this.revisions.get(runId); return revision ? structuredClone(verified(revision)) : null; }
  async list(pageId: string, limit = 100) {
    return [...this.revisions.values()].filter((r) => r.pageId === pageId)
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime()).slice(0, limit).map((r) => structuredClone(verified(r)));
  }
  async commit(input: CommitWorkbenchRevision) {
    verifyCommit(input);
    const actual = this.active.get(input.pageId) ?? null;
    if (actual !== input.baseRunId) throw new WorkbenchRevisionConflict(input.baseRunId, actual);
    if (this.revisions.has(input.runId)) throw new Error(`Revision ${input.runId} already exists.`);
    const revision: WorkbenchPageRevision = { ...structuredClone(input), parentRunId: input.baseRunId, createdAt: this.now() };
    this.revisions.set(input.runId, revision);
    this.active.set(input.pageId, input.runId);
    return structuredClone(revision);
  }
  async activate(pageId: string, runId: string) {
    const revision = this.revisions.get(runId);
    if (!revision || revision.pageId !== pageId) throw new Error("Revision not found for this page.");
    this.active.set(pageId, runId);
    return structuredClone(revision);
  }
  async publish(pageId: string, runId: string) {
    if ((this.active.get(pageId) ?? null) !== runId) throw new WorkbenchRevisionConflict(runId, this.active.get(pageId) ?? null);
    this.published.set(pageId, runId);
  }
}
