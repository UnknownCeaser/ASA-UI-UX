import { test } from "node:test";
import assert from "node:assert/strict";
import { buildRigFragment } from "./rig-fragment.js";
// A minimal bundle-shaped object — buildRigFragment inlines it opaquely (no rendering here).
const bundle = {
    version: 1,
    width: 64,
    height: 64,
    parts: [{ name: "body", role: "body", drawOrder: 0, rest: [], uv: [], indices: [], bones: [], skin: null, tex: { format: "png", width: 64, height: 64, data: "AAAA" } }],
};
test("emits a scoped rig host + inline module that mounts the runtime with the bundle", async () => {
    const out = await buildRigFragment({ id: "c1", bundle });
    assert.ok(out.trimStart().startsWith("<div") && out.trimEnd().endsWith("</div>"), "one div envelope");
    assert.ok(out.includes('id="asa-rig-c1"'), "host keyed by id");
    assert.ok(out.includes('role="img"'), "accessible image role");
    assert.ok(out.includes('<script type="module">'), "inline module");
    assert.ok(out.includes("export async function mountRig"), "inlines the real rig runtime source");
    assert.ok(out.includes("const __RIG="), "inlines the bundle");
    assert.ok(out.includes('mountRig(document.getElementById("asa-rig-c1")'), "mounts into its own host");
});
test("transparent → no background + transparent mount opt; opaque → bg baked", async () => {
    const clear = await buildRigFragment({ id: "c2", bundle, bg: "#101018", transparent: true });
    assert.ok(!clear.includes("background:#101018"), "no solid background when transparent");
    assert.ok(clear.includes("{background:'transparent'}"), "runtime told to render transparent");
    const solid = await buildRigFragment({ id: "c3", bundle, bg: "#101018" });
    assert.ok(solid.includes("background:#101018"), "opaque bakes the bg");
    assert.ok(solid.includes('{background:"#101018"}'), "runtime given the bg color");
});
test("aspectCss sets an aspect-ratio box; otherwise a fixed height", async () => {
    const a = await buildRigFragment({ id: "c4", bundle, aspectCss: "16 / 9" });
    assert.ok(a.includes("aspect-ratio:16 / 9"), "aspect box");
    const h = await buildRigFragment({ id: "c5", bundle, height: 512 });
    assert.ok(h.includes("height:512px"), "fixed height fallback");
});
test("bundle string fields are <-escaped so nothing breaks out of the inline module", async () => {
    const evil = { ...bundle, parts: [{ ...bundle.parts[0], name: "a</script><b" }] };
    const out = await buildRigFragment({ id: "c6", bundle: evil });
    assert.ok(!out.includes("a</script><b"), "raw breakout sequence not present");
    assert.ok(out.includes("a\\u003c/script>\\u003cb"), "< escaped to \\u003c in the inlined bundle");
});
//# sourceMappingURL=rig-fragment.test.js.map