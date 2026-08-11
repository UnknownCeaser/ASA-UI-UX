# Vendored: Lucide icons (subset)

- Source: `lucide-static` v1.28.0 (https://lucide.dev, https://github.com/lucide-icons/lucide)
- License: ISC — full text in `LICENSE` beside this file
- What is vendored: the inner SVG markup of 48 curated glyphs, extracted into
  `src/core/v7/icon-glyphs.ts` as string constants. No runtime dependency on any lucide package.
- Curation rule (from the visual-language plan): a glyph must name a thing or action a governed
  component can honestly reference; AI-slop tells (sparkles, wand, rocket, party-popper) are
  excluded on purpose.
- To update: `npm pack lucide-static`, re-run the extraction against the new tarball, review the
  diff glyph by glyph, and bump the version here. The integrity test in `icon-glyphs.test.ts`
  re-verifies that every string contains only path/circle/rect/line/polyline/polygon elements.
