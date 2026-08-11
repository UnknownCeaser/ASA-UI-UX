import { Type } from "@sinclair/typebox";
import { V7_ICON_GLYPH_NAMES } from "./icon-glyphs.js";
import { V7_DRAWING_TOKENS } from "./drawing.js";
import { BACKGROUND_MEDIA_ASSET_SLOT, HERO_MEDIA_ASSET_SLOT, IMAGE_MEDIA_ASSET_SLOT, MEDIA_SECTION_ASSET_SLOT, } from "./asset-policy.js";
const Text = (maxLength = 2_000) => Type.String({ minLength: 1, maxLength });
/** Same shape as `schemas.ts`'s node Id: these become SVG element ids and edge endpoints. */
const Id = Type.String({ minLength: 1, maxLength: 128, pattern: "^[A-Za-z][A-Za-z0-9_-]*$" });
const Href = Type.String({
    minLength: 1,
    maxLength: 2_048,
    pattern: "^(?:/|#|https://|mailto:|tel:)",
});
const Action = Type.Object({ label: Text(120), href: Href }, { additionalProperties: false });
const Link = Type.Object({ label: Text(120), href: Href }, { additionalProperties: false });
/** The authored drawing vocabulary — see drawing.ts for why each exclusion is an exclusion. */
const DrawingToken = Type.Union(V7_DRAWING_TOKENS.map((token) => Type.Literal(token)));
const Coord = Type.Number({ minimum: -4, maximum: 4 });
const DrawingPoint = Type.Tuple([Coord, Coord]);
const DrawingPaint = Type.Object({
    fill: Type.Optional(DrawingToken),
    stroke: Type.Optional(DrawingToken),
    strokeWidth: Type.Optional(Type.Number({ minimum: 0, maximum: 0.5 })),
    opacity: Type.Optional(Type.Number({ minimum: 0, maximum: 1 })),
}, { additionalProperties: false });
const DrawingTransform = Type.Object({
    translate: Type.Optional(DrawingPoint),
    rotate: Type.Optional(Type.Number({ minimum: -360, maximum: 360 })),
    scale: Type.Optional(Type.Number({ minimum: 0.01, maximum: 8 })),
}, { additionalProperties: false });
const drawingBase = {
    id: Type.Optional(Id),
    paint: Type.Optional(DrawingPaint),
    transform: Type.Optional(DrawingTransform),
    jitter: Type.Optional(Type.Number({ minimum: 0, maximum: 0.25 })),
};
/** Arcs are absent on purpose: no flag-parsing ambiguity is allowed to reach the DOM. */
const DrawingCommand = Type.Union([
    Type.Object({ op: Type.Literal("M"), to: DrawingPoint }, { additionalProperties: false }),
    Type.Object({ op: Type.Literal("L"), to: DrawingPoint }, { additionalProperties: false }),
    Type.Object({ op: Type.Literal("Q"), control: DrawingPoint, to: DrawingPoint }, { additionalProperties: false }),
    Type.Object({ op: Type.Literal("C"), control1: DrawingPoint, control2: DrawingPoint, to: DrawingPoint }, { additionalProperties: false }),
    Type.Object({ op: Type.Literal("Z") }, { additionalProperties: false }),
]);
const DrawingShape = Type.Recursive((Self) => Type.Union([
    Type.Object({ kind: Type.Literal("group"), children: Type.Array(Self, { minItems: 1, maxItems: 64 }), ...drawingBase }, { additionalProperties: false }),
    Type.Object({ kind: Type.Literal("rect"), x: Coord, y: Coord, width: Coord, height: Coord, radius: Type.Optional(Type.Number({ minimum: 0, maximum: 2 })), ...drawingBase }, { additionalProperties: false }),
    Type.Object({ kind: Type.Literal("circle"), cx: Coord, cy: Coord, r: Coord, ...drawingBase }, { additionalProperties: false }),
    Type.Object({ kind: Type.Literal("ellipse"), cx: Coord, cy: Coord, rx: Coord, ry: Coord, ...drawingBase }, { additionalProperties: false }),
    Type.Object({ kind: Type.Literal("line"), x1: Coord, y1: Coord, x2: Coord, y2: Coord, ...drawingBase }, { additionalProperties: false }),
    Type.Object({ kind: Type.Literal("polyline"), points: Type.Array(DrawingPoint, { minItems: 2, maxItems: 64 }), ...drawingBase }, { additionalProperties: false }),
    Type.Object({ kind: Type.Literal("polygon"), points: Type.Array(DrawingPoint, { minItems: 3, maxItems: 64 }), ...drawingBase }, { additionalProperties: false }),
    Type.Object({ kind: Type.Literal("path"), commands: Type.Array(DrawingCommand, { minItems: 1, maxItems: 120 }), ...drawingBase }, { additionalProperties: false }),
]));
/** The nesting allow-list for Stack/Grid/Field child slots. Hand-maintained; the NESTING table in
 *  capability-parity.test.ts forces every catalog component to declare its membership explicitly —
 *  before that ratchet, Diagram was silently absent and nobody had decided it should be. */
export const ALL_COMPONENTS = [
    "Stack",
    "Grid",
    "Field",
    "Heading",
    "Text",
    "Button",
    "Link",
    "Icon",
    "Image",
    "Navbar",
    "Hero",
    "FeatureGrid",
    "EditorialMasthead",
    "StoryIndex",
    "ArticleBody",
    "CTA",
    "Footer",
    "MediaSection",
    "DataLedger",
    "StatBand",
    "Gallery",
    "Ticker",
    "TelemetryRail",
    "DataFigure",
    "SceneField",
    "FlowField",
    "SignalFrame",
    "DioramaStage",
    "InstrumentPanel",
    "Plate",
];
const primitive = (definition) => ({
    ...definition,
    role: "primitive",
    owner: "asa-ui",
    version: 1,
    lifecycle: "experimental",
});
const pattern = (definition) => ({
    ...definition,
    role: "pattern",
    owner: "asa-ui",
    version: 1,
    lifecycle: "experimental",
});
export const COMPONENT_DEFINITIONS = [
    primitive({
        name: "Stack",
        description: "Arranges governed children along one axis.",
        useWhen: "A slot needs explicit vertical or horizontal rhythm.",
        avoidWhen: "A semantic pattern already owns its internal layout.",
        propsSchema: Type.Object({
            gap: Type.Optional(Type.Union([Type.Literal("xs"), Type.Literal("sm"), Type.Literal("md"), Type.Literal("lg"), Type.Literal("xl")])),
            align: Type.Optional(Type.Union([Type.Literal("start"), Type.Literal("center"), Type.Literal("end"), Type.Literal("stretch")])),
        }, { additionalProperties: false }),
        defaults: { gap: "md", align: "stretch" },
        slots: {
            children: { description: "Ordered stack contents.", min: 1, max: 24, allowedComponents: ALL_COMPONENTS },
        },
        variants: [
            { id: "vertical", description: "Vertical flow." },
            { id: "horizontal", description: "Horizontal flow that wraps on narrow containers." },
        ],
        defaultVariant: "vertical",
        tokenDependencies: ["space.*"],
        accessibility: ["Does not alter child semantics or tab order."],
        responsive: ["Horizontal stacks wrap below 640px."],
        story: { group: "Primitives/Layout", examples: [{ gap: "md" }, { gap: "sm", align: "center" }] },
    }),
    primitive({
        name: "Grid",
        description: "Places governed children in a responsive semantic grid.",
        useWhen: "Several peer items need aligned columns.",
        avoidWhen: "Order or hierarchy is better expressed as a Stack.",
        propsSchema: Type.Object({
            columns: Type.Optional(Type.Integer({ minimum: 1, maximum: 6 })),
            gap: Type.Optional(Type.Union([Type.Literal("sm"), Type.Literal("md"), Type.Literal("lg")])),
        }, { additionalProperties: false }),
        defaults: { columns: 3, gap: "md" },
        slots: {
            children: { description: "Grid cells in reading order.", min: 1, max: 24, allowedComponents: ALL_COMPONENTS },
        },
        variants: [
            { id: "responsive", description: "Equal responsive columns." },
            { id: "asymmetric", description: "First cell receives stronger visual span." },
        ],
        defaultVariant: "responsive",
        tokenDependencies: ["grid.*", "space.*"],
        accessibility: ["DOM order remains the visual reading order."],
        responsive: ["Collapses to one column on narrow containers."],
        story: { group: "Primitives/Layout", examples: [{ columns: 3 }, { columns: 2, gap: "lg" }] },
    }),
    primitive({
        name: "Heading",
        description: "A semantic heading with governed scale and alignment.",
        useWhen: "A composed region needs an explicit heading in its outline.",
        avoidWhen: "A pattern already exposes its own headline property.",
        propsSchema: Type.Object({
            text: Text(400),
            level: Type.Optional(Type.Integer({ minimum: 1, maximum: 6 })),
            align: Type.Optional(Type.Union([Type.Literal("start"), Type.Literal("center"), Type.Literal("end")])),
        }, { additionalProperties: false }),
        defaults: { level: 2, align: "start" },
        slots: {},
        variants: [
            { id: "display", description: "Largest display treatment." },
            { id: "section", description: "Section heading treatment." },
            { id: "label", description: "Compact structural heading." },
        ],
        defaultVariant: "section",
        tokenDependencies: ["typography.*", "color.fg"],
        accessibility: ["Requires visible text and emits the requested semantic heading level."],
        responsive: ["Display size scales fluidly without clipping."],
        story: { group: "Primitives/Typography", examples: [{ text: "A governed heading", level: 2 }] },
    }),
    primitive({
        name: "Text",
        description: "A governed text block with readable measure.",
        useWhen: "Supporting copy needs a semantic paragraph.",
        avoidWhen: "Structured content belongs in a pattern property.",
        propsSchema: Type.Object({
            text: Text(8_000),
            tone: Type.Optional(Type.Union([Type.Literal("default"), Type.Literal("muted"), Type.Literal("accent")])),
        }, { additionalProperties: false }),
        defaults: { tone: "default" },
        slots: {},
        variants: [
            { id: "body", description: "Standard prose." },
            { id: "lede", description: "Prominent introductory prose." },
            { id: "caption", description: "Compact supporting copy." },
        ],
        defaultVariant: "body",
        tokenDependencies: ["typography.*", "color.*"],
        accessibility: ["Text remains selectable and uses a readable line length."],
        responsive: ["Measure is capped at 72 characters."],
        story: { group: "Primitives/Typography", examples: [{ text: "Governed body copy." }] },
    }),
    primitive({
        name: "Button",
        description: "A link action presented with button emphasis.",
        useWhen: "The page needs a clear navigation or conversion action.",
        avoidWhen: "The action mutates application state; that behaviour is outside the marketing slice.",
        propsSchema: Type.Object({
            label: Text(120),
            href: Href,
            intent: Type.Optional(Type.Union([Type.Literal("primary"), Type.Literal("secondary")])),
            size: Type.Optional(Type.Union([Type.Literal("small"), Type.Literal("medium"), Type.Literal("large")])),
        }, { additionalProperties: false }),
        defaults: { intent: "primary", size: "medium" },
        slots: {},
        variants: [
            { id: "solid", description: "Filled high-emphasis action." },
            { id: "outline", description: "Outlined secondary action." },
            { id: "text", description: "Low-chrome text action." },
        ],
        defaultVariant: "solid",
        tokenDependencies: ["color.*", "space.*", "radius.*", "motion.*"],
        accessibility: ["Visible focus state.", "Minimum 44px coarse-pointer target.", "Descriptive visible label."],
        responsive: ["Label wraps without clipping."],
        story: { group: "Primitives/Actions", examples: [{ label: "Get started", href: "#start" }] },
    }),
    primitive({
        name: "Link",
        description: "A governed semantic link with register-specific interaction treatment.",
        useWhen: "Navigation or prose needs a durable destination outside a pattern-owned link list.",
        avoidWhen: "The action mutates application state.",
        propsSchema: Type.Object({ label: Text(180), href: Href }, { additionalProperties: false }),
        defaults: {},
        slots: {},
        variants: [
            { id: "inline", description: "Readable inline link." },
            { id: "navigation", description: "Structural navigation link." },
            { id: "editorial", description: "Headline or story link." },
            { id: "utility", description: "Compact metadata or machine link." },
        ],
        defaultVariant: "inline",
        tokenDependencies: ["color.*", "typography.*", "motion.*"],
        accessibility: ["Visible focus indication.", "Destination remains understandable without surrounding decoration."],
        responsive: ["Long labels wrap without clipping."],
        story: { group: "Primitives/Actions", examples: [{ label: "Read the field report", href: "#report" }] },
    }),
    primitive({
        name: "Icon",
        description: "A governed vector glyph from the closed 48-name vocabulary, drawn in the register's own ink and stroke discipline.",
        useWhen: "A compact visual mark genuinely aids scanning — a wayfinding cue beside a label, a status mark beside a reading.",
        avoidWhen: "The icon would be the only meaning, or every sibling in a grid would carry one — matched icon rows are the template tell this catalog exists to avoid.",
        // The union over the vendored vocabulary is the governance: an invalid name is a schema
        // rejection at the tool boundary, never a blank box at render.
        propsSchema: Type.Object({
            glyph: Type.Union(V7_ICON_GLYPH_NAMES.map((name) => Type.Literal(name))),
        }, { additionalProperties: false }),
        defaults: {},
        slots: {},
        variants: [
            { id: "inline", description: "Text-height mark riding beside adjacent copy." },
            { id: "marker", description: "Standalone wayfinding mark at 1.75em." },
            { id: "plate", description: "Glyph seated on a token-drawn chip: the register's surface, radius, and border speak." },
        ],
        defaultVariant: "inline",
        tokenDependencies: ["color.*", "space.*", "radius.*"],
        accessibility: ["Decorative by contract: aria-hidden, never the only carrier of meaning.", "Adjacent text names what the glyph marks."],
        responsive: ["Sizes in em, so the glyph scales with the text it accompanies."],
        story: { group: "Primitives/Marks", examples: [{ glyph: "map-pin" }] },
    }),
    primitive({
        name: "Image",
        description: "A governed informative foreground image with durable provenance, focal treatment, caption, and credit.",
        useWhen: "Photography or illustration is visitor-facing evidence rather than decorative atmosphere.",
        avoidWhen: "The media is only a background treatment or motion is essential to the meaning.",
        propsSchema: Type.Object({
            caption: Type.Optional(Text(800)),
            credit: Type.Optional(Text(200)),
        }, { additionalProperties: false }),
        defaults: {},
        slots: {},
        assetSlots: { media: IMAGE_MEDIA_ASSET_SLOT },
        variants: [
            { id: "inline", description: "Image held to the governing reading measure." },
            { id: "full-bleed", description: "Image interrupts the page at full available width." },
            { id: "portrait", description: "Tall image and caption field." },
            { id: "thumbnail", description: "Compact supporting image." },
        ],
        defaultVariant: "inline",
        tokenDependencies: ["color.*", "space.*", "grid.*"],
        accessibility: ["Requires meaningful alternative text.", "Caption and credit remain selectable text."],
        responsive: ["Intrinsic dimensions reserve space.", "Focal point remains bounded at every viewport."],
        story: { group: "Primitives/Media", examples: [{ caption: "A governed foreground image." }] },
    }),
    pattern({
        name: "MediaSection",
        description: "A captioned, provenance-safe media field that can carry photography, illustration, or video.",
        useWhen: "A register calls for objective evidence, geometric art, or a cinematic panel.",
        avoidWhen: "The register is intentionally typographic and media-free.",
        propsSchema: Type.Object({
            heading: Type.Optional(Text(300)),
            caption: Text(800),
            credit: Type.Optional(Text(200)),
        }, { additionalProperties: false }),
        defaults: {},
        slots: {},
        assetSlots: { media: MEDIA_SECTION_ASSET_SLOT },
        variants: [
            { id: "inset", description: "Media held to the governing content measure." },
            { id: "split", description: "Media and caption occupy unequal adjacent fields." },
            { id: "full-bleed", description: "Media establishes a full-width visual interruption." },
        ],
        defaultVariant: "inset",
        tokenDependencies: ["color.*", "space.*", "grid.*"],
        accessibility: ["Requires meaningful alt text.", "Caption and credit remain selectable text."],
        responsive: ["Split media stacks in reading order below 760px.", "Intrinsic dimensions prevent layout shift."],
        story: { group: "Patterns/Media", examples: [{ heading: "Field evidence", caption: "An objective view of the system in use." }] },
    }),
    pattern({
        name: "DataLedger",
        description: "A bounded semantic table for manifests, terminal data, timetables, or pricing evidence.",
        useWhen: "Structured comparison or operational truth should drive the composition.",
        avoidWhen: "The content is narrative prose or decorative filler.",
        propsSchema: Type.Object({
            heading: Text(300),
            columns: Type.Array(Text(100), { minItems: 2, maxItems: 6 }),
            rows: Type.Array(Type.Array(Text(300), { minItems: 2, maxItems: 6 }), { minItems: 2, maxItems: 16 }),
            caption: Type.Optional(Text(500)),
        }, { additionalProperties: false }),
        defaults: {},
        slots: {},
        variants: [
            { id: "manifest", description: "Alignment-led Swiss manifest." },
            { id: "terminal", description: "High-density machine readout." },
            { id: "timetable", description: "Departure-board hierarchy." },
            { id: "pricing", description: "Spreadsheet-like commercial comparison." },
        ],
        defaultVariant: "manifest",
        tokenDependencies: ["color.*", "typography.*", "space.*", "grid.*"],
        accessibility: ["Uses table, caption, row, and column header semantics."],
        responsive: ["Scroll container preserves columns and exposes an accessible label."],
        story: { group: "Patterns/Data", examples: [{ heading: "System manifest", columns: ["Item", "Status"], rows: [["Schema", "Valid"], ["Renderer", "Ready"]] }] },
    }),
    pattern({
        name: "Diagram",
        /**
         * The catalog's answer to a spatial deliverable.
         *
         * Round 10's reviewers named four missing deliverables and two were spatial — "no floor map, no
         * route map". Nothing in the catalog could honestly render either: SceneField is a generative
         * field with a semantic seed, not a diagram, and binding a raster would leave the page asserting
         * a plan it cannot show. So a brief promising a floor plan had no truthful destination, and the
         * author's only remaining move was to describe one in prose.
         *
         * Geometry is authored, not generated: nodes carry normalized 0-100 coordinates and render as
         * deterministic SVG, so the same document always yields the same drawing and every mark in it is
         * editable text — the same commitment the rest of the engine makes about its output.
         */
        description: "An authored schematic — floor plans, routes, networks, and flows — drawn from normalized coordinates.",
        useWhen: "The brief promises a spatial or relational artifact: a map, a floor plan, a route, a topology.",
        avoidWhen: "The relationship is tabular (use DataLedger) or the geometry would have to be invented.",
        propsSchema: Type.Object({
            heading: Text(300),
            kind: Type.Union([Type.Literal("floorplan"), Type.Literal("route"), Type.Literal("network"), Type.Literal("flow")]),
            // Three is the floor for a drawing that reads as a plan rather than a label: two points are a
            // caption with a line through it. The artifact obligation gate reads the same number.
            nodes: Type.Array(Type.Object({
                id: Id,
                label: Text(120),
                x: Type.Number({ minimum: 0, maximum: 100 }),
                y: Type.Number({ minimum: 0, maximum: 100 }),
            }, { additionalProperties: false }), { minItems: 3, maxItems: 24 }),
            edges: Type.Optional(Type.Array(Type.Object({
                from: Id,
                to: Id,
                label: Type.Optional(Text(80)),
            }, { additionalProperties: false }), { maxItems: 40 })),
            regions: Type.Optional(Type.Array(Type.Object({
                id: Id,
                label: Text(120),
                x: Type.Number({ minimum: 0, maximum: 100 }),
                y: Type.Number({ minimum: 0, maximum: 100 }),
                w: Type.Number({ minimum: 1, maximum: 100 }),
                h: Type.Number({ minimum: 1, maximum: 100 }),
            }, { additionalProperties: false }), { maxItems: 12 })),
            legend: Type.Optional(Type.Array(Type.Object({ label: Text(80), marker: Text(24) }, { additionalProperties: false }), { maxItems: 8 })),
            caption: Type.Optional(Text(500)),
        }, { additionalProperties: false }),
        defaults: {},
        slots: {},
        variants: [
            { id: "schematic", description: "Neutral engineering schematic; hairline strokes and plotted nodes." },
            { id: "blueprint", description: "Drafting-table plan: inverted field, ruled grid, dimension ticks." },
            { id: "wayfinding", description: "Transit-map clarity; heavy strokes and named interchanges." },
            { id: "isometric", description: "Projected volumes for spatial plans read at an angle." },
        ],
        defaultVariant: "schematic",
        tokenDependencies: ["color.*", "typography.*", "space.*", "grid.*"],
        accessibility: [
            "The SVG carries role=img and an accessible name from the heading.",
            "An SVG <desc> names the places in reading order, because role=img hides the inner text from assistive tech.",
        ],
        responsive: ["Scales by viewBox; labels keep a floor size so a plan stays readable at narrow widths."],
        story: {
            group: "Patterns/Data",
            examples: [{
                    heading: "Ground floor",
                    kind: "floorplan",
                    nodes: [
                        { id: "n_desk", label: "Desks 1-12", x: 20, y: 30 },
                        { id: "n_quiet", label: "Quiet room", x: 70, y: 25 },
                        { id: "n_entry", label: "Entry", x: 45, y: 85 },
                    ],
                    edges: [{ from: "n_entry", to: "n_desk" }, { from: "n_entry", to: "n_quiet" }],
                }],
        },
    }),
    pattern({
        name: "StatBand",
        description: "A concise field of truthful metrics with register-governed hierarchy.",
        useWhen: "Two to six real values strengthen the narrative.",
        avoidWhen: "Numbers would be invented or ornamental.",
        propsSchema: Type.Object({
            heading: Type.Optional(Text(240)),
            items: Type.Array(Type.Object({ value: Text(80), label: Text(180) }, { additionalProperties: false }), { minItems: 2, maxItems: 6 }),
        }, { additionalProperties: false }),
        defaults: {},
        slots: {},
        variants: [
            { id: "inline", description: "Even horizontal metric band." },
            { id: "stacked", description: "Dense indexed metric stack." },
            { id: "monumental", description: "One dominant number establishes scale." },
        ],
        defaultVariant: "inline",
        tokenDependencies: ["color.*", "typography.*", "space.*"],
        accessibility: ["Labels remain adjacent to their values."],
        responsive: ["Metrics wrap without changing reading order."],
        story: { group: "Patterns/Data", examples: [{ items: [{ value: "12", label: "Registers" }, { value: "24", label: "Local fixtures" }] }] },
    }),
    pattern({
        name: "DataFigure",
        description: "A bounded, sourced data argument with direct labels, annotations, and a visible methodology note.",
        useWhen: "A quantitative comparison or trend is the page's evidence rather than supporting decoration.",
        avoidWhen: "Values are invented, cannot be sourced, or would be more honestly expressed as prose.",
        propsSchema: Type.Object({
            heading: Text(300),
            summary: Text(800),
            unit: Text(80),
            series: Type.Array(Type.Object({
                label: Text(120),
                value: Type.Number({ minimum: 0, maximum: 100 }),
                displayValue: Text(80),
                annotation: Type.Optional(Text(240)),
            }, { additionalProperties: false }), { minItems: 3, maxItems: 12 }),
            source: Text(300),
            methodology: Text(500),
        }, { additionalProperties: false }),
        defaults: {},
        slots: {},
        variants: [
            { id: "annotated-line", description: "A directly labelled newsroom trend with one explanatory callout." },
            { id: "small-multiples", description: "Comparable repeated plots using one shared quantitative scale." },
            { id: "scrolly", description: "A narrative figure whose ordered observations remain complete without motion." },
            { id: "annual-report", description: "A restrained institutional figure with tabular values and source rail." },
        ],
        defaultVariant: "annotated-line",
        tokenDependencies: ["color.*", "typography.*", "space.*", "grid.*", "motion.*"],
        accessibility: ["Every mark has adjacent DOM text.", "Source and methodology remain visible and selectable.", "The figure exposes a concise accessible summary."],
        responsive: ["Plots become a vertical sequence without changing comparison order.", "Scrolly motion is optional and the static state is complete."],
        story: { group: "Patterns/Data", examples: [{ heading: "Incident recovery", summary: "Median recovery time fell across four releases.", unit: "minutes", series: [{ label: "R1", value: 82, displayValue: "82 min" }, { label: "R2", value: 64, displayValue: "64 min" }, { label: "R3", value: 41, displayValue: "41 min", annotation: "Runbooks introduced" }], source: "ASA local fixture", methodology: "Normalized index; higher bars represent longer recovery time." }] },
    }),
    pattern({
        name: "SceneField",
        description: "A governed deterministic scene with a complete semantic and static fallback; authored documents provide intent and seed, never executable shader code.",
        useWhen: "A spatial or procedural composition is the page's primary evidence and must remain reproducible, inspectable, and useful without WebGL.",
        avoidWhen: "Ordinary media or data components can communicate the idea without a scene runtime.",
        propsSchema: Type.Object({
            eyebrow: Type.Optional(Text(60)),
            heading: Text(300),
            description: Text(800),
            seed: Text(80),
            interactionHint: Type.Optional(Text(180)),
            chapters: Type.Array(Type.Object({
                // Optional: the label is the chapter's index and only registers whose information model is an
                // enumeration carry one. The title is the content and stays required.
                label: Type.Optional(Text(80)),
                title: Text(180),
            }, { additionalProperties: false }), { minItems: 2, maxItems: 5 }),
        }, { additionalProperties: false }),
        defaults: {},
        slots: {},
        assetSlots: { background: BACKGROUND_MEDIA_ASSET_SLOT },
        variants: [
            { id: "museum-void", description: "Sparse luminous objects staged in a quiet cinematic volume." },
            { id: "arcade-neon", description: "Fast emissive lanes and threshold markers in a navigable arcade field." },
            { id: "atmospheric-cinematic", description: "Layered fog, depth planes, and a restrained narrative horizon." },
            { id: "wireframe-schematic", description: "Orthographic construction lines and labelled spatial coordinates." },
            { id: "plotter-field", description: "Seeded ink paths with deliberate voids and visible drawing provenance." },
            { id: "shader-field", description: "A saturated procedural field with a stable static color topology." },
            { id: "particle-swarm", description: "Rule-driven constellations that preserve readable negative space." },
            { id: "data-field", description: "Austere measured marks whose seed and parameters read as evidence." },
            { id: "depth-planes", description: "Receding perspective planes under a fog horizon with bounded pointer parallax." },
            { id: "liquid-chrome", description: "A seeded liquid-metal field of merging chrome forms with a stable specular topology." },
        ],
        defaultVariant: "museum-void",
        tokenDependencies: ["color.*", "typography.*", "space.*", "grid.*", "motion.*"],
        accessibility: ["Canvas pixels are decorative; the scene title, description, chapters, and controls are semantic DOM content.", "The static fallback is complete when canvas or WebGL is unavailable.", "Regeneration never steals focus and announces the new variation. The seed is provenance, carried on data-asa-scene-seed rather than shown as copy."],
        responsive: ["The semantic caption precedes the scene controls in reading order.", "Below 980px the scene becomes an in-flow field with bounded height and no overlay collisions.", "Reduced motion preserves one deterministic complete frame."],
        // The example is the register an author imitates, so it must model product copy. The previous one
        // ("A reproducible field generated from one visible seed") taught the leak that failed round 3.
        story: { group: "Patterns/Scene", examples: [{ eyebrow: "Field study", heading: "Signal garden", description: "Three views of how signals travel before anyone reads them.", seed: "ASA-0042", interactionHint: "Draw a new variation", chapters: [{ label: "01", title: "Origin" }, { label: "02", title: "Drift" }, { label: "03", title: "Return" }] }] },
    }),
    pattern({
        name: "FlowField",
        description: "A governed typographic field whose semantic prose flows around one bounded shape without pre-positioned glyph spans.",
        useWhen: "Typography, contour, and readable reflow are the primary composition rather than supporting copy.",
        avoidWhen: "A normal article column communicates the content without contour-aware composition.",
        propsSchema: Type.Object({
            heading: Text(300),
            text: Text(2_400),
            shapeLabel: Text(120),
            annotation: Type.Optional(Text(300)),
            interactionHint: Type.Optional(Text(180)),
        }, { additionalProperties: false }),
        defaults: {},
        slots: {},
        variants: [
            { id: "incunabula-flow", description: "Dense book-page prose poured around an illuminated initial." },
            { id: "concrete-calligram", description: "Sparse monochrome language whose negative space completes the shape." },
            { id: "lab-flow", description: "An annotated typography instrument exposing measure and reflow state." },
            { id: "contour-luxury", description: "Didone editorial copy following a restrained fashion silhouette." },
        ],
        defaultVariant: "incunabula-flow",
        tokenDependencies: ["color.*", "typography.*", "space.*", "grid.*", "motion.*"],
        accessibility: ["The complete passage remains selectable semantic DOM text.", "The contour is decorative and never carries unique meaning.", "The settled state is complete without pointer input or motion."],
        responsive: ["The contour becomes an in-flow figure below 760px while prose order remains unchanged.", "No word or glyph is absolutely positioned.", "Reduced motion disables displacement while preserving the composed wrap."],
        story: { group: "Patterns/Typography", examples: [{ heading: "Poured, not placed", text: "The paragraph knows where you are. Its measure changes around one governed shape while every sentence remains selectable and in reading order.", shapeLabel: "Contour 01", annotation: "One face · live measure" }] },
    }),
    pattern({
        name: "SignalFrame",
        description: "A deterministic signal-distortion frame with intact semantic copy and bounded decorative tearing.",
        useWhen: "A glitch register needs controlled corruption that makes an inferred intact grid visible beneath the failure.",
        avoidWhen: "Continuous noise would obscure information or ordinary media treatment is sufficient.",
        propsSchema: Type.Object({
            headline: Text(300),
            message: Text(900),
            signalId: Text(80),
            fragments: Type.Array(Text(160), { minItems: 2, maxItems: 6 }),
            interactionHint: Type.Optional(Text(180)),
        }, { additionalProperties: false }),
        defaults: {},
        slots: {},
        variants: [
            { id: "analog-decay", description: "Warm tape tracking, soft chroma drift, and restrained dropout." },
            { id: "digital-violence", description: "Hard macroblocks, channel separation, and abrupt sync fractures." },
            { id: "fashion-fracture", description: "A sparse premium field interrupted by one exact typographic break." },
            { id: "terminal-haunt", description: "A slow monochrome ghost signal with corrupted machine residue." },
        ],
        defaultVariant: "analog-decay",
        tokenDependencies: ["color.*", "typography.*", "space.*", "grid.*", "motion.*"],
        accessibility: ["Headline, message, fragments, and controls exist once in semantic DOM order.", "Decorative signal layers are hidden from assistive technology.", "Corruption never applies to body copy or focus outlines."],
        responsive: ["Fracture bands stay inside the frame and never force horizontal scrolling.", "Narrow layouts preserve the intact message before decorative fragments.", "Reduced motion renders one stable damaged frame."],
        story: { group: "Patterns/Signal", examples: [{ headline: "Signal lost. Good.", message: "The intact message remains readable beneath one controlled failure.", signalId: "0x07AF", fragments: ["SYNC / HOLD", "CHROMA +03", "FRAME 008"] }] },
    }),
    pattern({
        name: "DioramaStage",
        description: "A semantic layered habitat behind one governed glass plane, with deterministic depth, a labelled inhabitant, and a complete motionless tableau.",
        useWhen: "A contained world, visible depth planes, filtered light, and one gentle local interaction are the page's primary evidence.",
        avoidWhen: "A flat illustration or ordinary media frame can carry the idea without habitat depth or glass behavior.",
        propsSchema: Type.Object({
            heading: Text(300),
            description: Text(900),
            habitatId: Text(80),
            specimen: Type.Object({ commonName: Text(120), scientificName: Text(160) }, { additionalProperties: false }),
            depthLabels: Type.Array(Text(120), { minItems: 3, maxItems: 4 }),
            interactionHint: Type.Optional(Text(180)),
        }, { additionalProperties: false }),
        defaults: {},
        slots: {},
        variants: [
            { id: "abyssal-aqua", description: "Near-black ocean depth with sparse bioluminescent points and one slow leviathan silhouette." },
            { id: "victorian-terrarium", description: "Warm humid glass, condensation, layered moss, and a quietly living botanical specimen." },
            { id: "museum-habitat", description: "Painted natural-history horizon, brass specimen labels, and dust-mote stillness." },
            { id: "toy-diorama", description: "Saturated shoebox geometry, friendly inhabitants, and deliberate parallax whimsy." },
        ],
        defaultVariant: "abyssal-aqua",
        tokenDependencies: ["color.*", "typography.*", "space.*", "grid.*", "motion.*"],
        accessibility: ["The habitat title, description, specimen identity, planes, and control are semantic DOM content.", "Decorative depth planes and caustics are hidden from assistive technology.", "Reduced motion preserves a complete labelled tableau."],
        responsive: ["The specimen label and control remain outside the decorative glass stack.", "Depth collapses in scale, never in semantic order.", "The narrow tableau has a bounded height and no horizontal overflow."],
        story: { group: "Patterns/Scene", examples: [{ heading: "The reef after closing", description: "Three quiet planes hold one living specimen behind filtered glass.", habitatId: "HAB-07", specimen: { commonName: "Moon jelly", scientificName: "Aurelia aurita" }, depthLabels: ["Foreground kelp", "Midwater drift", "Painted horizon"], interactionHint: "Tap the glass gently" }] },
    }),
    pattern({
        name: "InstrumentPanel",
        description: "A bounded machine face with real labelled gauges, visible connected mechanisms, and one accessible heavy control.",
        useWhen: "Measured state, crafted material, and an exposed mechanism must form one intelligible interface rather than decorative machinery.",
        avoidWhen: "A normal statistic band or table communicates the state without a machine metaphor.",
        propsSchema: Type.Object({
            heading: Text(300),
            systemId: Text(80),
            description: Text(700),
            gauges: Type.Array(Type.Object({ label: Text(100), value: Text(80), unit: Text(40), position: Type.Number({ minimum: 0, maximum: 100 }) }, { additionalProperties: false }), { minItems: 2, maxItems: 4 }),
            mechanismLabels: Type.Array(Text(120), { minItems: 2, maxItems: 4 }),
            interactionHint: Type.Optional(Text(180)),
        }, { additionalProperties: false }),
        defaults: {},
        slots: {},
        variants: [
            { id: "patent-office", description: "Monochrome parchment instrument drawing with callout letters and restrained brass rules." },
            { id: "engine-room", description: "Soot-dark iron, working gauges, heat marks, rivets, and visible copper routes." },
            { id: "salon-opulent", description: "Walnut, oxblood, domed glass, and gilt furniture-grade machinery." },
            { id: "aetheric-weird", description: "Verdigris brass and teal-lit instruments measuring deliberately impossible states." },
        ],
        defaultVariant: "patent-office",
        tokenDependencies: ["color.*", "typography.*", "space.*", "grid.*", "motion.*"],
        accessibility: ["Every gauge exposes adjacent textual value and unit.", "The mechanism drawing is decorative; labels remain ordinary list content.", "The control has visible focus and announces its latched state."],
        responsive: ["Gauges reflow as complete labelled instruments.", "No dial or conduit obscures text at any viewport.", "Reduced motion settles every needle and gear into a complete state."],
        story: { group: "Patterns/Data", examples: [{ heading: "A most ingenious apparatus", systemId: "PAT-4271", description: "Three instruments expose the working state of the governed machine.", gauges: [{ label: "Boiler pressure", value: "82", unit: "psi", position: 68 }, { label: "Aether flux", value: "4.7", unit: "Mx", position: 44 }], mechanismLabels: ["Feed conduit", "Governor train"], interactionHint: "Engage the brass governor" }] },
    }),
    primitive({
        name: "Field",
        description: "Places governed children across the identity's column field with authored proportion.",
        useWhen: "The register's signature is an asymmetric relationship between two or three areas.",
        avoidWhen: "The children are peers of equal weight — that is a Grid.",
        propsSchema: Type.Object({
            // Spans are integers over the identity's declared column field, not free-form ratios or
            // percentages. That is what keeps the geometry validatable: `7fr 5fr` and `grid-column: 1/8`
            // are the same statement, and the compiler can check both against `layout.columns`.
            spans: Type.Array(Type.Integer({ minimum: 1, maximum: 12 }), { minItems: 2, maxItems: 6 }),
            gap: Type.Optional(Type.Union([Type.Literal("sm"), Type.Literal("md"), Type.Literal("lg")])),
            align: Type.Optional(Type.Union([
                Type.Literal("start"), Type.Literal("center"), Type.Literal("end"), Type.Literal("stretch"),
            ])),
        }, { additionalProperties: false }),
        defaults: { gap: "md", align: "stretch" },
        slots: {
            children: {
                description: "Field areas in reading order; one per declared span.",
                min: 2,
                max: 6,
                allowedComponents: ALL_COMPONENTS,
            },
        },
        variants: [
            { id: "flush", description: "Areas meet at the field's own gutter." },
            { id: "ruled", description: "A hairline rides the seam between spans." },
            { id: "stepped", description: "Successive areas drop by one rhythm step." },
        ],
        defaultVariant: "flush",
        tokenDependencies: ["space.*", "grid.*"],
        accessibility: ["DOM order is the reading order; spans change proportion, never sequence."],
        responsive: ["Spans collapse to full width in source order below the governed breakpoint."],
        story: { group: "Patterns/Layout", examples: [{ spans: [7, 5] }, { spans: [3, 6, 3] }] },
    }),
    pattern({
        name: "Gallery",
        description: "A governed collection of two to eight MediaSection children.",
        useWhen: "Several visual artifacts form evidence or a narrative sequence.",
        avoidWhen: "A single image can carry the point.",
        propsSchema: Type.Object({ heading: Type.Optional(Text(300)) }, { additionalProperties: false }),
        defaults: {},
        slots: { items: { description: "Captioned media in reading order.", min: 2, max: 8, allowedComponents: ["MediaSection"] } },
        variants: [
            { id: "grid", description: "Regular responsive gallery." },
            { id: "strip", description: "Horizontal editorial sequence." },
            { id: "collage", description: "Controlled overlapping field." },
        ],
        defaultVariant: "grid",
        tokenDependencies: ["space.*", "grid.*"],
        accessibility: ["DOM and visual reading order remain aligned."],
        responsive: ["Strip and collage recompose into a single sequence on narrow screens."],
        story: { group: "Patterns/Media", examples: [{ heading: "Selected evidence" }] },
    }),
    pattern({
        name: "Ticker",
        description: "A bounded announcement or status sequence with a complete reduced-motion state.",
        useWhen: "Time, edition, or machine status is part of the register's structure.",
        avoidWhen: "Motion would distract from long-form reading.",
        propsSchema: Type.Object({ items: Type.Array(Text(240), { minItems: 2, maxItems: 12 }), label: Type.Optional(Text(120)) }, { additionalProperties: false }),
        defaults: { label: "Updates" },
        slots: {},
        variants: [
            { id: "status", description: "Static compact status rail." },
            { id: "marquee", description: "Screen-native crawling announcement." },
            { id: "edition", description: "Formal edition or event strip." },
        ],
        defaultVariant: "status",
        tokenDependencies: ["color.*", "typography.*", "motion.*"],
        accessibility: ["Motion is decorative and duplicate announcements are hidden from assistive technology."],
        responsive: ["Reduced motion renders a static wrapping list."],
        story: { group: "Patterns/Status", examples: [{ items: ["Edition 01", "Updated 14:32", "All systems visible"] }] },
    }),
    pattern({
        name: "TelemetryRail",
        description: "A bounded semantic instrument rail for meaningful status, coordinates, and system state.",
        useWhen: "Operational readouts are part of the register signature and must remain selectable, accessible, and collision-testable.",
        avoidWhen: "The values are decorative filler or can be expressed as ordinary narrative copy.",
        propsSchema: Type.Object({
            label: Text(120),
            readouts: Type.Array(Type.Object({
                label: Text(80),
                value: Text(120),
                unit: Type.Optional(Text(40)),
            }, { additionalProperties: false }), { minItems: 2, maxItems: 6 }),
        }, { additionalProperties: false }),
        defaults: {},
        slots: {},
        variants: [
            { id: "avionics", description: "Calibrated acquisition readouts with a reserved instrument axis." },
            { id: "neon", description: "High-voltage channel and pulse readouts." },
            { id: "ice", description: "Restrained trust-zone and link-state readouts." },
            { id: "terminal", description: "Amber memory, channel, and readiness readouts." },
        ],
        defaultVariant: "avionics",
        tokenDependencies: ["color.*", "typography.*", "space.*", "grid.*"],
        accessibility: ["Uses an explicitly labelled aside and semantic definition list.", "Every visible readout remains selectable DOM text."],
        responsive: ["Readouts wrap as whole instruments and never overlay visitor copy."],
        story: { group: "Patterns/Status", examples: [{ label: "Flight telemetry", readouts: [{ label: "Azimuth", value: "031.4", unit: "deg" }, { label: "Range", value: "18.2", unit: "km" }] }] },
    }),
    pattern({
        name: "Navbar",
        description: "Primary site navigation with brand, links, and optional action.",
        useWhen: "A marketing page needs global orientation.",
        avoidWhen: "The surface is embedded or has no global navigation.",
        propsSchema: Type.Object({
            brand: Text(120),
            homeHref: Type.Optional(Href),
            // glyph is additive and optional (persisted documents stay valid) and drawn from the
            // closed vocabulary — the V6 "icon spine" registers are Navbar-driven, and this is the
            // governed vector answer to a promise the old prose notes could never render. The V6 ban
            // is on EMOJI nav icons; a register-conditioned glyph beside a visible label is the
            // archetype speaking.
            links: Type.Array(Type.Object({
                label: Text(120),
                href: Href,
                glyph: Type.Optional(Type.Union(V7_ICON_GLYPH_NAMES.map((name) => Type.Literal(name)))),
            }, { additionalProperties: false }), { minItems: 1, maxItems: 8 }),
            action: Type.Optional(Action),
        }, { additionalProperties: false }),
        defaults: { homeHref: "/" },
        slots: {},
        variants: [
            { id: "inline", description: "Brand, links, and action on one line." },
            { id: "dense-index", description: "Numbered, rule-separated index navigation." },
            { id: "centered-ornament", description: "Symmetric navigation with a centered brand." },
        ],
        defaultVariant: "inline",
        tokenDependencies: ["color.*", "typography.*", "space.*", "grid.*"],
        accessibility: ["Uses nav landmark with an accessible label.", "Preserves visible focus for every link."],
        responsive: ["Links wrap into a readable compact row below 720px."],
        story: {
            group: "Patterns/Navigation",
            examples: [{ brand: "ASA", links: [{ label: "Work", href: "#work" }], action: { label: "Start", href: "#start" } }],
        },
    }),
    pattern({
        name: "Hero",
        description: "Primary page proposition and conversion entry point.",
        useWhen: "The page needs one unmistakable opening message.",
        avoidWhen: "A dense application surface should lead with controls or status instead.",
        propsSchema: Type.Object({
            eyebrow: Type.Optional(Text(160)),
            headline: Text(500),
            body: Text(2_000),
            primaryAction: Action,
            secondaryAction: Type.Optional(Action),
            metric: Type.Optional(Type.Object({ value: Text(80), label: Text(160) }, { additionalProperties: false })),
        }, { additionalProperties: false }),
        defaults: {},
        slots: {},
        assetSlots: { media: HERO_MEDIA_ASSET_SLOT, background: BACKGROUND_MEDIA_ASSET_SLOT },
        variants: [
            { id: "split", description: "Copy and graphic/metric split." },
            { id: "data-led", description: "Dense proposition led by a live-looking metric." },
            { id: "poster", description: "Asymmetric graphic headline composition." },
            { id: "symmetric", description: "Centered ceremonial composition." },
        ],
        defaultVariant: "split",
        tokenDependencies: ["color.*", "typography.*", "space.*", "grid.*"],
        accessibility: ["Exactly one page-level h1.", "Actions remain keyboard accessible."],
        responsive: ["Split layouts become one column below 760px."],
        story: {
            group: "Patterns/Marketing",
            examples: [{ headline: "Compose with confidence", body: "A governed system for expressive pages.", primaryAction: { label: "Explore", href: "#features" } }],
        },
    }),
    pattern({
        name: "FeatureGrid",
        description: "A set of peer capabilities with bounded content.",
        useWhen: "Three to six benefits need scannable comparison.",
        avoidWhen: "The content is sequential or strongly hierarchical.",
        propsSchema: Type.Object({
            heading: Type.Optional(Text(300)),
            items: Type.Array(Type.Object(
            // glyph renders INLINE WITH the title, never icon-top: the "identical icon-top
            // feature-card triplet" is a named template cliché in both ASA's V6 bans and
            // Impeccable's battery, and the layout choice makes it structurally inexpressible.
            { title: Text(200), body: Text(1_200), badge: Type.Optional(Text(80)), glyph: Type.Optional(Type.Union(V7_ICON_GLYPH_NAMES.map((name) => Type.Literal(name)))) }, { additionalProperties: false }), { minItems: 2, maxItems: 6 }),
        }, { additionalProperties: false }),
        defaults: {},
        slots: {},
        variants: [
            { id: "cards", description: "Equal surface cards." },
            { id: "ruled-list", description: "Dense rule-separated index." },
            { id: "geometric", description: "Strong primary shapes and asymmetric spans." },
            { id: "ornamental", description: "Symmetric framed feature panels." },
        ],
        defaultVariant: "cards",
        tokenDependencies: ["color.*", "typography.*", "space.*", "radius.*", "grid.*"],
        accessibility: ["Uses a semantic list.", "Badges never carry the only meaning."],
        responsive: ["Items become a single column below 680px."],
        story: {
            group: "Patterns/Marketing",
            examples: [{ items: [{ title: "Valid", body: "Contracts reject broken combinations." }, { title: "Expressive", body: "Recipes preserve archetypal range." }] }],
        },
    }),
    pattern({
        name: "EditorialMasthead",
        description: "Publication identity and lead-story framing for editorial surfaces.",
        useWhen: "An article, magazine, or publication needs a clear issue and story hierarchy.",
        avoidWhen: "A conversion-led proposition is better expressed by Hero.",
        propsSchema: Type.Object({
            publication: Text(120),
            issue: Type.Optional(Text(120)),
            category: Type.Optional(Text(120)),
            headline: Text(500),
            deck: Text(2_000),
            byline: Text(200),
            publishedAt: Type.Optional(Text(120)),
        }, { additionalProperties: false }),
        defaults: {},
        slots: {},
        assetSlots: { background: BACKGROUND_MEDIA_ASSET_SLOT },
        variants: [
            { id: "modular-cover", description: "Strict modular cover with one controlled alignment break." },
            { id: "proof-cover", description: "Dense proof-sheet cover with visible issue metadata." },
            { id: "ceremonial-cover", description: "Symmetric edition framing on a central spine." },
        ],
        defaultVariant: "modular-cover",
        tokenDependencies: ["color.*", "typography.*", "space.*", "grid.*"],
        accessibility: ["Emits exactly one page-level heading.", "Byline and publication metadata remain selectable text."],
        responsive: ["Headline and metadata reflow without clipping below 760px."],
        story: {
            group: "Patterns/Editorial",
            examples: [{ publication: "Field Notes", issue: "No. 07", headline: "The shape of useful systems", deck: "A report on durable tools and the people who maintain them.", byline: "By ASA Editorial" }],
        },
    }),
    pattern({
        name: "StoryIndex",
        description: "A governed index of editorial stories with bounded summaries and provenance.",
        useWhen: "A publication needs a scannable set of related stories or issue contents.",
        avoidWhen: "Peer product benefits belong in FeatureGrid.",
        propsSchema: Type.Object({
            heading: Text(300),
            intro: Type.Optional(Text(1_200)),
            items: Type.Array(Type.Object({
                title: Text(300),
                summary: Text(1_200),
                href: Href,
                category: Type.Optional(Text(120)),
                date: Type.Optional(Text(120)),
            }, { additionalProperties: false }), { minItems: 2, maxItems: 12 }),
        }, { additionalProperties: false }),
        defaults: {},
        slots: {},
        variants: [
            { id: "ruled-index", description: "Calm modular index separated by disciplined rules." },
            { id: "proof-ledger", description: "Dense numbered ledger that exposes the editorial grid." },
            { id: "framed-index", description: "Symmetric contents list with restrained ornamental framing." },
        ],
        defaultVariant: "ruled-index",
        tokenDependencies: ["color.*", "typography.*", "space.*", "grid.*"],
        accessibility: ["Uses a semantic list and descriptive story links.", "Metadata never carries the only meaning."],
        responsive: ["Multi-column indices collapse into reading order below 760px."],
        story: {
            group: "Patterns/Editorial",
            examples: [{ heading: "Inside the issue", items: [{ title: "Tools that endure", summary: "How repairable systems earn trust.", href: "#tools" }, { title: "A visible archive", summary: "Making provenance part of the interface.", href: "#archive" }] }],
        },
    }),
    pattern({
        name: "ArticleBody",
        description: "Long-form editorial prose with a governed reading measure, section hierarchy, and bounded pull quotes.",
        useWhen: "A publication needs the complete body of a lead article rather than only a story index.",
        avoidWhen: "Short supporting copy or peer summaries belong in Text or StoryIndex.",
        propsSchema: Type.Object({
            heading: Text(500),
            kicker: Type.Optional(Text(120)),
            lede: Type.Optional(Text(2_000)),
            sections: Type.Array(Type.Object({
                heading: Text(300),
                paragraphs: Type.Array(Text(4_000), { minItems: 1, maxItems: 8 }),
                pullQuote: Type.Optional(Text(600)),
            }, { additionalProperties: false }), { minItems: 2, maxItems: 10 }),
            closingNote: Type.Optional(Text(1_200)),
        }, { additionalProperties: false }),
        defaults: {},
        slots: {},
        variants: [
            { id: "modular-essay", description: "Disciplined reading column with offset section metadata." },
            { id: "proof-columns", description: "Dense ledger-like prose with visible section rules and pull-quote collisions." },
            { id: "ceremonial-prose", description: "Centered lead and restrained long-form column aligned to a ceremonial spine." },
        ],
        defaultVariant: "modular-essay",
        tokenDependencies: ["color.*", "typography.*", "space.*", "grid.*"],
        accessibility: ["Uses an article landmark and sequential heading levels.", "Prose remains selectable at a readable measure."],
        responsive: ["Multi-column treatments collapse to one reading column below 760px."],
        story: {
            group: "Patterns/Editorial",
            examples: [{
                    heading: "The evidence stays visible",
                    lede: "An archive earns trust when readers can follow the path from claim to source.",
                    sections: [
                        { heading: "A public record", paragraphs: ["Provenance belongs in the reading experience, not behind an administrative screen."] },
                        { heading: "Designed to endure", paragraphs: ["Durable interfaces make change legible without erasing what came before."] },
                    ],
                }],
        },
    }),
    pattern({
        name: "CTA",
        description: "A focused conversion section near the end of a narrative page.",
        useWhen: "The page should culminate in one clear next step.",
        avoidWhen: "No honest next action exists.",
        propsSchema: Type.Object({ headline: Text(400), body: Type.Optional(Text(1_500)), primaryAction: Action }, { additionalProperties: false }),
        defaults: {},
        slots: {},
        assetSlots: { background: BACKGROUND_MEDIA_ASSET_SLOT },
        variants: [
            { id: "band", description: "Full-width conversion band." },
            { id: "boxed", description: "Contained high-contrast callout." },
            { id: "editorial", description: "Rule-led editorial close." },
        ],
        defaultVariant: "band",
        tokenDependencies: ["color.*", "typography.*", "space.*"],
        accessibility: ["Action text describes its destination."],
        responsive: ["Content and action stack below 640px."],
        story: { group: "Patterns/Marketing", examples: [{ headline: "Build the first page", primaryAction: { label: "Begin", href: "#begin" } }] },
    }),
    pattern({
        name: "Footer",
        description: "Site close with navigational and legal context.",
        useWhen: "The page needs durable secondary navigation and provenance.",
        avoidWhen: "The surface is an embedded fragment.",
        propsSchema: Type.Object({
            brand: Text(120),
            statement: Type.Optional(Text(600)),
            columns: Type.Array(Type.Object({ heading: Text(120), links: Type.Array(Link, { minItems: 1, maxItems: 10 }) }, { additionalProperties: false }), { minItems: 1, maxItems: 5 }),
            legal: Text(300),
        }, { additionalProperties: false }),
        defaults: {},
        slots: {},
        variants: [
            { id: "columns", description: "Conventional multi-column sitemap." },
            { id: "dense-index", description: "Everything-visible ruled index." },
            { id: "centered", description: "Symmetric restrained footer." },
        ],
        defaultVariant: "columns",
        tokenDependencies: ["color.*", "typography.*", "space.*", "grid.*"],
        accessibility: ["Uses a contentinfo landmark.", "Link groups have visible headings."],
        responsive: ["Columns collapse without changing link order."],
        story: {
            group: "Patterns/Navigation",
            examples: [{ brand: "ASA", columns: [{ heading: "Product", links: [{ label: "Overview", href: "/" }] }], legal: "© ASA" }],
        },
    }),
    pattern({
        name: "Plate",
        /**
         * The catalog's answer to "make a picture" — Rung 3 of docs/ASA_V8_LADDER.md.
         *
         * Nineteen archived V5 pages made their own textures with 512 SVG filter primitives between
         * them; a V7 author could express none of it, and the blinded human pass refused pages for
         * "weak abstract asset" while both arms held byte-identical plates. Every visual primitive in
         * the catalog until now BINDS a picture. This one MAKES one.
         *
         * Additive by construction, which is the whole design: the drawing lives in this component's
         * props and renders inside the standard wrapper, so no existing `asa-v7-*` selector dies and
         * the 353,840 bytes of register expression keep matching. Replacing a component's body with
         * geometry is the substitutive form, and it is what disqualified the geometric-floor proposal.
         *
         * Paint can only name a governed token, which is governance and also the anti-sameness
         * mechanism: a new component inherits no per-register CSS, so a primitive painted in literals
         * would render identically across all 96 registers and reintroduce the sameness it exists to
         * cure. Because 38 register scopes restate these tokens, a plate recolours per register with no
         * rule written for it, and `seed` supplies the continuous axis a closed vocabulary cannot.
         */
        description: "An authored drawing — abstract plates, marks, and figures composed from governed geometry.",
        useWhen: "The page needs a made image: a texture, an emblem, an abstract field, a constructed figure.",
        avoidWhen: "The subject is a photograph or a generated asset (bind it), or the drawing is a schematic (use Diagram).",
        propsSchema: Type.Object({
            /** A drawing is content, so it owes the same account of itself an image does. */
            alt: Text(300),
            /** Seeds every jitter in document order. Absent means no jitter resolves at all. */
            seed: Type.Optional(Type.Integer({ minimum: 0, maximum: 2147483647 })),
            shapes: Type.Array(DrawingShape, { minItems: 1, maxItems: 120 }),
        }, { additionalProperties: false }),
        defaults: {},
        slots: {},
        variants: [
            { id: "inset", description: "Held to the governing reading measure." },
            { id: "panel", description: "Drawn on its own surface with governed padding." },
            { id: "field", description: "Fills its box edge to edge as a ground." },
        ],
        defaultVariant: "inset",
        // Granted by the catalog, not by a register: drawing is a capability every archetype owns, and
        // gating it on 24 profiles opting in would hand the register the decision this returns.
        defaultRecipe: { defaultVariant: "inset", allowedVariants: ["inset", "panel", "field"], density: "balanced", emphasis: "graphic" },
        tokenDependencies: ["color.accent", "color.fg", "color.bg", "color.surface", "color.muted", "color.on-accent"],
        accessibility: [
            "Renders as role=img with the authored alt as its accessible name.",
            "Carries no text, so it never competes with the page's own type.",
        ],
        responsive: [
            "Drawn in a normalized [-1,1] field, so it scales with its box rather than reflowing.",
            "Deterministic: the same document and seed always render the same bytes.",
        ],
        story: {
            group: "Patterns/Visual",
            examples: [
                {
                    alt: "Three poured bars cooling on an iron field.",
                    seed: 7,
                    shapes: [{ kind: "rect", x: -0.6, y: -0.2, width: 1.2, height: 0.4, paint: { fill: "accent" } }],
                },
            ],
        },
    }),
];
function stable(value) {
    if (Array.isArray(value))
        return `[${value.map(stable).join(",")}]`;
    if (value && typeof value === "object") {
        return `{${Object.entries(value)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([key, child]) => `${JSON.stringify(key)}:${stable(child)}`)
            .join(",")}}`;
    }
    return JSON.stringify(value);
}
/** Stable browser-safe catalog fingerprint. This is a change detector/lock id, not a security hash. */
function fnv1a64(value) {
    let hash = 0xcbf29ce484222325n;
    for (let index = 0; index < value.length; index++) {
        hash ^= BigInt(value.charCodeAt(index));
        hash = BigInt.asUintN(64, hash * 0x100000001b3n);
    }
    return hash.toString(16).padStart(16, "0");
}
export class ComponentCatalog {
    #definitions;
    constructor(definitions = COMPONENT_DEFINITIONS) {
        const entries = definitions.map((definition) => [definition.name, definition]);
        if (new Set(entries.map(([name]) => name)).size !== entries.length)
            throw new Error("Duplicate v7 component definition.");
        this.#definitions = new Map(entries);
    }
    get(name) {
        return this.#definitions.get(name);
    }
    list() {
        return [...this.#definitions.values()].sort((a, b) => a.name.localeCompare(b.name));
    }
    lockfile() {
        const components = Object.fromEntries(this.list().map((definition) => [definition.name, definition.version]));
        const digestInput = this.list().map(({ propsSchema: _schema, ...definition }) => ({
            ...definition,
            propsSchema: _schema,
        }));
        return { schemaVersion: 1, digest: `fnv1a64:${fnv1a64(stable(digestInput))}`, components };
    }
    agentSummary() {
        return this.list().map((definition) => ({
            component: definition.name,
            role: definition.role,
            description: definition.description,
            useWhen: definition.useWhen,
            avoidWhen: definition.avoidWhen,
            variants: definition.variants.map((variant) => variant.id),
            slots: Object.fromEntries(Object.entries(definition.slots).map(([name, slot]) => [name, {
                    min: slot.min,
                    max: slot.max,
                    allowedComponents: slot.allowedComponents,
                }])),
            assetSlots: definition.assetSlots ?? {},
        }));
    }
}
export const V7_COMPONENT_CATALOG = new ComponentCatalog();
//# sourceMappingURL=catalog.js.map