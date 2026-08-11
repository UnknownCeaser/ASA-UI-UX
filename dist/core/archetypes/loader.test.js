import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseArchetypeFile, archetypeFromFile, loadArchetypeDir } from "./loader.js";
import { COLOR_BY_MOOD, TYPE_BY_STANCE, LAYOUT_BY_STANCE } from "../design-system/tables.js";
const KNOWN = new Set(["terminal-interactive"]);
const FULL_FILE = `---
id: my-brutalist-zine
name: Brutalist Zine
description: Photocopied punk zine energy — harsh crops, tape, staples.
colorMood: mono-ink
typographyStance: brutalist-grotesk
layoutStance: broken-collage
permissions:
  - violate-grid-alignment
  - not-a-real-permission
techniques:
  - Xerox-grain texture on every image
references:
  - name: some zine
    url: https://example.com
playbook:
  primitives: [css-only, canvas]
  primitiveRequired: false
---

## The world
Photocopiers, staples, spray adhesive.
`;
test("a full user file becomes a first-class archetype with defaults + vocab filtering", () => {
    const errors = [];
    // Use REAL enum values so this test tracks the live vocabulary.
    const mood = Object.keys(COLOR_BY_MOOD)[0];
    const typo = Object.keys(TYPE_BY_STANCE)[0];
    const layout = Object.keys(LAYOUT_BY_STANCE)[0];
    const src = FULL_FILE.replace("mono-ink", mood).replace("brutalist-grotesk", typo).replace("broken-collage", layout);
    const parsed = parseArchetypeFile(src, "zine.md", KNOWN, errors);
    assert.ok(parsed, `must parse; errors: ${errors.join("; ")}`);
    assert.equal(parsed.id, "my-brutalist-zine");
    assert.match(parsed.body, /Photocopiers/);
    assert.ok(errors.some((e) => e.includes("not-a-real-permission")), "unknown permission warned");
    const arch = archetypeFromFile(parsed);
    assert.equal(arch.colorMood, mood);
    assert.deepEqual(arch.permissions, ["violate-grid-alignment"], "only vocab permissions kept");
    assert.deepEqual(arch.primitives, ["css-only", "canvas"]);
    assert.equal(arch.primitiveRequired, false);
});
test("a NEW id missing identity axes is rejected; a KNOWN id may be partial (companion)", () => {
    const errors = [];
    const partial = `---\nid: some-new-style\nname: Some Style\n---\nbody`;
    assert.equal(parseArchetypeFile(partial, "p.md", KNOWN, errors), null, "new id needs full axes");
    assert.ok(errors.some((e) => e.includes("missing required fields")));
    const companion = `---\nid: terminal-interactive\n---\n## Dossier\nGreen phosphor everything.`;
    const parsed = parseArchetypeFile(companion, "c.md", KNOWN, []);
    assert.ok(parsed, "known id with body-only is a valid companion");
    assert.deepEqual(parsed.patch, {}, "no fields provided → empty patch");
    assert.match(parsed.body, /phosphor/);
});
test("an enum typo on a machine axis rejects the file (it would silently break the resolver)", () => {
    const errors = [];
    const bad = `---\nid: terminal-interactive\ncolorMood: vibey-vibes\n---\nbody`;
    assert.equal(parseArchetypeFile(bad, "bad.md", KNOWN, errors), null);
    assert.ok(errors.some((e) => e.includes('unknown colorMood "vibey-vibes"')));
});
test("malformed YAML / missing frontmatter / bad id are all fail-soft errors, never throws", () => {
    const errors = [];
    assert.equal(parseArchetypeFile("no frontmatter at all", "a.md", KNOWN, errors), null);
    assert.equal(parseArchetypeFile("---\n[unclosed\n---\nbody", "b.md", KNOWN, errors), null);
    assert.equal(parseArchetypeFile("---\nid: Has Spaces\n---\nbody", "c.md", KNOWN, errors), null);
    assert.equal(errors.length, 3, "one collected error per bad file");
});
test("loadArchetypeDir reads a real directory, skips bad files, dedupes ids, tolerates a missing dir", async () => {
    const dir = await mkdtemp(join(tmpdir(), "asa-arch-"));
    await writeFile(join(dir, "ok.md"), `---\nid: terminal-interactive\n---\nDossier text.`);
    await writeFile(join(dir, "dupe.md"), `---\nid: terminal-interactive\n---\nSecond file, same id.`);
    await writeFile(join(dir, "broken.md"), `no frontmatter`);
    await writeFile(join(dir, "not-md.txt"), `ignored`);
    const { files, errors } = loadArchetypeDir(dir, KNOWN);
    assert.equal(files.length, 1, "one usable file (dupe + broken skipped)");
    assert.ok(errors.some((e) => e.includes("duplicate archetype id")));
    assert.ok(errors.some((e) => e.includes("no YAML frontmatter")));
    const missing = loadArchetypeDir(join(dir, "does-not-exist"), KNOWN);
    assert.deepEqual(missing, { files: [], errors: [] }, "absent dir is the quiet common case");
});
//# sourceMappingURL=loader.test.js.map