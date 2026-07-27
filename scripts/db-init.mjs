/**
 * db-init.mjs — initialize the ASA PostgreSQL schema.
 * Usage: node scripts/db-init.mjs
 */
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

const __dirname = dirname(fileURLToPath(import.meta.url));

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  console.error("ERROR: DATABASE_URL environment variable is not set.");
  console.error("Copy .env.example to .env and fill in your values.");
  process.exit(1);
}

const sql = readFileSync(resolve(__dirname, "../src/db/schema.sql"), "utf8");

const client = new pg.Client({ connectionString });
await client.connect();
console.log("[asa] Connected to PostgreSQL.");

await client.query(sql);
console.log(
  "[asa] Schema applied: boards, designs, style_presets + V5 workbench (design_systems, workbench_pages, asset_manifest, workbench_ops) tables ready.",
);

await client.end();
