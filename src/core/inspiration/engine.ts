/**
 * Inspiration Engine — thin TypeScript wrapper around scripts/search.py (BM25).
 *
 * All search calls go through runSearch(), which spawns the Python subprocess.
 * The script is self-contained: no external Python path, no pip editable installs.
 * ASA calls ./scripts/search.py directly from the project root.
 */

import { spawn } from "node:child_process";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import type {
  ChartRow,
  ColorRow,
  GoogleFontRow,
  IconRow,
  InspirationContext,
  LandingRow,
  ProductContext,
  StyleRow,
  TypographyRow,
  UxGuidelinesRow,
} from "../../types.js";
import {
  loadAccessibilityRules,
  loadStackGuidelines,
} from "../csv-parser.js";
import { classifyWithLLM } from "../variation/llm-classifier.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const SCRIPTS_DIR = resolve(__dirname, "../../../scripts");
const SEARCH_SCRIPT = resolve(SCRIPTS_DIR, "search.py");

// ─── Search domains understood by scripts/search.py ─────────────────────────

// Domains confirmed from core.py CSV_CONFIG keys
type SearchDomain =
  | "style"
  | "color"
  | "typography"
  | "landing"
  | "product"
  | "ux"
  | "google-fonts"
  | "icons"
  | "chart";

// ─── Raw subprocess call ──────────────────────────────────────────────────────

interface SearchResponse {
  domain: string;
  query: string;
  file: string;
  count: number;
  results: Record<string, string>[];
}

async function runSearch(
  query: string,
  domain: SearchDomain,
  maxResults = 5
): Promise<Record<string, string>[]> {
  return new Promise((resolve, reject) => {
    // --json flag required: without it search.py outputs formatted markdown, not JSON
    const args = [
      SEARCH_SCRIPT,
      query,
      "--domain",
      domain,
      "--max-results",
      String(maxResults),
      "--json",
    ];

    const proc = spawn("python3", args, {
      cwd: SCRIPTS_DIR,
      env: { ...process.env, PYTHONIOENCODING: "utf-8" },
    });

    let stdout = "";
    let stderr = "";

    proc.stdout.on("data", (d: Buffer) => (stdout += d.toString("utf8")));
    proc.stderr.on("data", (d: Buffer) => (stderr += d.toString("utf8")));

    // ENOENT (python3 missing), EACCES, etc. surface here, not via 'close'.
    proc.on("error", (err) => {
      reject(new Error(`Failed to spawn python3 for domain=${domain}: ${err.message}`));
    });

    proc.on("close", (code) => {
      if (code !== 0) {
        reject(
          new Error(
            `search.py exited ${code} for query="${query}" domain=${domain}\nstderr: ${stderr}`
          )
        );
        return;
      }
      try {
        const parsed = JSON.parse(stdout) as SearchResponse;
        resolve(parsed.results ?? []);
      } catch (parseErr) {
        // Don't swallow — empty/garbage stdout from search.py was the silent
        // failure that masked the real cause as "no typography rows".
        reject(
          new Error(
            `search.py returned unparseable JSON for query="${query}" domain=${domain}: ${(parseErr as Error).message}\nstdout: ${stdout.slice(0, 500)}\nstderr: ${stderr.slice(0, 500)}`
          )
        );
      }
    });
  });
}

// ─── Typed domain searches ────────────────────────────────────────────────────

export const searchStyles = (query: string, n = 12) =>
  runSearch(query, "style", n) as Promise<StyleRow[]>;

export const searchColors = (query: string, n = 5) =>
  runSearch(query, "color", n) as Promise<ColorRow[]>;

export const searchTypography = (query: string, n = 5) =>
  runSearch(query, "typography", n) as Promise<TypographyRow[]>;

export const searchLanding = (query: string, n = 10) =>
  runSearch(query, "landing", n) as Promise<LandingRow[]>;

export const searchIcons = (query: string, n = 3) =>
  runSearch(query, "icons", n) as Promise<IconRow[]>;

export const searchCharts = (query: string, n = 3) =>
  runSearch(query, "chart", n) as Promise<ChartRow[]>;

export const searchUxGuidelines = (query: string, n = 5) =>
  runSearch(query, "ux", n) as Promise<UxGuidelinesRow[]>;

// Domain is "google-fonts" — confirmed in core.py CSV_CONFIG
export const searchGoogleFonts = (query: string, n = 3) =>
  runSearch(query, "google-fonts", n) as Promise<GoogleFontRow[]>;

// ─── Dashboard detection ──────────────────────────────────────────────────────

const DASHBOARD_KEYWORDS = [
  "dashboard",
  "analytics",
  "reporting",
  "metrics",
  "monitoring",
  "admin panel",
  "control panel",
  "data visualization",
];

function isDashboard(prompt: string): boolean {
  const lower = prompt.toLowerCase();
  return DASHBOARD_KEYWORDS.some((kw) => lower.includes(kw));
}

// ─── Main inspiration build ───────────────────────────────────────────────────

/**
 * Builds the full InspirationContext for a generation batch.
 *
 * Step 2 of the data flow: uses productContext (from Step 1) as seed queries,
 * then fans out into parallel BM25 searches across domain CSVs.
 * Stack guidelines and accessibility rules are loaded from disk (no search needed).
 */
export async function buildInspirationContext(
  prompt: string,
  productCtx: ProductContext
): Promise<InspirationContext> {
  // Try LLM classification first — generates domain-specific BM25 queries.
  // Falls back to product CSV columns if Haiku is unavailable.
  const llm = await classifyWithLLM(prompt);

  // `||` (not `??`) so empty-string LLM outputs fall through to the next source.
  const styleQuery   = llm?.searchQueries.style      || productCtx.productRow["Primary Style Recommendation"] || prompt;
  const colorQuery   = llm?.searchQueries.color      || productCtx.productRow["Color Palette Focus"] || prompt;
  const fontQuery    = llm?.searchQueries.typography || prompt;
  const layoutQuery  = llm?.searchQueries.landing    || productCtx.productRow["Landing Page Pattern"] || prompt;
  const uxQuery      = llm?.searchQueries.ux         || prompt;
  const iconsQuery   = llm?.searchQueries.icons      || prompt;
  const gFontsQuery  = llm?.searchQueries.googleFonts || prompt;

  if (llm) {
    console.log(`[asa] LLM classifier: ${llm.productType} (${llm.platform}) — ux query: "${uxQuery}"`);
  } else {
    console.log("[asa] LLM classifier unavailable — using CSV keyword fallback");
  }

  // Parallel searches using domain-specific queries
  const [
    styleRows,
    colorRows,
    fontRows,
    layoutRows,
    uxRows,
    googleFontRows,
    iconRows,
    chartRows,
    stackGuidelines,
    accessibilityRules,
  ] = await Promise.all([
    searchStyles(styleQuery),
    searchColors(colorQuery),
    searchTypography(fontQuery),
    searchLanding(layoutQuery),
    searchUxGuidelines(uxQuery),
    searchGoogleFonts(gFontsQuery),
    searchIcons(iconsQuery),
    isDashboard(prompt) ? searchCharts(prompt) : Promise.resolve([]),
    loadStackGuidelines("html-tailwind"),
    loadAccessibilityRules(),
  ]);

  return {
    styleRows,
    colorRows,
    fontRows,
    layoutRows,
    uxRows,
    googleFontRows,
    iconRows,
    chartRows,
    stackGuidelines,
    accessibilityRules,
  };
}
