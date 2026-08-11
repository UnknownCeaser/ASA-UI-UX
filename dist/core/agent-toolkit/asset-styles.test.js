import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Value } from "@sinclair/typebox/value";
import { parseAssetStyle, listAssetStyles, matchAssetStyles, assembleAssetStyles, STYLE_TOOL_SCHEMAS } from "./asset-styles.js";
const STYLES_DIR = join(dirname(fileURLToPath(import.meta.url)), "styles");
/** Run fn with a temporary env, restoring afterwards. */
function withEnv(patch, fn) {
    const saved = {};
    for (const [k, v] of Object.entries(patch)) {
        saved[k] = process.env[k];
        if (v === undefined)
            delete process.env[k];
        else
            process.env[k] = v;
    }
    try {
        fn();
    }
    finally {
        for (const [k, v] of Object.entries(saved)) {
            if (v === undefined)
                delete process.env[k];
            else
                process.env[k] = v;
        }
    }
}
test("parseAssetStyle: valid file parses; bad id / unknown tool / no match keywords / unknown requires rejected", () => {
    const errors = [];
    const ok = parseAssetStyle(`---\nstyle: pixel-thing\ntools: [generate_ascii_art]\nmatch: [pixel, retro]\nsummary: s\n---\nbody text`, "a.md", errors);
    assert.equal(ok?.style, "pixel-thing");
    assert.deepEqual(ok?.match, ["pixel", "retro"]);
    assert.equal(parseAssetStyle(`---\nstyle: Bad Id\ntools: [generate_ascii_art]\nmatch: [x]\n---\nb`, "b.md", errors), null);
    assert.equal(parseAssetStyle(`---\nstyle: x-y\ntools: [not_a_tool]\nmatch: [x]\n---\nb`, "c.md", errors), null);
    assert.equal(parseAssetStyle(`---\nstyle: x-y\ntools: [generate_ascii_art]\n---\nb`, "d.md", errors), null, "match required");
    assert.equal(parseAssetStyle(`---\nstyle: x-y\ntools: [generate_ascii_art]\nmatch: [x]\nrequires: gpu\n---\nb`, "e.md", errors), null, "unknown requires rejected");
    assert.equal(errors.length, 4);
});
test("shipped recipes: all load; EVERY exemplar validates against the tool's real schema", (t) => {
    if (!existsSync(STYLES_DIR))
        return t.skip("styles library not shipped yet");
    const files = readdirSync(STYLES_DIR).filter((f) => f.endsWith(".md"));
    assert.ok(files.length >= 8, `expected the shipped style library, found ${files.length}`);
    assert.ok(listAssetStyles().length >= 8, "registry loaded the library");
    let checked = 0;
    for (const f of files) {
        const src = readFileSync(join(STYLES_DIR, f), "utf8");
        for (const m of src.matchAll(/```json\s*\n([\s\S]*?)```/g)) {
            const parsed = JSON.parse(m[1]);
            assert.ok(parsed.tool && parsed.args !== undefined, `${f}: exemplar must be {"tool", "args"}`);
            const schema = STYLE_TOOL_SCHEMAS[parsed.tool];
            assert.ok(schema, `${f}: unknown tool "${parsed.tool}"`);
            const errs = [...Value.Errors(schema, parsed.args)];
            assert.equal(errs.length, 0, `${f}: ${parsed.tool} exemplar fails schema: ${errs.map((e) => `${e.path} ${e.message}`).join("; ")}`);
            checked++;
        }
    }
    assert.ok(checked >= 16, `healthy exemplar count expected, got ${checked}`);
});
const FIXTURES = [
    { style: "pixel-a", tools: ["generate_ascii_art"], match: ["pixel", "fantasy"], requires: "fal-images", body: "b" },
    { style: "halftone-b", tools: ["generate_ascii_art"], match: ["newsprint", "halftone"], body: "b" },
];
test("matching: user prompt keywords select recipes; fal-gated recipes only surface when fal images are ON", () => {
    withEnv({ ASA_IMAGE_PROVIDER: undefined, FAL_KEY: undefined }, () => {
        const off = matchAssetStyles("", "make me a pixelated fantasy site", FIXTURES);
        assert.deepEqual(off.map((s) => s.style), [], "fal recipe hidden when provider is stock");
    });
    withEnv({ ASA_IMAGE_PROVIDER: "fal", FAL_KEY: "k" }, () => {
        const on = matchAssetStyles("", "make me a pixelated fantasy site", FIXTURES);
        assert.deepEqual(on.map((s) => s.style), ["pixel-a"], "two keyword hits beat none; fal recipe surfaces");
    });
    const news = matchAssetStyles("newsprint-broadsheet archetype", "a broadsheet with halftone newsprint photos", FIXTURES);
    assert.deepEqual(news.map((s) => s.style), ["halftone-b"]);
});
test("assembleAssetStyles: shipped pixel recipe lands for a pixelate prompt when fal is on; silent otherwise-empty", (t) => {
    if (!existsSync(STYLES_DIR))
        return t.skip("styles library not shipped yet");
    withEnv({ ASA_IMAGE_PROVIDER: "fal", FAL_KEY: "k" }, () => {
        const section = assembleAssetStyles("fantasy-mythic arcane-ember", "please pixelate the hero art");
        assert.match(section, /<asset_styles>/);
        assert.match(section, /pixel/i);
    });
    assert.equal(assembleAssetStyles("zzz", "qqq"), "", "no matches → no section");
});
test("explicit user direction outranks ambient world-words: 'background image' beats archetype-name matches", (t) => {
    if (!existsSync(STYLES_DIR))
        return t.skip("styles library not shipped yet");
    withEnv({ ASA_IMAGE_PROVIDER: "fal", FAL_KEY: "k" }, () => {
        const m = matchAssetStyles("fantasy-mythic Mythic Fantasy arcane-ember mythic-tableau", "a website with a background image of a dreamy warm fantasy scene");
        assert.equal(m[0]?.style, "immersive-painted-backdrop", `user's explicit ask wins; got ${m.map((s) => s.style).join(",")}`);
    });
});
//# sourceMappingURL=asset-styles.test.js.map