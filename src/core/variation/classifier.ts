/**
 * Product Classifier — Step 1 of the data flow.
 *
 * Matches a prompt against data/products.csv and data/ui-reasoning.csv
 * using keyword overlap (no BM25 subprocess — fast sync operation on small tables).
 */

import type { ProductContext, ProductRow, UiReasoningRow } from "../../types.js";
import { loadProducts, loadUiReasoning } from "../csv-parser.js";

// ─── Simple keyword scorer ────────────────────────────────────────────────────

function scoreRow(prompt: string, keywords: string): number {
  const promptWords = new Set(
    prompt.toLowerCase().match(/\b\w+\b/g) ?? []
  );
  const kwWords = keywords.toLowerCase().match(/\b\w+\b/g) ?? [];
  return kwWords.filter((kw) => promptWords.has(kw)).length;
}

// ─── Classifier ───────────────────────────────────────────────────────────────

/**
 * Finds the best-matching product row for the given prompt.
 * Falls back to the first row (SaaS General) if no match is found.
 */
export async function classifyProduct(prompt: string): Promise<ProductContext> {
  const [products, reasoningRows] = await Promise.all([
    loadProducts(),
    loadUiReasoning(),
  ]);

  // Score each product row by keyword overlap with the prompt
  let bestProduct: ProductRow = products[0]!;
  let bestScore = -1;

  for (const row of products) {
    const score = scoreRow(prompt, row["Keywords"] ?? "");
    if (score > bestScore) {
      bestScore = score;
      bestProduct = row;
    }
  }

  // Find matching ui-reasoning row by UI_Category ≈ Product Type
  const productType = bestProduct["Product Type"] ?? "";
  const reasoningRow: UiReasoningRow | null =
    reasoningRows.find(
      (r) =>
        r["UI_Category"]?.toLowerCase().includes(productType.toLowerCase()) ||
        productType.toLowerCase().includes(r["UI_Category"]?.toLowerCase() ?? "")
    ) ?? null;

  // Parse decision rules JSON if available
  let decisionRules: Record<string, string> = {};
  if (reasoningRow) {
    try {
      const parsed: unknown = JSON.parse(reasoningRow["Decision_Rules"] ?? "{}");
      if (typeof parsed === "object" && parsed !== null) {
        decisionRules = parsed as Record<string, string>;
      }
    } catch {
      // Decision_Rules column not valid JSON — ignore
    }
  }

  return { productRow: bestProduct, reasoningRow, decisionRules };
}
