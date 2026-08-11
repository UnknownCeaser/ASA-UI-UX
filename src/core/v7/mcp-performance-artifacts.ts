import { realpath, readFile, stat } from "node:fs/promises";
import { isAbsolute, relative, resolve } from "node:path";
import { v7Sha256 } from "./artifacts.js";
import type { AsaMcpPerformanceEvidence } from "./mcp-performance.js";

function within(root: string, target: string): boolean {
  const child = relative(root, target);
  return child === "" || (!child.startsWith("..") && !isAbsolute(child));
}

/** Verify the deployment configuration and raw timing trace claimed by performance evidence. */
export async function verifyAsaMcpPerformanceArtifacts(evidence: AsaMcpPerformanceEvidence, artifactRoot: string) {
  const root = await realpath(resolve(artifactRoot));
  const claims = [
    { kind: "configuration", ref: evidence.deployment?.configArtifactRef, digest: evidence.deployment?.configDigest },
    { kind: "trace", ref: evidence.traceArtifactRef, digest: evidence.traceDigest },
  ] as const;
  const verified: Array<{ kind: string; artifactRef: string; artifactDigest: string; bytes: number }> = [];
  for (const claim of claims) {
    if (typeof claim.ref !== "string" || !claim.ref || isAbsolute(claim.ref) || claim.ref.includes("://")) {
      throw new Error(`Performance ${claim.kind} artifact must be a root-relative local reference.`);
    }
    if (typeof claim.digest !== "string" || !/^sha256:[a-f0-9]{64}$/.test(claim.digest)) {
      throw new Error(`Performance ${claim.kind} artifact digest is invalid.`);
    }
    const requested = resolve(root, claim.ref);
    if (!within(root, requested)) throw new Error(`Performance artifact escapes its root: ${claim.ref}.`);
    let canonical: string;
    try { canonical = await realpath(requested); } catch { throw new Error(`Performance artifact is missing: ${claim.ref}.`); }
    if (!within(root, canonical)) throw new Error(`Performance artifact escapes its root: ${claim.ref}.`);
    if (!(await stat(canonical)).isFile()) throw new Error(`Performance artifact is not a file: ${claim.ref}.`);
    const bytes = await readFile(canonical);
    const digest = v7Sha256(bytes);
    if (digest !== claim.digest) throw new Error(`Performance artifact digest mismatch: ${claim.ref}.`);
    verified.push({ kind: claim.kind, artifactRef: claim.ref, artifactDigest: digest, bytes: bytes.length });
  }
  return { artifactCount: verified.length, totalBytes: verified.reduce((sum, item) => sum + item.bytes, 0), artifacts: verified };
}
