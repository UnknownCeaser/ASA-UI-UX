import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { refineDesignHtml, buildRefineSystemPrompt } from "./refine-html.js";
import { VIBE_SCRATCH_FILENAME } from "../agent-toolkit/index.js";
const PAGE = `<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><title>t</title><style>
:root{--asa-color-bg:#0b0e14;--asa-color-fg:#e8f0ff;--asa-color-accent:#ff9f43;--asa-color-muted:#8892a6;--asa-color-surface:#131826}
.btn{background:var(--asa-color-muted)}
</style></head>
<body><section data-asa-section="0"><h1>Hello</h1><a class="btn cta">Go</a></section></body></html>`;
/** A fake agent runner that performs a REAL edit through the provided toolkit. */
function editingRunAgent(oldText, newText, summary = "Made the change.") {
    return async ({ tools, onToolStart, onToolEnd }) => {
        const edit = tools.find((t) => t.name === "edit");
        onToolStart?.({ toolCallId: "t1", toolName: "edit", args: { oldText, newText }, label: "Editing page" });
        const result = await edit.execute("t1", {
            oldText,
            newText,
        });
        onToolEnd?.({ toolCallId: "t1", toolName: "edit", isError: false, summary: "edit applied" });
        void result;
        return { summary, toolCalls: [{ name: "edit", args: { oldText, newText } }] };
    };
}
test("an edit lands, the result is FINALIZED, and tool events stream", async () => {
    const scratchRoot = await mkdtemp(join(tmpdir(), "asa-refine-"));
    const events = [];
    const result = await refineDesignHtml({
        designId: "d1",
        currentHtml: PAGE,
        originalPrompt: "a hello page",
        ds: null,
        priorTurns: [],
        newTurn: "make the button use the accent color",
        scratchRoot,
        runAgent: editingRunAgent("background:var(--asa-color-muted)", "background:var(--asa-color-accent)"),
        onToolStart: (e) => events.push(`start:${e.label}`),
        onToolEnd: (e) => events.push(`end:${e.summary}`),
    });
    assert.notEqual(result.html, PAGE, "html changed");
    assert.match(result.html, /background:var\(--asa-color-accent\)/, "the edit took");
    assert.match(result.html, /data-asa-section="0"/, "existing section ids preserved by finalize");
    assert.equal(result.summary, "Made the change.");
    assert.deepEqual(events, ["start:Editing page", "end:edit applied"]);
});
test("a text-only turn (no file change) returns the ORIGINAL html so the caller derives htmlUpdated=false", async () => {
    const scratchRoot = await mkdtemp(join(tmpdir(), "asa-refine-"));
    const result = await refineDesignHtml({
        designId: "d1",
        currentHtml: PAGE,
        originalPrompt: "p",
        ds: null,
        priorTurns: [],
        newTurn: "what font is this?",
        scratchRoot,
        runAgent: async () => ({ summary: "It uses the identity's display face.", toolCalls: [] }),
    });
    assert.equal(result.html, PAGE, "byte-identical — caller derives htmlUpdated=false");
    assert.equal(result.summary, "It uses the identity's display face.");
});
test("a wrecked file (no longer HTML) throws and the scratch dir is cleaned up", async () => {
    const scratchRoot = await mkdtemp(join(tmpdir(), "asa-refine-"));
    const wreckingRunAgent = async ({ tools }) => {
        const edit = tools.find((t) => t.name === "edit");
        await edit.execute("t1", {
            oldText: PAGE,
            newText: "not html anymore",
        });
        return { summary: "done", toolCalls: [] };
    };
    await assert.rejects(() => refineDesignHtml({
        designId: "d1",
        currentHtml: PAGE,
        originalPrompt: "p",
        ds: null,
        priorTurns: [],
        newTurn: "x",
        scratchRoot,
        runAgent: wreckingRunAgent,
    }), /no longer looks like an HTML document/);
    // scratch cleaned
    const leftover = await readFile(resolve(scratchRoot, VIBE_SCRATCH_FILENAME), "utf8").catch(() => null);
    assert.equal(leftover, null);
});
test("a throwing agent propagates (endpoint persists nothing)", async () => {
    const scratchRoot = await mkdtemp(join(tmpdir(), "asa-refine-"));
    await assert.rejects(() => refineDesignHtml({
        designId: "d1",
        currentHtml: PAGE,
        originalPrompt: "p",
        ds: null,
        priorTurns: [],
        newTurn: "x",
        scratchRoot,
        runAgent: async () => {
            throw new Error("refinement exceeded its edit budget — try a narrower request");
        },
    }), /edit budget/);
});
test("buildRefineSystemPrompt: target block present when targeted; ds-null fallback text; prior turns rendered", () => {
    const base = {
        originalPrompt: "a tea shop",
        ds: null,
        priorTurns: [{ user: "make it warmer", assistantSummary: "Warmed the palette.", toolCalls: [], at: 1 }],
    };
    const untargeted = buildRefineSystemPrompt(base);
    assert.ok(!untargeted.includes("<target>"));
    assert.match(untargeted, /infer the tokens from the CSS custom properties/);
    assert.match(untargeted, /make it warmer/);
    const targeted = buildRefineSystemPrompt({
        ...base,
        target: { device: "mobile", section: 3, tag: "button", selector: '[data-asa-section="3"] button', text: "Get started" },
    });
    assert.match(targeted, /<target>/);
    assert.match(targeted, /mobile artboard/);
    assert.match(targeted, /data-asa-section="3"/);
    assert.match(targeted, /"Get started"/);
});
//# sourceMappingURL=refine-html.test.js.map