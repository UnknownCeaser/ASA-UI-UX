import { V7_COMPONENT_CATALOG } from "./catalog.js";
import { getArchetypeProfile } from "./profiles.js";
const ROLE_COMPONENTS = {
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
function componentsForSection(plan, role) {
    if (plan.pageKind === "editorial" && role === "hero")
        return ["EditorialMasthead"];
    if (plan.pageKind === "editorial" && role === "content")
        return ["StoryIndex", "ArticleBody", "Stack", "Heading", "Text"];
    return ROLE_COMPONENTS[role];
}
export function retrieveCatalogForIntent(plan, archetypeId, options = {}) {
    const catalog = options.catalog ?? V7_COMPONENT_CATALOG;
    const profile = getArchetypeProfile(archetypeId);
    if (!profile)
        return { archetypeId, catalogDigest: catalog.lockfile().digest, candidates: [], uncoveredSections: plan.sections.map((section) => section.id) };
    const register = options.registerId ? profile.registers.find((candidate) => candidate.id === options.registerId) : undefined;
    const recipes = register?.recipes ?? profile.recipes;
    const needed = new Map();
    const uncoveredSections = [];
    for (const section of plan.sections) {
        const compatible = componentsForSection(plan, section.role).filter((name) => recipes[name] && catalog.get(name));
        if (compatible.length === 0)
            uncoveredSections.push(section.id);
        for (const name of compatible) {
            const reasons = needed.get(name) ?? [];
            reasons.push(`Supports ${section.role}: ${section.purpose}`);
            needed.set(name, reasons);
        }
    }
    for (const component of options.blueprintComponents ?? []) {
        if (!recipes[component] || !catalog.get(component))
            continue;
        const reasons = needed.get(component) ?? [];
        reasons.push(`This page is built from ${component}; its seeded node is yours to author.`);
        needed.set(component, reasons);
    }
    const queryWords = new Set(`${plan.product} ${plan.primaryGoal}`.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 3));
    const candidates = catalog.list().flatMap((definition) => {
        const recipe = recipes[definition.name];
        if (!recipe)
            return [];
        const reasons = needed.get(definition.name) ?? [];
        const haystack = `${definition.description} ${definition.useWhen}`.toLowerCase();
        const keywordHits = [...queryWords].filter((word) => haystack.includes(word));
        const score = reasons.length * 100 + (definition.role === "primitive" ? 20 : 10) + keywordHits.length * 5;
        if (score <= 10)
            return [];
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
//# sourceMappingURL=retrieval.js.map