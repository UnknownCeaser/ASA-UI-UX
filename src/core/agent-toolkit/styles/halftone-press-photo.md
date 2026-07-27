---
style: halftone-press-photo
tools: [generate_ascii_art]
match: [newsprint, halftone, newspaper, editorial, press, broadsheet, riso, print]
summary: A photograph rebuilt as a newspaper halftone screen — one generate_ascii_art call with style:"halftone" (or dither for stipple), inked onto brand or duotone tokens, framed with a caption/credit.
---

## The look
A press photograph as it appears on newsprint: clustered dots that swell in the shadows and thin to pinpricks in the highlights, resolving into the picture at arm's length. Two-ink duotone at most — never full colour — sitting inside a captioned figure like a wire-service cut.

## The pipeline
1. Phrase the subject as a photo brief, 2–5 words with concrete material and lighting ("boxer mid-punch portrait", "harbor cranes at dusk"). Abstractions sample to speckle.
2. One call. Glyph route: `style:"halftone"` for the classic clustered-dot screen, or `style:"dither"` when you want fine Bayer stipple instead. Geometric route: `cellShape:"circle"` renders true SVG halftone dots that scale like print — note `cellShape` OVERRIDES `style`, so pick one.
3. Ink it. `color:"quantize"` snaps every cell to the brand tokens (identity-locked ink); for a strict two-ink press feel use `color:"palette"` + `retroPalette:"duotone"` (or `"sepia"` for aged stock). `retroPalette` is silently ignored without `color:"palette"`.
4. Size per slot: hero/figure = `aspect:"3:4"`, `scale:"lg"`; inline column cut = `4:3`, `md`; full-bleed backdrop = `16:9` + `cover:true` + `transparent:true` inside your own `position:absolute;inset:0;z-index:0` wrapper.
5. Drop the returned placeholder comment inside a press-style figure:

```html
<figure class="press-cut" style="margin:0;border-top:3px solid currentColor;border-bottom:1px solid currentColor;padding:.5rem 0">
  <!-- PLACEHOLDER GOES HERE -->
  <figcaption style="font-size:.75rem;line-height:1.3">Dockworkers at dawn. <span style="opacity:.6">STAFF PHOTO</span></figcaption>
</figure>
```

## Exemplars
When: portrait hero cut for an editorial page, brand-inked.
```json
{"tool": "generate_ascii_art", "args": {"subject": "boxer mid-punch portrait", "style": "halftone", "color": "quantize", "aspect": "3:4", "scale": "lg", "transparent": true}}
```

When: strict two-ink duotone press photo, scalable geometric dots for a poster hero.
```json
{"tool": "generate_ascii_art", "args": {"subject": "harbor cranes at dusk", "cellShape": "circle", "color": "palette", "retroPalette": "duotone", "aspect": "3:4", "scale": "lg"}}
```

When: fine-stipple newsprint texture as a full-bleed backdrop behind a masthead.
```json
{"tool": "generate_ascii_art", "args": {"subject": "city crowd crossing street", "style": "dither", "color": "palette", "retroPalette": "sepia", "aspect": "16:9", "cover": true, "transparent": true}}
```

## Failure modes
- **Full-colour dots break the press illusion.** `color:"source"` keeps the photo's own colours — a colour illustration, not newsprint. Use `quantize` or `palette`+`duotone`/`sepia`.
- **Dots vanish on a light theme.** A bright scene on `ground:"light"` washes out to nothing; keep the default dark ground unless the scene is deliberately low-key (a silhouette reads as ink on paper).
- **Backdrop crops to a top slice.** A background cut without `cover:true` sizes by width and clips at the fold — pair `cover` + `transparent` + the inset-0 wrapper.
- **`style:"halftone"` alongside `cellShape:"circle"`** — `cellShape` silently discards `style`. Choose glyph dots or SVG dots, never both.
