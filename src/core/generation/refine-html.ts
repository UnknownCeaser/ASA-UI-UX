/**
 * HTML refinement — the refine loop that edits the ACTUAL design.
 *
 * Replaces the OpenPencil-tools refine path (see refine.ts, now legacy): the agent gets the design's
 * real HTML in a scratch file and the composer's own read/edit/find_image toolkit (the composeVibe
 * pattern), makes surgical edits, and the result is finalized (safari fallbacks, naked-runtime
 * repair, section ids, slop lint) and handed back to the endpoint for TRUE persistence
 * (overwriteDesignHtml → object storage + a disk file mirror) — so the artboards the user is looking at
 * actually change.
 */

import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { randomUUID } from "node:crypto";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { Agent } from "@earendil-works/pi-agent-core";
import { buildVibeToolkit, VIBE_SCRATCH_FILENAME } from "../agent-toolkit/index.js";
import type { AgentTool } from "@earendil-works/pi-agent-core";
import { getAsaApiKey, getAsaModel } from "./model-config.js";
import { finalizeDesignHtml } from "./css-compat.js";
import { toDesignMd } from "../design-system/index.js";
import type { DesignSystem } from "../design-system/types.js";
import type { JobCostMeter } from "./cost-meter.js";
import type { RefinementTurn } from "../../types.js";
import type { RefinementToolEvent, RefinementToolResultEvent } from "./refine.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_SCRATCH_ROOT = resolve(__dirname, "../../../output/scratch");

/** The element the user clicked on an artboard — scopes the edit. */
export interface RefineHtmlTarget {
  device: string;
  section: number | null;
  tag: string;
  selector: string;
  text: string | null;
}

export interface RefineHtmlOptions {
  designId: string;
  currentHtml: string;
  originalPrompt: string;
  /** The design's resolved system (DB ds → sidecar fallback). Null → the agent infers from CSS vars. */
  ds: DesignSystem | null;
  priorTurns: RefinementTurn[];
  newTurn: string;
  target?: RefineHtmlTarget | null;
  scratchRoot?: string;
  costMeter?: JobCostMeter;
  /** Hard cap on tool calls — a runaway loop aborts and nothing persists. */
  maxToolCalls?: number;
  onToolStart?: (event: RefinementToolEvent) => void;
  onToolEnd?: (event: RefinementToolResultEvent) => void;
  /** Injectable agent runner (tests). Default: a real pi-agent-core Agent on the generation model. */
  runAgent?: RunAgent;
}

export interface RefineHtmlResult {
  /** Finalized HTML — compare to currentHtml to derive htmlUpdated. */
  html: string;
  summary: string;
  toolCalls: { name: string; args: unknown }[];
}

export type RunAgent = (args: {
  systemPrompt: string;
  userTurn: string;
  tools: AgentTool[];
  maxToolCalls: number;
  onToolStart?: (event: RefinementToolEvent) => void;
  onToolEnd?: (event: RefinementToolResultEvent) => void;
  costMeter?: JobCostMeter;
}) => Promise<{ summary: string; toolCalls: { name: string; args: unknown }[] }>;

// ─── Prompt ──────────────────────────────────────────────────────────────────

function renderPriorTurns(turns: RefinementTurn[]): string {
  if (turns.length === 0) return "(first refinement turn)";
  return turns
    .slice(-6)
    .map((t) => `user: ${t.user}\nassistant: ${t.assistantSummary}`)
    .join("\n---\n");
}

function renderTarget(target: RefineHtmlTarget): string {
  return `<target>
The user clicked this element on the ${target.device} artboard — scope your edit to it (or its
section) unless the request clearly says otherwise:
selector: ${target.selector}
${target.section !== null ? `section: data-asa-section="${target.section}"` : "section: (none)"}
element: <${target.tag}>${target.text ? ` with text "${target.text}"` : ""}
If the request is about how it looks on ${target.device}, prefer the matching breakpoint.
</target>

`;
}

/** Exported for tests. */
export function buildRefineSystemPrompt(o: {
  originalPrompt: string;
  ds: DesignSystem | null;
  priorTurns: RefinementTurn[];
  target?: RefineHtmlTarget | null;
}): string {
  return `You are ASA's refinement agent. You edit a finished, self-contained HTML design by reading
and editing its single file (${VIBE_SCRATCH_FILENAME}) with the tools provided. Make SURGICAL edits —
never rewrite the whole document for a local change.

<design_brief>
${o.originalPrompt}
</design_brief>

<design_system>
${o.ds ? toDesignMd(o.ds) : "(unknown — infer the tokens from the CSS custom properties (--asa-*) already in the file and stay consistent with them)"}
</design_system>

<prior_turns>
${renderPriorTurns(o.priorTurns)}
</prior_turns>

${o.target ? renderTarget(o.target) : ""}<rules>
- The page must remain ONE self-contained HTML document.
- Preserve existing data-asa-section attributes. If you ADD a structural region (<section>/<header>/
  <footer>/<main>/<article>), do not worry about stamping it — the finalize pass numbers it.
- NEVER edit, move, split or duplicate the injected runtime <script> near </body> (scroll-reveal
  observer / cursor / marquee) and never use any part of it as an edit anchor. Add your own scripts
  in separate <script> tags placed before it.
- Respect the design system: for theme-level asks, edit the CSS custom property VALUES (--asa-*)
  rather than hard-coding colours per element.
- The design renders on three artboards: 1440, 834 and 390 px wide. Keep media queries coherent
  across all three.
- For image swaps use find_image; never hand-write placeholder URLs.
- When done, reply with one short sentence per meaningful change. If the request needs no file
  change (a question, or already true), reply in text WITHOUT editing.
</rules>`;
}

// ─── Default agent runner ─────────────────────────────────────────────────────

function toolLabel(toolName: string): string {
  switch (toolName) {
    case "read":
      return "Reading page";
    case "edit":
      return "Editing page";
    case "find_image":
      return "Finding image";
    default:
      return toolName;
  }
}

function summarizeResult(result: unknown, isError: boolean): string {
  if (isError) return "failed";
  const text =
    result && typeof result === "object" && "content" in (result as Record<string, unknown>)
      ? ((result as { content?: { text?: string }[] }).content ?? []).map((c) => c.text ?? "").join(" ")
      : String(result ?? "");
  const line = text.replace(/\s+/g, " ").trim();
  return line.length > 90 ? `${line.slice(0, 89)}…` : line || "done";
}

class ToolBudgetExceeded extends Error {}

const defaultRunAgent: RunAgent = async ({ systemPrompt, userTurn, tools, maxToolCalls, onToolStart, onToolEnd, costMeter }) => {
  const model = getAsaModel("generation");
  const apiKey = getAsaApiKey("generation");
  const toolCalls: { name: string; args: unknown }[] = [];

  const agent = new Agent({
    initialState: { systemPrompt, model, tools: tools as never },
    ...(apiKey ? { getApiKey: () => apiKey } : {}),
  });

  let budgetHit = false;
  agent.subscribe((event) => {
    if (event.type === "tool_execution_start") {
      toolCalls.push({ name: event.toolName, args: event.args });
      onToolStart?.({
        toolCallId: event.toolCallId,
        toolName: event.toolName,
        args: event.args,
        label: toolLabel(event.toolName),
      });
      if (toolCalls.length >= maxToolCalls) {
        budgetHit = true;
        agent.abort();
      }
    } else if (event.type === "tool_execution_end") {
      onToolEnd?.({
        toolCallId: event.toolCallId,
        toolName: event.toolName,
        isError: event.isError,
        summary: summarizeResult(event.result, event.isError),
      });
    }
  });

  try {
    await agent.prompt(userTurn);
  } catch (err) {
    if (budgetHit) throw new ToolBudgetExceeded("refinement exceeded its edit budget — try a narrower request");
    throw err;
  }
  if (budgetHit) throw new ToolBudgetExceeded("refinement exceeded its edit budget — try a narrower request");

  costMeter?.recordMessages("refine", model.id, agent.state.messages);

  const messages = agent.state.messages as unknown as { role: string; content: { type: string; text?: string }[] }[];
  const lastAssistant = [...messages].reverse().find((m) => m.role === "assistant");
  const summary = (lastAssistant?.content ?? [])
    .filter((c) => c.type === "text")
    .map((c) => c.text ?? "")
    .join("")
    .trim();

  return { summary, toolCalls };
};

// ─── The loop ─────────────────────────────────────────────────────────────────

const looksLikeHtml = (s: string): boolean => /<html[\s>]/i.test(s) && /<\/html>/i.test(s);

export async function refineDesignHtml(o: RefineHtmlOptions): Promise<RefineHtmlResult> {
  const scratchRoot = o.scratchRoot ?? DEFAULT_SCRATCH_ROOT;
  const scratchDir = resolve(scratchRoot, `refine-${o.designId}-${randomUUID().slice(0, 8)}`);
  await mkdir(scratchDir, { recursive: true });
  const scratchFile = resolve(scratchDir, VIBE_SCRATCH_FILENAME);

  try {
    await writeFile(scratchFile, o.currentHtml, "utf8");
    const { tools } = buildVibeToolkit(scratchDir);

    const systemPrompt = buildRefineSystemPrompt({
      originalPrompt: o.originalPrompt,
      ds: o.ds,
      priorTurns: o.priorTurns,
      ...(o.target !== undefined ? { target: o.target } : {}),
    });

    const run = o.runAgent ?? defaultRunAgent;
    const { summary, toolCalls } = await run({
      systemPrompt,
      userTurn: o.newTurn,
      tools: tools as never,
      maxToolCalls: o.maxToolCalls ?? 40,
      ...(o.onToolStart ? { onToolStart: o.onToolStart } : {}),
      ...(o.onToolEnd ? { onToolEnd: o.onToolEnd } : {}),
      ...(o.costMeter ? { costMeter: o.costMeter } : {}),
    });

    const raw = await readFile(scratchFile, "utf8");
    if (raw === o.currentHtml) {
      // Text-only turn — nothing changed; the caller derives htmlUpdated=false from equality.
      return { html: o.currentHtml, summary: summary || "No changes were needed.", toolCalls };
    }
    if (!looksLikeHtml(raw)) {
      throw new Error("refinement produced a file that no longer looks like an HTML document — changes discarded");
    }
    return {
      html: finalizeDesignHtml(raw, o.ds ?? undefined),
      summary: summary || "Applied the requested changes.",
      toolCalls,
    };
  } finally {
    await rm(scratchDir, { recursive: true, force: true }).catch(() => {});
  }
}
