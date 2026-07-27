/**
 * Per-tenant generation quota (Phase 4c) — the durable counter behind the pre-enqueue 429 check.
 *
 * One row per (tenant, period); `generations` counts VIBES produced this period (the cost unit — a batch
 * of 3 costs 3). The reservation is an ATOMIC conditional increment so two concurrent /generate calls
 * can't both read "under limit" and then both exceed it: the guard `generations + $n <= $limit` lives in
 * the UPDATE's WHERE, so at most one of a racing pair crosses the cap. A reservation that later fails to
 * enqueue is rolled back with `releaseQuota` (mirrors the /append cursor rollback).
 */

import { getPool } from "./client.js";
import type { QuotaPeriod } from "../config.js";

/** Idempotent schema (also in schema.sql for fresh installs) — created at boot like the job/harvest tables. */
export async function ensureUsageSchema(): Promise<void> {
  await getPool().query(`
    CREATE TABLE IF NOT EXISTS usage (
      tenant_id    TEXT NOT NULL,
      period       TEXT NOT NULL,
      generations  INTEGER NOT NULL DEFAULT 0,
      updated_at   TIMESTAMPTZ DEFAULT now(),
      PRIMARY KEY (tenant_id, period)
    );
  `);
}

/** The bucket string for an instant: 'YYYY-MM' (monthly) or 'YYYY-MM-DD' (daily), in UTC so the period
 *  boundary doesn't drift with the server's local zone. */
export function periodKey(period: QuotaPeriod, now: Date = new Date()): string {
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, "0");
  if (period === "month") return `${y}-${m}`;
  const d = String(now.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

/** The instant the current period resets (start of the next bucket, UTC) — the `resetAt` in a 429 body. */
export function periodResetAt(period: QuotaPeriod, now: Date = new Date()): Date {
  if (period === "month") {
    return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() + 1, 1));
  }
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
}

export type ReserveResult =
  | { ok: true; used: number }
  | { ok: false; used: number };

/**
 * Atomically reserve `amount` vibes against the tenant's period budget. Succeeds (incrementing the
 * counter) only if it fits under `limit`; otherwise no-ops and reports the current usage for the 429.
 * The whole request must fit — a batch bigger than the remaining budget is rejected outright rather than
 * partially served.
 */
export async function reserveQuota(
  tenantId: string,
  period: string,
  amount: number,
  limit: number,
): Promise<ReserveResult> {
  const pool = getPool();
  // Seed the row so the conditional UPDATE has something to touch on the first request of a period.
  await pool.query(
    `INSERT INTO usage (tenant_id, period) VALUES ($1, $2) ON CONFLICT (tenant_id, period) DO NOTHING`,
    [tenantId, period],
  );
  const { rows } = await pool.query<{ generations: number }>(
    `UPDATE usage SET generations = generations + $3, updated_at = now()
     WHERE tenant_id = $1 AND period = $2 AND generations + $3 <= $4
     RETURNING generations`,
    [tenantId, period, amount, limit],
  );
  if (rows[0]) return { ok: true, used: rows[0].generations };
  // Rejected — read the current usage (unchanged) for the caller's 429 body.
  const cur = await pool.query<{ generations: number }>(
    `SELECT generations FROM usage WHERE tenant_id = $1 AND period = $2`,
    [tenantId, period],
  );
  return { ok: false, used: cur.rows[0]?.generations ?? 0 };
}

/** Return a prior reservation to the budget (rollback when the reserved work fails to start). Clamped at
 *  0 so a double-release can't drive the counter negative. */
export async function releaseQuota(tenantId: string, period: string, amount: number): Promise<void> {
  await getPool().query(
    `UPDATE usage SET generations = GREATEST(0, generations - $3), updated_at = now()
     WHERE tenant_id = $1 AND period = $2`,
    [tenantId, period, amount],
  );
}

/** Current usage for a (tenant, period) — 0 when the tenant has generated nothing this period. */
export async function readUsage(tenantId: string, period: string): Promise<number> {
  const { rows } = await getPool().query<{ generations: number }>(
    `SELECT generations FROM usage WHERE tenant_id = $1 AND period = $2`,
    [tenantId, period],
  );
  return rows[0]?.generations ?? 0;
}
