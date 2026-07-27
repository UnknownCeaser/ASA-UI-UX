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
  cost?: { total?: number };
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

export class JobCostMeter {
  private readonly byRole = new Map<string, RoleCost>();
  private readonly unpriced = new Set<string>();
  private readonly ceilingUsd: number | undefined;
  private readonly reservePerCallUsd: number;

  constructor(options: JobCostMeterOptions = {}) {
    if (options.ceilingUsd !== undefined && (!Number.isFinite(options.ceilingUsd) || options.ceilingUsd <= 0)) {
      throw new Error("Job cost ceiling must be positive.");
    }
    if (options.reservePerCallUsd !== undefined &&
        (!Number.isFinite(options.reservePerCallUsd) || options.reservePerCallUsd <= 0)) {
      throw new Error("Job provider-call reserve must be positive.");
    }
    this.ceilingUsd = options.ceilingUsd;
    this.reservePerCallUsd = options.reservePerCallUsd ?? 0.05;
  }

  assertCanStartCall(): void {
    if (this.ceilingUsd === undefined) return;
    if (this.totalUsd + this.reservePerCallUsd > this.ceilingUsd) {
      throw new Error(
        `Job spend guard stopped before the next provider call: $${this.totalUsd.toFixed(6)} spent with ` +
        `a $${this.reservePerCallUsd.toFixed(2)} reserve against the $${this.ceilingUsd.toFixed(2)} job ceiling.`,
      );
    }
  }

  private bucket(role: string): RoleCost {
    let r = this.byRole.get(role);
    if (!r) {
      r = { role, calls: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, costUsd: 0 };
      this.byRole.set(role, r);
    }
    return r;
  }

  /** Record a single LLM call's usage (e.g. a completeSimple response). */
  recordUsage(role: string, modelId: string, usage: UsageLike | undefined): void {
    if (!usage) return;
    const r = this.bucket(role);
    r.calls += 1;
    r.input += usage.input;
    r.output += usage.output;
    r.cacheRead += usage.cacheRead;
    r.cacheWrite += usage.cacheWrite;
    const cost = usage.cost?.total ?? 0;
    r.costUsd += cost;
    const tokens = usage.input + usage.output + usage.cacheRead + usage.cacheWrite;
    if (cost === 0 && tokens > 0) this.unpriced.add(modelId);
  }

  /** Record a whole agent transcript — sums every assistant turn's usage (one call per turn). */
  recordMessages(role: string, modelId: string, messages: ReadonlyArray<MessageLike>): void {
    for (const m of messages) {
      if (m.role === "assistant" && m.usage) this.recordUsage(role, modelId, m.usage);
    }
  }

  get totalUsd(): number {
    let t = 0;
    for (const r of this.byRole.values()) t += r.costUsd;
    return t;
  }

  snapshot(): CostSnapshot {
    return {
      totalUsd: this.totalUsd,
      roles: [...this.byRole.values()].sort((a, b) => b.costUsd - a.costUsd),
      unpriced: [...this.unpriced],
    };
  }

  /**
   * Emit the per-job cost lines. `vibeCount` is the number of vibes that completed (so per-vibe cost is
   * meaningful). `label` distinguishes an initial job from an append wave.
   */
  logJob(jobId: string, vibeCount: number, label = "job"): void {
    const snap = this.snapshot();
    const perVibe = vibeCount > 0 ? snap.totalUsd / vibeCount : snap.totalUsd;
    console.log(
      `[asa-cost] ${label}=${jobId} vibes=${vibeCount} total=$${snap.totalUsd.toFixed(4)} ` +
        `per_vibe=$${perVibe.toFixed(4)} (bench svg-agent LLM NOT included — separate process)`,
    );
    for (const r of snap.roles) {
      const prompt = r.input + r.cacheRead + r.cacheWrite;
      const hit = prompt > 0 ? ((r.cacheRead / prompt) * 100).toFixed(0) : "0";
      console.log(
        `[asa-cost]   ${r.role.padEnd(17)} calls=${r.calls} in=${r.input} out=${r.output} ` +
          `cacheRead=${r.cacheRead} hit=${hit}% $${r.costUsd.toFixed(4)}`,
      );
    }
    if (snap.unpriced.length > 0) {
      console.log(`[asa-cost]   ⚠ unpriced (total is an UNDER-count): ${snap.unpriced.join(", ")}`);
    }
  }
}
