import { type V7AuthorMode, type V7SeedMode, type V7DistinctivenessMode, type V7GenerationMode, type V7RegisterMode } from "../../config.js";
import type { DesignSystem } from "../design-system/types.js";
import { JobCostMeter, type CostSnapshot } from "../generation/cost-meter.js";
import { persistV7Artifact, type PersistedV7Artifact } from "./artifacts.js";
import { type AuthoredPageResult, type AvailableAuthoringAsset, type RunAuthoringAgent } from "./authoring-session.js";
import { ArtistryCapabilityCatalog } from "./artistry.js";
import { type RenderableV7Asset } from "./renderer-preact.js";
import { evaluateRenderedDistinctiveness, type V7RenderedDistinctivenessReport, type V7VisualJudge } from "./visual-evidence.js";
import { createProductionVisualJudge } from "./visual-judge.js";
import { repairPageDocument, type V7ArtistryRepairRecord } from "./artistry-repair.js";
import { type LocalCreativeAssetSurface } from "./creative-assets.js";
import { type StyleIntent } from "./registers.js";
import type { V7AuthorshipRequirement } from "./authorship.js";
export interface V7ShadowAsset extends RenderableV7Asset, AvailableAuthoringAsset {
}
export interface V7ShadowGenerationInput {
    legacyDesignId: string;
    prompt: string;
    designSystem?: DesignSystem;
    assets?: readonly V7ShadowAsset[];
    styleIntent?: StyleIntent;
    priorRegisterSelections?: Readonly<Record<string, number>>;
    /** Optional machine-checkable authoring requirements used by controlled calibration runs. */
    authorshipRequirements?: readonly V7AuthorshipRequirement[];
}
export type V7ShadowGenerationResult = {
    status: "disabled";
} | {
    status: "skipped";
    reason: "missing_identity" | "unsupported_archetype" | "unsupported_page_kind";
} | {
    status: "complete";
    artifact: PersistedV7Artifact;
    authoring: AuthoredPageResult | null;
    visualDistinctiveness: V7RenderedDistinctivenessReport | null;
    artistryRepairs: readonly V7ArtistryRepairRecord[];
    cost: CostSnapshot;
} | {
    status: "rejected";
    reason: string;
    artifact: PersistedV7Artifact;
    authoring: AuthoredPageResult | null;
    visualDistinctiveness: V7RenderedDistinctivenessReport;
    artistryRepairs: readonly V7ArtistryRepairRecord[];
    cost: CostSnapshot;
} | {
    status: "failed";
    error: string;
    cost?: CostSnapshot;
};
export interface V7ShadowGenerationDeps {
    mode?: V7GenerationMode;
    authorMode?: V7AuthorMode;
    /** How much of the page the engine writes before the author arrives. */
    seedMode?: V7SeedMode;
    maxToolCalls?: number;
    runAgent?: RunAuthoringAgent;
    persist?: typeof persistV7Artifact;
    distinctivenessMode?: V7DistinctivenessMode;
    visualJudge?: V7VisualJudge;
    evaluateVisual?: typeof evaluateRenderedDistinctiveness;
    repair?: typeof repairPageDocument;
    maxArtistryRepairs?: number;
    createVisualJudge?: typeof createProductionVisualJudge;
    meter?: JobCostMeter;
    registerMode?: V7RegisterMode;
    styleSelectionMode?: "bias" | "lock";
    /** Fail before visual judging when a controlled run did not make a substantive, covered edit. */
    requireAgentAuthorship?: boolean;
    /** Override the local data-URI fallback with a staged Bench surface. */
    createCreativeAssetSurface?: (designSystem: DesignSystem) => LocalCreativeAssetSurface;
    /**
     * Supplies the governed artistry capability catalog. Omitted in tests and offline runs, where the
     * empty catalog keeps capability resolution fail-closed without touching storage.
     */
    loadArtistryCapabilities?: () => Promise<ArtistryCapabilityCatalog>;
}
/**
 * Run v7 from an already-completed v6 design. The function is deliberately fail-open to v6: every
 * v7 error becomes a structured result, while v6 HTML and its database row remain untouched.
 */
export declare function runV7ShadowGeneration(input: V7ShadowGenerationInput, deps?: V7ShadowGenerationDeps): Promise<V7ShadowGenerationResult>;
/** A compact, side-effect-free preview used by health/observability surfaces. */
export declare function v7ShadowCoverage(prompt: string, archetypeId: string): {
    pageKind: string;
    archetypeSupported: boolean;
    uncoveredSections: readonly string[];
};
//# sourceMappingURL=shadow-generation.d.ts.map