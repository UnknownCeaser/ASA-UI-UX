import { canonicalV7Json, v7Sha256 } from "../core/v7/artifacts.js";

export const ASA_CERTIFICATION_CLIENTS = ["claude-code", "codex-cli", "gemini-cli"] as const;
export type AsaCertificationClient = (typeof ASA_CERTIFICATION_CLIENTS)[number];

export const ASA_MCP_CONFORMANCE_CHECKS = ["stdio", "streamableHttp", "authentication", "imageResults",
  "visualSampling", "resources", "prompts", "cancellation", "structuredErrors", "draftIsolation",
  "restartRecovery"] as const;
export type AsaMcpConformanceCheckName = (typeof ASA_MCP_CONFORMANCE_CHECKS)[number];

export interface AsaMcpConformanceEvidence {
  stdio: boolean;
  streamableHttp: boolean;
  authentication: boolean;
  imageResults: boolean;
  visualSampling: boolean;
  resources: boolean;
  prompts: boolean;
  cancellation: boolean;
  structuredErrors: boolean;
  draftIsolation: boolean;
  restartRecovery: boolean;
}

export interface AsaClientCertification {
  client: AsaCertificationClient;
  governedCertified: boolean;
  expressiveCertified: boolean;
  blockers: string[];
}

export interface AsaMcpConformanceCheckEvidence {
  passed: boolean;
  /** Stable repository/object-store reference to the raw host transcript or test bundle. */
  artifactRef: string;
  artifactDigest: string;
  recordedAt: string;
}

/** Immutable evidence envelope produced by a real MCP host certification run. */
export interface AsaMcpClientConformanceRun {
  schemaVersion: 1;
  protocolVersion: "2025-11-25";
  client: AsaCertificationClient;
  clientVersion: string;
  serverVersion: string;
  startedAt: string;
  completedAt: string;
  checks: Record<AsaMcpConformanceCheckName, AsaMcpConformanceCheckEvidence>;
}

export interface AsaArchivedClientCertification {
  runDigest: string;
  certification: AsaClientCertification;
}

export function certifyAsaMcpClient(client: AsaCertificationClient, evidence: AsaMcpConformanceEvidence): AsaClientCertification {
  const required: Array<keyof AsaMcpConformanceEvidence> = ["stdio", "streamableHttp", "authentication", "resources",
    "prompts", "cancellation", "structuredErrors", "draftIsolation", "restartRecovery"];
  const blockers = required.filter((key) => !evidence[key]).map((key) => `MISSING_${key.replace(/[A-Z]/g, (c) => `_${c}`).toUpperCase()}`);
  const governedCertified = blockers.length === 0;
  if (!evidence.imageResults && !evidence.visualSampling) blockers.push("VISUAL_REVIEW_UNAVAILABLE");
  return { client, governedCertified, expressiveCertified: governedCertified && (evidence.imageResults || evidence.visualSampling), blockers };
}

const SHA256 = /^sha256:[a-f0-9]{64}$/;
const VERSION = /^[A-Za-z0-9][A-Za-z0-9._+\-/ ]{0,127}$/;

function isTimestamp(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{3})?Z$/.test(value) && Number.isFinite(Date.parse(value));
}

function hasExactKeys(value: object, expected: readonly string[]): boolean {
  const actual = Object.keys(value).sort();
  const sortedExpected = [...expected].sort();
  return actual.length === sortedExpected.length && actual.every((key, index) => key === sortedExpected[index]);
}

/** Validate and content-address evidence before a client name may enter the expressive allowlist. */
export function archiveAsaMcpClientCertification(run: AsaMcpClientConformanceRun): AsaArchivedClientCertification {
  if (!run || typeof run !== "object" || !hasExactKeys(run, ["schemaVersion", "protocolVersion", "client", "clientVersion",
    "serverVersion", "startedAt", "completedAt", "checks"])) throw new Error("Certification evidence envelope has unknown or missing fields.");
  if (run.schemaVersion !== 1 || run.protocolVersion !== "2025-11-25") throw new Error("Unsupported ASA MCP certification evidence version.");
  if (!ASA_CERTIFICATION_CLIENTS.includes(run.client) || !VERSION.test(run.clientVersion) || !VERSION.test(run.serverVersion)) {
    throw new Error("Certification evidence has an unsupported client or version.");
  }
  const startedAt = Date.parse(run.startedAt);
  const completedAt = Date.parse(run.completedAt);
  if (!isTimestamp(run.startedAt) || !isTimestamp(run.completedAt) || Date.parse(run.completedAt) < Date.parse(run.startedAt)) {
    throw new Error("Certification evidence has an invalid time window.");
  }
  const keys = Object.keys(run.checks).sort();
  const expected = [...ASA_MCP_CONFORMANCE_CHECKS].sort();
  if (keys.length !== expected.length || keys.some((key, index) => key !== expected[index])) {
    throw new Error("Certification evidence must contain exactly the complete conformance matrix.");
  }
  for (const name of ASA_MCP_CONFORMANCE_CHECKS) {
    const check = run.checks[name];
    if (!check || typeof check !== "object" || !hasExactKeys(check, ["passed", "artifactRef", "artifactDigest", "recordedAt"]) ||
        typeof check.passed !== "boolean" || typeof check.artifactRef !== "string" || !check.artifactRef.trim() || check.artifactRef.length > 512 ||
        typeof check.artifactDigest !== "string" || !SHA256.test(check.artifactDigest) || typeof check.recordedAt !== "string" ||
        !isTimestamp(check.recordedAt) || Date.parse(check.recordedAt) < startedAt || Date.parse(check.recordedAt) > completedAt) {
      throw new Error(`Certification evidence for ${name} is incomplete.`);
    }
  }
  const evidence = Object.fromEntries(ASA_MCP_CONFORMANCE_CHECKS.map((name) => [name, run.checks[name].passed])) as unknown as AsaMcpConformanceEvidence;
  return { runDigest: v7Sha256(canonicalV7Json(run)), certification: certifyAsaMcpClient(run.client, evidence) };
}
