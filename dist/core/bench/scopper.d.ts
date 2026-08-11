/**
 * In-process Scopper client — spawns the scopper CLI (sibling repo) to render a cinemagraph loop.
 *
 * Like the svg-agent client, scopper is its own repo with its own deps (regl, a CPU backend), reached
 * via a child process. `scopper demo <scene>` / `scopper render <spec>` are DETERMINISTIC and NO-KEY
 * (CPU frame render), so the no-key hero path works with zero credentials — the same property the
 * Sanji recolor path relies on. We read the PNG frame sequence + spec.json (for fps) back.
 */
import type { MotionDocument, ScopperDemo } from "../design-system/projections/toScopperBrief.js";
export interface ScopperClientOptions {
    scopperDir?: string;
}
export interface CinemagraphRender {
    /** PNG frame buffers of the seamless loop (subsampled to maxFrames). */
    frames: Buffer[];
    /** Effective fps after subsampling (loop duration preserved). */
    fps: number;
    /** The MotionSpec JSON text (the editable source). */
    spec: string;
}
export interface RenderCinemagraphOptions {
    demo: ScopperDemo;
    /**
     * An authored MotionDocument to render via `cli.ts render <spec.json>` INSTEAD of the demo scene.
     * When present the client persists it to a temp .json and renders it; on ANY error (invalid spec,
     * render failure, missing scopper) it FALLS BACK to the `demo <name>` path — the vibe never throws.
     */
    spec?: MotionDocument;
    /** Square render size in px (smaller = lighter inlined widget). Default 360. */
    size?: number;
    /** Cap on inlined frames (size/smoothness tradeoff); fps scales to preserve duration. Default 48. */
    maxFrames?: number;
    /** Asset-revision compilation must never substitute an unrelated demo when authored IR fails. */
    failClosed?: boolean;
}
/** W4(c): options for the per-part rigged-subject cinemagraph (decompose → ingest → rig → render). */
export interface RenderSubjectCinemagraphOptions {
    /** LOCAL path to the hero still (readable by the scopper CLI's readFileSync) — the subject to decompose. */
    heroPath: string;
    /** Square render size hint (informational; the subject render uses the hero's own dimensions). */
    size?: number;
    /** Cap on inlined frames; fps scales to preserve duration. Default 48. */
    maxFrames?: number;
}
/** Options for exporting a BROWSER rig bundle (decompose → exportRigBundle) for the interactive runtime. */
export interface ExportRigOptions {
    /** LOCAL path to the subject still (a fal-generated character) the scopper CLI decomposes. */
    heroPath: string;
    /** Decompose backend (fal|replicate|synthetic). Omit → the scopper CLI's env default. A real backend
     *  is needed to decompose an arbitrary photo; synthetic only handles flat colour-keyed creatures. */
    backend?: string;
    /** Bones per floppy part (the chain length → curl smoothness). Default 6 in the CLI. */
    bones?: number;
    /** Comma-separated part prompts (e.g. "wing,tail,head,body,leg,horn"). Omit → the CLI default set. */
    prompts?: string;
}
export interface ScopperClient {
    renderCinemagraph(opts: RenderCinemagraphOptions): Promise<CinemagraphRender>;
    /**
     * W4(c) OPT-IN: decompose a hero still into named parts and render a per-part-animated cinemagraph via
     * `cli.ts subject <hero> --out <dir>`. THROWS on any failure (no hero, decompose < 2 parts, render
     * error, missing scopper) so the caller degrades to the living-photo / synth path — never throws the
     * vibe. Optional so a caller can feature-detect it; only wired when the rig provider is opted in.
     */
    renderSubjectCinemagraph?(opts: RenderSubjectCinemagraphOptions): Promise<CinemagraphRender>;
    /**
     * Decompose a subject still into parts and export a BROWSER rig bundle (parsed JSON) for the interactive
     * Pixi runtime — the cursor-following character path. THROWS on any failure (no subject, decompose < 2
     * parts, missing scopper) so the caller degrades. Optional so callers can feature-detect it.
     */
    exportRig?(opts: ExportRigOptions): Promise<unknown>;
}
export declare function createInProcessScopperClient(opts?: ScopperClientOptions): ScopperClient;
//# sourceMappingURL=scopper.d.ts.map