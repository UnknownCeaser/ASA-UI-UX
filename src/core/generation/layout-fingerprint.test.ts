import { test } from "node:test";
import assert from "node:assert/strict";
import { layoutFingerprint } from "./layout-fingerprint.js";

const page = (opts: { sections: number; grid?: boolean; rot?: boolean; img?: boolean; color: string; copy: string }): string => {
  const secs = Array.from({ length: opts.sections }, (_, i) => `<section><h2>${opts.copy} ${i}</h2><p>body</p></section>`).join("");
  const grid = opts.grid ? "<style>.g{grid-template-columns:repeat(3,1fr)}</style>" : "";
  const rot = opts.rot ? '<div style="transform:rotate(-2deg)">x</div>' : "";
  const img = opts.img ? '<img src="/a.jpg" alt="x">' : "";
  return `<!DOCTYPE html><html><head><style>:root{--c:${opts.color}}</style>${grid}</head><body><main><h1>${opts.copy}</h1>${img}${rot}${secs}</main></body></html>`;
};

test("same STRUCTURE with different content + palette → identical fingerprint", () => {
  const a = layoutFingerprint(page({ sections: 3, grid: true, img: true, color: "#111", copy: "Acme" }));
  const b = layoutFingerprint(page({ sections: 3, grid: true, img: true, color: "#eee", copy: "Different words entirely" }));
  assert.equal(a.fingerprint, b.fingerprint, "content/palette must not move the fingerprint");
});

test("different STRUCTURE → different fingerprint", () => {
  const base = layoutFingerprint(page({ sections: 3, grid: true, img: true, color: "#111", copy: "x" }));
  const moreSections = layoutFingerprint(page({ sections: 6, grid: true, img: true, color: "#111", copy: "x" }));
  const noGrid = layoutFingerprint(page({ sections: 3, grid: false, img: true, color: "#111", copy: "x" }));
  const rotated = layoutFingerprint(page({ sections: 3, grid: true, img: true, rot: true, color: "#111", copy: "x" }));
  assert.notEqual(base.fingerprint, moreSections.fingerprint, "section count matters");
  assert.notEqual(base.fingerprint, noGrid.fingerprint, "grid usage matters");
  assert.notEqual(base.fingerprint, rotated.fingerprint, "rotation/layering matters");
});

test("counts are extracted from the markup", () => {
  const s = layoutFingerprint(page({ sections: 4, grid: true, img: true, rot: true, color: "#111", copy: "x" }));
  assert.equal(s.sections, 4);
  assert.equal(s.headings, 1 /* h1 */ + 4 /* h2 per section */);
  assert.equal(s.images, 1);
  assert.equal(s.grids, 1);
  assert.equal(s.rotated, true);
  assert.equal(s.canvas, false);
});

test("fingerprint is deterministic and a short token", () => {
  const html = page({ sections: 2, color: "#111", copy: "x" });
  assert.equal(layoutFingerprint(html).fingerprint, layoutFingerprint(html).fingerprint);
  assert.match(layoutFingerprint(html).fingerprint, /^[0-9a-z]{7}$/);
});

test("distinguishes an SVG-hero (composite) page from a photo page", () => {
  const withSvg = layoutFingerprint('<main><h1>x</h1><div class="hero-svg"><svg viewBox="0 0 1 1"></svg></div></main>');
  const withImg = layoutFingerprint('<main><h1>x</h1><img src="/a.jpg" alt="x"></main>');
  assert.notEqual(withSvg.fingerprint, withImg.fingerprint, "media kind is part of the signature");
});
