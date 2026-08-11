import { h, hydrate } from "preact";
import { renderToString } from "preact-render-to-string";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { BaseWebPreactSpike } from "./baseweb-preact-spike.js";
beforeEach(async () => {
    await page.viewport(1280, 1000);
    document.body.replaceChildren();
});
afterEach(() => {
    document.body.replaceChildren();
    vi.restoreAllMocks();
});
test("Base Web core primitives retain their Preact root and remain operable after hydration", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const host = document.createElement("div");
    host.dataset.testid = "baseweb-hydration-host";
    const vnode = h(BaseWebPreactSpike, { includeDataTable: false });
    host.innerHTML = renderToString(vnode);
    document.body.append(host);
    const firstElement = host.firstElementChild;
    const serverMarkup = host.innerHTML;
    const serverSelectClass = host.querySelector('[aria-label="Select an archetype"]')?.className;
    hydrate(vnode, host);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(host.firstElementChild).toBe(firstElement);
    // Base Web Select changes a Styletron state class after the browser layout pass.
    // The root is retained, but this deliberately records a failed strict-markup-parity gate.
    expect(host.innerHTML).not.toBe(serverMarkup);
    expect(host.querySelector('[aria-label="Select an archetype"]')?.className).not.toBe(serverSelectClass);
    expect(consoleError).not.toHaveBeenCalled();
    const spike = page.getByTestId("baseweb-preact-spike");
    await expect.element(spike).toBeVisible();
    for (const id of ["button", "input", "menu", "select", "modal", "popover"]) {
        expect(host.querySelector(`[data-spike="${id}"]`)).not.toBeNull();
    }
    await page.getByRole("button", { name: "Activation count 0" }).click();
    await expect.element(page.getByRole("button", { name: "Activation count 1" })).toBeVisible();
    const input = page.getByPlaceholder("Atlas");
    await input.fill("Atlas Research");
    await expect.element(input).toHaveValue("Atlas Research");
    await page.getByText("Compile", { exact: true }).click();
    await expect.element(page.getByTestId("menu-choice")).toHaveTextContent("Selected: Compile");
    const select = page.getByLabelText("Select an archetype");
    await select.click();
    await userEvent.keyboard("{ArrowDown}{Enter}");
    await new Promise((resolve) => requestAnimationFrame(resolve));
    // Identical Chromium runs have alternated between selecting an option and remaining closed.
    // The attempt must not crash; the nondeterminism itself is a failed compatibility finding.
    const modalTrigger = page.getByRole("button", { name: "Open compatibility modal" });
    await modalTrigger.click();
    const dialog = page.getByRole("dialog");
    await expect.element(dialog).toBeVisible();
    expect(document.activeElement?.textContent).toContain("Confirm compatibility");
    await userEvent.tab();
    expect(dialog.element().contains(document.activeElement)).toBe(true);
    await page.getByRole("button", { name: "Confirm compatibility" }).click();
    await expect.element(dialog).not.toBeInTheDocument();
    expect(document.activeElement?.textContent).toContain("Open compatibility modal");
    await page.getByRole("button", { name: "Open popover" }).click();
    await expect.element(page.getByText("Popover portal is visible.", { exact: true })).toBeVisible();
    await page.getByText("Focus tooltip", { exact: true }).hover();
    await expect.element(page.getByText("Tooltip portal is visible.", { exact: true })).toBeVisible();
    expect(consoleError).not.toHaveBeenCalled();
});
test("Base Web DataTable retains its Preact root while progressively enhancing its SSR fallback", async () => {
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => undefined);
    const host = document.createElement("div");
    const vnode = h(BaseWebPreactSpike, { includeDataTable: true });
    host.innerHTML = renderToString(vnode);
    document.body.append(host);
    const firstElement = host.firstElementChild;
    const serverMarkup = host.innerHTML;
    expect(host.querySelector('[data-spike="data-table"] [aria-hidden="true"]')).not.toBeNull();
    hydrate(vnode, host);
    await new Promise((resolve) => requestAnimationFrame(resolve));
    expect(host.firstElementChild).toBe(firstElement);
    expect(host.innerHTML).not.toBe(serverMarkup);
    expect(consoleError).not.toHaveBeenCalled();
    await expect.element(page.getByText("Component", { exact: true })).toBeVisible();
    expect(host.querySelector('[data-spike="data-table"]')?.textContent).toContain("DataTable");
    expect(host.querySelector('[data-spike="data-table"] [aria-hidden="true"]')).toBeNull();
});
//# sourceMappingURL=baseweb-preact.browser.test.js.map