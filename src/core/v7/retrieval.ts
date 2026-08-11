import type { TSchema } from "@sinclair/typebox";
import type { ArchetypeComponentRecipe, ComponentAssetSlotDefinition, PageProps, SlotDefinition } from "./contracts.js";
import type { IntentPlan, SectionRole } from "./intent.js";
import { V7_COMPONENT_CATALOG, type ComponentCatalog } from "./catalog.js";
import { getArchetypeProfile } from "./profiles.js";

const ROLE_COMPONENTS: Readonly<Record<SectionRole, readonly string[]>> = {
  navigation: ["Navbar"],
  hero: ["Hero"],
  features: ["FeatureGrid"],
  conversion: ["CTA"],
  footer: ["Footer"],
  content: ["Stack", "Heading", "Text"],
  // A `data` section used to retrieve Grid/Heading/Text — layout primitives and prose. An author
  // asked to show a lending table was handed a heading and a paragraph, and wrote a heading and a
  // paragraph. The evidence components lead now; the primitives stay behind them, and that is what
  // keeps a `data` section from ever being uncovered (they hold recipes in all 96 registers, the
  // evidence components' availability is incidental to the guarantee).
  data: ["DataLedger", "DataFigure", "StatBand", "TelemetryRail", "Diagram", "Grid", "Heading", "Text"],
  form: ["Stack", "Heading", "Text", "Button"],
  detail: ["Gallery", "MediaSection", "Grid", "Heading", "Text"],
};

function componentsForSection(plan: IntentPlan, role: SectionRole): readonly string[] {
  if (plan.pageKind === "editorial" && role === "hero") return ["EditorialMasthead"];
  if (plan.pageKind === "editorial" && role === "content") return ["StoryIndex", "ArticleBody", "Stack", "Heading", "Text"];
  return ROLE_COMPONENTS[role];
}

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

export function retrieveCatalogForIntent(
  plan: IntentPlan,
  archetypeId: string,
  options: {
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
  } = {},
): CatalogRetrievalResult {
  const catalog = options.catalog ?? V7_COMPONENT_CATALOG;
  const profile = getArchetypeProfile(archetypeId);
  if (!profile) return { archetypeId, catalogDigest: catalog.lockfile().digest, candidates: [], uncoveredSections: plan.sections.map((section) => section.id) };
  const register = options.registerId ? profile.registers.find((candidate) => candidate.id === options.registerId) : undefined;
  const recipes = register?.recipes ?? profile.recipes;
  const needed = new Map<string, string[]>();
  const uncoveredSections: string[] = [];
  for (const section of plan.sections) {
    const compatible = componentsForSection(plan, section.role).filter((name) => recipes[name] && catalog.get(name));
    if (compatible.length === 0) uncoveredSections.push(section.id);
    for (const name of compatible) {
      const reasons = needed.get(name) ?? [];
      reasons.push(`Supports ${section.role}: ${section.purpose}`);
      needed.set(name, reasons);
    }
  }

  for (const component of options.blueprintComponents ?? []) {
    if (!recipes[component] || !catalog.get(component)) continue;
    const reasons = needed.get(component) ?? [];
    reasons.push(`This page is built from ${component}; its seeded node is yours to author.`);
    needed.set(component, reasons);
  }

  const queryWords = new Set(`${plan.product} ${plan.primaryGoal}`.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 3));
  const candidates = catalog.list().flatMap((definition): CatalogCandidate[] => {
    const recipe = recipes[definition.name];
    if (!recipe) return [];
    const reasons = needed.get(definition.name) ?? [];
    const haystack = `${definition.description} ${definition.useWhen}`.toLowerCase();
    const keywordHits = [...queryWords].filter((word) => haystack.includes(word));
    const score = reasons.length * 100 + (definition.role === "primitive" ? 20 : 10) + keywordHits.length * 5;
    if (score <= 10) return [];
    return [{
      component: definition.name,
      version: definition.version,
      role: definition.role,
      score,
      reasons: [...reasons, ...keywordHits.map((word) => `Matches brief term "${word}".`)],
      description: definition.description,
      propsSchema: definition.propsSchema,
      variants: recipe.allowedVariants,
      defaultVariant: recipe.defaultVariant,
      recipe,
      examples: definition.story.examples,
      assetSlots: definition.assetSlots ?? {},
      slots: definition.slots,
    }];
  }).sort((a, b) => b.score - a.score || a.component.localeCompare(b.component));

  return {
    archetypeId,
    ...(register ? { registerId: register.id } : {}),
    catalogDigest: catalog.lockfile().digest,
    // The old default of 16 was not a ceiling, it was a silent truncation: the worst brief already
    // produced 23 scoring candidates, so primitives an author needs (Text, Stack, Link) were being
    // evicted by furniture. Defaulting to the catalog size keeps the parameter available to callers
    // that genuinely want a cut, while ensuring nothing on the page is withheld by an arbitrary cap.
    candidates: candidates.slice(0, Math.max(1, options.limit ?? catalog.list().length)),
    uncoveredSections,
  };
}
