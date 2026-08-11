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
import { loadAccessibilityRules, loadStackGuidelines, } from "../csv-parser.js";
import { classifyWithLLM } from "../variation/llm-classifier.js";
const __dirname = dirname(fileURLToPath(import.meta.url));
const SCRIPTS_DIR = resolve(__dirname, "../../../scripts");
const SEARCH_SCRIPT = resolve(SCRIPTS_DIR, "search.py");
async function runSearch(query, domain, maxResults = 5) {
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
        proc.stdout.on("data", (d) => (stdout += d.toString("utf8")));
        proc.stderr.on("data", (d) => (stderr += d.toString("utf8")));
        // ENOENT (python3 missing), EACCES, etc. surface here, not via 'close'.
        proc.on("error", (err) => {
            reject(new Error(`Failed to spawn python3 for domain=${domain}: ${err.message}`));
        });
        proc.on("close", (code) => {
            if (code !== 0) {
                reject(new Error(`search.py exited ${code} for query="${query}" domain=${domain}\nstderr: ${stderr}`));
                return;
            }
            try {
                const parsed = JSON.parse(stdout);
                resolve(parsed.results ?? []);
            }
            catch (parseErr) {
                // Don't swallow — empty/garbage stdout from search.py was the silent
                // failure that masked the real cause as "no typography rows".
                reject(new Error(`search.py returned unparseable JSON for query="${query}" domain=${domain}: ${parseErr.message}\nstdout: ${stdout.slice(0, 500)}\nstderr: ${stderr.slice(0, 500)}`));
            }
        });
    });
}
// ─── Typed domain searches ────────────────────────────────────────────────────
export const searchStyles = (query, n = 12) => runSearch(query, "style", n);
export const searchColors = (query, n = 5) => runSearch(query, "color", n);
export const searchTypography = (query, n = 5) => runSearch(query, "typography", n);
export const searchLanding = (query, n = 10) => runSearch(query, "landing", n);
export const searchIcons = (query, n = 3) => runSearch(query, "icons", n);
export const searchCharts = (query, n = 3) => runSearch(query, "chart", n);
export const searchUxGuidelines = (query, n = 5) => runSearch(query, "ux", n);
// Domain is "google-fonts" — confirmed in core.py CSV_CONFIG
export const searchGoogleFonts = (query, n = 3) => runSearch(query, "google-fonts", n);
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
function isDashboard(prompt) {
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
export async function buildInspirationContext(prompt, productCtx) {
    // Try LLM classification first — generates domain-specific BM25 queries.
    // Falls back to product CSV columns if Haiku is unavailable.
    const llm = await classifyWithLLM(prompt);
    // `||` (not `??`) so empty-string LLM outputs fall through to the next source.
    const styleQuery = llm?.searchQueries.style || productCtx.productRow["Primary Style Recommendation"] || prompt;
    const colorQuery = llm?.searchQueries.color || productCtx.productRow["Color Palette Focus"] || prompt;
    const fontQuery = llm?.searchQueries.typography || prompt;
    const layoutQuery = llm?.searchQueries.landing || productCtx.productRow["Landing Page Pattern"] || prompt;
    const uxQuery = llm?.searchQueries.ux || prompt;
    const iconsQuery = llm?.searchQueries.icons || prompt;
    const gFontsQuery = llm?.searchQueries.googleFonts || prompt;
    if (llm) {
        console.log(`[asa] LLM classifier: ${llm.productType} (${llm.platform}) — ux query: "${uxQuery}"`);
    }
    else {
        console.log("[asa] LLM classifier unavailable — using CSV keyword fallback");
    }
    // Parallel searches using domain-specific queries
    const [styleRows, colorRows, fontRows, layoutRows, uxRows, googleFontRows, iconRows, chartRows, stackGuidelines, accessibilityRules,] = await Promise.all([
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
//# sourceMappingURL=engine.js.map