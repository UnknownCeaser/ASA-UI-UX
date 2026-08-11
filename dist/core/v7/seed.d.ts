import type { PageDocument, PageIdentityRef, PageNode, PageStyleCommitment } from "./contracts.js";
import type { IntentPlan } from "./intent.js";
/**
 * The section sequence a page is built from. The register's own blueprint is the DEFAULT — a suggestion
 * carried forward so nothing regresses — but an authored blueprint overrides it entirely. That is the
 * point: five blinded rounds pinned residual genericity on a section skeleton no agent could change,
 * and measurement showed 94 of 96 registers shipping one order of one universal five-section spine.
 */
export declare function resolveSeedBlueprint(plan: IntentPlan, identity: PageIdentityRef, style: PageStyleCommitment, authored?: readonly string[]): readonly string[];
/** A deterministic governed supplement used by seeds and generation-time identity projections. */
export declare function createRegisterTelemetryRail(registerId: string): PageNode | undefined;
/** A deterministic sourced figure for register seeds and semantic identity projections. */
export declare function createRegisterDataFigure(registerId: string, pageKind: "marketing" | "editorial", primaryGoal: string): PageNode;
/** A reproducible scene intent. The document owns semantic parameters, never runtime code. */
export declare function createRegisterSceneField(registerId: string, pageKind: "marketing" | "editorial", plan: IntentPlan, hint?: string, heading?: string): PageNode;
/** A semantic contour-aware passage. Runtime may adjust its bounded shape, never its words. */
export declare function createRegisterFlowField(registerId: string, pageKind: "marketing" | "editorial", plan: IntentPlan): PageNode;
/** A bounded signal failure whose readable content remains intact semantic DOM. */
export declare function createRegisterSignalFrame(registerId: string, pageKind: "marketing" | "editorial", plan: IntentPlan): PageNode;
/** A contained habitat whose depth remains deterministic and complete without motion. */
export declare function createRegisterDioramaStage(registerId: string, pageKind: "marketing" | "editorial", plan: IntentPlan): PageNode;
/** A materially legible machine face; every dial is bound to an adjacent text value. */
export declare function createRegisterInstrumentPanel(registerId: string, pageKind: "marketing" | "editorial", plan: IntentPlan): PageNode;
/** A valid marketing scaffold that the authoring agent can refine using only transactional tools. */
export declare function createMarketingSeedDocument(plan: IntentPlan, identity: PageIdentityRef, committedStyle?: PageStyleCommitment, authoredBlueprint?: readonly string[]): PageDocument;
/** A valid publication scaffold with an index and complete governed lead-article body. */
export declare function createEditorialSeedDocument(plan: IntentPlan, identity: PageIdentityRef, committedStyle?: PageStyleCommitment, authoredBlueprint?: readonly string[]): PageDocument;
/** Select the governed scaffold for a currently supported v7 page family. */
export declare function createPageSeedDocument(plan: IntentPlan, identity: PageIdentityRef, style?: PageStyleCommitment, authoredBlueprint?: readonly string[]): PageDocument;
//# sourceMappingURL=seed.d.ts.map