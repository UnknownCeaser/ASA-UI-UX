/**
 * Inspiration Engine — thin TypeScript wrapper around scripts/search.py (BM25).
 *
 * All search calls go through runSearch(), which spawns the Python subprocess.
 * The script is self-contained: no external Python path, no pip editable installs.
 * ASA calls ./scripts/search.py directly from the project root.
 */
import type { ChartRow, ColorRow, GoogleFontRow, IconRow, InspirationContext, LandingRow, ProductContext, StyleRow, TypographyRow, UxGuidelinesRow } from "../../types.js";
export declare const searchStyles: (query: string, n?: number) => Promise<StyleRow[]>;
export declare const searchColors: (query: string, n?: number) => Promise<ColorRow[]>;
export declare const searchTypography: (query: string, n?: number) => Promise<TypographyRow[]>;
export declare const searchLanding: (query: string, n?: number) => Promise<LandingRow[]>;
export declare const searchIcons: (query: string, n?: number) => Promise<IconRow[]>;
export declare const searchCharts: (query: string, n?: number) => Promise<ChartRow[]>;
export declare const searchUxGuidelines: (query: string, n?: number) => Promise<UxGuidelinesRow[]>;
export declare const searchGoogleFonts: (query: string, n?: number) => Promise<GoogleFontRow[]>;
/**
 * Builds the full InspirationContext for a generation batch.
 *
 * Step 2 of the data flow: uses productContext (from Step 1) as seed queries,
 * then fans out into parallel BM25 searches across domain CSVs.
 * Stack guidelines and accessibility rules are loaded from disk (no search needed).
 */
export declare function buildInspirationContext(prompt: string, productCtx: ProductContext): Promise<InspirationContext>;
//# sourceMappingURL=engine.d.ts.map