/**
 * Style Dropper — Phase 3
 *
 * Three-layer absorption pipeline:
 *   Layer 1 — CSS token extraction (Dembrandt CLI subprocess)
 *   Layer 2 — Color palette extraction (Color Thief via Python subprocess)
 *   Layer 3 — CSV row matching (keyword overlap, no LLM, no embeddings)
 *
 * The result is a StylePreset that can be stored and re-applied to new generations.
 */
import type { StylePreset } from "../../types.js";
/**
 * Absorbs the visual DNA of a design HTML file into a StylePreset.
 *
 * This is the full three-layer pipeline:
 *   1. Dembrandt → W3C Design Tokens
 *   2. Color Thief (Python) → semantic color swatches
 *   3. CSV keyword overlap → nearest style/color/typography/layout rows
 */
export declare function absorbStylePreset(params: {
    htmlFilePath: string;
    htmlContent: string;
    presetName: string;
    intensity?: StylePreset["intensity"];
}): Promise<StylePreset>;
/**
 * Converts a StylePreset into a variation-vector-compatible prompt constraint string.
 * Injected by the prompt assembler when a stylePreset is present on a GenerationJob.
 */
export declare function stylePresetToPromptConstraints(preset: StylePreset): string;
//# sourceMappingURL=dropper.d.ts.map