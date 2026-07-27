import type { StyleMediaMode } from "./contracts.js";
import { getArchetypeProfile } from "./profiles.js";

export interface V7BenchPositiveControlEmbedding {
  controlId: string;
  benchFamilyId: string;
  benchRegisterId: string;
  asaArchetypeId: string;
  asaRegisterId: string;
  visualMode: StyleMediaMode;
}

/**
 * Reviewed bridge between Bench's asset-level art families and ASA's page-level registers.
 * It is evidence routing, not a claim that either taxonomy contains the other.
 */
export const V7_BENCH_POSITIVE_CONTROL_EMBEDDINGS: readonly V7BenchPositiveControlEmbedding[] = Object.freeze([
  Object.freeze({
    controlId: "character-cartoon-kawaii-mascot",
    benchFamilyId: "character-cartoon",
    benchRegisterId: "kawaii-mascot",
    asaArchetypeId: "soft-organic",
    asaRegisterId: "toy-clay",
    visualMode: "illustrative",
  }),
  Object.freeze({
    controlId: "printmaking-ink-risograph",
    benchFamilyId: "printmaking-ink",
    benchRegisterId: "risograph",
    asaArchetypeId: "neubrutalism-pop",
    asaRegisterId: "riso-print-restrained",
    visualMode: "illustrative",
  }),
  Object.freeze({
    controlId: "technical-information-blueprint",
    benchFamilyId: "technical-information",
    benchRegisterId: "blueprint",
    asaArchetypeId: "technical-blueprint",
    asaRegisterId: "patent-figure",
    visualMode: "geometric",
  }),
  Object.freeze({
    controlId: "mechanical-retrofuture-brass-compass",
    benchFamilyId: "mechanical-retrofuture",
    benchRegisterId: "steampunk",
    asaArchetypeId: "steampunk",
    asaRegisterId: "salon-opulent",
    visualMode: "illustrative",
  }),
  Object.freeze({
    controlId: "historical-ornament-neoclassical",
    benchFamilyId: "historical-ornament",
    benchRegisterId: "neoclassical-restraint",
    asaArchetypeId: "art-deco-luxe",
    asaRegisterId: "engraved-stationery",
    visualMode: "illustrative",
  }),
  Object.freeze({
    controlId: "organic-decorative-art-nouveau",
    benchFamilyId: "organic-decorative",
    benchRegisterId: "art-nouveau",
    asaArchetypeId: "solarpunk",
    asaRegisterId: "cathedral-glass",
    visualMode: "illustrative",
  }),
  Object.freeze({
    controlId: "digital-nostalgia-pixel-art",
    benchFamilyId: "digital-nostalgia",
    benchRegisterId: "pixel-art",
    asaArchetypeId: "y2k-vaporwave",
    asaRegisterId: "geocities-maximalism",
    visualMode: "illustrative",
  }),
  Object.freeze({
    controlId: "collage-counterculture-scrapbook",
    benchFamilyId: "collage-counterculture",
    benchRegisterId: "scrapbook",
    asaArchetypeId: "collage-motion",
    asaRegisterId: "scrapbook-warm",
    visualMode: "illustrative",
  }),
]);

export function validateV7BenchPositiveControlEmbeddings(): readonly string[] {
  const issues: string[] = [];
  const controls = new Set<string>();
  const families = new Set<string>();
  for (const embedding of V7_BENCH_POSITIVE_CONTROL_EMBEDDINGS) {
    if (controls.has(embedding.controlId)) issues.push(`Duplicate Bench control id: ${embedding.controlId}`);
    if (families.has(embedding.benchFamilyId)) issues.push(`Duplicate Bench family id: ${embedding.benchFamilyId}`);
    controls.add(embedding.controlId);
    families.add(embedding.benchFamilyId);
    const profile = getArchetypeProfile(embedding.asaArchetypeId);
    const register = profile?.registers.find((candidate) => candidate.id === embedding.asaRegisterId);
    if (!register) {
      issues.push(`Unknown ASA register mapping: ${embedding.asaArchetypeId}/${embedding.asaRegisterId}`);
      continue;
    }
    if (!register.mediaRecipe.allowedModes.includes(embedding.visualMode)) {
      issues.push(`${embedding.controlId} uses ${embedding.visualMode}, which ${embedding.asaRegisterId} does not allow.`);
    }
    if (!register.mediaRecipe.preferredForegroundRoles.includes("hero") ||
        !register.mediaRecipe.preferredForegroundRoles.includes("evidence")) {
      issues.push(`${embedding.asaRegisterId} cannot host the required hero and evidence projections.`);
    }
  }
  if (controls.size !== 8 || families.size !== 8) issues.push("The ASA embedding canary must cover exactly eight unique Bench controls and families.");
  return Object.freeze(issues);
}
