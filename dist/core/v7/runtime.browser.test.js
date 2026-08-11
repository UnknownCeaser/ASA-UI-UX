import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { createDefaultArtistryIntent } from "./artistry.js";
import { compilePageDocument } from "./compiler.js";
import { editorialFixture, marketingFixture } from "./fixtures.js";
import { createFallbackIntentPlan } from "./intent.js";
import { getArchetypeRegister } from "./profiles.js";
import { resolveStyleCommitment } from "./registers.js";
import { applyV7ChoreographyProgress, disposeV7Choreography, disposeV7DotLottieAnimations, hydrateV7PageFromDocument, installV7Choreography, renderHydratableV7Page, V7_HYDRATION_PAYLOAD_ID, V7_HYDRATION_ROOT_ID, } from "./runtime-preact.js";
import { renderV7Css } from "./renderer-preact.js";
import { previewDesignSystem as designSystem } from "./preview-design-system.js";
import { createPageSeedDocument } from "./seed.js";
import { inspectV7GlyphBounds } from "./glyph-bounds.js";
import { inspectV7LayoutAlignment } from "./layout-alignment.js";
import { inspectV7ScrollAffordance } from "./scroll-affordance.js";
import { inspectV7TextMeasure } from "./text-measure.js";
import { inspectV7BackdropContrast } from "./backdrop-contrast.js";
function compiledFixture(archetypeId = "brutalist-maximalist") {
    const document = marketingFixture(archetypeId);
    const compiled = compilePageDocument(document);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        throw new Error("fixture did not compile");
    return { document, page: compiled.page };
}
function compiledRegisterFixture(archetypeId, registerId, pageKind) {
    const document = registerFixtureDocument(archetypeId, registerId, pageKind);
    const compiled = compilePageDocument(document);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        throw new Error(`${registerId} did not compile`);
    return compiled.page;
}
function registerFixtureDocument(archetypeId, registerId, pageKind) {
    const prompt = pageKind === "marketing"
        ? "Create a marketing site for Trace North, an observability platform for distributed systems."
        : "Publish an editorial magazine for Common Field with durable public-life reports and a complete lead article.";
    const plan = createFallbackIntentPlan(prompt);
    expect(plan.pageKind).toBe(pageKind);
    const register = getArchetypeRegister(archetypeId, registerId);
    expect(register).toBeDefined();
    if (!register)
        throw new Error(`missing ${registerId} register`);
    const document = createPageSeedDocument(plan, { archetypeId, designSystemId: `ds_browser_${registerId}`, version: 1 }, resolveStyleCommitment(register));
    // The seed omits the hero metric on numberless briefs; register-evidence tests here inspect the
    // metric's styling, so the fixture provides one (an authored metric is the normal shipped state).
    const hero = document.nodes.find((node) => node.component === "Hero");
    if (hero && !hero.props.metric) {
        hero.props.metric = { value: "40", label: "Clusters" };
    }
    return document;
}
function calibrationSwissDesignSystem() {
    const system = designSystem("swiss-modernist");
    // Match the production Swiss token geometry selected for both register-calibration prompts.
    // The browser-safe preview intentionally has a roomier 1280/28 grid, which did not reproduce
    // the canonical sibling projection's 1200/24 rail constraints.
    system.tokens.grid.maxWidth.value = 1200;
    system.tokens.grid.gutter.value = 24;
    system.tokens.space.lg.value = 24;
    system.tokens.space.xl.value = 40;
    system.tokens.space["2xl"].value = 64;
    return system;
}
function clearNodeVariants(nodes) {
    for (const node of nodes) {
        delete node.variant;
        for (const children of Object.values(node.slots ?? {}))
            clearNodeVariants(children);
    }
}
function projectFixtureToCanonicalSwiss(documentFixture) {
    const register = getArchetypeRegister("swiss-modernist", "corporate-international");
    expect(register).toBeDefined();
    if (!register)
        throw new Error("missing corporate-international register");
    documentFixture.identity = {
        archetypeId: "swiss-modernist",
        designSystemId: "ds_browser_canonical_swiss_projection",
        version: 1,
    };
    clearNodeVariants(documentFixture.nodes);
    documentFixture.style = resolveStyleCommitment(register);
    documentFixture.artistry = createDefaultArtistryIntent("swiss-modernist", documentFixture.nodes, register.id);
    return documentFixture;
}
function installRenderedBody(body, css) {
    document.body.innerHTML = body;
    const style = document.createElement("style");
    style.dataset.asaV7Test = "true";
    style.textContent = css;
    document.head.append(style);
    const root = document.getElementById(V7_HYDRATION_ROOT_ID);
    if (!(root instanceof HTMLElement))
        throw new Error("missing hydration root");
    return root;
}
function rectanglesOverlap(left, right, tolerance = 1) {
    return left.left < right.right - tolerance &&
        left.right > right.left + tolerance &&
        left.top < right.bottom - tolerance &&
        left.bottom > right.top + tolerance;
}
beforeEach(() => {
    document.body.replaceChildren();
    document.documentElement.style.background = "#111111";
    history.replaceState(null, "", location.pathname);
    window.scrollTo(0, 0);
});
afterEach(() => {
    document.body.replaceChildren();
    document.head.querySelectorAll("style[data-asa-v7-test]").forEach((element) => element.remove());
    vi.restoreAllMocks();
});
test("governed node composition resolves across narrow, medium, and wide viewports", async () => {
    const documentFixture = marketingFixture("swiss-modernist");
    documentFixture.nodes.find((node) => node.id === "hero_main").composition = {
        mode: "grid", tracks: [7, 5], gap: "lg", clip: "diagonal-end",
        responsive: { narrow: { mode: "grid", tracks: [1], gap: "none", clip: "none" }, medium: { mode: "grid", tracks: [3, 2] } },
    };
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    const rendered = renderHydratableV7Page(compiled.page, designSystem("swiss-modernist"));
    installRenderedBody(rendered.body, rendered.css);
    for (const evidence of [
        { width: 390, height: 844, zeroGap: true, clip: "none" },
        { width: 768, height: 900, zeroGap: false, clip: "polygon" },
        { width: 1440, height: 1000, zeroGap: false, clip: "polygon" },
    ]) {
        await page.viewport(evidence.width, evidence.height);
        const hero = document.getElementById("hero_main");
        const style = getComputedStyle(hero);
        expect(style.display).toBe("grid");
        expect(style.columnGap === "0px").toBe(evidence.zeroGap);
        expect(style.clipPath === "none" ? "none" : style.clipPath.slice(0, 7)).toBe(evidence.clip);
        expect(hero.getBoundingClientRect().right).toBeLessThanOrEqual(evidence.width + 1);
    }
});
test("glyph-bounds inspector deterministically catches text-on-text overlap", async () => {
    await page.viewport(390, 844);
    document.body.innerHTML = `
    <main class="asa-v7-page">
      <section data-asa-node="synthetic_overlap" style="position:relative;width:20rem;height:8rem">
        <h2 style="position:absolute;inset:0 auto auto 0;margin:0;font:700 32px/1 sans-serif">ALPHA</h2>
        <p style="position:absolute;inset:0 auto auto 0;margin:0;font:700 32px/1 sans-serif">BRAVO</p>
      </section>
    </main>`;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const first = inspectV7GlyphBounds();
    const second = inspectV7GlyphBounds();
    expect(second).toEqual(first);
    const overlap = first.findings.find((finding) => finding.kind === "glyph-glyph-overlap");
    expect(overlap).toBeDefined();
    expect([overlap.text, overlap.otherText]).toEqual(expect.arrayContaining(["ALPHA", "BRAVO"]));
    expect(overlap.overlap.width).toBeGreaterThan(1);
    expect(overlap.overlap.height).toBeGreaterThan(1);
});
test("glyph-bounds inspector catches collapsed declared clearance before glyphs literally overlap", async () => {
    await page.viewport(600, 400);
    document.body.innerHTML = `
    <main class="asa-v7-page">
      <section data-asa-node="synthetic_clearance" style="display:grid;grid-template-columns:180px 180px;column-gap:40px;width:400px">
        <h2 style="position:relative;min-width:0;height:3rem;margin:0"><span style="position:absolute;right:-38px;top:0;font:700 24px/1 sans-serif">ISSUE</span></h2>
        <p style="margin:0;font:400 16px/1.5 sans-serif">Reports begin here.</p>
      </section>
    </main>`;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const report = inspectV7GlyphBounds();
    expect(report.findings.some((finding) => finding.kind === "glyph-glyph-overlap")).toBe(false);
    const clearance = report.findings.find((finding) => finding.kind === "glyph-layout-clearance");
    expect(clearance).toBeDefined();
    expect([clearance.text, clearance.otherText]).toEqual(expect.arrayContaining(["ISSUE", "Reports"]));
    expect(clearance.clearance).toBeLessThan(clearance.expectedClearance);
    expect(clearance.expectedClearance).toBe(8);
});
test("glyph-bounds inspector preserves a healthy declared reading gutter", async () => {
    await page.viewport(600, 400);
    document.body.innerHTML = `
    <main class="asa-v7-page">
      <section data-asa-node="synthetic_clearance_control" style="display:grid;grid-template-columns:180px 180px;column-gap:40px;width:400px">
        <h2 style="min-width:0;margin:0;font:700 24px/1 sans-serif">ISSUE</h2>
        <p style="margin:0;font:400 16px/1.5 sans-serif">Reports begin here.</p>
      </section>
    </main>`;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(inspectV7GlyphBounds().findings).toEqual([]);
});
test("glyph-bounds inspector measures visibly painted aria-hidden text", async () => {
    await page.viewport(390, 844);
    document.body.innerHTML = `
    <main class="asa-v7-page">
      <section data-asa-node="synthetic_aria_hidden_overlap" style="position:relative;width:12rem;height:3rem">
        <span aria-hidden="true" style="position:absolute;inset:0 auto auto 0;display:block;width:0;white-space:nowrap;font:700 24px/1 sans-serif">01</span>
        <span style="position:absolute;inset:0 auto auto 0;display:block;width:0;white-space:nowrap;font:700 24px/1 sans-serif">SECTION 01</span>
      </section>
    </main>`;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const report = inspectV7GlyphBounds();
    const overlap = report.findings.find((finding) => finding.kind === "glyph-glyph-overlap");
    expect(overlap).toBeDefined();
    expect([overlap.text, overlap.otherText]).toEqual(expect.arrayContaining(["01", "SECTION"]));
});
test("glyph-bounds inspector catches clipped tokens and governed ornament crossings", async () => {
    await page.viewport(390, 844);
    document.body.innerHTML = `
    <main class="asa-v7-page" style="position:relative">
      <section data-asa-node="synthetic_clip" style="position:relative;width:8rem;overflow:hidden;white-space:nowrap">
        <p style="margin:0;font:700 24px/1 sans-serif">UNABRIDGED-EVIDENCE</p>
      </section>
      <div aria-hidden="true" data-asa-overlap-surface="test-rule" style="position:absolute;left:1rem;top:0;width:2px;height:2rem;background:#000"></div>
    </main>`;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const report = inspectV7GlyphBounds();
    expect(report.findings.some((finding) => finding.kind === "glyph-ancestor-clip")).toBe(true);
    expect(report.findings.some((finding) => finding.kind === "glyph-ornament-overlap")).toBe(true);
});
test("glyph-bounds inspector catches viewport and governed component escapes", async () => {
    await page.viewport(390, 844);
    document.body.innerHTML = `
    <main class="asa-v7-page" style="position:relative;width:390px;height:8rem">
      <section data-asa-node="synthetic_escape" style="position:absolute;left:350px;top:0;width:32px;height:3rem">
        <p style="margin:0;white-space:nowrap;font:700 24px/1 sans-serif">ESCAPING-EVIDENCE</p>
      </section>
    </main>`;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const report = inspectV7GlyphBounds();
    expect(report.findings.some((finding) => finding.kind === "glyph-viewport-escape")).toBe(true);
    expect(report.findings.some((finding) => finding.kind === "glyph-component-escape")).toBe(true);
});
test("glyph-bounds inspector catches an independent painted element above visitor text", async () => {
    await page.viewport(390, 844);
    document.body.innerHTML = `
    <main class="asa-v7-page" style="position:relative">
      <section data-asa-node="synthetic_occlusion" style="position:relative;height:5rem">
        <p style="margin:0;font:700 32px/1 sans-serif">VISIBLE-EVIDENCE</p>
        <div style="position:absolute;z-index:2;left:0;top:0;width:8rem;height:1.5rem;background:#111"></div>
      </section>
    </main>`;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const report = inspectV7GlyphBounds();
    const finding = report.findings.find((candidate) => candidate.kind === "glyph-element-overlap");
    expect(finding).toBeDefined();
    expect(finding.text).toBe("VISIBLE-EVIDENCE");
    expect(finding.overlap.width).toBeGreaterThan(1);
});
test("glyph-bounds inspector catches a painted element occluding text below the fold", async () => {
    await page.viewport(390, 844);
    document.body.innerHTML = `
    <main class="asa-v7-page" style="position:relative;height:2200px">
      <section data-asa-node="synthetic_below_fold_occlusion" style="position:absolute;left:0;top:1800px;width:100%;height:5rem">
        <p style="margin:0;font:700 32px/1 sans-serif">BELOW-FOLD-EVIDENCE</p>
        <div style="position:absolute;z-index:2;left:0;top:0;width:10rem;height:1.5rem;background:#111"></div>
      </section>
    </main>`;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(window.scrollY).toBe(0);
    const report = inspectV7GlyphBounds();
    expect(window.scrollY).toBe(0);
    const finding = report.findings.find((candidate) => candidate.kind === "glyph-element-overlap");
    expect(finding).toBeDefined();
    expect(finding.text).toBe("BELOW-FOLD-EVIDENCE");
    expect(finding.overlap.top).toBeGreaterThan(window.innerHeight);
});
test("layout-alignment inspector catches governed column baseline desynchronization", async () => {
    await page.viewport(768, 900);
    document.body.innerHTML = `
    <main class="asa-v7-page">
      <article data-asa-node="synthetic_alignment">
        <div data-asa-alignment-grid="synthetic" style="display:grid;grid-template-columns:1fr 1fr;gap:24px">
          <section style="height:12rem"><h3>Context</h3><div data-asa-flow-body><p>Aligned copy.</p></div></section>
          <section style="height:12rem;transform:translateY(24px)"><h3>Evidence</h3><div data-asa-flow-body><p>Desynchronized copy.</p></div></section>
        </div>
      </article>
    </main>`;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const report = inspectV7LayoutAlignment();
    const finding = report.findings.find((candidate) => candidate.kind === "column-baseline-desync");
    expect(finding).toBeDefined();
    expect(finding.delta).toBeGreaterThan(4);
});
test("layout-alignment inspector catches an unexpected heading-to-body dead gap", async () => {
    await page.viewport(768, 900);
    document.body.innerHTML = `
    <main class="asa-v7-page">
      <article data-asa-node="synthetic_flow">
        <div data-asa-alignment-grid="synthetic">
          <section style="display:grid;grid-template-rows:auto 80px auto;row-gap:8px">
            <h3 style="grid-row:1;margin:0">Context</h3>
            <div data-asa-flow-body style="grid-row:3"><p style="margin:0">Copy stranded below an unrelated row.</p></div>
          </section>
        </div>
      </article>
    </main>`;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const report = inspectV7LayoutAlignment();
    const finding = report.findings.find((candidate) => candidate.kind === "heading-body-gap");
    expect(finding).toBeDefined();
    expect(finding.actual).toBeGreaterThan(finding.expected + 4);
});
test("layout-alignment inspector catches semantic body-row desynchronization across columns", async () => {
    await page.viewport(768, 900);
    document.body.innerHTML = `
    <main class="asa-v7-page">
      <article data-asa-node="synthetic_semantic_rows">
        <div data-asa-alignment-grid="synthetic" style="display:grid;grid-template-columns:1fr 1fr;gap:24px">
          <section style="display:grid;row-gap:8px"><h3 style="height:72px;margin:0">A heading that wraps</h3><div class="asa-v7-article-prose" data-asa-flow-body><p style="margin:0">First body.</p></div></section>
          <section style="display:grid;row-gap:8px"><h3 style="height:24px;margin:0">Short heading</h3><div class="asa-v7-article-prose" data-asa-flow-body><p style="margin:0">Second body.</p></div></section>
        </div>
      </article>
    </main>`;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const report = inspectV7LayoutAlignment();
    const finding = report.findings.find((candidate) => candidate.kind === "column-baseline-desync" &&
        candidate.owner.includes("asa-v7-article-prose"));
    expect(finding).toBeDefined();
    expect(finding.delta).toBeGreaterThan(4);
});
test("layout-alignment inspector catches forbidden sibling element overlap", async () => {
    await page.viewport(768, 900);
    document.body.innerHTML = `
    <main class="asa-v7-page">
      <section data-asa-node="synthetic_element_overlap">
        <div data-asa-overlap-policy="forbid" style="position:relative;height:10rem">
          <article style="position:absolute;left:0;top:0;width:12rem;height:8rem;background:#fff"></article>
          <article style="position:absolute;left:10rem;top:6rem;width:12rem;height:8rem;background:#fff"></article>
        </div>
      </section>
    </main>`;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const report = inspectV7LayoutAlignment();
    const finding = report.findings.find((candidate) => candidate.kind === "element-element-overlap");
    expect(finding).toBeDefined();
    expect(finding.delta).toBeGreaterThan(4);
});
test("layout-alignment inspector accepts aligned governed columns and consecutive body flow", async () => {
    await page.viewport(768, 900);
    document.body.innerHTML = `
    <main class="asa-v7-page">
      <article data-asa-node="synthetic_clean_alignment">
        <div data-asa-alignment-grid="synthetic" style="display:grid;grid-template-columns:1fr 1fr;gap:24px">
          <section style="display:grid;row-gap:8px"><h3 style="margin:0">Context</h3><div data-asa-flow-body><p style="margin:0">Aligned copy.</p></div></section>
          <section style="display:grid;row-gap:8px"><h3 style="margin:0">Evidence</h3><div data-asa-flow-body><p style="margin:0">Aligned copy.</p></div></section>
        </div>
      </article>
    </main>`;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const first = inspectV7LayoutAlignment();
    const second = inspectV7LayoutAlignment();
    expect(second).toEqual(first);
    expect(first.containerCount).toBe(1);
    expect(first.sequenceCount).toBe(2);
    expect(first.findings).toEqual([]);
});
test("SSR shell hydrates without DOM replacement, script execution, or console errors", async () => {
    const { document: pageDocument, page: compiledPage } = compiledFixture();
    pageDocument.nodes[1].props.headline = "SAFE </script><script>globalThis.__asaInjected = true</script> PAYLOAD";
    const recompiled = compilePageDocument(pageDocument);
    expect(recompiled.ok).toBe(true);
    if (!recompiled.ok || !recompiled.page)
        return;
    const ds = designSystem("brutalist-maximalist");
    const rendered = renderHydratableV7Page(recompiled.page, ds);
    expect(rendered.body).toContain("\\u003c/script>");
    const root = installRenderedBody(rendered.body, rendered.css);
    const pageElement = root.firstElementChild;
    const before = root.innerHTML;
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const result = hydrateV7PageFromDocument();
    expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(root.dataset.asaHydrated).toBe("true");
    expect(root.firstElementChild).toBe(pageElement);
    expect(root.innerHTML).toBe(before);
    expect(document.querySelectorAll(`#${V7_HYDRATION_PAYLOAD_ID}`).length).toBe(1);
    expect(globalThis.__asaInjected).toBeUndefined();
    expect(consoleError).not.toHaveBeenCalled();
    expect(compiledPage.documentId).not.toBe("");
});
test("hydrated marketing page preserves a logical keyboard journey and activation", async () => {
    const { page: compiledPage } = compiledFixture();
    const ds = designSystem("brutalist-maximalist");
    const rendered = renderHydratableV7Page(compiledPage, ds);
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    root.scrollIntoView();
    await userEvent.tab();
    expect(document.activeElement?.textContent).toBe("ASA");
    await userEvent.tab();
    expect(document.activeElement?.textContent).toContain("System");
    await userEvent.tab();
    expect(document.activeElement?.textContent).toContain("Proof");
    await userEvent.tab();
    expect(document.activeElement?.textContent).toContain("Build with v7");
    const systemLink = root.querySelector('a[href="#system"]');
    expect(systemLink).not.toBeNull();
    systemLink.focus();
    await userEvent.keyboard("{Enter}");
    expect(location.hash).toBe("#system");
    await userEvent.tab();
    expect(document.activeElement?.textContent).toContain("Begin");
});
test("governed links expose visible hover/focus treatment and usable targets", async () => {
    const { page: compiledPage } = compiledFixture("brutalist-maximalist");
    const rendered = renderHydratableV7Page(compiledPage, designSystem("brutalist-maximalist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const navLink = root.querySelector(".asa-v7-link-nav");
    const footerLink = root.querySelector(".asa-v7-link-footer");
    expect(navLink).not.toBeNull();
    expect(footerLink).not.toBeNull();
    expect(navLink.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    expect(footerLink.getBoundingClientRect().height).toBeGreaterThanOrEqual(44);
    navLink.focus();
    expect(getComputedStyle(navLink).outlineStyle).not.toBe("none");
    expect(Number.parseFloat(getComputedStyle(navLink).outlineWidth)).toBeGreaterThanOrEqual(3);
    const backgroundBefore = getComputedStyle(navLink).backgroundColor;
    await userEvent.hover(navLink);
    await new Promise((resolve) => setTimeout(resolve, 180));
    expect(getComputedStyle(navLink).backgroundColor).not.toBe(backgroundBefore);
    const editorialDocument = editorialFixture("swiss-modernist");
    const editorialCompiled = compilePageDocument(editorialDocument);
    expect(editorialCompiled.ok).toBe(true);
    if (!editorialCompiled.ok || !editorialCompiled.page)
        return;
    const editorialRendered = renderHydratableV7Page(editorialCompiled.page, designSystem("swiss-modernist"));
    installRenderedBody(editorialRendered.body, editorialRendered.css);
    const storyLink = document.querySelector(".asa-v7-link-editorial");
    expect(storyLink).not.toBeNull();
    expect(getComputedStyle(storyLink).backgroundImage).not.toBe("none");
});
test("immutable projected media is visible before and after hydration without a network request", async () => {
    const documentFixture = marketingFixture("brutalist-maximalist");
    documentFixture.nodes[1].bindings = {
        assets: { media: { assetId: "asset_projected_hero", alt: "A red projected geometry panel" } },
    };
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="64" height="40" viewBox="0 0 64 40"><rect width="64" height="40" fill="red"/></svg>';
    const assets = [{
            id: "asset_projected_hero",
            kind: "illustration",
            src: `data:image/svg+xml;base64,${btoa(svg)}`,
            mimeType: "image/svg+xml",
        }];
    const rendered = renderHydratableV7Page(compiled.page, designSystem("brutalist-maximalist"), assets);
    const root = installRenderedBody(rendered.body, rendered.css);
    const image = root.querySelector('img[src^="data:image/svg+xml;base64,"]');
    expect(image).not.toBeNull();
    await image.decode();
    expect(image.naturalWidth).toBe(64);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(root.querySelector(".asa-v7-bound-media")?.naturalWidth).toBe(64);
});
test("long localized RTL content remains targetable and does not overflow a narrow viewport", async () => {
    await page.viewport(390, 844);
    const documentFixture = marketingFixture("swiss-modernist");
    documentFixture.locale = "ar-EG";
    documentFixture.direction = "rtl";
    documentFixture.title = "منصة بحثية للأدلة المترابطة";
    documentFixture.nodes[0].props.brand = "الأرشيف البحثي المفتوح";
    documentFixture.nodes[1].props.headline = "Donaudampfschifffahrtsgesellschaftskapitänsdokumentationssystem".repeat(6);
    documentFixture.nodes[1].props.body = "نحافظ على سياق كل ملاحظة وكل مصدر حتى تظل المعرفة قابلة للفهم والمراجعة عبر الفرق واللغات. ".repeat(12);
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, designSystem("swiss-modernist"));
    expect(rendered.html).toContain('<html lang="ar-EG" dir="rtl">');
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const pageRoot = root.querySelector('.asa-v7-page[lang="ar-EG"][dir="rtl"]');
    const headline = root.querySelector(".asa-v7-hero h1");
    expect(pageRoot).not.toBeNull();
    expect(headline).not.toBeNull();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(391);
    expect(headline.scrollWidth).toBeLessThanOrEqual(headline.clientWidth + 1);
});
test("brutalist proof ledger enters the first narrow viewport under dense authored copy", async () => {
    await page.viewport(390, 844);
    const documentFixture = marketingFixture("brutalist-maximalist");
    documentFixture.nodes[1].props.eyebrow = "01 · TRACE LEDGER · 14:22 UTC";
    documentFixture.nodes[1].props.headline = "Trace every request across distributed systems.";
    documentFixture.nodes[1].props.body =
        "INDEX 01 — Capture spans, compare incident windows, and export proof for on-call review. Built for engineering teams operating multi-service production paths.";
    documentFixture.nodes[1].props.secondaryAction = { href: "#system", label: "Open details index" };
    documentFixture.nodes[2].props.heading = "02 · CAPABILITY PROOF SHEET";
    documentFixture.nodes[2].props.items = Array.from({ length: 6 }, (_, index) => ({
        badge: `02.0${index + 1}`,
        title: `Indexed evidence row ${index + 1}`,
        body: "Timestamped service evidence with ownership, latency, and incident context.",
    }));
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, designSystem("brutalist-maximalist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const heading = root.querySelector(".asa-v7-featuregrid > h2");
    const firstRow = root.querySelector(".asa-v7-feature-list > li");
    expect(heading).not.toBeNull();
    expect(firstRow).not.toBeNull();
    expect(heading.getBoundingClientRect().top).toBeLessThan(760);
    expect(firstRow.getBoundingClientRect().top).toBeLessThan(820);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(391);
});
test("newsprint marketing gives authored metric labels a full narrow content row", async () => {
    await page.viewport(390, 844);
    const documentFixture = registerFixtureDocument("brutalist-maximalist", "newsprint", "marketing");
    const hero = documentFixture.nodes.find((node) => node.component === "Hero");
    expect(hero).toBeDefined();
    if (!hero)
        return;
    hero.props.metric = { value: "99.7%", label: "Reproducibility evidence" };
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, designSystem("brutalist-maximalist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const heroElement = root.querySelector(".asa-v7-hero");
    const metric = root.querySelector(".asa-v7-metric");
    const label = metric?.querySelector("span");
    expect(heroElement).not.toBeNull();
    expect(metric).not.toBeNull();
    expect(label).not.toBeNull();
    expect(getComputedStyle(heroElement).display).toBe("block");
    expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth + 1);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(391);
});
test.each(["terminal", "net-art"])("%s marketing keeps authored metric values whole at narrow width", async (registerId) => {
    await page.viewport(390, 844);
    const documentFixture = registerFixtureDocument("brutalist-maximalist", registerId, "marketing");
    const hero = documentFixture.nodes.find((node) => node.component === "Hero");
    expect(hero).toBeDefined();
    if (!hero)
        return;
    hero.props.metric = { value: "TRACE", label: "Causal path retained" };
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, designSystem("brutalist-maximalist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const metric = root.querySelector(".asa-v7-metric");
    const value = metric?.querySelector("strong");
    expect(metric).not.toBeNull();
    expect(value).not.toBeNull();
    expect(value.scrollWidth).toBeLessThanOrEqual(value.clientWidth + 1);
    const textNode = value.firstChild;
    expect(textNode).not.toBeNull();
    if (!textNode)
        return;
    const trace = document.createRange();
    trace.selectNodeContents(textNode);
    expect(trace.getClientRects()).toHaveLength(1);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(391);
});
test.each([
    { width: 390, height: 844 },
    { width: 768, height: 900 },
    { width: 1440, height: 1000 },
])("swiss-gone-feral TRACE metric stays inside its frame at $width px", async ({ width, height }) => {
    await page.viewport(width, height);
    const documentFixture = registerFixtureDocument("brutalist-maximalist", "swiss-gone-feral", "marketing");
    const hero = documentFixture.nodes.find((node) => node.component === "Hero");
    expect(hero).toBeDefined();
    if (!hero)
        return;
    hero.props.metric = { value: "TRACE", label: "Causal path retained per comparison" };
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, designSystem("brutalist-maximalist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const metric = root.querySelector(".asa-v7-metric");
    const value = metric?.querySelector("strong");
    const label = metric?.querySelector("span");
    expect(metric).not.toBeNull();
    expect(value).not.toBeNull();
    expect(label).not.toBeNull();
    const metricBox = metric.getBoundingClientRect();
    for (const element of [value, label]) {
        const box = element.getBoundingClientRect();
        expect(box.left).toBeGreaterThanOrEqual(metricBox.left - 1);
        expect(box.right).toBeLessThanOrEqual(metricBox.right + 1);
        expect(element.scrollWidth).toBeLessThanOrEqual(element.clientWidth + 1);
    }
    const valueBox = value.getBoundingClientRect();
    const labelBox = label.getBoundingClientRect();
    const overlapX = Math.min(valueBox.right, labelBox.right) - Math.max(valueBox.left, labelBox.left);
    const overlapY = Math.min(valueBox.bottom, labelBox.bottom) - Math.max(valueBox.top, labelBox.top);
    expect(Math.min(overlapX, overlapY)).toBeLessThanOrEqual(1);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width + 1);
});
test.each([
    { archetypeId: "brutalist-maximalist", registerId: "terminal" },
    { archetypeId: "brutalist-maximalist", registerId: "net-art" },
    { archetypeId: "art-deco-luxe", registerId: "streamline-moderne" },
])("$registerId ticker labels retain their intrinsic width", async ({ archetypeId, registerId }) => {
    await page.viewport(1440, 1000);
    const documentFixture = registerFixtureDocument(archetypeId, registerId, "marketing");
    const ticker = documentFixture.nodes.find((node) => node.component === "Ticker");
    expect(ticker).toBeDefined();
    if (!ticker)
        return;
    ticker.props.items = ["Operational", "Evidence", "Continuity"];
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, designSystem(archetypeId));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const items = [...root.querySelectorAll(".asa-v7-ticker-static > li")];
    expect(items.length).toBe(3);
    for (const item of items) {
        expect(item.scrollWidth).toBeLessThanOrEqual(item.clientWidth + 1);
        expect(item.getBoundingClientRect().right).toBeLessThanOrEqual(1441);
    }
});
test("canonical Swiss sibling contains a long agent-authored metric value at narrow width", async () => {
    await page.viewport(390, 844);
    const documentFixture = projectFixtureToCanonicalSwiss(registerFixtureDocument("brutalist-maximalist", "terminal", "marketing"));
    const hero = documentFixture.nodes.find((node) => node.component === "Hero");
    expect(hero).toBeDefined();
    if (!hero)
        return;
    hero.props.metric = {
        value: "Every causal trace attached",
        label: "Incident comparison evidence",
    };
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, calibrationSwissDesignSystem());
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const metric = root.querySelector(".asa-v7-metric");
    const value = metric.querySelector("strong");
    expect(value.dataset.asaCopySize).not.toBe("short");
    expect(value.scrollWidth).toBeLessThanOrEqual(value.clientWidth + 1);
    expect(value.getBoundingClientRect().right).toBeLessThanOrEqual(metric.getBoundingClientRect().right + 1);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(391);
});
test.each([
    { archetypeId: "swiss-modernist", registerId: "contemporary-revival" },
    { archetypeId: "brutalist-maximalist", registerId: "net-art" },
    { archetypeId: "art-deco-luxe", registerId: "streamline-moderne" },
])("$registerId navigation wraps without clipped glyphs", async ({ archetypeId, registerId }) => {
    await page.viewport(390, 844);
    const documentFixture = registerFixtureDocument(archetypeId, registerId, "marketing");
    const navbar = documentFixture.nodes.find((node) => node.component === "Navbar");
    expect(navbar).toBeDefined();
    if (!navbar)
        return;
    // Long labels are the point (the wrap test); the hrefs must still resolve now that the
    // compiler refuses dead anchors — labels and targets are independent axes.
    navbar.props.links = [
        { label: "System architecture", href: "#system" },
        { label: "Verification evidence", href: "#hero_main" },
        { label: "Operational continuity", href: "#start" },
    ];
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, designSystem(archetypeId));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const list = root.querySelector(".asa-v7-nav-links");
    const links = [...root.querySelectorAll(".asa-v7-nav-links a")];
    expect(list).not.toBeNull();
    expect(getComputedStyle(list).overflowX).toBe("visible");
    expect(getComputedStyle(list).flexWrap).toBe("wrap");
    for (const link of links) {
        const box = link.getBoundingClientRect();
        expect(box.left).toBeGreaterThanOrEqual(-1);
        expect(box.right).toBeLessThanOrEqual(391);
    }
});
test.each([
    { archetypeId: "brutalist-maximalist", registerId: "terminal" },
    { archetypeId: "brutalist-maximalist", registerId: "net-art" },
    { archetypeId: "art-deco-luxe", registerId: "streamline-moderne" },
])("canonical Swiss sibling gives $registerId ticker a full-width fallback grid row", async ({ archetypeId, registerId }) => {
    await page.viewport(1440, 1000);
    const documentFixture = projectFixtureToCanonicalSwiss(registerFixtureDocument(archetypeId, registerId, "marketing"));
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, calibrationSwissDesignSystem());
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const ticker = root.querySelector(".asa-v7-ticker");
    const items = [...root.querySelectorAll(".asa-v7-ticker-static > li")];
    expect(ticker).not.toBeNull();
    expect(ticker.getBoundingClientRect().width).toBeGreaterThan(1000);
    for (const item of items) {
        expect(item.scrollWidth).toBeLessThanOrEqual(item.clientWidth + 1);
        const box = item.getBoundingClientRect();
        expect(box.left).toBeGreaterThanOrEqual(-1);
        expect(box.right).toBeLessThanOrEqual(1441);
    }
});
test.each([
    { archetypeId: "swiss-modernist", registerId: "contemporary-revival" },
    { archetypeId: "brutalist-maximalist", registerId: "newsprint" },
])("$registerId narrow display lines retain visible separation", async ({ archetypeId, registerId }) => {
    await page.viewport(390, 844);
    const documentFixture = registerFixtureDocument(archetypeId, registerId, "editorial");
    const masthead = documentFixture.nodes.find((node) => node.component === "EditorialMasthead");
    expect(masthead).toBeDefined();
    if (!masthead)
        return;
    masthead.props.headline = "Durable public intelligence for changing metropolitan systems";
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, designSystem(archetypeId));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const heading = root.querySelector(".asa-v7-editorialmasthead h1");
    expect(heading).not.toBeNull();
    const style = getComputedStyle(heading);
    expect(Number.parseFloat(style.lineHeight) / Number.parseFloat(style.fontSize)).toBeGreaterThanOrEqual(1.13);
    const range = document.createRange();
    range.selectNodeContents(heading);
    const lines = [...range.getClientRects()].sort((left, right) => left.top - right.top || left.left - right.left);
    for (let index = 1; index < lines.length; index += 1) {
        const prior = lines[index - 1];
        const current = lines[index];
        expect(current.top).toBeGreaterThanOrEqual(prior.bottom - Math.min(prior.height, current.height) * .18);
    }
});
test.each([
    { pageKind: "marketing", width: 768, height: 900, viewport: "medium" },
    { pageKind: "marketing", width: 1440, height: 1000, viewport: "wide" },
    { pageKind: "editorial", width: 768, height: 900, viewport: "medium" },
    { pageKind: "editorial", width: 1440, height: 1000, viewport: "wide" },
])("canonical Swiss sibling $pageKind display lines remain separated at $viewport", async ({ pageKind, width, height }) => {
    await page.viewport(width, height);
    const documentFixture = registerFixtureDocument("swiss-modernist", "corporate-international", pageKind);
    const display = documentFixture.nodes.find((node) => node.component === (pageKind === "marketing" ? "Hero" : "EditorialMasthead"));
    expect(display).toBeDefined();
    if (!display)
        return;
    display.props.headline = pageKind === "marketing" ? "Understand distributed systems." : "Durable public-life reports.";
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, calibrationSwissDesignSystem());
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const heading = root.querySelector(pageKind === "marketing" ? ".asa-v7-hero h1" : ".asa-v7-editorialmasthead h1");
    expect(heading).not.toBeNull();
    const style = getComputedStyle(heading);
    expect(Number.parseFloat(style.lineHeight) / Number.parseFloat(style.fontSize)).toBeGreaterThanOrEqual(1.13);
    const range = document.createRange();
    range.selectNodeContents(heading);
    const lines = [...range.getClientRects()].sort((left, right) => left.top - right.top || left.left - right.left);
    for (let index = 1; index < lines.length; index += 1) {
        const prior = lines[index - 1];
        const current = lines[index];
        expect(current.top).toBeGreaterThanOrEqual(prior.bottom - Math.min(prior.height, current.height) * .18);
    }
});
test("corporate international keeps generated metric words intact at narrow width", async () => {
    await page.viewport(390, 844);
    const documentFixture = registerFixtureDocument("swiss-modernist", "corporate-international", "marketing");
    const hero = documentFixture.nodes.find((node) => node.component === "Hero");
    expect(hero).toBeDefined();
    if (!hero)
        return;
    hero.props.metric = { value: "97.4%", label: "Causal continuity retained" };
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, calibrationSwissDesignSystem());
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const metric = root.querySelector(".asa-v7-metric");
    const label = metric?.querySelector("span");
    expect(metric).not.toBeNull();
    expect(label).not.toBeNull();
    expect(label.scrollWidth).toBeLessThanOrEqual(label.clientWidth + 1);
    const textNode = label.firstChild;
    expect(textNode).not.toBeNull();
    if (!textNode)
        return;
    const causal = document.createRange();
    causal.setStart(textNode, 0);
    causal.setEnd(textNode, "Causal".length);
    expect(causal.getClientRects()).toHaveLength(1);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(391);
});
test("zurich constructive keeps long feature headings clear of descriptions at narrow width", async () => {
    await page.viewport(390, 844);
    const documentFixture = registerFixtureDocument("swiss-modernist", "zurich-constructive", "marketing");
    const features = documentFixture.nodes.find((node) => node.component === "FeatureGrid");
    expect(features).toBeDefined();
    if (!features)
        return;
    features.props.items = [
        {
            badge: "Z—01",
            title: "Cross-system evidence remains attributable across every operational handoff",
            body: "Compare causal paths, ownership changes, and incident windows without losing the source context that makes each conclusion reviewable.",
        },
        {
            badge: "Z—02",
            title: "Governed comparison",
            body: "Retain the evidence behind each operational decision.",
        },
    ];
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, calibrationSwissDesignSystem());
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const list = root.querySelector(".asa-v7-feature-list");
    const heading = list?.querySelector("h3");
    const body = list?.querySelector("p");
    expect(list).not.toBeNull();
    expect(heading).not.toBeNull();
    expect(body).not.toBeNull();
    expect(getComputedStyle(list).transform).toBe("none");
    const headingBox = heading.getBoundingClientRect();
    const bodyBox = body.getBoundingClientRect();
    const overlapX = Math.min(headingBox.right, bodyBox.right) - Math.max(headingBox.left, bodyBox.left);
    const overlapY = Math.min(headingBox.bottom, bodyBox.bottom) - Math.max(headingBox.top, bodyBox.top);
    expect(Math.min(overlapX, overlapY)).toBeLessThanOrEqual(1);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(391);
});
test("engraved stationery keeps wide display copy inside its ceremonial frame", async () => {
    await page.viewport(1440, 1000);
    const documentFixture = registerFixtureDocument("art-deco-luxe", "engraved-stationery", "marketing");
    const hero = documentFixture.nodes.find((node) => node.component === "Hero");
    expect(hero).toBeDefined();
    if (!hero)
        return;
    hero.props.headline = "Ceremonial intelligence for metropolitan institutions";
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, designSystem("art-deco-luxe"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const frame = root.querySelector(".asa-v7-hero-copy");
    const heading = frame.querySelector("h1");
    const frameBox = frame.getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(heading);
    for (const rect of [...range.getClientRects()]) {
        expect(rect.left).toBeGreaterThanOrEqual(frameBox.left - 3);
        expect(rect.right).toBeLessThanOrEqual(frameBox.right + 3);
    }
});
test("engraved stationery separates centered navigation and removes the narrow text-crossing divider", async () => {
    await page.viewport(1440, 1000);
    const documentFixture = registerFixtureDocument("art-deco-luxe", "engraved-stationery", "marketing");
    let compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    let rendered = renderHydratableV7Page(compiled.page, designSystem("art-deco-luxe"));
    let root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const brand = root.querySelector(".asa-v7-brand");
    const lastNav = [...root.querySelectorAll(".asa-v7-nav-links a")].at(-1);
    expect(lastNav.getBoundingClientRect().right).toBeLessThanOrEqual(brand.getBoundingClientRect().left - 8);
    await page.viewport(390, 844);
    compiled = compilePageDocument(documentFixture);
    if (!compiled.ok || !compiled.page)
        return;
    rendered = renderHydratableV7Page(compiled.page, designSystem("art-deco-luxe"));
    root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const featureGrid = root.querySelector(".asa-v7-featuregrid");
    expect(getComputedStyle(featureGrid, "::before").display).toBe("none");
});
test("net-art desktop windows retain their canvas grammar without occupying the same tracks", async () => {
    await page.viewport(1440, 1000);
    const compiledPage = compiledRegisterFixture("brutalist-maximalist", "net-art", "editorial");
    const rendered = renderHydratableV7Page(compiledPage, designSystem("brutalist-maximalist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const masthead = root.querySelector(".asa-v7-editorialmasthead");
    const gallery = root.querySelector(".asa-v7-gallery");
    expect(masthead.getBoundingClientRect().right).toBeLessThanOrEqual(gallery.getBoundingClientRect().left);
    const meta = root.querySelector(".asa-v7-story-meta");
    const metaChildren = [...meta.children].map((child) => child.getBoundingClientRect());
    for (let index = 1; index < metaChildren.length; index += 1) {
        expect(rectanglesOverlap(metaChildren[index - 1], metaChildren[index])).toBe(false);
    }
});
test("net-art marketing keeps the feature ledger heading clear of its gallery window", async () => {
    await page.viewport(1440, 1000);
    const compiledPage = compiledRegisterFixture("brutalist-maximalist", "net-art", "marketing");
    const rendered = renderHydratableV7Page(compiledPage, designSystem("brutalist-maximalist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const featureHeading = root.querySelector(".asa-v7-featuregrid > h2");
    const gallery = root.querySelector(".asa-v7-gallery");
    const featureHeadingRect = featureHeading.getBoundingClientRect();
    const galleryRect = gallery.getBoundingClientRect();
    expect(featureHeading.scrollWidth).toBeLessThanOrEqual(featureHeading.clientWidth + 1);
    if (featureHeadingRect.top < galleryRect.bottom && featureHeadingRect.bottom > galleryRect.top) {
        expect(featureHeadingRect.right).toBeLessThanOrEqual(galleryRect.left + 1);
    }
});
test("corporate international gives authored feature terms and descriptions independent wide columns", async () => {
    await page.viewport(1440, 1000);
    const documentFixture = registerFixtureDocument("swiss-modernist", "corporate-international", "marketing");
    const features = documentFixture.nodes.find((node) => node.component === "FeatureGrid");
    expect(features).toBeDefined();
    if (!features)
        return;
    features.props.items = [
        { title: "Distributed system clarity", body: "Map request paths across services so engineering teams understand distributed systems as one coherent narrative." },
        { title: "Incident comparison", body: "Every incident comparison keeps its causal trace attached across the operational record." },
        { badge: "03", title: "Technical trial path", body: "Start a technical trial without losing system ownership or the evidence behind each conclusion." },
    ];
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, calibrationSwissDesignSystem());
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    for (const row of root.querySelectorAll(".asa-v7-feature-list li")) {
        const heading = row.querySelector("h3");
        const body = row.querySelector("p");
        expect(rectanglesOverlap(heading.getBoundingClientRect(), body.getBoundingClientRect())).toBe(false);
        expect(heading.scrollWidth).toBeLessThanOrEqual(heading.clientWidth + 1);
        expect(body.scrollWidth).toBeLessThanOrEqual(body.clientWidth + 1);
    }
});
test.each(["gatsby-maximal", "streamline-moderne"])("%s editorial metadata stays clear of story copy at narrow width", async (registerId) => {
    await page.viewport(390, 844);
    const compiled = compiledRegisterFixture("art-deco-luxe", registerId, "editorial");
    const rendered = renderHydratableV7Page(compiled, designSystem("art-deco-luxe"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    for (const article of root.querySelectorAll(".asa-v7-story-list article")) {
        const meta = article.querySelector(".asa-v7-story-meta");
        const heading = article.querySelector("h3");
        const summary = article.querySelector(":scope > p");
        expect(rectanglesOverlap(meta.getBoundingClientRect(), heading.getBoundingClientRect())).toBe(false);
        expect(rectanglesOverlap(meta.getBoundingClientRect(), summary.getBoundingClientRect())).toBe(false);
    }
    if (registerId === "gatsby-maximal") {
        const heading = root.querySelector(".asa-v7-story-list h3");
        const link = heading.querySelector("a");
        expect(getComputedStyle(link).textDecorationLine).toBe("none");
        expect(getComputedStyle(heading).borderBottomWidth).toBe("1px");
    }
});
test("Zurich constructive preserves the complete bound media field at narrow width", async () => {
    await page.viewport(390, 844);
    const documentFixture = registerFixtureDocument("swiss-modernist", "zurich-constructive", "editorial");
    const media = documentFixture.nodes.find((node) => node.component === "MediaSection");
    expect(media).toBeDefined();
    if (!media)
        return;
    media.bindings = { assets: { media: { assetId: "asset_constructive", alt: "Constructive geometric poster field" } } };
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 720"><rect width="1200" height="720" fill="#eee"/><text x="70" y="660">ZURICH CONSTRUCTIVE GEOMETRIC POSTER FIELD WITH ARCS BARS</text></svg>`;
    const rendered = renderHydratableV7Page(compiled.page, calibrationSwissDesignSystem(), [{
            id: "asset_constructive",
            kind: "illustration",
            src: `data:image/svg+xml;base64,${btoa(svg)}`,
            mimeType: "image/svg+xml",
            width: 1200,
            height: 720,
        }]);
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const image = root.querySelector(".asa-v7-bound-media");
    expect(getComputedStyle(image).objectFit).toBe("contain");
    expect(image.getBoundingClientRect().left).toBeGreaterThanOrEqual(root.getBoundingClientRect().left);
    expect(image.getBoundingClientRect().right).toBeLessThanOrEqual(root.getBoundingClientRect().right);
});
/** The inline box the text actually occupies, which is what a reader sees aligned or not. */
function textRect(element) {
    const range = document.createRange();
    range.selectNodeContents(element);
    return range.getBoundingClientRect();
}
/** Centered means the leftover space is shared evenly on both sides, with real leftover to share. */
function isCentered(element, tolerance = 8) {
    const box = element.getBoundingClientRect();
    const text = textRect(element);
    const before = text.left - box.left;
    const after = box.right - text.right;
    return before > tolerance && Math.abs(before - after) <= tolerance;
}
/**
 * A caption is the table's own label and reads on the section's axis. The UA stylesheet centers it
 * (Chrome resolves text-align:-webkit-center), which put a centered caption directly above a
 * left-aligned heading on every ledger in the batch — two r6 reviewers named it independently, one
 * of them as "the same centered-caption fault" recurring across pages. The gate is the relationship,
 * not a fixed alignment: a centered section keeps a centered caption, and nothing has to opt out.
 */
test("a ledger caption reads on its section's axis, never on its own", async () => {
    await page.viewport(1440, 900);
    // Registers seed different spines, so the loop takes the three that carry a ledger; the count
    // assertion below keeps a seed change from quietly emptying the gate.
    let checked = 0;
    for (const [archetypeId, registerId] of [
        ["swiss-modernist", "corporate-international"],
        ["dimensional-chrome", "chrome-foundry"],
        ["dimensional-chrome", "fog-observatory"],
    ]) {
        const documentFixture = registerFixtureDocument(archetypeId, registerId, "marketing");
        const ledger = documentFixture.nodes.find((node) => node.component === "DataLedger");
        expect(ledger, `${registerId} seeds no ledger`).toBeDefined();
        if (!ledger)
            continue;
        checked += 1;
        ledger.props.caption = "Table 01";
        const compiled = compilePageDocument(documentFixture, { distinctivenessGate: "report" });
        expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
        if (!compiled.ok || !compiled.page)
            continue;
        const rendered = renderHydratableV7Page(compiled.page, designSystem(archetypeId), []);
        const root = installRenderedBody(rendered.body, rendered.css);
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const section = root.querySelector(".asa-v7-dataledger");
        const heading = section.querySelector("h2");
        const caption = section.querySelector("caption");
        expect(isCentered(caption), `${registerId}: the caption must be centered exactly when its heading is`)
            .toBe(isCentered(heading));
    }
    expect(checked).toBe(3);
});
/**
 * A button is an atom sized by its label. As a flex item it defaulted to shrinking to min-content —
 * its longest word — so a two-word CTA label broke across two lines beside a headline that had room
 * to give instead (r6 "a two-line-wrapping CTA button", and four times across the arc). The cap at
 * 100% is the other half: a label long enough to fill the row wraps rather than escaping sideways.
 */
test("a short button label does not wrap, and a long one still cannot escape its container", async () => {
    // Medium is where this bites: below 760 the CTA stacks into a column and the competition is over,
    // and at wide there is room for everyone. The r6 page that wrapped its button was this cell.
    await page.viewport(768, 900);
    const documentFixture = registerFixtureDocument("dimensional-chrome", "chrome-foundry", "marketing");
    const cta = documentFixture.nodes.find((node) => node.component === "CTA");
    const ctaProps = cta.props;
    ctaProps.headline = "Reserve your bench slot today.";
    ctaProps.body = "Tell us the model and the symptoms. We'll quote a tier and a turnaround before your amplifier leaves your hands.";
    ctaProps.primaryAction = { label: "Reserve directly", href: "#start" };
    const compiled = compilePageDocument(documentFixture, { distinctivenessGate: "report" });
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, designSystem("dimensional-chrome"), []);
    const root = installRenderedBody(rendered.body, rendered.css);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const button = root.querySelector(".asa-v7-cta .asa-v7-button");
    const lines = document.createRange();
    lines.selectNodeContents(button);
    expect(lines.getClientRects().length, "a two-word label must stay on one line beside copy that can yield")
        .toBe(1);
    expect(button.getBoundingClientRect().right).toBeLessThanOrEqual(root.getBoundingClientRect().right + 1);
    // A label that genuinely cannot fit wraps inside the button rather than escaping sideways.
    document.body.replaceChildren();
    ctaProps.primaryAction = {
        label: "Reserve a guided bench appointment with a named restoration technician this quarter",
        href: "#start",
    };
    const long = compilePageDocument(documentFixture, { distinctivenessGate: "report" });
    expect(long.ok, JSON.stringify(long.diagnostics)).toBe(true);
    if (!long.ok || !long.page)
        return;
    const longRendered = renderHydratableV7Page(long.page, designSystem("dimensional-chrome"), []);
    const longRoot = installRenderedBody(longRendered.body, longRendered.css);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const longButton = longRoot.querySelector(".asa-v7-cta .asa-v7-button");
    expect(longButton.getBoundingClientRect().right).toBeLessThanOrEqual(longRoot.getBoundingClientRect().right + 1);
});
/**
 * The frame's height floor exists to give an unbound placeholder presence. Against a real asset
 * shorter than the floor it opened a band of frame background under the picture — r6 called it a
 * letterboxed hero plate. A frame carrying its asset's own proportion cannot open one.
 */
test("a bound plate fills its frame exactly, with no band of frame left showing", async () => {
    // Tall enough that the frame's 70vh ceiling is not the binding constraint, so the plate's own
    // proportion is what the frame resolves to; the clamped case is checked at the end.
    await page.viewport(1440, 1200);
    const documentFixture = registerFixtureDocument("dimensional-chrome", "chrome-foundry", "marketing");
    const hero = documentFixture.nodes.find((node) => node.component === "Hero");
    hero.bindings = { assets: { media: { assetId: "asset_plate", alt: "Poured metal cooling on the floor" } } };
    const compiled = compilePageDocument(documentFixture, { distinctivenessGate: "report" });
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900"><rect width="1600" height="900" fill="#c25a1e"/></svg>`;
    const plate = {
        id: "asset_plate",
        kind: "image",
        src: `data:image/svg+xml;base64,${btoa(svg)}`,
        mimeType: "image/svg+xml",
        width: 1600,
        height: 900,
        semantics: { visualMode: "geometric", role: "hero" },
    };
    const rendered = renderHydratableV7Page(compiled.page, designSystem("dimensional-chrome"), [plate]);
    const root = installRenderedBody(rendered.body, rendered.css);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const frame = root.querySelector(".asa-v7-hero-media");
    const image = frame.querySelector(".asa-v7-bound-media");
    expect(getComputedStyle(image).objectFit, "a continuous field covers even where the register says contain").toBe("cover");
    const frameRect = frame.getBoundingClientRect();
    const imageRect = image.getBoundingClientRect();
    expect(Math.abs(frameRect.height - imageRect.height)).toBeLessThanOrEqual(1);
    expect(Math.abs(frameRect.width - imageRect.width)).toBeLessThanOrEqual(1);
    // ...and the frame is the plate's own shape, so covering it crops nothing either.
    expect(Math.abs(frameRect.width / frameRect.height - 1600 / 900)).toBeLessThanOrEqual(0.02);
    // Short viewport: the frame's height ceiling binds — and the ceiling must take the width with it.
    await page.viewport(1440, 700);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const shortFrame = frame.getBoundingClientRect();
    expect(shortFrame.height).toBeLessThanOrEqual(window.innerHeight * 0.7 + 1);
    expect(Math.abs(shortFrame.height - image.getBoundingClientRect().height)).toBeLessThanOrEqual(1);
    // The hole this assertion closes: capping height alone silently discarded the declared ratio, and
    // r7c measured six frames rendering at ~1.97 while their own attribute said 1.778.
    expect(Math.abs(shortFrame.width / shortFrame.height - 1600 / 900), "a capped frame is still the plate's own shape").toBeLessThanOrEqual(0.02);
});
/**
 * The letterbox both r7b reviewers reported, pinned. Their measurements — 69px, 70px and 160px of
 * black gutter inside a hairline frame — all landed on bindings whose author chose `fit:contain`,
 * and the engine honours an explicit author fit by design. The bars were never the author's choice
 * though: the frame's height cap broke the ratio it had just declared, and `contain` paid for the
 * difference. Once the frame is genuinely the picture's shape, contain and cover are the same thing.
 */
test("an author-set contain fit cannot letterbox a frame that carries the asset's proportion", async () => {
    await page.viewport(1440, 1000);
    const documentFixture = registerFixtureDocument("dimensional-chrome", "chrome-foundry", "marketing");
    const hero = documentFixture.nodes.find((node) => node.component === "Hero");
    hero.bindings = {
        assets: {
            media: {
                assetId: "asset_plate",
                alt: "Poured metal cooling on the floor",
                presentation: { fit: "contain" },
            },
        },
    };
    const compiled = compilePageDocument(documentFixture, { distinctivenessGate: "report" });
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720"><rect width="1280" height="720" fill="#c25a1e"/></svg>`;
    const plate = {
        id: "asset_plate",
        kind: "image",
        src: `data:image/svg+xml;base64,${btoa(svg)}`,
        mimeType: "image/svg+xml",
        width: 1280,
        height: 720,
        semantics: { visualMode: "geometric", role: "hero" },
    };
    const rendered = renderHydratableV7Page(compiled.page, designSystem("dimensional-chrome"), [plate]);
    const root = installRenderedBody(rendered.body, rendered.css);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const frame = root.querySelector(".asa-v7-hero-media");
    const image = frame.querySelector(".asa-v7-bound-media");
    expect(getComputedStyle(image).objectFit, "the author's explicit fit still outranks the asset's").toBe("contain");
    const box = image.getBoundingClientRect();
    const ratio = 1280 / 720;
    // With the frame at the picture's ratio, contain paints the full box: no gutter on either axis.
    const gutterX = (box.width - Math.min(box.width, box.height * ratio)) / 2;
    const gutterY = (box.height - Math.min(box.height, box.width / ratio)) / 2;
    expect(gutterX, "no pillarbox").toBeLessThanOrEqual(1);
    expect(gutterY, "no letterbox").toBeLessThanOrEqual(1);
});
test("corporate international reserves a full narrow label rail", async () => {
    await page.viewport(390, 844);
    const documentFixture = registerFixtureDocument("swiss-modernist", "corporate-international", "marketing");
    const features = documentFixture.nodes.find((node) => node.component === "FeatureGrid");
    expect(features).toBeDefined();
    if (!features)
        return;
    features.props.items = [
        { badge: "SYSTEMS", title: "Distributed systems", body: "Keep every request path in view." },
        { badge: "INCIDENTS", title: "Incident comparison", body: "Compare causal evidence without drift." },
    ];
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, calibrationSwissDesignSystem());
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    for (const row of root.querySelectorAll(".asa-v7-feature-list li")) {
        const badge = row.querySelector(".asa-v7-badge");
        const heading = row.querySelector("h3");
        expect(badge.getBoundingClientRect().right).toBeLessThanOrEqual(heading.getBoundingClientRect().left);
        expect(badge.scrollWidth).toBeLessThanOrEqual(badge.clientWidth + 1);
    }
});
test("engraved stationery keeps its wide navigation groups separated", async () => {
    await page.viewport(1440, 1000);
    const compiled = compiledRegisterFixture("art-deco-luxe", "engraved-stationery", "marketing");
    const rendered = renderHydratableV7Page(compiled, designSystem("art-deco-luxe"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const links = root.querySelector(".asa-v7-nav-links");
    const brand = root.querySelector(".asa-v7-brand");
    const navbar = root.querySelector(".asa-v7-navbar");
    const action = navbar.querySelector(".asa-v7-button");
    expect(brand.getBoundingClientRect().left - links.getBoundingClientRect().right).toBeGreaterThanOrEqual(24);
    expect(links.getBoundingClientRect().left).toBeGreaterThanOrEqual(navbar.getBoundingClientRect().left);
    if (action)
        expect(action.getBoundingClientRect().right).toBeLessThanOrEqual(navbar.getBoundingClientRect().right);
});
test("Swiss repair-v2 editorials expose three materially different composition grammars", async () => {
    await page.viewport(1440, 1000);
    const basel = renderHydratableV7Page(compiledRegisterFixture("swiss-modernist", "basel-severe", "editorial"), designSystem("swiss-modernist"));
    let root = installRenderedBody(basel.body, basel.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const baselSections = [...root.querySelectorAll(".asa-v7-article-sections > section")];
    expect(baselSections.length).toBeGreaterThanOrEqual(2);
    expect(baselSections[1].getBoundingClientRect().left).toBeGreaterThan(baselSections[0].getBoundingClientRect().left);
    const corporate = renderHydratableV7Page(compiledRegisterFixture("swiss-modernist", "corporate-international", "editorial"), designSystem("swiss-modernist"));
    root = installRenderedBody(corporate.body, corporate.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const corporateIndex = root.querySelector(".asa-v7-storyindex");
    expect(getComputedStyle(corporateIndex, "::before").content).toContain("CONTENT INVENTORY");
    expect(getComputedStyle(root.querySelector(".asa-v7-story-list")).gridTemplateColumns.split(" ")).toHaveLength(3);
    const contemporary = renderHydratableV7Page(compiledRegisterFixture("swiss-modernist", "contemporary-revival", "editorial"), designSystem("swiss-modernist"));
    root = installRenderedBody(contemporary.body, contemporary.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const cards = [...root.querySelectorAll(".asa-v7-story-list > li")];
    expect(cards[1].getBoundingClientRect().left).toBeGreaterThan(cards[0].getBoundingClientRect().left);
    expect(cards[2].getBoundingClientRect().left).toBeGreaterThan(cards[1].getBoundingClientRect().left);
});
test("maximum asset manifest hydrates within deterministic payload and DOM budgets", async () => {
    await page.viewport(768, 900);
    const documentFixture = marketingFixture("brutalist-maximalist");
    documentFixture.nodes[1].bindings = {
        assets: { media: { assetId: "asset_00", alt: "Projected red geometry" } },
    };
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const assets = Array.from({ length: 32 }, (_, index) => {
        const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="40"><rect width="64" height="40" fill="hsl(${index * 11} 80% 50%)"/></svg>`;
        return {
            id: `asset_${String(index).padStart(2, "0")}`,
            kind: "illustration",
            src: `data:image/svg+xml;base64,${btoa(svg)}`,
            mimeType: "image/svg+xml",
            width: 64,
            height: 40,
        };
    });
    const rendered = renderHydratableV7Page(compiled.page, designSystem("brutalist-maximalist"), assets);
    expect(new TextEncoder().encode(JSON.stringify(rendered.payload)).byteLength).toBeLessThan(256_000);
    const root = installRenderedBody(rendered.body, rendered.css);
    const startedAt = performance.now();
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(performance.now() - startedAt).toBeLessThan(500);
    expect(root.querySelectorAll("*").length).toBeLessThan(200);
    const image = root.querySelector('.asa-v7-bound-media[src^="data:image/svg+xml"]');
    expect(image).not.toBeNull();
    await image.decode();
    expect(image.naturalWidth).toBe(64);
});
const CALIBRATED_REPAIR_CASES = [
    { archetypeId: "swiss-modernist", registerId: "basel-severe", pageKind: "editorial", evidence: "basel-ledger" },
    { archetypeId: "swiss-modernist", registerId: "contemporary-revival", pageKind: "marketing", evidence: "revival-stage" },
    { archetypeId: "swiss-modernist", registerId: "contemporary-revival", pageKind: "editorial", evidence: "revival-editorial" },
    { archetypeId: "brutalist-maximalist", registerId: "newsprint", pageKind: "marketing", evidence: "newsprint-wire" },
    { archetypeId: "brutalist-maximalist", registerId: "newsprint", pageKind: "editorial", evidence: "newsprint-journal" },
    { archetypeId: "art-deco-luxe", registerId: "streamline-moderne", pageKind: "editorial", evidence: "streamline-period" },
    { archetypeId: "art-deco-luxe", registerId: "metropolis-noir", pageKind: "editorial", evidence: "metropolis-frame" },
    { archetypeId: "brutalist-maximalist", registerId: "terminal", pageKind: "marketing", evidence: "terminal-control-room" },
    { archetypeId: "brutalist-maximalist", registerId: "terminal", pageKind: "editorial", evidence: "terminal-control-room" },
    { archetypeId: "brutalist-maximalist", registerId: "net-art", pageKind: "marketing", evidence: "net-art-canvas" },
    { archetypeId: "brutalist-maximalist", registerId: "net-art", pageKind: "editorial", evidence: "net-art-canvas" },
    { archetypeId: "swiss-modernist", registerId: "corporate-international", pageKind: "marketing", evidence: "corporate-plate" },
    { archetypeId: "swiss-modernist", registerId: "corporate-international", pageKind: "editorial", evidence: "corporate-plate" },
    { archetypeId: "swiss-modernist", registerId: "zurich-constructive", pageKind: "editorial", evidence: "zurich-poster" },
];
test.each(CALIBRATED_REPAIR_CASES)("$registerId $pageKind retains its V4.3 composition evidence", async ({ archetypeId, registerId, pageKind, evidence }) => {
    await page.viewport(1440, 1000);
    const compiledPage = compiledRegisterFixture(archetypeId, registerId, pageKind);
    const rendered = renderHydratableV7Page(compiledPage, designSystem(archetypeId));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(1441);
    if (evidence === "basel-ledger") {
        const storyList = root.querySelector(".asa-v7-story-list");
        const story = root.querySelector(".asa-v7-story-list article");
        expect(storyList).not.toBeNull();
        expect(story).not.toBeNull();
        expect(getComputedStyle(storyList).gridTemplateColumns.split(" ")).toHaveLength(1);
        expect(getComputedStyle(story).gridTemplateColumns.split(" ").length).toBeGreaterThanOrEqual(3);
    }
    else if (evidence === "revival-stage") {
        const hero = root.querySelector(".asa-v7-hero");
        const heroCopy = root.querySelector(".asa-v7-hero-copy");
        const metric = root.querySelector(".asa-v7-metric");
        const tagline = root.querySelector(".asa-v7-lede");
        const actions = root.querySelector(".asa-v7-actions");
        expect(getComputedStyle(heroCopy).gridTemplateColumns.split(" ")).toHaveLength(8);
        expect(getComputedStyle(metric).clipPath).not.toBe("none");
        expect(getComputedStyle(hero, "::before").clipPath).not.toBe("none");
        expect(getComputedStyle(heroCopy, "::before").content).toContain("LIVE MODULE");
        expect(getComputedStyle(metric).position).toBe("absolute");
        expect(metric.getBoundingClientRect().left).toBeGreaterThanOrEqual(tagline.getBoundingClientRect().right + 8);
        expect(metric.getBoundingClientRect().left).toBeGreaterThanOrEqual(actions.getBoundingClientRect().right + 8);
        expect(metric.getBoundingClientRect().right).toBeLessThanOrEqual(hero.getBoundingClientRect().right + 1);
    }
    else if (evidence === "revival-editorial") {
        const masthead = root.querySelector(".asa-v7-editorialmasthead");
        const deck = root.querySelector(".asa-v7-editorial-deck");
        expect(getComputedStyle(masthead, "::before").backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
        expect(getComputedStyle(deck).clipPath).not.toBe("none");
    }
    else if (evidence === "newsprint-wire") {
        const hero = root.querySelector(".asa-v7-hero");
        const heroCopy = root.querySelector(".asa-v7-hero-copy");
        expect(getComputedStyle(hero, "::after").content).toContain("FIELD WIRE");
        expect(getComputedStyle(heroCopy).gridTemplateColumns.split(" ")).toHaveLength(8);
        expect(getComputedStyle(heroCopy).boxShadow).not.toBe("none");
    }
    else if (evidence === "newsprint-journal") {
        const masthead = root.querySelector(".asa-v7-editorialmasthead");
        const deck = root.querySelector(".asa-v7-editorial-deck");
        expect(getComputedStyle(masthead, "::before").bottom).not.toBe("auto");
        expect(getComputedStyle(masthead, "::after").content).toContain("FIELD PROOF");
        expect(Number.parseFloat(getComputedStyle(deck).borderLeftWidth)).toBeGreaterThanOrEqual(10);
        expect(getComputedStyle(deck).backgroundColor).toBe(getComputedStyle(root.querySelector(".asa-v7-page")).color);
    }
    else if (evidence === "streamline-period") {
        const pageRoot = root.querySelector(".asa-v7-page");
        const masthead = root.querySelector(".asa-v7-editorialmasthead");
        expect(getComputedStyle(pageRoot).getPropertyValue("--asa-color-accent").trim()).toBe("#d8b571");
        expect(getComputedStyle(masthead, "::after").display).toBe("block");
    }
    else if (evidence === "metropolis-frame") {
        const masthead = root.querySelector(".asa-v7-editorialmasthead");
        const shadow = getComputedStyle(masthead, "::before").boxShadow;
        expect(shadow.match(/\binset\b/g)).toHaveLength(3);
        expect(shadow).not.toMatch(/-\d+(?:\.\d+)?px/);
    }
    else if (evidence === "terminal-control-room") {
        const pageRoot = root.querySelector(".asa-v7-page");
        const ledger = root.querySelector(".asa-v7-dataledger");
        const lead = root.querySelector(pageKind === "marketing" ? ".asa-v7-hero" : ".asa-v7-editorialmasthead");
        expect(getComputedStyle(pageRoot).gridTemplateColumns.split(" ")).toHaveLength(12);
        expect(getComputedStyle(lead, "::before").content).toContain("inspect --live");
        expect(Math.abs(ledger.getBoundingClientRect().top - lead.getBoundingClientRect().top)).toBeLessThanOrEqual(2);
        if (pageKind === "marketing") {
            expect(ledger.getBoundingClientRect().right).toBeLessThanOrEqual(lead.getBoundingClientRect().left + 2);
        }
        else {
            expect(lead.getBoundingClientRect().right).toBeLessThanOrEqual(ledger.getBoundingClientRect().left + 2);
        }
    }
    else if (evidence === "net-art-canvas") {
        const lead = root.querySelector(pageKind === "marketing" ? ".asa-v7-hero" : ".asa-v7-editorialmasthead");
        const gallery = root.querySelector(".asa-v7-gallery");
        expect(getComputedStyle(lead, "::before").content).toContain("NETSCAPE");
        expect(getComputedStyle(lead).boxShadow).not.toBe("none");
        expect(getComputedStyle(gallery).transform).not.toBe("none");
        expect(gallery.getBoundingClientRect().left).toBeGreaterThanOrEqual(lead.getBoundingClientRect().right - 2);
    }
    else if (evidence === "corporate-plate") {
        const pageRoot = root.querySelector(".asa-v7-page");
        const ledger = root.querySelector(".asa-v7-dataledger");
        const lead = root.querySelector(pageKind === "marketing" ? ".asa-v7-hero" : ".asa-v7-editorialmasthead");
        expect(getComputedStyle(pageRoot).gridTemplateColumns.split(" ")).toHaveLength(12);
        expect(getComputedStyle(ledger, "::before").content).toContain("SYSTEM INDEX");
        expect(Math.abs(ledger.getBoundingClientRect().top - lead.getBoundingClientRect().top)).toBeLessThanOrEqual(2);
        if (pageKind === "marketing") {
            expect(ledger.getBoundingClientRect().right).toBeLessThanOrEqual(lead.getBoundingClientRect().left + 2);
        }
        else {
            expect(lead.getBoundingClientRect().right).toBeLessThanOrEqual(ledger.getBoundingClientRect().left + 2);
        }
    }
    else if (evidence === "zurich-poster") {
        const masthead = root.querySelector(".asa-v7-editorialmasthead");
        const deck = root.querySelector(".asa-v7-editorial-deck");
        expect(getComputedStyle(masthead, "::before").backgroundImage).not.toBe("none");
        expect(getComputedStyle(masthead, "::after").content).toContain("KONSTRUKTION");
        expect(getComputedStyle(deck).backgroundColor).toBe(getComputedStyle(root.querySelector(".asa-v7-page")).color);
    }
});
test("Basel responsive repair keeps the medium issue rail visible and the wide divider clear of copy", async () => {
    await page.viewport(768, 900);
    const editorial = compiledRegisterFixture("swiss-modernist", "basel-severe", "editorial");
    let rendered = renderHydratableV7Page(editorial, designSystem("swiss-modernist"));
    let root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const issueLabel = root.querySelector(".asa-v7-story-index-intro h2");
    expect(issueLabel).not.toBeNull();
    expect(getComputedStyle(issueLabel).writingMode).toBe("vertical-rl");
    expect(issueLabel.getBoundingClientRect().left).toBeGreaterThanOrEqual(0);
    await page.viewport(1440, 1000);
    const marketing = compiledRegisterFixture("swiss-modernist", "basel-severe", "marketing");
    rendered = renderHydratableV7Page(marketing, designSystem("swiss-modernist"));
    root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const featureGrid = root.querySelector(".asa-v7-featuregrid");
    const firstHeading = root.querySelector(".asa-v7-feature-list h3");
    const registerOrnament = root.querySelector(".asa-v7-register-ornament");
    expect(featureGrid).not.toBeNull();
    expect(firstHeading).not.toBeNull();
    expect(registerOrnament).not.toBeNull();
    expect(getComputedStyle(registerOrnament).display).toBe("none");
    const divider = getComputedStyle(featureGrid, "::before");
    const dividerRight = featureGrid.getBoundingClientRect().left + Number.parseFloat(divider.left) + Number.parseFloat(divider.width);
    expect(firstHeading.getBoundingClientRect().left).toBeGreaterThanOrEqual(dividerRight + 8);
});
test.each([
    { name: "medium", width: 768, height: 900 },
    { name: "wide", width: 1440, height: 1000 },
])("Basel $name marketing rail remains clear of an agent-authored feature heading", async ({ width, height }) => {
    await page.viewport(width, height);
    const marketing = compiledRegisterFixture("swiss-modernist", "basel-severe", "marketing");
    const rendered = renderHydratableV7Page(marketing, designSystem("swiss-modernist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const featureGrid = root.querySelector(".asa-v7-featuregrid");
    const heading = featureGrid.querySelector(":scope > h2");
    heading.textContent = "Every incident comparison keeps its causal trace attached";
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const featureRect = featureGrid.getBoundingClientRect();
    const railStyle = getComputedStyle(featureGrid, "::before");
    const rail = new DOMRect(featureRect.left + Number.parseFloat(railStyle.left), featureRect.top, Number.parseFloat(railStyle.width), featureRect.height);
    const range = document.createRange();
    range.selectNodeContents(heading);
    expect([...range.getClientRects()].some((rect) => rectanglesOverlap(rail, rect))).toBe(false);
    expect(getComputedStyle(heading).writingMode).toBe("vertical-rl");
});
test.each([
    { name: "medium", width: 768, height: 900 },
    { name: "wide", width: 1440, height: 1000 },
])("Zurich editorial deck keeps every line inside the clipped poster at $name width", async ({ width, height }) => {
    await page.viewport(width, height);
    const editorial = compiledRegisterFixture("swiss-modernist", "zurich-constructive", "editorial");
    const rendered = renderHydratableV7Page(editorial, designSystem("swiss-modernist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const masthead = root.querySelector(".asa-v7-editorialmasthead");
    const deck = root.querySelector(".asa-v7-editorial-deck");
    const media = root.querySelector(".asa-v7-mediasection");
    const mastheadRect = masthead.getBoundingClientRect();
    const deckRect = deck.getBoundingClientRect();
    const textRange = document.createRange();
    textRange.selectNodeContents(deck);
    const textRects = [...textRange.getClientRects()];
    const mediaRect = media.getBoundingClientRect();
    expect(deckRect.left).toBeGreaterThanOrEqual(mastheadRect.left - 1);
    expect(deckRect.right).toBeLessThanOrEqual(mastheadRect.right + 1);
    expect(deck.scrollWidth).toBeLessThanOrEqual(deck.clientWidth + 1);
    expect(textRects.length).toBeGreaterThan(0);
    expect(Math.max(...textRects.map((rect) => rect.right))).toBeLessThanOrEqual(mastheadRect.right + 1);
    expect(Math.max(...textRects.map((rect) => rect.right))).toBeLessThanOrEqual(mediaRect.left - 8);
});
test("failed Swiss calibration shapes retain their register signatures at narrow width", async () => {
    await page.viewport(390, 844);
    const baselMarketing = compiledRegisterFixture("swiss-modernist", "basel-severe", "marketing");
    let rendered = renderHydratableV7Page(baselMarketing, designSystem("swiss-modernist"));
    let root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    let hero = root.querySelector(".asa-v7-hero");
    let evidenceSection = root.querySelector(".asa-v7-featuregrid");
    expect(getComputedStyle(hero).gridTemplateColumns.split(" ")).toHaveLength(2);
    expect(getComputedStyle(hero, "::after").content).toContain("B—01");
    expect(getComputedStyle(evidenceSection).gridTemplateColumns.split(" ")).toHaveLength(2);
    expect(getComputedStyle(evidenceSection.querySelector("h2")).writingMode).toBe("vertical-rl");
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(391);
    const baselEditorial = compiledRegisterFixture("swiss-modernist", "basel-severe", "editorial");
    rendered = renderHydratableV7Page(baselEditorial, designSystem("swiss-modernist"));
    root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    evidenceSection = root.querySelector(".asa-v7-storyindex");
    const story = root.querySelector(".asa-v7-story-list article");
    expect(getComputedStyle(evidenceSection).gridTemplateColumns.split(" ")).toHaveLength(2);
    expect(getComputedStyle(story).gridTemplateColumns.split(" ")).toHaveLength(2);
    expect(getComputedStyle(root.querySelector(".asa-v7-story-index-intro h2")).writingMode).toBe("vertical-rl");
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(391);
    const zurichMarketing = compiledRegisterFixture("swiss-modernist", "zurich-constructive", "marketing");
    rendered = renderHydratableV7Page(zurichMarketing, designSystem("swiss-modernist"));
    root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    hero = root.querySelector(".asa-v7-hero");
    const media = root.querySelector(".asa-v7-mediasection");
    const metric = root.querySelector(".asa-v7-metric");
    expect(getComputedStyle(hero).gridTemplateColumns.split(" ")).toHaveLength(2);
    expect(getComputedStyle(media).gridTemplateColumns.split(" ")).toHaveLength(2);
    expect(metric.getBoundingClientRect().left).toBeGreaterThan(hero.getBoundingClientRect().left);
    expect(getComputedStyle(metric).boxShadow).not.toBe("none");
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(391);
    const zurichEditorial = compiledRegisterFixture("swiss-modernist", "zurich-constructive", "editorial");
    rendered = renderHydratableV7Page(zurichEditorial, designSystem("swiss-modernist"));
    root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const masthead = root.querySelector(".asa-v7-editorialmasthead");
    expect(getComputedStyle(masthead, "::before").backgroundImage).not.toBe("none");
    expect(getComputedStyle(masthead, "::after").display).toBe("block");
    expect(getComputedStyle(masthead, "::after").content).toContain("KONSTRUKTION");
    expect(getComputedStyle(root.querySelector(".asa-v7-mediasection")).gridTemplateColumns.split(" ")).toHaveLength(1);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(391);
});
test.each([
    "basel-severe",
    "zurich-constructive",
    "corporate-international",
    "contemporary-revival",
])("%s editorial footer keeps its brand clear at narrow width", async (registerId) => {
    await page.viewport(390, 844);
    const compiled = compiledRegisterFixture("swiss-modernist", registerId, "editorial");
    const rendered = renderHydratableV7Page(compiled, designSystem("swiss-modernist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const footer = root.querySelector(".asa-v7-footer");
    const brand = footer.querySelector(".asa-v7-footer-brand");
    const competingCopy = footer.querySelectorAll(".asa-v7-footer-groups h2, .asa-v7-footer-groups a, small");
    expect(getComputedStyle(footer).gridTemplateColumns.split(" ")).toHaveLength(1);
    for (const element of competingCopy) {
        expect(rectanglesOverlap(brand.getBoundingClientRect(), element.getBoundingClientRect())).toBe(false);
    }
});
test.each([
    "zurich-constructive",
    "corporate-international",
    "contemporary-revival",
])("%s marketing feature rail remains outside its copy", async (registerId) => {
    await page.viewport(1440, 1000);
    const compiled = compiledRegisterFixture("swiss-modernist", registerId, "marketing");
    const rendered = renderHydratableV7Page(compiled, designSystem("swiss-modernist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const featureGrid = root.querySelector(".asa-v7-featuregrid");
    const featureRect = featureGrid.getBoundingClientRect();
    const railStyle = getComputedStyle(featureGrid, "::before");
    const railLeft = featureRect.left + Number.parseFloat(railStyle.left);
    const railWidth = Number.parseFloat(railStyle.width);
    const rail = new DOMRect(railLeft, featureRect.top, railWidth, featureRect.height);
    const text = featureGrid.querySelectorAll("h2, h3, p");
    for (const element of text) {
        const range = document.createRange();
        range.selectNodeContents(element);
        for (const rect of range.getClientRects())
            expect(rectanglesOverlap(rail, rect)).toBe(false);
    }
});
test("net-art editorial stories preserve separate title and summary columns at narrow width", async () => {
    await page.viewport(390, 844);
    const compiled = compiledRegisterFixture("brutalist-maximalist", "net-art", "editorial");
    const rendered = renderHydratableV7Page(compiled, designSystem("brutalist-maximalist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    for (const article of root.querySelectorAll(".asa-v7-story-list article")) {
        expect(getComputedStyle(article).gridTemplateColumns.split(" ")).toHaveLength(2);
        const heading = article.querySelector("h3");
        const summary = article.querySelector("p");
        expect(rectanglesOverlap(heading.getBoundingClientRect(), summary.getBoundingClientRect())).toBe(false);
    }
});
test("net-art editorial keeps long wide masthead words intact inside its window", async () => {
    await page.viewport(1440, 1000);
    const documentFixture = registerFixtureDocument("brutalist-maximalist", "net-art", "editorial");
    const masthead = documentFixture.nodes.find((node) => node.component === "EditorialMasthead");
    expect(masthead).toBeDefined();
    if (!masthead)
        return;
    masthead.props.headline = "A consequence ledger for cross-system public evidence";
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, designSystem("brutalist-maximalist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const heading = root.querySelector(".asa-v7-editorialmasthead h1");
    expect(heading).not.toBeNull();
    const textNode = heading.firstChild;
    expect(textNode).not.toBeNull();
    if (!textNode)
        return;
    const value = textNode.textContent ?? "";
    const start = value.indexOf("consequence");
    expect(start).toBeGreaterThanOrEqual(0);
    const consequence = document.createRange();
    consequence.setStart(textNode, start);
    consequence.setEnd(textNode, start + "consequence".length);
    const consequenceRects = [...consequence.getClientRects()];
    expect(consequenceRects, JSON.stringify({
        headingWidth: heading.clientWidth,
        headingScrollWidth: heading.scrollWidth,
        fontSize: getComputedStyle(heading).fontSize,
        lineHeight: getComputedStyle(heading).lineHeight,
        rects: consequenceRects.map((rect) => ({ left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom })),
    })).toHaveLength(1);
    expect(heading.scrollWidth).toBeLessThanOrEqual(heading.clientWidth + 1);
    const headingRange = document.createRange();
    headingRange.selectNodeContents(heading);
    const lines = [...headingRange.getClientRects()].sort((left, right) => left.top - right.top || left.left - right.left);
    for (let index = 1; index < lines.length; index += 1) {
        const prior = lines[index - 1];
        const current = lines[index];
        expect(current.top).toBeGreaterThanOrEqual(prior.bottom - Math.min(prior.height, current.height) * .18);
    }
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(1441);
});
test.each([
    { width: 390, height: 844 },
    { width: 768, height: 900 },
])("net-art editorial masthead keeps generated display lines separated at $width px", async ({ width, height }) => {
    await page.viewport(width, height);
    const documentFixture = registerFixtureDocument("brutalist-maximalist", "net-art", "editorial");
    const masthead = documentFixture.nodes.find((node) => node.component === "EditorialMasthead");
    expect(masthead).toBeDefined();
    if (!masthead)
        return;
    masthead.props.headline = "A consequence ledger for cross-system public evidence";
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, designSystem("brutalist-maximalist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const heading = root.querySelector(".asa-v7-editorialmasthead h1");
    expect(heading).not.toBeNull();
    const style = getComputedStyle(heading);
    expect(Number.parseFloat(style.lineHeight) / Number.parseFloat(style.fontSize)).toBeGreaterThanOrEqual(1.07);
    const range = document.createRange();
    range.selectNodeContents(heading);
    const lines = [...range.getClientRects()].sort((left, right) => left.top - right.top || left.left - right.left);
    for (let index = 1; index < lines.length; index += 1) {
        const prior = lines[index - 1];
        const current = lines[index];
        expect(current.top).toBeGreaterThanOrEqual(prior.bottom - Math.min(prior.height, current.height) * .18);
    }
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width + 1);
});
test("net-art editorial fan-out sizes a short Swiss headline by its longest word", async () => {
    await page.viewport(1440, 1000);
    const documentFixture = registerFixtureDocument("brutalist-maximalist", "net-art", "editorial");
    const masthead = documentFixture.nodes.find((node) => node.component === "EditorialMasthead");
    expect(masthead).toBeDefined();
    if (!masthead)
        return;
    masthead.props.headline = "Every consequence counts.";
    const swissDocument = projectFixtureToCanonicalSwiss(documentFixture);
    const compiled = compilePageDocument(swissDocument);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, calibrationSwissDesignSystem());
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const heading = root.querySelector(".asa-v7-editorialmasthead h1");
    expect(heading).not.toBeNull();
    expect(heading.dataset.asaCopySize).toBe("long");
    const textNode = heading.firstChild;
    expect(textNode).not.toBeNull();
    if (!textNode)
        return;
    const value = textNode.textContent ?? "";
    const start = value.indexOf("consequence");
    const consequence = document.createRange();
    consequence.setStart(textNode, start);
    consequence.setEnd(textNode, start + "consequence".length);
    const consequenceRects = [...consequence.getClientRects()];
    expect(consequenceRects, JSON.stringify({
        headingWidth: heading.clientWidth,
        headingScrollWidth: heading.scrollWidth,
        fontSize: getComputedStyle(heading).fontSize,
        lineHeight: getComputedStyle(heading).lineHeight,
        rects: consequenceRects.map((rect) => ({ left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom })),
    })).toHaveLength(1);
    expect(heading.scrollWidth).toBeLessThanOrEqual(heading.clientWidth + 1);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(1441);
});
test.each([
    { width: 390, height: 844 },
    { width: 768, height: 900 },
])("streamline editorial gallery stacks intact at $width px", async ({ width, height }) => {
    await page.viewport(width, height);
    const compiled = compiledRegisterFixture("art-deco-luxe", "streamline-moderne", "editorial");
    const rendered = renderHydratableV7Page(compiled, designSystem("art-deco-luxe"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const gallery = root.querySelector(".asa-v7-gallery-items");
    expect(getComputedStyle(gallery).gridTemplateColumns.split(" ")).toHaveLength(1);
    const pageRect = root.querySelector(".asa-v7-page").getBoundingClientRect();
    const figures = gallery.querySelectorAll("figure");
    expect(figures).toHaveLength(2);
    for (const figure of figures) {
        const caption = figure.querySelector("figcaption");
        expect(figure.getBoundingClientRect().right).toBeLessThanOrEqual(pageRect.right + 1);
        expect(caption.scrollWidth).toBeLessThanOrEqual(caption.clientWidth + 1);
    }
});
test("Swiss-gone-feral marketing feature rows remain aligned at wide width", async () => {
    await page.viewport(1440, 1000);
    const compiled = compiledRegisterFixture("brutalist-maximalist", "swiss-gone-feral", "marketing");
    const rendered = renderHydratableV7Page(compiled, designSystem("brutalist-maximalist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const rows = [...root.querySelectorAll(".asa-v7-feature-list li")];
    expect(rows.length).toBeGreaterThan(1);
    const listRect = root.querySelector(".asa-v7-feature-list").getBoundingClientRect();
    for (const row of rows) {
        expect(getComputedStyle(row).transform).toBe("none");
        expect(row.getBoundingClientRect().left).toBeGreaterThanOrEqual(listRect.left - 1);
        expect(row.getBoundingClientRect().right).toBeLessThanOrEqual(listRect.right + 1);
    }
});
test.each([
    "basel-severe",
    "zurich-constructive",
    "corporate-international",
    "contemporary-revival",
])("%s marketing gives narrow hero actions and feature cards a usable measure", async (registerId) => {
    await page.viewport(390, 844);
    const compiled = compiledRegisterFixture("swiss-modernist", registerId, "marketing");
    const rendered = renderHydratableV7Page(compiled, designSystem("swiss-modernist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const heroCopy = root.querySelector(".asa-v7-hero-copy");
    const actions = root.querySelector(".asa-v7-actions");
    expect(getComputedStyle(heroCopy).gridTemplateColumns.split(" ")).toHaveLength(1);
    expect(actions.getBoundingClientRect().width).toBeGreaterThan(heroCopy.getBoundingClientRect().width * .8);
    const featureList = root.querySelector(".asa-v7-feature-list");
    const listRect = featureList.getBoundingClientRect();
    for (const item of featureList.querySelectorAll(":scope > li")) {
        const itemRect = item.getBoundingClientRect();
        expect(Math.abs(itemRect.left - listRect.left)).toBeLessThanOrEqual(8);
        expect(Math.abs(itemRect.right - listRect.right)).toBeLessThanOrEqual(8);
        expect(item.querySelector("h3").getBoundingClientRect().width).toBeGreaterThan(itemRect.width * .5);
        for (const copy of item.querySelectorAll("h3,p")) {
            const range = document.createRange();
            range.selectNodeContents(copy);
            for (const rect of range.getClientRects()) {
                expect(rect.left).toBeGreaterThanOrEqual(itemRect.left - 1);
                expect(rect.right).toBeLessThanOrEqual(itemRect.right + 1);
            }
        }
    }
    if (registerId === "basel-severe") {
        expect(getComputedStyle(root.querySelector(".asa-v7-register-ornament")).display).toBe("none");
    }
});
test("Zurich editorial media preserves heading, artwork, caption order at narrow width", async () => {
    await page.viewport(390, 844);
    const compiled = compiledRegisterFixture("swiss-modernist", "zurich-constructive", "editorial");
    const rendered = renderHydratableV7Page(compiled, designSystem("swiss-modernist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const media = root.querySelector(".asa-v7-mediasection");
    const heading = media.querySelector("h2").getBoundingClientRect();
    const artwork = media.querySelector(".asa-v7-media-frame").getBoundingClientRect();
    const caption = media.querySelector("figcaption").getBoundingClientRect();
    expect(heading.bottom).toBeLessThanOrEqual(artwork.top + 1);
    expect(artwork.bottom).toBeLessThanOrEqual(caption.top + 1);
});
test("Zurich editorial generated media heading stays inside the 768px poster field", async () => {
    await page.viewport(768, 900);
    const documentFixture = registerFixtureDocument("swiss-modernist", "zurich-constructive", "editorial");
    const mediaNode = documentFixture.nodes.find((node) => node.component === "MediaSection");
    expect(mediaNode).toBeDefined();
    mediaNode.props.heading = "Constructed field";
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, designSystem("swiss-modernist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const media = root.querySelector(".asa-v7-mediasection");
    const headingElement = media.querySelector("h2");
    const artwork = media.querySelector(".asa-v7-media-frame").getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(headingElement);
    for (const rect of range.getClientRects()) {
        expect(rect.left).toBeGreaterThanOrEqual(-1);
        expect(rect.right).toBeLessThanOrEqual(769);
    }
    expect(headingElement.getBoundingClientRect().bottom).toBeLessThanOrEqual(artwork.top + 1);
});
test("Zurich editorial generated media caption wraps inside the 1440px poster field", async () => {
    await page.viewport(1440, 1000);
    const documentFixture = registerFixtureDocument("swiss-modernist", "zurich-constructive", "editorial");
    const mediaNode = documentFixture.nodes.find((node) => node.component === "MediaSection");
    expect(mediaNode).toBeDefined();
    mediaNode.props.caption = "Geometric study of how issue contents, index rules, and the lead report share one constructed field without losing their evidence.";
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, designSystem("swiss-modernist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const pageRect = root.querySelector(".asa-v7-page").getBoundingClientRect();
    const caption = root.querySelector(".asa-v7-media-caption");
    const range = document.createRange();
    range.selectNodeContents(caption);
    for (const rect of range.getClientRects()) {
        expect(rect.left).toBeGreaterThanOrEqual(pageRect.left - 1);
        expect(rect.right).toBeLessThanOrEqual(pageRect.right + 1);
    }
    expect(caption.scrollWidth).toBeLessThanOrEqual(caption.clientWidth + 1);
});
test.each([
    "streamline-moderne",
    "engraved-stationery",
])("%s editorial links leave enough leading for wrapped underlines", async (registerId) => {
    await page.viewport(390, 844);
    const compiled = compiledRegisterFixture("art-deco-luxe", registerId, "editorial");
    const rendered = renderHydratableV7Page(compiled, designSystem("art-deco-luxe"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    for (const link of root.querySelectorAll(".asa-v7-story-list h3 a")) {
        const headingStyle = getComputedStyle(link.closest("h3"));
        expect(Number.parseFloat(headingStyle.lineHeight) / Number.parseFloat(headingStyle.fontSize)).toBeGreaterThanOrEqual(1.17);
        expect(Number.parseFloat(getComputedStyle(link).textUnderlineOffset)).toBeGreaterThan(0);
    }
});
test.each([
    { width: 390, height: 844 },
    { width: 1440, height: 1000 },
])("swiss-gone-feral editorial metadata preserves a visible category/date gap at $width px", async ({ width, height }) => {
    await page.viewport(width, height);
    const documentFixture = registerFixtureDocument("brutalist-maximalist", "swiss-gone-feral", "editorial");
    const stories = documentFixture.nodes.find((node) => node.component === "StoryIndex");
    expect(stories).toBeDefined();
    const items = stories.props.items;
    items[0].category = "PROTOCOL";
    items[0].date = "2024.11.08";
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, designSystem("brutalist-maximalist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const metadata = root.querySelector(".asa-v7-story-meta");
    // By content, not by position: the index span that used to sit at [0] is now a register capability,
    // so a positional selector silently pointed at the wrong element — or at nothing.
    const category = [...metadata.querySelectorAll("span")].find((span) => span.textContent === "PROTOCOL");
    const date = metadata.querySelector("time");
    const categoryRect = category.getBoundingClientRect();
    const dateRect = date.getBoundingClientRect();
    const separatedOnLine = dateRect.left >= categoryRect.right + 4;
    const separatedAcrossLines = dateRect.top >= categoryRect.bottom - 1;
    expect(separatedOnLine || separatedAcrossLines).toBe(true);
    expect(metadata.scrollWidth).toBeLessThanOrEqual(metadata.clientWidth + 1);
});
test("gatsby-maximal wide navigation leaves a deliberate gap before the brand", async () => {
    await page.viewport(1440, 1000);
    const compiled = compiledRegisterFixture("art-deco-luxe", "gatsby-maximal", "marketing");
    const rendered = renderHydratableV7Page(compiled, designSystem("art-deco-luxe"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const brand = root.querySelector(".asa-v7-brand");
    const lastNav = [...root.querySelectorAll(".asa-v7-nav-links a")].at(-1);
    expect(lastNav.getBoundingClientRect().right).toBeLessThanOrEqual(brand.getBoundingClientRect().left - 16);
});
test("corporate narrow footer keeps a wrapped external-link mark attached to its link", async () => {
    await page.viewport(390, 844);
    const documentFixture = registerFixtureDocument("swiss-modernist", "corporate-international", "marketing");
    const footer = documentFixture.nodes.find((node) => node.component === "Footer");
    expect(footer).toBeDefined();
    const columns = footer.props.columns;
    columns[0].links[0] = { label: "INCIDENT COMPARISON", href: "/incident-comparison" };
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, designSystem("swiss-modernist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const link = root.querySelector('.asa-v7-link-footer[href="/incident-comparison"]');
    const group = link.closest("section");
    const linkRect = link.getBoundingClientRect();
    const groupRect = group.getBoundingClientRect();
    expect(getComputedStyle(link).display).toBe("inline-grid");
    expect(getComputedStyle(link).gridTemplateColumns.split(" ")).toHaveLength(2);
    expect(getComputedStyle(link, "::after").content).not.toBe("none");
    expect(linkRect.left).toBeGreaterThanOrEqual(groupRect.left - 1);
    expect(linkRect.right).toBeLessThanOrEqual(groupRect.right + 1);
    expect(link.scrollWidth).toBeLessThanOrEqual(link.clientWidth + 1);
});
test("layout inspector rejects a governed story intro whose heading and summary collide", async () => {
    await page.viewport(1440, 1000);
    document.body.innerHTML = `
    <main class="asa-v7-page">
      <section data-asa-node="synthetic_story_intro">
        <div class="asa-v7-story-index-intro" data-asa-overlap-policy="governed" style="position:relative;width:24rem;height:12rem">
          <h2 style="position:absolute;inset:0 auto auto 0;width:16rem;margin:0;font:700 72px/.8 sans-serif">Inside the issue</h2>
          <p style="position:absolute;left:9rem;top:5rem;width:14rem;margin:0;font:400 18px/1.3 sans-serif">Reports and evidence tracing durable systems.</p>
        </div>
      </section>
    </main>`;
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const report = inspectV7LayoutAlignment();
    const finding = report.findings.find((candidate) => candidate.kind === "element-element-overlap");
    expect(finding).toBeDefined();
    expect(finding.container).toContain("asa-v7-story-index-intro");
});
test.each([
    { width: 390, height: 844 },
    { width: 1440, height: 1000 },
])("agit editorial shields article glyphs from its page-scale diagonal at $width px", async ({ width, height }) => {
    await page.viewport(width, height);
    const compiled = compiledRegisterFixture("bauhaus-constructivist", "agit-constructivist", "editorial");
    const rendered = renderHydratableV7Page(compiled, designSystem("bauhaus-constructivist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const article = root.querySelector(".asa-v7-articlebody");
    expect(getComputedStyle(article).backgroundColor).not.toBe("rgba(0, 0, 0, 0)");
    expect(article.querySelector("blockquote")).toBeNull();
    expect(inspectV7GlyphBounds().findings.filter((finding) => finding.owner.includes("article_main") || finding.other?.includes("article_main"))).toEqual([]);
    expect(inspectV7LayoutAlignment().findings.filter((finding) => finding.owner.includes("article_main") || finding.other?.includes("article_main"))).toEqual([]);
});
test.each([
    { width: 390, height: 844 },
    { width: 1440, height: 1000 },
])("agit media keeps its clipped poster geometry inside an unframed viewport-safe plane at $width px", async ({ width, height }) => {
    await page.viewport(width, height);
    const compiled = compiledRegisterFixture("bauhaus-constructivist", "agit-constructivist", "editorial");
    const rendered = renderHydratableV7Page(compiled, designSystem("bauhaus-constructivist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const frame = root.querySelector(".asa-v7-mediasection > .asa-v7-media-frame");
    const bounds = frame.getBoundingClientRect();
    const style = getComputedStyle(frame);
    expect(Number.parseFloat(style.borderInlineStartWidth)).toBe(0);
    expect(Number.parseFloat(style.borderInlineEndWidth)).toBe(0);
    expect(bounds.left).toBeGreaterThanOrEqual(-1);
    expect(bounds.right).toBeLessThanOrEqual(width + 1);
});
test.each([
    { width: 390, height: 844 },
    { width: 1440, height: 1000 },
])("dessau media artwork fills its governed frame at $width px", async ({ width, height }) => {
    await page.viewport(width, height);
    const compiled = compiledRegisterFixture("bauhaus-constructivist", "dessau-workshop", "editorial");
    const rendered = renderHydratableV7Page(compiled, designSystem("bauhaus-constructivist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const frame = root.querySelector(".asa-v7-mediasection > .asa-v7-media-frame");
    const artwork = frame.querySelector(".asa-v7-media-placeholder, .asa-v7-bound-media");
    const artworkBounds = artwork.getBoundingClientRect();
    expect(artworkBounds.height).toBeGreaterThanOrEqual(frame.clientHeight - 1);
    expect(artworkBounds.width).toBeGreaterThanOrEqual(frame.clientWidth - 1);
});
test("swiss annual editorial intro is a collision-free governed text plane", async () => {
    await page.viewport(1440, 1000);
    const compiled = compiledRegisterFixture("data-editorial", "swiss-annual-report", "editorial");
    const rendered = renderHydratableV7Page(compiled, designSystem("data-editorial"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const intro = root.querySelector(".asa-v7-story-index-intro");
    const heading = intro.querySelector("h2");
    const summary = intro.querySelector("p");
    expect(rectanglesOverlap(heading.getBoundingClientRect(), summary.getBoundingClientRect())).toBe(false);
    expect(inspectV7GlyphBounds().findings).toEqual([]);
    expect(inspectV7LayoutAlignment().findings).toEqual([]);
});
test.each([
    { width: 390, height: 844 },
    { width: 1440, height: 1000 },
])("scrollytelling annotation stays anchored and preserves whole words at $width px", async ({ width, height }) => {
    await page.viewport(width, height);
    const compiled = compiledRegisterFixture("data-editorial", "scrollytelling-essay", "marketing");
    const rendered = renderHydratableV7Page(compiled, designSystem("data-editorial"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const annotation = root.querySelector(".asa-v7-datafigure-annotation");
    const annotatedRow = annotation.closest("li");
    const bar = annotatedRow.querySelector(".asa-v7-datafigure-bar");
    expect(annotation.getBoundingClientRect().left).toBeGreaterThanOrEqual(bar.getBoundingClientRect().left - 1);
    expect(getComputedStyle(annotation).gridArea).toBe("annotation");
    for (const match of annotation.textContent.matchAll(/\S+/gu)) {
        const text = annotation.firstChild;
        const range = document.createRange();
        range.setStart(text, match.index);
        range.setEnd(text, match.index + match[0].length);
        expect(range.getClientRects()).toHaveLength(1);
    }
    expect(inspectV7GlyphBounds().findings).toEqual([]);
});
test.each(["marketing", "editorial"])("scrollytelling $pageKind owns a page-kind-specific chapter-spine composition", async (pageKind) => {
    await page.viewport(1440, 1000);
    const compiled = compiledRegisterFixture("data-editorial", "scrollytelling-essay", pageKind);
    const rendered = renderHydratableV7Page(compiled, designSystem("data-editorial"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const pageRoot = root.querySelector(".asa-v7-page");
    const ornament = pageRoot.querySelector(":scope > .asa-v7-register-ornament");
    expect(getComputedStyle(ornament).display).toBe("block");
    // The StatBand chapter only ships for briefs with real numbers; this fixture's brief has none,
    // so the marketing spine is measured across the chapters every brief gets.
    const selectors = pageKind === "marketing"
        ? [".asa-v7-datafigure", ".asa-v7-hero", ".asa-v7-cta", ".asa-v7-featuregrid"]
        : [".asa-v7-datafigure", ".asa-v7-editorialmasthead", ".asa-v7-storyindex", ".asa-v7-articlebody"];
    const leftEdges = selectors.map((selector) => Math.round(pageRoot.querySelector(`:scope > ${selector}`).getBoundingClientRect().left));
    expect(new Set(leftEdges).size).toBeGreaterThanOrEqual(3);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(1441);
    const footer = pageRoot.querySelector(".asa-v7-footer");
    expect(getComputedStyle(footer).gridTemplateColumns.split(" ")).toHaveLength(1);
    expect(inspectV7GlyphBounds().findings).toEqual([]);
    expect(inspectV7LayoutAlignment().findings).toEqual([]);
});
test("data essay editorial wide distributes every edition entry across its ruled card", async () => {
    await page.viewport(1440, 1000);
    const compiled = compiledRegisterFixture("editorial-kinetic", "data-essay-motion", "editorial");
    const rendered = renderHydratableV7Page(compiled, designSystem("editorial-kinetic"));
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    for (const article of root.querySelectorAll(".asa-v7-story-list article")) {
        const bounds = article.getBoundingClientRect();
        const meta = article.querySelector(".asa-v7-story-meta").getBoundingClientRect();
        const heading = article.querySelector("h3").getBoundingClientRect();
        const summary = article.querySelector(":scope > p").getBoundingClientRect();
        expect(getComputedStyle(article).gridTemplateColumns.split(" ")).toHaveLength(3);
        expect(meta.right).toBeLessThanOrEqual(heading.left + 1);
        expect(heading.right).toBeLessThanOrEqual(summary.left + 1);
        expect(summary.right).toBeGreaterThanOrEqual(bounds.right - 1);
        expect(summary.width).toBeGreaterThan(heading.width);
    }
    expect(inspectV7GlyphBounds().findings).toEqual([]);
    expect(inspectV7LayoutAlignment().findings).toEqual([]);
});
const VIEWPORTS = [
    { name: "narrow", width: 390, height: 844 },
    { name: "medium", width: 768, height: 900 },
    { name: "wide", width: 1440, height: 1000 },
];
const EXPANSION_REGISTERS = [
    { archetypeId: "soft-organic", registerId: "nursery-quiet" },
    { archetypeId: "soft-organic", registerId: "aurora-electric" },
    { archetypeId: "soft-organic", registerId: "lab-organic" },
    { archetypeId: "soft-organic", registerId: "toy-clay" },
    { archetypeId: "cyberpunk-hud", registerId: "milspec-avionics" },
    { archetypeId: "cyberpunk-hud", registerId: "street-neon" },
    { archetypeId: "cyberpunk-hud", registerId: "corporate-black-ice" },
    { archetypeId: "cyberpunk-hud", registerId: "retro-terminal" },
    { archetypeId: "bauhaus-constructivist", registerId: "dessau-workshop" },
    { archetypeId: "bauhaus-constructivist", registerId: "agit-constructivist" },
    { archetypeId: "bauhaus-constructivist", registerId: "bauhaus-swiss-inheritor" },
    { archetypeId: "bauhaus-constructivist", registerId: "bauhaus-stage" },
    { archetypeId: "data-editorial", registerId: "broadsheet-1982" },
    { archetypeId: "data-editorial", registerId: "terminal-desk" },
    { archetypeId: "data-editorial", registerId: "scrollytelling-essay" },
    { archetypeId: "data-editorial", registerId: "swiss-annual-report" },
    { archetypeId: "technical-blueprint", registerId: "patent-figure" },
    { archetypeId: "technical-blueprint", registerId: "aerospace-vellum" },
    { archetypeId: "technical-blueprint", registerId: "instrument-spec" },
    { archetypeId: "technical-blueprint", registerId: "naval-survey" },
    { archetypeId: "solarpunk", registerId: "cathedral-glass" },
    { archetypeId: "solarpunk", registerId: "ghibli-pastoral" },
    { archetypeId: "solarpunk", registerId: "workshop-almanac" },
    { archetypeId: "solarpunk", registerId: "verdigris-industrial" },
    { archetypeId: "collage-motion", registerId: "1963-art-department" },
    { archetypeId: "collage-motion", registerId: "punk-zine" },
    { archetypeId: "collage-motion", registerId: "contemporary-studio" },
    { archetypeId: "collage-motion", registerId: "scrapbook-warm" },
    { archetypeId: "y2k-vaporwave", registerId: "corporate-1997" },
    { archetypeId: "y2k-vaporwave", registerId: "mall-goth-vaporwave" },
    { archetypeId: "y2k-vaporwave", registerId: "millennium-bug-chrome" },
    { archetypeId: "y2k-vaporwave", registerId: "geocities-maximalism" },
    { archetypeId: "editorial-kinetic", registerId: "broadsheet-motion" },
    { archetypeId: "editorial-kinetic", registerId: "riso-zine" },
    { archetypeId: "editorial-kinetic", registerId: "data-essay-motion" },
    { archetypeId: "editorial-kinetic", registerId: "literary-quarterly" },
    { archetypeId: "living-poster", registerId: "bass-modernist" },
    { archetypeId: "living-poster", registerId: "a24-hushed" },
    { archetypeId: "living-poster", registerId: "trailer-house-maximal" },
    { archetypeId: "living-poster", registerId: "archival-print" },
    { archetypeId: "fantasy-mythic", registerId: "illuminated-manuscript" },
    { archetypeId: "fantasy-mythic", registerId: "ember-gloom" },
    { archetypeId: "fantasy-mythic", registerId: "ink-cavern" },
    { archetypeId: "fantasy-mythic", registerId: "heroic-cartography" },
    { archetypeId: "neubrutalism-pop", registerId: "candy-shop-maximal" },
    { archetypeId: "neubrutalism-pop", registerId: "riso-print-restrained" },
    { archetypeId: "neubrutalism-pop", registerId: "corporate-punk" },
    { archetypeId: "neubrutalism-pop", registerId: "toybox-rounded" },
    { archetypeId: "newsprint-broadsheet", registerId: "gray-lady" },
    { archetypeId: "newsprint-broadsheet", registerId: "yellow-press" },
    { archetypeId: "newsprint-broadsheet", registerId: "tabloid-1977" },
    { archetypeId: "newsprint-broadsheet", registerId: "contemporary-zine" },
    { archetypeId: "terminal-interactive", registerId: "mainframe-green" },
    { archetypeId: "terminal-interactive", registerId: "amber-workstation" },
    { archetypeId: "terminal-interactive", registerId: "ansi-bbs" },
    { archetypeId: "terminal-interactive", registerId: "terminal-refusal" },
    { archetypeId: "webgl-experience", registerId: "museum-void" },
    { archetypeId: "webgl-experience", registerId: "arcade-neon" },
    { archetypeId: "webgl-experience", registerId: "atmospheric-cinematic" },
    { archetypeId: "webgl-experience", registerId: "wireframe-schematic" },
    { archetypeId: "generative-procedural", registerId: "plotter-classical" },
    { archetypeId: "generative-procedural", registerId: "shader-maximal" },
    { archetypeId: "generative-procedural", registerId: "particle-swarm" },
    { archetypeId: "generative-procedural", registerId: "data-austere" },
    { archetypeId: "dimensional-chrome", registerId: "mercury-atelier" },
    { archetypeId: "dimensional-chrome", registerId: "chrome-foundry" },
    { archetypeId: "dimensional-chrome", registerId: "parallax-atrium" },
    { archetypeId: "dimensional-chrome", registerId: "fog-observatory" },
    { archetypeId: "liquid-text", registerId: "incunabula" },
    { archetypeId: "liquid-text", registerId: "concrete-poetry" },
    { archetypeId: "liquid-text", registerId: "lab-demo" },
    { archetypeId: "liquid-text", registerId: "editorial-luxury" },
    { archetypeId: "glitch-broken", registerId: "analog-decay" },
    { archetypeId: "glitch-broken", registerId: "digital-violence" },
    { archetypeId: "glitch-broken", registerId: "fashion-broken" },
    { archetypeId: "glitch-broken", registerId: "terminal-haunt" },
    { archetypeId: "diorama-aquarium", registerId: "abyssal-aquarium" },
    { archetypeId: "diorama-aquarium", registerId: "victorian-terrarium" },
    { archetypeId: "diorama-aquarium", registerId: "museum-habitat" },
    { archetypeId: "diorama-aquarium", registerId: "toy-diorama" },
    { archetypeId: "steampunk", registerId: "patent-office-austere" },
    { archetypeId: "steampunk", registerId: "engine-room-brute" },
    { archetypeId: "steampunk", registerId: "salon-opulent" },
    { archetypeId: "steampunk", registerId: "aetheric-weird" },
];
const EXPANSION_BROWSER_CASES = EXPANSION_REGISTERS.flatMap((identity) => ["marketing", "editorial"].flatMap((pageKind) => VIEWPORTS.map((viewport) => ({ ...identity, pageKind, ...viewport }))));
/**
 * The grid-page contract. `.asa-v7-component` carries `margin-inline:auto`, which is what centers a
 * section on a FLOW page. On a page a register has turned into a grid, auto margins absorb the grid
 * area's free space and defeat stretch — every section shrink-wraps to its own content and floats
 * centered at whatever width that happens to be. That is r6's "panels of four different arbitrary
 * widths floating with dead space between them" and "a mis-scaled centered nav island", named by both
 * reviewers on both parallax cells.
 *
 * net-art, terminal, corporate-international, zurich-constructive and scrollytelling-essay each hit
 * this and patched themselves out of it one at a time; parallax-atrium never got the memo. The nav is
 * the unambiguous canary — its content is always far narrower than the page, so a shrink-wrapped nav
 * is never a composition decision. Deliberate inset/offset identities stay legal: the bar is relative
 * to the page's own widest section, not to the viewport.
 */
test.each(EXPANSION_REGISTERS)("$registerId lays its sections out on the grid it declares", async ({ archetypeId, registerId }) => {
    await page.viewport(1440, 1000);
    const compiled = compiledRegisterFixture(archetypeId, registerId, "marketing");
    const rendered = renderHydratableV7Page(compiled, designSystem(archetypeId));
    const hydrationRoot = installRenderedBody(rendered.body, rendered.css);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const pageRoot = hydrationRoot.querySelector(".asa-v7-page");
    if (getComputedStyle(pageRoot).display !== "grid")
        return;
    // Narrow is only a defect when the auto margins are what made it narrow. A register may declare a
    // narrow section as identity — scrollytelling-essay indents its own nav to 76%/52rem — and that is
    // a composition decision which survives this test, because releasing the margins cannot change a
    // declared width. A shrink-wrapped section jumps out to its grid area the moment they let go.
    for (const section of pageRoot.querySelectorAll(":scope > .asa-v7-component")) {
        const held = section.getBoundingClientRect().width;
        const previous = section.style.getPropertyValue("margin-inline");
        section.style.setProperty("margin-inline", "0", "important");
        const released = section.getBoundingClientRect().width;
        if (previous)
            section.style.setProperty("margin-inline", previous);
        else
            section.style.removeProperty("margin-inline");
        expect(released - held, `${registerId}/${section.dataset.asaNode}: auto margins shrink-wrapped it to ${Math.round(held)}px inside a ${Math.round(released)}px grid area — a grid page must not leave auto margins on its sections`).toBeLessThanOrEqual(2);
    }
});
/**
 * Scene art with discrete edges must not be cropped by its own panel. The seeded whole-figure
 * transform scales the fallback by 1.08–1.34 — never below 1 — so it always overflows. Under a
 * continuous gradient that is invisible and intended; parallax-atrium draws its atrium as concentric
 * inset rings, and the same overflow cut the outermost ring off at the panel edge, asymmetrically
 * because the figure is shifted too. Three of r6's four parallax reviews named it.
 */
test("an atrium's rings stay inside the panel that frames them", async () => {
    await page.viewport(1440, 1000);
    const compiled = compiledRegisterFixture("dimensional-chrome", "parallax-atrium", "marketing");
    const rendered = renderHydratableV7Page(compiled, designSystem("dimensional-chrome"));
    const root = installRenderedBody(rendered.body, rendered.css);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const panel = root.querySelector(".asa-v7-scene-visual");
    expect(panel, "parallax-atrium must seed a scene for this gate to bite").not.toBeNull();
    if (!panel)
        return;
    const fallback = panel.querySelector(".asa-v7-scene-fallback");
    const panelRect = panel.getBoundingClientRect();
    const artRect = fallback.getBoundingClientRect();
    for (const [edge, slack] of [
        ["left", artRect.left - panelRect.left],
        ["top", artRect.top - panelRect.top],
        ["right", panelRect.right - artRect.right],
        ["bottom", panelRect.bottom - artRect.bottom],
    ]) {
        expect(slack, `the atrium art overruns the ${edge} edge of its panel by ${Math.round(-slack)}px`).toBeGreaterThanOrEqual(-1);
    }
});
/**
 * Ink and ground move together. Registers set solid section pairings — chrome-foundry's CTA is
 * `background:#ff8c3a; color:#140b04`, near-black chosen FOR the orange. Binding a background image
 * replaces the ground while the ink stays, and r7 put a near-black headline over a dark plate: the
 * capture gate measured 1:1 over 98% of its footprint. The author was blameless — the asset said a
 * medium scrim sufficed, and binding a background is a supported move.
 */
test("a section that gains background media gives up the ink paired with its old ground", async () => {
    await page.viewport(390, 844);
    const documentFixture = registerFixtureDocument("dimensional-chrome", "chrome-foundry", "marketing");
    const cta = documentFixture.nodes.find((node) => node.component === "CTA");
    const compiledPlain = compilePageDocument(documentFixture, { distinctivenessGate: "report" });
    expect(compiledPlain.ok, JSON.stringify(compiledPlain.diagnostics)).toBe(true);
    if (!compiledPlain.ok || !compiledPlain.page)
        return;
    const plainRoot = installRenderedBody(...(() => {
        const r = renderHydratableV7Page(compiledPlain.page, designSystem("dimensional-chrome"), []);
        return [r.body, r.css];
    })());
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const pairedInk = getComputedStyle(plainRoot.querySelector(".asa-v7-cta")).color;
    // Now the same CTA, with a plate behind it.
    document.body.replaceChildren();
    cta.bindings = { assets: { background: { assetId: "asset_plate", alt: "Molten poured metal", presentation: { scrim: "medium" } } } };
    const compiled = compilePageDocument(documentFixture, { distinctivenessGate: "report" });
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900"><rect width="1600" height="900" fill="#141014"/></svg>`;
    const plate = {
        id: "asset_plate", kind: "image", src: `data:image/svg+xml;base64,${btoa(svg)}`,
        mimeType: "image/svg+xml", width: 1600, height: 900,
        semantics: { visualMode: "geometric", role: "atmosphere" },
    };
    const rendered = renderHydratableV7Page(compiled.page, designSystem("dimensional-chrome"), [plate]);
    const root = installRenderedBody(rendered.body, rendered.css);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const bound = root.querySelector(".asa-v7-cta");
    expect(bound.querySelector(":scope > .asa-v7-background-media"), "the fixture must actually bind a background").not.toBeNull();
    expect(getComputedStyle(bound).color, "the on-accent ink must not survive its accent ground").not.toBe(pairedInk);
    expect(getComputedStyle(bound).color).toBe(getComputedStyle(root.querySelector(".asa-v7-page")).color);
    // The production check agrees: nothing on this page reads under the contrast floor.
    const report = await inspectV7BackdropContrast();
    expect(report.findings.filter((finding) => finding.owner === "h2")).toEqual([]);
});
/**
 * A glow is measured against the type it surrounds, not against the root. The emphasis mark's
 * dimensional-chrome interpretation used a flat 1.6rem blur, so an 86px hero headline and a 48px CTA
 * heading both got 25.6px — a halo on one and a smear wider than half the letter height on the other.
 * Two r6 reviewers called it bloom smudging the display type.
 */
test("the emphasis glow is measured in the type it surrounds", async () => {
    await page.viewport(1440, 1000);
    const documentFixture = registerFixtureDocument("dimensional-chrome", "parallax-atrium", "marketing");
    for (const node of documentFixture.nodes) {
        if (node.component === "Hero" || node.component === "CTA")
            node.marks = { ...node.marks, emphasis: "strong" };
    }
    const compiled = compilePageDocument(documentFixture, { distinctivenessGate: "report" });
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, designSystem("dimensional-chrome"));
    const root = installRenderedBody(rendered.body, rendered.css);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const blurOf = (element) => {
        const shadow = getComputedStyle(element).textShadow;
        const lengths = [...shadow.matchAll(/(-?[\d.]+)px/g)].map((match) => Number.parseFloat(match[1]));
        return { blur: lengths[2] ?? 0, size: Number.parseFloat(getComputedStyle(element).fontSize) };
    };
    const heads = [root.querySelector(".asa-v7-hero h1"), root.querySelector(".asa-v7-cta h2")];
    for (const head of heads) {
        const { blur, size } = blurOf(head);
        expect(blur, "the emphasis mark must still glow").toBeGreaterThan(0);
        expect(blur / size, `a ${Math.round(blur)}px blur on ${Math.round(size)}px type is a smear, not a glow`).toBeLessThanOrEqual(0.25);
    }
    // Proportional means the bigger headline carries the bigger glow — a flat radius does not.
    expect(blurOf(heads[0]).blur).toBeGreaterThan(blurOf(heads[1]).blur);
});
test.each(EXPANSION_BROWSER_CASES)("$registerId $pageKind preserves its family grammar at $name", async ({ archetypeId, registerId, pageKind, name, width, height }) => {
    await page.viewport(width, height);
    const compiled = compiledRegisterFixture(archetypeId, registerId, pageKind);
    const rendered = renderHydratableV7Page(compiled, designSystem(archetypeId));
    const hydrationRoot = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const pageRoot = hydrationRoot.querySelector(".asa-v7-page");
    expect(pageRoot.dataset.asaArchetype).toBe(archetypeId);
    expect(pageRoot.dataset.asaRegister).toBe(registerId);
    expect(pageRoot.dataset.asaKind).toBe(pageKind);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width + 1);
    for (const component of pageRoot.querySelectorAll(":scope > .asa-v7-component")) {
        const bounds = component.getBoundingClientRect();
        expect(bounds.left, `${registerId}/${component.dataset.asaNode} crosses the left edge`).toBeGreaterThanOrEqual(-1);
        expect(bounds.right, `${registerId}/${component.dataset.asaNode} crosses the right edge`).toBeLessThanOrEqual(width + 1);
    }
    const material = pageRoot.querySelector(".asa-v7-button, .asa-v7-story-list > li");
    expect(material).toBeDefined();
    if (archetypeId === "soft-organic") {
        expect(Number.parseFloat(getComputedStyle(material).borderTopLeftRadius)).toBeGreaterThan(8);
        expect(rendered.css).toContain("asa-organic-drift");
    }
    else if (archetypeId === "cyberpunk-hud") {
        expect(Number.parseFloat(getComputedStyle(material).borderTopLeftRadius)).toBe(0);
        expect(getComputedStyle(pageRoot).fontFamily.toLowerCase()).toContain("mono");
        expect(rendered.css).toContain("asa-hud-cursor");
    }
    else if (archetypeId === "bauhaus-constructivist") {
        expect(Number.parseFloat(getComputedStyle(material).borderTopLeftRadius)).toBe(0);
        expect(Number.parseFloat(getComputedStyle(pageRoot.querySelector(".asa-v7-navbar")).borderTopWidth)).toBeGreaterThanOrEqual(3);
        expect(rendered.css).toContain("--asa-bauhaus-blue");
    }
    else if (archetypeId === "data-editorial") {
        const figure = pageRoot.querySelector(".asa-v7-datafigure");
        expect(figure).toBeDefined();
        expect(figure.querySelectorAll(".asa-v7-datafigure-plot li").length).toBeGreaterThanOrEqual(3);
        expect(figure.textContent).toContain("Source:");
        expect(figure.textContent).toContain("Method:");
    }
    else if (archetypeId === "technical-blueprint") {
        expect(getComputedStyle(pageRoot).fontFamily.toLowerCase()).toContain("mono");
        expect(Number.parseFloat(getComputedStyle(material).borderTopWidth)).toBeGreaterThanOrEqual(1);
        expect(pageRoot.querySelector(".asa-v7-media-frame")).not.toBeNull();
        expect(pageRoot.querySelector(".asa-v7-dataledger")).not.toBeNull();
        expect(rendered.css).toContain("--asa-blueprint-line");
    }
    else if (archetypeId === "collage-motion") {
        expect(Number.parseFloat(getComputedStyle(material).borderTopLeftRadius)).toBe(0);
        expect(pageRoot.querySelector(".asa-v7-gallery")).not.toBeNull();
        expect(rendered.css).toContain("--asa-collage-paper");
        expect(rendered.css).toContain("asa-collage-pulse");
    }
    else if (archetypeId === "y2k-vaporwave") {
        expect(getComputedStyle(pageRoot).fontFamily.toLowerCase()).toContain("verdana");
        expect(Number.parseFloat(getComputedStyle(material).borderTopWidth)).toBeGreaterThanOrEqual(2);
        expect(pageRoot.querySelector(".asa-v7-ticker")).not.toBeNull();
        expect(rendered.css).toContain("asa-y2k-status");
    }
    else if (archetypeId === "editorial-kinetic") {
        expect(getComputedStyle(pageRoot).fontFamily.toLowerCase()).toContain("georgia");
        expect(Number.parseFloat(getComputedStyle(material).borderTopLeftRadius)).toBe(0);
        expect(pageRoot.querySelector(".asa-v7-mediasection")).not.toBeNull();
        expect(rendered.css).toContain("asa-editorial-pull");
    }
    else if (archetypeId === "living-poster") {
        expect(getComputedStyle(pageRoot.querySelector("h1")).fontFamily.toLowerCase()).toContain("arial narrow");
        expect(Number.parseFloat(getComputedStyle(material).borderTopLeftRadius)).toBe(0);
        expect(pageRoot.querySelector(".asa-v7-mediasection")).not.toBeNull();
        expect(pageRoot.querySelector(".asa-v7-gallery")).not.toBeNull();
        expect(rendered.css).toContain("asa-poster-focus");
    }
    else if (archetypeId === "fantasy-mythic") {
        expect(getComputedStyle(pageRoot).fontFamily.toLowerCase()).toContain("georgia");
        expect(pageRoot.querySelector(".asa-v7-mediasection")).not.toBeNull();
        expect(Number.parseFloat(getComputedStyle(pageRoot.querySelector(".asa-v7-media-frame")).borderTopWidth)).toBeGreaterThanOrEqual(3);
        expect(rendered.css).toContain("--asa-mythic-gold");
        expect(rendered.css).toContain("asa-mythic-breathe");
    }
    else if (archetypeId === "neubrutalism-pop") {
        expect(getComputedStyle(pageRoot.querySelector("h1")).fontFamily.toLowerCase()).toContain("arial black");
        expect(Number.parseFloat(getComputedStyle(material).borderTopWidth)).toBeGreaterThanOrEqual(3);
        expect(getComputedStyle(material).boxShadow).not.toBe("none");
        expect(rendered.css).toContain("--asa-pop-keyline");
    }
    else if (archetypeId === "newsprint-broadsheet") {
        expect(Number.parseFloat(getComputedStyle(material).borderTopLeftRadius)).toBe(0);
        expect(pageRoot.querySelector(".asa-v7-media-frame, .asa-v7-gallery")).not.toBeNull();
        expect(getComputedStyle(pageRoot.querySelector("h1")).fontFamily.toLowerCase()).not.toContain("unifraktur");
        expect(rendered.css).toContain("--asa-news-rule");
        const article = pageRoot.querySelector(".asa-v7-article-sections");
        if (article)
            expect(getComputedStyle(article).columnCount).toBe(name === "wide" ? "3" : "1");
    }
    else if (archetypeId === "terminal-interactive") {
        expect(Number.parseFloat(getComputedStyle(material).borderTopLeftRadius)).toBe(0);
        expect(getComputedStyle(pageRoot).fontFamily.toLowerCase()).toContain("mono");
        expect(pageRoot.dataset.asaTerminalKeyboard).toBe("true");
        expect(rendered.css).toContain("--asa-terminal-line");
        expect(pageRoot.querySelector(".asa-v7-dataledger, .asa-v7-gallery")).not.toBeNull();
    }
    else if (archetypeId === "webgl-experience" || archetypeId === "generative-procedural" || archetypeId === "dimensional-chrome") {
        const scene = pageRoot.querySelector(".asa-v7-scenefield");
        expect(scene).toBeDefined();
        expect(scene.dataset.asaSceneReady).toBe("true");
        const canvas = scene.querySelector(".asa-v7-scene-canvas");
        expect(canvas).toBeDefined();
        expect(canvas.getAttribute("role")).toBe("presentation");
        expect(scene.querySelectorAll(".asa-v7-scene-chapters li").length).toBe(3);
        // The seed is provenance, not copy: reachable on the figure, absent from every visible string.
        // And the scene is a fixed exhibit — no regenerate affordance may reach the page surface,
        // because a control that redraws the field is the system describing itself.
        expect(scene.querySelector("[data-asa-scene-regenerate]")).toBeNull();
        expect(scene.querySelector("button")).toBeNull();
        expect(scene.dataset.asaSceneSeed).toMatch(/^ASA-/);
        expect(scene.dataset.asaSceneRenderedSeed).toMatch(/^ASA-/);
        expect(scene.textContent ?? "").not.toContain("ASA-");
        if (archetypeId === "dimensional-chrome") {
            const expectedVariant = registerId === "mercury-atelier" || registerId === "chrome-foundry" ? "liquid-chrome" : "depth-planes";
            expect(scene.dataset.asaSceneVariant).toBe(expectedVariant);
            if (expectedVariant === "depth-planes") {
                expect(getComputedStyle(canvas).transform).not.toBe("none");
            }
        }
        expect(rendered.body).not.toContain("three.min.js");
        const sceneHeading = scene.querySelector(".asa-v7-scene-caption h2");
        const walker = document.createTreeWalker(sceneHeading, NodeFilter.SHOW_TEXT);
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
            const value = node.textContent ?? "";
            for (const match of value.matchAll(/[\p{L}\p{N}]{4,}/gu)) {
                const range = document.createRange();
                range.setStart(node, match.index);
                range.setEnd(node, match.index + match[0].length);
                expect(range.getClientRects().length, `${registerId}/${pageKind}/${name} fragments ${match[0]}`).toBe(1);
            }
        }
        if (registerId === "plotter-classical") {
            const galleryItems = pageRoot.querySelector(".asa-v7-gallery.is-strip .asa-v7-gallery-items");
            expect(galleryItems.children.length).toBe(2);
            expect(galleryItems.scrollWidth, `${pageKind}/${name} hides horizontal Plotter gallery content`).toBeLessThanOrEqual(galleryItems.clientWidth + 1);
            const galleryBounds = galleryItems.getBoundingClientRect();
            for (const item of galleryItems.querySelectorAll(":scope > .asa-v7-mediasection")) {
                const bounds = item.getBoundingClientRect();
                expect(bounds.left).toBeGreaterThanOrEqual(galleryBounds.left - 1);
                expect(bounds.right).toBeLessThanOrEqual(galleryBounds.right + 1);
            }
        }
    }
    else if (archetypeId === "liquid-text") {
        const flow = pageRoot.querySelector(".asa-v7-flowfield");
        expect(flow).toBeDefined();
        expect(flow.dataset.asaFlowInstalled).toBe("true");
        expect(flow.querySelector(".asa-v7-flow-copy")?.tagName).toBe("P");
        expect(flow.querySelectorAll(".asa-v7-flow-copy span").length).toBe(0);
        expect(flow.textContent).toContain("reading order");
        const state = flow.dataset.asaFlowState;
        flow.querySelector("[data-asa-flow-toggle]").click();
        expect(flow.dataset.asaFlowState).not.toBe(state);
        if (name === "wide")
            expect(getComputedStyle(flow.querySelector(".asa-v7-flow-shape")).shapeOutside).not.toBe("none");
        if (registerId === "incunabula") {
            const list = pageRoot.querySelector(".asa-v7-feature-list, .asa-v7-story-list");
            expect(getComputedStyle(list).display).toBe("block");
            expect(getComputedStyle(list).borderTopStyle).toBe("double");
            expect(Number.parseFloat(getComputedStyle(list).borderTopWidth)).toBeGreaterThanOrEqual(3);
            const article = pageRoot.querySelector(".asa-v7-articlebody");
            if (article)
                expect(getComputedStyle(article).borderLeftStyle).toBe("double");
        }
        if (registerId === "concrete-poetry") {
            const supportHeading = pageRoot.querySelector(".asa-v7-feature-list h3, .asa-v7-story-list h3");
            expect(getComputedStyle(supportHeading).textDecorationLine).toBe("none");
            expect(Number.parseFloat(getComputedStyle(supportHeading).borderTopWidth)).toBe(0);
            if (pageKind === "editorial" && name === "wide") {
                const heading = flow.querySelector("h2");
                const textNode = heading.firstChild;
                const value = textNode.textContent ?? "";
                const secondWord = value.indexOf(" ") + 1;
                expect(secondWord).toBeGreaterThan(1);
                const initial = document.createRange();
                initial.setStart(textNode, 0);
                initial.setEnd(textNode, 1);
                const continuation = document.createRange();
                continuation.setStart(textNode, secondWord);
                continuation.setEnd(textNode, Math.min(secondWord + 2, value.length));
                expect(Math.abs(initial.getBoundingClientRect().top - continuation.getBoundingClientRect().top), value).toBeLessThan(4);
            }
        }
    }
    else if (archetypeId === "glitch-broken") {
        const signal = pageRoot.querySelector(".asa-v7-signalframe");
        expect(signal).toBeDefined();
        expect(signal.dataset.asaSignalInstalled).toBe("true");
        expect(signal.querySelectorAll(".asa-v7-signal-fragments li").length).toBeGreaterThanOrEqual(2);
        const message = signal.querySelector(".asa-v7-signal-message");
        const before = message.textContent;
        signal.querySelector("[data-asa-signal-reset]").click();
        expect(signal.dataset.asaSignalState).toBe("fractured");
        expect(message.textContent).toBe(before);
        if (registerId === "analog-decay") {
            const support = pageRoot.querySelector(".asa-v7-feature-list > li, .asa-v7-story-list > li");
            expect(getComputedStyle(support).backgroundImage).not.toBe("none");
            const article = pageRoot.querySelector(".asa-v7-article-sections");
            if (article)
                expect(Number.parseFloat(getComputedStyle(article).borderLeftWidth)).toBeGreaterThanOrEqual(6);
        }
        if (registerId === "fashion-broken") {
            const signalBounds = signal.getBoundingClientRect();
            const redBar = signal.querySelector(".asa-v7-signal-ornament i:nth-child(3)").getBoundingClientRect();
            expect(redBar.left).toBeGreaterThanOrEqual(signalBounds.left - 1);
            expect(redBar.right).toBeLessThanOrEqual(signalBounds.right + 1);
            const fragments = signal.querySelector(".asa-v7-signal-fragments");
            expect(fragments.scrollWidth, `${pageKind}/${name} clips the Fashion Broken signal table`).toBeLessThanOrEqual(fragments.clientWidth + 1);
            const support = pageRoot.querySelector(".asa-v7-feature-list > li, .asa-v7-story-list > li");
            const supportHeading = support.querySelector("h3");
            expect(getComputedStyle(support).backgroundColor).toBe("rgb(10, 10, 10)");
            expect(getComputedStyle(supportHeading).color).toBe("rgb(255, 255, 255)");
            const controls = signal.querySelector(".asa-v7-signal-controls");
            expect(getComputedStyle(controls).backgroundColor).toBe("rgb(255, 255, 255)");
            expect(getComputedStyle(controls).color).toBe("rgb(17, 17, 17)");
        }
    }
    else if (archetypeId === "diorama-aquarium") {
        const stage = pageRoot.querySelector(".asa-v7-dioramastage");
        expect(stage).toBeDefined();
        expect(stage.dataset.asaDioramaInstalled).toBe("true");
        expect(stage.querySelectorAll(".asa-v7-diorama-plane").length).toBeGreaterThanOrEqual(3);
        expect(stage.querySelector(".asa-v7-diorama-specimen strong")?.textContent?.length).toBeGreaterThan(2);
        expect(stage.querySelector(".asa-v7-diorama-specimen em")?.textContent).toMatch(/\w+\s+\w+/);
        expect(stage.querySelectorAll(".asa-v7-diorama-depths li").length).toBeGreaterThanOrEqual(3);
        const state = stage.dataset.asaDioramaState;
        stage.querySelector("[data-asa-diorama-tap]").click();
        expect(stage.dataset.asaDioramaState).not.toBe(state);
        expect(stage.scrollWidth, `${registerId}/${pageKind}/${name} clips the habitat`).toBeLessThanOrEqual(stage.clientWidth + 1);
        if (name === "wide" && pageKind === "editorial") {
            const stories = [...pageRoot.querySelectorAll(".asa-v7-story-list > li")];
            expect(stories).toHaveLength(3);
            expect(new Set(stories.map((story) => Math.round(story.getBoundingClientRect().top))).size).toBe(1);
        }
        if (registerId === "museum-habitat" && pageKind === "marketing" && name === "wide") {
            for (const card of pageRoot.querySelectorAll(".asa-v7-feature-list > li")) {
                const body = card.querySelector("p");
                expect(body.getBoundingClientRect().width).toBeGreaterThan(400);
                expect(body.getBoundingClientRect().width).toBeGreaterThan(card.getBoundingClientRect().width * .35);
            }
        }
        if (registerId === "abyssal-aquarium" && pageKind === "marketing") {
            const cta = pageRoot.querySelector("[data-asa-node=cta_main]");
            const button = cta.querySelector(".asa-v7-button");
            expect(getComputedStyle(button).backgroundColor).not.toBe(getComputedStyle(cta).backgroundColor);
        }
        if (registerId === "toy-diorama") {
            for (const item of pageRoot.querySelectorAll(".asa-v7-footer-groups li")) {
                const group = item.closest(".asa-v7-footer-groups");
                expect(item.getBoundingClientRect().width).toBeLessThan(group.getBoundingClientRect().width * .75);
            }
            const ticker = pageRoot.querySelector(".asa-v7-ticker");
            const tickerBounds = ticker.getBoundingClientRect();
            const visibleTickerCopy = ticker.querySelector(getComputedStyle(ticker.querySelector(".asa-v7-ticker-track")).display === "none"
                ? ".asa-v7-ticker-static > li"
                : ".asa-v7-ticker-track > span");
            const copyBounds = visibleTickerCopy.getBoundingClientRect();
            expect(copyBounds.top, `${pageKind}/${name} ticker copy is occluded above`).toBeGreaterThanOrEqual(tickerBounds.top + 2);
            expect(copyBounds.bottom, `${pageKind}/${name} ticker copy is occluded below`).toBeLessThanOrEqual(tickerBounds.bottom - 2);
        }
        if (registerId === "victorian-terrarium" || registerId === "toy-diorama") {
            const placeholders = [...pageRoot.querySelectorAll(".asa-v7-gallery .asa-v7-media-placeholder")];
            expect(placeholders.length).toBeGreaterThanOrEqual(2);
            const firstPlaceholder = placeholders[0];
            const secondPlaceholder = placeholders[1];
            expect(getComputedStyle(firstPlaceholder).backgroundImage).not.toBe(getComputedStyle(secondPlaceholder).backgroundImage);
            for (const placeholder of placeholders) {
                expect(getComputedStyle(placeholder, "::before").content).not.toBe("none");
                expect(getComputedStyle(placeholder, "::after").content).not.toBe("none");
            }
        }
        const galleryCaptions = [...pageRoot.querySelectorAll(".asa-v7-gallery .asa-v7-media-caption")].map((caption) => caption.textContent?.trim());
        if (galleryCaptions.length > 1)
            expect(new Set(galleryCaptions).size).toBe(galleryCaptions.length);
    }
    else if (archetypeId === "steampunk") {
        const panel = pageRoot.querySelector(".asa-v7-instrumentpanel");
        expect(panel).toBeDefined();
        expect(panel.dataset.asaInstrumentInstalled).toBe("true");
        const gauges = panel.querySelectorAll(".asa-v7-instrument-gauge");
        expect(gauges.length).toBeGreaterThanOrEqual(2);
        for (const gauge of gauges) {
            expect(gauge.querySelector("dt")?.textContent?.length).toBeGreaterThan(2);
            expect(gauge.querySelector("dd strong")?.textContent?.length).toBeGreaterThan(0);
        }
        expect(panel.querySelectorAll(".asa-v7-instrument-mechanism li").length).toBeGreaterThanOrEqual(2);
        panel.querySelector("[data-asa-instrument-toggle]").click();
        expect(panel.dataset.asaInstrumentState).toBe("engaged");
        expect(panel.scrollWidth, `${registerId}/${pageKind}/${name} clips the apparatus`).toBeLessThanOrEqual(panel.clientWidth + 1);
        if (name === "narrow") {
            const mechanisms = [...panel.querySelectorAll(".asa-v7-instrument-mechanism li")];
            expect(new Set(mechanisms.map((item) => Math.round(item.getBoundingClientRect().left))).size).toBe(1);
        }
        if (registerId === "engine-room-brute") {
            expect(getComputedStyle(panel).borderTopStyle).toBe("solid");
            for (const gauge of gauges) {
                const gaugeBounds = gauge.getBoundingClientRect();
                const labelBounds = gauge.querySelector("dt").getBoundingClientRect();
                expect(labelBounds.left).toBeGreaterThanOrEqual(gaugeBounds.left + 5);
                expect(labelBounds.right).toBeLessThanOrEqual(gaugeBounds.right - 5);
            }
            if (pageKind === "marketing") {
                const cta = pageRoot.querySelector("[data-asa-node=cta_main]");
                const button = cta.querySelector(".asa-v7-button");
                expect(getComputedStyle(button).backgroundColor).not.toBe(getComputedStyle(cta).backgroundColor);
            }
        }
        if (name === "wide" && pageKind === "editorial") {
            const stories = [...pageRoot.querySelectorAll(".asa-v7-story-list > li")];
            expect(stories).toHaveLength(3);
            expect(new Set(stories.map((story) => Math.round(story.getBoundingClientRect().top))).size).toBe(1);
        }
        if (registerId === "aetheric-weird") {
            expect(panel.textContent).toContain(pageKind === "editorial" ? "Archive flux" : "Signal flux");
        }
        const galleryCaptions = [...pageRoot.querySelectorAll(".asa-v7-gallery .asa-v7-media-caption")].map((caption) => caption.textContent?.trim());
        if (galleryCaptions.length > 1)
            expect(new Set(galleryCaptions).size).toBe(galleryCaptions.length);
    }
    else {
        const radius = Number.parseFloat(getComputedStyle(material).borderTopLeftRadius);
        if (registerId === "verdigris-industrial" || registerId === "workshop-almanac")
            expect(radius).toBe(0);
        else
            expect(radius).toBeGreaterThan(8);
        expect(pageRoot.querySelector(".asa-v7-media-frame, .asa-v7-gallery")).not.toBeNull();
        expect(rendered.css).toContain("--asa-solar-brass");
    }
    if (["technical-blueprint", "solarpunk", "collage-motion", "y2k-vaporwave", "editorial-kinetic", "living-poster", "fantasy-mythic", "neubrutalism-pop", "newsprint-broadsheet", "terminal-interactive", "webgl-experience", "generative-procedural", "liquid-text", "glitch-broken", "diorama-aquarium", "steampunk", "dimensional-chrome"].includes(archetypeId)) {
        const folio = pageRoot.querySelector(".asa-v7-editorial-folio");
        if (folio) {
            const strong = folio.querySelector("strong");
            const issue = folio.querySelector("span");
            const geometry = {
                display: getComputedStyle(folio).display,
                columns: getComputedStyle(folio).gridTemplateColumns,
                folio: folio.getBoundingClientRect().toJSON(),
                strong: strong.getBoundingClientRect().toJSON(),
                issue: issue.getBoundingClientRect().toJSON(),
            };
            expect(rectanglesOverlap(strong.getBoundingClientRect(), issue.getBoundingClientRect()), JSON.stringify(geometry)).toBe(false);
        }
        if (registerId === "data-essay-motion" && pageKind === "editorial" && name !== "narrow") {
            for (const meta of pageRoot.querySelectorAll(".asa-v7-story-meta")) {
                expect(Number.parseFloat(getComputedStyle(meta).columnGap)).toBeGreaterThanOrEqual(16);
            }
        }
        expect(inspectV7GlyphBounds().findings).toEqual([]);
        expect(inspectV7LayoutAlignment().findings).toEqual([]);
    }
    expect(rendered.css).toContain("@media(prefers-reduced-motion:reduce)");
});
test("Terminal Interactive exposes ordered keyboard navigation and Enter activation", async () => {
    await page.viewport(1024, 900);
    const compiled = compiledRegisterFixture("terminal-interactive", "mainframe-green", "marketing");
    const rendered = renderHydratableV7Page(compiled, designSystem("terminal-interactive"));
    const hydrationRoot = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const pageRoot = hydrationRoot.querySelector(".asa-v7-page");
    pageRoot.focus();
    pageRoot.dispatchEvent(new KeyboardEvent("keydown", { key: "j", bubbles: true }));
    const selected = document.activeElement;
    expect(selected).not.toBe(pageRoot);
    expect(selected.classList.contains("asa-v7-terminal-active")).toBe(true);
    let activations = 0;
    selected.addEventListener("click", (event) => { event.preventDefault(); activations += 1; });
    selected.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true }));
    expect(activations).toBe(1);
    selected.dispatchEvent(new KeyboardEvent("keydown", { key: "k", bubbles: true }));
    expect(document.activeElement).not.toBe(selected);
});
test.each([
    ["newsprint-broadsheet", "tabloid-1977", "media_register"],
    ["newsprint-broadsheet", "contemporary-zine", "gallery_register"],
    ["terminal-interactive", "amber-workstation", "telemetry_register"],
    ["terminal-interactive", "ansi-bbs", "telemetry_register"],
].flatMap(([archetypeId, registerId, supportNodeId]) => ["marketing", "editorial"].flatMap((pageKind) => [{ name: "narrow", width: 390, height: 844 }, { name: "medium", width: 768, height: 900 }]
    .map((viewport) => ({ archetypeId, registerId, supportNodeId, pageKind, ...viewport })))))("$registerId $pageKind opens with its proposition before supporting furniture at $name", async ({ archetypeId, registerId, supportNodeId, pageKind, width, height }) => {
    await page.viewport(width, height);
    const compiled = compiledRegisterFixture(archetypeId, registerId, pageKind);
    const rendered = renderHydratableV7Page(compiled, designSystem(archetypeId));
    const hydrationRoot = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const pageRoot = hydrationRoot.querySelector(".asa-v7-page");
    const leadId = pageKind === "marketing" ? "hero_main" : "masthead_main";
    const sourceOrder = [...pageRoot.querySelectorAll(":scope > [data-asa-node]")]
        .map((node) => node.dataset.asaNode);
    expect(sourceOrder.indexOf(leadId)).toBeLessThan(sourceOrder.indexOf(supportNodeId));
    const lead = pageRoot.querySelector(`[data-asa-node=${leadId}]`);
    const support = pageRoot.querySelector(`[data-asa-node=${supportNodeId}]`);
    expect(lead.getBoundingClientRect().top).toBeLessThan(support.getBoundingClientRect().top);
    expect(inspectV7GlyphBounds().findings).toEqual([]);
    expect(inspectV7LayoutAlignment().findings).toEqual([]);
});
test("terminal refusal exposes legible solid actions instead of unlabeled black bars", async () => {
    await page.viewport(390, 844);
    const compiled = compiledRegisterFixture("terminal-interactive", "terminal-refusal", "marketing");
    const rendered = renderHydratableV7Page(compiled, designSystem("terminal-interactive"));
    const hydrationRoot = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const actions = [...hydrationRoot.querySelectorAll(".asa-v7-button.is-solid")];
    expect(actions.length).toBeGreaterThanOrEqual(2);
    for (const action of actions) {
        const style = getComputedStyle(action);
        expect(action.textContent?.trim()).not.toBe("");
        expect(style.color).not.toBe(style.backgroundColor);
    }
    expect(inspectV7GlyphBounds().findings).toEqual([]);
});
test.each(["marketing", "editorial"])("riso-zine %s keeps narrow captions below offset media frames", async (pageKind) => {
    await page.viewport(390, 844);
    const compiled = compiledRegisterFixture("editorial-kinetic", "riso-zine", pageKind);
    const rendered = renderHydratableV7Page(compiled, designSystem("editorial-kinetic"));
    const hydrationRoot = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const figures = [...hydrationRoot.querySelectorAll(".asa-v7-mediasection")];
    expect(figures.length).toBeGreaterThanOrEqual(3);
    for (const figure of figures) {
        const frame = figure.querySelector(":scope > .asa-v7-media-frame");
        const caption = figure.querySelector(":scope > figcaption");
        if (!frame || !caption)
            continue;
        const frameBounds = frame.getBoundingClientRect();
        const captionBounds = caption.getBoundingClientRect();
        expect(captionBounds.top, figure.dataset.asaNode).toBeGreaterThanOrEqual(frameBounds.bottom + 10);
        expect(captionBounds.bottom, figure.dataset.asaNode).toBeLessThanOrEqual(figure.getBoundingClientRect().bottom + 1);
    }
});
test.each(["candy-shop-maximal", "riso-print-restrained", "toybox-rounded"].flatMap((registerId) => ["marketing", "editorial"].map((pageKind) => ({ registerId, pageKind }))))("$registerId $pageKind reserves narrow caption space below hard media shadows", async ({ registerId, pageKind }) => {
    await page.viewport(390, 844);
    const compiled = compiledRegisterFixture("neubrutalism-pop", registerId, pageKind);
    const rendered = renderHydratableV7Page(compiled, designSystem("neubrutalism-pop"));
    const hydrationRoot = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const figures = [...hydrationRoot.querySelectorAll(".asa-v7-mediasection")];
    expect(figures.length).toBeGreaterThanOrEqual(1);
    for (const figure of figures) {
        const frame = figure.querySelector(":scope > .asa-v7-media-frame");
        const caption = figure.querySelector(":scope > figcaption");
        if (!frame || !caption)
            continue;
        const frameBounds = frame.getBoundingClientRect();
        const captionBounds = caption.getBoundingClientRect();
        expect(captionBounds.top, `${registerId}/${figure.dataset.asaNode}`).toBeGreaterThanOrEqual(frameBounds.bottom + 12);
        expect(captionBounds.bottom, `${registerId}/${figure.dataset.asaNode}`).toBeLessThanOrEqual(figure.getBoundingClientRect().bottom + 1);
    }
});
test.each([
    { registerId: "illuminated-manuscript", marker: "--asa-illumination-frame", pseudo: true },
    { registerId: "ink-cavern", marker: "--asa-cavern-depth", pseudo: false },
    { registerId: "heroic-cartography", marker: "--asa-map-contour", pseudo: false },
])("$registerId exposes a structural fantasy signature", async ({ registerId, marker, pseudo }) => {
    await page.viewport(1440, 1000);
    const compiled = compiledRegisterFixture("fantasy-mythic", registerId, "editorial");
    const rendered = renderHydratableV7Page(compiled, designSystem("fantasy-mythic"));
    const hydrationRoot = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const pageRoot = hydrationRoot.querySelector(".asa-v7-page");
    const media = pageRoot.querySelector(".asa-v7-media-placeholder");
    expect(getComputedStyle(pageRoot).getPropertyValue(marker).trim()).not.toBe("");
    expect(getComputedStyle(pageRoot).backgroundImage).not.toBe("none");
    expect(getComputedStyle(media).backgroundImage).not.toBe("none");
    if (pseudo)
        expect(getComputedStyle(pageRoot.querySelector(".asa-v7-editorialmasthead"), "::before").content).not.toBe("none");
    expect(inspectV7GlyphBounds().findings).toEqual([]);
});
test.each(["marketing", "editorial"].flatMap((pageKind) => [
    { archetypeId: "fantasy-mythic", registerId: "ink-cavern", pageKind, left: "media_register", right: pageKind === "marketing" ? "hero_main" : "masthead_main" },
    { archetypeId: "fantasy-mythic", registerId: "heroic-cartography", pageKind, left: pageKind === "marketing" ? "ledger_register" : "stories_main", right: "media_register" },
    { archetypeId: "neubrutalism-pop", registerId: "candy-shop-maximal", pageKind, left: "gallery_register", right: pageKind === "marketing" ? "hero_main" : "masthead_main" },
    { archetypeId: "neubrutalism-pop", registerId: "riso-print-restrained", pageKind, left: pageKind === "marketing" ? "hero_main" : "masthead_main", right: pageKind === "marketing" ? "features_main" : "stories_main" },
    { archetypeId: "neubrutalism-pop", registerId: "corporate-punk", pageKind, left: "ledger_register", right: pageKind === "marketing" ? "hero_main" : "masthead_main" },
    { archetypeId: "neubrutalism-pop", registerId: "toybox-rounded", pageKind, left: "gallery_register", right: pageKind === "marketing" ? "hero_main" : "masthead_main" },
]))("$registerId $pageKind projects its committed wide topology", async ({ archetypeId, registerId, pageKind, left, right }) => {
    await page.viewport(1440, 1000);
    const compiled = compiledRegisterFixture(archetypeId, registerId, pageKind);
    const rendered = renderHydratableV7Page(compiled, designSystem(archetypeId));
    const hydrationRoot = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const leftBounds = hydrationRoot.querySelector(`[data-asa-node="${left}"]`).getBoundingClientRect();
    const rightBounds = hydrationRoot.querySelector(`[data-asa-node="${right}"]`).getBoundingClientRect();
    const sharedVerticalMeasure = Math.min(leftBounds.bottom, rightBounds.bottom) - Math.max(leftBounds.top, rightBounds.top);
    expect(sharedVerticalMeasure, `${registerId}/${pageKind} must visibly share a composition row`).toBeGreaterThan(24);
    expect(leftBounds.right <= rightBounds.left + 1 || rightBounds.right <= leftBounds.left + 1, `${registerId}/${pageKind} committed panels must occupy separate columns`).toBe(true);
});
test.each(["marketing", "editorial"])("riso-print-restrained %s is a governed two-sheet proof composition at wide", async (pageKind) => {
    await page.viewport(1440, 1000);
    const compiled = compiledRegisterFixture("neubrutalism-pop", "riso-print-restrained", pageKind);
    const rendered = renderHydratableV7Page(compiled, designSystem("neubrutalism-pop"));
    const hydrationRoot = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const pageRoot = hydrationRoot.querySelector(".asa-v7-page");
    const ticker = pageRoot.querySelector("[data-asa-node=ticker_register]");
    const left = pageRoot.querySelector(pageKind === "marketing" ? "[data-asa-node=media_register]" : "[data-asa-node=media_register]");
    const right = pageRoot.querySelector(pageKind === "marketing" ? "[data-asa-node=cta_main]" : "[data-asa-node=stories_main]");
    const leftBounds = left.getBoundingClientRect();
    const rightBounds = right.getBoundingClientRect();
    expect(ticker.getBoundingClientRect().width).toBeGreaterThanOrEqual(1438);
    expect(leftBounds.right).toBeLessThanOrEqual(rightBounds.left + 1);
    expect(Math.min(leftBounds.bottom, rightBounds.bottom) - Math.max(leftBounds.top, rightBounds.top)).toBeGreaterThan(24);
    expect(getComputedStyle(pageRoot.querySelector(pageKind === "marketing" ? ".asa-v7-feature-list" : ".asa-v7-story-list")).display).toBe("block");
    if (pageKind === "editorial") {
        const intro = pageRoot.querySelector(".asa-v7-story-index-intro");
        const heading = intro.querySelector("h2");
        const summary = intro.querySelector("p");
        expect(getComputedStyle(intro).gridTemplateColumns.split(" ")).toHaveLength(1);
        expect(summary.getBoundingClientRect().top).toBeGreaterThanOrEqual(heading.getBoundingClientRect().bottom + 8);
    }
    expect(inspectV7GlyphBounds().findings).toEqual([]);
});
test("illuminated manuscript editorial narrow keeps the folio clear of the corner illumination", async () => {
    await page.viewport(390, 844);
    const compiled = compiledRegisterFixture("fantasy-mythic", "illuminated-manuscript", "editorial");
    const rendered = renderHydratableV7Page(compiled, designSystem("fantasy-mythic"));
    const hydrationRoot = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const masthead = hydrationRoot.querySelector("[data-asa-node=masthead_main]");
    expect(getComputedStyle(masthead, "::before").display).toBe("none");
    expect(inspectV7GlyphBounds().findings).toEqual([]);
});
test("corporate punk editorial wide gives proof metadata a stable non-colliding column", async () => {
    await page.viewport(1440, 1000);
    const compiled = compiledRegisterFixture("neubrutalism-pop", "corporate-punk", "editorial");
    const rendered = renderHydratableV7Page(compiled, designSystem("neubrutalism-pop"));
    const hydrationRoot = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    for (const meta of hydrationRoot.querySelectorAll(".asa-v7-story-meta")) {
        const spans = [...meta.querySelectorAll("span")];
        expect(meta.getBoundingClientRect().width).toBeGreaterThanOrEqual(100);
        expect(getComputedStyle(meta).flexDirection).toBe("column");
        expect(spans[1].getBoundingClientRect().top).toBeGreaterThanOrEqual(spans[0].getBoundingClientRect().bottom);
    }
    expect(inspectV7GlyphBounds().findings).toEqual([]);
});
test.each(["marketing", "editorial"])("toybox rounded %s wide gallery exposes every card without horizontal clipping", async (pageKind) => {
    await page.viewport(1440, 1000);
    const compiled = compiledRegisterFixture("neubrutalism-pop", "toybox-rounded", pageKind);
    const rendered = renderHydratableV7Page(compiled, designSystem("neubrutalism-pop"));
    const hydrationRoot = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const gallery = hydrationRoot.querySelector("[data-asa-node=gallery_register] .asa-v7-gallery-items");
    const galleryBounds = gallery.getBoundingClientRect();
    expect(gallery.scrollWidth).toBeLessThanOrEqual(gallery.clientWidth + 1);
    for (const card of gallery.querySelectorAll(":scope > .asa-v7-mediasection")) {
        const bounds = card.getBoundingClientRect();
        expect(bounds.left).toBeGreaterThanOrEqual(galleryBounds.left - 1);
        expect(bounds.right).toBeLessThanOrEqual(galleryBounds.right + 1);
    }
    expect(inspectV7GlyphBounds().findings).toEqual([]);
});
test.each([
    { name: "narrow", width: 390, height: 844 },
    { name: "medium", width: 768, height: 900 },
])("toybox marketing $name opens with the proposition before supporting gallery cards", async ({ width, height }) => {
    await page.viewport(width, height);
    const compiled = compiledRegisterFixture("neubrutalism-pop", "toybox-rounded", "marketing");
    const rendered = renderHydratableV7Page(compiled, designSystem("neubrutalism-pop"));
    const hydrationRoot = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const pageRoot = hydrationRoot.querySelector(".asa-v7-page");
    const sourceOrder = [...pageRoot.querySelectorAll(":scope > [data-asa-node]")]
        .map((node) => node.dataset.asaNode);
    expect(sourceOrder.indexOf("hero_main")).toBeLessThan(sourceOrder.indexOf("gallery_register"));
    const hero = pageRoot.querySelector("[data-asa-node=hero_main]");
    const gallery = pageRoot.querySelector("[data-asa-node=gallery_register]");
    expect(hero.getBoundingClientRect().top).toBeLessThan(gallery.getBoundingClientRect().top);
    expect(hero.querySelector(".asa-v7-button")).not.toBeNull();
    expect(inspectV7GlyphBounds().findings).toEqual([]);
    expect(inspectV7LayoutAlignment().findings).toEqual([]);
});
test.each(["marketing", "editorial"])("ink cavern production tokens keep generated %s display words intact at wide", async (pageKind) => {
    await page.viewport(1440, 1000);
    const prompt = pageKind === "marketing"
        ? "Create a marketing site for Trace North, an observability platform that helps engineering teams understand distributed systems, compare incidents, and start a technical trial."
        : "Publish an editorial magazine for Common Field with issue contents, durable public-life reports, and a complete lead article.";
    const plan = createFallbackIntentPlan(prompt);
    const register = getArchetypeRegister("fantasy-mythic", "ink-cavern");
    const system = designSystem("fantasy-mythic");
    system.meta = { archetypeId: "fantasy-mythic" };
    system.tokens.typography.displayFamily.family = ["Cinzel Decorative", "Trajan Pro", "serif"];
    system.tokens.typography.bodyFamily.family = ["EB Garamond", "Georgia", "serif"];
    system.tokens.grid.maxWidth.value = 1440;
    system.tokens.grid.gutter.value = 24;
    system.tokens.space.lg.value = 24;
    system.tokens.space.xl.value = 40;
    system.tokens.space["2xl"].value = 64;
    system.layout = {
        stance: "mythic-tableau",
        navModel: "centered",
        paneTopology: "single-column",
        density: "airy",
        sectionOrder: ["vista-hero", "lore-descent", "feature-tableau", "testament", "summons-cta"],
        ctaPlacement: "centered directly beneath the hero cartouche",
        signatureLayout: "A full-bleed painted vista opens into a narrowing centered descent.",
        variantId: "mythic-tableau-default",
    };
    const documentFixture = createPageSeedDocument(plan, { archetypeId: "fantasy-mythic", designSystemId: `ds_smoke_ink-cavern-${pageKind}`, version: 1 }, resolveStyleCommitment(register));
    const compiled = compilePageDocument(documentFixture, { ...(system.layout ? { layoutStructure: system.layout } : {}) });
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, system);
    installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(inspectV7GlyphBounds().findings).toEqual([]);
});
test.each(["candy-shop-maximal", "riso-print-restrained", "corporate-punk", "toybox-rounded"].flatMap((registerId) => ["marketing", "editorial"].map((pageKind) => ({ registerId, pageKind }))))("$registerId production tokens keep generated $pageKind display words intact at wide", async ({ registerId, pageKind }) => {
    await page.viewport(1440, 1000);
    const prompt = pageKind === "marketing"
        ? "Create a marketing site for Trace North, an observability platform that helps engineering teams understand distributed systems, compare incidents, and start a technical trial."
        : "Publish an editorial magazine for Common Field with issue contents, durable public-life reports, and a complete lead article.";
    const plan = createFallbackIntentPlan(prompt);
    const register = getArchetypeRegister("neubrutalism-pop", registerId);
    const system = designSystem("neubrutalism-pop");
    system.tokens.typography.displayFamily.family = ["Archivo Black", "Arial Black", "sans-serif"];
    system.tokens.typography.bodyFamily.family = ["Inter", "Arial", "sans-serif"];
    system.tokens.grid.maxWidth.value = 1200;
    system.tokens.grid.gutter.value = 24;
    system.tokens.space.lg.value = 24;
    system.tokens.space.xl.value = 40;
    system.tokens.space["2xl"].value = 64;
    system.layout = {
        stance: "hard-shadow-cards",
        navModel: "topbar",
        paneTopology: "modular-grid",
        density: "balanced",
        sectionOrder: ["hero", "marquee-strip", "card-grid", "pricing", "cta-banner"],
        ctaPlacement: "a hard-shadow action in the topbar and closing banner",
        signatureLayout: "Hard-bordered cards occupy a modular corkboard grid.",
        variantId: "hard-shadow-default",
    };
    const documentFixture = createPageSeedDocument(plan, { archetypeId: "neubrutalism-pop", designSystemId: `ds_smoke_${registerId}-${pageKind}`, version: 1 }, resolveStyleCommitment(register));
    const compiled = compilePageDocument(documentFixture, { ...(system.layout ? { layoutStructure: system.layout } : {}) });
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, system);
    installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(inspectV7GlyphBounds().findings).toEqual([]);
    if (pageKind === "marketing" && ["riso-print-restrained", "corporate-punk", "toybox-rounded"].includes(registerId)) {
        const button = document.querySelector("[data-asa-node=cta_main] > .asa-v7-button");
        const range = document.createRange();
        range.selectNodeContents(button);
        const textLines = [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0);
        expect(textLines, `${registerId} rail CTA must remain a single legible action`).toHaveLength(1);
    }
});
test.each([
    { name: "narrow", width: 390, height: 844 },
    { name: "wide", width: 1440, height: 1000 },
])("illuminated manuscript CTA keeps every line on one alignment edge at $name", async ({ width, height }) => {
    await page.viewport(width, height);
    const compiled = compiledRegisterFixture("fantasy-mythic", "illuminated-manuscript", "marketing");
    const rendered = renderHydratableV7Page(compiled, designSystem("fantasy-mythic"));
    const hydrationRoot = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const heading = hydrationRoot.querySelector("[data-asa-node=cta_main] h2");
    const copy = hydrationRoot.querySelector("[data-asa-node=cta_main] p");
    expect(getComputedStyle(heading).textAlign).toMatch(/^(start|left)$/);
    const range = document.createRange();
    range.selectNodeContents(heading);
    const lineLefts = [...range.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0).map((rect) => rect.left);
    expect(lineLefts.length).toBeGreaterThan(0);
    expect(Math.max(...lineLefts) - Math.min(...lineLefts)).toBeLessThanOrEqual(2);
    expect(Math.abs(copy.getBoundingClientRect().left - heading.getBoundingClientRect().left)).toBeLessThanOrEqual(2);
    expect(inspectV7GlyphBounds().findings).toEqual([]);
});
test.each([
    { archetypeId: "editorial-kinetic", registerId: "broadsheet-motion", animation: "asa-editorial-pull" },
    { archetypeId: "living-poster", registerId: "bass-modernist", animation: "asa-poster-focus" },
    { archetypeId: "fantasy-mythic", registerId: "ember-gloom", animation: "asa-mythic-breathe" },
])("$archetypeId motion remains enhancement-only", async ({ archetypeId, registerId, animation }) => {
    await page.viewport(1440, 1000);
    const compiled = compiledRegisterFixture(archetypeId, registerId, "marketing");
    const rendered = renderHydratableV7Page(compiled, designSystem(archetypeId));
    const hydrationRoot = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const media = hydrationRoot.querySelector(".asa-v7-media-placeholder");
    const mediaSection = media.closest(".asa-v7-mediasection");
    expect(mediaSection.querySelector("h2, figcaption")?.textContent?.trim().length).toBeGreaterThan(0);
    expect(getComputedStyle(media).animationName).toContain(animation);
    expect(rendered.css).toContain("@media(prefers-reduced-motion:reduce)");
    expect(rendered.css).toMatch(new RegExp(`data-asa-archetype=${archetypeId.replace("-", "\\-")}[^}]*\\.asa-v7-media-placeholder`));
    expect(inspectV7GlyphBounds().findings).toEqual([]);
});
test.each(VIEWPORTS)("punk zine editorial keeps masthead deck and issue metadata on opaque paper at $name", async ({ width, height }) => {
    await page.viewport(width, height);
    const compiled = compiledRegisterFixture("collage-motion", "punk-zine", "editorial");
    const rendered = renderHydratableV7Page(compiled, designSystem("collage-motion"));
    installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const folio = document.querySelector(".asa-v7-editorial-folio");
    const issue = folio.querySelector("span");
    const heading = document.querySelector(".asa-v7-editorialmasthead h1");
    const deck = document.querySelector(".asa-v7-editorial-deck");
    expect(getComputedStyle(folio).backgroundColor).toBe("rgb(239, 234, 219)");
    expect(getComputedStyle(deck).backgroundColor).toBe("rgb(255, 254, 247)");
    if (width > 760 && width <= 980) {
        expect(getComputedStyle(heading).backgroundColor).toBe("rgb(239, 234, 219)");
        const headingRect = heading.getBoundingClientRect();
        const headingRange = document.createRange();
        headingRange.selectNodeContents(heading);
        for (const rect of headingRange.getClientRects()) {
            expect(rect.left).toBeGreaterThanOrEqual(headingRect.left - 1);
            expect(rect.right).toBeLessThanOrEqual(headingRect.right + 1);
            expect(rect.top).toBeGreaterThanOrEqual(headingRect.top - 1);
            expect(rect.bottom).toBeLessThanOrEqual(headingRect.bottom + 1);
        }
    }
    for (const [text, material] of [[issue, folio], [deck, deck]]) {
        const materialRect = material.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(text);
        for (const rect of range.getClientRects()) {
            expect(rect.left).toBeGreaterThanOrEqual(materialRect.left - 1);
            expect(rect.right).toBeLessThanOrEqual(materialRect.right + 1);
            expect(rect.top).toBeGreaterThanOrEqual(materialRect.top - 1);
            expect(rect.bottom).toBeLessThanOrEqual(materialRect.bottom + 1);
        }
    }
    expect(inspectV7GlyphBounds().findings).toEqual([]);
    expect(inspectV7LayoutAlignment().findings).toEqual([]);
});
test("naval survey editorial gives story headings and summaries readable wide tracks", async () => {
    await page.viewport(1440, 1000);
    const compiled = compiledRegisterFixture("technical-blueprint", "naval-survey", "editorial");
    const rendered = renderHydratableV7Page(compiled, designSystem("technical-blueprint"));
    installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const articles = [...document.querySelectorAll(".asa-v7-story-list article")];
    expect(articles).toHaveLength(3);
    for (const article of articles) {
        const heading = article.querySelector("h3");
        const summary = article.querySelector(":scope > p");
        expect(getComputedStyle(article).display).toBe("grid");
        expect(heading.getBoundingClientRect().width).toBeGreaterThanOrEqual(190);
        expect(summary.getBoundingClientRect().width).toBeGreaterThanOrEqual(280);
    }
    expect(inspectV7GlyphBounds().findings).toEqual([]);
    expect(inspectV7LayoutAlignment().findings).toEqual([]);
});
test("solarpunk registers own four distinct living-media systems", async () => {
    await page.viewport(1440, 1000);
    const fingerprints = [];
    for (const registerId of ["cathedral-glass", "ghibli-pastoral", "workshop-almanac", "verdigris-industrial"]) {
        const compiled = compiledRegisterFixture("solarpunk", registerId, "marketing");
        const rendered = renderHydratableV7Page(compiled, designSystem("solarpunk"));
        installRenderedBody(rendered.body, rendered.css);
        expect(hydrateV7PageFromDocument().ok).toBe(true);
        await new Promise((resolve) => requestAnimationFrame(resolve));
        const placeholder = document.querySelector(".asa-v7-media-placeholder");
        const featureGrid = document.querySelector(".asa-v7-featuregrid");
        fingerprints.push([
            getComputedStyle(placeholder).backgroundImage,
            getComputedStyle(featureGrid).display,
            getComputedStyle(featureGrid).backgroundImage,
        ].join("|"));
    }
    expect(new Set(fingerprints).size).toBe(4);
});
test.each(VIEWPORTS)("brutalist marketing page matches the $name viewport baseline", async ({ name, width, height }) => {
    await page.viewport(width, height);
    const documentFixture = marketingFixture("brutalist-maximalist");
    documentFixture.nodes[1].props.headline = "GOVERNED SYSTEMS REMAIN LEGIBLE ACROSS EVERY CONTAINER.";
    const navigation = documentFixture.nodes[0].props.links;
    navigation[0].label = "System architecture";
    navigation[1].label = "Verification evidence";
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const ds = designSystem("brutalist-maximalist");
    const host = document.createElement("main");
    host.dataset.testid = "v7-viewport-root";
    host.innerHTML = renderHydratableV7Page(compiled.page, ds).body;
    document.body.append(host);
    const style = document.createElement("style");
    style.dataset.asaV7Test = "true";
    style.textContent = renderV7Css(ds);
    document.head.append(style);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const pageRoot = host.querySelector(".asa-v7-page");
    expect(pageRoot).not.toBeNull();
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width + 1);
    await userEvent.hover(page.getByTestId("v7-viewport-root"));
    await expect.element(page.getByTestId("v7-viewport-root")).toMatchScreenshot(`v7-brutalist-${name}`, {
        comparatorName: "pixelmatch",
        comparatorOptions: { allowedMismatchedPixelRatio: 0.005 },
    });
});
test.each(VIEWPORTS)("swiss editorial page passes the $name responsive smoke", async ({ name, width, height }) => {
    await page.viewport(width, height);
    const documentFixture = editorialFixture("swiss-modernist");
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const ds = designSystem("swiss-modernist");
    const host = document.createElement("main");
    host.dataset.testid = "v7-editorial-root";
    const rendered = renderHydratableV7Page(compiled.page, ds);
    host.innerHTML = rendered.body;
    document.body.append(host);
    const style = document.createElement("style");
    style.dataset.asaV7Test = "true";
    style.textContent = rendered.css;
    document.head.append(style);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const pageRoot = host.querySelector('.asa-v7-page[data-asa-kind="editorial"]');
    expect(pageRoot).not.toBeNull();
    expect(pageRoot?.querySelectorAll("h1").length).toBe(1);
    expect(pageRoot?.querySelectorAll(".asa-v7-story-list article").length).toBe(4);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(width + 1);
    await expect.element(page.getByTestId("v7-editorial-root")).toMatchScreenshot(`v7-editorial-swiss-${name}`, {
        comparatorName: "pixelmatch",
        comparatorOptions: { allowedMismatchedPixelRatio: 0.005 },
    });
});
test("foreground and background media preserve semantic, focal, and scrim contracts in Chromium", async () => {
    await page.viewport(768, 900);
    const documentFixture = marketingFixture("swiss-modernist");
    const hero = documentFixture.nodes.find((node) => node.component === "Hero");
    hero.bindings = { assets: { background: {
                assetId: "asset_browser_background",
                presentation: { fit: "cover", focalPoint: { x: 64, y: 38 }, scrim: "strong", blendMode: "multiply" },
            } } };
    documentFixture.nodes.splice(2, 0, {
        id: "image_browser_evidence",
        component: "Image",
        componentVersion: 1,
        variant: "portrait",
        props: { caption: "Field evidence", credit: "ASA browser fixture" },
        bindings: { assets: { media: {
                    assetId: "asset_browser_foreground",
                    alt: "Abstract foreground evidence",
                    presentation: { fit: "contain", focalPoint: { x: 50, y: 24 }, loading: "lazy" },
                } } },
    });
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const assets = [
        { id: "asset_browser_background", kind: "image", src: "/asa-v7-archive.svg", width: 1600, height: 720, lifecycle: "ready", semantics: { visualMode: "photographic", role: "hero" } },
        { id: "asset_browser_foreground", kind: "image", src: "/asa-v7-archive.svg", width: 1600, height: 720, lifecycle: "ready", semantics: { visualMode: "photographic", role: "evidence" } },
    ];
    const rendered = renderHydratableV7Page(compiled.page, designSystem("swiss-modernist"), assets);
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const background = root.querySelector(".asa-v7-hero>.asa-v7-background-media");
    const backgroundImage = background.querySelector("img");
    const foreground = root.querySelector(".asa-v7-image .asa-v7-bound-media");
    expect(root.querySelector(".asa-v7-page")?.dataset.asaMediaTreatment).toBe("geometric");
    expect(background.getAttribute("aria-hidden")).toBe("true");
    expect(background.dataset.asaScrim).toBe("strong");
    expect(background.dataset.asaMediaState).toBe("ready");
    expect(getComputedStyle(backgroundImage).objectPosition).toBe("64% 38%");
    expect(foreground.alt).toBe("Abstract foreground evidence");
    expect(foreground.loading).toBe("lazy");
    expect(getComputedStyle(foreground).objectFit).toBe("contain");
    expect(getComputedStyle(foreground).objectPosition).toBe("50% 24%");
    expect(getComputedStyle(foreground).filter).toContain("saturate(0.72)");
    expect(rendered.css).toContain(".asa-v7-background-media video{display:none!important}");
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(769);
});
test("media-bearing register layouts keep hero copy and top-level image captions out of collision", async () => {
    const mediaSource = "/asa-v7-archive.svg";
    await page.viewport(390, 844);
    const decoDocument = registerFixtureDocument("art-deco-luxe", "gatsby-maximal", "marketing");
    const decoHero = decoDocument.nodes.find((node) => node.component === "Hero");
    decoHero.bindings = { assets: { media: { assetId: "asset_deco_hero", alt: "Ornamental hero evidence" } } };
    const decoCompiled = compilePageDocument(decoDocument);
    expect(decoCompiled.ok, JSON.stringify(decoCompiled.diagnostics)).toBe(true);
    if (!decoCompiled.ok || !decoCompiled.page)
        return;
    const decoRendered = renderHydratableV7Page(decoCompiled.page, designSystem("art-deco-luxe"), [{
            id: "asset_deco_hero",
            kind: "image",
            src: mediaSource,
            width: 1600,
            height: 900,
            lifecycle: "ready",
            semantics: { visualMode: "illustrative", role: "hero" },
        }]);
    const decoRoot = installRenderedBody(decoRendered.body, decoRendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const decoHeroElement = decoRoot.querySelector(".asa-v7-hero");
    const decoCopy = decoHeroElement.querySelector(".asa-v7-hero-copy");
    const decoHeading = decoHeroElement.querySelector("h1");
    expect(getComputedStyle(decoHeroElement).display).toBe("grid");
    expect(decoCopy.getBoundingClientRect().width).toBeGreaterThan(250);
    expect(decoHeading.scrollWidth).toBeLessThanOrEqual(decoHeading.clientWidth + 1);
    const nurseryDocument = registerFixtureDocument("soft-organic", "nursery-quiet", "marketing");
    const nurseryHero = nurseryDocument.nodes.find((node) => node.component === "Hero");
    nurseryHero.bindings = { assets: { media: { assetId: "asset_nursery_hero", alt: "Botanical hero evidence" } } };
    const nurseryCompiled = compilePageDocument(nurseryDocument);
    expect(nurseryCompiled.ok, JSON.stringify(nurseryCompiled.diagnostics)).toBe(true);
    if (!nurseryCompiled.ok || !nurseryCompiled.page)
        return;
    const nurseryRendered = renderHydratableV7Page(nurseryCompiled.page, designSystem("soft-organic"), [{
            id: "asset_nursery_hero",
            kind: "illustration",
            src: mediaSource,
            width: 1600,
            height: 900,
            lifecycle: "ready",
            semantics: { visualMode: "illustrative", role: "hero" },
        }]);
    const nurseryRoot = installRenderedBody(nurseryRendered.body, nurseryRendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const nurseryHeroElement = nurseryRoot.querySelector(".asa-v7-hero");
    const nurseryCopy = nurseryHeroElement.querySelector(".asa-v7-hero-copy");
    const nurseryHeading = nurseryHeroElement.querySelector("h1");
    expect(getComputedStyle(nurseryHeroElement).display).toBe("grid");
    expect(nurseryCopy.getBoundingClientRect().width).toBeGreaterThan(250);
    expect(nurseryHeading.scrollWidth).toBeLessThanOrEqual(nurseryHeading.clientWidth + 1);
    expect(inspectV7GlyphBounds().findings).toEqual([]);
    await page.viewport(1440, 1000);
    const newsDocument = registerFixtureDocument("newsprint-broadsheet", "gray-lady", "marketing");
    newsDocument.nodes.splice(2, 0, {
        id: "image_news_evidence",
        component: "Image",
        componentVersion: 1,
        variant: "full-bleed",
        props: { caption: "Material evidence / register projection", credit: "ASA local media matrix" },
        bindings: { assets: { media: { assetId: "asset_news_evidence", alt: "Halftone field evidence" } } },
    });
    const newsCompiled = compilePageDocument(newsDocument);
    expect(newsCompiled.ok, JSON.stringify(newsCompiled.diagnostics)).toBe(true);
    if (!newsCompiled.ok || !newsCompiled.page)
        return;
    const newsRendered = renderHydratableV7Page(newsCompiled.page, designSystem("newsprint-broadsheet"), [{
            id: "asset_news_evidence",
            kind: "image",
            src: mediaSource,
            width: 1600,
            height: 900,
            lifecycle: "ready",
            semantics: { visualMode: "photographic", role: "evidence" },
        }]);
    const newsRoot = installRenderedBody(newsRendered.body, newsRendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const figure = newsRoot.querySelector("[data-asa-node=image_news_evidence]");
    const caption = figure.querySelector("figcaption");
    const labelRect = caption.querySelector("span").getBoundingClientRect();
    const creditRect = caption.querySelector("small").getBoundingClientRect();
    expect(figure.getBoundingClientRect().width).toBeGreaterThan(1000);
    expect(creditRect.left >= labelRect.right + 4 || creditRect.top >= labelRect.bottom - 1).toBe(true);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(1441);
    await page.viewport(768, 900);
    const navalDocument = registerFixtureDocument("technical-blueprint", "naval-survey", "marketing");
    navalDocument.nodes.splice(2, 0, {
        id: "image_naval_evidence",
        component: "Image",
        componentVersion: 1,
        variant: "full-bleed",
        props: { caption: "Measured field evidence / register projection", credit: "ASA local media matrix" },
        bindings: { assets: { media: { assetId: "asset_naval_evidence", alt: "Blueprint field evidence" } } },
    });
    const navalCompiled = compilePageDocument(navalDocument);
    expect(navalCompiled.ok, JSON.stringify(navalCompiled.diagnostics)).toBe(true);
    if (!navalCompiled.ok || !navalCompiled.page)
        return;
    const navalRendered = renderHydratableV7Page(navalCompiled.page, designSystem("technical-blueprint"), [{
            id: "asset_naval_evidence",
            kind: "illustration",
            src: mediaSource,
            width: 1600,
            height: 900,
            lifecycle: "ready",
            semantics: { visualMode: "geometric", role: "evidence" },
        }]);
    const navalRoot = installRenderedBody(navalRendered.body, navalRendered.css);
    expect(hydrateV7PageFromDocument().ok).toBe(true);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    const navalFigure = navalRoot.querySelector("[data-asa-node=image_naval_evidence]");
    const navalPage = navalRoot.querySelector(".asa-v7-page");
    expect(navalFigure.getBoundingClientRect().right).toBeLessThanOrEqual(navalPage.getBoundingClientRect().right + 1);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(769);
    expect(inspectV7GlyphBounds().findings).toEqual([]);
});
test("dotLottie hydration swaps the governed poster only after player load and cleans up", async () => {
    await page.viewport(768, 900);
    const documentFixture = marketingFixture("swiss-modernist");
    const hero = documentFixture.nodes.find((node) => node.component === "Hero");
    hero.bindings = { assets: { media: {
                assetId: "asset_browser_lottie",
                alt: "Signals orbit a research archive",
                presentation: { fit: "contain", focalPoint: { x: 64, y: 38 } },
            } } };
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const assets = [
        { id: "asset_browser_lottie_poster", kind: "illustration", src: "/asa-v7-archive.svg", width: 1200, height: 720, lifecycle: "ready" },
        {
            id: "asset_browser_lottie",
            kind: "animation",
            src: "/v7/assets/orbit-field.lottie",
            mimeType: "application/zip+dotlottie",
            width: 1200,
            height: 720,
            lifecycle: "ready",
            animation: {
                format: "dotlottie",
                posterAssetId: "asset_browser_lottie_poster",
                autoplay: true,
                loop: true,
                reducedMotion: "poster",
                stateMachineId: "orbit_field",
            },
        },
    ];
    const instances = [];
    class FakeDotLottie {
        config;
        listeners = new Map();
        destroyed = false;
        frozen = false;
        played = false;
        constructor(config) {
            this.config = config;
            instances.push(this);
            queueMicrotask(() => this.listeners.get("load")?.forEach((listener) => listener()));
        }
        addEventListener(type, listener) {
            const listeners = this.listeners.get(type) ?? new Set();
            listeners.add(listener);
            this.listeners.set(type, listeners);
        }
        destroy() { this.destroyed = true; }
        freeze() { this.frozen = true; }
        unfreeze() { this.frozen = false; }
        play() { this.played = true; }
        setFrame() { }
    }
    const rendered = renderHydratableV7Page(compiled.page, designSystem("swiss-modernist"), assets);
    const root = installRenderedBody(rendered.body, rendered.css);
    const animation = root.querySelector(".asa-v7-lottie");
    expect(animation.dataset.asaLottieState).toBe("poster");
    const result = hydrateV7PageFromDocument(document, {
        dotLottieLoader: async () => ({ DotLottie: FakeDotLottie }),
    });
    expect(result.ok, JSON.stringify(result.diagnostics)).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(instances.length).toBe(1);
    expect(instances[0].config.src).toBe("/v7/assets/orbit-field.lottie");
    expect(instances[0].config.layout).toEqual({ fit: "contain", align: [0.64, 0.38] });
    expect(instances[0].config.stateMachineConfig?.openUrlPolicy.whitelist).toEqual([]);
    expect(animation.dataset.asaLottieState).toBe("ready");
    expect(getComputedStyle(animation.querySelector(".asa-v7-lottie-canvas")).opacity).toBe("1");
    disposeV7DotLottieAnimations(root);
    expect(instances[0].destroyed).toBe(true);
});
test("compiled Bench dotLottie package loads in the real same-origin Chromium player", async () => {
    await page.viewport(768, 900);
    const documentFixture = marketingFixture("swiss-modernist");
    const hero = documentFixture.nodes.find((node) => node.component === "Hero");
    hero.bindings = { assets: { media: {
                assetId: "asset_real_bench_lottie",
                alt: "Signals orbit a research archive",
            } } };
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const assets = [
        { id: "asset_real_bench_poster", kind: "illustration", src: "/asa-v7-archive.svg", width: 1200, height: 720, lifecycle: "ready" },
        {
            id: "asset_real_bench_lottie",
            kind: "animation",
            src: "/asa-v7-bench-motion.lottie",
            mimeType: "application/zip+dotlottie",
            width: 1200,
            height: 720,
            lifecycle: "ready",
            animation: {
                format: "dotlottie",
                posterAssetId: "asset_real_bench_poster",
                autoplay: true,
                loop: true,
                reducedMotion: "poster",
            },
        },
    ];
    const rendered = renderHydratableV7Page(compiled.page, designSystem("swiss-modernist"), assets);
    const root = installRenderedBody(rendered.body, rendered.css);
    const animation = root.querySelector(".asa-v7-lottie");
    const hydrated = hydrateV7PageFromDocument(document);
    expect(hydrated.ok, hydrated.ok ? undefined : JSON.stringify(hydrated.diagnostics)).toBe(true);
    for (let attempt = 0; attempt < 100 && !["ready", "failed"].includes(animation.dataset.asaLottieState ?? ""); attempt += 1) {
        await new Promise((resolve) => setTimeout(resolve, 50));
    }
    expect(animation.dataset.asaLottieState).toBe("ready");
    expect(getComputedStyle(animation.querySelector(".asa-v7-lottie-canvas")).opacity).toBe("1");
    disposeV7DotLottieAnimations(root);
});
test("sanitized responsive image derivatives decode in foreground and background slots", async () => {
    await page.viewport(768, 900);
    const documentFixture = marketingFixture("swiss-modernist");
    const hero = documentFixture.nodes.find((node) => node.component === "Hero");
    hero.bindings = { assets: {
            media: { assetId: "asset_browser_responsive", alt: "A gold field inside a blue archive", presentation: { fit: "contain" } },
            background: { assetId: "asset_browser_responsive", presentation: { fit: "cover", scrim: "strong" } },
        } };
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const assets = [{
            id: "asset_browser_responsive",
            kind: "image",
            src: "/asa-v7-raster-w960.webp",
            mimeType: "image/webp",
            width: 960,
            height: 480,
            lifecycle: "ready",
            image: {
                format: "webp",
                sources: [
                    { src: "/asa-v7-raster-w480.webp", mimeType: "image/webp", width: 480, height: 240, digest: `sha256:${"a".repeat(64)}` },
                    { src: "/asa-v7-raster-w960.webp", mimeType: "image/webp", width: 960, height: 480, digest: `sha256:${"b".repeat(64)}` },
                ],
                original: { mimeType: "image/png", width: 1200, height: 600 },
            },
            provenance: { origin: "v7-raster-ingest", sourceDigest: `sha256:${"c".repeat(64)}` },
        }];
    const rendered = renderHydratableV7Page(compiled.page, designSystem("swiss-modernist"), assets);
    const root = installRenderedBody(rendered.body, rendered.css);
    const images = [...root.querySelectorAll("img[srcset]")];
    expect(images.length).toBe(2);
    await Promise.all(images.map((image) => image.decode()));
    expect(images.every((image) => image.naturalWidth > 0 && image.naturalHeight > 0)).toBe(true);
    expect(images.every((image) => image.srcset.includes("480w") && image.srcset.includes("960w"))).toBe(true);
    expect(root.querySelector(".asa-v7-background-media")?.getAttribute("data-asa-scrim")).toBe("strong");
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(769);
});
test("dotLottie hydration retains the poster without loading a player under reduced motion", async () => {
    await page.viewport(390, 844);
    vi.spyOn(window, "matchMedia").mockReturnValue({
        matches: true,
        media: "(prefers-reduced-motion: reduce)",
        onchange: null,
        addEventListener: vi.fn(),
        removeEventListener: vi.fn(),
        addListener: vi.fn(),
        removeListener: vi.fn(),
        dispatchEvent: vi.fn(),
    });
    const documentFixture = marketingFixture("swiss-modernist");
    const hero = documentFixture.nodes.find((node) => node.component === "Hero");
    hero.bindings = { assets: { background: { assetId: "asset_reduced_lottie" } } };
    const compiled = compilePageDocument(documentFixture);
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const assets = [
        { id: "asset_reduced_poster", kind: "image", src: "/asa-v7-archive.svg", width: 1200, height: 720, lifecycle: "ready" },
        {
            id: "asset_reduced_lottie", kind: "animation", src: "/v7/assets/reduced.lottie",
            mimeType: "application/zip+dotlottie", width: 1200, height: 720, lifecycle: "ready",
            animation: { format: "dotlottie", posterAssetId: "asset_reduced_poster", autoplay: true, loop: true, reducedMotion: "poster" },
        },
    ];
    let loadCount = 0;
    const rendered = renderHydratableV7Page(compiled.page, designSystem("swiss-modernist"), assets);
    const root = installRenderedBody(rendered.body, rendered.css);
    expect(hydrateV7PageFromDocument(document, {
        dotLottieLoader: async () => {
            loadCount += 1;
            throw new Error("player should not load");
        },
    }).ok).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(loadCount).toBe(0);
    expect(root.querySelector(".asa-v7-lottie")?.dataset.asaLottieState).toBe("reduced");
    expect(root.querySelector(".asa-v7-lottie-poster")).not.toBeNull();
    expect(rendered.css).toContain(".asa-v7-lottie-canvas{display:none!important}");
    disposeV7DotLottieAnimations(root);
});
/**
 * Container-fit display type.
 *
 * Round 7 gave four authors freedom over the section sequence and two of the four pages then failed
 * capture, both on the same cause: every display size in the sheet is a viewport clamp, which is only
 * correct while the element spans the page. Free composition put big type into narrow containers for
 * the first time — a 48-character statement at 64px in a 286px column, and a six-digit stat in a 112px
 * grid cell — and viewport-sized type overflowed or collided in both.
 *
 * These measure the fix where it has to hold: real layout, real fonts, all three capture viewports.
 */
const DISPLAY_STATEMENT = "Two nights in a yard that stopped building ships.";
function fieldWithDisplayHeading(spans, text) {
    return {
        id: "field_measure", component: "Field", componentVersion: 1, variant: "flush",
        props: { spans, gap: "lg", align: "start" },
        slots: {
            children: spans.map((_, index) => ({
                id: `stack_${index}`, component: "Stack", componentVersion: 1, variant: "vertical",
                props: { gap: "md", align: "start" },
                slots: {
                    children: [index === 0
                            ? { id: "measured_head", component: "Heading", componentVersion: 1, variant: "display", props: { text, level: 2, align: "start" } }
                            : { id: `aside_${index}`, component: "Text", componentVersion: 1, props: { text: "Supporting copy for the column beside it." } }],
                },
            })),
        },
    };
}
/** Renders a document and returns the live root, so each case can measure whatever it needs. */
function installMeasured(nodes, archetypeId = "dimensional-chrome") {
    const base = marketingFixture(archetypeId);
    const compiled = compilePageDocument({ ...base, nodes: [...base.nodes, ...nodes] }, { distinctivenessGate: "report" });
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        throw new Error("measured fixture did not compile");
    const rendered = renderHydratableV7Page(compiled.page, designSystem(archetypeId));
    return installRenderedBody(rendered.body, rendered.css);
}
/** Ink rectangles for an element's own text, top-to-bottom. */
function textLines(element) {
    const range = document.createRange();
    range.selectNodeContents(element);
    return [...range.getClientRects()].sort((left, right) => left.top - right.top || left.left - right.left);
}
test.each([
    { viewport: "narrow", width: 390, height: 844 },
    { viewport: "medium", width: 768, height: 900 },
    { viewport: "wide", width: 1440, height: 1000 },
])("a display heading in a field column wraps within its line budget at $viewport", async ({ width, height }) => {
    await page.viewport(width, height);
    const root = installMeasured([fieldWithDisplayHeading([7, 5], DISPLAY_STATEMENT)]);
    const heading = root.querySelector('[data-asa-node="measured_head"]');
    expect(heading).not.toBeNull();
    const lines = textLines(heading);
    // The budget the stylesheet sizes against. Six lines of four characters was the round-7 failure.
    expect(lines.length).toBeLessThanOrEqual(4);
    // Nothing may reach outside the column, and no line may sit in the one above it.
    expect(heading.scrollWidth).toBeLessThanOrEqual(heading.clientWidth + 1);
    for (let index = 1; index < lines.length; index += 1) {
        expect(lines[index].top).toBeGreaterThanOrEqual(lines[index - 1].bottom - Math.min(lines[index - 1].height, lines[index].height) * .18);
    }
});
test("a display heading is sized by its column, not by the viewport", async () => {
    await page.viewport(1440, 1000);
    const narrowColumn = installMeasured([fieldWithDisplayHeading([3, 9], DISPLAY_STATEMENT)]);
    const inNarrow = Number.parseFloat(getComputedStyle(narrowColumn.querySelector('[data-asa-node="measured_head"]')).fontSize);
    narrowColumn.remove();
    const wideColumn = installMeasured([fieldWithDisplayHeading([9, 3], DISPLAY_STATEMENT)]);
    const inWide = Number.parseFloat(getComputedStyle(wideColumn.querySelector('[data-asa-node="measured_head"]')).fontSize);
    // Same viewport, same text, same component — only the column differs, so only the column can explain
    // a size difference. Before the fix both read 9vw and rendered identically.
    expect(inNarrow).toBeLessThan(inWide);
});
test("the container-fit cap outranks the type-contrast identity rule", async () => {
    // The first attempt at this fix was a correct rule that never applied: .asa-v7-heading.is-display
    // loses the cascade to .asa-v7-page[data-asa-type-contrast=extreme] h1, so the captures did not move
    // and the failure looked like a stale stylesheet. This asserts the win, not the rule's presence.
    await page.viewport(390, 844);
    const base = marketingFixture("brutalist-maximalist");
    const document_ = {
        ...base,
        style: { ...base.style, axes: { ...base.style.axes, typographyContrast: "extreme" } },
        nodes: [...base.nodes, fieldWithDisplayHeading([9, 3], DISPLAY_STATEMENT)],
    };
    const compiled = compilePageDocument(document_, { distinctivenessGate: "report" });
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, designSystem("brutalist-maximalist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    const heading = root.querySelector('[data-asa-node="measured_head"]');
    expect(heading).not.toBeNull();
    const style = getComputedStyle(heading);
    // clamp(4rem,11vw,12rem) resolves to 64px at this viewport; the cap has to beat it.
    expect(Number.parseFloat(style.fontSize)).toBeLessThan(64);
    // And the sub-ink leading that made the collision certain must be gone with it.
    expect(Number.parseFloat(style.lineHeight) / Number.parseFloat(style.fontSize)).toBeGreaterThanOrEqual(1);
});
test.each([
    { viewport: "narrow", width: 390, height: 844 },
    { viewport: "medium", width: 768, height: 900 },
    { viewport: "wide", width: 1440, height: 1000 },
])("a long monumental stat value stays inside its own cell at $viewport", async ({ width, height }) => {
    await page.viewport(width, height);
    const documentFixture = registerFixtureDocument("brutalist-maximalist", "swiss-gone-feral", "marketing");
    // The seed only ships a StatBand when the brief carries real numbers (its catalog contract), and
    // this fixture's brief has none — so the band under test is injected at the register's monumental
    // stance. The round-7 value, plus one longer than any register has ever produced: a stat value is
    // a single unbreakable token, so a cell that cannot size it down has no way to avoid overflowing.
    expect(documentFixture.nodes.find((node) => node.component === "StatBand")).toBeUndefined();
    documentFixture.nodes.splice(2, 0, {
        id: "stats_register",
        component: "StatBand",
        componentVersion: 1,
        variant: "monumental",
        props: { items: [{ value: "40,000", label: "Records" }, { value: "1,240,000", label: "Samples" }] },
    });
    const compiled = compilePageDocument(documentFixture, { distinctivenessGate: "report" });
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, designSystem("brutalist-maximalist"));
    const root = installRenderedBody(rendered.body, rendered.css);
    const values = [...root.querySelectorAll(".asa-v7-statband dd")];
    expect(values.length).toBeGreaterThan(1);
    for (const value of values)
        expect(value.scrollWidth).toBeLessThanOrEqual(value.clientWidth + 1);
    // And measured by the inspector the capture gate runs, so this test and the gate agree on what an
    // overlap is. A range rect covers the font box, which is far taller than the ink and would fail here
    // on perfectly clean pages.
    const findings = inspectV7GlyphBounds().findings.filter((finding) => finding.owner.includes("stats") || finding.kind === "glyph-glyph-overlap");
    expect(findings, JSON.stringify(findings)).toEqual([]);
});
test.each([
    { value: "10 years", viewport: "medium", width: 768, height: 900 },
    { value: "10 years", viewport: "wide", width: 1440, height: 1000 },
    { value: "40,000", viewport: "medium", width: 768, height: 900 },
    { value: "40,000", viewport: "wide", width: 1440, height: 1000 },
])("metric value $value stays whole and un-collided in a hero column at $viewport", async ({ value: metricValue, width, height }) => {
    // Round 8, twice: "10 years" classified as short copy, kept the full 10vw clamp inside a ~174px
    // metric column, and "years" split mid-word at medium; then "40,000" — one visual token whose
    // letternumber runs under-counted as 2 and 3 — wrapped at the .8 single-line leading and overlapped
    // its own ink. The cap sizes the value's longest whitespace-delimited token to the narrowest
    // metric content box a register hero produces, and wrappable values carry safe leading.
    await page.viewport(width, height);
    const documentFixture = marketingFixture("dimensional-chrome");
    const hero = documentFixture.nodes.find((node) => node.component === "Hero");
    hero.props.metric = { value: metricValue, label: "In the collection" };
    hero.placement = "offset-start";
    const compiled = compilePageDocument(documentFixture, { distinctivenessGate: "report" });
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, designSystem("dimensional-chrome"));
    const root = installRenderedBody(rendered.body, rendered.css);
    const value = root.querySelector(".asa-v7-metric strong");
    expect(value).not.toBeNull();
    // No token of the value may cross a line break — the capture gate's own definition of fragmenting.
    const walker = document.createTreeWalker(value, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        for (const match of (node.textContent ?? "").matchAll(/[\p{L}\p{N}]{4,}/gu)) {
            const range = document.createRange();
            range.setStart(node, match.index);
            range.setEnd(node, match.index + match[0].length);
            expect(range.getClientRects().length, `"${match[0]}" fragments`).toBe(1);
        }
    }
    expect(value.scrollWidth).toBeLessThanOrEqual(value.clientWidth + 1);
    // And the capture gate's own ink oracle: no glyph may overlap another, including a wrapped line
    // of the same element — exactly the finding that excluded fog-observatory before the fix.
    const overlaps = inspectV7GlyphBounds().findings.filter((finding) => finding.kind === "glyph-glyph-overlap");
    expect(overlaps, JSON.stringify(overlaps)).toEqual([]);
});
test("a short numeric metric keeps its designed scale — the cap only ever shrinks", async () => {
    await page.viewport(1440, 1000);
    const documentFixture = marketingFixture("dimensional-chrome");
    const hero = documentFixture.nodes.find((node) => node.component === "Hero");
    hero.props.metric = { value: "22", label: "Artists" };
    // The cap contract under test lives in the split grammar's aside card. dimensional-chrome's
    // register resolves an unset variant to poster, whose metric is deliberately a small folio strip —
    // that is a variant statement, not the cap shrinking.
    hero.variant = "split";
    const compiled = compilePageDocument(documentFixture, { distinctivenessGate: "report" });
    expect(compiled.ok).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, designSystem("dimensional-chrome"));
    const root = installRenderedBody(rendered.body, rendered.css);
    const value = root.querySelector(".asa-v7-metric strong");
    // A 2-character token's cap resolves far above the clamp, so the clamp must win —
    // clamp(4rem,10vw,9rem) at 1440 is 9rem = 144px. Values with more glyphs than fit their column
    // are the cap's job; genuinely short ones keep the designed scale untouched.
    expect(Number.parseFloat(getComputedStyle(value).fontSize)).toBe(144);
});
/**
 * scroll-affordance-v1 + the strip that earns its scroll.
 *
 * Round 8's board read a two-panel strip at 1440px as a clipped page: glyph-bounds rightly exempts
 * ink inside a designed scroll container, but nothing required the scroller to LOOK scrollable in a
 * still frame — and the cut panel even had a 71% peek; what the edge sliced was caption text. The
 * affordance is now structural (peek AND edge fade), few-item strips become grids at wide, and the
 * inspector fails any scroller that hides content without both signals.
 */
function galleryFixture(panelCount) {
    return {
        id: "gallery_probe", component: "Gallery", componentVersion: 1, variant: "strip",
        props: {},
        slots: {
            items: Array.from({ length: panelCount }, (_, index) => ({
                id: `panel_${index}`, component: "MediaSection", componentVersion: 1, variant: "inset",
                props: { heading: `Panel ${index + 1}`, caption: "A held frame from the record, printed as evidence." },
            })),
        },
    };
}
function installGallery(panelCount) {
    const base = marketingFixture("dimensional-chrome");
    const compiled = compilePageDocument({ ...base, nodes: [...base.nodes, galleryFixture(panelCount)] }, { distinctivenessGate: "report" });
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        throw new Error("gallery fixture did not compile");
    const rendered = renderHydratableV7Page(compiled.page, designSystem("dimensional-chrome"));
    const root = installRenderedBody(rendered.body, rendered.css);
    return root.querySelector('[data-asa-node="gallery_probe"] .asa-v7-gallery-items');
}
test("a strip with few panels becomes a grid at wide instead of scrolling", async () => {
    await page.viewport(1440, 1000);
    const items = installGallery(2);
    const style = getComputedStyle(items);
    expect(style.display).toBe("grid");
    expect(items.scrollWidth).toBeLessThanOrEqual(items.clientWidth + 1);
    // No overflow means no fade: a mask here would dim the edge of a fully visible panel.
    expect(style.maskImage === "none" || style.maskImage === "").toBe(true);
    expect(inspectV7ScrollAffordance().findings).toEqual([]);
});
test("a strip with many panels scrolls with a legible peek and an edge fade at wide", async () => {
    await page.viewport(1440, 1000);
    const items = installGallery(5);
    expect(getComputedStyle(items).display).toBe("flex");
    expect(items.scrollWidth).toBeGreaterThan(items.clientWidth + 8);
    expect(getComputedStyle(items).maskImage).toContain("linear-gradient");
    const report = inspectV7ScrollAffordance();
    expect(report.scrollersInspected).toBeGreaterThan(0);
    expect(report.findings, JSON.stringify(report.findings)).toEqual([]);
    // The peek itself, measured the way the gate measures it.
    const edge = items.getBoundingClientRect().left + items.clientLeft + items.clientWidth;
    const cut = [...items.children].map((child) => child.getBoundingClientRect())
        .find((rect) => rect.left < edge - 1 && rect.right > edge + 1);
    expect(cut).toBeDefined();
    const peek = (edge - cut.left) / cut.width;
    expect(peek).toBeGreaterThanOrEqual(0.15);
    expect(peek).toBeLessThanOrEqual(0.85);
});
test("the inspector fails a scroller that hides content without an affordance", async () => {
    await page.viewport(1440, 1000);
    document.body.innerHTML = `
    <main class="asa-v7-page">
      <div id="bare" style="display:flex;overflow-x:auto;width:600px">
        <div style="flex:0 0 600px;height:80px">one</div>
        <div style="flex:0 0 600px;height:80px">two</div>
      </div>
    </main>`;
    const report = inspectV7ScrollAffordance();
    const finding = report.findings.find((item) => item.owner.startsWith("div"));
    expect(finding).toBeDefined();
    // Panel boundaries align exactly with the edge: nothing peeks, nothing fades — invisible content.
    expect(finding.peek).toBeNull();
    expect(finding.maskPresent).toBe(false);
});
test("a single-box scroller (a table in an overflow wrapper) is exempt", async () => {
    await page.viewport(390, 844);
    document.body.innerHTML = `
    <main class="asa-v7-page">
      <div style="overflow-x:auto;width:300px"><table style="width:900px"><tr><td>wide data table</td></tr></table></div>
    </main>`;
    expect(inspectV7ScrollAffordance().findings).toEqual([]);
});
/**
 * text-measure-v1 — the measure contract, stated once.
 *
 * Round 9's board found a gallery caption rendering one character per line: legal ink, no overlap,
 * no escape, unreadable. Sixth member of the container-fit family; first one the glyph gates were
 * structurally blind to. The invariant: wrapping text must average a legible number of characters
 * per line.
 */
test("a sliver column fails the measure contract and a healthy paragraph passes it", async () => {
    await page.viewport(1440, 1000);
    document.body.innerHTML = `
    <main class="asa-v7-page">
      <p style="max-width:60ch">The firm publishes its win record, and outcomes stand in plain view where a prospective client can weigh the practice against its results.</p>
      <figcaption style="display:block;width:12px;overflow-wrap:anywhere">The firm publishes its win record where anyone can read it.</figcaption>
    </main>`;
    const report = inspectV7TextMeasure();
    expect(report.findings.length).toBe(1);
    expect(report.findings[0].kind).toBe("text-measure-sliver");
    expect(report.findings[0].owner).toContain("figcaption");
    expect(report.findings[0].measureEm).toBeLessThan(2);
});
test("a split media panel stacks inside a gallery cell instead of slivering its caption", async () => {
    // The concrete round-9 defect: split divides its own cell again, and inside a gallery the cell is
    // already a fraction of the page — at wide the caption track collapsed to ~1 character per line.
    await page.viewport(1440, 1000);
    const base = marketingFixture("dimensional-chrome");
    const gallery = {
        id: "gallery_probe", component: "Gallery", componentVersion: 1, variant: "strip",
        props: {},
        slots: {
            items: [
                { id: "panel_split", component: "MediaSection", componentVersion: 1, variant: "split",
                    props: { heading: "The record", caption: "The firm publishes its win record. Outcomes stand in plain view, where a prospective client can weigh the practice against its results before ever placing a call." } },
                { id: "panel_inset", component: "MediaSection", componentVersion: 1, variant: "inset",
                    props: { heading: "The practice", caption: "A deliberately small docket, argued by the partnership." } },
            ],
        },
    };
    const compiled = compilePageDocument({ ...base, nodes: [...base.nodes, gallery] }, { distinctivenessGate: "report" });
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, designSystem("dimensional-chrome"));
    const root = installRenderedBody(rendered.body, rendered.css);
    const split = root.querySelector('[data-asa-node="panel_split"]');
    expect(getComputedStyle(split).display).toBe("block");
    const report = inspectV7TextMeasure();
    expect(report.findings, JSON.stringify(report.findings)).toEqual([]);
});
/**
 * backdrop-contrast-v1 — text over a raster background must clear the floor against real pixels.
 *
 * Round 10: the atrium hero shipped white copy at 2.2:1 over pale specular chrome behind a
 * correctly rendered medium scrim, and the foundry CTA shipped dark subcopy at 1.9:1 both
 * reviewers called marginal. Scrim PRESENCE was enforced; sufficiency was a convention. These
 * fixtures replicate the renderer's media CSS numerically so the failure and the actuator are
 * both pinned; the renderer's own value is pinned separately below.
 */
const BACKDROP_PROBE_CSS = `
  section.probe{position:relative;width:800px;height:400px;margin:0}
  .asa-v7-background-media{position:absolute;inset:0;z-index:0}
  .asa-v7-background-media img{display:block;width:100%;height:100%;object-fit:cover}
  .asa-v7-background-media::after{content:"";position:absolute;inset:0;background:#0d0e12;opacity:.36}
  .asa-v7-background-media[data-asa-scrim=strong]::after{opacity:.74}
  section.probe>h2{position:relative;z-index:1;margin:40px;font:700 40px/1.2 sans-serif}`;
function brightChromeDataUri() {
    const canvas = document.createElement("canvas");
    canvas.width = 100;
    canvas.height = 60;
    const context = canvas.getContext("2d");
    context.fillStyle = "#eef0f3";
    context.fillRect(0, 0, 100, 60);
    return canvas.toDataURL("image/png");
}
test("light copy over a bright image behind a medium scrim fails the backdrop floor", async () => {
    await page.viewport(1440, 1000);
    document.body.innerHTML = `<style>${BACKDROP_PROBE_CSS}</style>
    <section class="probe">
      <div class="asa-v7-background-media" data-asa-scrim="medium"><img src="${brightChromeDataUri()}" alt=""></div>
      <h2 style="color:#ffffff">Two days in the shell of a shipyard</h2>
    </section>`;
    const report = await inspectV7BackdropContrast();
    expect(report.findings.length, JSON.stringify(report.findings)).toBe(1);
    expect(report.findings[0].kind).toBe("backdrop-contrast");
    expect(report.findings[0].owner).toContain("h2");
    expect(report.findings[0].contrast).toBeLessThan(3);
});
test("the strong scrim is a sufficient actuator: the same copy passes behind it", async () => {
    // At the previous .62 this fixture still failed near 2.7:1 — light text over a near-white image
    // was uncorrectable, which is why the opacity moved. If .74 regresses, this fails again.
    await page.viewport(1440, 1000);
    document.body.innerHTML = `<style>${BACKDROP_PROBE_CSS}</style>
    <section class="probe">
      <div class="asa-v7-background-media" data-asa-scrim="strong"><img src="${brightChromeDataUri()}" alt=""></div>
      <h2 style="color:#ffffff">Two days in the shell of a shipyard</h2>
    </section>`;
    const report = await inspectV7BackdropContrast();
    expect(report.findings, JSON.stringify(report.findings)).toEqual([]);
});
test("ink on an opaque plate over the image belongs to the token gate, not the backdrop gate", async () => {
    await page.viewport(1440, 1000);
    document.body.innerHTML = `<style>${BACKDROP_PROBE_CSS}</style>
    <section class="probe">
      <div class="asa-v7-background-media" data-asa-scrim="medium"><img src="${brightChromeDataUri()}" alt=""></div>
      <h2 style="color:#ffffff;background:#0b0c10;padding:12px">Two days in the shell of a shipyard</h2>
    </section>`;
    const report = await inspectV7BackdropContrast();
    expect(report.findings, JSON.stringify(report.findings)).toEqual([]);
});
test("the renderer ships the recalibrated strong scrim", () => {
    const compiled = compilePageDocument(marketingFixture("dimensional-chrome"), { distinctivenessGate: "report" });
    expect(compiled.ok).toBe(true);
    const rendered = renderHydratableV7Page(compiled.page, designSystem("dimensional-chrome"));
    expect(rendered.css).toContain("[data-asa-scrim=strong]::after{opacity:.74}");
});
test("four features balance as a 2x2 at wide instead of stranding an orphan card", async () => {
    await page.viewport(1440, 1000);
    const documentFixture = marketingFixture("dimensional-chrome");
    const features = documentFixture.nodes.find((node) => node.component === "FeatureGrid");
    features.props.items = [
        { title: "Appellate work", body: "The briefing, the argument, and the judgment calls between them." },
        { title: "Four partners", body: "The cases accepted are the cases the partners themselves take up." },
        { title: "A small docket", body: "Taking few cases is what allows each appeal to be prepared." },
        { title: "A published record", body: "The record, not the rhetoric, makes the case for the practice." },
    ];
    const compiled = compilePageDocument(documentFixture, { distinctivenessGate: "report" });
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, designSystem("dimensional-chrome"));
    const root = installRenderedBody(rendered.body, rendered.css);
    const list = root.querySelector(".asa-v7-feature-list");
    expect(getComputedStyle(list).gridTemplateColumns.split(" ").length).toBe(2);
    // Three items keep the designed three-column grid — the balance rule is count-specific, not global.
    features.props.items = features.props.items.slice(0, 3);
    const three = compilePageDocument(documentFixture, { distinctivenessGate: "report" });
    const threeRoot = installRenderedBody(renderHydratableV7Page(three.page, designSystem("dimensional-chrome")).body, rendered.css);
    expect(getComputedStyle(threeRoot.querySelector(".asa-v7-feature-list")).gridTemplateColumns.split(" ").length).toBe(3);
});
test("a sentence-length credit wraps below the caption instead of starving it", async () => {
    // Round 10, mercury-atelier at narrow: the unshrinkable mono credit took the whole figcaption row
    // and the caption slivered to 0 width — 174 one-character lines. Caught by text-measure-v1 at
    // capture; fixed by letting the figcaption wrap, exactly as the Image figcaption always has.
    await page.viewport(390, 844);
    const base = marketingFixture("dimensional-chrome");
    const media = {
        id: "media_probe", component: "MediaSection", componentVersion: 1, variant: "inset",
        props: {
            heading: "The record",
            caption: "Corrick & Bell takes a small number of appeals a year. The plate is the record of one of them.",
            // Same length-shape as the round-10 caption that starved, reworded in-world: the original
            // ("Generated material plate — page palette") is now itself a harness leak the compiler refuses.
            credit: "Mercury plate — first pour, held under north light",
        },
    };
    const compiled = compilePageDocument({ ...base, nodes: [...base.nodes, media] }, { distinctivenessGate: "report" });
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, designSystem("dimensional-chrome"));
    const root = installRenderedBody(rendered.body, rendered.css);
    const caption = root.querySelector('[data-asa-node="media_probe"] .asa-v7-media-caption');
    const fontSize = Number.parseFloat(getComputedStyle(caption).fontSize);
    expect(caption.getBoundingClientRect().width / fontSize).toBeGreaterThanOrEqual(2);
    const report = inspectV7TextMeasure();
    expect(report.findings, JSON.stringify(report.findings)).toEqual([]);
});
/**
 * Composed-surface contrast — the marks half of the gate.
 *
 * The raster pass hands ink over an opaque plate to "the token gate", which was sound while every box
 * inherited the identity's own fg/bg pair. A `surface` mark composes a new backdrop the token gate
 * cannot see, so that ink is nobody's problem unless this pass owns it.
 */
test("a composed surface whose ink does not clear the floor is refused", async () => {
    await page.viewport(1440, 1000);
    // The failure shape marks make possible: an inverted plate that keeps the page's ink instead of
    // swapping it, so near-black text lands on a near-black field.
    document.body.innerHTML = `
    <section data-asa-surface="inverted" style="background:#12141a;padding:24px">
      <h2 style="color:#1b1f2a">Every open hour was decided by someone</h2>
    </section>`;
    const report = await inspectV7BackdropContrast();
    expect(report.findings.length, JSON.stringify(report.findings)).toBe(1);
    expect(report.findings[0].kind).toBe("surface-contrast");
    expect(report.findings[0].scrim).toBe("surface:inverted");
    expect(report.findings[0].contrast).toBeLessThan(3);
});
test("the shipped surface marks compose legibly, and a translucent veil is measured through its shell", async () => {
    await page.viewport(1440, 1000);
    const css = renderV7Css(designSystem("dimensional-chrome"));
    // Every surface value the vocabulary admits, rendered with the real stylesheet on the real shell.
    document.body.innerHTML = `<style>${css}</style>
    <div class="asa-v7-page" data-asa-archetype="dimensional-chrome" style="background:var(--asa-color-bg)">
      ${["raised", "sunken", "inverted", "veiled"].map((surface) => `
        <section class="asa-v7-component" data-asa-surface="${surface}">
          <h2>Cast in three pours</h2>
          <p>A working manifest of what the floor produced this week.</p>
        </section>`).join("")}
    </div>`;
    const report = await inspectV7BackdropContrast();
    expect(report.findings, JSON.stringify(report.findings)).toEqual([]);
});
/**
 * Choreography at runtime. The two properties worth a browser to prove: a sampled frame is a pure
 * function of progress (so capture evidence means something), and teardown actually releases — the
 * dotLottie installer is the only prior one with a real lifecycle, and this follows it.
 */
function choreoFixtureHtml() {
    return `
    <div id="choreo-root">
      <section data-asa-node="a" data-asa-choreo='[{"p":"opacity","f":0.2,"t":1,"e":"standard"},{"p":"translateY","f":0.05,"t":0,"e":"standard"}]'
        style="height:400px">Cast in three pours</section>
      <section data-asa-node="b" style="height:400px">No choreography here</section>
    </div>`;
}
test("sampled choreography progress is pure, and the rest pose is the end of the timeline", async () => {
    await page.viewport(1440, 1000);
    document.body.innerHTML = choreoFixtureHtml();
    const root = document.getElementById("choreo-root");
    const target = root.querySelector('[data-asa-node="a"]');
    const untouched = root.querySelector('[data-asa-node="b"]');
    applyV7ChoreographyProgress(root, 0);
    const atStart = { transform: target.style.transform, opacity: target.style.opacity };
    // The browser normalises the serialised number on read-back, so compare the value, not the string.
    expect(Number(atStart.opacity)).toBeCloseTo(0.2, 4);
    expect(atStart.transform).toContain("translateY");
    // Rest is progress 1: fully visible, no offset — what SSR serves and what reduced motion holds.
    applyV7ChoreographyProgress(root, 1);
    expect(target.style.opacity).toBe("");
    expect(target.style.transform).toBe("");
    // Purity: returning to a sampled point reproduces it exactly.
    applyV7ChoreographyProgress(root, 0.5);
    const half = { transform: target.style.transform, opacity: target.style.opacity };
    applyV7ChoreographyProgress(root, 1);
    applyV7ChoreographyProgress(root, 0.5);
    expect({ transform: target.style.transform, opacity: target.style.opacity }).toEqual(half);
    // A node with no steps is never touched.
    expect(untouched.style.transform).toBe("");
    expect(untouched.style.opacity).toBe("");
});
test("installing choreography scrubs from geometry and disposing releases the element", async () => {
    await page.viewport(1440, 800);
    document.body.innerHTML = choreoFixtureHtml();
    const root = document.getElementById("choreo-root");
    const target = root.querySelector('[data-asa-node="a"]');
    installV7Choreography(root);
    expect(target.dataset.asaChoreoInstalled).toBe("true");
    // Only the two compositor properties are promoted; nothing here can reach layout.
    expect(target.style.willChange).toBe("transform, opacity");
    // The fixture's first section is already in view at the top of the page, so its timeline has run.
    expect(target.style.opacity === "" || Number(target.style.opacity) > 0.2).toBe(true);
    disposeV7Choreography(root);
    expect(target.dataset.asaChoreoInstalled).toBeUndefined();
    expect(target.style.transform).toBe("");
    expect(target.style.opacity).toBe("");
});
test("a malformed timeline yields no motion rather than a partially trusted one", async () => {
    await page.viewport(1440, 800);
    document.body.innerHTML = `
    <div id="choreo-bad">
      <section data-asa-node="a" data-asa-choreo='[{"p":"marginTop","f":0,"t":40},{"p":"opacity"}]' style="height:300px">x</section>
      <section data-asa-node="b" data-asa-choreo='not json at all' style="height:300px">y</section>
    </div>`;
    const root = document.getElementById("choreo-bad");
    applyV7ChoreographyProgress(root, 0);
    // A layout property and a step missing its bounds are both dropped, so the pose stays composed.
    for (const id of ["a", "b"]) {
        const element = root.querySelector(`[data-asa-node="${id}"]`);
        expect(element.style.transform).toBe("");
        expect(element.style.opacity).toBe("");
    }
});
/**
 * A label with no destination must not be announced as navigable. The page degrades honestly: no
 * anchor in the DOM, so nothing is offered to a reader or to assistive tech that goes nowhere.
 */
test("an undecided link renders as text, not as a dead anchor", async () => {
    await page.viewport(1440, 1000);
    const documentFixture = registerFixtureDocument("dimensional-chrome", "chrome-foundry", "marketing");
    const navbar = documentFixture.nodes.find((node) => node.component === "Navbar");
    navbar.props.links = [{ label: "Decided", href: "#system" }, { label: "Undecided", href: "#" }];
    const compiled = compilePageDocument(documentFixture, { distinctivenessGate: "report" });
    expect(compiled.ok, JSON.stringify(compiled.diagnostics)).toBe(true);
    if (!compiled.ok || !compiled.page)
        return;
    const rendered = renderHydratableV7Page(compiled.page, designSystem("dimensional-chrome"), []);
    const root = installRenderedBody(rendered.body, rendered.css);
    const nav = root.querySelector(".asa-v7-navbar");
    const anchors = [...nav.querySelectorAll("a.asa-v7-link-nav")].map((item) => item.textContent);
    expect(anchors, "only the decided link is an anchor").toEqual(["Decided"]);
    const undecided = nav.querySelector("[data-asa-undecided-link]");
    expect(undecided.tagName).toBe("SPAN");
    expect(undecided.textContent).toBe("Undecided");
    expect(getComputedStyle(undecided).cursor, "it must not offer a link's affordance").toBe("default");
});
//# sourceMappingURL=runtime.browser.test.js.map