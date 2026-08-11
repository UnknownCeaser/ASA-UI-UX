import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Value } from "@sinclair/typebox/value";
import { parseToolSkill, getToolSkill, selectSkillTools, assembleAssetSkills } from "./tool-skills.js";
import { BENCH_TOOL_SCHEMAS } from "./bench-tools.js";
const SKILLS_DIR = join(dirname(fileURLToPath(import.meta.url)), "skills");
test("parseToolSkill: valid file parses; unknown tool / missing frontmatter / empty body are fail-soft errors", () => {
    const errors = [];
    const ok = parseToolSkill(`---\ntool: generate_ascii_art\nsummary: glyph art\n---\n## What it makes\nGlyphs.`, "a.md", errors);
    assert.equal(ok?.tool, "generate_ascii_art");
    assert.equal(ok?.summary, "glyph art");
    assert.equal(parseToolSkill(`---\ntool: not_a_tool\n---\nbody`, "b.md", errors), null);
    assert.equal(parseToolSkill(`no frontmatter`, "c.md", errors), null);
    assert.equal(parseToolSkill(`---\ntool: add_lens\n---\n`, "d.md", errors), null, "empty body rejected");
    assert.equal(errors.length, 3);
});
test("every bench tool ships a skill manual and it loads through the registry", () => {
    for (const tool of Object.keys(BENCH_TOOL_SCHEMAS)) {
        const skill = getToolSkill(tool);
        assert.ok(skill, `missing skill for ${tool}`);
        assert.ok(skill.body.length > 400, `${tool} manual suspiciously short`);
    }
});
test("EVERY exemplar invocation in EVERY skill file validates against the tool's real schema", () => {
    const files = readdirSync(SKILLS_DIR).filter((f) => f.endsWith(".md"));
    assert.ok(files.length >= 8, "eight shipped manuals expected");
    let checked = 0;
    for (const f of files) {
        const src = readFileSync(join(SKILLS_DIR, f), "utf8");
        for (const m of src.matchAll(/```json\s*\n([\s\S]*?)```/g)) {
            let parsed;
            try {
                parsed = JSON.parse(m[1]);
            }
            catch (e) {
                assert.fail(`${f}: exemplar is not valid JSON: ${e instanceof Error ? e.message : e}`);
            }
            assert.ok(parsed.tool && parsed.args !== undefined, `${f}: exemplar must be {"tool", "args"}`);
            const schema = BENCH_TOOL_SCHEMAS[parsed.tool];
            assert.ok(schema, `${f}: exemplar references unknown tool "${parsed.tool}"`);
            const errs = [...Value.Errors(schema, parsed.args)];
            assert.equal(errs.length, 0, `${f}: exemplar for ${parsed.tool} fails its schema: ${errs.map((e) => `${e.path} ${e.message}`).join("; ")}`);
            checked++;
        }
    }
    assert.ok(checked >= 24, `expected a healthy exemplar count across manuals, got ${checked}`);
});
test("selectSkillTools: required assets map to their tools; techniques naming a tool pull it in; capped at 4", () => {
    assert.deepEqual(selectSkillTools(["cinemagraph"], []), ["generate_cinemagraph"]);
    const viaTechnique = selectSkillTools(undefined, ["stained-glass hero panels (generate_illustration renders leaded glass)"]);
    assert.deepEqual(viaTechnique, ["generate_illustration"]);
    const many = selectSkillTools(["cinemagraph", "rig", "lens", "screen-fx"], ["generate_illustration everywhere", "generate_ascii_art too"]);
    assert.equal(many.length, 4, "hard cap");
    assert.equal(many[0], "generate_cinemagraph", "required assets take priority");
});
test("assembleAssetSkills injects capped manuals for the selected tools only; empty when none selected", () => {
    const section = assembleAssetSkills(["cinemagraph"], ["also uses generate_ascii_art"]);
    assert.match(section, /<asset_skills>/);
    assert.match(section, /### generate_cinemagraph/);
    assert.match(section, /### generate_ascii_art/);
    assert.ok(!section.includes("### add_lens"), "unselected tools stay out");
    assert.equal(assembleAssetSkills([], []), "", "no selection → no section");
});
//# sourceMappingURL=tool-skills.test.js.map