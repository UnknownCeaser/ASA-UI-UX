import type { CompileResult, PageDocument, PageNode } from "./contracts.js";
import type { LayoutStructure } from "../design-system/types.js";
import { type ComponentCatalog } from "./catalog.js";
import { ArtistryCapabilityCatalog } from "./artistry.js";
/**
 * The whole anchor vocabulary of one document, computed once: what the page renders, what authors
 * declared (and which declarations were refused, with reasons), and how either resolves.
 *
 * This is the single source both the compiler's validation and the authoring session's result
 * echoes read. r13 proved what happens when they diverge: `withAnchorEcho` computed "now reachable
 * as #contents" from the REQUEST args while `declaredAnchors` had refused the name, so the author
 * shipped four links to ids that never existed and learned it at release, one revision cycle later.
 */
export interface DocumentAnchorState {
    known: ReadonlySet<string>;
    /** slug → rendered id; declared names first and authoritative, heading-derived fill the gaps. */
    index: ReadonlyMap<string, string>;
    conflicts: readonly {
        nodeId: string;
        declared: string;
        reason: string;
    }[];
    renderedIdFor: (node: PageNode) => string;
    ownIdsOf: (node: PageNode) => readonly string[];
    flat: readonly PageNode[];
}
export declare function documentAnchorState(document: PageDocument): DocumentAnchorState;
/** Slug → rendered id for this document, the generated half of the anchor vocabulary. */
export declare function documentAnchorIndex(document: PageDocument): ReadonlyMap<string, string>;
/**
 * Components that can carry an artifact, and the least payload that makes each one the thing rather
 * than a label for it.
 *
 * The `DataLedger` numbers are chosen against the engine's own scaffold, not picked for roundness:
 * the seeded placeholder is exactly 2 columns by 4 rows of restated brief phrases, so a 3-column
 * floor is one the scaffold cannot clear and a real table clears without trying. That is the whole
 * mechanism — the arithmetic difference between naming and building.
 */
export declare const ARTIFACT_PAYLOAD: Readonly<Record<string, (node: PageNode) => string | undefined>>;
/** Why this node does not yet constitute the artifact, or undefined if it does. */
export declare function artifactShortfall(node: PageNode): string | undefined;
/**
 * The same idea for placement, plus `CTA`. A CTA is a band whose entire content is a display headline
 * and a button, which is why both round-4 reviewers independently failed the one page that inset it —
 * Field never had to rule on CTA because a CTA is not usually a Field child, but placement reaches it.
 */
/** Exported so the authoring surface can refuse to OFFER what this file would always refuse to
 * accept: rounds 8 and 9 each spent two author operations discovering that inset display type is
 * illegal, from a schema that happily listed it. */
export declare const DISPLAY_BEARING_PLACEMENT_COMPONENTS: Set<string>;
/**
 * Warns when display text cannot hold the display floor within the stylesheet's container-fit cap.
 *
 * The renderer's cap keeps overlong display type from colliding or escaping, but it degrades
 * silently: the text renders below the clamp minimum the engine itself defines as display scale, and
 * the author never learns the composition was the problem. This pass runs the same arithmetic at
 * compile time so the author is told — and told what would fix it — while the page still compiles,
 * because the safety net does render. A warning is a negotiation; the silent shrink was an override.
 *
 * Share context mirrors the CSS exactly: a Field column's share is span/total, it persists through
 * non-Field containers the way the inherited custom property does, and a nested Field replaces it
 * rather than compounding — the innermost field wins in both places.
 */
/**
 * Column share per node id, by the same walk validateDisplayFit uses: a Field column's share is
 * span/total, it persists through non-Field containers the way the inherited custom property does,
 * and a nested Field replaces it — the innermost field wins. Exported so the authoring surface can
 * compute copy budgets from the same geometry the compiler warns with.
 */
export declare function resolveColumnShares(nodes: readonly PageNode[]): Map<string, number>;
export interface CompileOptions {
    catalog?: ComponentCatalog;
    artistryCapabilities?: ArtistryCapabilityCatalog;
    /** Explicitly for isolated catalog/workshop renders; product compilation is enforce by default. */
    distinctivenessGate?: "enforce" | "report";
    /**
     * "report" keeps unpaid obligations as warnings so incremental authoring can declare debts before
     * the copy that pays them exists — under "enforce", two outstanding debts could never be paid one
     * transactional operation at a time. Release compilation is enforce by default.
     */
    contentObligationGate?: "enforce" | "report";
    /**
     * "report" keeps an unstaged parallax mark as a warning, for exactly the reason obligations do.
     * Depth and the mark that reads it are two declarations, and under "enforce" they can never both
     * be made one transactional operation at a time: whichever comes first is refused and lost. Round 9
     * measured that cost — an author staged a legal three-plane region and ended with no parallax mark,
     * because it had marked first and the refusal is permanent. Release compilation is enforce.
     */
    stagedMotionGate?: "enforce" | "report";
    /**
     * "report" exists here for a different reason than the two above: a Diagram's geometry is
     * self-contained in one setProps, so no cross-operation ordering needs the grace. The reason is
     * the r10 batch lesson — an enforced refusal at mutation rolls back every unrelated edit the
     * same transactional call carried, and r13 showed the author self-corrects given any signal. The
     * end-of-loop compile and every release path enforce with defaults, so an ignored warning
     * becomes a readable compile refusal at replay — never a dead cell at capture, which is what
     * both r13 on-axis treatment cells became. Like the provenance gate, enforce-by-default means
     * archival documents with infeasible diagrams fail a release compile at HEAD; that is the same
     * honesty stance, recorded there.
     */
    diagramLabelGate?: "enforce" | "report";
    /**
     * "report" keeps an unresolved internal link as a warning, for the third time and the same reason.
     * A link and the section it names are two declarations; under "enforce" an author that writes a nav
     * before naming its targets is refused, though the finished page is valid. An r10 author spent
     * operations splitting one batch into four solely to order around it. Release is enforce.
     */
    internalAnchorGate?: "enforce" | "report";
    /**
     * The CSS font-family the page renders diagram labels in (`tokens.typography.bodyFamily`, as the
     * renderer emits it). Given it, label widths are that face's measured advances; without it they
     * are the widest any governed body face gives — conservative, so a compile with no design system
     * refuses more than it must rather than less. Callers that hold a design system should pass it.
     */
    bodyFamily?: string;
    layoutStructure?: LayoutStructure;
    /** The identity's column field (`tokens.grid.columns`), the denominator for Field spans. Defaults
     *  to the layout grammar's own 12 so catalog and workshop renders compile without a design system. */
    columns?: number;
}
export declare function compilePageDocument(input: unknown, options?: CompileOptions): CompileResult;
//# sourceMappingURL=compiler.d.ts.map