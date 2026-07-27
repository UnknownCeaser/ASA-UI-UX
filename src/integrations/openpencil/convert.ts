/**
 * Vibe → OpenPencil JSX conversion.
 *
 * v4.0 scope (intentionally minimal):
 *   The `render` MCP tool expects OpenPencil's component shorthand JSX —
 *   `<Frame w={…} flex="col" gap={…} bg="#…">…</Frame>` — not raw HTML.
 *   Building a full HTML/CSS-to-JSX transform is the job of Phase I's
 *   refinement Agent (which has an LLM and OpenPencil's CODEGEN_PROMPT to
 *   work with). For Phase K we ship a structural placeholder so the
 *   ASA → OpenPencil pipeline is wired end-to-end and Phase H has something
 *   to mount; the placeholder is replaced live during refinement.
 *
 * The placeholder renders:
 *   - One Frame the size of a desktop preview (1440×960) tagged with the
 *     archetype name and prompt
 *   - One Text node with the prompt itself
 *   - Primitive-using vibes (pretext, three.js, remotion) emit a hint Text
 *     so the user knows the runtime effect won't render in OpenPencil's
 *     Skia canvas — that's a v4.1 "flatten to static" target.
 */

import type { Archetype } from "../../core/archetypes/types.js";

const FRAME_WIDTH = 1440;
const FRAME_HEIGHT = 960;

// JSX prop values are attribute-coerced to strings in some renderers — escape
// only what would break out of an attribute or text node.
function escape(value: string | undefined): string {
  if (!value) return "";
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export interface VibeConversionInput {
  archetype: Archetype;
  prompt: string;
  /** When set, surfaces "this archetype uses <primitive> at runtime" hint. */
  primitiveBundle?: string;
  /** Optional fit-reasoning shown as a sub-label. */
  fitReasoning?: string;
}

/**
 * Builds the JSX string fed to OpenPencil's `render` tool.
 *
 * The JSX subset matches OpenPencil's shorthand — see CODEGEN_PROMPT or
 * `tools/create.ts:render` in the OpenPencil source. Props use the `prop={value}`
 * form the JSX preprocessor (`buildComponent`) understands.
 */
export function vibeToOpenPencilJsx(input: VibeConversionInput): string {
  const { archetype, prompt, primitiveBundle, fitReasoning } = input;
  const primitiveHint = primitiveBundle
    ? `Runtime primitive: ${primitiveBundle} — effect renders in HTML, not in OpenPencil's static canvas (v4.1 flatten target).`
    : null;

  const lines: string[] = [];
  lines.push(
    `<Frame name="${escape(archetype.name)} — ASA vibe" w={${FRAME_WIDTH}} h={${FRAME_HEIGHT}} flex="col" gap={32} p={64} bg="#0f0f10">`,
  );
  lines.push(
    `  <Text size={14} weight="medium" color="#a1a1aa">${escape(archetype.name.toUpperCase())}</Text>`,
  );
  lines.push(
    `  <Text size={56} weight="bold" color="#fafafa">${escape(prompt)}</Text>`,
  );
  if (fitReasoning) {
    lines.push(
      `  <Text size={16} color="#a1a1aa">${escape(fitReasoning)}</Text>`,
    );
  }
  if (primitiveHint) {
    lines.push(
      `  <Frame name="primitive-hint" flex="row" gap={8} p={16} bg="#1f1f23" rounded={12}>`,
    );
    lines.push(
      `    <Text size={13} color="#fbbf24">${escape(primitiveHint)}</Text>`,
    );
    lines.push(`  </Frame>`);
  }
  lines.push(
    `  <Text size={13} color="#71717a">Refinement (Phase I) replaces this placeholder with the full converted layout.</Text>`,
  );
  lines.push(`</Frame>`);

  return lines.join("\n");
}
