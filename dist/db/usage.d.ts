/**
 * Per-tenant generation quota (Phase 4c) — the durable counter behind the pre-enqueue 429 check.
 *
 * One row per (tenant, period); `generations` counts VIBES produced this period (the cost unit — a batch
 * of 3 costs 3). The reservation is an ATOMIC conditional increment so two concurrent /generate calls
 * can't both read "under limit" and then both exceed it: the guard `generations + $n <= $limit` lives in
 * the UPDATE's WHERE, so at most one of a racing pair crosses the cap. A reservation that later fails to
 * enqueue is rolled back with `releaseQuota` (mirrors the /append cursor rollback).
 */
import type { QuotaPeriod } from "../config.js";
/** Idempotent schema (also in schema.sql for fresh installs) — created at boot like the job/harvest tables. */
export declare function ensureUsageSchema(): Promise<void>;
/** The bucket string for an instant: 'YYYY-MM' (monthly) or 'YYYY-MM-DD' (daily), in UTC so the period
 *  boundary doesn't drift with the server's local zone. */
export declare function periodKey(period: QuotaPeriod, now?: Date): string;
/** The instant the current period resets (start of the next bucket, UTC) — the `resetAt` in a 429 body. */
export declare function periodResetAt(period: QuotaPeriod, now?: Date): Date;
export type ReserveResult = {
    ok: true;
    used: number;
} | {
    ok: false;
    used: number;
};
/**
 * Atomically reserve `amount` vibes against the tenant's period budget. Succeeds (incrementing the
 * counter) only if it fits under `limit`; otherwise no-ops and reports the current usage for the 429.
 * The whole request must fit — a batch bigger than the remaining budget is rejected outright rather than
 * partially served.
 */
export declare function reserveQuota(tenantId: string, period: string, amount: number, limit: number): Promise<ReserveResult>;
/** Return a prior reservation to the budget (rollback when the reserved work fails to start). Clamped at
 *  0 so a double-release can't drive the counter negative. */
export declare function releaseQuota(tenantId: string, period: string, amount: number): Promise<void>;
/** Current usage for a (tenant, period) — 0 when the tenant has generated nothing this period. */
export declare function readUsage(tenantId: string, period: string): Promise<number>;
//# sourceMappingURL=usage.d.ts.map