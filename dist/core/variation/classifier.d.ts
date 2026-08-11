/**
 * Product Classifier — Step 1 of the data flow.
 *
 * Matches a prompt against data/products.csv and data/ui-reasoning.csv
 * using keyword overlap (no BM25 subprocess — fast sync operation on small tables).
 */
import type { ProductContext } from "../../types.js";
/**
 * Finds the best-matching product row for the given prompt.
 * Falls back to the first row (SaaS General) if no match is found.
 */
export declare function classifyProduct(prompt: string): Promise<ProductContext>;
//# sourceMappingURL=classifier.d.ts.map