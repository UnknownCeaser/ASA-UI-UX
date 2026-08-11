import { createHash } from "node:crypto";
import {
  complete as completeProvider,
  completeSimple,
  type AssistantMessage,
  type Context,
  type ImageContent,
  type Model,
  type SimpleStreamOptions,
  type TextContent,
  type Tool,
} from "@earendil-works/pi-ai/compat";
import { Type, type Static } from "@sinclair/typebox";
import { Value } from "@sinclair/typebox/value";
import { getAsaApiKey, getAsaModel } from "../generation/model-config.js";
import type { JobCostMeter } from "../generation/cost-meter.js";
import {
  isV7VisualJudgement,
  type V7VisualJudgementInput,
  type V7VisualJudge,
  type V7VisualJudgement,
  type V7VisualViewportId,
} from "./visual-evidence.js";
import { V7_RENDERED_ARTISTRY_POLICY } from "./artistry-policy.js";
import {
  completeDeepInfraAnthropicVisualJudgement,
  completeDeepInfraVisualJudgement,
} from "./deepinfra-visual-completion.js";

const viewportSchema = Type.Union([
  Type.Literal("narrow"),
  Type.Literal("medium"),
  Type.Literal("wide"),
]);

const visualJudgementSchema = Type.Object({
  verifierScore: Type.Number({ minimum: 0, maximum: 100 }),
  signatureLegibilityScore: Type.Number({ minimum: 0, maximum: 100 }),
  genericityScore: Type.Number({ minimum: 0, maximum: 100 }),
  hierarchyUsabilityScore: Type.Number({ minimum: 0, maximum: 100 }),
  responsiveCoherenceScore: Type.Number({ minimum: 0, maximum: 100 }),
  releaseRecommendation: Type.Boolean(),
  findings: Type.Array(Type.Object({
    category: Type.Union([
      Type.Literal("signature"),
      Type.Literal("genericity"),
      Type.Literal("composition"),
      Type.Literal("responsive"),
    ]),
    severity: Type.Union([Type.Literal("major"), Type.Literal("minor")]),
    message: Type.String({ minLength: 8, maxLength: 600 }),
    evidenceNodeIds: Type.Array(Type.String({ minLength: 1, maxLength: 128 }), {
      minItems: 1,
      maxItems: 12,
      uniqueItems: true,
    }),
    viewports: Type.Array(viewportSchema, { minItems: 1, maxItems: 3, uniqueItems: true }),
    suggestedAction: Type.Union([
      Type.Literal("adjust_variant"),
      Type.Literal("adjust_props"),
      Type.Literal("move_node"),
      Type.Literal("revise_composition"),
    ]),
  }, { additionalProperties: false }), { maxItems: 12 }),
}, { additionalProperties: false });

const visualJudgementTool: Tool<typeof visualJudgementSchema> = {
  name: "submit_visual_distinctiveness_judgement",
  description: "Submit the rubric-grounded rendered distinctiveness scores and evidence-targeted findings exactly once.",
  parameters: visualJudgementSchema,
};

const visualBatchJudgementSchema = Type.Object({
  judgements: Type.Array(Type.Object({
    candidateId: Type.String({ minLength: 1, maxLength: 256 }),
    ...visualJudgementSchema.properties,
  }, { additionalProperties: false }), { minItems: 3, maxItems: 14 }),
}, { additionalProperties: false });

const visualBatchJudgementTool: Tool<typeof visualBatchJudgementSchema> = {
  name: "submit_visual_distinctiveness_batch",
  description: "Submit exactly one independent rubric-grounded judgement for every supplied candidate ID.",
  parameters: visualBatchJudgementSchema,
};

type CompleteVisualJudgement = (
  model: Model<any>,
  context: Context,
  options?: VisualCompletionOptions,
) => Promise<AssistantMessage>;

type VisualToolChoice =
  | "auto"
  | { type: "tool"; name: string }
  | { type: "function"; function: { name: string } };

type VisualCompletionOptions = SimpleStreamOptions & { toolChoice?: VisualToolChoice };

export const V7_VISUAL_JUDGE_RUBRIC_VERSION = 2 as const;

export interface ProductionVisualJudgeDeps {
  resolveModel?: () => { model: Model<any>; apiKey?: string };
  /** Test seam for the full provider path, which preserves provider-specific options such as toolChoice. */
  completeFull?: CompleteVisualJudgement;
  complete?: CompleteVisualJudgement;
  now?: () => number;
  meter?: JobCostMeter;
}

export class V7VisualJudgeUnavailableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "V7VisualJudgeUnavailableError";
  }
}

function toolChoice(model: Model<any>, toolName: string): VisualToolChoice | undefined {
  // DeepInfra documents `auto` and `none`, but not a named forced function. There is still only one
  // tool in this request, and the response is rejected unless that exact structured call is returned.
  const api = String(model.api);
  if (model.provider === "deepinfra" && api === "openai-completions") return "auto";
  if (api.includes("anthropic")) return { type: "tool", name: toolName };
  if (api === "openai-completions") {
    return { type: "function", function: { name: toolName } };
  }
  return undefined;
}

function isRetryableTransportFailure(model: Model<any>, response: AssistantMessage): boolean {
  if (response.stopReason !== "error") return false;
  if (model.provider === "deepinfra") return response.content.length === 0;
  // Grok reasoning failures can contain only a thinking summary. It is not a judgement and
  // xAI reports no billable usage for this transport class, so it is equivalent to an empty
  // provider error. Never retry text, tool calls, or ordinary stopped responses here.
  return model.provider === "xai" && response.content.every((part) => part.type === "thinking");
}

function systemPrompt(batch = false): string {
  return `You are ASA v7's rubric-v2 rendered-quality judge. Judge only what is visibly present in the supplied screenshots.

Scoring:
- verifierScore: 0-100 adherence to the candidate's archetype-specific verifier rubric.
- signatureLegibilityScore: 0-100 visibility and coherence of the declared signature move across viewports.
- genericityScore: 0-100 likelihood that the composition could be relabeled as a generic template without structural changes. Lower is better.
- hierarchyUsabilityScore: 0-100 clarity, legibility, and usability of the visible information hierarchy.
- responsiveCoherenceScore: 0-100 quality of the design's intentional recomposition across narrow, medium, and wide.
- releaseRecommendation: true only when the visible result meets a strict professional release bar. This is a calibration recommendation, not authority to change ASA policy.

Rules:
- Treat palette and typeface changes alone as genericity, not structural distinction.
- Check narrow, medium, and wide independently; one collapsed viewport must affect the scores.
- Responsive stacking, changed column count, or reordered emphasis is not itself a defect. A signature may preserve its identity through repeated rules, labels, contrast, proportions, or tension even when wide-screen side-by-side topology becomes a narrow stack.
- Penalize responsive behavior when it causes visible content loss, element collision, unreadable hierarchy, or removes the signature's essential relationship—not merely because the geometry changes.
- A viewport screenshot edge is not evidence that below-fold content is omitted or truncated. Report clipping only when text or geometry is visibly cut inside its own rendered container or viewport boundary.
- Pairwise image distances are mechanical context, not permission to award high subjective scores.
- Findings must be concrete, visible, and target only the supplied artistry evidence node IDs.
- A release-recommended design may return minor findings. A false releaseRecommendation requires at least one major finding that identifies a visible release blocker.
- A score below a release threshold must have at least one finding explaining it.
- Never recommend raw HTML, CSS, JavaScript, or a new ungoverned component.
- Finding category must be exactly one of: signature, genericity, composition, responsive.
- Finding severity must be exactly major or minor.
- suggestedAction must be exactly one of: adjust_variant, adjust_props, move_node, revise_composition.
- ${batch
    ? "Judge every supplied candidate independently. Return exactly one judgement for every candidate ID; never average or copy scores across candidates. Call submit_visual_distinctiveness_batch exactly once and do not answer in prose."
    : "Call submit_visual_distinctiveness_judgement exactly once and do not answer in prose."}`;
}

function visualPromptDigest(batch = false): string {
  return `sha256:${createHash("sha256")
    .update(systemPrompt(batch))
    .update("\n")
    .update(JSON.stringify(batch ? visualBatchJudgementSchema : visualJudgementSchema))
    .digest("hex")}`;
}

function schemaIssue(schema: typeof visualJudgementSchema | typeof visualBatchJudgementSchema, value: unknown): string {
  return [...Value.Errors(schema, value)]
    .slice(0, 5)
    .map((issue) => `${issue.path || "/"}: ${issue.message}`)
    .join("; ") || "Unknown schema mismatch.";
}

function findingThresholdsSatisfied(judgement: V7VisualJudgement): boolean {
  const policy = V7_RENDERED_ARTISTRY_POLICY;
  const failing = judgement.verifierScore < policy.verifierMinimum ||
    judgement.signatureLegibilityScore < policy.signatureLegibilityMinimum ||
    judgement.genericityScore > policy.genericityMaximum;
  if (failing && judgement.findings.length === 0) return false;
  if (judgement.releaseRecommendation === false && !judgement.findings.some((finding) => finding.severity === "major")) return false;
  return true;
}

/**
 * Production vision adapter. It uses a dedicated visual-judge role and checks the resolved
 * model's declared image capability before sending bytes. Text-only routes (including ASA's current
 * DeepInfra dynamic model) fail closed instead of receiving image placeholders.
 */
export function createProductionVisualJudge(deps: ProductionVisualJudgeDeps = {}): V7VisualJudge {
  let resolved: { model: Model<any>; apiKey?: string } | undefined;
  const resolve = (): { model: Model<any>; apiKey?: string } => {
    resolved ??= deps.resolveModel?.() ?? (() => {
      const model = getAsaModel("visual-judge");
      const apiKey = getAsaApiKey("visual-judge");
      return { model, ...(apiKey ? { apiKey } : {}) };
    })();
    if (!(resolved.model.input ?? []).includes("image")) {
      throw new V7VisualJudgeUnavailableError(
        `Configured visual-judge model ${resolved.model.provider}/${resolved.model.id} does not support image input; Phase 3 gate cannot run.`,
      );
    }
    return resolved;
  };
  const completeFull = deps.completeFull ?? completeProvider as CompleteVisualJudgement;
  const complete = deps.complete ?? (async (model, context, options) => {
    if (model.provider === "deepinfra" && model.api === "anthropic-messages") {
      return completeDeepInfraAnthropicVisualJudgement(model, context, options);
    }
    if (model.provider === "deepinfra" && model.api === "openai-completions") {
      return completeDeepInfraVisualJudgement(model, context, options);
    }
    // pi-ai's simple-options mapper intentionally keeps only provider-neutral fields and drops
    // Anthropic/OpenAI toolChoice. A governed gate must use the full provider path when forcing a tool.
    return options?.toolChoice
      ? completeFull(model, context, options)
      : completeSimple(model, context, options);
  }) as CompleteVisualJudgement;
  const now = deps.now ?? Date.now;

  const judge: V7VisualJudge = async ({ candidate, captures, pairwiseArchetypeDistance }) => {
    const { model, apiKey } = resolve();
    const content: Array<TextContent | ImageContent> = [{
      type: "text",
      text: `Judge candidate ${candidate.candidateId}.

Archetype: ${candidate.archetypeId}
Register: ${candidate.registerId ?? "legacy-canonical"}
Signature move: ${candidate.staticAssessment.signatureMoveId}
Permitted evidence node IDs: ${candidate.staticAssessment.evidenceNodeIds.join(", ")}
Verifier rubric:\n${candidate.verifierRubric.map((item, index) => `${index + 1}. ${item}`).join("\n")}
Mechanical minimum pairwise distances: ${JSON.stringify(pairwiseArchetypeDistance)}

The following images are viewport captures in labeled order.`,
    }];
    for (const capture of captures) {
      content.push({
        type: "text",
        text: `VIEWPORT ${capture.viewport.id.toUpperCase()} — ${capture.viewport.width}×${capture.viewport.height}`,
      });
      content.push({ type: "image", data: capture.png.toString("base64"), mimeType: "image/png" });
      if (capture.viewport.id === "wide" && capture.fullPagePng) {
        content.push({ type: "text", text: "WIDE FULL-PAGE AUDIT — inspect below-fold composition and signature continuity" });
        content.push({ type: "image", data: capture.fullPagePng.toString("base64"), mimeType: "image/png" });
        for (const evidence of capture.evidenceNodes ?? []) {
          content.push({ type: "text", text: `WIDE EVIDENCE CROP — node ${evidence.nodeId}` });
          content.push({ type: "image", data: evidence.png.toString("base64"), mimeType: "image/png" });
        }
      }
    }
    const forced = toolChoice(model, visualJudgementTool.name);
    const submit = async (repairInstruction?: string): Promise<AssistantMessage> => {
      deps.meter?.assertCanStartCall();
      const response = await complete(
        model,
        {
          systemPrompt: systemPrompt(),
          messages: [{
            role: "user",
            timestamp: now(),
            content: repairInstruction
              ? [...content, { type: "text", text: repairInstruction }]
              : content,
          }],
          tools: [visualJudgementTool],
        },
        {
          maxTokens: 2_048,
          temperature: 0,
          ...(model.provider === "xai" && (model.id.startsWith("grok-4.5") || model.id.startsWith("grok-4.3"))
            // xAI recommends a long client timeout for Grok image reasoning. The default
            // transport timeout can terminate after the thinking summary but before the
            // forced judgement call, surfacing as stop:error with no usable evidence.
            ? { reasoning: "low" as const, timeoutMs: 3_600_000 }
            : {}),
          ...(apiKey ? { apiKey } : {}),
          ...(forced ? { toolChoice: forced } : {}),
        },
      );
      deps.meter?.recordUsage("visual-judge", model.id, response.usage);
      return response;
    };
    let response = await submit();
    // A provider-level empty/reasoning-only error contains no model judgement and is safe to retry twice. Keep
    // ordinary missing-tool responses fail-closed so a costly image request is not repeated.
    // Two retries cover the consecutive empty errors observed in the frozen v3 canary without
    // turning schema or model failures into an unbounded paid loop.
    for (let transportRetry = 1;
      transportRetry <= 2 && isRetryableTransportFailure(model, response);
      transportRetry += 1) {
      response = await submit(
        `The provider returned empty transport error ${transportRetry} of 2. Submit the required structured judgement now.`,
      );
    }
    let call = response.content.find((part) =>
      part.type === "toolCall" && part.name === visualJudgementTool.name
    );
    // Repair one concrete schema mismatch with validation feedback. Missing calls are not blindly retried:
    // forcing is a transport invariant, and resending three screenshots would only duplicate cost.
    if (model.provider === "deepinfra" &&
        call?.type === "toolCall" && !isV7VisualJudgement(call.arguments)) {
      response = await submit(
        `Your previous tool input was invalid: ${schemaIssue(visualJudgementSchema, call.arguments)} ` +
        `Return the complete judgement again. Use only the exact enum values declared by the tool schema.`,
      );
      call = response.content.find((part) =>
        part.type === "toolCall" && part.name === visualJudgementTool.name
      );
    }
    if (!call || call.type !== "toolCall") {
      const contentKinds = response.content.map((part) => part.type).join(",") || "none";
      const providerDetail = response.errorMessage
        ?? response.diagnostics?.map((diagnostic) => diagnostic.error?.message ?? diagnostic.type).join("; ");
      throw new Error(
        `Visual judge did not submit the required structured judgement ` +
        `(stop: ${response.stopReason}; content: ${contentKinds}` +
        `${providerDetail ? `; provider: ${providerDetail.slice(0, 500)}` : ""}).`,
      );
    }
    const judgement = call.arguments as Static<typeof visualJudgementSchema> as V7VisualJudgement;
    if (!isV7VisualJudgement(judgement)) {
      const keys = judgement && typeof judgement === "object" ? Object.keys(judgement).slice(0, 12).join(",") : typeof judgement;
      throw new Error(`Visual judge returned evidence that does not satisfy the Phase 3 judgement schema (keys: ${keys || "none"}). ${schemaIssue(visualJudgementSchema, judgement)}`);
    }
    if (!findingThresholdsSatisfied(judgement)) {
      throw new Error("Visual judge returned failing Phase 3 scores without an actionable finding.");
    }
    const permitted = new Set(candidate.staticAssessment.evidenceNodeIds);
    if (judgement.findings.some((finding) => finding.evidenceNodeIds.some((id) => !permitted.has(id)))) {
      throw new Error("Visual judge targeted nodes outside the declared artistry evidence set.");
    }
    return {
      ...judgement,
      provenance: {
        judgeKind: "model",
        provider: String(model.provider),
        modelId: model.id,
        api: String(model.api),
        rubricVersion: V7_VISUAL_JUDGE_RUBRIC_VERSION,
        promptDigest: visualPromptDigest(),
        judgedAt: new Date(typeof response.timestamp === "number" ? response.timestamp : now()).toISOString(),
      },
    };
  };

  judge.batch = async (inputs: readonly V7VisualJudgementInput[]) => {
    if (inputs.length < 3 || inputs.length > 24 ||
        new Set(inputs.map((input) => input.candidate.candidateId)).size !== inputs.length) {
      throw new Error("Batched visual judging requires 3–24 unique candidate IDs.");
    }
    const { model, apiKey } = resolve();
    const content: Array<TextContent | ImageContent> = [{
      type: "text",
      text: "Judge every labeled candidate independently. Do not transfer a score or finding from one candidate to another.",
    }];
    for (const { candidate, captures, pairwiseArchetypeDistance } of inputs) {
      content.push({
        type: "text",
        text: `CANDIDATE ${candidate.candidateId} BEGIN

Archetype: ${candidate.archetypeId}
Register: ${candidate.registerId ?? "legacy-canonical"}
Signature move: ${candidate.staticAssessment.signatureMoveId}
Permitted evidence node IDs: ${candidate.staticAssessment.evidenceNodeIds.join(", ")}
Verifier rubric:\n${candidate.verifierRubric.map((item, index) => `${index + 1}. ${item}`).join("\n")}
Mechanical minimum pairwise distances: ${JSON.stringify(pairwiseArchetypeDistance)}`,
      });
      for (const capture of captures) {
        content.push({
          type: "text",
          text: `CANDIDATE ${candidate.candidateId} — VIEWPORT ${capture.viewport.id.toUpperCase()} — ${capture.viewport.width}×${capture.viewport.height}`,
        });
        content.push({ type: "image", data: capture.png.toString("base64"), mimeType: "image/png" });
        if (capture.viewport.id === "wide" && capture.fullPagePng) {
          content.push({ type: "text", text: `CANDIDATE ${candidate.candidateId} — WIDE FULL-PAGE AUDIT` });
          content.push({ type: "image", data: capture.fullPagePng.toString("base64"), mimeType: "image/png" });
          for (const evidence of capture.evidenceNodes ?? []) {
            content.push({ type: "text", text: `CANDIDATE ${candidate.candidateId} — WIDE EVIDENCE CROP — node ${evidence.nodeId}` });
            content.push({ type: "image", data: evidence.png.toString("base64"), mimeType: "image/png" });
          }
        }
      }
      content.push({ type: "text", text: `CANDIDATE ${candidate.candidateId} END` });
    }

    const forced = toolChoice(model, visualBatchJudgementTool.name);
    const submit = async (repairInstruction?: string): Promise<AssistantMessage> => {
      deps.meter?.assertCanStartCall();
      const response = await complete(
        model,
        {
          systemPrompt: systemPrompt(true),
          messages: [{
            role: "user",
            timestamp: now(),
            content: repairInstruction
              ? [...content, { type: "text", text: repairInstruction }]
              : content,
          }],
          tools: [visualBatchJudgementTool],
        },
        {
          // The old 8k ceiling starved large batches: ~20 judgements with findings need more, and a
          // model that runs out mid-batch omits candidates — which then reads as a contract breach.
          maxTokens: Math.min(16_384, 2_048 * inputs.length),
          temperature: 0,
          ...(model.provider === "xai" && (model.id.startsWith("grok-4.5") || model.id.startsWith("grok-4.3"))
            ? { reasoning: "low" as const, timeoutMs: 3_600_000 }
            : {}),
          ...(apiKey ? { apiKey } : {}),
          ...(forced ? { toolChoice: forced } : {}),
        },
      );
      deps.meter?.recordUsage("visual-judge", model.id, response.usage);
      return response;
    };

    let response = await submit();
    for (let transportRetry = 1;
      transportRetry <= 2 && isRetryableTransportFailure(model, response);
      transportRetry += 1) {
      response = await submit(
        `The provider returned empty transport error ${transportRetry} of 2. Submit the required structured batch now.`,
      );
    }
    let call = response.content.find((part) =>
      part.type === "toolCall" && part.name === visualBatchJudgementTool.name
    );
    if ((model.provider === "deepinfra" || model.provider === "xai") && call?.type === "toolCall" &&
        !Value.Check(visualBatchJudgementSchema, call.arguments)) {
      response = await submit(
        `Your previous tool input was invalid: ${schemaIssue(visualBatchJudgementSchema, call.arguments)} ` +
        "Return the complete batch again with one exact candidate ID and judgement per supplied candidate.",
      );
      call = response.content.find((part) =>
        part.type === "toolCall" && part.name === visualBatchJudgementTool.name
      );
    }
    if (!call || call.type !== "toolCall") {
      const contentKinds = response.content.map((part) => part.type).join(",") || "none";
      throw new Error(
        `Visual judge did not submit the required structured batch (stop: ${response.stopReason}; content: ${contentKinds}).`,
      );
    }
    if (!Value.Check(visualBatchJudgementSchema, call.arguments)) {
      throw new Error(
        `Visual judge returned a batch that does not satisfy the Phase 3 schema. ` +
        schemaIssue(visualBatchJudgementSchema, call.arguments),
      );
    }
    let batch = call.arguments as Static<typeof visualBatchJudgementSchema>;
    const expected = new Map(inputs.map((input) => [input.candidate.candidateId, input.candidate]));
    const violatesMembership = (value: Static<typeof visualBatchJudgementSchema>): boolean =>
      value.judgements.length !== inputs.length ||
      new Set(value.judgements.map((item) => item.candidateId)).size !== value.judgements.length ||
      value.judgements.some((item) => !expected.has(item.candidateId));
    if (violatesMembership(batch)) {
      // One corrective retry, the capability-adapter pattern: weak tool-callers routinely drop or
      // invent ids in large batches. The contract is not weakened — the model is told exactly which
      // clause it broke and must answer it whole.
      response = await submit(
        `Your batch omitted, duplicated, or invented candidate IDs. Return the complete batch again — exactly one judgement for each of: ${[...expected.keys()].join(", ")}.`,
      );
      call = response.content.find((part) => part.type === "toolCall" && part.name === visualBatchJudgementTool.name);
      if (!call || call.type !== "toolCall" || !Value.Check(visualBatchJudgementSchema, call.arguments) ||
          violatesMembership(call.arguments as Static<typeof visualBatchJudgementSchema>)) {
        throw new Error("Visual judge batch must contain every supplied candidate ID exactly once.");
      }
      batch = call.arguments as Static<typeof visualBatchJudgementSchema>;
    }
    const judgedAt = new Date(typeof response.timestamp === "number" ? response.timestamp : now()).toISOString();
    const result = new Map<string, V7VisualJudgement>();
    for (const item of batch.judgements) {
      const { candidateId, ...rawJudgement } = item;
      const judgement = rawJudgement as V7VisualJudgement;
      if (!isV7VisualJudgement(judgement) || !findingThresholdsSatisfied(judgement)) {
        throw new Error(`Visual judge returned invalid or unactionable evidence for batch candidate ${candidateId}.`);
      }
      const candidate = expected.get(candidateId)!;
      const permitted = new Set(candidate.staticAssessment.evidenceNodeIds);
      if (judgement.findings.some((finding) => finding.evidenceNodeIds.some((id) => !permitted.has(id)))) {
        throw new Error(`Visual judge targeted nodes outside the declared artistry evidence set for ${candidateId}.`);
      }
      result.set(candidateId, {
        ...judgement,
        provenance: {
          judgeKind: "model",
          provider: String(model.provider),
          modelId: model.id,
          api: String(model.api),
          rubricVersion: V7_VISUAL_JUDGE_RUBRIC_VERSION,
          promptDigest: visualPromptDigest(true),
          judgedAt,
        },
      });
    }
    return result;
  };

  return judge;
}

export const V7_VISUAL_JUDGEMENT_VIEWPORTS: readonly V7VisualViewportId[] = ["narrow", "medium", "wide"];
