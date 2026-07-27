import { getPool } from "./client.js";

export interface ActiveV7Publication {
  tenantId: string;
  publicationId: string;
  legacyDesignId: string;
  runId: string;
  artifactManifestKey: string;
  artifactManifestDigest: string;
  documentId: string;
  candidateId: string;
  publishedBy: string;
  publishedAt: string;
}

export interface ActivateV7PublicationInput {
  tenantId: string;
  legacyDesignId: string;
  runId: string;
  artifactManifestKey: string;
  artifactManifestDigest: string;
  documentId: string;
  candidateId: string;
  publishedBy: string;
}

/** Append-only activation history. Exactly one row per design may be active at a time. */
export async function ensureV7PublicationSchema(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS v7_design_publications (
      publication_id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
      tenant_id                TEXT NOT NULL,
      legacy_design_id         TEXT NOT NULL,
      run_id                   TEXT NOT NULL,
      artifact_manifest_key    TEXT NOT NULL,
      artifact_manifest_digest TEXT NOT NULL,
      document_id              TEXT NOT NULL,
      candidate_id             TEXT NOT NULL,
      published_by             TEXT NOT NULL,
      published_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
      deactivated_by           TEXT,
      deactivated_at           TIMESTAMPTZ
    );
    CREATE UNIQUE INDEX IF NOT EXISTS v7_design_publications_active_idx
      ON v7_design_publications (tenant_id, legacy_design_id)
      WHERE deactivated_at IS NULL;
    CREATE INDEX IF NOT EXISTS v7_design_publications_history_idx
      ON v7_design_publications (tenant_id, legacy_design_id, published_at DESC);
  `);
}

function mapPublication(row: Record<string, unknown>): ActiveV7Publication {
  return {
    tenantId: String(row["tenantId"]),
    publicationId: String(row["publicationId"]),
    legacyDesignId: String(row["legacyDesignId"]),
    runId: String(row["runId"]),
    artifactManifestKey: String(row["artifactManifestKey"]),
    artifactManifestDigest: String(row["artifactManifestDigest"]),
    documentId: String(row["documentId"]),
    candidateId: String(row["candidateId"]),
    publishedBy: String(row["publishedBy"]),
    publishedAt: new Date(String(row["publishedAt"])).toISOString(),
  };
}

export async function readActiveV7Publication(tenantId: string, legacyDesignId: string): Promise<ActiveV7Publication | null> {
  const result = await getPool().query(
    `SELECT tenant_id AS "tenantId", publication_id AS "publicationId", legacy_design_id AS "legacyDesignId", run_id AS "runId",
            artifact_manifest_key AS "artifactManifestKey", artifact_manifest_digest AS "artifactManifestDigest",
            document_id AS "documentId", candidate_id AS "candidateId", published_by AS "publishedBy",
            published_at AS "publishedAt"
       FROM v7_design_publications
      WHERE tenant_id = $1 AND legacy_design_id = $2 AND deactivated_at IS NULL`,
    [tenantId, legacyDesignId],
  );
  return result.rows[0] ? mapPublication(result.rows[0] as Record<string, unknown>) : null;
}

/** Public /design-file is already a UUID capability read, so resolve its selected source the same way. */
export async function readCapabilityActiveV7Publication(legacyDesignId: string): Promise<ActiveV7Publication | null> {
  const result = await getPool().query(
    `SELECT tenant_id AS "tenantId", publication_id AS "publicationId", legacy_design_id AS "legacyDesignId",
            run_id AS "runId", artifact_manifest_key AS "artifactManifestKey",
            artifact_manifest_digest AS "artifactManifestDigest", document_id AS "documentId",
            candidate_id AS "candidateId", published_by AS "publishedBy", published_at AS "publishedAt"
       FROM v7_design_publications
      WHERE legacy_design_id = $1 AND deactivated_at IS NULL`,
    [legacyDesignId],
  );
  return result.rows[0] ? mapPublication(result.rows[0] as Record<string, unknown>) : null;
}

export async function activateV7Publication(input: ActivateV7PublicationInput): Promise<ActiveV7Publication> {
  const client = await getPool().connect();
  try {
    await client.query("BEGIN");
    await client.query("SELECT pg_advisory_xact_lock(hashtextextended($1, 0))", [`${input.tenantId}\u0000${input.legacyDesignId}`]);
    await client.query(
      `UPDATE v7_design_publications SET deactivated_at = now(), deactivated_by = $3
        WHERE tenant_id = $1 AND legacy_design_id = $2 AND deactivated_at IS NULL`,
      [input.tenantId, input.legacyDesignId, input.publishedBy],
    );
    const result = await client.query(
      `INSERT INTO v7_design_publications (
         tenant_id, legacy_design_id, run_id, artifact_manifest_key, artifact_manifest_digest,
         document_id, candidate_id, published_by
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)
       RETURNING tenant_id AS "tenantId", publication_id AS "publicationId", legacy_design_id AS "legacyDesignId", run_id AS "runId",
                 artifact_manifest_key AS "artifactManifestKey", artifact_manifest_digest AS "artifactManifestDigest",
                 document_id AS "documentId", candidate_id AS "candidateId", published_by AS "publishedBy",
                 published_at AS "publishedAt"`,
      [input.tenantId, input.legacyDesignId, input.runId, input.artifactManifestKey,
        input.artifactManifestDigest, input.documentId, input.candidateId, input.publishedBy],
    );
    await client.query("COMMIT");
    return mapPublication(result.rows[0] as Record<string, unknown>);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function deactivateV7Publication(tenantId: string, legacyDesignId: string, userId: string): Promise<boolean> {
  const result = await getPool().query(
    `UPDATE v7_design_publications SET deactivated_at = now(), deactivated_by = $3
      WHERE tenant_id = $1 AND legacy_design_id = $2 AND deactivated_at IS NULL`,
    [tenantId, legacyDesignId, userId],
  );
  return (result.rowCount ?? 0) > 0;
}
