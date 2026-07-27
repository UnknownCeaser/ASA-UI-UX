---
tool: generate_ascii_motion
summary: Animate one short line of text as looping ASCII motion (typewriter or glitch) in the identity's accent + mono stack — kinetic headers, dividers, tickers.
---

## What it makes
A self-contained `<pre>` fragment plus a tiny scoped frame-cycler: 36 precomputed text frames looping at 12fps, painted in the design system's **accent** color and **mono family**. It is transparent by construction — the `<pre>` inherits whatever it sits over, so it composites onto heroes, dark panels, paper grounds alike. Under `prefers-reduced-motion` it freezes on the final, fully-resolved frame, so the text always reads. You get back a placeholder comment; drop it exactly where the line should live.

## Choosing the mode
- `effect: "typewriter"` — the line reveals left-to-right over the first stretch of the loop, then holds with a blinking `█` block cursor. Reads as a live terminal session, a drafting callout being keyed in, a prompt awaiting input. Calm, procedural energy.
- `effect: "glitch"` — every non-space character starts as corruption glyphs and probabilistically settles into the true text as the loop progresses; brief flicker before it locks. Reads as signal desync, tape dropout, a transmission resolving. Kinetic, broken energy.
- Omit `effect` — the archetype's signature is used: glitch for the corrupt/kinetic worlds (glitch-broken, cyberpunk-hud, y2k-vaporwave, brutalist-maximalist, webgl, generative, collage), typewriter for everything else (terminal, blueprint, deco, swiss, scenic worlds). Omitting is usually right; override only when the page moment demands the other temperature.
- `scale` — caps the responsive font clamp: `sm` ≈ 28px (ticker/divider), `md` ≈ 40px (section header), `lg` ≈ 64px (hero wordmark).

## Subject phrasing
The `text` IS the rendered glyphs — this engine animates your literal string, one line, whitespace preserved. Omit it and you get the brand name, which is the right hero default. When you do write it, write in the identity's copy voice: terse, machine-verifiable, all-caps-tolerant. Keep it under ~40 characters; a long line shrinks the clamp and reveals slowly.

Good: `SYS.BOOT :: MERIDIAN ONLINE` · `FIG. 3 — ASSEMBLY, EXPLODED`
Bad: `Welcome to our website, we're so glad you're here!` (paragraph, not a signal) · `✨🚀 Launch!! ✨` (emoji aren't in the mono cell grammar and glitch-corrupt poorly)

## Recipes

**Phosphor terminal (terminal-interactive).** A prompt that types itself under the figlet banner — cursor blink is the archetype's heartbeat. Let effect default (typewriter).
```json
{"tool": "generate_ascii_motion", "args": {"text": "> ls ./sections", "scale": "sm"}}
```

**Blueprint / hairline linework (technical-blueprint, data-editorial).** A drawing note keyed in above the title block; typewriter reads as a draftsman annotating. `md` matches dimension-text weight.
```json
{"tool": "generate_ascii_motion", "args": {"text": "REV C — HANDLE RELOCATED PER ECO-114", "effect": "typewriter", "scale": "md"}}
```

**Retro chrome / VHS (y2k-vaporwave, glitch-broken).** The wordmark tearing out of channel noise as the hero — omit text so the brand name resolves from corruption at full size.
```json
{"tool": "generate_ascii_motion", "args": {"effect": "glitch", "scale": "lg"}}
```

**Cyberpunk HUD ticker.** A small glitch line wrapped by the composer in an `.asa-marquee` for a crawling status feed at panel edge.
```json
{"tool": "generate_ascii_motion", "args": {"text": "UPLINK 042 // GRID SECTOR 7 // NOMINAL", "effect": "glitch", "scale": "sm"}}
```

**Painterly scenic (fantasy-mythic, solarpunk).** ASCII motion here is a whispered incantation, not the hero (leave scenery to generate_ascii_art). A short typed epigraph over the vista.
```json
{"tool": "generate_ascii_motion", "args": {"text": "the road remembers", "effect": "typewriter", "scale": "sm"}}
```

**Luxe noir (art-deco-luxe).** Typewriter at header scale — glitch would vandalize the gilt. Keep the copy engraved-plaque terse.
```json
{"tool": "generate_ascii_motion", "args": {"text": "EST. MCMXXIX — THE MERIDIAN ROOM", "effect": "typewriter", "scale": "md"}}
```

## Failure modes
- **Multi-line or paragraph text.** The engine renders one `white-space: pre` line; a 90-character sentence forces the clamp to its 12px floor and the typewriter crawls. Split into two calls or cut to a fragment.
- **Glitch on quiet/luxe identities.** Corruption glyphs on soft-organic or art-deco pages read as a bug, not a mood. Omit effect and trust the archetype default.
- **Using it for imagery.** "a dragon over mountains" as `text` animates those literal words. Scenes, vistas, monograms belong to `generate_ascii_art`; this tool is text-only.
- **`lg` in a ticker or divider slot.** A 64px marquee line dominates the section it was meant to underline. Tickers and rules are `sm`; reserve `lg` for the one hero moment.
- **Fighting the accent.** The fg is always the identity's accent token — placing it over an accent-colored panel makes it vanish. Site it on the bg/surface it contrasts with; the fragment itself paints no background.
