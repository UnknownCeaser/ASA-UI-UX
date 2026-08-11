import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { createDefaultArtistryIntent } from "./artistry.js";
import { compilePageDocument } from "./compiler.js";
import { ARCHETYPE_PROFILES, getArchetypeProfile } from "./profiles.js";
import { renderCompiledPage } from "./renderer-preact.js";
import { CANONICAL_REGISTER_BY_ARCHETYPE, resolveStyleCommitment } from "./registers.js";
import { createRegisterDataFigure, createRegisterDioramaStage, createRegisterFlowField, createRegisterInstrumentPanel, createRegisterSignalFrame, createRegisterTelemetryRail } from "./seed.js";
function safeId(value) {
    return value.replace(/[^A-Za-z0-9_-]/g, "_").slice(0, 120);
}
function clearExplicitVariants(nodes) {
    for (const node of nodes) {
        delete node.variant;
        for (const children of Object.values(node.slots ?? {}))
            clearExplicitVariants(children);
    }
}
function ensureGenerationProjectionSupplements(document) {
    if (document.kind !== "marketing" && document.kind !== "editorial")
        return;
    const profile = getArchetypeProfile(document.identity.archetypeId);
    const register = profile?.registers.find((candidate) => candidate.id === document.style.registerId);
    const blueprint = register?.layout.sectionBlueprint[document.kind] ?? [];
    const insert = (node) => {
        if (document.nodes.some((candidate) => candidate.component === node.component))
            return;
        const targetIndex = blueprint.indexOf(node.component);
        const insertionIndex = document.nodes.findIndex((candidate) => {
            const nodeIndex = blueprint.indexOf(candidate.component);
            return nodeIndex >= 0 && nodeIndex > targetIndex;
        });
        document.nodes.splice(insertionIndex < 0 ? document.nodes.length : insertionIndex, 0, node);
    };
    if (blueprint.includes("TelemetryRail")) {
        const telemetry = createRegisterTelemetryRail(document.style.registerId);
        if (telemetry)
            insert(telemetry);
    }
    if (blueprint.includes("DataFigure")) {
        insert(createRegisterDataFigure(document.style.registerId, document.kind, document.title ?? document.identity.archetypeId));
    }
    if (blueprint.includes("SceneField")) {
        const variants = {
            "museum-void": "museum-void", "arcade-neon": "arcade-neon", "atmospheric-cinematic": "atmospheric-cinematic", "wireframe-schematic": "wireframe-schematic",
            "plotter-classical": "plotter-field", "shader-maximal": "shader-field", "particle-swarm": "particle-swarm", "data-austere": "data-field",
        };
        insert({
            id: "scene_register",
            component: "SceneField",
            componentVersion: 1,
            variant: variants[document.style.registerId] ?? "museum-void",
            props: {
                heading: document.kind === "editorial" ? `${document.title} in three movements` : `Inside ${document.title}`,
                description: `Three views of ${document.title}.`,
                seed: `ASA-${safeId(`${document.style.registerId}-${document.kind}`).toUpperCase()}`,
                interactionHint: "Draw a new variation",
                chapters: [{ label: "01", title: "Origin" }, { label: "02", title: "Field" }, { label: "03", title: "Threshold" }],
            },
        });
    }
    if (blueprint.includes("FlowField")) {
        const variants = {
            incunabula: "incunabula-flow", "concrete-poetry": "concrete-calligram", "lab-demo": "lab-flow", "editorial-luxury": "contour-luxury",
        };
        insert({
            ...createRegisterFlowField(document.style.registerId, document.kind, {
                version: 1,
                pageKind: document.kind,
                product: document.title ?? document.identity.archetypeId,
                audience: "the intended reader",
                primaryGoal: document.title ?? "Present the governed page",
                primaryAction: { label: "Continue", href: "#continue" },
                facts: ["Every word remains selectable and in reading order."],
                sections: [{ id: "content", role: "content", purpose: "Governed projection", required: true }],
                constraints: [],
            }),
            variant: variants[document.style.registerId] ?? "incunabula-flow",
        });
    }
    if (blueprint.includes("SignalFrame")) {
        insert(createRegisterSignalFrame(document.style.registerId, document.kind, {
            version: 1,
            pageKind: document.kind,
            product: document.title ?? document.identity.archetypeId,
            audience: "the intended reader",
            primaryGoal: document.title ?? "Present the governed page",
            primaryAction: { label: "Continue", href: "#continue" },
            facts: ["The intact message remains readable beneath one controlled failure."],
            sections: [{ id: "content", role: "content", purpose: "Governed projection", required: true }],
            constraints: [],
        }));
    }
    if (blueprint.includes("DioramaStage")) {
        insert(createRegisterDioramaStage(document.style.registerId, document.kind, {
            version: 1,
            pageKind: document.kind,
            product: document.title ?? document.identity.archetypeId,
            audience: "the intended reader",
            primaryGoal: document.title ?? "Present the governed habitat",
            primaryAction: { label: "Continue", href: "#continue" },
            facts: ["The labelled habitat remains complete without motion."],
            sections: [{ id: "content", role: "content", purpose: "Governed habitat projection", required: true }],
            constraints: [],
        }));
    }
    if (blueprint.includes("InstrumentPanel")) {
        insert(createRegisterInstrumentPanel(document.style.registerId, document.kind, {
            version: 1,
            pageKind: document.kind,
            product: document.title ?? document.identity.archetypeId,
            audience: "the intended reader",
            primaryGoal: document.title ?? "Present the governed apparatus",
            primaryAction: { label: "Continue", href: "#continue" },
            facts: ["Every instrument exposes its measured state as text."],
            sections: [{ id: "content", role: "content", purpose: "Governed apparatus projection", required: true }],
            constraints: [],
        }));
    }
    if (blueprint.includes("MediaSection")) {
        insert({
            id: "media_register",
            component: "MediaSection",
            componentVersion: 1,
            variant: "split",
            props: { heading: document.kind === "editorial" ? "Constructed field" : "Functional form", caption: `A governed geometric study for ${document.title}.` },
        });
    }
    if (blueprint.includes("DataLedger")) {
        insert({
            id: "ledger_register",
            component: "DataLedger",
            componentVersion: 1,
            variant: "manifest",
            props: {
                heading: "System manifest",
                columns: ["Index", "Subject", "Status"],
                rows: [
                    ["01", document.title, "Documented"],
                    ["02", document.kind === "editorial" ? "Edition evidence" : "System evidence", "Verified"],
                    ["03", "Governed projection", "Current"],
                ],
            },
        });
    }
    if (blueprint.includes("StatBand")) {
        insert({
            id: "stats_register",
            component: "StatBand",
            componentVersion: 1,
            variant: document.style.axes.typographyContrast === "extreme" ? "monumental" : "inline",
            props: {
                heading: document.kind === "editorial" ? "Edition index" : "Signal index",
                items: [{ value: "03", label: "Signals" }, { value: "01", label: "System" }, { value: "V7", label: "Contract" }],
            },
        });
    }
    if (blueprint.includes("Gallery")) {
        insert({
            id: "gallery_register",
            component: "Gallery",
            componentVersion: 1,
            variant: "grid",
            props: { heading: "Selected fields" },
            slots: { items: [
                    { id: "gallery_field_01", component: "MediaSection", componentVersion: 1, props: { caption: `A governed study for ${document.title}.` } },
                    { id: "gallery_field_02", component: "MediaSection", componentVersion: 1, props: { caption: "A second view of the same semantic system." } },
                ] },
        });
    }
    if (blueprint.includes("Ticker")) {
        insert({
            id: "ticker_register",
            component: "Ticker",
            componentVersion: 1,
            variant: document.style.axes.motion === "expressive" ? "marquee" : "status",
            // Not document.title: the hero h1 is the product, and a strip that re-runs it trips the
            // display-copy duplicate gate (the same defect the seeded Ticker had).
            props: { label: "Current status", items: ["Sections indexed", "Governed projection", "System online"] },
        });
    }
    const intent = createDefaultArtistryIntent(document.identity.archetypeId, document.nodes, document.style.registerId);
    const pageKind = document.kind === "marketing" || document.kind === "editorial" ? document.kind : undefined;
    const requiredMoveId = pageKind ? register?.signatureMoveIds[pageKind] : undefined;
    const requiredMove = register?.artistry.signatureMoves.find((move) => move.id === requiredMoveId);
    document.artistry = requiredMove ? {
        ...intent,
        signatureMoveId: requiredMove.id,
        evidenceNodeIds: Object.keys(requiredMove.requiredVariants).flatMap((component) => {
            const node = document.nodes.find((candidate) => candidate.component === component);
            return node ? [node.id] : [];
        }),
    } : intent;
}
function projectDocument(document, archetypeId) {
    const projected = structuredClone(document);
    projected.id = `${safeId(document.id)}__projection_${safeId(archetypeId)}`;
    projected.identity = {
        archetypeId,
        designSystemId: `ds_visual_${safeId(archetypeId)}`,
        version: 1,
    };
    clearExplicitVariants(projected.nodes);
    const profile = getArchetypeProfile(archetypeId);
    const register = profile?.registers.find((candidate) => candidate.id === CANONICAL_REGISTER_BY_ARCHETYPE[archetypeId]) ?? profile?.registers[0];
    if (!register)
        throw new Error(`No governed register exists for visual projection ${archetypeId}.`);
    projected.style = resolveStyleCommitment(register);
    ensureGenerationProjectionSupplements(projected);
    return projected;
}
/**
 * Reproject one semantic document through every supported identity. The authored candidate
 * remains untouched; sibling projections discard explicit variants so each archetype's governed
 * recipes, not incompatible source choices, determine its composition.
 */
export function prepareV7VisualCandidateSet(document, prompt, currentDesignSystem, assets = []) {
    const currentArchetypeId = currentDesignSystem.meta.archetypeId;
    if (!getArchetypeProfile(currentArchetypeId)) {
        throw new Error(`No governed v7 profile exists for current archetype ${currentArchetypeId}.`);
    }
    const candidates = ARCHETYPE_PROFILES.flatMap((profile) => {
        const isCurrent = profile.archetypeId === currentArchetypeId;
        try {
            const candidateDocument = isCurrent ? structuredClone(document) : projectDocument(document, profile.archetypeId);
            ensureGenerationProjectionSupplements(candidateDocument);
            const archetype = getArchetype(profile.archetypeId);
            if (!archetype)
                throw new Error(`Archetype library is missing ${profile.archetypeId}.`);
            const designSystem = isCurrent
                ? currentDesignSystem
                : resolveDesignSystem(archetype, {
                    id: candidateDocument.identity.designSystemId,
                    prompt,
                });
            const compiled = compilePageDocument(candidateDocument);
            if (!compiled.ok || !compiled.page) {
                throw new Error(`Unable to compile ${profile.archetypeId} visual projection: ${compiled.diagnostics.map((item) => item.message).join("; ")}`);
            }
            const rendered = renderCompiledPage(compiled.page, designSystem, assets);
            return [{
                    candidateId: `candidate_${safeId(document.id)}_${safeId(profile.archetypeId)}`,
                    archetypeId: profile.archetypeId,
                    registerId: candidateDocument.style.registerId,
                    html: rendered.html,
                    staticAssessment: compiled.page.distinctiveness,
                    verifierRubric: profile.registers.find((register) => register.id === candidateDocument.style.registerId)?.verifierRubric ?? profile.verifierRubric,
                    document: candidateDocument,
                    designSystem,
                }];
        }
        catch (error) {
            // A comparison FOIL that cannot even be projected or compiled forfeits: it loses the
            // tournament by absence. Only the authored page itself is load-bearing — its failure is the
            // run's failure, so it keeps throwing. Before this distinction, one unprojectable family
            // out of twenty-four aborted every standalone run it was merely a foil in.
            if (isCurrent)
                throw error;
            return [];
        }
    });
    const current = candidates.find((candidate) => candidate.archetypeId === currentArchetypeId);
    if (!current)
        throw new Error(`Current archetype ${currentArchetypeId} is not in the visual candidate set.`);
    return { currentCandidateId: current.candidateId, candidates };
}
//# sourceMappingURL=visual-candidates.js.map