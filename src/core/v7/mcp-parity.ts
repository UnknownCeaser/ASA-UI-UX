import { createHash } from "node:crypto";

export type AsaMcpBenchmarkKind = "marketing" | "editorial";
export type AsaMcpBenchmarkClient = "claude-code" | "codex-cli" | "gemini-cli";
export type AsaMcpVisualFamily = "typographic" | "editorial" | "technical" | "expressive" | "luxury" | "product";
export type AsaMcpComplexity = "low" | "medium" | "high";
export const ASA_MCP_REVIEW_DIMENSIONS = ["releaseWorthiness", "originality", "composition", "hierarchy",
  "responsiveCoherence", "typography", "assetIntegration", "interactionMotion", "visibleDefects"] as const;
export type AsaMcpReviewDimension = (typeof ASA_MCP_REVIEW_DIMENSIONS)[number];
export type AsaMcpP0Category = "accessibility" | "csp" | "executable-content" | "tenancy" | "publication-integrity";

const MARKETING_PROMPTS = [
  "A severe typographic launch page for a privacy-first research notebook.",
  "An editorial campaign for a cooperative seed library with seasonal membership.",
  "A technical product page for an observability tool showing live service topology.",
  "An expressive landing page for an experimental spatial-audio festival.",
  "A restrained luxury introduction for a small-batch mechanical watch studio.",
  "A conversion-focused product page for a collaborative diagramming application.",
  "A kinetic typographic release page for an independent variable-font foundry.",
  "A magazine-like membership campaign for a city architecture archive.",
  "A dense technical launch for a robotics fleet control platform with specifications.",
  "An immersive campaign for a climate-fiction game with characters and world map.",
  "A cinematic luxury page for a remote landscape lodge with seasonal itineraries.",
  "A multi-section product launch for an AI-assisted film editing suite with plans and workflow.",
] as const;

const EDITORIAL_PROMPTS = [
  "A typographic essay on public-interest software maintenance.",
  "A reported magazine feature about a disappearing regional rail line.",
  "A technical field report visualizing watershed sensor measurements.",
  "An experimental culture issue about choreography in virtual spaces.",
  "A refined journal profile of a family-run letterpress workshop.",
  "A product-design case study of an accessible medical intake service.",
  "A poster-like critical essay on the politics of urban wayfinding.",
  "A complete editorial issue about community-owned newsrooms.",
  "A data-rich investigation of municipal building-energy performance.",
  "An illustrated long-form story about speculative coastal habitats.",
  "A quiet literary travel journal from an overnight Arctic ferry.",
  "A complex design review of a modular emergency-housing system with diagrams and evidence.",
] as const;

const FAMILIES: readonly AsaMcpVisualFamily[] = ["typographic", "editorial", "technical", "expressive", "luxury", "product"];
const COMPLEXITIES: readonly AsaMcpComplexity[] = ["low", "medium", "high"];

export const ASA_MCP_PARITY_BRIEFS = ([
  ...MARKETING_PROMPTS.map((prompt, index) => ({ id: `marketing-${String(index + 1).padStart(2, "0")}`, kind: "marketing" as const, prompt,
    visualFamily: FAMILIES[index % FAMILIES.length]!, complexity: COMPLEXITIES[Math.floor(index / 2) % COMPLEXITIES.length]! })),
  ...EDITORIAL_PROMPTS.map((prompt, index) => ({ id: `editorial-${String(index + 1).padStart(2, "0")}`, kind: "editorial" as const, prompt,
    visualFamily: FAMILIES[index % FAMILIES.length]!, complexity: COMPLEXITIES[Math.floor(index / 2) % COMPLEXITIES.length]! })),
]) as const;

export interface AsaMcpParityResult {
  client: AsaMcpBenchmarkClient;
  versusFrozenV7: { preferred: number; total: number };
  versusV5: { preferredOrTied: number; total: number; marketing: { preferredOrTied: number; total: number }; editorial: { preferredOrTied: number; total: number } };
  p0Failures: number;
}

export interface AsaMcpBenchmarkArm {
  briefId: string;
  arm: "frozen-v5" | "governed-v7" | AsaMcpBenchmarkClient;
  runId: string;
  viewports: { narrow: string; medium: string; wide: string };
  viewportArtifacts: { narrow: string; medium: string; wide: string };
  p0Failures: Array<{ category: AsaMcpP0Category; code: string }>;
}

export interface AsaMcpBenchmarkComparison {
  briefId: string;
  client: AsaMcpBenchmarkClient;
  opponent: "frozen-v5" | "governed-v7";
  reviewerId: string;
  /** Randomized boards record the presented position, never an unblinded product label. */
  presentation: { leftDigest: string; rightDigest: string; clientPosition: "left" | "right" };
  verdict: "client" | "opponent" | "tie";
  /** Independent 1–5 assessments. For visibleDefects, 1 means defect-free and 5 means severe. */
  dimensions: Record<AsaMcpReviewDimension, { client: number; opponent: number }>;
}

export function asaMcpBenchmarkArmVisualDigest(arm: Pick<AsaMcpBenchmarkArm, "viewports">): string {
  const hash = createHash("sha256");
  for (const viewport of ["narrow", "medium", "wide"] as const) hash.update(viewport).update("\0").update(arm.viewports[viewport]).update("\0");
  return `sha256:${hash.digest("hex")}`;
}

export function compileAsaMcpParityBoard(
  client: AsaMcpBenchmarkClient,
  arms: readonly AsaMcpBenchmarkArm[],
  comparisons: readonly AsaMcpBenchmarkComparison[],
): { complete: boolean; blockers: string[]; result?: AsaMcpParityResult } {
  const blockers: string[] = [];
  const digests = /^sha256:[a-f0-9]{64}$/;
  const artifactRef = /^(?!\/)(?!.*(?:^|\/)\.\.(?:\/|$))(?!.*:\/\/).{1,512}$/;
  const briefIds = new Set(ASA_MCP_PARITY_BRIEFS.map((brief) => brief.id));
  const armNames = new Set(["frozen-v5", "governed-v7", "claude-code", "codex-cli", "gemini-cli"]);
  if (arms.some((arm) => !briefIds.has(arm.briefId as (typeof ASA_MCP_PARITY_BRIEFS)[number]["id"]) || !armNames.has(arm.arm))) {
    blockers.push("ARM_ENUM_OR_BRIEF_INVALID");
  }
  const relevantComparisons = comparisons.filter((comparison) => comparison.client === client);
  if (relevantComparisons.some((comparison) => !briefIds.has(comparison.briefId as (typeof ASA_MCP_PARITY_BRIEFS)[number]["id"]) ||
      !["frozen-v5", "governed-v7"].includes(comparison.opponent) ||
      !["left", "right"].includes(comparison.presentation?.clientPosition) ||
      !["client", "opponent", "tie"].includes(comparison.verdict) ||
      typeof comparison.reviewerId !== "string" || comparison.reviewerId.trim().length === 0)) blockers.push("COMPARISON_ENUM_OR_BRIEF_INVALID");
  const relevantArms = arms.filter((arm) => arm.arm === "frozen-v5" || arm.arm === "governed-v7" || arm.arm === client);
  const runIds = relevantArms.map((arm) => arm.runId);
  if (runIds.some((runId) => typeof runId !== "string" || runId.length === 0) || new Set(runIds).size !== runIds.length) blockers.push("ARM_RUN_IDS_INVALID");
  if (relevantArms.some((arm) => arm.p0Failures.some((failure) =>
    !["accessibility", "csp", "executable-content", "tenancy", "publication-integrity"].includes(failure.category) ||
    typeof failure.code !== "string" || failure.code.trim().length === 0))) blockers.push("ARM_P0_EVIDENCE_INVALID");
  for (const brief of ASA_MCP_PARITY_BRIEFS) {
    for (const armName of ["frozen-v5", "governed-v7", client] as const) {
      const matches = arms.filter((arm) => arm.briefId === brief.id && arm.arm === armName);
      if (matches.length !== 1) blockers.push(`ARM_${brief.id}_${armName}_COUNT`);
      else if (!Object.values(matches[0]!.viewports).every((digest) => digests.test(digest)) ||
          !matches[0]!.viewportArtifacts || !Object.values(matches[0]!.viewportArtifacts).every((ref) => typeof ref === "string" && artifactRef.test(ref))) {
        blockers.push(`ARM_${brief.id}_${armName}_VIEWPORTS`);
      }
    }
    for (const opponent of ["frozen-v5", "governed-v7"] as const) {
      const reviews = comparisons.filter((comparison) => comparison.briefId === brief.id && comparison.client === client && comparison.opponent === opponent);
      if (reviews.length !== 2 || new Set(reviews.map((review) => review.reviewerId)).size !== 2) blockers.push(`REVIEWS_${brief.id}_${opponent}_INCOMPLETE`);
      if (reviews.some((review) => !digests.test(review.presentation.leftDigest) || !digests.test(review.presentation.rightDigest))) blockers.push(`REVIEWS_${brief.id}_${opponent}_UNBLINDED_OR_MISSING`);
      const clientArm = arms.find((arm) => arm.briefId === brief.id && arm.arm === client);
      const opponentArm = arms.find((arm) => arm.briefId === brief.id && arm.arm === opponent);
      if (clientArm && opponentArm && reviews.some((review) => {
        const clientDigest = asaMcpBenchmarkArmVisualDigest(clientArm);
        const opponentDigest = asaMcpBenchmarkArmVisualDigest(opponentArm);
        const expectedLeft = review.presentation.clientPosition === "left" ? clientDigest : opponentDigest;
        const expectedRight = review.presentation.clientPosition === "left" ? opponentDigest : clientDigest;
        return clientDigest === opponentDigest || review.presentation.leftDigest !== expectedLeft || review.presentation.rightDigest !== expectedRight;
      })) blockers.push(`REVIEWS_${brief.id}_${opponent}_ARTIFACT_MISMATCH`);
      if (reviews.some((review) => ASA_MCP_REVIEW_DIMENSIONS.some((dimension) => {
        const scores = review.dimensions?.[dimension]; return !scores || ![scores.client, scores.opponent].every((score) => Number.isInteger(score) && score >= 1 && score <= 5);
      }))) blockers.push(`REVIEWS_${brief.id}_${opponent}_DIMENSIONS_INCOMPLETE`);
    }
  }
  const reviewerIds = new Set(relevantComparisons.map((comparison) => comparison.reviewerId));
  if (reviewerIds.size !== 2) blockers.push("REVIEWER_PANEL_NOT_TWO_INDEPENDENT_REVIEWERS");
  for (const opponent of ["frozen-v5", "governed-v7"] as const) {
    const positions = comparisons.filter((comparison) => comparison.client === client && comparison.opponent === opponent);
    const left = positions.filter((comparison) => comparison.presentation.clientPosition === "left").length;
    if (positions.length !== 48 || left < 19 || left > 29) blockers.push(`PRESENTATION_${opponent}_NOT_BALANCED`);
  }
  if (blockers.length) return { complete: false, blockers };
  const relevant = comparisons.filter((comparison) => comparison.client === client);
  const governed = relevant.filter((comparison) => comparison.opponent === "governed-v7");
  const v5 = relevant.filter((comparison) => comparison.opponent === "frozen-v5");
  const kindOf = new Map(ASA_MCP_PARITY_BRIEFS.map((brief) => [brief.id, brief.kind]));
  const v5Kind = (kind: AsaMcpBenchmarkKind) => v5.filter((comparison) => kindOf.get(comparison.briefId) === kind);
  const favorable = (items: readonly AsaMcpBenchmarkComparison[]) => items.filter((item) => item.verdict !== "opponent").length;
  return { complete: true, blockers, result: { client,
    versusFrozenV7: { preferred: governed.filter((item) => item.verdict === "client").length, total: governed.length },
    versusV5: { preferredOrTied: favorable(v5), total: v5.length,
      marketing: { preferredOrTied: favorable(v5Kind("marketing")), total: v5Kind("marketing").length },
      editorial: { preferredOrTied: favorable(v5Kind("editorial")), total: v5Kind("editorial").length } },
    p0Failures: arms.filter((arm) => arm.arm === client).reduce((sum, arm) => sum + arm.p0Failures.length, 0) } };
}

export function assessAsaMcpParity(result: AsaMcpParityResult) {
  const totalsValid = result.versusFrozenV7.total === 48 && result.versusV5.total === 48 &&
    result.versusV5.marketing.total === 24 && result.versusV5.editorial.total === 24 &&
    result.versusV5.marketing.total + result.versusV5.editorial.total === result.versusV5.total &&
    Number.isInteger(result.versusFrozenV7.preferred) && result.versusFrozenV7.preferred >= 0 && result.versusFrozenV7.preferred <= result.versusFrozenV7.total &&
    [result.versusV5.preferredOrTied, result.versusV5.marketing.preferredOrTied, result.versusV5.editorial.preferredOrTied]
      .every((value) => Number.isInteger(value) && value >= 0) &&
    result.versusV5.preferredOrTied === result.versusV5.marketing.preferredOrTied + result.versusV5.editorial.preferredOrTied &&
    result.versusV5.marketing.preferredOrTied <= result.versusV5.marketing.total &&
    result.versusV5.editorial.preferredOrTied <= result.versusV5.editorial.total &&
    Number.isInteger(result.p0Failures) && result.p0Failures >= 0;
  const ratios = {
    versusFrozenV7: result.versusFrozenV7.preferred / result.versusFrozenV7.total,
    versusV5: result.versusV5.preferredOrTied / result.versusV5.total,
    marketingV5: result.versusV5.marketing.preferredOrTied / result.versusV5.marketing.total,
    editorialV5: result.versusV5.editorial.preferredOrTied / result.versusV5.editorial.total,
  };
  const blockers = [
    ...(!totalsValid ? ["BENCHMARK_TOTALS_INVALID"] : []),
    ...(ratios.versusFrozenV7 < 0.65 ? ["FROZEN_V7_PREFERENCE_BELOW_65_PERCENT"] : []),
    ...(ratios.versusV5 < 0.5 ? ["V5_OVERALL_BELOW_50_PERCENT"] : []),
    ...(ratios.marketingV5 < 0.45 ? ["MARKETING_V5_BELOW_45_PERCENT"] : []),
    ...(ratios.editorialV5 < 0.45 ? ["EDITORIAL_V5_BELOW_45_PERCENT"] : []),
    ...(result.p0Failures > 0 ? ["P0_FAILURES_PRESENT"] : []),
  ];
  return { passed: blockers.length === 0, blockers, ratios };
}

export function eligibleForMcpExpressiveRollout(results: readonly AsaMcpParityResult[]) {
  const assessments = results.map((result) => ({ client: result.client, ...assessAsaMcpParity(result) }));
  const passingClients = new Set(assessments.filter((assessment) => assessment.passed).map((assessment) => assessment.client));
  return { eligible: passingClients.size >= 2, assessments };
}
