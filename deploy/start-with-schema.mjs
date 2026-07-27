/**
 * Container entrypoint — apply schema, then start the ASA server.
 *
 * `schema.sql` is CREATE TABLE IF NOT EXISTS only, so this is idempotent
 * across container restarts. Used in the Cloudflare Containers deploy to
 * self-bootstrap a Neon DB on first boot (no manual psql step needed).
 *
 * The local-dev path is unaffected — `package.json` still uses
 * `node ./dist/server/index.js` directly. This wrapper is only invoked
 * from Dockerfile.asa's ENTRYPOINT.
 */

import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawn } from "node:child_process";
import pg from "pg";

const __dirname = dirname(fileURLToPath(import.meta.url));

async function applySchema() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.warn(
      "[asa] DATABASE_URL not set — skipping schema apply; the server will boot but DB queries will error until the secret is supplied."
    );
    return;
  }

  const schemaPath = resolve(__dirname, "../src/db/schema.sql");
  const sql = readFileSync(schemaPath, "utf8");

  // Neon requires SSL; the pg driver picks that up from the connection
  // string's `?sslmode=require` automatically, but we also pass the
  // explicit option as a belt-and-braces for managed-PG providers that
  // omit the query param.
  const client = new pg.Client({
    connectionString,
    ssl: connectionString.includes("sslmode=disable")
      ? false
      : { rejectUnauthorized: false },
  });

  await client.connect();
  console.log("[asa] connected to postgres for schema apply");
  await client.query(sql);
  console.log("[asa] schema applied (idempotent)");
  await client.end();
}

async function main() {
  try {
    await applySchema();
  } catch (err) {
    // Don't crash the container on a DB error — the server's /health route
    // is still useful for diagnosis. Real failures will surface as 500s on
    // routes that actually query the DB.
    console.error("[asa] schema apply failed (continuing anyway):", err);
  }

  // Replace this process with the server so signals (SIGTERM from
  // Cloudflare's container reaper) go straight to Node.
  const server = spawn("node", [resolve(__dirname, "../dist/server/index.js")], {
    stdio: "inherit",
    env: process.env,
  });
  server.on("exit", (code) => process.exit(code ?? 0));
}

await main();
