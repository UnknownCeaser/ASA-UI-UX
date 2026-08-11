import type { TSchema } from "@sinclair/typebox";
import type { ArchetypeComponentRecipe, ComponentAssetSlotDefinition, PageProps, SlotDefinition } from "./contracts.js";
import type { IntentPlan } from "./intent.js";
import { type ComponentCatalog } from "./catalog.js";
export interface CatalogCandidate {
    component: string;
    version: number;
    role: "primitive" | "pattern";
    score: number;
    reasons: readonly string[];
    description: string;
    propsSchema: TSchema;
    variants: readonly string[];
    defaultVariant: string;
    recipe: ArchetypeComponentRecipe;
    examples: readonly PageProps[];
    assetSlots: Readonly<Record<string, ComponentAssetSlotDefinition>>;
    /**
     * Child slots, verbatim from the definition. Without these a container component is retrievable but
     * unfillable: the slot key is the only way to address its children, and it appears nowhere else in
     * the authoring surface. Three of four authors in the round-3 subagent study either declined `Field`
     * for exactly this reason or recovered the key by reading engine source.
     */
    slots: Readonly<Record<string, SlotDefinition>>;
}
export interface CatalogRetrievalResult {
    archetypeId: string;
    registerId?: string;
    catalogDigest: string;
    candidates: readonly CatalogCandidate[];
    uncoveredSections: readonly string[];
}
export declare function retrieveCatalogForIntent(plan: IntentPlan, archetypeId: string, options?: {
    catalog?: ComponentCatalog;
    limit?: number;
    registerId?: string;
    /**
     * Components the page is actually built from, whether or not a section role asks for them.
     *
     * The seed places a register's whole blueprint, but retrieval only ever scored components a
     * SECTION ROLE named — and no role names an evidence component, so a `pattern` with no reason
     * scored exactly 10 and the `score <= 10` cut below dropped it. Round 10 is what that costs: a
     * page shipped a seeded DataLedger the author never saw in `getCatalog`, could not re-variant
     * (the setVariant union is built from these candidates), and left holding an index of the
     * brief's own noun phrases. Both blinded reviewers read that as "names the deliverable, never
     * shows it".
     *
     * A component on the page is a component the author must be able to author.
     */
    blueprintComponents?: readonly string[];
}): CatalogRetrievalResult;
//# sourceMappingURL=retrieval.d.ts.map