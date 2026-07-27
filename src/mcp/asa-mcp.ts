/**
 * V6 — ASA as an MCP server. Exposes ASA's deterministic design-system layer + a bench engine so ANY coding
 * agent (Claude Code / Cursor / …) can drive them by name — Open Design's "usable headless inside any agent
 * CLI" parity, pointed outward. Uses the low-level Server + request handlers so the existing TypeBox/JSON
 * schemas pass straight through as MCP inputSchemas. Transport = stdio (how the agent CLIs connect).
 *
 * The tool LOGIC lives in pure helpers (testable without a transport); the MCP handlers are thin adapters.
 */

import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import {
  ListToolsRequestSchema,
  CallToolRequestSchema,
  ListResourcesRequestSchema,
  ReadResourceRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { createCanvas } from "@napi-rs/canvas";
import { ARCHETYPES, getArchetype, getArchetypeBody } from "../core/archetypes/index.js";
import { resolveDesignSystem } from "../core/design-system/resolve.js";
import { toDtcg, toDesignMd } from "../core/design-system/index.js";
import { renderAsciiArt, type AsciiArtSelector } from "../core/bench/ascii-art.js";
import type { DesignSystem } from "../core/design-system/types.js";

// ─── Pure tool logic (transport-agnostic, unit-testable) ───────────────────────

export function listIdentities(): Array<{ id: string; name: string; description: string }> {
  return ARCHETYPES.map((a) => ({ id: a.id, name: a.name, description: a.description }));
}

/** Resolve an identity to its ownable file forms (deterministic; no LLM). Throws on an unknown id. */
export function resolveIdentityFile(archetypeId: string, prompt?: string): { dtcg: unknown; designMd: string } {
  const archetype = getArchetype(archetypeId);
  if (!archetype) throw new Error(`unknown identity "${archetypeId}"`);
  const ds = resolveDesignSystem(archetype, { id: `mcp-${archetypeId}`, ...(prompt ? { prompt } : {}) });
  return { dtcg: toDtcg(ds), designMd: toDesignMd(ds) };
}

/** A decodable, on-brand monogram source for the ascii engine (self-contained — no image provider needed). */
function monogramBytes(ds: DesignSystem): Buffer {
  const c = createCanvas(400, 300);
  const x = c.getContext("2d");
  x.fillStyle = ds.tokens.color.bg.hex;
  x.fillRect(0, 0, 400, 300);
  x.fillStyle = ds.tokens.color.accent.hex;
  x.font = "bold 200px sans-serif";
  x.textAlign = "center";
  x.textBaseline = "middle";
  x.fillText((ds.meta.name[0] ?? "A").toUpperCase(), 200, 150);
  return c.encodeSync("png");
}

/** Render bespoke IMAGE→ASCII art in a chosen identity's palette (the deterministic bench engine). */
export async function renderAsciiInIdentity(args: {
  archetypeId?: string;
  cols?: number;
  style?: AsciiArtSelector;
  color?: "source" | "quantize" | "gradient";
}): Promise<string> {
  const archetype = getArchetype(args.archetypeId ?? "swiss-modernist") ?? ARCHETYPES[0]!;
  const ds = resolveDesignSystem(archetype, { id: "mcp-ascii" });
  const c = ds.tokens.color;
  const { fragment } = await renderAsciiArt(monogramBytes(ds), {
    id: "mcp",
    cols: args.cols ?? 80,
    palette: [c.accent.hex, c.fg.hex, c.muted.hex, c.surface.hex],
    background: c.bg.hex,
    color: args.color ?? "quantize",
    selector: args.style ?? "luminance",
    label: `${ds.meta.name} ascii art`,
  });
  return fragment;
}

// ─── MCP tool definitions (name → JSON inputSchema + handler) ───────────────────

const TOOLS = [
  {
    name: "asa_list_identities",
    description: "List ASA's aesthetic identities (id, name, description) — the design directions you can resolve.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    run: async () => JSON.stringify(listIdentities(), null, 2),
  },
  {
    name: "asa_resolve_identity",
    description:
      "Resolve an ASA identity to its ownable design-system files: a DTCG token document + a human DESIGN.md. Deterministic — same id+prompt → same system.",
    inputSchema: {
      type: "object",
      properties: {
        archetypeId: { type: "string", description: "An identity id from asa_list_identities." },
        prompt: { type: "string", description: "Optional brief recorded into the identity." },
      },
      required: ["archetypeId"],
      additionalProperties: false,
    },
    run: async (a: { archetypeId: string; prompt?: string }) => {
      const { dtcg, designMd } = resolveIdentityFile(a.archetypeId, a.prompt);
      return `# DESIGN.md\n\n${designMd}\n\n# tokens (DTCG)\n\n\`\`\`json\n${JSON.stringify(dtcg, null, 2)}\n\`\`\``;
    },
  },
  {
    name: "asa_render_ascii_art",
    description:
      "Render bespoke image→ASCII art in an ASA identity's palette using the deterministic bench engine. Returns an editable coloured <pre> fragment.",
    inputSchema: {
      type: "object",
      properties: {
        archetypeId: { type: "string", description: "Identity id (default swiss-modernist)." },
        cols: { type: "number", description: "Character columns (24-200, default 80)." },
        style: { type: "string", enum: ["luminance", "edge", "dog", "dither", "halftone", "contour", "crosshatch"], description: "Glyph strategy." },
        color: { type: "string", enum: ["source", "quantize", "gradient"], description: "Colouring (default quantize)." },
      },
      additionalProperties: false,
    },
    run: async (a: { archetypeId?: string; cols?: number; style?: AsciiArtSelector; color?: "source" | "quantize" | "gradient" }) =>
      renderAsciiInIdentity(a),
  },
] as const;

/** Build the ASA MCP server (tools + identity resources). Connect it to a transport to serve. */
export function createAsaMcpServer(): Server {
  const server = new Server(
    { name: "asa", version: "6.0.0" },
    { capabilities: { tools: {}, resources: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: TOOLS.map((t) => ({ name: t.name, description: t.description, inputSchema: t.inputSchema })),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (req) => {
    const tool = TOOLS.find((t) => t.name === req.params.name);
    if (!tool) return { content: [{ type: "text", text: `unknown tool ${req.params.name}` }], isError: true };
    try {
      const text = await tool.run((req.params.arguments ?? {}) as never);
      return { content: [{ type: "text", text }] };
    } catch (e) {
      return { content: [{ type: "text", text: e instanceof Error ? e.message : String(e) }], isError: true };
    }
  });

  // Identities (resolved DTCG token docs) + archetypes (the house-style SKILL FILES: machine axes
  // + prose dossier) as resources — an agent can read either by uri.
  server.setRequestHandler(ListResourcesRequestSchema, async () => ({
    resources: [
      ...ARCHETYPES.map((a) => ({
        uri: `asa://identity/${a.id}`,
        name: a.name,
        description: a.description,
        mimeType: "application/json",
      })),
      ...ARCHETYPES.map((a) => ({
        uri: `asa://archetype/${a.id}`,
        name: `${a.name} — house style`,
        description: `The ${a.name} archetype as a skill file: machine axes + the prose dossier.`,
        mimeType: "text/markdown",
      })),
    ],
  }));
  server.setRequestHandler(ReadResourceRequestSchema, async (req) => {
    if (req.params.uri.startsWith("asa://archetype/")) {
      const id = req.params.uri.replace("asa://archetype/", "");
      const a = getArchetype(id);
      if (!a) throw new Error(`unknown archetype "${id}"`);
      const body = getArchetypeBody(id);
      const md = [
        "---",
        `id: ${a.id}`,
        `name: ${a.name}`,
        `description: ${a.description}`,
        `colorMood: ${a.colorMood}`,
        `typographyStance: ${a.typographyStance}`,
        `layoutStance: ${a.layoutStance}`,
        ...(a.permissions.length ? [`permissions: [${a.permissions.join(", ")}]`] : []),
        "---",
        "",
        body ?? `*(no dossier — the terse techniques list is all this archetype carries)*\n\n${a.techniques.map((t) => `- ${t}`).join("\n")}`,
      ].join("\n");
      return { contents: [{ uri: req.params.uri, mimeType: "text/markdown", text: md }] };
    }
    const id = req.params.uri.replace("asa://identity/", "");
    const { dtcg } = resolveIdentityFile(id);
    return { contents: [{ uri: req.params.uri, mimeType: "application/json", text: JSON.stringify(dtcg, null, 2) }] };
  });

  return server;
}

/** Stdio entry — run `node --import tsx src/mcp/asa-mcp.ts` and point a coding-agent CLI at it. */
export async function runStdio(): Promise<void> {
  const server = createAsaMcpServer();
  await server.connect(new StdioServerTransport());
}
