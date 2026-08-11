/**
 * Interactive rig fragment (ASA V5) — embed a Scopper rig bundle + the browser runtime as a self-
 * contained HTML block, mirroring the mirror-hero / cinemagraph fragment pattern. A <div> host + an
 * inline module that IS the rig-runtime (which imports PixiJS from a CDN) and mounts the bundle. The
 * bundle (PNG-textured, ~150–300KB) inlines directly; the runtime is the sibling scopper repo's
 * web/rig-runtime/rig-runtime.mjs, read once and cached.
 *
 * The result is the cursor-following, hover-flapping character the fal→decompose→Scopper-rig pipeline
 * produces — organic MESH deformation (reuses Scopper's LBS), with reduced-motion + no-WebGL fallbacks
 * handled inside the runtime.
 */
/** Read the rig-runtime source once (it's inlined into every fragment). Overridable for tests. */
export declare function loadRigRuntimeSource(path?: string): Promise<string>;
export interface RigFragmentOptions {
    /** Unique id (drives the host id + scoping). */
    id: string;
    /** The parsed rig bundle JSON (from ScopperClient.exportRig). */
    bundle: unknown;
    /** Background hex (ignored when transparent). Default #0b0e1a. */
    bg?: string;
    /** Render over page content (Pixi alpha) instead of a solid block. Default false. */
    transparent?: boolean;
    /** CSS aspect-ratio value (e.g. "16 / 9"). Omit → a fixed `height`. */
    aspectCss?: string;
    /** Fixed height in px when `aspectCss` is absent. Default 460. */
    height?: number;
    /** Accessible label. */
    label?: string;
}
/**
 * Build an embeddable interactive-rig fragment. Pure w.r.t. its inputs (the runtime source is read from
 * disk once). The bundle JSON is `<`-escaped so no string field can break out of the inline module.
 */
export declare function buildRigFragment(opts: RigFragmentOptions): Promise<string>;
//# sourceMappingURL=rig-fragment.d.ts.map