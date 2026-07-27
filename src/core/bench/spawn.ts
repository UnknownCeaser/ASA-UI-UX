/**
 * Shared child-process helper for the bench CLI clients (svg-agent / scopper).
 *
 * Two things every bench spawn needs and neither client had:
 *   1. A wall-clock TIMEOUT — a hung `generate`/`rig` otherwise pins a vibe forever (the scopper client
 *      had no timer at all; the svg-agent one killed the wrong process — see below).
 *   2. A PROCESS-GROUP kill — the children are `npx tsx <cli>`, so `npx` forks a `tsx` grandchild that
 *      does the real work. SIGKILL to `npx` does NOT reach that grandchild: every timeout leaked a
 *      token-burning orphan. Spawning `detached` puts the child in its own group so `process.kill(-pid)`
 *      reaches the whole tree.
 */

import { spawn, type ChildProcess } from "node:child_process";

/** Grace between the SIGTERM (lets a child flush a checkpoint) and the SIGKILL. */
const KILL_GRACE_MS = Math.max(500, Number(process.env["ASA_KILL_GRACE_MS"] ?? 5_000));

/** Signal the child's whole PROCESS GROUP (negative pid). Falls back to a direct kill if the group send
 *  fails (already-exited / no group), and swallows ESRCH — a dead pid is the success case here. */
export function killGroup(child: ChildProcess, signal: NodeJS.Signals): void {
  const pid = child.pid;
  if (pid == null) return;
  try {
    process.kill(-pid, signal);
  } catch {
    try {
      child.kill(signal);
    } catch {
      /* already gone */
    }
  }
}

export interface RunChildOptions {
  cwd: string;
  /** Child env; when omitted the child inherits the parent's process.env. */
  env?: NodeJS.ProcessEnv;
  /** Wall-clock budget; on expiry the group is SIGTERM'd, then SIGKILL'd after KILL_GRACE_MS. */
  timeoutMs: number;
  /** Human label for error messages, e.g. "svg-agent generate". */
  label: string;
}

/**
 * Spawn a child (detached, so it can be group-killed), capture stdout/stderr, and enforce `timeoutMs`.
 * Resolves the captured stdout on exit 0; rejects with a labelled Error on non-zero exit, spawn error,
 * or timeout. On timeout the child's process GROUP is terminated gracefully (SIGTERM → grace → SIGKILL)
 * so no orphaned grandchild survives.
 */
export function runChild(cmd: string, args: string[], o: RunChildOptions): Promise<string> {
  return new Promise((res, rej) => {
    const child = spawn(cmd, args, { cwd: o.cwd, env: o.env, detached: true });
    let out = "";
    let err = "";
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      killGroup(child, "SIGTERM");
      // Escalate if SIGTERM didn't take; this timer must not itself keep the event loop alive.
      setTimeout(() => killGroup(child, "SIGKILL"), KILL_GRACE_MS).unref();
      rej(new Error(`${o.label} timed out after ${o.timeoutMs}ms`));
    }, o.timeoutMs);
    child.stdout?.on("data", (d) => (out += d.toString()));
    child.stderr?.on("data", (d) => (err += d.toString()));
    child.on("error", (e) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      rej(e);
    });
    child.on("close", (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (code === 0) res(out);
      else rej(new Error(`${o.label} exited ${code}: ${err.slice(-600)}`));
    });
  });
}
