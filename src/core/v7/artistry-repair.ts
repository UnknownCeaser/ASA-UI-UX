import { createHash } from "node:crypto";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import type { DesignSystem } from "../design-system/types.js";
import type { JobCostMeter } from "../generation/cost-meter.js";
import {
  AuthoringSession,
  createAuthoringTools,
  runDefaultAuthoringAgent,
  type AvailableAuthoringAsset,
  type RunAuthoringAgent,
} from "./authoring-session.js";
import { compilePageDocument } from "./compiler.js";
import type { PageDocument } from "./contracts.js";
import type { IntentPlan } from "./intent.js";
import { retrieveCatalogForIntent } from "./retrieval.js";
import { getArchetypeProfile } from "./profiles.js";
import type { RenderableV7Asset } from "./renderer-preact.js";
import { prepareV7VisualCandidateSet } from "./visual-candidates.js";
import {
  evaluateRenderedDistinctiveness,
  type V7CapturedCandidate,
  type V7RenderedDistinctivenessReport,
  type V7VisualCandidateResult,
  type V7VisualFinding,
  type V7VisualJudge,
  isV7VisualFinding,
} from "./visual-evidence.js";

export interface V7ArtistryRepairRecord {
  schemaVersion: 1;
  iteration: number;
  targetNodeIds: readonly string[];
  findings: readonly V7VisualFinding[];
  operations: readonly { name: string; args: unknown }[];
  summary: string;
  beforeDocumentDigest: string;
  afterDocumentDigest: string;
}

export interface V7ArtistryRepairResult {
  document: PageDocument;
  record: V7ArtistryRepairRecord;
  changed: boolean;
}

export interface RepairPageDocumentOptions {
  document: PageDocument;
  intent: IntentPlan;
  findings: readonly V7VisualFinding[];
  iteration: number;
  assets?: readonly AvailableAuthoringAsset[];
  maxToolCalls?: number;
  meter?: JobCostMeter;
}

function canonical(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  return `{${Object.entries(value as Record<string, unknown>)
    .filter(([, child]) => child !== undefined)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, child]) => `${JSON.stringify(key)}:${canonical(child)}`)
    .join(",")}}`;
}

export function v7ArtistryDocumentDigest(document: PageDocument): string {
  return `sha256:${createHash("sha256").update(canonical(document)).digest("hex")}`;
}

export function isV7ArtistryRepairRecord(value: unknown): value is V7ArtistryRepairRecord {
  if (!value || typeof value !== "object") return false;
  const record = value as Partial<V7ArtistryRepairRecord>;
  return record.schemaVersion === 1 && Number.isInteger(record.iteration) && record.iteration! >= 1 && record.iteration! <= 4 &&
    Array.isArray(record.targetNodeIds) && record.targetNodeIds.length >= 1 && record.targetNodeIds.length <= 12 &&
    record.targetNodeIds.every((id) => typeof id === "string" && id.length > 0) &&
    Array.isArray(record.findings) && record.findings.length >= 1 && record.findings.every(isV7VisualFinding) &&
    Array.isArray(record.operations) && record.operations.length <= 12 &&
    record.operations.every((operation) => !!operation && typeof operation.name === "string" && operation.name.length > 0) &&
    typeof record.summary === "string" && record.summary.length > 0 && record.summary.length <= 2_000 &&
    typeof record.beforeDocumentDigest === "string" && /^sha256:[a-f0-9]{64}$/.test(record.beforeDocumentDigest) &&
    typeof record.afterDocumentDigest === "string" && /^sha256:[a-f0-9]{64}$/.test(record.afterDocumentDigest);
}

function targetNodeIds(document: PageDocument, findings: readonly V7VisualFinding[]): readonly string[] {
  const declared = new Set(document.artistry.evidenceNodeIds);
  const targeted = new Set(findings.flatMap((finding) => finding.evidenceNodeIds).filter((id) => declared.has(id)));
  return targeted.size > 0 ? [...targeted] : [...declared];
}

function restrictedRepairTools(tools: readonly AgentTool<any>[], allowedNodeIds: readonly string[]): AgentTool<any>[] {
  const allowed = new Set(allowedNodeIds);
  const readable = new Set(["getDocument", "getCatalog"]);
  const mutable = new Set(["setProps", "replaceNode", "moveNode"]);
  return tools.filter((tool) => readable.has(tool.name) || mutable.has(tool.name)).map((tool) => {
    if (readable.has(tool.name)) return { ...tool, executionMode: "sequential" };
    return {
      ...tool,
      executionMode: "sequential",
      description: `${tool.description} This repair pass may target only: ${allowedNodeIds.join(", ")}.`,
      execute: async (toolCallId: string, args: Record<string, unknown>, signal?: AbortSignal, onUpdate?: never) => {
        const nodeId = typeof args.nodeId === "string" ? args.nodeId : "";
        if (!allowed.has(nodeId)) {
          return {
            content: [{ type: "text" as const, text: `rejected — artistry repair may target only declared evidence nodes: ${allowedNodeIds.join(", ")}` }],
            details: { accepted: false, code: "V7_OPERATION_TARGET_INVALID", nodeId },
          };
        }
        return tool.execute(toolCallId, args, signal, onUpdate);
      },
    } as AgentTool<any>;
  });
}

/** One bounded repair turn. The agent receives no HTML and can mutate only declared evidence nodes. */
export async function repairPageDocument(
  options: RepairPageDocumentOptions,
  deps: { runAgent?: RunAuthoringAgent } = {},
): Promise<V7ArtistryRepairResult> {
  if (options.findings.length === 0) throw new Error("Artistry repair requires at least one rendered finding.");
  const retrieval = retrieveCatalogForIntent(options.intent, options.document.identity.archetypeId, {
    registerId: options.document.style.registerId,
  });
  const profile = getArchetypeProfile(options.document.identity.archetypeId);
  const register = profile?.registers.find((candidate) => candidate.id === options.document.style.registerId);
  const operationalGuidance = options.document.identity.archetypeId === "brutalist-maximalist"
    ? [
        "Do not repair density by lengthening hero paragraphs. Use terse facts in adjacent numbered cells and ledger rows.",
        "Keep Hero, FeatureGrid, CTA, and Footer visibly joined by the proof-sheet rule system instead of preserving a generic landing-page stack.",
        "The 390×844 capture must include the FeatureGrid heading and at least one ruled ledger row; compress hero copy and actions to make that true.",
        "A metric box alone is not the signature. Preserve the multi-cell proof ledger on narrow as a deliberate recomposition.",
      ]
    : [];
  const targets = targetNodeIds(options.document, options.findings);
  if (targets.length === 0) throw new Error("Artistry repair has no declared evidence nodes to target.");
  const maxToolCalls = Math.max(1, Math.min(12, options.maxToolCalls ?? 6));
  const session = new AuthoringSession(options.document, maxToolCalls);
  const bundle = createAuthoringTools(session, retrieval, options.assets ?? []);
  const tools = restrictedRepairTools(bundle.tools, targets);
  const beforeDocumentDigest = v7ArtistryDocumentDigest(options.document);
  const run = deps.runAgent ?? runDefaultAuthoringAgent;
  const result = await run({
    systemPrompt: `You are ASA v7's evidence-targeted artistry repair agent.

Rules:
- Work only through the provided typed PageDocument tools. Never emit or request HTML, CSS, or JavaScript.
- You may mutate only these declared artistry evidence nodes: ${targets.join(", ")}.
- Repair the visible findings without changing the product facts or relabeling the artistry thesis.
- Prefer one decisive variant, content, or ordering change over many cosmetic edits.
- Apply the archetype through structure and hierarchy. Do not answer a genericity finding with palette, border, or typography tweaks alone.
- Preserve the signature at narrow, medium, and wide viewports; mobile is a recomposition, not a stack-and-hide fallback.
- Never echo authoring request language into visitor-facing content.
- Every mutation is transactional. If rejected, correct the operation rather than broadening scope.
- Read the document and catalog first, then stop after the smallest valid repair.

Archetype guidance:
${JSON.stringify({
    description: profile?.description,
    constraints: profile?.constraints,
    voice: profile?.voice,
    artistry: profile?.artistry,
    verifierRubric: profile?.verifierRubric,
    committedRegister: register ? {
      id: register.id,
      label: register.label,
      dossierExcerpt: register.description,
      axes: options.document.style.axes,
      layout: register.layout,
      artistry: register.artistry,
      verifierRubric: register.verifierRubric,
      skillRefs: register.skillRefs,
    } : undefined,
    operationalGuidance,
  }, null, 2)}`,
    userTurn: `Repair iteration ${options.iteration}. Rendered findings:\n${JSON.stringify(options.findings, null, 2)}`,
    tools,
    maxToolCalls,
    ...(options.meter ? { meter: options.meter } : {}),
  });
  const document = session.snapshot();
  const compiled = compilePageDocument(document);
  if (!compiled.ok) throw new Error("Artistry repair ended with an invalid PageDocument.");
  const afterDocumentDigest = v7ArtistryDocumentDigest(document);
  return {
    document,
    changed: beforeDocumentDigest !== afterDocumentDigest,
    record: {
      schemaVersion: 1,
      iteration: options.iteration,
      targetNodeIds: targets,
      findings: structuredClone(options.findings),
      operations: result.toolCalls,
      summary: result.summary || `Applied ${session.operationCount} evidence-targeted repair operation${session.operationCount === 1 ? "" : "s"}.`,
      beforeDocumentDigest,
      afterDocumentDigest,
    },
  };
}

export interface V7DistinctivenessRepairLoopResult {
  document: PageDocument;
  report: V7RenderedDistinctivenessReport;
  currentCandidate: V7VisualCandidateResult;
  repairs: readonly V7ArtistryRepairRecord[];
  exhausted: boolean;
  stalled: boolean;
  captures: readonly V7CapturedCandidate[];
}

export interface V7DistinctivenessRepairLoopOptions {
  document: PageDocument;
  intent: IntentPlan;
  prompt: string;
  designSystem: DesignSystem;
  assets?: readonly RenderableV7Asset[];
  authoringAssets?: readonly AvailableAuthoringAsset[];
  judge?: V7VisualJudge;
  maxIterations?: number;
  maxToolCallsPerRepair?: number;
  meter?: JobCostMeter;
}

export interface V7DistinctivenessRepairLoopDeps {
  evaluateVisual?: typeof evaluateRenderedDistinctiveness;
  repair?: typeof repairPageDocument;
  runAgent?: RunAuthoringAgent;
}

function fallbackFindings(candidate: V7VisualCandidateResult): V7VisualFinding[] {
  if (candidate.judgement?.findings.length) return [...candidate.judgement.findings];
  const message = candidate.assessment?.findings.join(" ") || "The rendered candidate failed Phase 3 distinctiveness.";
  return [{
    category: "composition",
    severity: "major",
    message,
    evidenceNodeIds: [...candidate.staticAssessment.evidenceNodeIds],
    viewports: ["narrow", "medium", "wide"],
    suggestedAction: "revise_composition",
  }];
}

/** A paid repair earns another turn only when rendered evidence moves materially in the right direction. */
function repairMateriallyImproved(
  previous: V7VisualCandidateResult,
  current: V7VisualCandidateResult,
): boolean {
  const before = previous.judgement;
  const after = current.judgement;
  if (!before || !after) return true;
  if (after.verifierScore >= before.verifierScore + 1) return true;
  if (after.signatureLegibilityScore >= before.signatureLegibilityScore + 1) return true;
  if (after.genericityScore <= before.genericityScore - 1) return true;
  const beforeDistance = previous.assessment?.minimumPairwiseDistance;
  const afterDistance = current.assessment?.minimumPairwiseDistance;
  return beforeDistance !== undefined && afterDistance !== undefined && afterDistance >= beforeDistance + 0.005;
}

/** Render → judge → targeted repair → rerender, with a hard iteration cap and no HTML mutation. */
export async function runV7DistinctivenessRepairLoop(
  options: V7DistinctivenessRepairLoopOptions,
  deps: V7DistinctivenessRepairLoopDeps = {},
): Promise<V7DistinctivenessRepairLoopResult> {
  const maxIterations = Math.max(0, Math.min(4, options.maxIterations ?? 2));
  const evaluate = deps.evaluateVisual ?? evaluateRenderedDistinctiveness;
  const repair = deps.repair ?? repairPageDocument;
  let document = structuredClone(options.document);
  const repairs: V7ArtistryRepairRecord[] = [];
  let report: V7RenderedDistinctivenessReport;
  let currentCandidate: V7VisualCandidateResult;
  let previousRejectedCandidate: V7VisualCandidateResult | undefined;
  let captures: readonly V7CapturedCandidate[] = [];
  let stalled = false;

  let previousDocument = document;
  let currentCandidateId = "";
  for (let iteration = 0; ; iteration++) {
    try {
      const prepared = prepareV7VisualCandidateSet(document, options.prompt, options.designSystem, options.assets ?? []);
      currentCandidateId = prepared.currentCandidateId;
      report = await evaluate(prepared.candidates, {
        ...(options.judge ? { judge: options.judge } : {}),
        onCaptured: (value) => { captures = value; },
        // Foils forfeit on capture failure; only the authored candidate's failure fails the run.
        requiredCandidateId: prepared.currentCandidateId,
      });
    } catch (error) {
      // The original page failing capture is the run's own failure. But a REPAIR that cannot even
      // compile or capture is strictly worse than the page it replaced — the first live seed run
      // died because a grok repair introduced a dead nav anchor and the crash outranked the honest
      // "eliminated" verdict already in hand. Discard the repair; the last renderable document
      // stands with its real status, and a refusal you can open beats a run you cannot.
      if (iteration === 0) throw error;
      document = previousDocument;
      stalled = true;
      break;
    }
    const current = report.candidates.find((candidate) => candidate.candidateId === currentCandidateId);
    if (!current) throw new Error("Rendered distinctiveness report omitted the authored candidate.");
    currentCandidate = current;
    if (current.status !== "eliminated" || iteration >= maxIterations) break;
    if (previousRejectedCandidate && !repairMateriallyImproved(previousRejectedCandidate, current)) {
      stalled = true;
      break;
    }
    previousRejectedCandidate = current;
    let repaired: Awaited<ReturnType<typeof repair>>;
    try {
      repaired = await repair({
        document,
        intent: options.intent,
        findings: fallbackFindings(current),
        iteration: iteration + 1,
        assets: options.authoringAssets ?? [],
        ...(options.maxToolCallsPerRepair !== undefined ? { maxToolCalls: options.maxToolCallsPerRepair } : {}),
        ...(options.meter ? { meter: options.meter } : {}),
      }, deps.runAgent ? { runAgent: deps.runAgent } : {});
    } catch {
      // A repair agent that dies mid-authoring — budget exhausted, provider error, anything — is a
      // failed REPAIR, not a failed run. The eliminated verdict already in hand is the honest
      // outcome, and a refusal you can open beats a run you cannot.
      stalled = true;
      break;
    }
    repairs.push(repaired.record);
    if (!repaired.changed) break;
    previousDocument = document;
    document = repaired.document;
  }
  return {
    document,
    report: report!,
    currentCandidate: currentCandidate!,
    repairs,
    exhausted: currentCandidate!.status === "eliminated" && repairs.length >= maxIterations,
    stalled,
    captures,
  };
}
