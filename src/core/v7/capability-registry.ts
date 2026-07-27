/**
 * Builds the governed artistry capability catalog from approved harvest evidence.
 *
 * This is the wire that makes the escape-hatch render path reachable: promotion produces approved
 * harvested compositions, this module turns them into capabilities, and the compiler resolves them
 * onto pages. Production stays fail-closed by construction — a capability exists only for a harvest
 * that already cleared the four-state promotion ladder including attributable reviewer approval, and
 * anything that fails conversion is skipped rather than admitted.
 */
import { ArtistryCapabilityCatalog, artistryCapabilityFromApprovedHarvest } from "./artistry.js";
import type { ArtistryCapabilityDefinition } from "./contracts.js";
import type { HarvestedTemplate, SectionRole } from "../harvest/types.js";

/**
 * Which governed components a harvested section role may replace. A capability can only target a
 * component whose editorial job matches the composition it was harvested from, so an approved hero
 * composition can never be substituted for a footer.
 */
const ROLE_TARGET_COMPONENTS: Readonly<Record<SectionRole, readonly string[]>> = {
  nav: ["Navbar"],
  hero: ["Hero", "EditorialMasthead"],
  "feature-grid": ["FeatureGrid"],
  gallery: ["Gallery", "MediaSection"],
  content: ["ArticleBody", "StoryIndex"],
  cta: ["CTA"],
  form: [],
  data: ["DataLedger", "StatBand", "DataFigure"],
  testimonial: [],
  footer: ["Footer"],
};

/** The governed components an approved harvest is allowed to stand in for, deduplicated. */
export function allowedTargetComponentsFor(template: HarvestedTemplate): readonly string[] {
  return [...new Set(template.roleOrder.flatMap((role) => ROLE_TARGET_COMPONENTS[role] ?? []))];
}

export interface BuildArtistryCapabilitiesResult {
  definitions: readonly ArtistryCapabilityDefinition[];
  /** Templates that could not become a renderable capability, with the reason. Never thrown away
   *  silently: an approved harvest that cannot render is a signal worth surfacing. */
  skipped: readonly { templateId: string; reason: string }[];
}

/**
 * Converts approved harvested templates into capability definitions. Non-approved templates are
 * ignored (not an error — most harvests never promote). An approved template is skipped when it has
 * no governed target role, or when the bridge refuses it for missing provenance.
 */
export function buildArtistryCapabilities(
  templates: readonly HarvestedTemplate[],
  owner: string,
): BuildArtistryCapabilitiesResult {
  const definitions: ArtistryCapabilityDefinition[] = [];
  const skipped: { templateId: string; reason: string }[] = [];
  const seen = new Set<string>();
  for (const template of templates) {
    if (template.promotion?.state !== "approved") continue;
    const targets = allowedTargetComponentsFor(template);
    if (targets.length === 0) {
      skipped.push({ templateId: template.id, reason: "no governed component accepts this harvest's section roles" });
      continue;
    }
    try {
      const definition = artistryCapabilityFromApprovedHarvest(template, targets, owner);
      const key = `${definition.id}@${definition.version}`;
      // Harvests dedupe by layout fingerprint, so two templates can map to one capability id. The
      // catalog rejects duplicates, so collapse them here rather than failing the whole build.
      if (seen.has(key)) continue;
      seen.add(key);
      if (!definition.fragment) {
        skipped.push({ templateId: template.id, reason: "harvested markup did not pass fragment sanitization" });
        continue;
      }
      definitions.push(definition);
    } catch (error) {
      skipped.push({ templateId: template.id, reason: error instanceof Error ? error.message : String(error) });
    }
  }
  return { definitions, skipped };
}

/** Assembles the catalog the compiler consumes. */
export function artistryCapabilityCatalogFrom(
  templates: readonly HarvestedTemplate[],
  owner = "asa-art-direction",
): ArtistryCapabilityCatalog {
  return new ArtistryCapabilityCatalog(buildArtistryCapabilities(templates, owner).definitions);
}
