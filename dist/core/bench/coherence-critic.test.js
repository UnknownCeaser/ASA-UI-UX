import { test } from "node:test";
import assert from "node:assert/strict";
import { auditCoherence, coherenceFindingsAsIssues } from "./coherence-critic.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { getArchetype } from "../archetypes/index.js";
const ds = resolveDesignSystem(getArchetype("editorial-kinetic"), { id: "v", prompt: "Aurora" });
const codes = (html) => auditCoherence(html, ds).map((f) => f.code);
test("a page built from the tokens is clean", () => {
    const html = `<style>:root{--asa-color-bg:#0a0a0a}</style><body style="background:var(--asa-color-bg);color:var(--asa-color-fg)"><h1 style="color:var(--asa-color-accent)">Hi</h1></body>`;
    assert.deepEqual(auditCoherence(html, ds), []);
});
test("a colour-heavy page that references the tokens ZERO times is flagged (spine ignored)", () => {
    const html = `<body style="background:#112233;color:#ffeecc">
    <div style="background:#334455"></div><div style="background:#556677"></div>
    <div style="background:#778899"></div><div style="background:#99aabb"></div>
    <div style="background:#bbccdd"></div><div style="background:#ddeeff"></div>
    <div style="background:#010203"></div><div style="background:#040506"></div>
    <div style="background:#070809"></div></body>`;
    assert.deepEqual(codes(html), ["color-spine-ignored"]);
    assert.equal(auditCoherence(html, ds)[0].severity, "P1");
});
test("a page that derives a few shades but DOES use the tokens is NOT flagged (false-positive-averse)", () => {
    const html = `<body style="background:var(--asa-color-bg)">
    <div style="border-color:#22334455"></div>
    <div style="box-shadow:0 0 8px #000000"></div>
    <div style="color:var(--asa-color-fg)"></div></body>`;
    assert.ok(!codes(html).includes("color-spine-ignored"), "token usage present → no spine finding");
});
test("declaring a foreign font with no typography tokens/identity family is a P2 advisory", () => {
    const html = `<style>body{font-family:"Comic Sans MS",cursive}</style><body style="color:var(--asa-color-fg)">x</body>`;
    const f = auditCoherence(html, ds);
    const typo = f.find((x) => x.code === "type-spine-ignored");
    assert.ok(typo && typo.severity === "P2", "foreign font → P2 type-spine finding");
});
test("using var(--asa-typography-*) clears the type finding", () => {
    const html = `<style>body{font-family:var(--asa-typography-bodyFamily)}</style><body style="color:var(--asa-color-fg)">x</body>`;
    assert.ok(!codes(html).includes("type-spine-ignored"));
});
test("coherenceFindingsAsIssues renders 'P1: ...' strings", () => {
    const html = Array.from({ length: 12 }, (_, i) => `<div style="background:#${(i + 10).toString(16).padStart(6, "0")}"></div>`).join("");
    const issues = coherenceFindingsAsIssues(auditCoherence(html, ds));
    assert.ok(issues.length >= 1 && issues[0].startsWith("P1: "));
});
//# sourceMappingURL=coherence-critic.test.js.map