---
style: duotone-riso-photo
tools: [generate_ascii_art]
match: [riso, duotone, earth-riso, editorial, zine, two-colour, print, indie]
summary: A two-ink risograph photo — dither/luminance glyphs swept through the identity tokens via color:"gradient", wrapped in a multiply blend for that overprinted-ink feel.
---

## The look
A photo rebuilt as fine stipple or tonal glyphs, inked in exactly the identity's colours: shadows sit on the darkest token, highlights on the lightest, everything between lerped through the ramp. It reads like a zine page run twice through a riso drum — grainy, slightly humble, unmistakably on-brand. The multiply wrapper lets the page ground bleed through, so the print feels soaked into the paper rather than pasted on.

## The pipeline
1. **Subject** — write a photo brief, 2–5 words, concrete scene + material + lighting ("weathered lighthouse at dusk"). Abstractions sample to speckle.
2. **Invoke** `generate_ascii_art` with `style:"dither"` (the most even, fabric-like stipple — the riso texture) or `style:"luminance"` for a softer tonal read, and `color:"gradient"`. The engine pre-sorts the identity tokens dark→light by Rec. 601 luma and lerps each cell's luminance across those stops (`gradientAt` in ascii-art.ts) — the sweep's extremes ARE the darkest and lightest tokens, which is where the two-ink read comes from. Set `transparent:true` so the ink composites, not a solid block.
3. **Place the placeholder** (`<!--asa-asset:aN-->`) inside an overprint wrapper — multiply is the ink-on-paper blend:
   ```html
   <figure style="mix-blend-mode:multiply; opacity:.92; max-width:520px">
     <!--asa-asset:a1-->
   </figure>
   ```
4. **Slot/aspect** — `3:4` + `scale:"md"` for an editorial figure; `16:9` + `cover:true` + an absolute `inset:0;z-index:0` wrapper (drop the figure, use `opacity:.18; mix-blend-mode:soft-light`) when it's a page-width texture band instead of a hero.

If the identity ramp is wrong for the piece, `color:"palette"` + `retroPalette:"duotone"` swaps to the engine's own two-ink ramp — but that abandons identity coherence; prefer `gradient`.

## Exemplars
When: editorial hero figure, portrait crop, riso stipple in brand inks.
```json
{"tool": "generate_ascii_art", "args": {"subject": "weathered lighthouse at dusk", "style": "dither", "color": "gradient", "aspect": "3:4", "scale": "md", "transparent": true}}
```

When: full-bleed backdrop texture behind a zine spread — faint, on-palette, soft-light over the ground.
```json
{"tool": "generate_ascii_art", "args": {"subject": "hands setting metal type", "style": "luminance", "color": "gradient", "aspect": "16:9", "cover": true, "transparent": true, "scale": "lg"}}
```

When: light-paper zine page with a deliberately dark subject — ink-on-paper silhouette, two-ink hatching.
```json
{"tool": "generate_ascii_art", "args": {"subject": "raven silhouette on wire", "style": "crosshatch", "color": "gradient", "ground": "light", "aspect": "3:4", "scale": "md"}}
```

## Failure modes
- **The "duotone" comes out four-tone mud.** `gradient` sweeps ALL identity tokens (accent/fg/muted/surface) dark→light; if the middle tokens are hueshifted the ramp bands oddly. Fix at the identity level (tokens near one hue axis) or fall back to `retroPalette:"duotone"`.
- **Vista that should read as itself.** `gradient` is a texture mode — a colourful scene collapses onto the tokens. If the photo must read literally, this is the wrong recipe; use `color:"source"`.
- **Bright scene + `ground:"light"` washes out to nothing** — light ground is only for dark, low-key subjects, and it forces an opaque ground (your `transparent` is ignored), killing the multiply overprint.
- **Backdrop clipped to a top slice.** A background without `cover:true` sizes by width and crops at the fold — always pair `cover:true` + `transparent:true` + your own absolute inset-0 wrapper.
