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
export declare function vibeToOpenPencilJsx(input: VibeConversionInput): string;
//# sourceMappingURL=convert.d.ts.map