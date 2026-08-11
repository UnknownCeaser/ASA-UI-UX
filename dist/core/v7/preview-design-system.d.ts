import type { RenderableDesignSystem } from "./renderer-preact.js";
declare const palettes: {
    readonly "swiss-modernist": {
        readonly bg: "#f5f4ef";
        readonly fg: "#111111";
        readonly accent: "#e21b23";
        readonly muted: "#62625d";
        readonly surface: "#ffffff";
    };
    readonly "brutalist-maximalist": {
        readonly bg: "#fffdf2";
        readonly fg: "#080808";
        readonly accent: "#ff1900";
        readonly muted: "#434343";
        readonly surface: "#fff200";
    };
    readonly "art-deco-luxe": {
        readonly bg: "#0b0a09";
        readonly fg: "#f4ecd8";
        readonly accent: "#c5a253";
        readonly muted: "#a79b83";
        readonly surface: "#17130e";
    };
    readonly "soft-organic": {
        readonly bg: "#f7f4f1";
        readonly fg: "#26332f";
        readonly accent: "#a45bd4";
        readonly muted: "#68766f";
        readonly surface: "#fffdfb";
    };
    readonly "cyberpunk-hud": {
        readonly bg: "#070c10";
        readonly fg: "#d9fbff";
        readonly accent: "#36e0ff";
        readonly muted: "#7ba2aa";
        readonly surface: "#0c171d";
    };
    readonly "bauhaus-constructivist": {
        readonly bg: "#eee6d2";
        readonly fg: "#11100e";
        readonly accent: "#c92b20";
        readonly muted: "#625d54";
        readonly surface: "#f8f1df";
    };
    readonly "data-editorial": {
        readonly bg: "#f2efe7";
        readonly fg: "#191918";
        readonly accent: "#c5422f";
        readonly muted: "#66645f";
        readonly surface: "#fbf9f3";
    };
    readonly "technical-blueprint": {
        readonly bg: "#073d6d";
        readonly fg: "#eef8f6";
        readonly accent: "#f4a340";
        readonly muted: "#a9cbd7";
        readonly surface: "#0b4b80";
    };
    readonly solarpunk: {
        readonly bg: "#f3e4b8";
        readonly fg: "#173f2a";
        readonly accent: "#bb6b2f";
        readonly muted: "#60735a";
        readonly surface: "#fff5d2";
    };
    readonly "collage-motion": {
        readonly bg: "#efe5d2";
        readonly fg: "#1a1815";
        readonly accent: "#d4452f";
        readonly muted: "#655d53";
        readonly surface: "#fff9ed";
    };
    readonly "y2k-vaporwave": {
        readonly bg: "#101436";
        readonly fg: "#f5f7ff";
        readonly accent: "#18d5e8";
        readonly muted: "#adb7d1";
        readonly surface: "#242957";
    };
    readonly "editorial-kinetic": {
        readonly bg: "#f2ede2";
        readonly fg: "#171513";
        readonly accent: "#b33b27";
        readonly muted: "#686158";
        readonly surface: "#fffaf0";
    };
    readonly "living-poster": {
        readonly bg: "#090b0d";
        readonly fg: "#f5f1e8";
        readonly accent: "#e69a46";
        readonly muted: "#aaa59c";
        readonly surface: "#15191d";
    };
    readonly "fantasy-mythic": {
        readonly bg: "#140f18";
        readonly fg: "#f3e5c7";
        readonly accent: "#d79a3e";
        readonly muted: "#aa9680";
        readonly surface: "#261a2d";
    };
    readonly "neubrutalism-pop": {
        readonly bg: "#fff2bd";
        readonly fg: "#111111";
        readonly accent: "#ff3f88";
        readonly muted: "#555148";
        readonly surface: "#63d9e6";
    };
    readonly "newsprint-broadsheet": {
        readonly bg: "#eee8dc";
        readonly fg: "#181613";
        readonly accent: "#b51f24";
        readonly muted: "#625c53";
        readonly surface: "#f8f2e7";
    };
    readonly "terminal-interactive": {
        readonly bg: "#020806";
        readonly fg: "#84ff9f";
        readonly accent: "#ffb000";
        readonly muted: "#58a56f";
        readonly surface: "#06130d";
    };
    readonly "webgl-experience": {
        readonly bg: "#03040a";
        readonly fg: "#f2f4ff";
        readonly accent: "#62f5ff";
        readonly muted: "#8b91aa";
        readonly surface: "#0c1020";
    };
    readonly "generative-procedural": {
        readonly bg: "#f1ead8";
        readonly fg: "#171612";
        readonly accent: "#e3422f";
        readonly muted: "#686257";
        readonly surface: "#fbf6e9";
    };
    readonly "dimensional-chrome": {
        readonly bg: "#070910";
        readonly fg: "#eef1f8";
        readonly accent: "#c8d3e8";
        readonly muted: "#8a93a8";
        readonly surface: "#111624";
    };
    readonly "liquid-text": {
        readonly bg: "#f1ead8";
        readonly fg: "#201810";
        readonly accent: "#a62f24";
        readonly muted: "#71675b";
        readonly surface: "#fff9e9";
    };
    readonly "glitch-broken": {
        readonly bg: "#070708";
        readonly fg: "#f5f1e8";
        readonly accent: "#ff174f";
        readonly muted: "#9a9195";
        readonly surface: "#141216";
    };
    readonly "diorama-aquarium": {
        readonly bg: "#061819";
        readonly fg: "#eef7e9";
        readonly accent: "#57d6b1";
        readonly muted: "#93afa6";
        readonly surface: "#102928";
    };
    readonly steampunk: {
        readonly bg: "#21170f";
        readonly fg: "#f2dfb7";
        readonly accent: "#c9873b";
        readonly muted: "#b39b75";
        readonly surface: "#392518";
    };
};
export type PreviewArchetype = keyof typeof palettes;
/** Browser-safe deterministic identities for Storybook and screenshot gates (no filesystem loader). */
export declare function previewDesignSystem(archetypeId: PreviewArchetype): RenderableDesignSystem;
export {};
//# sourceMappingURL=preview-design-system.d.ts.map