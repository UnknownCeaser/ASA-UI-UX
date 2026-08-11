import { createDefaultArtistryIntent } from "./artistry.js";
import { getArchetypeProfile } from "./profiles.js";
import { CANONICAL_REGISTER_BY_ARCHETYPE, resolveStyleCommitment } from "./registers.js";
function fixtureStyle(archetypeId) {
    const profile = getArchetypeProfile(archetypeId);
    const register = profile?.registers.find((candidate) => candidate.id === CANONICAL_REGISTER_BY_ARCHETYPE[archetypeId]) ?? profile?.registers[0];
    if (!register)
        throw new Error(`No fixture register for ${archetypeId}.`);
    return resolveStyleCommitment(register);
}
export function marketingFixture(archetypeId = "swiss-modernist") {
    const nodes = [
        {
            id: "nav_main",
            component: "Navbar",
            componentVersion: 1,
            props: {
                brand: "ASA",
                links: [
                    { label: "System", href: "#system" },
                    { label: "Proof", href: "#system" },
                ],
                action: { label: "Build with v7", href: "#start" },
            },
        },
        {
            id: "hero_main",
            component: "Hero",
            componentVersion: 1,
            props: {
                eyebrow: "VERSION 07 / SYSTEM ONLINE",
                headline: "Expressive pages. Governed foundations.",
                body: "Agents compose with a deliberate vocabulary while ASA guarantees structure, accessibility, and reproducibility.",
                primaryAction: { label: "Inspect the system", href: "#system" },
                secondaryAction: { label: "Read the proof", href: "#system" },
                metric: { value: "10", label: "governed components in the first slice" },
            },
        },
        {
            id: "features_main",
            component: "FeatureGrid",
            componentVersion: 1,
            props: {
                heading: "One contract, several projections",
                items: [
                    { badge: "01", title: "Author", body: "The agent emits a versioned PageDocument, never implementation code." },
                    { badge: "02", title: "Compile", body: "The compiler resolves contracts, recipes, defaults, and diagnostics." },
                    { badge: "03", title: "Verify", body: "Mechanical checks run before visual judgement and targeted repair." },
                ],
            },
        },
        {
            id: "cta_main",
            component: "CTA",
            componentVersion: 1,
            props: {
                headline: "Build the first durable page.",
                body: "The source remains editable data. HTML is a reproducible artifact.",
                primaryAction: { label: "Begin", href: "#start" },
            },
        },
        {
            id: "footer_main",
            component: "Footer",
            componentVersion: 1,
            props: {
                brand: "ASA",
                statement: "A component-authored generation engine.",
                columns: [
                    { heading: "System", links: [{ label: "Components", href: "#system" }, { label: "Verification", href: "#system" }] },
                    { heading: "Project", links: [{ label: "Architecture", href: "/docs" }] },
                ],
                legal: "ASA v7 — deterministic where correctness matters.",
            },
        },
    ];
    return {
        schemaVersion: 3,
        id: `page_${archetypeId.replaceAll("-", "_")}`,
        kind: "marketing",
        identity: { archetypeId, designSystemId: "ds_v7_fixture", version: 1 },
        route: "/",
        title: "ASA v7 — Governed composition",
        style: fixtureStyle(archetypeId),
        artistry: createDefaultArtistryIntent(archetypeId, nodes, CANONICAL_REGISTER_BY_ARCHETYPE[archetypeId]),
        nodes,
    };
}
export function editorialFixture(archetypeId = "swiss-modernist") {
    const nodes = [
        {
            id: "nav_main",
            component: "Navbar",
            componentVersion: 1,
            props: {
                brand: "COMMON FIELD",
                links: [{ label: "Issue 07", href: "#issue" }, { label: "Stories", href: "#stories" }],
            },
        },
        {
            id: "masthead_main",
            component: "EditorialMasthead",
            componentVersion: 1,
            props: {
                publication: "Common Field",
                issue: "Edition 07 / Summer",
                category: "Systems & Material Culture",
                headline: "What we keep shapes what comes next.",
                deck: "A field guide to repairable tools, living archives, and the quiet infrastructure behind durable public life.",
                byline: "Edited by Mara Venn",
                publishedAt: "July 2026",
            },
        },
        {
            id: "stories_main",
            component: "StoryIndex",
            componentVersion: 1,
            props: {
                heading: "Inside edition seven",
                intro: "Six reports move from workshops and civic archives to landscapes where maintenance is treated as a creative practice.",
                items: [
                    { category: "Objects", title: "Tools that ask to be repaired", summary: "Inside three workshops designing the next life of everyday objects into the first one.", href: "#story-01", date: "12 min" },
                    { category: "Archives", title: "The evidence stays visible", summary: "A municipal archive turns provenance into a public interface instead of a hidden record.", href: "#story-02", date: "9 min" },
                    { category: "Land", title: "Reading a watershed slowly", summary: "Field researchers map seasonal change through patient, repeatable observation.", href: "#story-03", date: "15 min" },
                    { category: "Practice", title: "Maintenance as authorship", summary: "The people who keep systems alive describe care as a form of design intelligence.", href: "#story-04", date: "11 min" },
                ],
            },
        },
        {
            id: "footer_main",
            component: "Footer",
            componentVersion: 1,
            props: {
                brand: "Common Field",
                statement: "An independent journal of systems, objects, and public life.",
                columns: [{ heading: "Edition", links: [{ label: "Issue 07", href: "#issue" }, { label: "Story index", href: "#stories" }] }],
                legal: "Common Field — Edition 07.",
            },
        },
    ];
    return {
        schemaVersion: 3,
        id: `editorial_${archetypeId.replaceAll("-", "_")}`,
        kind: "editorial",
        identity: { archetypeId, designSystemId: "ds_v7_editorial_fixture", version: 1 },
        route: "/",
        title: "Common Field — Edition 07",
        style: fixtureStyle(archetypeId),
        artistry: createDefaultArtistryIntent(archetypeId, nodes, CANONICAL_REGISTER_BY_ARCHETYPE[archetypeId]),
        nodes,
    };
}
//# sourceMappingURL=fixtures.js.map