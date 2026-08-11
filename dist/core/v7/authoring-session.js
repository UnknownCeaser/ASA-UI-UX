import { AuthoringSession } from "./authoring-state.js";
export { AuthoringSession } from "./authoring-state.js";
import { promptForAuthoring } from "./authoring-prompt.js";
export { promptForAuthoring, registerCommitmentBriefing } from "./authoring-prompt.js";
import { createAuthoringTools } from "./authoring-tools.js";
export { createAuthoringTools, toolResultForTest, } from "./authoring-tools.js";
import { runDefaultAuthoringAgent } from "./authoring-agent-runner.js";
export { GovernedOpeningToolState, isMissingForcedAuthoringToolFailure, isRetryableAuthoringTransportFailure, runDefaultAuthoringAgent, selectAuthoringPhaseTools, shouldForceGovernedOpeningTools, } from "./authoring-agent-runner.js";
import { deliverablesSlateEnabled, validateIntentPlan } from "./intent.js";
import { compilePageDocument } from "./compiler.js";
import { retrieveCatalogForIntent } from "./retrieval.js";
import { createPageSeedDocument } from "./seed.js";
import { getArchetypeProfile, getArchetypeRegister } from "./profiles.js";
import { resolveStyleCommitment, shortlistRegisters } from "./registers.js";
import { buildV7AuthorshipEvidence, } from "./authorship.js";
import { everyNode } from "./authoring-tool-schemas.js";
/**
 * The blueprint the seed is built from, under the active seed mode.
 *
 * `brief` keeps the register's CHROME and drops its body. First and last rather than a hardcoded
 * Navbar/Footer, because a register declaring `navModel: "none"` opens with something else and is
 * entitled to — the register still says what furniture its pages wear, it just stops saying what
 * they contain. Below three entries there is no body to drop, so the blueprint stands as authored.
 */
export function seedBlueprintFor(full, seedMode) {
    if (seedMode !== "brief" || full.length < 3)
        return undefined;
    return [full[0], full[full.length - 1]];
}
export async function authorPageDocument(options, deps = {}) {
    const checkedIntent = validateIntentPlan(options.intent);
    if (!checkedIntent.ok || !checkedIntent.value)
        throw new Error(`Invalid v7 intent: ${checkedIntent.diagnostics.map((item) => item.message).join("; ")}`);
    const profile = getArchetypeProfile(options.identity.archetypeId);
    if (!profile)
        throw new Error(`No v7 archetype profile exists for ${options.identity.archetypeId}.`);
    let shortlist = options.initialDocument
        ? [{ register: profile.registers.find((candidate) => candidate.id === options.initialDocument.style.registerId) ?? profile.registers[0], score: 1, reasons: ["existing-document"] }]
        : shortlistRegisters(profile.registers, options.prompt, options.intent.pageKind, options.styleIntent, options.priorRegisterSelections);
    if (!options.initialDocument && options.styleSelectionMode === "lock" && options.styleIntent?.registerId) {
        const locked = profile.registers.find((candidate) => candidate.id === options.styleIntent.registerId);
        if (!locked)
            throw new Error(`Register ${options.styleIntent.registerId} cannot be locked for ${profile.archetypeId}.`);
        shortlist = [{ register: locked, score: 1, reasons: ["governed-lock"] }];
    }
    const fallbackRegister = shortlist[0]?.register;
    if (!fallbackRegister)
        throw new Error(`No compatible v7 register exists for ${options.identity.archetypeId}/${options.intent.pageKind}.`);
    const fallbackStyle = options.initialDocument?.style ?? resolveStyleCommitment(fallbackRegister, options.styleIntent?.axes, options.styleSelectionSource ?? (options.styleIntent?.registerId ? "bias" : "auto"));
    // Every component the author might end up holding, not just the ones a section role names.
    //
    // The union spans the WHOLE shortlist, not `fallbackRegister` alone: retrieval is computed once
    // here and its result is closed over by `getCatalog` and by the setVariant schema, but the author
    // may commit either shortlisted sibling. Scoping this to the fallback would leave a committed
    // sibling's own blueprint components invisible — the exact failure this is fixing, one register
    // over. An existing document contributes the components it actually contains.
    // Blueprints are only declared for the two seedable kinds (`createPageSeedDocument` throws for the
    // rest), so anything else contributes nothing here rather than indexing off the end.
    const blueprintKind = options.intent.pageKind === "marketing" || options.intent.pageKind === "editorial"
        ? options.intent.pageKind
        : undefined;
    const blueprintComponents = [...new Set([
            ...(blueprintKind ? shortlist.flatMap((candidate) => candidate.register.layout.sectionBlueprint[blueprintKind] ?? []) : []),
            ...everyNode(options.initialDocument?.nodes ?? []).map((node) => node.component),
        ])];
    // With the slate off, retrieval reverts to the pre-slate shape in full: no blueprint visibility,
    // and the old 16-candidate cut — both halves of the same shipment, so the control arm removes both.
    const retrieval = retrieveCatalogForIntent(options.intent, options.identity.archetypeId, {
        registerId: fallbackRegister.id,
        ...(deliverablesSlateEnabled() ? { blueprintComponents } : { limit: 16 }),
    });
    if (retrieval.uncoveredSections.length > 0) {
        throw new Error(`The v7 catalog does not cover intent sections: ${retrieval.uncoveredSections.join(", ")}`);
    }
    const seedMode = options.seedMode ?? "blueprint";
    // Resolved per STYLE, not once: each register declares its own blueprint, so the chrome the author
    // keeps in `brief` mode is that register's chrome and not the fallback's.
    const seedBlueprint = (style) => {
        const register = getArchetypeRegister(options.identity.archetypeId, style.registerId);
        const kind = options.intent.pageKind === "marketing" || options.intent.pageKind === "editorial"
            ? options.intent.pageKind
            : undefined;
        const full = kind && register ? register.layout.sectionBlueprint[kind] : undefined;
        return full ? seedBlueprintFor(full, seedMode) : undefined;
    };
    const initial = options.initialDocument
        ?? createPageSeedDocument(options.intent, options.identity, fallbackStyle, seedBlueprint(fallbackStyle));
    if (initial.identity.archetypeId !== options.identity.archetypeId || initial.identity.designSystemId !== options.identity.designSystemId) {
        throw new Error("Initial PageDocument identity does not match the requested authoring identity.");
    }
    // 28, was 24: r11's primary held, and its two budget-starved cells showed that building artifacts
    // costs operations that naming them never did. The pre-registration named this as the follow-on.
    const maxToolCalls = Math.max(1, Math.min(64, options.maxToolCalls ?? 28));
    const session = new AuthoringSession(initial, maxToolCalls, !options.initialDocument);
    const bundle = createAuthoringTools(session, retrieval, options.assets ?? [], {
        ...(options.creativeAssetGenerator ? { creativeAssetGenerator: options.creativeAssetGenerator } : {}),
        registerShortlist: shortlist,
        ...(!options.initialDocument ? {
            // Register commitment is where the template actually arrived: this hook's nodes REPLACE the
            // spine, so in `blueprint` mode picking a register hands the author a finished page to edit.
            seedForStyle: (style) => createPageSeedDocument(options.intent, options.identity, style, seedBlueprint(style)),
            seedForBlueprint: (style, blueprint) => createPageSeedDocument(options.intent, options.identity, style, blueprint),
        } : {}),
    });
    const run = deps.runAgent ?? runDefaultAuthoringAgent;
    const result = await run({
        systemPrompt: promptForAuthoring(options.intent, retrieval, shortlist, options.authorshipRequirements),
        userTurn: options.prompt,
        tools: bundle.tools,
        maxToolCalls,
        ...(options.meter ? { meter: options.meter } : {}),
        ...(options.onToolStart ? { onToolStart: options.onToolStart } : {}),
    });
    const document = session.snapshot();
    const compiled = compilePageDocument(document);
    if (!compiled.ok)
        throw new Error(`Authoring ended with an invalid document: ${compiled.diagnostics.map((item) => item.message).join("; ")}`);
    const history = session.history();
    const authorship = buildV7AuthorshipEvidence({
        initialDocument: session.initialSnapshot(),
        committedBaseline: session.authorshipBaseline(),
        finalDocument: document,
        baselineKind: options.initialDocument ? "existing-document" : "generated-seed",
        styleCommitRequired: !options.initialDocument,
        styleCommitSequence: session.styleCommitSequence,
        acceptedOperations: history.map((entry) => entry.operation),
        ...(options.authorshipRequirements ? { requirements: options.authorshipRequirements } : {}),
    });
    return {
        document,
        intent: options.intent,
        retrieval,
        summary: result.summary || `Applied ${session.operationCount} validated authoring operation${session.operationCount === 1 ? "" : "s"}.`,
        toolCalls: result.toolCalls,
        diagnostics: compiled.diagnostics,
        authorship,
        styleSelectionEvidence: {
            fallbackRegisterId: fallbackRegister.id,
            committedRegisterId: document.style.registerId,
            shortlist: shortlist.map((candidate) => ({ registerId: candidate.register.id, score: candidate.score, reasons: [...candidate.reasons] })),
        },
    };
}
//# sourceMappingURL=authoring-session.js.map