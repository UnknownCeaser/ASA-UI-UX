import { test } from "node:test";
import assert from "node:assert/strict";
import { EDITORIAL_KINETIC, TERMINAL_INTERACTIVE } from "../../archetypes/index.js";
import { resolveDesignSystem } from "../../design-system/index.js";
import { deriveUiTokens } from "./tokens.js";
import { deriveUIContent } from "./content.js";
import { renderUIPage, uiTemplateCombos, UI_REGIONS, UI_SHELLS } from "./index.js";
const dsLight = resolveDesignSystem(EDITORIAL_KINETIC, { vibeId: "ui-t", prompt: "a food delivery admin" });
const dsDark = resolveDesignSystem(TERMINAL_INTERACTIVE, { vibeId: "ui-t2", prompt: "a game ops console" });
test("every shell × region combo renders a complete, token-native, script-free document", () => {
    for (const combo of uiTemplateCombos()) {
        const { html } = renderUIPage(dsLight, { ...combo, prompt: "a food delivery admin dashboard" });
        assert.match(html, /^<!DOCTYPE html>/, "standalone document");
        assert.ok(html.includes("--asa-color-bg:"), "identity vars projected");
        assert.ok(html.includes("var(--asa-color-bg)"), "templates consume tokens by var");
        assert.ok(!/<script\b/i.test(html), `no JS in a UI template (${combo.shellVariant}/${combo.region})`);
        assert.ok(html.includes(":focus-visible"), "keyboard focus is styled");
        assert.ok(!/#6366f1|#7c3aed|#8b5cf6/i.test(html), "no AI-default indigo");
    }
    assert.equal(uiTemplateCombos().length, UI_SHELLS.length * UI_REGIONS.length);
});
test("deterministic: the same identity + prompt renders byte-identical HTML", () => {
    const a = renderUIPage(dsDark, { region: "data-table", shellVariant: 1, prompt: "a game ops console" });
    const b = renderUIPage(dsDark, { region: "data-table", shellVariant: 1, prompt: "a game ops console" });
    assert.equal(a.html, b.html);
});
test("re-theming: the same content on two identities differs only by identity (both render)", () => {
    const content = deriveUIContent("invoice tracker for freelancers", dsLight);
    const light = renderUIPage(dsLight, { region: "settings-form", content });
    const dark = renderUIPage(dsDark, { region: "settings-form", content });
    assert.notEqual(light.html, dark.html, "identities actually differ");
    for (const h of [light.html, dark.html])
        assert.ok(h.includes("Billing profile"), "same content slots");
});
test("content derivation is domain-aware + deterministic; UNTRUSTED text is escaped at render", () => {
    const food = deriveUIContent("a food delivery admin", dsLight);
    assert.equal(food.entity, "Orders");
    const game = deriveUIContent("player management for a game studio", dsLight);
    assert.equal(game.entity, "Players");
    assert.deepEqual(deriveUIContent("a food delivery admin", dsLight), food, "same prompt → same content");
    const hostile = { ...food, product: `<script>alert(1)</script>`, pageTitle: food.pageTitle };
    const { html } = renderUIPage(dsLight, { region: "data-table", content: hostile });
    assert.ok(!html.includes("<script>alert(1)</script>"), "product name is escaped");
});
test("every region renders a REAL empty state when its data is empty", () => {
    const base = deriveUIContent("a food delivery admin", dsLight);
    const empty = { ...base, rows: [], listItems: [], formGroups: [] };
    for (const region of ["data-table", "settings-form", "master-detail"]) {
        const { html } = renderUIPage(dsLight, { region, content: empty });
        assert.ok(html.includes(base.emptyTitle), `${region} shows the empty title`);
        assert.ok(html.includes(base.emptyBody), `${region} shows the empty body`);
    }
});
test("derived UI tokens: semantics differ across identities and focus ring uses the accent", () => {
    const light = deriveUiTokens(dsLight);
    const dark = deriveUiTokens(dsDark);
    assert.notEqual(light.success, dark.success, "semantic colours take the identity's temperature");
    assert.equal(typeof light.darkGround, "boolean");
    assert.match(light.focusRing, /rgba\(/, "focus ring is a concrete shadow");
});
test("data-table region: tabular numerals + toned badges are present", () => {
    const { html } = renderUIPage(dsLight, { region: "data-table", prompt: "a food delivery admin" });
    assert.match(html, /tabular-nums/, "numeric cells use tabular figures");
    assert.ok(html.includes("Delivered") || html.includes("Preparing"), "badge cells rendered");
});
//# sourceMappingURL=ui-templates.test.js.map