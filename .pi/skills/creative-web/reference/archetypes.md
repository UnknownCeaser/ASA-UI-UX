# Archetype Briefs

Long-form notes on each of the nine archetypes. Use these to ground generation in concrete moves, not vague adjectives. Each entry supplements the short description in `core/archetypes/index.ts`.

---

## 1. Editorial Kinetic

**The feeling:** You are reading a magazine that knows it's on a screen. Type is architectural. Scroll is choreography.

**What to build:**
- A single hero spread where a Didone (Playfair Display, Bodoni Moda) or display serif (Fraunces, DM Serif Display) sits at 18–26vw and carries the identity alone.
- Chapter structure: numbered sections, drop caps on opening paragraphs, pull-quotes that break the measure.
- Scroll-linked reveals — headlines slide in from edges as they enter viewport; images crossfade between fixed vertical stops.
- Restrained color — B&W as foundation, one warm accent (ochre, terracotta, forest green) used 2–3 times in the whole page.

**What NOT to build:**
- SaaS hero with H1 + subhead + two CTAs.
- Sans-serif system fonts.
- Cards, gradients, drop shadows on decorative elements.

**Sensory anchor:** "Snow Fall" by the NYT. Long reads on The Pudding.

---

## 2. Brutalist Maximalist

**The feeling:** A Bloomberg terminal crashed into a zine. Every square inch is earning its keep.

**What to build:**
- Three or more fonts visible in the same viewport — say a monospace, a condensed grotesque, and a humanist serif, all fighting.
- Raw 1px borders, zero border-radius, zero shadows, zero gradients.
- Primary colors at full saturation (#FF0000, #0000FF, #FFFF00) used as structural fills, not accents.
- Data-table layouts on what should be landing-page content: specs in a grid, pricing as a literal spreadsheet.
- Oversized percentage figures, stock-ticker-style number displays, visible alignment gridlines.

**What NOT to build:**
- py-24 spacing macros. Soft peach backgrounds. Single-column article flow.
- Any `rounded-*` class. Any `shadow-*` class.
- Centered hero with "Trusted by".

**Sensory anchor:** Bloomberg Businessweek covers, Are.na, brutalistwebsites.com entries.

---

## 3. Y2K / Vaporwave

**The feeling:** You time-traveled to a 1999 mall kiosk running Windows 98 SE and it's beautiful.

**What to build:**
- Window chrome around content blocks — title bar with close/minimize/maximize, beveled 2px outer border.
- Chromed/beveled buttons (multi-stop linear-gradient to simulate plastic).
- A `<marquee>`-equivalent ticker (CSS `@keyframes` scrolling a div) in the hero or footer.
- Chromatic aberration on headlines via layered `text-shadow` (-2px 0 red, 2px 0 cyan).
- WordArt-style gradient + outline text as section headers.
- Photography: liminal mall corridors, CGI product renders, early-CGI 3D shapes.

**What NOT to build:**
- Modern system fonts. Subtle animations. Accessibility-first color contrast.
- Flat design anything.

**Sensory anchor:** Cameron's World, Frog 98, "liminal spaces" photography on Tumblr.

---

## 4. WebGL Experience

**The feeling:** The site IS a 3D world. You navigate, not scroll.

**What to build:**
- Full-viewport `<canvas>` mounted by three.js, no surrounding DOM chrome.
- A meaningful scene — product as 3D object, environment as metaphor (a forest for a nature brand, a room for a portfolio).
- Orbit controls OR scroll-linked camera dolly (scroll translates to camera.position.z).
- DOM overlays limited to a cursor hint ("drag to explore") and a scroll affordance.
- Postprocessing: bloom pass, subtle film grain, maybe a depth-of-field blur.

**What NOT to build:**
- A hero video with a 3D object pinned in a corner.
- Traditional navigation chrome on top of the scene.
- A 3D object as decoration with SaaS layout around it.

**Sensory anchor:** Bruno Simon's portfolio, Active Theory case studies, Lusion.

---

## 5. Generative / Procedural

**The feeling:** Code is the artist. The composition is different every time you load.

**What to build:**
- A canvas render loop driven by perlin/simplex noise (use simplex-noise via CDN or inline).
- Particle systems that react to cursor proximity (repel or attract).
- OR a fragment shader (GLSL via WebGLRenderer or raw WebGL2) painting an organic texture as full-bleed background.
- Programmatic color: cycle hue over time, or sample from a chosen palette via HSL math.
- Sparse typography (one headline, minimal body) overlaid on the algorithmic canvas.
- A visible "seed" or "regenerate" affordance so users see the procedural nature.

**What NOT to build:**
- A static particle background as decoration behind a normal landing page.
- Pre-rendered video loops (defeats the point).

**Sensory anchor:** Tyler Hobbs, DEC04D, Generative Hut gallery.

---

## 6. Collage Motion

**The feeling:** An editorial collage scanned from a print magazine, then made to drift and rotate with your scroll.

**What to build:**
- Cutout PNG subjects (people, objects) layered via z-index with realistic drop shadows.
- Torn paper, tape, staple textures as decorative borders.
- Scroll-linked rotation on collage elements: `transform: rotate(calc(var(--scroll) * 8deg))`.
- Parallax drift — foreground/midground/background at different `transform: translateY` multipliers.
- Handwritten annotations (cursive font) overlapping formal type.
- Optional Remotion composition as a 2s hero loop (rendered to MP4/GIF, embedded).

**What NOT to build:**
- Flat cards with thumbnails. Grid-aligned symmetrical layouts.
- "Subtle fade-in on scroll" — motion here is chunky, physical, imperfect.

**Sensory anchor:** Pentagram studio work, It's Nice That feature layouts, Readymag showcases.

---

## 7. Terminal Interactive

**The feeling:** You SSH'd into the site. There is no chrome. There is green text.

**What to build:**
- Single monospace font — IBM Plex Mono, JetBrains Mono, VT323, or Space Mono.
- `#00FF41` on `#000000` (or amber `#FFB000` on `#0B0B0B` for CRT-amber variant).
- ASCII art hero — figlet-style banner, or a hand-drawn ASCII illustration.
- Blinking cursor (`@keyframes blink`), typewriter effect on the headline (`@keyframes typing` + `steps()`).
- Keyboard shortcuts visible inline: `[J]/[K] to navigate`, `[Enter] to select`.
- CRT overlay: 1px horizontal scanlines via `repeating-linear-gradient`, plus a subtle radial vignette.
- Menu as `> ls` style prompt with numbered options.

**What NOT to build:**
- Any sans-serif body text. Any color besides the phosphor hue + off-white + black.
- Rounded corners. Drop shadows. Smooth animations.

**Sensory anchor:** motherfuckingwebsite.com, hackertyper.net, txti.es, `vim` itself.

---

## 8. Glitch / Broken

**The feeling:** The page is failing in slow motion and you can't look away.

**What to build:**
- SVG `<filter>` with `feTurbulence` + `feDisplacementMap` applied to hero type via `filter: url(#glitch)`.
- Chromatic RGB split on headlines — three layered copies offset by a few px in red, green, blue channels.
- Hover-triggered character jitter: `@keyframes` displacing individual letters ±4px in random directions.
- Layout fracture — a keyframe that momentarily misaligns a grid by a few pixels before snapping back.
- Datamosh / compression-artifact background images (JPEG corruption aesthetic — Glitché-style).
- Oversized quotation marks, asterisks, or structural symbols as dividers.

**What NOT to build:**
- A clean site with a small "glitch" animation in one corner. Go all in or don't.
- Static "glitch" as a logo effect. Motion is required.

**Sensory anchor:** Off-White archive site, Glitché, Diesel campaigns, Vaporwave GIFs.

---

## 9. Liquid Text

**The feeling:** Type is alive. Paragraphs bend around shapes. Letters respond to your cursor.

**What to build:**
- pretext mounted and wrapping body copy around a moving SVG shape (a dragon, a blob, anything non-rectangular).
- Cursor-reactive reflow — as the pointer enters a region, the paragraph text reflows around it.
- OR device-tilt letter physics: `DeviceOrientationEvent` drives letters that settle on one side.
- Variable-width lines — each row of text is a different measure, creating a carved silhouette.
- Single serif or display face (Canela, Editorial New, IBM Plex Serif) carrying the whole composition.
- Everything else silent — monochrome, minimal chrome, the text itself is the show.

**What NOT to build:**
- A rectangular text column with a static SVG next to it. That's the web before pretext.
- Decorative typography animation (kerning wiggle). Pretext is about layout, not sugar.

**Sensory anchor:** Pretext's own demos at chenglou.me/pretext. Apple's 2013–2015 typography pages had echoes of this ambition.

---

## Choosing Technique Depth

If the user prompt implies a specific product (a café, an album, a research report), lean the archetype INTO that subject — but do not dilute the archetype. A Brutalist café site should still be brutalist, not "minimalist with one brutalist element." A Liquid Text album page should still be text-led, not a music player with pretext on the tracklist.

When unsure: commit harder. A half-executed archetype is a failed archetype.
