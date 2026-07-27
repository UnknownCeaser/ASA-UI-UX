/**
 * In-process BenchClient — spawns the svg-agent CLI (a sibling repo) as a child process.
 *
 * svg-agent exposes no package entry (only a `bin` → cli.ts) and lives in its own repo with its own
 * node_modules, so a child process is the lowest-coupling local call: process-isolated, no shared-dep
 * double-load, works with zero changes to svg-agent. The CLI contract:
 *   • generate "<brief>" --out <dir>  → writes <dir>/logo.svg + <dir>/ir.json   (needs ANTHROPIC_API_KEY)
 *   • render <ir.json>                → writes optimized SVG to stdout            (deterministic, no key)
 */

import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import type { DesignSystem } from "../design-system/types.js";
import { toSanjiBrief } from "../design-system/projections/toSanjiBrief.js";
import { toPicassoBrief } from "../design-system/projections/toPicassoBrief.js";
import { getBenchLlmEnv } from "../generation/model-config.js";
import { runChild } from "./spawn.js";
import type {
  AssetResult,
  BenchClient,
  GenerateIllustrationOptions,
  GenerateLogoOptions,
  LogoResult,
} from "./client.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
// Default to the conventional sibling-checkout layout; SVG_AGENT_DIR overrides it.
const DEFAULT_SVG_AGENT_DIR = resolve(__dirname, "../../../../../svg-agent");

// `generate` and `render` have very different cost profiles, so they get separate caps. A `generate`
// is a multi-turn LLM loop (minutes on a slow/uncapped backend like GLM, which ignores
// max_completion_tokens); a `render`/`recolor` is a deterministic seconds-scale compile. One flat cap
// either kills a slow-but-successful generate or lets a hung render pin a lane. Generate is generous
// now that the fan-out runs it OFF the critical path (the pipeline overlaps it with the agent loops),
// so a slow mark still ships. Override with ASA_BENCH_GENERATE_TIMEOUT_MS / ASA_BENCH_RENDER_TIMEOUT_MS.
const GENERATE_TIMEOUT_MS = Math.max(10_000, Number(process.env["ASA_BENCH_GENERATE_TIMEOUT_MS"] ?? 420_000));
const RENDER_TIMEOUT_MS = Math.max(5_000, Number(process.env["ASA_BENCH_RENDER_TIMEOUT_MS"] ?? 60_000));

// Default critique rounds for fan-out bench assets when the caller doesn't specify. svg-agent's own
// default is 3; at rounds ≤ 1 the critique's edits are unreachable (the best-of is over a single
// candidate), so 0 is byte-identical output for ONE fewer LLM call — the cheapest logo win. Override
// with ASA_BENCH_ROUNDS.
const BENCH_ROUNDS = Math.max(0, Number(process.env["ASA_BENCH_ROUNDS"] ?? 0));

export interface CliBenchOptions {
  /** Path to the svg-agent repo. Defaults to env SVG_AGENT_DIR, else the sibling-repo layout. */
  svgAgentDir?: string;
  /** Explicit Anthropic key — pins the child to native Anthropic. Omit to inherit ASA's provider (e.g. GLM). */
  apiKey?: string;
}

export function createInProcessBenchClient(opts: CliBenchOptions = {}): BenchClient {
  const svgAgentDir = opts.svgAgentDir ?? process.env.SVG_AGENT_DIR ?? DEFAULT_SVG_AGENT_DIR;

  function runCli(args: string[], timeoutMs: number): Promise<string> {
    // Route svg-agent onto ASA's provider so the whole stack is one model (e.g. GLM via the "pi"
    // backend). An explicit opts.apiKey pins it to native Anthropic (tests / overrides).
    const llmEnv = opts.apiKey
      ? { LLM_BACKEND: "anthropic", ANTHROPIC_API_KEY: opts.apiKey }
      : getBenchLlmEnv();
    // npx tsx <svgAgentDir>/cli.ts … ; cwd = svgAgentDir so its own node_modules + tsx resolve. runChild
    // spawns detached + group-kills on timeout so a hung GLM `generate` can't leak a token-burning orphan.
    return runChild("npx", ["tsx", join(svgAgentDir, "cli.ts"), ...args], {
      cwd: svgAgentDir,
      env: { ...process.env, ...llmEnv },
      timeoutMs,
      label: `svg-agent ${args[0] ?? "?"}`,
    });
  }

  // Read a checkpointed/finished asset from an out dir, or null if it isn't a usable pair. svg-agent
  // atomically checkpoints ir.json + logo.svg right after compose, so even a timed-out (killed) run
  // usually leaves a salvageable asset — better than dropping the whole logo.
  async function readAsset(dir: string, tokensConsumed: string[]): Promise<AssetResult | null> {
    try {
      const [svg, source] = await Promise.all([
        readFile(join(dir, "logo.svg"), "utf8"),
        readFile(join(dir, "ir.json"), "utf8"),
      ]);
      if (!svg.trim().startsWith("<svg")) return null;
      JSON.parse(source); // ir.json must be valid JSON to be re-themeable
      return { svg, source, tokensConsumed };
    } catch {
      return null;
    }
  }

  // Shared `generate` flow — svg-agent writes logo.svg + ir.json regardless of subject (logo/illo).
  async function generate(
    brief: string,
    tokensConsumed: string[],
    rounds: number | undefined,
  ): Promise<AssetResult> {
    const dir = await mkdtemp(join(tmpdir(), "asa-bench-"));
    try {
      const args = ["generate", brief, "--out", dir];
      // Each critique round is another multi-turn LLM pass. svg-agent defaults to 3; cap when the caller
      // didn't specify (ASA_BENCH_ROUNDS, default 0). NOTE: --rounds 0 is passed explicitly (svg-agent
      // would otherwise use its own default of 3).
      const effectiveRounds = rounds ?? BENCH_ROUNDS;
      args.push("--rounds", String(effectiveRounds));
      try {
        await runCli(args, GENERATE_TIMEOUT_MS);
      } catch (e) {
        // A timeout/kill after compose still leaves the atomically-checkpointed asset on disk — salvage
        // it (read BEFORE the finally-rm) instead of dropping the logo. Only a pre-compose failure drops.
        const salvaged = await readAsset(dir, tokensConsumed);
        if (salvaged) {
          console.error(`[asa] svg-agent generate salvaged after failure: ${e instanceof Error ? e.message : e}`);
          return salvaged;
        }
        throw e;
      }
      const asset = await readAsset(dir, tokensConsumed);
      if (!asset) throw new Error(`svg-agent generate produced no usable logo.svg/ir.json in ${dir}`);
      return asset;
    } finally {
      await rm(dir, { recursive: true, force: true });
    }
  }

  return {
    async generateLogo(ds: DesignSystem, o: GenerateLogoOptions = {}): Promise<LogoResult> {
      const { brief, tokensConsumed } = toSanjiBrief(ds);
      return generate(brief, tokensConsumed, o.rounds);
    },

    async generateIllustration(ds: DesignSystem, o: GenerateIllustrationOptions): Promise<AssetResult> {
      const { brief, tokensConsumed } = toPicassoBrief(ds, o.subject, o.transparent ?? false);
      return generate(brief, tokensConsumed, o.rounds);
    },

    async recolorFromIr(irJson: string): Promise<string> {
      const dir = await mkdtemp(join(tmpdir(), "asa-sanji-render-"));
      const irPath = join(dir, "ir.json");
      const svgPath = join(dir, "logo.svg");
      try {
        await writeFile(irPath, irJson, "utf8");
        // Write to a FILE, not stdout: any stdout pollution (a NODE_OPTIONS preload, a stray log) would
        // otherwise silently corrupt every recolor (fan-out variants + workbench re-propagation).
        await runCli(["render", irPath, "--out", svgPath], RENDER_TIMEOUT_MS);
        const svg = (await readFile(svgPath, "utf8")).trim();
        if (!svg.startsWith("<svg")) throw new Error("svg-agent render produced non-SVG output");
        return svg;
      } finally {
        await rm(dir, { recursive: true, force: true });
      }
    },
  };
}
