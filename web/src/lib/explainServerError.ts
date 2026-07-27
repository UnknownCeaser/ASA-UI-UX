/**
 * Map raw server error strings to actionable user-facing hints.
 *
 * Ported from panel.ts explainServerError. The raw error is preserved at
 * the end so debugging info isn't lost.
 */

export function explainServerError(raw: unknown): string {
  const text = String((raw as { toString?: () => string })?.toString?.() ?? raw ?? "Unknown error");
  if (/no (style|color|typography|layout) rows/i.test(text)) {
    return `Inspiration search returned zero results. Likely causes: the LLM classifier produced an empty query, data CSVs are missing, or scripts/search.py crashed. Check the asa terminal for upstream errors. (${text})`;
  }
  if (/spawn python3|search\.py exited|unparseable JSON/i.test(text)) {
    return `BM25 search subprocess failed. Verify python3 is on PATH and scripts/search.py runs standalone (cd asa/scripts && python3 search.py "test" --domain typography --json). (${text})`;
  }
  if (/API[_ ]KEY|api key|401|403/i.test(text)) {
    return `LLM API call rejected. Verify the relevant *_API_KEY in asa/.env matches ASA_PROVIDER. (${text})`;
  }
  if (/EADDRINUSE|listen|ECONNREFUSED/i.test(text)) {
    return `Server port conflict or connection refused. Restart npm run dev in asa/. (${text})`;
  }
  return text;
}
