/**
 * Schema migrate — apply src/db/schema.sql to DATABASE_URL, then exit.
 *
 * A ONE-SHOT release/init step for the fleet topology (Phase 5): run it ONCE per deploy, before the API
 * and worker services start, so both find every table present. schema.sql is idempotent (CREATE TABLE IF
 * NOT EXISTS + ADD COLUMN IF NOT EXISTS), so re-running is safe. The api/worker processes also
 * ensure-create the jobs/harvest/usage tables at boot (ensureBootSchemas), but the domain tables
 * (designs/boards/style_presets/design_systems/…) live ONLY in schema.sql — hence this step.
 *
 * Usage: `DATABASE_URL=… node deploy/migrate.mjs` (or `npm run migrate`).
 */

import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const __dirname = dirname(fileURLToPath(import.meta.url));

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("[asa:migrate] DATABASE_URL is not set");
  process.exit(1);
}

const sql = readFileSync(resolve(__dirname, "../src/db/schema.sql"), "utf8");
// Managed Postgres (Neon/Supabase/RDS) requires TLS with a publicly-trusted cert, so enable VERIFIED TLS
// (ssl:true validates against the system CA bundle — do NOT disable verification, that invites MITM).
// Local/dev over plaintext opts out explicitly with `?sslmode=disable`. A private-CA deploy supplies the
// root cert out-of-band (PGSSLROOTCERT / NODE_EXTRA_CA_CERTS) rather than turning verification off.
const ssl = connectionString.includes("sslmode=disable") ? false : true;
const client = new pg.Client({ connectionString, ssl });

try {
  await client.connect();
  await client.query(sql);
  console.log("[asa:migrate] schema applied");
} catch (err) {
  console.error("[asa:migrate] failed:", err.message ?? err);
  process.exit(1);
} finally {
  await client.end().catch(() => {});
}
