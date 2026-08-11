import { test } from "node:test";
import assert from "node:assert/strict";
import { stat } from "node:fs/promises";
import { getArchetype } from "../archetypes/index.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { createBenchTools, inlineAssets, collectAssetSpecs } from "./bench-tools.js";
import { setAssetFormatForTest } from "../assets/asset-format.js";
const ds = resolveDesignSystem(getArchetype("terminal-interactive"), { id: "v", prompt: "Nimbus CLI" });
const benchClient = {
    generateLogo: async () => ({ svg: "<svg/>", source: "{}", tokensConsumed: [] }),
    generateIllustration: async () => ({ svg: "<svg id='illo'><circle/></svg>", source: "{}", tokensConsumed: [] }),
    recolorFromIr: async () => "<svg/>",
};
const scopperClient = {
    renderCinemagraph: async () => ({ frames: [Buffer.from("png-a"), Buffer.from("png-b"), Buffer.from("png-c")], fps: 10, spec: "{}" }),
};
function tools(maxAssets) {
    const registry = new Map();
    const ts = createBenchTools({ designSystem: ds, registry, benchClient, scopperClient, ...(maxAssets ? { maxAssets } : {}) });
    const byName = (n) => ts.find((t) => t.name === n);
    return { registry, illustration: byName("generate_illustration"), cinemagraph: byName("generate_cinemagraph"), ascii: byName("generate_ascii_motion") };
}
// execute() returns content blocks (text | image); our tools always emit a single text block.
const firstText = (r) => r.content[0].text;
const placeholderId = (r) => (firstText(r).match(/<!--asa-asset:([a-z0-9]+)-->/) ?? [])[1] ?? null;
test("ascii tool registers an inline fragment and returns its placeholder", async () => {
    const { registry, ascii } = tools();
    const r = await ascii.execute("t", {});
    const id = placeholderId(r);
    assert.ok(id, "returns a placeholder");
    const frag = await registry.get(id);
    assert.ok(frag?.includes("<pre"), "fragment is an inline <pre> motion widget");
    assert.ok(frag.includes("Nimbus CLI") || frag.includes("NIMBUS"), "uses the brand text");
});
test("ASA_ASSET_FORMAT=raster delivers ascii motion as a portable animated GIF <img>", async () => {
    setAssetFormatForTest("raster");
    try {
        const { registry, ascii } = tools();
        const id = placeholderId(await ascii.execute("t", {}));
        const frag = (await registry.get(id));
        assert.ok(frag.startsWith('<img id="asa-ascii-motion-' + id), "delivered as a single <img>");
        assert.ok(frag.includes("data:image/gif;base64,"), "self-contained animated GIF data URI");
        assert.ok(!frag.includes("<script"), "no JS cycler shipped");
    }
    finally {
        setAssetFormatForTest(null);
    }
});
test("illustration tool inlines the Picasso SVG", async () => {
    const { registry, illustration } = tools();
    const r = await illustration.execute("t", { subject: "a steaming teacup" });
    const id = placeholderId(r);
    assert.ok((await registry.get(id))?.includes("<svg id='illo'>"), "fragment carries the generated SVG");
});
test("illustration tool records a reprojectable Picasso spec into assetSpecs (Phase 1 persistence)", async () => {
    const registry = new Map();
    const assetSpecs = new Map();
    const ts = createBenchTools({ designSystem: ds, registry, assetSpecs, benchClient, scopperClient });
    const illustration = ts.find((t) => t.name === "generate_illustration");
    const a = await illustration.execute("t", { subject: "a steaming teacup" });
    const b = await illustration.execute("t", { subject: "a mountain range" });
    const idA = placeholderId(a);
    const idB = placeholderId(b);
    const specA = await assetSpecs.get(idA);
    assert.equal(specA?.tool, "picasso");
    assert.equal(specA?.slot, "illustration:0", "per-page illustration slot index starts at 0");
    assert.ok(specA?.source, "the editable IR is carried so a token edit can reproject it");
    const specB = await assetSpecs.get(idB);
    assert.equal(specB?.slot, "illustration:1", "the second illustration takes the next slot");
    // collectAssetSpecs keeps ONLY the specs whose placeholder actually lands in the final HTML.
    const html = `<body><figure><!--asa-asset:${idA}--></figure></body>`; // idB was requested but not inserted
    const collected = await collectAssetSpecs(html, assetSpecs);
    assert.equal(collected.length, 1, "only the inserted illustration persists");
    assert.equal(collected[0].slot, "illustration:0");
});
test("cinemagraph tool inlines a scoped canvas widget and is capped at one per page", async () => {
    const { registry, cinemagraph } = tools();
    const r1 = await cinemagraph.execute("t", {});
    const id = placeholderId(r1);
    const frag = (await registry.get(id));
    assert.ok(frag.includes("<canvas") && frag.includes("data:image/png;base64,"), "inline canvas + baked frames");
    assert.ok(frag.includes(`asa-cine-${id}`), "uniquely scoped canvas id");
    const r2 = await cinemagraph.execute("t", {});
    assert.equal(placeholderId(r2), null, "second cinemagraph is refused (limit one)");
});
test("the total bench-asset cap is enforced", async () => {
    const { ascii } = tools(1);
    await ascii.execute("t", {}); // 1st ok
    const r2 = await ascii.execute("t", {}); // 2nd capped
    assert.equal(placeholderId(r2), null, "past the cap no placeholder is issued");
    assert.match(firstText(r2), /limit reached/i);
});
test("inlineAssets awaits + expands known placeholders and drops unknown/failed ones", async () => {
    const reg = new Map([
        ["a1", Promise.resolve("<figure>X</figure>")],
        ["a2", Promise.resolve("")], // a failed asset resolves to "" → drops out
    ]);
    const html = "<body><!--asa-asset:a1-->,<!--asa-asset:a2--> and <!--asa-asset:zz--></body>";
    const out = await inlineAssets(html, reg);
    assert.ok(out.includes("<figure>X</figure>"), "known id inlined");
    assert.ok(!out.includes("asa-asset:a1"), "placeholder consumed");
    assert.ok(!out.includes("asa-asset:a2"), "empty (failed) asset placeholder consumed");
    assert.ok(!out.includes("asa-asset:zz"), "unknown placeholder dropped");
});
// ─── Genmedia cinemagraph gate (Wan 2.2 I2V) — money safety is paramount ─────────────────────────
const origFetch = globalThis.fetch;
const origFalKey = process.env["FAL_KEY"];
const origFalApiKey = process.env["FAL_API_KEY"];
const origProvider = process.env["ASA_CINEMAGRAPH_PROVIDER"];
function restoreGenmedia() {
    globalThis.fetch = origFetch;
    if (origFalKey === undefined)
        delete process.env["FAL_KEY"];
    else
        process.env["FAL_KEY"] = origFalKey;
    if (origFalApiKey === undefined)
        delete process.env["FAL_API_KEY"];
    else
        process.env["FAL_API_KEY"] = origFalApiKey;
    if (origProvider === undefined)
        delete process.env["ASA_CINEMAGRAPH_PROVIDER"];
    else
        process.env["ASA_CINEMAGRAPH_PROVIDER"] = origProvider;
}
// A scopper mock that yields distinct frames so we can assert the Scopper path ran (canvas + PNGs).
const scopperMarker = "data:image/png;base64,";
test("genmedia gate OFF (flag unset) — cinemagraph uses Scopper + makes ZERO fal fetches", async () => {
    delete process.env["ASA_CINEMAGRAPH_PROVIDER"];
    process.env["FAL_KEY"] = "test-key"; // key present, but flag off ⇒ fal must be unreachable
    let falCalls = 0;
    globalThis.fetch = (async () => {
        falCalls++;
        return { ok: true, json: async () => ({}) };
    });
    try {
        const { registry, cinemagraph } = tools();
        const r = await cinemagraph.execute("t", {});
        const id = placeholderId(r);
        const frag = (await registry.get(id));
        assert.ok(frag.includes("<canvas") && frag.includes(scopperMarker), "Scopper canvas path (byte-identical to today)");
        assert.ok(!frag.includes("<video"), "no genmedia video");
        assert.equal(falCalls, 0, "flag off ⇒ ZERO fal fetches (no silent spend)");
    }
    finally {
        restoreGenmedia();
    }
});
test("genmedia gate ON but NO key — cinemagraph uses Scopper + makes ZERO fal fetches", async () => {
    process.env["ASA_CINEMAGRAPH_PROVIDER"] = "fal";
    delete process.env["FAL_KEY"];
    delete process.env["FAL_API_KEY"];
    let falCalls = 0;
    globalThis.fetch = (async () => {
        falCalls++;
        return { ok: true, json: async () => ({}) };
    });
    try {
        const { registry, cinemagraph } = tools();
        const id = placeholderId(await cinemagraph.execute("t", {}));
        const frag = (await registry.get(id));
        assert.ok(frag.includes("<canvas") && frag.includes(scopperMarker), "no key ⇒ Scopper path");
        assert.equal(falCalls, 0, "no key ⇒ ZERO fal fetches");
    }
    finally {
        restoreGenmedia();
    }
});
test("genmedia gate ON + key — cinemagraph runs still → video and yields a <video> fragment", async () => {
    process.env["ASA_CINEMAGRAPH_PROVIDER"] = "fal";
    process.env["FAL_KEY"] = "test-key";
    let falCalls = 0;
    globalThis.fetch = (async (url) => {
        falCalls++;
        const u = String(url);
        if (u.startsWith("https://fal.run/"))
            return { ok: true, json: async () => ({ images: [{ url: "https://fal.media/still.jpg" }] }) };
        // Status/response polls FIRST (exact match) — the submit URL is queue.fal.run/<model>.
        if (u === "https://queue.fal.run/status")
            return { ok: true, json: async () => ({ status: "COMPLETED" }) };
        if (u === "https://queue.fal.run/response")
            return { ok: true, json: async () => ({ video: { url: "https://fal.media/loop.mp4" } }) };
        if (u.startsWith("https://queue.fal.run/"))
            return { ok: true, json: async () => ({ status_url: "https://queue.fal.run/status", response_url: "https://queue.fal.run/response" }) };
        throw new Error(`unexpected ${u}`);
    });
    try {
        const { registry, cinemagraph } = tools();
        const id = placeholderId(await cinemagraph.execute("t", { subject: "a misty forest" }));
        const frag = (await registry.get(id));
        assert.ok(frag.includes("<video") && frag.includes("https://fal.media/loop.mp4"), "genmedia <video> hero with the Wan 2.2 URL");
        assert.ok(!frag.includes("<canvas"), "genmedia replaces the Scopper canvas");
        assert.ok(falCalls > 0, "flag on + key ⇒ fal was called");
    }
    finally {
        restoreGenmedia();
    }
});
test("genmedia gate ON + key, but fal FAILS — cinemagraph falls back to the Scopper spec path", async () => {
    process.env["ASA_CINEMAGRAPH_PROVIDER"] = "fal";
    process.env["FAL_KEY"] = "test-key";
    globalThis.fetch = (async () => ({ ok: false, status: 500, text: async () => "boom" }));
    try {
        const { registry, cinemagraph } = tools();
        const id = placeholderId(await cinemagraph.execute("t", {}));
        const frag = (await registry.get(id));
        assert.ok(frag.includes("<canvas") && frag.includes(scopperMarker), "fal failure ⇒ Scopper fallback (never throws the vibe)");
        assert.ok(!frag.includes("<video"), "no broken video fragment");
    }
    finally {
        restoreGenmedia();
    }
});
// ─── W4b: Scopper hero sourcing (subject living-photo) — money-safe, degrades cleanly ────────────
/** A scopper client that records the LAST spec it was asked to render (to inspect source.src). */
function capturingScopper() {
    let last;
    return {
        lastSpec: () => last,
        client: {
            renderCinemagraph: async (o) => {
                last = o.spec;
                return { frames: [Buffer.from("png-a"), Buffer.from("png-b")], fps: 10, spec: "{}" };
            },
        },
    };
}
const semanticProvider = (urls) => ({ name: "mock", search: async () => urls });
const origFetch2 = globalThis.fetch;
function stubImageFetch(bytes) {
    let calls = 0;
    globalThis.fetch = (async () => {
        calls++;
        return {
            ok: true,
            status: 200,
            headers: { get: (h) => (h.toLowerCase() === "content-type" ? "image/png" : null) },
            arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
        };
    });
    return { calls: () => calls };
}
test("(a) semantic provider → hero sourced, toScopperSpec gets a heroImageUrl, temp file cleaned", async () => {
    const cap = capturingScopper();
    const f = stubImageFetch(Buffer.from("HEROPNG"));
    try {
        const registry = new Map();
        const ts = createBenchTools({
            designSystem: ds,
            registry,
            benchClient,
            scopperClient: cap.client,
            heroProvider: semanticProvider(["https://x/1.png", "https://x/2.png"]),
        });
        const cine = ts.find((t) => t.name === "generate_cinemagraph");
        const r = await cine.execute("t", { subject: "misty forest at dawn" });
        const id = placeholderId(r);
        await registry.get(id); // await the deferred render (hero source → author → render → cleanup)
        const spec = cap.lastSpec();
        assert.ok(spec, "the Scopper spec path rendered");
        const src = spec.source.src;
        assert.ok(typeof src === "string" && /asa-hero-.*hero\.png$/.test(src), "source.src = the sourced hero temp file");
        assert.equal(f.calls(), 1, "exactly ONE image fetched (no multiplied billing)");
        // The composite intersect mask (hero-based) references the same file — confirms the hero spec branch.
        assert.equal(spec.layers[0].mask.kind, "composite", "hero-based spec uses the image-composite motion mask");
        await assert.rejects(stat(src), "temp hero file cleaned up after the render settled");
    }
    finally {
        globalThis.fetch = origFetch2;
    }
});
test("(b) Picsum-only (no semantic provider) → no hero, synth spec, ZERO fetches", async () => {
    const cap = capturingScopper();
    const f = stubImageFetch(Buffer.from("unused"));
    try {
        const registry = new Map();
        const ts = createBenchTools({
            designSystem: ds,
            registry,
            benchClient,
            scopperClient: cap.client,
            heroProvider: null, // force OFF ⇒ exactly like a Picsum-only environment
        });
        const cine = ts.find((t) => t.name === "generate_cinemagraph");
        const id = placeholderId(await cine.execute("t", { subject: "mountain lake" }));
        await registry.get(id);
        const spec = cap.lastSpec();
        assert.ok(spec, "the Scopper spec path rendered (synth)");
        assert.equal(spec.source.src, undefined, "no hero ⇒ synth source (no source.src)");
        assert.ok(spec.source.synth, "synth source present");
        assert.equal(f.calls(), 0, "no semantic provider ⇒ ZERO image fetches (no spend, no random hero)");
    }
    finally {
        globalThis.fetch = origFetch2;
    }
});
test("(c) fetch failure → synth fallback (never throws the vibe)", async () => {
    const cap = capturingScopper();
    globalThis.fetch = (async () => ({
        ok: false,
        status: 500,
        headers: { get: () => null },
        arrayBuffer: async () => new ArrayBuffer(0),
    }));
    try {
        const registry = new Map();
        const ts = createBenchTools({
            designSystem: ds,
            registry,
            benchClient,
            scopperClient: cap.client,
            heroProvider: semanticProvider(["https://x/1.png"]),
        });
        const cine = ts.find((t) => t.name === "generate_cinemagraph");
        const id = placeholderId(await cine.execute("t", { subject: "river delta" }));
        const frag = await registry.get(id);
        assert.ok(frag, "the render still produced a fragment (degraded, not thrown)");
        const spec = cap.lastSpec();
        assert.equal(spec.source.src, undefined, "fetch failure ⇒ synth source (no hero)");
        assert.ok(spec.source.synth, "fell back to the synth spec");
    }
    finally {
        globalThis.fetch = origFetch2;
    }
});
// ─── W4(c): per-part rigged-subject cinemagraph — OPT-IN + degrades ──────────────────────────────
/**
 * A scopper client with the OPTIONAL renderSubjectCinemagraph capability. Records both the last spec it
 * was asked to render (living-photo/synth path) AND the hero path handed to the rig path, plus whether
 * the rig path was invoked at all. `rigMode`: 'ok' returns rig frames; 'fail' rejects (decompose miss).
 */
function rigScopper(rigMode) {
    let last;
    let rigCalls = 0;
    let lastHero;
    return {
        lastSpec: () => last,
        rigCalls: () => rigCalls,
        lastHeroPath: () => lastHero,
        client: {
            renderCinemagraph: async (o) => {
                last = o.spec;
                return { frames: [Buffer.from("spec-a"), Buffer.from("spec-b")], fps: 10, spec: "{}" };
            },
            renderSubjectCinemagraph: async (o) => {
                rigCalls++;
                lastHero = o.heroPath;
                if (rigMode === "fail")
                    throw new Error("subject: decomposed only 0 part(s) (need ≥2 for a per-part rig)");
                return { frames: [Buffer.from("rig-a"), Buffer.from("rig-b"), Buffer.from("rig-c")], fps: 12, spec: "{}" };
            },
        },
    };
}
const origRigProvider = process.env["ASA_CINEMAGRAPH_PROVIDER"];
function restoreRigProvider() {
    if (origRigProvider === undefined)
        delete process.env["ASA_CINEMAGRAPH_PROVIDER"];
    else
        process.env["ASA_CINEMAGRAPH_PROVIDER"] = origRigProvider;
}
test("(rig-off) flag unset ⇒ the rig path is NEVER attempted; living-photo (b) is used", async () => {
    delete process.env["ASA_CINEMAGRAPH_PROVIDER"];
    const cap = rigScopper("ok");
    const f = stubImageFetch(Buffer.from("HEROPNG"));
    try {
        const registry = new Map();
        const ts = createBenchTools({
            designSystem: ds,
            registry,
            benchClient,
            scopperClient: cap.client,
            heroProvider: semanticProvider(["https://x/1.png"]),
        });
        const cine = ts.find((t) => t.name === "generate_cinemagraph");
        const id = placeholderId(await cine.execute("t", { subject: "misty forest" }));
        await registry.get(id);
        assert.equal(cap.rigCalls(), 0, "rig OFF ⇒ renderSubjectCinemagraph is not called");
        const spec = cap.lastSpec();
        assert.ok(spec, "the living-photo spec path rendered (byte-identical to before)");
        assert.equal(spec.layers[0].mask.kind, "composite", "living-photo (b) hero spec");
        assert.equal(f.calls(), 1, "exactly one hero fetch");
    }
    finally {
        globalThis.fetch = origFetch2;
        restoreRigProvider();
    }
});
test("(rig-on-ok) flag=rig + hero sourced + decompose OK ⇒ rig frames used, living-photo NOT rendered", async () => {
    process.env["ASA_CINEMAGRAPH_PROVIDER"] = "rig";
    const cap = rigScopper("ok");
    const f = stubImageFetch(Buffer.from("HEROPNG"));
    try {
        const registry = new Map();
        const ts = createBenchTools({
            designSystem: ds,
            registry,
            benchClient,
            scopperClient: cap.client,
            heroProvider: semanticProvider(["https://x/1.png"]),
        });
        const cine = ts.find((t) => t.name === "generate_cinemagraph");
        const id = placeholderId(await cine.execute("t", { subject: "a winged creature" }));
        const frag = (await registry.get(id));
        assert.equal(cap.rigCalls(), 1, "rig ON ⇒ the rig path was attempted");
        assert.ok(/asa-hero-.*hero\.png$/.test(cap.lastHeroPath() ?? ""), "the sourced hero temp file was handed to the rig");
        assert.equal(cap.lastSpec(), undefined, "rig success ⇒ the living-photo spec render was NOT reached");
        assert.ok(frag.includes("<canvas") && frag.includes("data:image/png;base64,"), "rig frames baked into a canvas fragment");
        assert.equal(f.calls(), 1, "still exactly one hero fetch (no multiplied billing)");
    }
    finally {
        globalThis.fetch = origFetch2;
        restoreRigProvider();
    }
});
test("(rig-on-degrade) flag=rig but decompose FAILS ⇒ degrades to living-photo (b), never throws", async () => {
    process.env["ASA_CINEMAGRAPH_PROVIDER"] = "rig";
    const cap = rigScopper("fail");
    const f = stubImageFetch(Buffer.from("HEROPNG"));
    try {
        const registry = new Map();
        const ts = createBenchTools({
            designSystem: ds,
            registry,
            benchClient,
            scopperClient: cap.client,
            heroProvider: semanticProvider(["https://x/1.png"]),
        });
        const cine = ts.find((t) => t.name === "generate_cinemagraph");
        const id = placeholderId(await cine.execute("t", { subject: "river delta" }));
        const frag = await registry.get(id);
        assert.equal(cap.rigCalls(), 1, "the rig path WAS attempted");
        assert.ok(frag, "a fragment was still produced (degraded, not thrown)");
        const spec = cap.lastSpec();
        assert.ok(spec, "fell back to the living-photo spec render");
        assert.equal(spec.source.src !== undefined || spec.layers[0].mask.kind === "composite", true, "living-photo (b) hero spec used on degrade");
    }
    finally {
        globalThis.fetch = origFetch2;
        restoreRigProvider();
    }
});
test("(rig-on-no-hero) flag=rig but NO semantic provider ⇒ synth spec, rig NOT attempted, zero fetches", async () => {
    process.env["ASA_CINEMAGRAPH_PROVIDER"] = "rig";
    const cap = rigScopper("ok");
    const f = stubImageFetch(Buffer.from("unused"));
    try {
        const registry = new Map();
        const ts = createBenchTools({
            designSystem: ds,
            registry,
            benchClient,
            scopperClient: cap.client,
            heroProvider: null, // force OFF ⇒ no hero to decompose
        });
        const cine = ts.find((t) => t.name === "generate_cinemagraph");
        const id = placeholderId(await cine.execute("t", { subject: "mountain lake" }));
        await registry.get(id);
        assert.equal(cap.rigCalls(), 0, "no hero ⇒ the rig path is not attempted (it decomposes a hero)");
        const spec = cap.lastSpec();
        assert.ok(spec.source.synth, "synth source (no hero)");
        assert.equal(f.calls(), 0, "no semantic provider ⇒ zero fetches");
    }
    finally {
        globalThis.fetch = origFetch2;
        restoreRigProvider();
    }
});
test("(rig-on-no-capability) flag=rig but client lacks renderSubjectCinemagraph ⇒ living-photo (b), no throw", async () => {
    process.env["ASA_CINEMAGRAPH_PROVIDER"] = "rig";
    const cap = capturingScopper(); // client WITHOUT renderSubjectCinemagraph
    const f = stubImageFetch(Buffer.from("HEROPNG"));
    try {
        const registry = new Map();
        const ts = createBenchTools({
            designSystem: ds,
            registry,
            benchClient,
            scopperClient: cap.client,
            heroProvider: semanticProvider(["https://x/1.png"]),
        });
        const cine = ts.find((t) => t.name === "generate_cinemagraph");
        const id = placeholderId(await cine.execute("t", { subject: "coastal cliffs" }));
        const frag = await registry.get(id);
        assert.ok(frag, "fragment produced");
        assert.ok(cap.lastSpec(), "living-photo (b) spec rendered — no rig capability, graceful");
        assert.equal(f.calls(), 1, "one hero fetch");
    }
    finally {
        globalThis.fetch = origFetch2;
        restoreRigProvider();
    }
});
test("bench assets fire concurrently — total wall-time ≈ the slowest, not the sum", async () => {
    let inFlight = 0;
    let maxInFlight = 0;
    const slowClient = {
        generateLogo: async () => ({ svg: "<svg/>", source: "{}", tokensConsumed: [] }),
        generateIllustration: async () => {
            inFlight++;
            maxInFlight = Math.max(maxInFlight, inFlight);
            await new Promise((r) => setTimeout(r, 60));
            inFlight--;
            return { svg: "<svg id='illo'/>", source: "{}", tokensConsumed: [] };
        },
        recolorFromIr: async () => "<svg/>",
    };
    const registry = new Map();
    const ts = createBenchTools({ designSystem: ds, registry, benchClient: slowClient, scopperClient });
    const illo = ts.find((t) => t.name === "generate_illustration");
    // The agent requests three illustrations back-to-back; execute() returns immediately (fire-and-defer).
    await illo.execute("t", { subject: "one" });
    await illo.execute("t", { subject: "two" });
    await illo.execute("t", { subject: "three" });
    await inlineAssets("<!--asa-asset:a1--><!--asa-asset:a2--><!--asa-asset:a3-->", registry);
    assert.equal(maxInFlight, 3, "all three generations were in flight at once (concurrent, not serial)");
});
// ─── Track B: interactive magnifier lens (add_lens) — money-safe, degrades to the token pattern ──
test("add_lens with a semantic provider → interactive loupe over the sourced image URL", async () => {
    const registry = new Map();
    const ts = createBenchTools({
        designSystem: ds,
        registry,
        benchClient,
        scopperClient,
        heroProvider: semanticProvider(["https://lens.example/a.jpg", "https://lens.example/b.jpg"]),
    });
    const lens = ts.find((t) => t.name === "add_lens");
    const id = placeholderId(await lens.execute("t", { subject: "brass telescope closeup" }));
    const frag = (await registry.get(id));
    assert.ok(frag.includes('class="asa-lens-glass"'), "an interactive lens fragment");
    assert.ok(frag.includes("https://lens.example/"), "the loupe magnifies the sourced photo URL");
    assert.ok(frag.includes("(hover: hover) and (pointer: fine)"), "touch-safe (fine pointers only)");
    assert.ok(frag.includes(`asa-lens-${id}`), "uniquely scoped by the asset id");
});
test("add_lens with NO semantic provider → loupe over the on-brand token pattern, ZERO fetches/spend", async () => {
    const origFetchL = globalThis.fetch;
    let fetches = 0;
    globalThis.fetch = (async () => {
        fetches++;
        return { ok: true, json: async () => ({}), arrayBuffer: async () => new ArrayBuffer(0), headers: { get: () => null } };
    });
    try {
        const registry = new Map();
        const ts = createBenchTools({
            designSystem: ds,
            registry,
            benchClient,
            scopperClient,
            heroProvider: null, // force OFF ⇒ no random photo → the token pattern supplies magnifiable detail
        });
        const lens = ts.find((t) => t.name === "add_lens");
        const id = placeholderId(await lens.execute("t", { subject: "anything" }));
        const frag = (await registry.get(id));
        assert.ok(frag.includes('class="asa-lens-glass"'), "still an interactive lens");
        assert.ok(frag.includes("data:image/svg+xml,"), "magnifies the generated token pattern (no photo)");
        assert.ok(!/src="https?:/.test(frag), "no external photo URL");
        assert.equal(fetches, 0, "no provider ⇒ ZERO network fetches (no spend, no random image)");
    }
    finally {
        globalThis.fetch = origFetchL;
    }
});
test("add_lens is capped at one per page (a lens is a single focal moment)", async () => {
    const registry = new Map();
    const ts = createBenchTools({ designSystem: ds, registry, benchClient, scopperClient, heroProvider: null });
    const lens = ts.find((t) => t.name === "add_lens");
    const r1 = await lens.execute("t", { subject: "first" });
    assert.ok(placeholderId(r1), "first lens issues a placeholder");
    const r2 = await lens.execute("t", { subject: "second" });
    assert.equal(placeholderId(r2), null, "second lens is refused (limit one)");
    assert.match(firstText(r2), /already exists|limit one/i);
});
// ─── Lens Wave 3: WebGL mirror hero (add_mirror_hero) ────────────────────────────────────────────
test("add_mirror_hero registers a palette-baked WebGL kaleidoscope, capped at one per page", async () => {
    const registry = new Map();
    const ts = createBenchTools({ designSystem: ds, registry, benchClient, scopperClient, heroProvider: null });
    const mh = ts.find((t) => t.name === "add_mirror_hero");
    const id = placeholderId(await mh.execute("t", { segments: 10 }));
    const frag = (await registry.get(id));
    assert.ok(frag.includes("<canvas") && frag.includes("getContext('webgl'"), "a WebGL hero fragment");
    assert.ok(frag.includes("6.2831853/10.0"), "honours the requested segment count");
    assert.ok(frag.includes("const vec3 AC=vec3("), "the identity palette is baked into the shader");
    assert.ok(frag.includes("asa-mirror-fallback"), "ships the no-WebGL CSS fallback");
    const r2 = await mh.execute("t", {});
    assert.equal(placeholderId(r2), null, "second mirror hero refused (limit one)");
});
// ─── Image→ASCII art integration (generate_ascii_art, the upgraded engine in ASA) ────────────────
test("generate_ascii_art with no provider → ASCII of the brand monogram, ZERO fetches/spend", async () => {
    // Delivery DEFAULTS to editable (the run-length <pre> beats WebP on bytes), so no pin needed here.
    const origFetchA = globalThis.fetch;
    let fetches = 0;
    globalThis.fetch = (async () => { fetches++; return { ok: true, arrayBuffer: async () => new ArrayBuffer(0), headers: { get: () => null } }; });
    try {
        const registry = new Map();
        const ts = createBenchTools({ designSystem: ds, registry, benchClient, scopperClient, heroProvider: null });
        const art = ts.find((t) => t.name === "generate_ascii_art");
        const id = placeholderId(await art.execute("t", { style: "edge" }));
        const frag = (await registry.get(id));
        assert.ok(frag.startsWith('<pre id="asa-ascii-art-' + id), "default delivery is the coloured <pre> IR");
        assert.ok(frag.includes("<span style=\"color:"), "glyphs coloured from the palette");
        assert.equal(fetches, 0, "no provider ⇒ monogram fallback, ZERO network/spend");
    }
    finally {
        globalThis.fetch = origFetchA;
    }
});
test("ASA_ASSET_FORMAT=raster opts ascii delivery into a compiled WebP <img> (node-count tradeoff)", async () => {
    setAssetFormatForTest("raster");
    const origFetchA = globalThis.fetch;
    globalThis.fetch = (async () => { return { ok: true, arrayBuffer: async () => new ArrayBuffer(0), headers: { get: () => null } }; });
    try {
        const registry = new Map();
        const ts = createBenchTools({ designSystem: ds, registry, benchClient, scopperClient, heroProvider: null });
        const art = ts.find((t) => t.name === "generate_ascii_art");
        const id = placeholderId(await art.execute("t", { style: "edge" }));
        const frag = (await registry.get(id));
        assert.ok(frag.startsWith('<img id="asa-ascii-art-' + id), "opted-in delivery is a single compiled <img>");
        assert.ok(frag.includes("data:image/webp;base64,"), "self-contained WebP data URI");
        assert.ok(!frag.includes("<span"), "no glyph spans shipped");
    }
    finally {
        globalThis.fetch = origFetchA;
        setAssetFormatForTest(null);
    }
});
// ─── Interactive rigged character (add_interactive_character) ─────────────────────────────────────
const FAKE_BUNDLE = {
    version: 1, width: 64, height: 64,
    parts: [{ name: "body", role: "body", drawOrder: 0, rest: [], uv: [], indices: [], bones: [], skin: null, tex: { format: "png", width: 64, height: 64, data: "AAAA" } }],
};
test("add_interactive_character decomposes → embeds the Pixi rig runtime + bundle, capped at one", async () => {
    // A scopper client that also exports a rig bundle (mocked — the real path spawns the CLI). Records the
    // decompose call so we can assert the tool drives it with the subject-appropriate prompts/bones.
    let rigCall = null;
    const scopperWithRig = {
        renderCinemagraph: scopperClient.renderCinemagraph,
        exportRig: async (o) => { rigCall = o; return FAKE_BUNDLE; },
    };
    // A semantic provider + PNG-bytes fetch so sourceHeroImage persists a decodable subject file.
    const { createCanvas } = await import("@napi-rs/canvas");
    const cv = createCanvas(80, 80);
    const cx = cv.getContext("2d");
    cx.fillStyle = "#123";
    cx.fillRect(0, 0, 80, 80);
    const bytes = Buffer.from(cv.toBuffer("image/png"));
    const origFetch = globalThis.fetch;
    globalThis.fetch = (async () => ({
        ok: true, status: 200,
        headers: { get: (h) => (h.toLowerCase() === "content-type" ? "image/png" : null) },
        arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    }));
    try {
        const registry = new Map();
        const ts = createBenchTools({
            designSystem: ds, registry, benchClient, scopperClient: scopperWithRig,
            heroProvider: { name: "mock", search: async () => ["https://x/dragon.png"] },
        });
        const tool = ts.find((t) => t.name === "add_interactive_character");
        const id = placeholderId(await tool.execute("t", { subject: "a coiled dragon" }));
        assert.ok(id, "returns a placeholder");
        const frag = (await registry.get(id));
        assert.ok(frag.includes(`asa-rig-${id}`), "a uniquely scoped rig host");
        assert.ok(frag.includes("mountRig(") && frag.includes("const __RIG="), "inlines the runtime + bundle");
        assert.ok(rigCall !== null, "drove the decompose→rig export");
        assert.equal(rigCall.bones, 6, "requests a multi-bone chain");
        const r2 = await tool.execute("t", { subject: "another" });
        assert.equal(placeholderId(r2), null, "second character refused (limit one, WebGL)");
    }
    finally {
        globalThis.fetch = origFetch;
    }
});
test("add_interactive_character degrades cleanly: no transport → unavailable; no subject image → drops", async () => {
    // No exportRig on the client → the tool reports unavailable and registers nothing.
    const reg1 = new Map();
    const t1 = createBenchTools({ designSystem: ds, registry: reg1, benchClient, scopperClient }).find((t) => t.name === "add_interactive_character");
    const r1 = await t1.execute("t", { subject: "x" });
    assert.match(firstText(r1), /aren't available|not available/i);
    assert.equal(reg1.size, 0, "nothing registered when the rig transport is absent");
    // exportRig present but NO provider/local hero → the deferred asset resolves to "" (drops), no spend.
    const reg2 = new Map();
    const scopperWithRig = { renderCinemagraph: scopperClient.renderCinemagraph, exportRig: async () => FAKE_BUNDLE };
    const t2 = createBenchTools({ designSystem: ds, registry: reg2, benchClient, scopperClient: scopperWithRig, heroProvider: null }).find((t) => t.name === "add_interactive_character");
    const id = placeholderId(await t2.execute("t", { subject: "x" }));
    assert.equal(await reg2.get(id), "", "no subject image ⇒ the asset drops to empty");
});
test("generate_ascii_art renders the sourced photo when a semantic provider is active", async () => {
    const png = (() => {
        // A tiny valid PNG via the same canvas the driver uses (keeps the test self-contained).
        // eslint-disable-next-line @typescript-eslint/no-var-requires
        return null;
    })();
    void png;
    // Stub the image fetch to return real disc PNG bytes so sourceHeroImage persists a decodable file.
    const { createCanvas } = await import("@napi-rs/canvas");
    const c = createCanvas(120, 90);
    const x = c.getContext("2d");
    x.fillStyle = "#111";
    x.fillRect(0, 0, 120, 90);
    x.fillStyle = "#eee";
    x.beginPath();
    x.arc(60, 45, 30, 0, 7);
    x.fill();
    const bytes = Buffer.from(c.toBuffer("image/png"));
    const origFetchA = globalThis.fetch;
    globalThis.fetch = (async () => ({
        ok: true, status: 200,
        headers: { get: (h) => (h.toLowerCase() === "content-type" ? "image/png" : null) },
        arrayBuffer: async () => bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    }));
    try {
        const registry = new Map();
        const ts = createBenchTools({
            designSystem: ds, registry, benchClient, scopperClient,
            heroProvider: { name: "mock", search: async () => ["https://x/photo.png"] },
        });
        const art = ts.find((t) => t.name === "generate_ascii_art");
        const id = placeholderId(await art.execute("t", { subject: "a lighthouse", style: "dog" }));
        const frag = (await registry.get(id));
        assert.ok(frag.startsWith("<pre") && frag.includes("asa-ascii-art-" + id), "rendered the sourced photo to ASCII");
    }
    finally {
        globalThis.fetch = origFetchA;
    }
});
//# sourceMappingURL=bench-tools.test.js.map