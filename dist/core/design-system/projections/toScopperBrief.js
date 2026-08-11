/**
 * Projection: DesignSystem → Scopper (cinemagraph) brief + MotionDocument.
 *
 * Scopper authors motion from a one-word INTENT (reveal / tense / epic / dreamy / product /
 * melancholy). This maps the committed identity's archetype to the intent that matches its energy, so
 * the hero's MOTION is coherent with the rest of the system — the same "one source of truth → per-tool
 * dialect" pattern as toSanjiBrief / toPicassoBrief.
 *
 * Two projections live here:
 *   - toScopperBrief(ds, subject?)               → the LEGACY no-key demo path: pick a deterministic
 *     showcase scene (tree/pond/flame/…) driven by intent + subject keywords. Kept for graceful
 *     degradation (render failure / no spec / missing scopper → `demo <name>`).
 *   - toScopperSpec(ds, subject?, heroImageUrl?) → the RICH path: a full, validatable MotionDocument
 *     authored from the identity — displacement kind from archetype energy, colorGrade + lens driven
 *     by the FULL palette (bg/fg/accent/muted/surface baked NATIVELY, not a post overlay tint), and
 *     the matching named intent applied. When a hero image URL is given it becomes the animated BASE
 *     (source.src) with a subtle living-photo displacement + image-composite mask.
 */
export const INTENT_NAMES = ["reveal", "tense", "epic", "dreamy", "product", "melancholy"];
/** Archetype energy → motion intent (all 17 archetypes covered; unknown → reveal). */
const ARCHETYPE_INTENT = {
    "editorial-kinetic": "reveal",
    "brutalist-maximalist": "tense",
    "y2k-vaporwave": "dreamy",
    "webgl-experience": "epic",
    "generative-procedural": "dreamy",
    "collage-motion": "reveal",
    "terminal-interactive": "tense",
    "glitch-broken": "tense",
    "liquid-text": "dreamy",
    "swiss-modernist": "product",
    "neubrutalism-pop": "reveal",
    "bauhaus-constructivist": "reveal",
    "art-deco-luxe": "epic",
    "cyberpunk-hud": "tense",
    "soft-organic": "dreamy",
    "newsprint-broadsheet": "melancholy",
    "data-editorial": "product",
    "fantasy-mythic": "epic",
    "living-poster": "epic",
    "diorama-aquarium": "dreamy",
};
/**
 * Archetype → the demo SCENE whose motion character best fits it. This widens coverage beyond the
 * intent→scene fallback so each of the 17 archetypes reaches a distinct, on-thesis built scene. An
 * archetype absent here falls back to INTENT_DEMO[intent]; a subject keyword still overrides both.
 */
const ARCHETYPE_DEMO = {
    "editorial-kinetic": "kenburns", // eased Ken-Burns push — editorial motion
    "brutalist-maximalist": "flame", // raw heat
    "y2k-vaporwave": "pond", // dreamy ripple
    "webgl-experience": "fluids", // GPU-grade living smoke
    "generative-procedural": "reaction", // Gray-Scott generative feedback
    "collage-motion": "trackpulse", // keyframed swelling motion
    "terminal-interactive": "reactive", // pointer/audio-reactive
    "glitch-broken": "flame", // flicker + heat = broken glow
    "liquid-text": "pond", // liquid ripple
    "swiss-modernist": "tree", // restrained, clean sway
    "neubrutalism-pop": "embers", // playful rising sparks
    "bauhaus-constructivist": "trackpulse", // structured keyframed pulse
    "art-deco-luxe": "kenburns", // slow luxe camera
    "cyberpunk-hud": "reactive", // interactive HUD energy
    "soft-organic": "tree", // gentle canopy sway
    "newsprint-broadsheet": "pond", // quiet, wistful ripple
    "data-editorial": "rig", // structural, precise deformation
    "fantasy-mythic": "embers", // rising sparks over a painted vista
    "living-poster": "kenburns", // deliberate cinematic camera push
    "diorama-aquarium": "pond", // caustic ripple behind glass
};
/** Intent → the demo scene whose motion character matches it (fallback when no archetype/subject hit). */
const INTENT_DEMO = {
    reveal: "tree",
    product: "tree",
    dreamy: "pond",
    melancholy: "pond",
    tense: "flame",
    epic: "flame",
};
/** Subject keywords that point at a specific demo scene, overriding the archetype/intent default.
 *  Ordered most-specific → most-general; the first list with a keyword hit wins. */
const SUBJECT_DEMO = [
    { demo: "embers", words: ["ember", "spark", "campfire", "bonfire", "cinder", "firefly"] },
    { demo: "fluids", words: ["smoke", "ink", "vapor", "steam", "plume", "swirl", "gas", "haze", "fog"] },
    { demo: "reaction", words: ["coral", "cell", "growth pattern", "organic pattern", "microbe", "petri", "reaction", "diffusion", "generative"] },
    { demo: "kenburns", words: ["landscape", "vista", "cinematic", "sweep", "pan", "aerial", "skyline", "horizon"] },
    { demo: "pond", words: ["water", "ocean", "sea", "wave", "rain", "mist", "cloud", "calm", "dream", "fluid", "liquid", "ripple", "lake", "river", "ice", "pond", "reflection"] },
    { demo: "flame", words: ["fire", "flame", "heat", "burn", "energy", "neon", "glow", "intense", "power", "pulse", "lava", "electric", "molten"] },
    { demo: "tree", words: ["tree", "forest", "leaf", "plant", "grow", "growth", "nature", "organic", "bloom", "branch", "garden", "wood", "earth", "root", "foliage", "canopy"] },
];
function pickDemo(intent, archetypeId, subject) {
    const q = (subject ?? "").toLowerCase();
    if (q) {
        for (const { demo, words } of SUBJECT_DEMO) {
            if (words.some((w) => q.includes(w)))
                return demo;
        }
    }
    return ARCHETYPE_DEMO[archetypeId] ?? INTENT_DEMO[intent];
}
/** Project the identity (+ an optional subject hint) into a Scopper brief. The subject biases the
 *  demo SCENE toward the brief; the palette lets the widget paint bg + tint the motion with accent. */
export function toScopperBrief(ds, subject) {
    const archetypeId = ds.meta.archetypeId;
    const intent = ARCHETYPE_INTENT[archetypeId] ?? "reveal";
    const c = ds.tokens.color;
    return {
        intent,
        demo: pickDemo(intent, archetypeId, subject),
        palette: { bg: c.bg.hex, fg: c.fg.hex, accent: c.accent.hex, muted: c.muted.hex, surface: c.surface.hex },
        tokensConsumed: ["color.bg", "color.accent"],
    };
}
/** The displacement kind chosen per archetype energy — the WHAT of the motion. */
const ARCHETYPE_KIND = {
    "editorial-kinetic": "sway",
    "brutalist-maximalist": "flow",
    "y2k-vaporwave": "ripple",
    "webgl-experience": "curlFlow",
    "generative-procedural": "warp",
    "collage-motion": "sway",
    "terminal-interactive": "flicker",
    "glitch-broken": "flicker",
    "liquid-text": "ripple",
    "swiss-modernist": "breathe",
    "neubrutalism-pop": "boil",
    "bauhaus-constructivist": "swirl",
    "art-deco-luxe": "breathe",
    "cyberpunk-hud": "flicker",
    "soft-organic": "sway",
    "newsprint-broadsheet": "breathe",
    "data-editorial": "warp",
    "fantasy-mythic": "curlFlow",
    "living-poster": "breathe",
    "diorama-aquarium": "ripple",
};
/** The named intent → the demo synth source whose look best carries it (for the synth base). */
const INTENT_SYNTH = {
    reveal: "tree",
    product: "tree",
    dreamy: "ripplePond",
    melancholy: "ripplePond",
    tense: "flame",
    epic: "flame",
};
const clamp01 = (n) => Math.max(0, Math.min(1, n));
/** Relative luminance of a #rrggbb hex, 0..1. Non-hex / short → 0.5 (neutral). */
function hexLuminance(hex) {
    const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
    if (!m)
        return 0.5;
    const v = m[1];
    const r = parseInt(v.slice(0, 2), 16) / 255;
    const g = parseInt(v.slice(2, 4), 16) / 255;
    const b = parseInt(v.slice(4, 6), 16) / 255;
    return clamp01(0.2126 * r + 0.7152 * g + 0.0722 * b);
}
/** Motion params per displacement kind — small, seamless-safe amplitudes. */
function motionForKind(kind) {
    switch (kind) {
        case "sway":
            return { kind, ampX: 0.02, ampY: 0.008, freqX: 0.6, phaseByY: 3.2 };
        case "ripple":
            return { kind, center: { x: 0, y: -0.1 }, freq: 7, speed: 1.2, amp: 0.016, decay: 1.0 };
        case "flow":
            return { kind, dir: { x: 0, y: 1 }, speed: 1.3, amp: 0.02, noiseScale: 5 };
        case "swirl":
            return { kind, center: { x: 0, y: 0 }, strength: 0.35, speed: 0.5 };
        case "flicker":
            return { kind, freq: 7, amp: 0.16 };
        case "boil":
            return { kind, scale: 3, amp: 0.014, speed: 1, octaves: 3 };
        case "curlFlow":
            return { kind, scale: 3, amp: 0.02, speed: 1, octaves: 3 };
        case "warp":
            return { kind, scale: 3, amp: 0.016, warp: 0.6, speed: 1, octaves: 3 };
        case "breathe":
            return { kind, center: { x: 0, y: 0 }, ampX: 0.012, ampY: 0.012, freq: 1 };
        default:
            return { kind: "sway", ampX: 0.02, ampY: 0.008, freqX: 0.6, phaseByY: 3.2 };
    }
}
/**
 * Apply the named intent's camera + lens + rack-focus fragment, mirroring scopper's applyIntent so the
 * spec is coherent BEFORE it reaches the CLI (and byte-stable for the tests). Non-destructive: an
 * authored camera is kept; authored lensFilter fields win; an already-tracked param is not duplicated.
 */
function applyIntentFragment(doc, intent) {
    const frag = INTENT_FRAGMENTS[intent];
    const out = { ...doc };
    if (!out.camera && frag.camera)
        out.camera = frag.camera;
    if (frag.lensFilter || doc.lensFilter)
        out.lensFilter = { ...frag.lensFilter, ...doc.lensFilter };
    if (frag.tracks?.length) {
        const tracked = new Set((doc.tracks ?? []).map((t) => t.param));
        const add = frag.tracks.filter((t) => !tracked.has(t.param));
        if (add.length)
            out.tracks = [...(doc.tracks ?? []), ...add];
    }
    return out;
}
const dofPull = (peak) => ({
    param: "lensFilter.dof",
    keyframes: [
        { t: 0, value: 0, ease: "easeInOut" },
        { t: 0.5, value: peak, ease: "easeInOut" },
        { t: 1, value: 0 },
    ],
});
const dofBreathe = (lo, hi) => ({
    param: "lensFilter.dof",
    keyframes: [
        { t: 0, value: lo, ease: "smoothstep" },
        { t: 0.5, value: hi, ease: "smoothstep" },
        { t: 1, value: lo },
    ],
});
/** Mirrors scopper/src/llm/intents.ts INTENTS — the six named cinematography fragments. */
const INTENT_FRAGMENTS = {
    reveal: {
        camera: { keyframes: [{ t: 0, zoom: 1, ease: "easeInOut" }, { t: 0.5, zoom: 1.12, ease: "easeInOut" }, { t: 1, zoom: 1 }] },
        lensFilter: { radius: 0.45, edge: 0.35, blur: 0.03, bokeh: 0.3 },
        tracks: [dofPull(0.9)],
    },
    tense: {
        camera: { keyframes: [{ t: 0, zoom: 1.05, panX: 0, ease: "easeInOut" }, { t: 0.5, zoom: 1.08, panX: 0.015, ease: "easeInOut" }, { t: 1, zoom: 1.05, panX: 0 }] },
        lensFilter: { preset: "f/1.4 portrait" },
    },
    epic: {
        camera: { keyframes: [{ t: 0, zoom: 1, rotate: 0, ease: "easeInOut" }, { t: 0.5, zoom: 0.9, rotate: 1, ease: "easeInOut" }, { t: 1, zoom: 1, rotate: 0 }] },
        lensFilter: { preset: "deep focus" },
    },
    dreamy: {
        camera: { keyframes: [{ t: 0, zoom: 1.03, panX: 0, ease: "easeInOut" }, { t: 0.5, zoom: 1.06, panX: 0.03, ease: "easeInOut" }, { t: 1, zoom: 1.03, panX: 0 }] },
        lensFilter: { preset: "dreamy haze" },
        tracks: [dofBreathe(0.5, 0.85)],
    },
    product: {
        camera: { keyframes: [{ t: 0, zoom: 1, ease: "easeInOut" }, { t: 0.5, zoom: 1.06, ease: "easeInOut" }, { t: 1, zoom: 1 }] },
        lensFilter: { preset: "deep focus" },
    },
    melancholy: {
        camera: { keyframes: [{ t: 0, zoom: 1, panY: 0, ease: "easeInOut" }, { t: 0.5, zoom: 1.03, panY: 0.02, ease: "easeInOut" }, { t: 1, zoom: 1, panY: 0 }] },
        lensFilter: { radius: 0.4, edge: 0.5, blur: 0.025, chroma: 0.04 },
        tracks: [dofBreathe(0.4, 0.7)],
    },
};
/** Archetype → its signature camera move. Cinematic / immersive / luxe identities get a deliberate
 *  push/drift/orbit; restraint-first identities 'hold' (keeping only the intent's gentle camera). */
const ARCHETYPE_CAMERA = {
    "editorial-kinetic": "push-in",
    "brutalist-maximalist": "hold",
    "y2k-vaporwave": "drift",
    "webgl-experience": "orbit",
    "generative-procedural": "drift",
    "collage-motion": "push-in",
    "terminal-interactive": "hold",
    "glitch-broken": "hold",
    "liquid-text": "drift",
    "swiss-modernist": "hold",
    "neubrutalism-pop": "hold",
    "bauhaus-constructivist": "hold",
    "art-deco-luxe": "push-in",
    "cyberpunk-hud": "push-in",
    "soft-organic": "drift",
    "newsprint-broadsheet": "hold",
    "data-editorial": "hold",
    "fantasy-mythic": "orbit",
    "living-poster": "push-in",
    "diorama-aquarium": "drift",
};
/**
 * Build a Ken-Burns camera for a move. `loop:'pingpong'` (default) is a symmetric there-and-back so
 * the loop stays SEAMLESS (start === end); `oneway` is one-directional for a non-looping poster reveal.
 * `amount` scales magnitude (1 = default). 'hold' → undefined (no camera authored).
 */
export function kenBurns(move, amount = 1, loop = "pingpong") {
    if (move === "hold")
        return undefined;
    const z = 0.08 * amount; // zoom delta
    const p = 0.03 * amount; // pan / tilt delta
    const r = 1.0 * amount; //  rotate degrees
    const peak = (() => {
        switch (move) {
            case "push-in": return { zoom: 1 + z };
            case "pull-out": return { zoom: 1 - z };
            case "pan-left": return { zoom: 1 + z * 0.5, panX: -p };
            case "pan-right": return { zoom: 1 + z * 0.5, panX: p };
            case "tilt-up": return { zoom: 1 + z * 0.5, panY: -p };
            case "tilt-down": return { zoom: 1 + z * 0.5, panY: p };
            case "orbit": return { zoom: 1 - z * 0.25, rotate: r };
            case "drift": return { zoom: 1 + z * 0.5, panX: p * 0.6, panY: -p * 0.4 };
            default: return { zoom: 1 };
        }
    })();
    const start = { t: 0, zoom: 1, panX: 0, panY: 0, rotate: 0, ease: "easeInOut" };
    if (loop === "oneway")
        return { keyframes: [start, { t: 1, ...peak, ease: "easeInOut" }] };
    const end = { t: 1, zoom: 1, panX: 0, panY: 0, rotate: 0 };
    return { keyframes: [start, { t: 0.5, ...peak, ease: "easeInOut" }, end] };
}
/** Token dot-paths the MotionDocument projection reads — recorded on the asset for re-projection. */
export const SCOPPER_SPEC_TOKENS = [
    "color.bg",
    "color.fg",
    "color.accent",
    "color.muted",
    "color.surface",
];
/**
 * Project the identity (+ optional subject + optional hero image URL) into a full MotionDocument.
 *
 * - Displacement KIND comes from the archetype energy (ARCHETYPE_KIND); intent from ARCHETYPE_INTENT.
 * - The FULL palette drives the render NATIVELY (not a post overlay tint): a `colorGrade` layer sets
 *   the brightness from the bg/fg contrast + a warmth flicker from the accent, and the intent's lens
 *   vignette/tint reads from the palette — the motion adopts the identity in-shader, not on canvas.
 * - When `heroImageUrl` is given it becomes the animated BASE (source.src): the hero image is the
 *   immutable base, a subtle displacement animates it, and an image-composite mask (region ∩ image)
 *   localizes the living-photo motion = a true cinemagraph.
 * - The matching named intent (camera + lens + rack-focus) is applied non-destructively at the end.
 *
 * Deterministic: same DesignSystem (+ subject + url) → same MotionDocument.
 */
export function toScopperSpec(ds, subject, heroImageUrl, size = 360, cameraMove) {
    const archetypeId = ds.meta.archetypeId;
    const intent = ARCHETYPE_INTENT[archetypeId] ?? "reveal";
    const kind = ARCHETYPE_KIND[archetypeId] ?? "sway";
    const c = ds.tokens.color;
    const palette = { bg: c.bg.hex, fg: c.fg.hex, accent: c.accent.hex, muted: c.muted.hex, surface: c.surface.hex };
    const heroBased = typeof heroImageUrl === "string" && heroImageUrl.length > 0;
    // `size` sets source.width/height (`cli.ts render` has no --size flag). Callers pass the display size
    // so the spec frames, the demo fallback, and the widget box all agree. Modest — CPU cost is O(size²).
    // Palette → native color grade. brightness rides bg↔fg contrast (darker bg → gentle lift so motion
    // reads), warmth-flicker amplitude scales with the accent's luminance so the accent's energy is FELT.
    const bgL = hexLuminance(palette.bg);
    const fgL = hexLuminance(palette.fg);
    const brightness = Number((1 + (fgL - bgL) * 0.12).toFixed(4)); // ~0.88..1.12
    const flickerAmp = Number((0.04 + hexLuminance(palette.accent) * 0.06).toFixed(4)); // 0.04..0.10
    const source = heroBased
        ? { src: heroImageUrl, width: size, height: size }
        : { synth: { kind: INTENT_SYNTH[intent] }, width: size, height: size };
    // The motion mask: on a hero image, localize to a centered blob AND the image's own coverage
    // (composite intersect) so only the subject animates; on a synth source, the whole canopy region.
    const motionMask = heroBased
        ? {
            kind: "composite",
            op: "intersect",
            a: { kind: "region", shape: { kind: "blob", center: { x: 0, y: 0 }, radius: 0.7 }, falloff: 0.3 },
            b: { kind: "image", src: heroImageUrl },
        }
        : { kind: "region", shape: { kind: "blob", center: { x: 0, y: 0.1 }, radius: 0.75 }, falloff: 0.3 };
    const layers = [
        // 1) The living motion — kind from the archetype energy. On a hero image the amplitude is subtler
        //    (a living PHOTO breathes, it doesn't churn); on a synth source it can push harder.
        {
            id: "motion",
            mask: motionMask,
            motion: motionForKind(kind),
            amount: heroBased ? 0.6 : 1,
        },
        // 2) The native palette color grade — NO pixel movement, a scalar cmul lane. This is what replaces
        //    the 22% canvas overlay tint: the accent's warmth flicker + a bg/fg brightness lift ride the
        //    shader, so the motion adopts the identity in the render itself, whole-frame.
        {
            id: "grade",
            mask: { kind: "region", shape: { kind: "rect", center: { x: 0, y: 0 }, width: 10, height: 10 } },
            motion: { kind: "colorGrade", brightness, flickerFreq: 2, flickerAmp },
            blend: "mix",
        },
    ];
    const base = {
        source,
        background: "static-source",
        loop: { durationSec: 5, fps: 30, seamless: true },
        layers,
    };
    // The intent supplies lens + rack-focus + an INCIDENTAL camera. A deliberate Ken-Burns move
    // (explicit arg → archetype signature) OVERRIDES that camera so the push/drift/orbit is first-class
    // and authorable, while the intent keeps only its lens/DoF character. A 'hold' archetype resolves to
    // no builder, so the intent's gentle camera survives. The move is pingpong → the loop stays seamless.
    const withIntent = applyIntentFragment(base, intent);
    const camera = cameraMove ?? ARCHETYPE_CAMERA[archetypeId] ?? "hold";
    const move = kenBurns(camera);
    const spec = move ? { ...withIntent, camera: move } : withIntent;
    return {
        spec,
        intent,
        kind,
        camera,
        palette,
        heroBased,
        tokensConsumed: [...SCOPPER_SPEC_TOKENS],
    };
}
//# sourceMappingURL=toScopperBrief.js.map