/**
 * ASA V5 — the template FAMILY + deterministic selection + zero-LLM content derivation.
 *
 * Two hand-authored skeletons for v0 (an editorial centre-column and a split showcase). Both are
 * authored entirely against `var(--asa-*)` tokens, so `render(ds, …)` re-themes for free. `pickTemplate`
 * rotates within the stance's family by a variant index — the same "don't hand everyone the identical
 * one" discipline as the palette families.
 */
import type { LayoutStance } from "../archetypes/types.js";
import type { LayoutStructure } from "../design-system/types.js";
import type { Template } from "./types.js";
/** HTML-escape untrusted text (content may originate from a user prompt). */
export declare function esc(s: string): string;
export declare const TEMPLATES: readonly Template[];
export declare const getTemplate: (id: string) => Template | undefined;
/**
 * Pick a template deterministically for a layout stance. Rotates within the stance's fitting family by
 * `variant` (like paletteVariant) so repeated renders of the same stance don't all land on one skeleton.
 * When the resolved layout grammar is supplied, its `density` biases the pick — so two takes of one
 * stance that resolved different densities render different skeletons. Falls back to the whole set when
 * no skeleton declares the stance.
 */
export declare function pickTemplate(stance: LayoutStance, variant?: number, structure?: LayoutStructure): Template;
//# sourceMappingURL=registry.d.ts.map