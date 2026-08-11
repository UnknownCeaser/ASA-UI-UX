/**
 * addPageToSystem — "generate another page" within a committed identity (Phase 3).
 *
 * The new page is composed CONSTRAINED to the system's locked DesignSystem (same tokens, brief as
 * fixed art-direction) and reuses the system's bespoke logo, so it reads as a sibling of the
 * existing pages rather than a fresh take on the prompt. The composer is injected (ComposePageFn)
 * so this orchestration is unit-testable without the LLM; the server wires the real composeVibe.
 */
import type { Archetype } from "../archetypes/types.js";
import type { ProductContext } from "../../types.js";
import type { DesignSystem } from "../design-system/types.js";
import type { WorkbenchPage } from "./types.js";
import type { WorkbenchSessionManager } from "./session.js";
export interface ComposePageArgs {
    archetype: Archetype;
    prompt: string;
    productCtx: ProductContext;
    /** The committed system's design — composed against, not re-resolved. */
    lockedDesignSystem: DesignSystem;
    /** The system's bespoke logo URL, when one is ready (find_image's "logo" slot returns it). */
    brandLogoUrl?: string;
}
export type ComposePageFn = (args: ComposePageArgs) => Promise<{
    html: string;
}>;
export interface AddPageDeps {
    sessions: WorkbenchSessionManager;
    getArchetype(id: string): Archetype | undefined;
    classifyProduct(prompt: string): Promise<ProductContext>;
    composePage: ComposePageFn;
}
export declare class AddPageError extends Error {
}
/** A short, capitalized page title derived from the page prompt. */
export declare function deriveTitle(prompt: string, max?: number): string;
export declare function addPageToSystem(systemId: string, prompt: string, deps: AddPageDeps): Promise<WorkbenchPage>;
//# sourceMappingURL=pages.d.ts.map