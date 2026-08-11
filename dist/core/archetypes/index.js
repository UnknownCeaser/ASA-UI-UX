/**
 * ASA — The Archetypes (creative-direction taxonomy)
 *
 * Hardcoded creative directions. Each is a complete brief: identity,
 * rule-breaking permissions, primitive dependencies, reference sites, and
 * signature techniques. The selection step (select.ts) scores ALL of them
 * against the user prompt and returns the top N for the vibe picker — so a
 * larger taxonomy means a better per-prompt fit, not more variants per batch.
 *
 * Each archetype's colorMood / typographyStance / layoutStance must have a
 * matching entry in the design-system tables (COLOR_BY_MOOD / TYPE_BY_STANCE /
 * LAYOUT_BY_STANCE) — the Record types enforce this at compile time, and
 * design-system.test.ts asserts every archetype resolves.
 */
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { archetypeFromFile, loadArchetypeDir } from "./loader.js";
// ─── 1. Editorial Kinetic ─────────────────────────────────────────────────────
export const EDITORIAL_KINETIC = {
    id: "editorial-kinetic",
    name: "Editorial Kinetic",
    description: "Long-form magazine scroll where massive serif typography IS the composition and reveals cinematically as you scroll.",
    permissions: [
        "violate-whitespace-discipline",
        "violate-motion-restraint",
        "allow-js-dependency",
    ],
    primitives: ["pretext", "css-only"],
    primitiveRequired: false,
    references: [
        {
            name: "The Pudding — longform",
            url: "https://pudding.cool",
            note: "Scroll-choreographed editorial reveals",
        },
        {
            name: "New York Times — Snow Fall",
            url: "https://www.nytimes.com/projects/2012/snow-fall/",
            note: "Text-as-hero, scroll-driven imagery",
        },
    ],
    techniques: [
        "Single Didone or display serif at 20vw+ sizing used as hero",
        "Scroll-linked reveals: text pulled in from edges as viewport advances",
        "Text flowing around an inset image (optional pretext)",
        "Numbered chapter markers, drop caps, explicit editorial rhythm",
        "Color treated as restraint — B&W with one warm accent",
    ],
    colorMood: "earth-riso",
    typographyStance: "serif-editorial",
    layoutStance: "editorial-scroll",
};
// ─── 2. Brutalist Maximalist ──────────────────────────────────────────────────
export const BRUTALIST_MAXIMALIST = {
    id: "brutalist-maximalist",
    name: "Brutalist Maximalist",
    description: "Info overload, raw borders, clashing typefaces, visible grid. Refuses every whitespace lecture the web has absorbed since 2015.",
    permissions: [
        "violate-whitespace-discipline",
        "violate-visual-hierarchy",
        "violate-single-accent-rule",
        "violate-saturation-ceiling",
        "allow-clashing-typography",
    ],
    primitives: ["css-only"],
    primitiveRequired: true,
    references: [
        {
            name: "Bloomberg Businessweek",
            url: "https://www.bloomberg.com/businessweek",
            note: "Dense typographic hierarchy, garish accent bars",
        },
        {
            name: "Arena.com",
            url: "https://www.are.na",
            note: "Visible grid, intentionally utilitarian",
        },
        {
            name: "Brutalist Websites",
            url: "https://brutalistwebsites.com",
        },
    ],
    techniques: [
        "Three+ fonts in the same viewport, intentionally clashing",
        "Raw 1px borders, zero border-radius, zero shadows",
        "Saturated primaries (#FF0000, #0000FF) used without apology",
        "Dense grid with visible gridlines, data-table aesthetics on a landing page",
        "Giant percentage values or numbers as decoration",
        "No py-24 whitespace macros — content packs edge to edge",
    ],
    colorMood: "clashing-maximal",
    typographyStance: "clashing-pairings",
    layoutStance: "packed-info-overload",
};
// ─── 3. Y2K / Vaporwave ───────────────────────────────────────────────────────
export const Y2K_VAPORWAVE = {
    id: "y2k-vaporwave",
    name: "Y2K / Vaporwave",
    description: "90s OS chrome, beveled buttons, liminal mall photography, chromatic aberration. The web before it got a design system.",
    permissions: [
        "violate-layout-stability",
        "allow-chromatic-aberration",
        "allow-marquee-and-legacy-tags",
        "allow-clashing-typography",
    ],
    primitives: ["css-only", "svg-filter"],
    primitiveRequired: false,
    references: [
        {
            name: "Cameron's World",
            url: "https://www.cameronsworld.net",
            note: "GeoCities collage at architectural scale",
        },
        {
            name: "Frog 98",
            url: "https://froggy98.net",
        },
        {
            name: "Y2K Aesthetic Institute",
            url: "https://y2kaestheticinstitute.tumblr.com",
        },
    ],
    techniques: [
        "Beveled / embossed buttons with chromed gradients",
        "Windows 9x / Mac OS 9 window chrome around content blocks",
        "Marquee or CSS-scrolling ticker, deliberately cheesy",
        "Chromatic aberration on text (RGB split via text-shadow or feOffset)",
        "Liminal mall / CGI render photography as hero",
        "Comic Sans or Impact sprinkled in — not ironically, committedly",
        "WordArt-style gradient + outline type",
    ],
    colorMood: "y2k-chrome",
    typographyStance: "chromatic-chrome",
    layoutStance: "scan-lines-chrome-frame",
};
// ─── 4. WebGL Experience ──────────────────────────────────────────────────────
export const WEBGL_EXPERIENCE = {
    id: "webgl-experience",
    name: "WebGL Experience",
    description: "A full-screen 3D scene the user navigates. UI lives inside the scene, not on top of it. Bruno Simon's portfolio is the north star.",
    permissions: [
        "violate-css-only-layout",
        "allow-js-dependency",
        "violate-layout-stability",
    ],
    primitives: ["threejs"],
    primitiveRequired: true,
    references: [
        {
            name: "Bruno Simon",
            url: "https://bruno-simon.com",
            note: "Drivable 3D portfolio, navigation IS the site",
        },
        {
            name: "Active Theory — case studies",
            url: "https://activetheory.net",
        },
        {
            name: "Lusion",
            url: "https://lusion.co",
        },
    ],
    techniques: [
        "Three.js scene filling viewport (no DOM chrome around it)",
        "Orbit controls or scroll-driven camera dolly",
        "Meaningful geometry: product as 3D object, not decoration",
        "DOM labels positioned via CSS3DRenderer or billboards",
        "Minimal 2D UI — only a cursor hint and scroll affordance",
        "postprocessing bloom or film grain for mood",
    ],
    colorMood: "void-plus-neon",
    typographyStance: "inside-the-scene",
    layoutStance: "full-bleed-3d",
};
// ─── 5. Generative / Procedural ───────────────────────────────────────────────
export const GENERATIVE_PROCEDURAL = {
    id: "generative-procedural",
    name: "Generative / Procedural",
    description: "Flow fields, particle systems, shader patterns. Code-as-art — every page load renders a different composition.",
    permissions: [
        "violate-css-only-layout",
        "allow-js-dependency",
        "violate-layout-stability",
    ],
    primitives: ["canvas", "threejs"],
    primitiveRequired: true,
    references: [
        {
            name: "Tyler Hobbs",
            url: "https://tylerxhobbs.com",
            note: "Flow fields, algorithmic composition",
        },
        {
            name: "DEC04D (Dmitry Kuzyanov)",
            url: "https://dec04d.com",
        },
        {
            name: "Generative hut",
            url: "https://generativehut.com",
        },
    ],
    techniques: [
        "Canvas animation loop with perlin/simplex noise driving motion",
        "Particle systems reacting to cursor proximity",
        "Fragment shader background (GLSL) for organic texture",
        "Color palette sampled programmatically (hue rotation over time)",
        "Sparse typography overlaid on algorithmic canvas",
        "Each reload: new seed, visibly different composition",
    ],
    colorMood: "monochrome-accent",
    typographyStance: "serif-or-display-heavy",
    layoutStance: "full-bleed-3d",
};
// ─── 6. Collage Motion ────────────────────────────────────────────────────────
export const COLLAGE_MOTION = {
    id: "collage-motion",
    name: "Collage Motion",
    description: "Layered cutout photography, torn paper textures, elements drifting and rotating on scroll. Print-magazine collage made kinetic.",
    permissions: [
        "violate-grid-alignment",
        "violate-motion-restraint",
        "allow-js-dependency",
    ],
    primitives: ["remotion", "css-only"],
    primitiveRequired: false,
    references: [
        {
            name: "Pentagram — studio work",
            url: "https://www.pentagram.com/work",
        },
        {
            name: "It's Nice That",
            url: "https://www.itsnicethat.com",
        },
        {
            name: "Readymag showcase",
            url: "https://readymag.com/examples",
        },
    ],
    techniques: [
        "Cutout PNG subjects with drop shadows layered via z-index",
        "Torn-paper / tape / staple textures as decorative frame",
        "Scroll-linked rotation (-8deg to +8deg) on collage layers",
        "Parallax drift: foreground / midground / background at different speeds",
        "Handwritten annotations overlapping formal type",
        "Optional Remotion composition for a 2s hero loop",
    ],
    colorMood: "photo-led",
    typographyStance: "hand-torn",
    layoutStance: "torn-layered-collage",
};
// ─── 7. Terminal Interactive ──────────────────────────────────────────────────
export const TERMINAL_INTERACTIVE = {
    id: "terminal-interactive",
    name: "Terminal Interactive",
    description: "ASCII art, monospace everything, green phosphor on black, keyboard-driven navigation. A site that feels like you SSH'd into it.",
    permissions: [
        "violate-visual-hierarchy",
        "violate-saturation-ceiling",
    ],
    primitives: ["css-only"],
    primitiveRequired: true,
    references: [
        {
            name: "motherfuckingwebsite.com",
            url: "https://motherfuckingwebsite.com",
            note: "The platonic ideal of refusal",
        },
        {
            name: "hackertyper.net",
            url: "https://hackertyper.net",
        },
        {
            name: "txti.es",
            url: "https://txti.es",
        },
    ],
    techniques: [
        "Single monospace font (IBM Plex Mono, JetBrains Mono, VT323)",
        "Green #00FF41 on #000 — or amber #FFB000 for CRT variant",
        "ASCII art hero (figlet-generated or hand-drawn banners)",
        "Blinking cursor, typewriter effect on headline",
        "Keyboard shortcuts visible inline ([J]/[K] to navigate)",
        "CRT scanline + subtle vignette via CSS gradient overlay",
        "Menu as `> ls` style prompt with numbered options",
    ],
    colorMood: "phosphor-terminal",
    typographyStance: "monospace-terminal",
    layoutStance: "packed-info-overload",
};
// ─── 8. Glitch / Broken ───────────────────────────────────────────────────────
export const GLITCH_BROKEN = {
    id: "glitch-broken",
    name: "Glitch / Broken",
    description: "Intentional distortion, chromatic split, layout fracture, random offsets. The page looks like it's failing — beautifully.",
    permissions: [
        "violate-layout-stability",
        "violate-grid-alignment",
        "allow-chromatic-aberration",
        "allow-js-dependency",
    ],
    primitives: ["svg-filter", "css-only"],
    primitiveRequired: false,
    references: [
        {
            name: "Off-White — archive",
            url: "https://www.off---white.com",
        },
        {
            name: "Glitché",
            url: "https://glitche.com",
        },
        {
            name: "Diesel — campaigns",
            url: "https://www.diesel.com",
        },
    ],
    techniques: [
        "SVG feDisplacementMap + feTurbulence filter on hero text",
        "Chromatic RGB split on headlines (three offset clones: red/green/blue)",
        "Random text-offset on hover — characters jitter ±4px independently",
        "Layout that occasionally reloads misaligned (CSS keyframe fracture)",
        "Datamosh-style background images (compression artifact aesthetic)",
        "Oversized quotation marks or symbols as structural breakers",
    ],
    colorMood: "rgb-split",
    typographyStance: "distressed-glitch",
    layoutStance: "fractured",
};
// ─── 9. Liquid Text ───────────────────────────────────────────────────────────
export const LIQUID_TEXT = {
    id: "liquid-text",
    name: "Liquid Text",
    description: "Text as protagonist — flows around shapes, reacts to cursor and scroll, sometimes to device tilt. Pretext's showcase archetype.",
    permissions: [
        "violate-rectangular-text-flow",
        "violate-css-only-layout",
        "allow-js-dependency",
    ],
    primitives: ["pretext"],
    primitiveRequired: true,
    references: [
        {
            name: "Pretext — dragon demo",
            url: "https://chenglou.me/pretext/dragon",
            note: "Text flowing around an 80-segment animated SVG at 60fps",
        },
        {
            name: "Pretext — justification comparison",
            url: "https://chenglou.me/pretext/justification-comparison/",
        },
        {
            name: "Cheng Lou — notes",
            url: "https://chenglou.me",
        },
    ],
    techniques: [
        "Pretext wrapping body text around a moving SVG shape",
        "Cursor-reactive reflow — paragraph shifts as pointer enters",
        "Device-tilt letter physics (letters settle to one side)",
        "Variable-width line layout (each row a different measure)",
        "Single serif or display face carrying the entire composition",
        "Silent restraint elsewhere — all visual energy goes to typography",
    ],
    colorMood: "monochrome-accent",
    typographyStance: "serif-or-display-heavy",
    layoutStance: "centered-with-interactive-zones",
};
// ─── 10. Swiss Modernist ──────────────────────────────────────────────────────
export const SWISS_MODERNIST = {
    id: "swiss-modernist",
    name: "Swiss Modernist",
    description: "International Typographic precision — a visible mathematical grid, neutral Helvetica, flush-left text, and one decisive red. Restraint as the statement.",
    permissions: [],
    primitives: ["css-only"],
    primitiveRequired: false,
    references: [
        { name: "Josef Müller-Brockmann", url: "https://en.wikipedia.org/wiki/Josef_Müller-Brockmann", note: "Grid systems, objective typography" },
        { name: "Grid systems in graphic design", url: "https://en.wikipedia.org/wiki/Grid_(graphic_design)" },
    ],
    techniques: [
        "Strict modular column grid, alignment visible through rigor not borders",
        "Helvetica / Akzidenz Grotesk only — neutral, tight, objective",
        "Flush-left, ragged-right body; no centered text",
        "A single Swiss red (#d50000) as the only accent, used sparingly",
        "Mathematical whitespace — margins and leading on a baseline rhythm",
        "Objective photography placed inside grid cells, never decoration",
    ],
    colorMood: "swiss-signal",
    typographyStance: "grotesk-swiss",
    layoutStance: "swiss-grid",
};
// ─── 11. Neubrutalism Pop ─────────────────────────────────────────────────────
export const NEUBRUTALISM_POP = {
    id: "neubrutalism-pop",
    name: "Neubrutalism Pop",
    description: "Thick black borders, hard offset shadows, flat bright blocks, chunky type. Playful, loud, and unmistakably clickable — brutalism with candy.",
    permissions: [
        "violate-saturation-ceiling",
        "violate-single-accent-rule",
    ],
    primitives: ["css-only"],
    primitiveRequired: false,
    references: [
        { name: "Gumroad", url: "https://gumroad.com", note: "Flat brights, chunky borders, playful blocks" },
        { name: "Neubrutalism collection", url: "https://www.awwwards.com/awwwards/collections/neubrutalism/" },
    ],
    techniques: [
        "2–3px solid black borders on every block",
        "Hard offset shadows with zero blur (e.g. box-shadow: 6px 6px 0 #000)",
        "Flat, saturated fills — no gradients, no soft shadows",
        "Chunky bold grotesk headlines, oversized",
        "Buttons that visibly 'press' (translate + shadow collapse on :active)",
        "Sticker-like badges and tags rotated a few degrees",
    ],
    colorMood: "pop-primary",
    typographyStance: "grotesk-heavy",
    layoutStance: "hard-shadow-cards",
};
// ─── 12. Bauhaus Constructivist ───────────────────────────────────────────────
export const BAUHAUS_CONSTRUCTIVIST = {
    id: "bauhaus-constructivist",
    name: "Bauhaus Constructivist",
    description: "Primary-color geometric blocks, circles/triangles/squares as structure, diagonal axes and rotated type. Form follows function, loudly.",
    permissions: [
        "violate-grid-alignment",
        "violate-single-accent-rule",
    ],
    primitives: ["css-only"],
    primitiveRequired: false,
    references: [
        { name: "Bauhaus", url: "https://www.bauhaus.de", note: "Geometric primitives, primary palette" },
        { name: "Constructivism", url: "https://en.wikipedia.org/wiki/Constructivism_(art)", note: "Diagonal, dynamic composition" },
    ],
    techniques: [
        "Red / blue / yellow geometric blocks against warm white + black",
        "Circles, triangles, squares as load-bearing layout elements",
        "Diagonal type and rotated compositional axes (asymmetric balance)",
        "Futura-style geometric sans for headers",
        "Thick black keylines and rules dividing zones",
        "Overlapping primitives with flat color, no gradients",
    ],
    colorMood: "bauhaus-primary",
    typographyStance: "geometric-grotesk",
    layoutStance: "diagonal-constructivist",
};
// ─── 13. Art Deco Luxe ────────────────────────────────────────────────────────
export const ART_DECO_LUXE = {
    id: "art-deco-luxe",
    name: "Art Deco Luxe",
    description: "Black and gold, axial symmetry, sunburst and ziggurat motifs, fine hairline ornament. 1920s glamour rendered in crisp vector.",
    permissions: [],
    primitives: ["css-only", "svg-filter"],
    primitiveRequired: false,
    references: [
        { name: "The Great Gatsby (2013) titles", url: "https://www.artofthetitle.com/title/the-great-gatsby/" },
        { name: "Art Deco", url: "https://en.wikipedia.org/wiki/Art_Deco" },
    ],
    techniques: [
        "Symmetrical, axial composition — centered and mirrored",
        "Gold gradient linework and hairline frames on near-black",
        "Sunburst / fan / ziggurat geometric motifs as ornament",
        "High-contrast geometric deco display caps with thin strokes",
        "Cream + gold + black palette, restrained and rich",
        "Double hairline rules and stepped borders",
    ],
    colorMood: "noir-gold",
    typographyStance: "deco-display",
    layoutStance: "symmetrical-ornament",
};
// ─── 14. Cyberpunk HUD ────────────────────────────────────────────────────────
export const CYBERPUNK_HUD = {
    id: "cyberpunk-hud",
    name: "Cyberpunk HUD",
    description: "Near-black canvas with magenta/cyan neon, corner HUD brackets, faux telemetry readouts and scanning glow. A site that feels like a heads-up display.",
    permissions: [
        "violate-saturation-ceiling",
        "allow-chromatic-aberration",
        "allow-js-dependency",
    ],
    primitives: ["canvas", "svg-filter"],
    primitiveRequired: false,
    references: [
        { name: "Cyberpunk 2077", url: "https://www.cyberpunk.net", note: "HUD framing, neon, telemetry" },
        { name: "Active Theory", url: "https://activetheory.net" },
    ],
    techniques: [
        "Corner HUD brackets and framed readout panels around content",
        "Magenta (#ff2bd6) + cyan (#36e0ff) neon on near-black",
        "Faux telemetry: coordinates, percentages, status ticks",
        "Wide techno display + monospace data labels",
        "Scanning glow / flicker on hover; chromatic split on key headlines",
        "Animated grid or particle canvas background",
    ],
    colorMood: "neon-hud",
    typographyStance: "techno-mono",
    layoutStance: "hud-overlay",
};
// ─── 15. Soft Organic ─────────────────────────────────────────────────────────
export const SOFT_ORGANIC = {
    id: "soft-organic",
    name: "Soft Organic",
    description: "Morphing blob shapes, pastel aurora gradients, gooey merges and generous rounding. Calm, friendly, and quietly alive.",
    permissions: [
        "violate-motion-restraint",
    ],
    primitives: ["css-only", "svg-filter"],
    primitiveRequired: false,
    references: [
        { name: "Stripe (gradients)", url: "https://stripe.com", note: "Soft aurora gradient surfaces" },
        { name: "Spline", url: "https://spline.design", note: "Soft 3D / organic forms" },
    ],
    techniques: [
        "Organic blob shapes via animated border-radius percentages",
        "Soft pastel aurora gradients as backgrounds",
        "Gooey SVG filter (feGaussianBlur + feColorMatrix) to merge shapes",
        "Generous rounded radii on every surface",
        "Slow floating / drifting motion (respecting reduced-motion)",
        "Rounded humanist type, airy spacing, soft layered shadows",
    ],
    colorMood: "pastel-aurora",
    typographyStance: "rounded-humanist",
    layoutStance: "blob-organic",
};
// ─── 16. Newsprint Broadsheet ─────────────────────────────────────────────────
export const NEWSPRINT_BROADSHEET = {
    id: "newsprint-broadsheet",
    name: "Newsprint Broadsheet",
    description: "A printed newspaper on the web — blackletter masthead, justified multi-column body, halftone images, datelines and drop caps on aged paper.",
    permissions: [
        "violate-whitespace-discipline",
    ],
    primitives: ["css-only"],
    primitiveRequired: false,
    references: [
        { name: "The New York Times (print)", url: "https://www.nytimes.com" },
        { name: "Newspaper Club", url: "https://www.newspaperclub.com", note: "Real newsprint layout grammar" },
    ],
    techniques: [
        "Blackletter masthead inside a ruled nameplate",
        "Multi-column justified body via CSS columns, hairline column rules",
        "Halftone / duotone images with caption credits",
        "Bylines, datelines, and 'continued on…' jumps",
        "Drop caps opening sections; stamp-red kicker labels",
        "Aged paper background (#efe9dd), ink black body",
    ],
    colorMood: "newsprint",
    typographyStance: "blackletter-news",
    layoutStance: "broadsheet-columns",
};
// ─── 17. Data Editorial ───────────────────────────────────────────────────────
export const DATA_EDITORIAL = {
    id: "data-editorial",
    name: "Data Editorial",
    description: "Charts as the hero — annotated data visualizations, modular stat cards, big numeric callouts and small-multiples. Information-is-beautiful journalism.",
    permissions: [
        "violate-visual-hierarchy",
        "allow-js-dependency",
    ],
    primitives: ["canvas", "css-only"],
    primitiveRequired: false,
    references: [
        { name: "The Pudding", url: "https://pudding.cool", note: "Data-driven visual essays" },
        { name: "Information is Beautiful", url: "https://informationisbeautiful.net" },
    ],
    techniques: [
        "An annotated chart (line / bar / area) as the hero element",
        "Modular card grid of stats and small-multiples",
        "Big numeric callouts with units and tabular figures",
        "A single data accent color; grotesk labels, sourced footnotes",
        "Inline sparklines within running text",
        "Direct labeling on charts instead of detached legends",
    ],
    colorMood: "data-ink",
    typographyStance: "grotesk-swiss",
    layoutStance: "dashboard-modular",
};
// ─── 18. Mythic Fantasy ───────────────────────────────────────────────────────
export const FANTASY_MYTHIC = {
    id: "fantasy-mythic",
    name: "Mythic Fantasy",
    description: "A living illustrated fantasy world — a painted vista breathing with drifting mist and rising embers, crowned by a mythic creature. The identity only reads as real because it MOVES.",
    permissions: [
        "violate-motion-restraint",
        "allow-js-dependency",
        "violate-css-only-layout",
        "allow-chromatic-aberration",
    ],
    primitives: ["canvas", "css-only"],
    primitiveRequired: true,
    // Rig-optional: the identity is guaranteed by the cinemagraph; the cursor-following creature is an
    // enhancement that upgrades it when a rig backend is available, and degrades cleanly when it isn't.
    requiredAssets: ["cinemagraph"],
    references: [
        { name: "League of Legends — splash art", url: "https://www.leagueoflegends.com/en-us/champions/", note: "Painted key-art with atmospheric depth and motion-implied lighting" },
        { name: "Elden Ring — key art", url: "https://en.bandainamcoent.eu/elden-ring/elden-ring", note: "Epic mythic tableau, ember-lit gloom" },
        { name: "Studio Ghibli — background painting", url: "https://www.ghibli.jp/works/", note: "Living painted vistas, breathing foliage and sky" },
        { name: "Hollow Knight", url: "https://www.hollowknight.com", note: "Atmospheric hand-painted world with drifting particles" },
    ],
    techniques: [
        "The hero MUST be a Scopper cinemagraph of a painted key-art vista (generate_cinemagraph) — drifting mist, a whole-scene breathe, a slow camera push, an ember-lit atmosphere",
        "OPTIONAL enhancement: if a rig backend is available, add a rigged mythic creature (add_interactive_character) that follows the pointer — bind wing/head param to pointer:x/y; otherwise a bespoke Picasso creature composited into the tableau",
        "A slow Ken-Burns orbit/drift push into the tableau as the signature camera move (generate_cinemagraph cameraMove: 'orbit' or 'push-in')",
        "Arcane accent glow (halo/bloom page-filter) on runic display capitals",
        "Heraldic centered title in an engraved uncial/Trajan display inside a hairline ornamental cartouche",
        "Ember-gold sparks rising; reduced-motion holds the painted poster frame",
    ],
    colorMood: "arcane-ember",
    typographyStance: "fantasy-uncial",
    layoutStance: "mythic-tableau",
};
// ─── 19. Living Poster ────────────────────────────────────────────────────────
export const LIVING_POSTER = {
    id: "living-poster",
    name: "Living Poster",
    description: "A cinematic motion-poster — a letterboxed hero cinemagraph with a deliberate Ken-Burns push and a rack-focus depth-of-field pull, a lower-third title and a mono credit block. A film poster that breathes; it cannot ship as a still.",
    permissions: [
        "violate-motion-restraint",
        "allow-js-dependency",
        "violate-whitespace-discipline",
    ],
    primitives: ["css-only"],
    primitiveRequired: true,
    requiredAssets: ["cinemagraph"],
    references: [
        { name: "A24 — film sites", url: "https://a24films.com", note: "Restrained cinematic title art, letterbox framing" },
        { name: "Saul Bass — title design", url: "https://www.artofthetitle.com/designer/saul-bass/", note: "Bold typographic poster composition" },
        { name: "Watchmen — opening titles", url: "https://www.artofthetitle.com/title/watchmen/", note: "Motion-poster tableau, slow reveals" },
    ],
    techniques: [
        "The hero MUST be a Scopper cinemagraph in a full-bleed ~2.39:1 letterbox — a living photo with subtle sway/flow on the subject plus a palette colorGrade",
        "A deliberate Ken-Burns camera: a slow push-in (generate_cinemagraph cameraMove: 'push-in') as the signature move",
        "A rack-focus depth-of-field pull (the intent's dof track) — the surround racks soft then snaps sharp",
        "A lower-third title in a tall cinematic condensed display, wide tracking; a credit block set in mono",
        "Teal-shadow / amber-highlight cinematic grade plus a grain page-filter over the frame",
        "Reduced-motion → the key frame holds as still key-art",
    ],
    colorMood: "cine-teal-orange",
    typographyStance: "cinematic-condensed",
    layoutStance: "letterboxed-hero",
};
// ─── 20. Living Diorama ───────────────────────────────────────────────────────
export const DIORAMA_AQUARIUM = {
    id: "diorama-aquarium",
    name: "Living Diorama",
    description: "A depth-layered diorama behind glass — aquarium / terrarium / snow-globe — where planes drift in parallax, caustic light ripples across the scene, and an inhabitant moves within it. A world in a box that is alive.",
    permissions: [
        "violate-motion-restraint",
        "allow-js-dependency",
        "violate-css-only-layout",
    ],
    primitives: ["canvas", "css-only"],
    primitiveRequired: true,
    requiredAssets: ["cinemagraph"],
    references: [
        { name: "Google — WebGL Aquarium", url: "https://webglsamples.org/aquarium/aquarium.html", note: "Depth-layered swimming inhabitants" },
        { name: "Monument Valley", url: "https://www.monumentvalleygame.com", note: "Diorama depth, soft naturalist palette" },
        { name: "Natural-history museum dioramas", url: "https://www.amnh.org/exhibitions/dioramas", note: "Shadow-box depth and staged habitat" },
    ],
    techniques: [
        "The hero MUST be a Scopper ripple/caustic cinemagraph — a light-through-water wash playing over the whole diorama (generate_cinemagraph, dreamy drift)",
        "OPTIONAL enhancement: if a rig backend is available, a rigged inhabitant (add_interactive_character) that drifts and tracks the pointer; otherwise a bespoke Picasso inhabitant on a parallax plane",
        "Parallax planes: foreground / mid / back at different drift rates for real depth",
        "A glass-front vignette + faint rim chroma as the behind-glass cue",
        "Bioluminescent accent glints; soft rounded naturalist labels",
        "Reduced-motion → a still, softly-lit tableau",
    ],
    colorMood: "abyssal-aqua",
    typographyStance: "rounded-humanist",
    layoutStance: "parallax-diorama",
};
// ─── 21. Solarpunk ────────────────────────────────────────────────────────────
export const SOLARPUNK = {
    id: "solarpunk",
    name: "Solarpunk",
    description: "Sun-fed eco-futurism in Art-Nouveau harmony — brass, backlit stained glass and overflowing greenery under golden-hour light. Hope you can see through.",
    permissions: [
        "violate-grid-alignment",
        "violate-single-accent-rule",
        "violate-saturation-ceiling",
        "violate-whitespace-discipline",
    ],
    primitives: ["css-only"],
    primitiveRequired: false,
    references: [
        { name: "Chobani — 'Dear Alice' (solarpunk short)", url: "https://nerdist.com/article/dear-alice-solarpunk-anime-short-studio-ghibli-composer/", note: "Golden-hour light, lush farm-tech, Ghibli botanical warmth — study the colour grade" },
        { name: "Solarpunk — Aesthetics Wiki", url: "https://aesthetics.fandom.com/wiki/Solarpunk", note: "Material vocabulary: stained-glass solar panels, brass, climbing greenery, curvilinear forms" },
        { name: "Alphonse Mucha — Art Nouveau", url: "https://en.wikipedia.org/wiki/Alphonse_Mucha", note: "Whiplash lines, ornamental arches framing figures, type integrated into decorative panels" },
        { name: "A Solarpunk Manifesto", url: "https://theanarchistlibrary.org/library/the-solarpunk-community-a-solarpunk-manifesto", note: "Earnest post-scarcity optimism — keeps it from reading corporate-eco" },
    ],
    techniques: [
        "Stained-glass hero panels: jewel-tone regions seamed by crisp brass lead-line strokes (generate_illustration renders it as backlit leaded glass)",
        "A Mucha-style ornamental arch enclosing the hero, like a greenhouse conservatory bay",
        "Living vine borders that unfurl along the frame edges on scroll; botanical whiplash dividers instead of straight rules",
        "Golden-hour god-rays raking diagonally + a warm bloom finish over the composition",
        "Gilded brass filigree corners and illuminated drop-cap initials; type set on curved baselines that follow the arches",
        "A solar-panel tessellation woven subtly into the foliage as a background pattern",
        "Reduced-motion → the panels hold as a still stained-glass poster",
    ],
    colorMood: "verdant-brass",
    typographyStance: "botanical-nouveau",
    layoutStance: "greenhouse-triptych",
};
// ─── 22. Steampunk ────────────────────────────────────────────────────────────
export const STEAMPUNK = {
    id: "steampunk",
    name: "Steampunk",
    description: "The exuberant machine made beautiful — brass, steam and clockwork where every rivet, gear and gauge is at once working engine and ornament.",
    permissions: [
        "violate-whitespace-discipline",
        "violate-single-accent-rule",
        "allow-clashing-typography",
    ],
    primitives: ["css-only"],
    primitiveRequired: false,
    references: [
        { name: "The Colors of Steampunk — Steampunk Explorer", url: "https://steampunk-explorer.com/articles/colors-steampunk", note: "Material-first palette logic — brass/copper/ink/leather; one dark neutral for text, metallics as accents" },
        { name: "Datamancer — steampunk hardware", url: "https://www.datamancer.com", note: "Real riveted-brass panels, domed gauges, engraved bezels to model the material on" },
        { name: "Cinzel Decorative — Google Fonts", url: "https://fonts.google.com/specimen/Cinzel+Decorative", note: "Engraved Roman inscriptional caps — the brass-nameplate titling face" },
        { name: "IM Fell English — Google Fonts", url: "https://fonts.google.com/specimen/IM+Fell+English", note: "Authentic 18th-c. letterpress body — Verne / patent-era print texture" },
    ],
    techniques: [
        "Riveted brass panel frames with beveled bezels and corner bolts (generate_illustration renders brushed-brass gilded metal)",
        "An exposed clockwork gear train that rotates on scroll",
        "Engraved filigree section dividers — symmetrical acanthus scrollwork",
        "Pressure-gauge stat readouts with needle dials under domed glass; brass toggle switches and gaslamp filament numerals",
        "Copper pipe conduits routing between panels with verdigris patina seams",
        "A steel-engraving crosshatch backdrop (patent-drawing texture) behind content; aged-parchment cartouche labels with a wax-seal accent",
        "A subtle film grade for aged-analog warmth; a slow push-in cinemagraph lets the clockwork feel alive",
    ],
    colorMood: "brass-patina",
    typographyStance: "victorian-industrial",
    layoutStance: "riveted-panel-gauge",
};
// ─── 23. Technical Blueprint ──────────────────────────────────────────────────
export const TECHNICAL_BLUEPRINT = {
    id: "technical-blueprint",
    name: "Technical Blueprint",
    description: "The honest, annotated language of blueprints and patent figures — precise hairline strokes, dimension lines, leader callouts and exploded views on a ruled ground, where everything is constructed and nothing is filled.",
    permissions: [
        "violate-single-accent-rule",
        "violate-whitespace-discipline",
        "allow-clashing-typography",
    ],
    primitives: ["css-only"],
    primitiveRequired: false,
    references: [
        { name: "teenage engineering — designs", url: "https://teenage.engineering/designs", note: "Monospaced spec grids, restrained safety-accent, 'show the work' exploded schematics" },
        { name: "USPTO MPEP §1825 — The Drawings", url: "https://www.uspto.gov/web/offices/pac/mpep/s1825.html", note: "Patent line-art spec: uniform black hairlines, NO fills, 45° section hatching, leaders + reference numerals" },
        { name: "Cyanotype — Wikipedia", url: "https://en.wikipedia.org/wiki/Cyanotype", note: "The archetypal palette: Prussian-blue ground with white line reversal" },
        { name: "Exploded Isometric View Guide", url: "https://notrianglestudio.com/exploded-isometric-view-guide/", note: "30° isometric, parts separated along one axis, leader lines, one fixed viewpoint" },
    ],
    techniques: [
        "Dimension lines with open arrowheads + extension lines annotating the hero's extents, values in mono (128.0, R12, ⌀40) — generate_illustration renders it as pure hairline linework, never filled",
        "A faint coordinate construction grid with tick rulers and A1/B2 zone references down the margins",
        "An exploded isometric assembly view of the product, parts pulled apart at 30° along leader axes",
        "Monospace callout labels tied to features by thin leader lines with numbered reference bubbles (①②③)",
        "An engineering title-block frame bottom-right: ruled cells for TITLE, SCALE, REV, SHEET, DRAWN-BY",
        "Section / detail markers: a circled 'DETAIL A — SCALE 2:1' inset with centrelines and a 45° cut-hatch",
        "No cinematic finish — the drawing stays clean and precise; contour ASCII iso-lines as a faint plan backdrop",
    ],
    colorMood: "blueprint-cyanotype",
    typographyStance: "technical-mono-annotate",
    layoutStance: "titleblock-schematic",
};
// ─── The taxonomy ─────────────────────────────────────────────────────────────
// ─── Dimensional Chrome ───────────────────────────────────────────────────────
export const DIMENSIONAL_CHROME = {
    id: "dimensional-chrome",
    name: "Dimensional Chrome",
    description: "Liquid metal and receding depth planes stage the interface as objects in one lit volume. Reflection and bounded parallax are evidence of the light rig, never decoration.",
    permissions: [
        "violate-css-only-layout",
        "allow-js-dependency",
        "violate-motion-restraint",
    ],
    primitives: ["canvas", "css-only"],
    primitiveRequired: true,
    references: [
        {
            name: "Chrome type revival (Y2K industrial)",
            url: "https://www.are.na/block/chrome-type",
            note: "Liquid-metal specular logic — highlights travel, forms merge",
        },
        {
            name: "Zaha Hadid Architects",
            url: "https://www.zaha-hadid.com",
            note: "Receding structural planes as spatial rhythm",
        },
    ],
    techniques: [
        "Seeded canvas metaball fields with screen/lighter compositing for liquid metal",
        "Layered perspective plane stacks with fog falloff for stated depth",
        "Bounded pointer parallax (custom-prop tilt, hard reduced-motion kill)",
        "Specular highlight arcs as evidence of one consistent light rig",
        "Razor-sharp geometric type held clear of the material volume",
        "Deterministic seeds displayed as exhibit provenance",
    ],
    colorMood: "y2k-chrome",
    typographyStance: "geometric-grotesk",
    layoutStance: "full-bleed-3d",
};
const BUILT_INS = [
    EDITORIAL_KINETIC,
    BRUTALIST_MAXIMALIST,
    Y2K_VAPORWAVE,
    WEBGL_EXPERIENCE,
    GENERATIVE_PROCEDURAL,
    COLLAGE_MOTION,
    TERMINAL_INTERACTIVE,
    GLITCH_BROKEN,
    LIQUID_TEXT,
    SWISS_MODERNIST,
    NEUBRUTALISM_POP,
    BAUHAUS_CONSTRUCTIVIST,
    ART_DECO_LUXE,
    CYBERPUNK_HUD,
    SOFT_ORGANIC,
    NEWSPRINT_BROADSHEET,
    DATA_EDITORIAL,
    FANTASY_MYTHIC,
    LIVING_POSTER,
    DIORAMA_AQUARIUM,
    SOLARPUNK,
    STEAMPUNK,
    TECHNICAL_BLUEPRINT,
    DIMENSIONAL_CHROME,
];
// ─── Skill files: dossier bodies + user overlay ───────────────────────────────
//
// The built-ins above keep their machine axes in TypeScript (compile-time safety); their prose
// DOSSIERS live in `library/*.md` companion files (the material the identity author riffs on).
// A user overlay directory (ASA_ARCHETYPE_DIR, default <cwd>/archetypes) may tune a built-in
// (partial frontmatter + body) or add whole NEW archetypes (full identity axes required).
// Everything merges here, synchronously, BEFORE the exports are computed — so every consumer
// (selection schema, pipeline, MCP) sees one settled registry. Loading is fail-soft: bad files
// are skipped with boot warnings, never a crash.
const ARCHETYPE_BODIES = new Map();
function buildRegistry() {
    const byId = new Map(BUILT_INS.map((a) => [a.id, a]));
    const order = BUILT_INS.map((a) => a.id);
    const allErrors = [];
    const libraryDir = join(dirname(fileURLToPath(import.meta.url)), "library");
    const overlayDir = process.env["ASA_ARCHETYPE_DIR"] || join(process.cwd(), "archetypes");
    for (const dir of [libraryDir, overlayDir]) {
        const known = new Set(byId.keys());
        const { files, errors } = loadArchetypeDir(dir, known);
        allErrors.push(...errors);
        for (const file of files) {
            const existing = byId.get(file.id);
            if (existing) {
                byId.set(file.id, { ...existing, ...file.patch });
            }
            else {
                byId.set(file.id, archetypeFromFile(file));
                order.push(file.id);
            }
            if (file.body)
                ARCHETYPE_BODIES.set(file.id, file.body);
        }
    }
    for (const e of allErrors)
        console.warn(`[asa] archetype skill file: ${e}`);
    return order.map((id) => byId.get(id));
}
export const ARCHETYPES = buildRegistry();
/** Lookup by stable id. Returns undefined for unknown ids — caller decides how to handle. */
export function getArchetype(id) {
    return ARCHETYPES.find((a) => a.id === id);
}
/** All ids — useful for constructing the JSON-schema enum on the selection LLM call. */
export const ARCHETYPE_IDS = ARCHETYPES.map((a) => a.id);
/** The archetype's prose DOSSIER (the skill-file body) — the house-style essay the identity author
 *  riffs on. Undefined when no skill file provided one (the author falls back to the terse fields). */
export function getArchetypeBody(id) {
    return ARCHETYPE_BODIES.get(id);
}
// ─── V6: the two orthogonal axes (identity × product playbook) ─────────────────
//
// An Archetype bundles both. These project a bundle onto each axis, and `resolvePlaybook` lets a job pick a
// product playbook by CLASSIFIED product-type independent of the chosen aesthetic identity — so any
// product-type can render in any identity. Default (no product-type / no registry entry) → the archetype's
// own bundled playbook, i.e. byte-identical to V5.
/** Project an archetype bundle onto its aesthetic Identity (the sole input resolveDesignSystem consumes). */
export function identityOf(a) {
    return {
        id: a.id,
        name: a.name,
        description: a.description,
        permissions: a.permissions,
        references: a.references,
        techniques: a.techniques,
        colorMood: a.colorMood,
        typographyStance: a.typographyStance,
        layoutStance: a.layoutStance,
    };
}
/** Project an archetype bundle onto its default ProductPlaybook (the implied tech / assets / workflow). */
export function playbookOf(a) {
    return {
        id: a.id,
        ...(a.productType !== undefined ? { productType: a.productType } : {}),
        primitives: a.primitives,
        primitiveRequired: a.primitiveRequired,
        ...(a.requiredAssets !== undefined ? { requiredAssets: a.requiredAssets } : {}),
        ...(a.workflow !== undefined ? { workflow: a.workflow } : {}),
    };
}
/**
 * First-class product playbooks keyed by the llm-classifier product-type (the "skill" axis). Sparse — only
 * product-types with a DISTINCTIVE section shape / tech need an entry; anything absent falls back to the
 * identity's own bundled playbook. These carry the product SHAPE (a workflow section order + a sensible
 * default primitive), NOT an aesthetic — the aesthetic always comes from the Identity. requiredAssets is
 * deliberately left to the identity (assets are an aesthetic-hero concern), so overlaying a playbook never
 * forces an unexpected paid asset.
 */
export const PLAYBOOK_BY_PRODUCT = {
    "Landing Page": { workflow: ["hero", "value-props", "social-proof", "features", "pricing", "cta", "footer"], primitives: ["css-only"] },
    "Dashboard/Analytics": { workflow: ["top-bar", "kpi-row", "primary-chart", "data-table", "detail-panel"], primitives: ["canvas"] },
    "SaaS Web App": { workflow: ["nav", "hero", "feature-bento", "integrations", "testimonials", "cta"], primitives: ["css-only"] },
    Portfolio: { workflow: ["hero", "selected-work", "about", "capabilities", "contact"], primitives: ["css-only"] },
    "Blog/Content": { workflow: ["masthead", "featured", "article-grid", "newsletter", "footer"], primitives: ["css-only"] },
    "E-commerce Store": { workflow: ["nav", "hero", "product-grid", "collection", "reviews", "cart-cta"], primitives: ["css-only"] },
    "Developer Tool": { workflow: ["hero", "code-demo", "quickstart", "features", "docs-links", "cta"], primitives: ["css-only"] },
    "AI Tool Interface": { workflow: ["prompt-input", "output-canvas", "examples", "capabilities", "cta"], primitives: ["css-only"] },
    Gaming: { workflow: ["cinematic-hero", "trailer", "features", "world", "release-cta"], primitives: ["canvas"] },
};
/**
 * The ProductPlaybook a job should use: start from the archetype's own bundled playbook (byte-identical
 * default), and when a classified product-type has a first-class entry, overlay its workflow + primitive
 * (keeping the identity's requiredAssets). Pass no productType, or one with no registry entry, → the
 * bundled playbook unchanged.
 */
export function resolvePlaybook(archetype, productType) {
    const base = playbookOf(archetype);
    const overlay = productType ? PLAYBOOK_BY_PRODUCT[productType] : undefined;
    if (!overlay)
        return base;
    return {
        ...base,
        ...(productType ? { productType } : {}),
        primitives: overlay.primitives ?? base.primitives,
        ...(overlay.workflow ? { workflow: overlay.workflow } : {}),
    };
}
//# sourceMappingURL=index.js.map