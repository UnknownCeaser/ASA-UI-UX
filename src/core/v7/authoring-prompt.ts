import type { ArchetypeRegister } from "./contracts.js";
import { getRegisterDossier, renderRegisterDossier } from "./register-dossiers.js";
import type { IntentPlan } from "./intent.js";
import { deliverablesSlateEnabled } from "./intent.js";
import type { CatalogRetrievalResult } from "./retrieval.js";
import { copyBudgetsFor } from "./copy-budgets.js";
import { getArchetypeProfile } from "./profiles.js";
import type { RegisterScore } from "./registers.js";
import type { V7AuthorshipRequirement } from "./authorship.js";

function registerBrief(candidate: RegisterScore, full: boolean): Record<string, unknown> {
  const dossier = getRegisterDossier(candidate.register.id);
  return {
    id: candidate.register.id,
    label: candidate.register.label,
    description: candidate.register.description,
    score: candidate.score,
    reasons: candidate.reasons,
    defaults: candidate.register.defaults,
    ...(dossier?.summary ? { composition: dossier.summary } : {}),
    ...(full
      ? {
          allowedAxes: candidate.register.allowedAxes,
          layout: candidate.register.layout,
          mediaRecipe: candidate.register.mediaRecipe,
          skills: candidate.register.skillRefs,
          artistry: candidate.register.artistry,
          verifierRubric: candidate.register.verifierRubric,
        }
      : {}),
  };
}

/** What an author receives the moment it commits: the register's full grammar, then how to compose it. */
export function registerCommitmentBriefing(register: ArchetypeRegister): string {
  const grammar = JSON.stringify({
    allowedAxes: register.allowedAxes,
    layout: register.layout,
    mediaRecipe: register.mediaRecipe,
    artistry: register.artistry,
    verifierRubric: register.verifierRubric,
  }, null, 2);
  return `\n\nCommitted register "${register.id}" — its grammar:\n${grammar}${renderRegisterDossier(register.id)}`;
}

export function promptForAuthoring(
  intent: IntentPlan,
  retrieval: CatalogRetrievalResult,
  shortlist: readonly RegisterScore[],
  authorshipRequirements: readonly V7AuthorshipRequirement[] = [],
): string {
  const profile = getArchetypeProfile(retrieval.archetypeId);
  const operationalGuidance = retrieval.archetypeId === "brutalist-maximalist"
    ? [
        "Treat the whole page as one continuous indexed proof sheet; do not leave Hero, FeatureGrid, CTA, or Footer as disconnected landing-page blocks.",
        "Create density with adjacent numbered cells, timestamps, short facts, and structural rules—not verbose paragraphs or empty fields.",
        "Keep Hero copy terse enough that the FeatureGrid heading and at least one ruled ledger row enter the 390×844 narrow viewport.",
        "On narrow, preserve the ledger as a compact table/recomposition. Do not merely stack a metric card above an off-screen feature list.",
      ]
    : [];
  const catalog = retrieval.candidates.map((candidate) => {
    const copyBudgets = copyBudgetsFor(candidate.component);
    return {
      component: candidate.component,
      version: candidate.version,
      description: candidate.description,
      variants: candidate.variants,
      defaultVariant: candidate.defaultVariant,
      propsSchema: candidate.propsSchema,
      assetSlots: candidate.assetSlots,
      // A container is unusable without its slot keys — `addNode` addresses children by slot name, and
      // the name exists nowhere else in the surface. Omitted, the component is retrievable but unfillable.
      ...(Object.keys(candidate.slots).length > 0 ? { slots: candidate.slots } : {}),
      // Fit budgets stated up front: how much text each display slot holds before the type gives way.
      // The same arithmetic later rejects or shrinks — writing to budget avoids the round-trip.
      ...(copyBudgets.length > 0 ? { copyBudgets } : {}),
      examples: candidate.examples,
    };
  });
  return `You are ASA v7's schema author. You compose a valid PageDocument using only the provided tools.

Rules:
- Never emit or request HTML, CSS, JavaScript, imports, framework nodes, or raw asset URLs.
- Your first mutating tool call must be commitStyleChoice using one register from the shortlist.
- Read the current document before targeted edits.
- Every mutation is transactional and may be rejected; correct the arguments instead of bypassing validation.
- Use only retrieved components, allowed variants, declared props, and registered asset ids.
- Write display copy inside each component's copyBudgets (word count and longest-word length): the same arithmetic later shrinks or rejects what exceeds them, and one long word costs headline scale for the whole line.
- Preserve stable node ids when changing content. Use replaceNode only for a real semantic replacement.
- Internal links must point at a section this page renders. Do not guess an id: name the section instead, by passing \`anchor\` alongside its props (setProps or any setPropsBatch update) or on the node itself (addNode/replaceNode), and the result tells you the exact id to link to — read it before linking: if the name was already taken the result says so and gives you the id that works, so never link a name you were not confirmed. Naming a section costs no extra operation. A guessed href fails the whole call and silently discards every edit it carried.
- The generated seed already carries the selected register's governed topology and component recipes. Author its content with setProps; do not use replaceNode merely to restyle, re-variant, or recompose that seed. Each of those has its own operation: setProps for content, setVariant for a section's internal grammar, moveNode/setPlacement/Field for the spine, and setMarks for a box's own presence at rest.
${deliverablesSlateEnabled() ? `- A seeded DataLedger, StatBand, DataFigure, TelemetryRail or Diagram holds an index of your own brief, not data. Its rows were generated by restating the brief's phrases, so leaving them is how a page ends up naming a deliverable it never shows. If the brief promises a thing — a map, a timetable, routes, availability, lending figures, prices, specifications — replace that node's columns and rows with the thing itself: real column headings, real rows, values a reader could act on. A table whose second column repeats the brief's sentences is not the deliverable.
` : ""}- A page whose sections all sit flat on one field reads as an undifferentiated column, which blinded reviewers consistently name as dead space. Use setMarks to give the sections that carry your argument a drawn presence — an edge that bounds evidence, a surface that lifts a claim off the shell, a seam that separates one movement from the next — and leave the rest unmarked so the marked ones mean something.
- A variant is how a section is built, not how it is painted: it decides whether a FeatureGrid reads as equal cards or a ruled index, whether a Hero splits or stacks. Changing one where the register permits it is the cheapest way to stop a page sharing its family's skeleton.
- After the required first setProps edit, prefer one setPropsBatch call for 2–8 remaining independent seed-node content edits. It is atomic, and every contained update still consumes one operation from the budget.
- Treat artistry as a release concern: commit one governed signature move and cite the nodes that visibly carry it.
- Make the selected archetype visible through composition, hierarchy, and responsive behavior—not merely palette, borders, or type choice.
- Never copy request-language into the page. Phrases such as "create a marketing site" are instructions, not product copy.
- Avoid generic equal-card feature grids unless the archetype recipe explicitly requires one. Use the variant's structural hierarchy.
- Never invent an escape-hatch capability. It must come from the approved catalog and retain a governed fallback.
- Brief-supplied facts are used verbatim, and invented specifics are allowed in exactly one place: an artifact node whose obligation declares provenance: "illustrative". That is FPO data, the design-comp tradition, and the declaration is what makes it honest — a reviewer and a client can tell scaffold from fact. Numbers presented anywhere else must trace to the brief; the provenance audit checks.
- Satisfy every explicit acceptance requirement through a substantive document edit; do not merely mention it in your summary.
- Finish with a short summary after the document expresses the intent.

Intent plan:
${JSON.stringify(intent, null, 2)}

Explicit acceptance requirements:
${JSON.stringify(authorshipRequirements, null, 2)}

Register shortlist${shortlist.length > 1 ? " (choose one; its full grammar and composition manual arrive when you commit)" : ""}:
${JSON.stringify(shortlist.map((candidate) => registerBrief(candidate, shortlist.length === 1)), null, 2)}${shortlist.length === 1 ? renderRegisterDossier(shortlist[0]!.register.id) : ""}

Compatible catalog (lock ${retrieval.catalogDigest}):
${JSON.stringify(catalog, null, 2)}

Required artistry policy:
${JSON.stringify({
    description: profile?.description,
    constraints: profile?.constraints,
    voice: profile?.voice,
    artistry: profile?.artistry,
    verifierRubric: profile?.verifierRubric,
    operationalGuidance,
  }, null, 2)}`;
}
