/**
 * Per-job cost meter — the calibration dial for ASA's unit economics.
 *
 * A generation job spends money in a few places: the selection agent (1 call) and the N composition
 * agents (a multi-turn loop each). This accumulates the token usage + USD across all of them and emits
 * ONE line per job — the number you plug into the $20/mo break-even math (target ≈ $0.05 / generation).
 *
 * Cost per call comes from pi-ai's own `usage.cost.total`, which it computes from each model's rate
 * table (the Anthropic registry for anthropic; `ZAI_COST_USD_PER_M` via buildDynamicModel for GLM). So
 * this reports what pi-ai priced — no second, drifting rate table here.
 *
 * HONESTY: the bench (svg-agent) runs its OWN LLM loop in a separate process, so its tokens never reach
 * this meter — a job's true cost is `total + bench`. The summary flags that explicitly; it does not
 * pretend the bench is free. Any call that has tokens but priced at $0 (e.g. an unpriced OpenRouter/
 * NVIDIA model) is flagged too, so a low number is never mistaken for a cheap one.
 */
/** The subset of pi-ai's Usage this meter reads (assistant-message usage). */
export interface UsageLike {
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
    cost?: {
        total?: number;
    };
}
/** One transcript message as seen on `agent.state.messages` — only assistant messages carry usage. */
interface MessageLike {
    role: string;
    usage?: UsageLike;
}
interface RoleCost {
    role: string;
    calls: number;
    input: number;
    output: number;
    cacheRead: number;
    cacheWrite: number;
    costUsd: number;
}
export interface CostSnapshot {
    totalUsd: number;
    roles: RoleCost[];
    /** Models that billed $0 while consuming tokens (unpriced) — the total is an UNDER-count for these. */
    unpriced: string[];
}
export interface JobCostMeterOptions {
    /** Optional per-job ceiling. Calls are checked before dispatch; provider billing is recorded authoritatively after return. */
    ceilingUsd?: number;
    /** Conservative amount reserved before each provider call within the job. */
    reservePerCallUsd?: number;
}
export declare class JobCostMeter {
    private readonly byRole;
    private readonly unpriced;
    private readonly ceilingUsd;
    private readonly reservePerCallUsd;
    constructor(options?: JobCostMeterOptions);
    assertCanStartCall(): void;
    private bucket;
    /** Record a single LLM call's usage (e.g. a completeSimple response). */
    recordUsage(role: string, modelId: string, usage: UsageLike | undefined): void;
    /** Record a whole agent transcript — sums every assistant turn's usage (one call per turn). */
    recordMessages(role: string, modelId: string, messages: ReadonlyArray<MessageLike>): void;
    get totalUsd(): number;
    snapshot(): CostSnapshot;
    /**
     * Emit the per-job cost lines. `vibeCount` is the number of vibes that completed (so per-vibe cost is
     * meaningful). `label` distinguishes an initial job from an append wave.
     */
    logJob(jobId: string, vibeCount: number, label?: string): void;
}
export {};
//# sourceMappingURL=cost-meter.d.ts.map