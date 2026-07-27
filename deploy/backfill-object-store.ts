/**
 * One-shot backfill — migrate design HTML into object storage, then retire the legacy `html` column.
 *
 * Scale-out moved the design HTML out of the Postgres `html` TEXT column into object storage (R2 in
 * prod, local-fs in dev) under `tenants/{t}/designs/{id}.html`, with the row carrying only an
 * `object_key` pointer. New writes already do this; this script migrates rows created BEFORE the switch
 * and then drops the now-redundant `html` column.
 *
 * It is safe + idempotent:
 *   • For each design with `object_key IS NULL`, it sources the HTML from the `html` column (if that
 *     column still exists) or the on-disk `filepath`, PUTs it to object storage, and records the key.
 *   • For each design with `ds IS NULL`, it best-effort rescues the identity from a `.ds.json` sidecar
 *     into the `ds` column (the sidecar read fallback was removed with this change).
 *   • Only once EVERY row that had HTML has an `object_key` does it `DROP COLUMN html`. If any row still
 *     lacks a migrated copy it leaves the column in place and reports — never drops data.
 *
 * Run ONCE, after deploying the code that stops writing the column:
 *   npx tsx --env-file=.env deploy/backfill-object-store.ts
 * (Uses the same DATABASE_URL + ASA_STORAGE backend as the server, so it writes where reads resolve.)
 */

import { readFile } from "node:fs/promises";
import { getPool, closePool, setDesignObjectKey, updateDesignDs } from "../src/db/client.js";
import { putDesignHtml } from "../src/core/persistence/design-blob.js";

async function columnExists(table: string, column: string): Promise<boolean> {
  const { rows } = await getPool().query<{ exists: boolean }>(
    `SELECT EXISTS (
       SELECT 1 FROM information_schema.columns WHERE table_name = $1 AND column_name = $2
     ) AS exists`,
    [table, column],
  );
  return rows[0]?.exists ?? false;
}

async function main(): Promise<void> {
  const pool = getPool();
  const hasHtmlColumn = await columnExists("designs", "html");
  console.log(`[backfill] designs.html column present: ${hasHtmlColumn}`);

  // Select the migration inputs. Reference `html` only when the column still exists (older installs);
  // on a fresh install there's nothing to migrate and only the DROP (a no-op) runs.
  const htmlSelect = hasHtmlColumn ? "html" : "NULL::text AS html";
  const { rows } = await pool.query<{
    id: string;
    filepath: string | null;
    object_key: string | null;
    ds: unknown | null;
    html: string | null;
  }>(`SELECT id, filepath, object_key, ds, ${htmlSelect} FROM designs ORDER BY created_at`);

  let migratedHtml = 0;
  let migratedDs = 0;
  let missing = 0;

  for (const row of rows) {
    // ── HTML → object storage ──────────────────────────────────────────────────
    if (!row.object_key) {
      let html = row.html ?? null;
      if (html === null && row.filepath) {
        html = await readFile(row.filepath, "utf8").catch(() => null);
      }
      if (html !== null) {
        const key = await putDesignHtml(row.id, html);
        await setDesignObjectKey(row.id, key);
        migratedHtml++;
      } else {
        missing++;
        console.warn(`[backfill]   ${row.id}: no HTML in column or on disk — object_key left NULL`);
      }
    }

    // ── identity → ds column (rescue from a legacy sidecar) ────────────────────
    if (row.ds === null && row.filepath) {
      const sidecar = await readFile(`${row.filepath}.ds.json`, "utf8").catch(() => null);
      if (sidecar !== null) {
        let parsed: unknown;
        try {
          parsed = JSON.parse(sidecar);
        } catch {
          parsed = undefined; // malformed sidecar — leave ds NULL (re-resolve covers it)
        }
        if (parsed !== undefined) {
          // A DB failure here is NOT a malformed sidecar — surface it distinctly instead of swallowing.
          try {
            await updateDesignDs(row.id, parsed);
            migratedDs++;
          } catch (e) {
            console.warn(`[backfill]   ${row.id}: ds rescue write failed (left NULL):`, e);
          }
        }
      }
    }
  }

  console.log(
    `[backfill] ${rows.length} designs scanned — HTML migrated: ${migratedHtml}, ds rescued: ${migratedDs}, HTML missing: ${missing}`,
  );

  // ── retire the html column, but only when nothing still depends on it ────────
  if (hasHtmlColumn) {
    const { rows: blockers } = await pool.query<{ count: string }>(
      `SELECT count(*)::text AS count FROM designs WHERE object_key IS NULL AND html IS NOT NULL`,
    );
    const remaining = Number(blockers[0]?.count ?? "0");
    if (remaining === 0) {
      await pool.query(`ALTER TABLE designs DROP COLUMN IF EXISTS html`);
      console.log("[backfill] designs.html dropped — object storage is the sole HTML home.");
    } else {
      console.warn(
        `[backfill] ${remaining} row(s) still carry html without an object_key — keeping the column. ` +
          `Re-run after resolving (their on-disk file was unreadable).`,
      );
    }
  }
}

main()
  .catch((err) => {
    console.error("[backfill] failed:", err);
    process.exitCode = 1;
  })
  .finally(() => closePool());
