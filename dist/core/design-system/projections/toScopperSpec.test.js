import { test } from "node:test";
import assert from "node:assert/strict";
import { ARCHETYPES, getArchetype } from "../../archetypes/index.js";
import { resolveDesignSystem } from "../resolve.js";
import { INTENT_NAMES, SCOPPER_SPEC_TOKENS, kenBurns, toScopperSpec } from "./toScopperBrief.js";
const dsFor = (id, opts = { id: "v" }) => resolveDesignSystem(getArchetype(id), opts);
test("toScopperSpec emits a MotionDocument with all required top-level fields", () => {
    const r = toScopperSpec(dsFor("swiss-modernist"));
    const spec = r.spec;
    // source: has width/height + exactly one of src|synth (here synth, no hero).
    assert.ok(spec.source && spec.source.width > 0 && spec.source.height > 0, "source has positive dims");
    assert.ok(spec.source.synth && !spec.source.src, "no-hero → a synth source");
    // loop: durationSec required.
    assert.ok(spec.loop && spec.loop.durationSec > 0, "loop has a positive durationSec");
    assert.equal(spec.loop.seamless, true, "seamless loop");
    // layers: a non-empty array of {id, mask, motion}.
    assert.ok(Array.isArray(spec.layers) && spec.layers.length >= 1, "at least one layer");
    for (const l of spec.layers) {
        assert.ok(typeof l.id === "string" && l.id.length > 0, "layer has an id");
        assert.ok(l.mask && typeof l.mask.kind === "string", "layer has a mask");
        assert.ok(l.motion && typeof l.motion.kind === "string", "layer has a motion");
    }
    assert.ok(INTENT_NAMES.includes(r.intent), "a known intent");
    assert.deepEqual(r.tokensConsumed, [...SCOPPER_SPEC_TOKENS]);
});
test("EVERY archetype yields a valid displacement kind (archetype → kind) and applies its intent", () => {
    for (const a of ARCHETYPES) {
        const r = toScopperSpec(resolveDesignSystem(a, { id: a.id }));
        const kinds = new Set(r.spec.layers.map((l) => l.motion.kind));
        // The chosen displacement kind is present as a layer motion, plus the colorGrade lane.
        assert.ok(kinds.has(r.kind), `${a.id}: the chosen kind (${r.kind}) is a layer motion`);
        assert.ok(kinds.has("colorGrade"), `${a.id}: a native colorGrade lane exists`);
        // The intent fragment always adds a camera + lensFilter.
        assert.ok(r.spec.camera && r.spec.camera.keyframes.length >= 1, `${a.id}: intent camera applied`);
        assert.ok(r.spec.lensFilter, `${a.id}: intent lensFilter applied`);
    }
});
test("color is palette-DRIVEN and baked NATIVELY (colorGrade from full palette, no post tint needed)", () => {
    const ds = dsFor("editorial-kinetic");
    const r = toScopperSpec(ds);
    // The palette is projected onto the result.
    assert.equal(r.palette.bg, ds.tokens.color.bg.hex);
    assert.equal(r.palette.accent, ds.tokens.color.accent.hex);
    // There is a colorGrade motion whose params are numeric + finite (driven by the palette, not a tint).
    const grade = r.spec.layers.find((l) => l.motion.kind === "colorGrade");
    assert.ok(grade, "a colorGrade layer exists (the native palette lane)");
    const brightness = grade.motion["brightness"];
    const flickerAmp = grade.motion["flickerAmp"];
    assert.ok(Number.isFinite(brightness) && brightness > 0, "brightness is a finite positive scalar");
    assert.ok(Number.isFinite(flickerAmp) && flickerAmp >= 0, "flickerAmp is a finite scalar");
});
test("palette DIFFERENCES flow into the color grade (accent luminance changes flickerAmp)", () => {
    // Two systems, same archetype but different accent → different native grade (proves palette drives it).
    const base = dsFor("swiss-modernist");
    const bright = structuredClone(base);
    bright.tokens.color.accent = { kind: "color", hex: "#ffffff" };
    const dark = structuredClone(base);
    dark.tokens.color.accent = { kind: "color", hex: "#000000" };
    const ampOf = (ds) => toScopperSpec(ds).spec.layers.find((l) => l.motion.kind === "colorGrade").motion["flickerAmp"];
    assert.notEqual(ampOf(bright), ampOf(dark), "a brighter accent yields a different warmth flicker");
});
test("a hero image URL becomes the animated BASE — living-photo cinemagraph", () => {
    const ds = dsFor("editorial-kinetic");
    const url = "/tmp/hero-subject.png";
    const r = toScopperSpec(ds, "a lone climber", url);
    assert.equal(r.heroBased, true, "flagged hero-based");
    // The hero is the source image (immutable base), NOT a synth source.
    assert.equal(r.spec.source.src, url, "hero image is the source base");
    assert.equal(r.spec.source.synth, undefined, "no synth source when a hero is given");
    // The motion is localized by a composite that references the hero image as a coverage mask.
    const motion = r.spec.layers.find((l) => l.id === "motion");
    assert.equal(motion.mask.kind, "composite", "hero motion uses a composite mask");
    const serialized = JSON.stringify(motion.mask);
    assert.ok(serialized.includes(url), "the composite references the hero image (image mask coverage)");
    assert.ok((motion.amount ?? 1) < 1, "hero motion is subtler than a synth scene (a photo breathes)");
});
test("no hero URL (or empty string) → a synth source, not hero-based", () => {
    const ds = dsFor("editorial-kinetic");
    assert.equal(toScopperSpec(ds).heroBased, false, "undefined url → synth");
    assert.equal(toScopperSpec(ds, "subject", "").heroBased, false, "empty url → synth");
    assert.ok(toScopperSpec(ds, "subject", "").spec.source.synth, "empty url → a synth source");
});
test("toScopperSpec is DETERMINISTIC (same inputs → identical MotionDocument)", () => {
    const ds = dsFor("cyberpunk-hud", { id: "v", prompt: "Nexus" });
    const a = toScopperSpec(ds, "neon city", "/tmp/x.png");
    const b = toScopperSpec(ds, "neon city", "/tmp/x.png");
    assert.deepEqual(a.spec, b.spec, "byte-stable spec");
    assert.equal(a.kind, b.kind);
    assert.equal(a.intent, b.intent);
});
test("kenBurns: hold → no camera; a move loops seamlessly (start === end); amount scales magnitude", () => {
    assert.equal(kenBurns("hold"), undefined, "'hold' authors no deliberate camera");
    const push = kenBurns("push-in");
    const first = push.keyframes[0];
    const last = push.keyframes[push.keyframes.length - 1];
    assert.equal(first.zoom, last.zoom, "pingpong: zoom returns to start (seamless)");
    assert.equal(first.panX, last.panX, "pingpong: panX returns to start");
    assert.equal(first.rotate, last.rotate, "pingpong: rotate returns to start");
    // The peak is the deliberate move; push-in zooms IN past 1.
    const peakZoom = push.keyframes[1].zoom;
    assert.ok(peakZoom > 1, "push-in peaks above 1× (a dolly in)");
    // amount scales magnitude: orbit at 2× rotates twice as far as at 1×.
    const r1 = kenBurns("orbit", 1).keyframes[1].rotate;
    const r2 = kenBurns("orbit", 2).keyframes[1].rotate;
    assert.ok(Math.abs(r2) > Math.abs(r1), "a larger amount scales the rotate magnitude");
});
test("camera is first-class: an explicit move overrides the intent; else the archetype signature; 'hold' keeps the intent camera", () => {
    const ds = dsFor("swiss-modernist"); // signature = 'hold'
    const held = toScopperSpec(ds);
    assert.equal(held.camera, "hold", "restraint archetype holds");
    // A cinematic archetype pulls its signature move by default.
    const editorial = toScopperSpec(dsFor("editorial-kinetic"));
    assert.equal(editorial.camera, "push-in", "editorial-kinetic's signature camera");
    // An explicit cameraMove overrides whatever the archetype/intent would do.
    const orbit = toScopperSpec(ds, undefined, undefined, 360, "orbit");
    assert.equal(orbit.camera, "orbit", "explicit override wins");
    assert.ok(orbit.spec.camera && orbit.spec.camera.keyframes.length >= 2, "the override camera is baked into the spec");
});
test("intent's rack-focus track is present + closes (seamless-safe) for reveal/dreamy/melancholy", () => {
    for (const id of ["editorial-kinetic" /* reveal */, "y2k-vaporwave" /* dreamy */, "newsprint-broadsheet" /* melancholy */]) {
        const r = toScopperSpec(dsFor(id));
        const tracks = r.spec.tracks ?? [];
        const dof = tracks.find((t) => t.param === "lensFilter.dof");
        assert.ok(dof, `${id} (${r.intent}): a lensFilter.dof rack-focus track`);
        const kf = dof.keyframes;
        assert.ok(Math.abs(kf[0].value - kf[kf.length - 1].value) < 1e-6, "track closes (first value == last value)");
    }
});
//# sourceMappingURL=toScopperSpec.test.js.map