/**
 * Integrity ratchet for the vendored icon vocabulary. The glyph strings render through
 * dangerouslySetInnerHTML, and the ONLY thing that makes that safe is that they are repo-audited
 * constants an author can never write into — authors select a name from a closed union, and these
 * tests are the audit: geometry elements only, no text, no scripts, no event handlers, no
 * references outside the string itself.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { V7_ICON_GLYPHS, V7_ICON_GLYPH_NAMES } from "./icon-glyphs.js";

test("the vocabulary is exactly the 48 curated names, all mapped", () => {
  assert.equal(V7_ICON_GLYPH_NAMES.length, 48);
  assert.deepEqual(Object.keys(V7_ICON_GLYPHS).sort(), [...V7_ICON_GLYPH_NAMES].sort());
  // The slop tells stay out — curation is a decision, not an accident of the subset.
  for (const banned of ["sparkles", "wand", "rocket", "party-popper"]) {
    assert.ok(!(V7_ICON_GLYPH_NAMES as readonly string[]).includes(banned), `${banned} crept into the vocabulary`);
  }
});

test("every glyph is pure geometry: allowed elements only, nothing executable, nothing textual", () => {
  const ALLOWED = /^(path|circle|ellipse|rect|line|polyline|polygon)$/;
  for (const [name, markup] of Object.entries(V7_ICON_GLYPHS)) {
    assert.ok(markup.trim().length > 0, `${name} is empty`);
    for (const match of markup.matchAll(/<\/?([a-zA-Z][a-zA-Z0-9-]*)/g)) {
      assert.ok(ALLOWED.test(match[1]!), `${name} contains a non-geometry element <${match[1]}>`);
    }
    assert.doesNotMatch(markup, /\bon[a-z]+=/i, `${name} carries an event handler`);
    assert.doesNotMatch(markup, /href|xlink|url\(|<!/i, `${name} references outside itself`);
  }
});

test("glyph markup carries no hardcoded paint — currentColor conditioning is inherited, not pinned", () => {
  // The one-SVG-96-palettes model depends on paint living in CSS or resolving to the inherited
  // ink. `fill="currentColor"` IS that model (lucide uses it for solid dots inside stroke icons —
  // palette's swatches, tag's pin); a literal color would pin one register's ink into all 96.
  for (const [name, markup] of Object.entries(V7_ICON_GLYPHS)) {
    assert.doesNotMatch(markup, /style=/, `${name} carries inline style`);
    for (const match of markup.matchAll(/(?:stroke|fill)="([^"]*)"/g)) {
      assert.ok(["currentColor", "none"].includes(match[1]!), `${name} pins paint: ${match[0]}`);
    }
  }
});
