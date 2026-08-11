export type BlendMode = 'multiply' | 'screen' | 'overlay' | 'soft-light' | 'lighter';
/** One raster pass. Each is a plain object (JSON-serializable) — the whole point of Tier B. */
export type PostPass = {
    kind: 'bloom';
    threshold: number;
    radius: number;
    strength: number;
} | {
    kind: 'chromatic';
    offset: number;
    angle: number;
} | {
    kind: 'vignette';
    amount: number;
    softness: number;
} | {
    kind: 'scanlines';
    intensity: number;
    period: number;
} | {
    kind: 'grain';
    amount: number;
} | {
    kind: 'gradientOverlay';
    palette: string;
    blend: BlendMode;
    opacity: number;
};
export type PostPassKind = PostPass['kind'];
/** An ordered stack of passes — applied in array order, so order is meaningful (a real pass-stack). */
export type PostChain = PostPass[];
interface NumParam {
    key: string;
    label: string;
    min: number;
    max: number;
    step: number;
}
interface PassMeta {
    kind: PostPassKind;
    label: string;
    defaults: PostPass;
    params: NumParam[];
}
export declare const POSTFX_PASSES: PassMeta[];
/** A fresh default pass for a kind (deep-cloned so callers never share the registry object). */
export declare function makePass(kind: PostPassKind): PostPass;
/** Clamp a pass's numeric params into their declared ranges and drop unknown kinds → null. */
export declare function normalizePass(pass: PostPass): PostPass | null;
/** Normalize a whole chain (drop unknowns, clamp params). */
export declare function normalizeChain(chain: PostChain): PostChain;
/** Add or remove a pass kind, keeping the chain in canonical POSTFX_PASSES order. */
export declare function togglePass(chain: PostChain, kind: PostPassKind, on: boolean): PostChain;
/** Replace the params of an existing pass (by kind), clamped. */
export declare function updatePass(chain: PostChain, kind: PostPassKind, patch: Record<string, number | string>): PostChain;
/** The x/y offset the chromatic pass shifts the R/B channels by. */
export declare function chromaticOffsets(offset: number, angle: number): {
    dx: number;
    dy: number;
};
export declare function mulberry32(seed: number): () => number;
type Canvas2D = HTMLCanvasElement;
/** Composite a declarative PostChain onto a rendered canvas, IN PLACE, in array order. */
export declare function applyPostChain(canvas: Canvas2D, chain: PostChain | undefined, frame: number): void;
export {};
//# sourceMappingURL=postfx.d.ts.map