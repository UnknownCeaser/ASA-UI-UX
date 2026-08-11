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
import type { DesignSystem } from "../types.js";
export declare const INTENT_NAMES: readonly ["reveal", "tense", "epic", "dreamy", "product", "melancholy"];
export type IntentName = (typeof INTENT_NAMES)[number];
/**
 * Scopper's deterministic, no-key showcase scenes usable as the stand-in hero motion. The full set of
 * `scopper demo <kind>` scenes so every built scene is reachable from a projection. The three synth
 * base kinds are tree / pond / flame; the extras are richer authored spec variants over them.
 */
export type ScopperDemo = "tree" | "pond" | "flame" | "reactive" | "kenburns" | "trackpulse" | "embers" | "reaction" | "fluids" | "rig";
export interface ScopperPalette {
    bg: string;
    fg: string;
    accent: string;
    muted: string;
    surface: string;
}
export interface ScopperBrief {
    /** The motion intent the hero should embody. */
    intent: IntentName;
    /** The no-key demo scene to drive until a bespoke still exists (subject keywords refine it). */
    demo: ScopperDemo;
    /** The system palette — bg backs the widget, accent tints the motion so it adopts the identity. */
    palette: ScopperPalette;
    /** Token dot-paths consumed. */
    tokensConsumed: string[];
}
/** Project the identity (+ an optional subject hint) into a Scopper brief. The subject biases the
 *  demo SCENE toward the brief; the palette lets the widget paint bg + tint the motion with accent. */
export declare function toScopperBrief(ds: DesignSystem, subject?: string): ScopperBrief;
/**
 * A minimal, local mirror of Scopper's MotionDocument (scopper/src/spec/types.ts). ASA can't cross-
 * import scopper's types (it's a sibling repo, outside tsconfig rootDir), so we type only the subset
 * this projection authors. The scopper CLI validates the full shape via its zod schema at render time.
 */
export type ScopperColor = {
    kind: "hex";
    value: string;
} | {
    kind: "rgba";
    r: number;
    g: number;
    b: number;
    a?: number;
};
export type Vec2 = {
    x: number;
    y: number;
};
export interface ScopperSource {
    src?: string;
    synth?: {
        kind: "tree" | "foliage" | "ripplePond" | "flame";
    };
    width: number;
    height: number;
}
export interface ScopperLoop {
    durationSec: number;
    fps?: number;
    seamless?: boolean;
}
export type ScopperMaskSpec = {
    kind: "region";
    shape: RegionShape;
    falloff?: number;
} | {
    kind: "feature";
    op: "luminance" | "sobel" | "channel";
    channel?: "r" | "g" | "b";
    within?: RegionShape;
    lo?: number;
    hi?: number;
} | {
    kind: "image";
    src: string;
} | {
    kind: "composite";
    op: "union" | "intersect" | "subtract";
    a: ScopperMaskSpec;
    b: ScopperMaskSpec;
};
export type RegionShape = {
    kind: "blob";
    center: Vec2;
    radius: number;
} | {
    kind: "ellipse";
    center: Vec2;
    rx: number;
    ry: number;
    rotation?: number;
} | {
    kind: "rect";
    center: Vec2;
    width: number;
    height: number;
    rotation?: number;
} | {
    kind: "polygon";
    points: Vec2[];
};
export interface ScopperLayer {
    id: string;
    mask: ScopperMaskSpec;
    motion: Record<string, unknown> & {
        kind: string;
    };
    blend?: "mix" | "add" | "over";
    amount?: number;
}
export interface ScopperCameraKeyframe {
    t: number;
    zoom?: number;
    panX?: number;
    panY?: number;
    rotate?: number;
    ease?: "linear" | "smoothstep" | "easeIn" | "easeOut" | "easeInOut";
}
export interface ScopperLensFilter {
    preset?: string;
    centerX?: number;
    centerY?: number;
    radius?: number;
    edge?: number;
    dof?: number;
    blur?: number;
    invert?: boolean;
    bokeh?: number;
    chroma?: number;
}
export interface ScopperTrack {
    param: string;
    keyframes: {
        t: number;
        value: number;
        ease?: ScopperCameraKeyframe["ease"];
    }[];
}
export interface MotionDocument {
    source: ScopperSource;
    background?: "static-source" | ScopperColor;
    loop: ScopperLoop;
    layers: ScopperLayer[];
    camera?: {
        keyframes: ScopperCameraKeyframe[];
    };
    tracks?: ScopperTrack[];
    lensFilter?: ScopperLensFilter;
}
/** A deliberate, authorable camera move — promoted out of the intent's incidental camera so any
 *  archetype (or the composer) can request a specific dolly/drift/orbit. 'hold' = no deliberate move. */
export type CameraMove = "hold" | "push-in" | "pull-out" | "pan-left" | "pan-right" | "tilt-up" | "tilt-down" | "orbit" | "drift";
/**
 * Build a Ken-Burns camera for a move. `loop:'pingpong'` (default) is a symmetric there-and-back so
 * the loop stays SEAMLESS (start === end); `oneway` is one-directional for a non-looping poster reveal.
 * `amount` scales magnitude (1 = default). 'hold' → undefined (no camera authored).
 */
export declare function kenBurns(move: CameraMove, amount?: number, loop?: "pingpong" | "oneway"): {
    keyframes: ScopperCameraKeyframe[];
} | undefined;
/** Token dot-paths the MotionDocument projection reads — recorded on the asset for re-projection. */
export declare const SCOPPER_SPEC_TOKENS: readonly ["color.bg", "color.fg", "color.accent", "color.muted", "color.surface"];
export interface ScopperSpecResult {
    /** The full, CLI-renderable MotionDocument (palette baked natively, intent applied). */
    spec: MotionDocument;
    /** The motion intent embodied. */
    intent: IntentName;
    /** The displacement kind chosen from the archetype energy. */
    kind: string;
    /** The deliberate camera move applied (archetype signature unless overridden). */
    camera: CameraMove;
    /** The palette (mirrors toScopperBrief) — bg backs the widget; NO tint is needed (palette is baked). */
    palette: ScopperPalette;
    /** Whether the spec animates a supplied hero image (living-photo) vs a synth source. */
    heroBased: boolean;
    /** Token dot-paths consumed. */
    tokensConsumed: string[];
}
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
export declare function toScopperSpec(ds: DesignSystem, subject?: string, heroImageUrl?: string, size?: number, cameraMove?: CameraMove): ScopperSpecResult;
//# sourceMappingURL=toScopperBrief.d.ts.map