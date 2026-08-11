/**
 * CSV Parser — loads bundled data/ CSVs into typed row arrays.
 *
 * Uses PapaParse with header mode. All values remain strings (dynamicTyping: false).
 * Row brand casts happen here — this is the only file allowed to use `as unknown as T`.
 */
import type { ChartRow, ColorRow, GoogleFontRow, IconRow, LandingRow, ProductRow, StyleRow, TypographyRow, UiReasoningRow, UxGuidelinesRow } from "../types.js";
export declare const loadStyles: () => Promise<StyleRow[]>;
export declare const loadColors: () => Promise<ColorRow[]>;
export declare const loadTypography: () => Promise<TypographyRow[]>;
export declare const loadLanding: () => Promise<LandingRow[]>;
export declare const loadProducts: () => Promise<ProductRow[]>;
export declare const loadUiReasoning: () => Promise<UiReasoningRow[]>;
export declare const loadIcons: () => Promise<IconRow[]>;
export declare const loadCharts: () => Promise<ChartRow[]>;
export declare const loadUxGuidelines: () => Promise<UxGuidelinesRow[]>;
export declare const loadGoogleFonts: () => Promise<GoogleFontRow[]>;
/**
 * Loads a stacks CSV and concatenates all rows into a single prompt-ready string.
 * Column headers are included so the LLM understands the guideline categories.
 */
export declare function loadStackGuidelines(stackFile: "html-tailwind" | "react" | "nextjs" | "shadcn"): Promise<string>;
/**
 * Loads app-interface.csv and returns its content as a plain prompt string.
 */
export declare function loadAccessibilityRules(): Promise<string>;
//# sourceMappingURL=csv-parser.d.ts.map