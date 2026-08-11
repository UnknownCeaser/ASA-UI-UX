import type { CompiledPage, Diagnostic } from "./contracts.js";
import { type RenderableDesignSystem, type RenderableV7Asset, type RenderedV7Page } from "./renderer-preact.js";
export declare const V7_HYDRATION_PAYLOAD_VERSION: 1;
export declare const V7_HYDRATION_ROOT_ID = "asa-v7-hydration-root";
export declare const V7_HYDRATION_PAYLOAD_ID = "asa-v7-hydration-payload";
export interface V7HydrationPayload {
    version: 1;
    page: CompiledPage;
    assets: readonly RenderableV7Asset[];
}
export type HydrateV7Result = {
    ok: true;
    root: HTMLElement;
    diagnostics: [];
} | {
    ok: false;
    diagnostics: Diagnostic[];
};
export interface V7DotLottieConfig {
    canvas: HTMLCanvasElement;
    src: string;
    autoplay: boolean;
    loop: boolean;
    layout: {
        fit: "contain" | "cover" | "fill";
        align: [number, number];
    };
    renderConfig: {
        autoResize: true;
        freezeOnOffscreen: true;
    };
    stateMachineId?: string;
    stateMachineConfig?: {
        openUrlPolicy: {
            requireUserInteraction: true;
            whitelist: [];
        };
    };
}
export interface V7DotLottieInstance {
    addEventListener(type: "load" | "loadError" | "renderError", listener: () => void): void;
    destroy(): void;
    freeze(): void;
    unfreeze(): void;
    play(): void;
    setFrame(frame: number): void;
}
export type V7DotLottieLoader = () => Promise<{
    DotLottie: new (config: V7DotLottieConfig) => V7DotLottieInstance;
}>;
export interface HydrateV7Options {
    /** Injectable only at the engine boundary so browser tests do not fetch provider assets. */
    dotLottieLoader?: V7DotLottieLoader;
}
/** Release render loops and media-query listeners for a removed or replaced V7 subtree. */
export declare function disposeV7DotLottieAnimations(root: ParentNode): void;
/** Mount engine-owned dotLottie players over their SSR posters. Document-authored data never enters
 * the player configuration; every attribute was emitted from a validated asset manifest. */
export declare function installV7DotLottieAnimations(root: HTMLElement, loader?: V7DotLottieLoader): void;
export declare function createV7HydrationPayload(page: CompiledPage, assets?: readonly RenderableV7Asset[]): V7HydrationPayload;
/** JSON safe inside a non-executable application/json script element. */
export declare function serializeV7HydrationPayload(payload: V7HydrationPayload): string;
export declare function disposeV7Choreography(root: ParentNode): void;
/**
 * Force every choreographed element in a subtree to a given progress.
 *
 * This is the capture protocol's hook: evidence is sampled at 0, 0.5, and 1 rather than at whatever
 * the scroll position happened to be, which is the time axis of the same trick the three viewports
 * already play on the width axis. Exported because a deterministic sampler is worth more than a
 * private one — an author, a test, and the packet builder all need the identical frame.
 */
export declare function applyV7ChoreographyProgress(root: ParentNode, progress: number): void;
export declare function installV7Choreography(root: HTMLElement): void;
export declare function hydrateCompiledV7Page(root: HTMLElement, payload: V7HydrationPayload, options?: HydrateV7Options): HydrateV7Result;
export declare function readV7HydrationPayload(element: HTMLScriptElement): V7HydrationPayload | undefined;
/** Browser entrypoint for a rendered shell. It never evaluates document-authored strings as code. */
export declare function hydrateV7PageFromDocument(documentRef?: Document, options?: HydrateV7Options): HydrateV7Result;
export interface HydratableV7Page extends RenderedV7Page {
    payload: V7HydrationPayload;
}
/**
 * Produce an SSR shell whose data and runtime references are engine-owned. `runtimeSrc` must be a
 * same-origin absolute path; PageDocument authors never control it.
 */
export declare function renderHydratableV7Page(page: CompiledPage, ds: RenderableDesignSystem, assets?: readonly RenderableV7Asset[], runtimeSrc?: string): HydratableV7Page;
//# sourceMappingURL=runtime-preact.d.ts.map