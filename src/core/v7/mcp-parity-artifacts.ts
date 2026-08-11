import { realpath, readFile, stat } from "node:fs/promises";
import { isAbsolute, relative, resolve } from "node:path";
import { v7Sha256 } from "./artifacts.js";
import type { AsaMcpBenchmarkArm } from "./mcp-parity.js";

function within(root: string, target: string): boolean {
  const child = relative(root, target);
  return child === "" || (!child.startsWith("..") && !isAbsolute(child));
}

export async function verifyAsaMcpParityArtifacts(arms: readonly AsaMcpBenchmarkArm[], artifactRoot: string) {
  const root = await realpath(resolve(artifactRoot));
  const claims = new Map<string, string>();
  for (const arm of arms) for (const viewport of ["narrow", "medium", "wide"] as const) {
    const ref = arm.viewportArtifacts?.[viewport]; const digest = arm.viewports?.[viewport];
    if (typeof ref !== "string" || !ref || typeof digest !== "string") throw new Error(`Parity arm ${arm.runId} has incomplete ${viewport} evidence.`);
    if (isAbsolute(ref) || ref.includes("://")) throw new Error(`Parity artifact must be root-relative: ${ref}.`);
    const prior = claims.get(ref);
    if (prior && prior !== digest) throw new Error(`Parity artifact ${ref} claims conflicting digests.`);
    claims.set(ref, digest);
  }
  let totalBytes = 0;
  for (const [ref, digest] of claims) {
    const requested = resolve(root, ref);
    if (!within(root, requested)) throw new Error(`Parity artifact escapes its root: ${ref}.`);
    let canonical: string;
    try { canonical = await realpath(requested); } catch { throw new Error(`Parity artifact is missing: ${ref}.`); }
    if (!within(root, canonical)) throw new Error(`Parity artifact escapes its root: ${ref}.`);
    if (!(await stat(canonical)).isFile()) throw new Error(`Parity artifact is not a file: ${ref}.`);
    const bytes = await readFile(canonical); totalBytes += bytes.length;
    if (v7Sha256(bytes) !== digest) throw new Error(`Parity artifact digest mismatch: ${ref}.`);
  }
  return { artifactCount: claims.size, totalBytes };
}
