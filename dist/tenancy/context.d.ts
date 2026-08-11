/**
 * Ambient tenant context (AsyncLocalStorage).
 *
 * Multi-tenancy touches nearly every query + object key. Rather than thread a tenantId parameter through
 * dozens of accessors and call sites (and risk a silent miss = an isolation hole), the current tenant is
 * carried in async-local storage: set ONCE at each entry point and read ambiently by the DB layer and
 * object-key builders.
 *
 * Entry points that MUST establish it:
 *   • the auth middleware — wraps the request chain in the authed tenant (see auth/index.ts);
 *   • the generation worker — wraps runBatchJob/runAppendJob in the job payload's tenant (see the worker
 *     processor), because generation runs OUTSIDE any HTTP request.
 *
 * `currentTenant()` falls back to the DEFAULT tenant when no context is set — a fail-SAFE default (legacy
 * / single-tenant behaviour, matching pre-Phase-4 data under `tenants/default`). Background paths that
 * create/read tenant data must still wrap themselves so they don't silently land in the default tenant.
 */
export interface TenantContext {
    tenantId: string;
    userId: string;
}
/** Run `fn` (and everything it awaits) with `ctx` as the ambient tenant. */
export declare function runInTenant<T>(ctx: TenantContext, fn: () => T): T;
/** The current tenant id, or DEFAULT_TENANT when no context is established. */
export declare function currentTenant(): string;
/** The full current context, or the default (anonymous) when none is established. */
export declare function currentContext(): TenantContext;
//# sourceMappingURL=context.d.ts.map