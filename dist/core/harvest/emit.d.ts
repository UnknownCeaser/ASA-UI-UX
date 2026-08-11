/**
 * Harvest emitter — re-render a harvested template as a standalone page under ANY identity and (optionally)
 * a reordered section layout. Pure + deterministic + $0: re-theming is free because the harvested css +
 * section html reference `var(--asa-*)`; the fresh identity's vars in :root drive the new look. Re-layout
 * (V1) reorders the sections by role; slotting them into a shell frame is the next slice.
 */
import type { DesignSystem } from "../design-system/types.js";
import type { HarvestedTemplate, SectionRole, HarvestedComponent } from "./types.js";
export interface EmitOptions {
    /** Reorder the sections so their roles follow this order (unknown roles sink to the end, source order
     *  preserved among equals). Omit to keep the harvested source order. */
    roleOrder?: SectionRole[];
    /** Explicit reorder by section INDEX (precedence over roleOrder) — needed when roles repeat (two
     *  "content" sections) and to rotate individual sections. Unlisted sections append in source order. */
    sectionOrder?: number[];
}
/** Re-emit a harvested template under `ds` (re-theme) with an optional reorder (re-layout). */
export declare function emitHarvested(template: HarvestedTemplate, ds: DesignSystem, opts?: EmitOptions): string;
/** Re-emit a single harvested component in a minimal, centered harness under `ds` (re-themed). */
export declare function emitComponent(c: HarvestedComponent, ds: DesignSystem): string;
//# sourceMappingURL=emit.d.ts.map