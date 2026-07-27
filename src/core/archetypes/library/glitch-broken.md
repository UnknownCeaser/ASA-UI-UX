---
id: glitch-broken
---

## The world

Born the moment failure got beautiful: a VHS deck chewing tape mid-frame, a cracked LCD blooming rainbow fractures, a corrupted JPEG loading its top third and giving up. It lives in datamosh video art, demoscene crash screens, circuit-bent Speak & Spells, and net-art that screenshots error dialogs like relics. Fashion took it feral — Off-White's quotation-mark scaffolding and Diesel's proudly-broken campaigns treat the mistake as the brand. Its native room is a bedroom studio at 3am: two CRTs, a MiniDV camera, and someone who just discovered the corruption is more interesting than the footage.

## Materials & light

Nothing here is solid; everything is signal. Phosphor glow, magnetic tape dropout, macroblock compression smears, interlace combing, scanline moiré. Light doesn't reflect — it desynchronizes: the red channel arrives 3 pixels early, blue 3 late, the image tearing where the sync pulse failed. Reach for DCT block edges from over-crunched JPEGs, VHS head-switching noise at frame bottom, chroma bleed on saturated reds, the green-magenta ghosting of a bad composite cable. The palette is rgb-split by law: near-black voids where the signal died, and pure channel colors — #FF0044 red, #00FFAA green, #4400FF blue — screaming where it split.

## Type & composition

Type is distressed-glitch: it arrives damaged. Headlines wear three chromatic clones (feDisplacementMap + feTurbulence doing the tearing); characters jitter ±4px on hover, the rasterizer losing lock. The layout is fractured — grid alignment deliberately violated, columns shearing mid-page. But fracture is not chaos: the underlying grid must exist so its violation registers. Oversized quotation marks or slashes act as structural breakers, Off-White style — punctuation as architecture. Whitespace behaves like dead air between dropouts: sudden, uneven, load-bearing.

## Signature moments

The sync-loss hero: a headline that renders correctly for 800ms, then tears into RGB clones and snaps back — the page teaching you it's unstable. The misaligned reload: scrolling past a threshold, a whole section keyframe-fractures and reseats itself 12px wrong, permanently. The hover corruption: product cards whose images datamosh on pointer-enter, macroblocks smearing before resolving. The quotation-mark door: a 40vh "OPEN" in quotes that is the nav trigger. The dead-pixel cursor: a custom cursor that leaves one stuck green pixel behind on every click. The scanline curtain: page transitions that wipe via interlaced horizontal bands rather than fades.

## Ways this world varies

**Analog decay** — VHS warmth, tracking noise, soft tape chroma; nostalgic, almost tender, mid-90s home-movie register. **Digital violence** — hard macroblocks, hex-dump textures, aggressive datamosh; cold, fast, Glitché-app energy. **Fashion-broken** — Off-White/Diesel register: sparse, expensive, one precise fracture on white, irony in quotes. **Terminal haunt** — near-monochrome green-on-black, corruption as ghost signal, slow and eerie rather than loud.

## What mediocre executions get wrong

Constant maximal glitch — if everything shakes always, nothing reads as broken. Skew-everything laziness: a CSS `transform: skew()` on a div is not fracture. Random noise PNG overlays instead of real displacement filters. Corrupting the body copy until it's unreadable — damage the display layer, never the information. And forgetting the straight version: a fracture only lands if the viewer can infer the intact original beneath it.

## Copy voice

Words arrive like intercepted transmissions — clipped, all-caps fragments, quotation marks weaponized around ordinary nouns. "SIGNAL "LOST". GOOD." A stray hex address is punctuation. Sentences prefer to end early
