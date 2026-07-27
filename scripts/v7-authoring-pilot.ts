import { createHash } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import { getArchetype } from "../src/core/archetypes/index.js";
import { resolveDesignSystem } from "../src/core/design-system/index.js";
import { authorPageDocument } from "../src/core/v7/authoring-session.js";
import { planV7RegisterCalibration } from "../src/core/v7/calibration-runner.js";
import { compilePageDocument } from "../src/core/v7/compiler.js";
import { createFallbackIntentPlan } from "../src/core/v7/intent.js";
import { renderCompiledPage } from "../src/core/v7/renderer-preact.js";

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((item) => item.startsWith(prefix))?.slice(prefix.length);
}

function tool(tools: readonly AgentTool<any>[], name: string): AgentTool<any> {
  const found = tools.find((candidate) => candidate.name === name);
  if (!found) throw new Error(`Authoring pilot could not find tool ${name}.`);
  return found;
}

function accepted(result: unknown, label: string): void {
  const details = (result as { details?: { accepted?: boolean } }).details;
  if (details?.accepted !== true) throw new Error(`${label} was not accepted: ${JSON.stringify(result)}`);
}

function proofPhrase(registerId: string, pageKind: "marketing" | "editorial"): string {
  return pageKind === "marketing"
    ? `Trace North keeps causal evidence visible in the ${registerId} field report`
    : `Common Field follows public evidence through the ${registerId} edition`;
}

const batchId = option("batch") ?? "asa-v7-authoring-pilot-v1";
const outputPath = resolve(option("output") ?? `output/calibration/${batchId}/authoring-pilot-report.json`);
const plan = planV7RegisterCalibration(batchId, 1);
const cells = [];

for (const item of plan) {
  const archetype = getArchetype(item.archetypeId);
  if (!archetype) throw new Error(`Missing archetype ${item.archetypeId}.`);
  const designSystem = resolveDesignSystem(archetype, {
    id: `ds_${item.legacyDesignId}`,
    prompt: item.prompt,
    variantSeed: 0,
  });
  const intent = createFallbackIntentPlan(item.prompt);
  const phrase = proofPhrase(item.registerId, item.pageKind);
  const authored = await authorPageDocument({
    prompt: `${item.prompt}\n\nAuthoring acceptance requirement: include the supplied proof phrase as the primary authored headline.`,
    intent,
    identity: {
      archetypeId: item.archetypeId,
      designSystemId: `ds_${item.legacyDesignId}`,
      version: 1,
    },
    styleIntent: { archetypeId: item.archetypeId, registerId: item.registerId },
    styleSelectionMode: "lock",
    styleSelectionSource: "bias",
    authorshipRequirements: [{
      id: "authored-headline",
      description: "The final primary headline contains the cell-specific proof phrase.",
      evidencePhrases: [phrase],
    }],
  }, {
    // This deterministic fixture exercises the exact durable in-memory tool path without a provider.
    // It proves instrumentation and mutation semantics, not model quality.
    runAgent: async (context) => {
      const committed = await tool(context.tools, "commitStyleChoice").execute("pilot-style", { registerId: item.registerId });
      accepted(committed, `${item.registerId}/${item.pageKind} style commitment`);
      const nodeId = item.pageKind === "marketing" ? "hero_main" : "masthead_main";
      const changed = await tool(context.tools, "setProps").execute("pilot-copy", {
        nodeId,
        props: { headline: `${phrase}.` },
      });
      accepted(changed, `${item.registerId}/${item.pageKind} content mutation`);
      return {
        summary: `Committed ${item.registerId} and authored the required ${item.pageKind} headline.`,
        toolCalls: [
          { name: "commitStyleChoice", args: { registerId: item.registerId } },
          { name: "setProps", args: { nodeId } },
        ],
      };
    },
  });
  const compiled = compilePageDocument(authored.document, { layoutStructure: designSystem.layout });
  if (!compiled.ok || !compiled.page) {
    throw new Error(`${item.registerId}/${item.pageKind} failed compilation: ${compiled.diagnostics.map((diagnostic) => diagnostic.message).join("; ")}`);
  }
  const rendered = renderCompiledPage(compiled.page, designSystem);
  const passed = authored.authorship.classification === "agent-authored" &&
    authored.authorship.promptCoverage.ratio === 1 &&
    authored.authorship.promptCoverage.addedByAuthorIds.includes("authored-headline") &&
    authored.authorship.substantiveAcceptedOperationCount >= 1;
  cells.push({
    caseId: item.caseId,
    archetypeId: item.archetypeId,
    registerId: item.registerId,
    pageKind: item.pageKind,
    passed,
    authorship: authored.authorship,
    compositionFingerprint: compiled.page.distinctiveness.compositionFingerprint,
    htmlDigest: `sha256:${createHash("sha256").update(rendered.html).digest("hex")}`,
  });
}

const passedCells = cells.filter((cell) => cell.passed).length;
const report = {
  schemaVersion: 1,
  batchId,
  createdAt: new Date().toISOString(),
  kind: "provider-free-authorship-instrumentation",
  claimBoundary: "This fixture validates durable in-memory authoring, evidence binding, compilation, and rendering. It is not evidence that a language model will choose or execute useful edits.",
  matrix: "12 registers × 2 page kinds × 1 deterministic fixture author",
  apiCalls: 0,
  requiredCells: 24,
  passedCells,
  decision: cells.length === 24 && passedCells === 24 ? "pass" : "fail",
  cells,
};

await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ outputPath, decision: report.decision, passedCells, requiredCells: 24 }, null, 2));
if (report.decision !== "pass") process.exitCode = 1;
