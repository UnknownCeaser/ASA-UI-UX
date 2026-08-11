import { test } from "node:test";
import assert from "node:assert/strict";
import { V7PreviewCancelledError, V7PreviewService } from "./preview-service.js";

test("warm preview produces bounded three-viewport evidence and mechanical diagnostics", async () => {
  const service = new V7PreviewService();
  try {
    const html = `<!doctype html><html><body style="margin:0;background:rgb(120,120,120);color:rgb(120,120,120)">
      <main data-asa-node="hero" style="width:1200px"><p>Broken glyph: \uFFFD</p></main>
    </body></html>`;
    const preview = await service.preview(html);
    assert.equal(preview.viewports.length, 3);
    assert.ok(preview.bytes > 0 && preview.bytes <= 4_000_000);
    assert.match(preview.digest, /^sha256:[a-f0-9]{64}$/);
    assert.ok(preview.diagnostics.some((item) => item.code === "overflow"));
    assert.ok(preview.diagnostics.some((item) => item.code === "alignment" && item.nodeId === "hero"));
    assert.ok(preview.diagnostics.some((item) => item.code === "contrast"));
    assert.ok(preview.diagnostics.some((item) => item.code === "glyph"));

    const inspection = await service.inspect(html, "hero", "wide");
    assert.equal(inspection.nodeId, "hero");
    assert.ok(inspection.bytes > 0 && inspection.bytes <= 2_000_000);
    assert.equal(typeof inspection.computed.zIndex, "string");

    const controller = new AbortController();
    const pending = service.preview(`<!doctype html><html><body>${"<section data-asa-node='load'>capture load</section>".repeat(4_000)}</body></html>`, controller.signal);
    setTimeout(() => controller.abort(), 50);
    await assert.rejects(pending, V7PreviewCancelledError);
    const recovered = await service.preview("<!doctype html><html><body><main data-asa-node='ok'>Recovered</main></body></html>");
    assert.ok(recovered.bytes > 0, "cancellation closes only its context; the warm browser remains usable");
  } finally {
    await service.close();
  }
});
