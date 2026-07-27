/**
 * CSV Parser — loads bundled data/ CSVs into typed row arrays.
 *
 * Uses PapaParse with header mode. All values remain strings (dynamicTyping: false).
 * Row brand casts happen here — this is the only file allowed to use `as unknown as T`.
 */

import { createReadStream } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import Papa from "papaparse";
import type {
  ChartRow,
  ColorRow,
  GoogleFontRow,
  IconRow,
  LandingRow,
  ProductRow,
  StyleRow,
  TypographyRow,
  UiReasoningRow,
  UxGuidelinesRow,
} from "../types.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DATA_DIR = resolve(__dirname, "../../data");

// ─── Core parser ──────────────────────────────────────────────────────────────

function parseCsv<T>(filePath: string): Promise<T[]> {
  return new Promise((res, rej) => {
    const results: T[] = [];
    const stream = createReadStream(filePath, { encoding: "utf8" });

    Papa.parse(stream as unknown as File, {
      header: true,
      skipEmptyLines: true,
      dynamicTyping: false,
      step: (row: Papa.ParseStepResult<Record<string, string>>) => {
        if (row.errors.length === 0) {
          results.push(row.data as unknown as T);
        }
      },
      complete: () => res(results),
      error: (err: Error) => rej(err),
    });
  });
}

// ─── Typed loaders ────────────────────────────────────────────────────────────

export const loadStyles = () =>
  parseCsv<StyleRow>(resolve(DATA_DIR, "styles.csv"));

export const loadColors = () =>
  parseCsv<ColorRow>(resolve(DATA_DIR, "colors.csv"));

export const loadTypography = () =>
  parseCsv<TypographyRow>(resolve(DATA_DIR, "typography.csv"));

export const loadLanding = () =>
  parseCsv<LandingRow>(resolve(DATA_DIR, "landing.csv"));

export const loadProducts = () =>
  parseCsv<ProductRow>(resolve(DATA_DIR, "products.csv"));

export const loadUiReasoning = () =>
  parseCsv<UiReasoningRow>(resolve(DATA_DIR, "ui-reasoning.csv"));

export const loadIcons = () =>
  parseCsv<IconRow>(resolve(DATA_DIR, "icons.csv"));

export const loadCharts = () =>
  parseCsv<ChartRow>(resolve(DATA_DIR, "charts.csv"));

export const loadUxGuidelines = () =>
  parseCsv<UxGuidelinesRow>(resolve(DATA_DIR, "ux-guidelines.csv"));

export const loadGoogleFonts = () =>
  parseCsv<GoogleFontRow>(resolve(DATA_DIR, "google-fonts.csv"));

// ─── Stack guidelines (plain text concatenation) ──────────────────────────────

/**
 * Loads a stacks CSV and concatenates all rows into a single prompt-ready string.
 * Column headers are included so the LLM understands the guideline categories.
 */
export async function loadStackGuidelines(stackFile: "html-tailwind" | "react" | "nextjs" | "shadcn"): Promise<string> {
  const rows = await parseCsv<Record<string, string>>(
    resolve(DATA_DIR, `stacks/${stackFile}.csv`)
  );
  return rows
    .map((row) =>
      Object.entries(row)
        .filter(([, v]) => v.trim() !== "")
        .map(([k, v]) => `${k}: ${v}`)
        .join("\n")
    )
    .join("\n\n---\n\n");
}

/**
 * Loads app-interface.csv and returns its content as a plain prompt string.
 */
export async function loadAccessibilityRules(): Promise<string> {
  const rows = await parseCsv<Record<string, string>>(
    resolve(DATA_DIR, "app-interface.csv")
  );
  return rows
    .map((row) =>
      Object.entries(row)
        .filter(([, v]) => v.trim() !== "")
        .map(([k, v]) => `${k}: ${v}`)
        .join("\n")
    )
    .join("\n\n---\n\n");
}
