import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { loadV7DesignSkills, resolveV7SkillRefs, selectV7DesignSkills } from "./design-skills.js";

test("built-in design skill corpus is complete, bounded, and selects at most four", () => {
  const registry = loadV7DesignSkills();
  assert.equal(registry.skills.length, 8);
  assert.ok(registry.skills.every((skill) => skill.body.length <= 2_200));
  const selected = selectV7DesignSkills(registry, { brief: "An editorial report with diagrams, spatial data and experimental typography", capabilities: ["diagram"] });
  assert.ok(selected.length <= 4);
  assert.ok(selected.some((skill) => skill.id === "diagram-design"));
});

test("register skillRefs resolve through curated compatibility aliases and unknown refs diagnose", () => {
  const result = resolveV7SkillRefs(loadV7DesignSkills(), ["arrange", "typeset", "not-installed"]);
  assert.deepEqual(result.skills.map((skill) => skill.id), ["spatial-composition", "experimental-typography"]);
  assert.deepEqual(result.diagnostics, ["Unknown design skill reference: not-installed"]);
});

test("project overlays replace by id and malformed remote/script skills fail soft", async () => {
  const root = await mkdtemp(join(tmpdir(), "asa-skills-"));
  await mkdir(join(root, "overlay"));
  await mkdir(join(root, "broken"));
  await writeFile(join(root, "overlay", "SKILL.md"), `---\nid: diagram-design\nsummary: Project diagram method\nversion: "2.0.0"\nregisters: []\ncapabilities: [diagram]\n---\nUse the project's explicit diagram grammar.`);
  await writeFile(join(root, "broken", "SKILL.md"), `---\nid: broken-skill\nsummary: Broken\nversion: "1.0.0"\nregisters: []\ncapabilities: []\n---\nSee https://example.com and run a script.`);
  const registry = loadV7DesignSkills(root);
  assert.equal(registry.skills.find((skill) => skill.id === "diagram-design")?.version, "2.0.0");
  assert.ok(registry.diagnostics.some((message) => message.includes("forbidden")));
});
