import { test } from "node:test";
import assert from "node:assert/strict";
import { buildMirrorHeroFragment } from "./mirror-hero.js";
test("emits a scoped hero: canvas + CSS fallback layer + IIFE, keyed by id", () => {
    const out = buildMirrorHeroFragment({ id: "h1", bg: "#0a0a0a", accent: "#00f0ff", fg: "#f5f5f7" });
    assert.ok(out.includes('id="asa-mirror-h1"'), "root keyed by id");
    assert.ok(out.includes("<canvas"), "has a canvas");
    assert.ok(out.includes('class="asa-mirror-fallback"'), "has a CSS gradient fallback layer");
    assert.ok(out.includes("getContext('webgl'"), "initializes WebGL");
    assert.ok(out.trimStart().startsWith("<div") && out.trimEnd().endsWith("</div>"), "one div envelope");
    assert.ok(out.includes('role="img"'), "the animated hero is exposed as an image role with a label");
});
test("the palette is BAKED into the shader as vec3 constants (hero IS the identity, no post-tint)", () => {
    const out = buildMirrorHeroFragment({ id: "h2", bg: "#000000", accent: "#ff0000", fg: "#ffffff" });
    // #ff0000 → vec3(1.0000,0.0000,0.0000); #000000 → vec3(0.0000,...); #ffffff → vec3(1.0000,1.0000,1.0000)
    assert.ok(out.includes("const vec3 AC=vec3(1.0000,0.0000,0.0000)"), "accent baked as a normalized vec3");
    assert.ok(out.includes("const vec3 BG=vec3(0.0000,0.0000,0.0000)"), "bg baked");
    assert.ok(out.includes("const vec3 FG=vec3(1.0000,1.0000,1.0000)"), "fg baked");
});
test("the CSS fallback gradient is palette-native (uses the token hexes, no stock colours)", () => {
    const out = buildMirrorHeroFragment({ id: "h3", bg: "#101018", accent: "#8b5cf6", fg: "#fafafa" });
    assert.ok(out.includes("#8b5cf6") && out.includes("#101018"), "fallback gradient uses the tokens");
    assert.ok(out.includes("conic-gradient") && out.includes("radial-gradient"), "a real layered gradient, not flat");
});
test("segments drive the kaleidoscope fold and clamp to [4,16]", () => {
    assert.ok(buildMirrorHeroFragment({ id: "h4", segments: 12 }).includes("6.2831853/12.0"), "honours segments");
    assert.ok(buildMirrorHeroFragment({ id: "h5", segments: 99 }).includes("6.2831853/16.0"), "clamps high to 16");
    assert.ok(buildMirrorHeroFragment({ id: "h6", segments: 1 }).includes("6.2831853/4.0"), "clamps low to 4");
});
test("reduced-motion renders a single frame (no rAF loop); motion allowed loops", () => {
    const out = buildMirrorHeroFragment({ id: "h7" });
    // The build is static; the runtime guards the loop on matchMedia. Assert BOTH the one-shot draw and
    // the guarded loop exist so a reduced-motion browser gets a still kaleidoscope, not a frozen blank.
    assert.ok(out.includes("draw(0);"), "always draws at least one frame");
    assert.ok(out.includes("if(!reduce)") && out.includes("requestAnimationFrame(loop)"), "loops only when motion is allowed");
});
test("degrades to the CSS fallback on no-WebGL / compile / link failure (never a blank hero)", () => {
    const out = buildMirrorHeroFragment({ id: "h8" });
    assert.ok(out.includes("function fail()"), "a fail() path exists");
    assert.ok(out.includes("if(!gl){fail();return;}"), "no context → fallback");
    assert.ok(out.includes("COMPILE_STATUS") && out.includes("LINK_STATUS"), "guards shader compile + program link");
    assert.ok(out.includes("fb.style.opacity='1'"), "fallback layer is revealed on failure");
});
test("exposes observability state + dpr-capped, resize-aware sizing", () => {
    const out = buildMirrorHeroFragment({ id: "abc" });
    assert.ok(out.includes('window.__asaMirror') && out.includes('reg["abc"]=state'), "registers per-id state");
    assert.ok(out.includes("devicePixelRatio||1,2"), "caps dpr at 2");
    assert.ok(out.includes("ResizeObserver"), "responsive to container resize");
});
test("bad/absent hexes fall back to defaults, never emit an invalid shader", () => {
    const out = buildMirrorHeroFragment({ id: "h9", accent: "not-a-hex" });
    // safeHex swaps the bad value for the default accent #6d5efc, which is then baked as its parsed vec3.
    assert.ok(out.includes("const vec3 AC=vec3(0.4275,0.3686,0.9882)"), "invalid accent → default-accent vec3");
    assert.ok(!out.includes("not-a-hex"), "the bad value never lands in the CSS/shader");
});
test("multiple heroes are id-scoped so they never collide", () => {
    const a = buildMirrorHeroFragment({ id: "aa" });
    const b = buildMirrorHeroFragment({ id: "bb" });
    assert.ok(a.includes("asa-mirror-aa") && !a.includes("asa-mirror-bb"));
    assert.ok(b.includes("asa-mirror-bb") && !b.includes("asa-mirror-aa"));
});
test("aspectCss → a width:100% aspect-ratio box (no fixed height); else fixed height", () => {
    const withAspect = buildMirrorHeroFragment({ id: "ar", aspectCss: "16 / 9" });
    assert.ok(withAspect.includes("aspect-ratio:16 / 9") && withAspect.includes("width:100%"), "uses the aspect box");
    assert.ok(!/height:\d+px/.test(withAspect.split("</style>")[0] ?? withAspect.slice(0, 400)), "no fixed px height on the container when aspect is set");
    const withHeight = buildMirrorHeroFragment({ id: "ht", height: 640 });
    assert.ok(withHeight.includes("height:640px"), "honours explicit height when no aspect");
});
test("transparent → alpha shader + alpha GL context + no container bg", () => {
    const clear = buildMirrorHeroFragment({ id: "tr", bg: "#0a0a12", accent: "#00f0ff", fg: "#fff", transparent: true });
    assert.ok(clear.includes("premultipliedAlpha:true,alpha:true"), "requests an alpha WebGL context");
    assert.ok(clear.includes("gl_FragColor=vec4(tcol*alpha,alpha)"), "premultiplied-alpha output (bg see-through)");
    assert.ok(!clear.includes("background:#0a0a12"), "no opaque container bg");
    const opaque = buildMirrorHeroFragment({ id: "op", bg: "#0a0a12", accent: "#00f0ff", fg: "#fff" });
    assert.ok(opaque.includes("gl_FragColor=vec4(col,1.0)") && opaque.includes("background:#0a0a12"), "default stays opaque");
});
//# sourceMappingURL=mirror-hero.test.js.map