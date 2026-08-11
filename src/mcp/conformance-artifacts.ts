import { realpath, readFile, stat } from "node:fs/promises";
import { isAbsolute, relative, resolve } from "node:path";
import { v7Sha256 } from "../core/v7/artifacts.js";
import { ASA_MCP_CONFORMANCE_CHECKS, type AsaMcpClientConformanceRun } from "./conformance.js";

export interface AsaVerifiedCertificationArtifacts {
  artifactCount: number;
  totalBytes: number;
  artifacts: Array<{ artifactRef: string; artifactDigest: string; bytes: number }>;
}

function remainsWithin(root: string, target: string): boolean {
  const child = relative(root, target);
  return child === "" || (!child.startsWith("..") && !isAbsolute(child));
}

/** Verify every claimed transcript byte before an MCP client can be certified. */
export async function verifyAsaMcpCertificationArtifacts(
  run: AsaMcpClientConformanceRun,
  artifactRoot: string,
): Promise<AsaVerifiedCertificationArtifacts> {
  const canonicalRoot = await realpath(resolve(artifactRoot));
  const unique = new Map<string, string>();
  for (const name of ASA_MCP_CONFORMANCE_CHECKS) {
    const evidence = run.checks[name];
    if (!evidence) throw new Error(`Certification evidence for ${name} is missing.`);
    if (isAbsolute(evidence.artifactRef) || evidence.artifactRef.includes("://")) {
      throw new Error(`Certification artifact ${name} must be a root-relative local reference.`);
    }
    const prior = unique.get(evidence.artifactRef);
    if (prior && prior !== evidence.artifactDigest) throw new Error(`Certification artifact ${evidence.artifactRef} claims conflicting digests.`);
    unique.set(evidence.artifactRef, evidence.artifactDigest);
  }
  const artifacts: AsaVerifiedCertificationArtifacts["artifacts"] = [];
  for (const [artifactRef, expectedDigest] of [...unique].sort(([left], [right]) => left.localeCompare(right))) {
    const requested = resolve(canonicalRoot, artifactRef);
    if (!remainsWithin(canonicalRoot, requested)) throw new Error(`Certification artifact escapes its root: ${artifactRef}.`);
    let canonical: string;
    try { canonical = await realpath(requested); }
    catch { throw new Error(`Certification artifact is missing: ${artifactRef}.`); }
    if (!remainsWithin(canonicalRoot, canonical)) throw new Error(`Certification artifact escapes its root: ${artifactRef}.`);
    const metadata = await stat(canonical);
    if (!metadata.isFile()) throw new Error(`Certification artifact is not a file: ${artifactRef}.`);
    const bytes = await readFile(canonical);
    const actualDigest = v7Sha256(bytes);
    if (actualDigest !== expectedDigest) throw new Error(`Certification artifact digest mismatch: ${artifactRef}.`);
    artifacts.push({ artifactRef, artifactDigest: actualDigest, bytes: bytes.length });
  }
  return { artifactCount: artifacts.length, totalBytes: artifacts.reduce((sum, item) => sum + item.bytes, 0), artifacts };
}
