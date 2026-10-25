# Design studies: a coherent visual world

Initial study: 17 October 2026. Refreshed 19 October 2026 by inspecting both live homepages at
1440px and 390px, including desktop pointer states. These are the user's references for design
reasoning. Translate their principles to each business rather than cloning their assets or layout.

## 6ixSummit Labs

Evidence: [live homepage](https://6ixsummitlabs.com/), desktop/mobile captures and the local
SixthSummitLabs implementation. The text-retrieval browser could not fetch the site; a Chromium
browser successfully rendered its live page and pointer reveal during the refreshed study.

### Observed relationships

- Historical city imagery is a continuous ground behind the page. Grayscale, contrast and lower
  brightness, a blue blend layer and dark scrims make different photographs read as one atmosphere.
  Fine dot grain adds a consistent surface texture. The imagery is composed beneath the typography
  rather than placed in an isolated stock-photo rectangle.
- Large display type, blue emphasis, quieter supporting copy and strongly coloured contact actions
  establish focal priority. Translucent surfaces and ridge linework provide depth and continuity.
  The mountain mark and contours connect identity to page geometry; current process copy explains
  practical project steps rather than relying on an elaborate expedition metaphor.
- Moving a fine pointer reveals the original photographic colours through a tiled lens. Its
  pixelated edge belongs to the studio's digital character. It creates discovery within imagery
  already present in the composition instead of attaching an unrelated cursor ornament.
- The reveal layer excludes text-line regions, leaving the normal blue ground beneath copy.
  This is an especially useful lesson from the site's contrast revisions: an interactive surface
  can change its appearance while the reading surface remains stable, without text shadows.
- Touch retains the composed graded imagery without a cursor dependency. Reduced motion freezes
  the ambient travel and lens-edge flicker. The static state still carries the identity.

Source landmarks relative to SixthSummitLabs: `src/components/EraBackdrop.jsx`, `EraBackdrop.css`,
`Hero.css`, `src/styles/global.css`, `src/hooks/useCursorLens.js`, `useLensTextMask.js` and
`useParallax.js`. These show layered grading, grain, masks and frame-batched pointer/scroll work.
They are implementation examples, not a requirement to import this React code into standalone HTML.

### Transfer the reasoning

Choose a business-relevant visual ground, give its images a coherent tone, and compose clear
foreground emphasis over it. Let texture and motion deepen that world. For a craft business the
equivalent might be material detail and controlled image exploration; another business may call for
clean daylight imagery and spatial transitions. Preserve legibility throughout the interaction.
The exact blue grade, tiled reveal and historical imagery belong to this reference's identity.

## Akili Development Group

Evidence: [live homepage](https://akilidevgroup.com/) rendered at desktop/mobile widths, including
pointer movement over the aerial hero and computed image/layer styles.

### Observed relationships

- A large highway-interchange photograph supplies the opening's diagonal movement and visual mass.
  The headline sits low over the image, where a warmer dark gradient establishes readable contrast.
  The photograph, type placement and clear action band below it form a single hierarchy.
- The image has restrained contrast/saturation/brightness adjustment and a warm soft-light tint.
  The grading connects it to warm paper-like surfaces, brown text and blue accents. The darkening
  is placed where the headline needs it, preserving detail in the rest of the photograph.
- Fine grid lines and monospaced technical labels extend the engineering subject into the interface.
  Playfair Display headlines provide a deliberate scale and character contrast with IBM Plex Mono.
  Image-backed pillars, ruled information, dark sections and leadership photography vary the rhythm
  without abandoning the shared material and type vocabulary.
- A moving crosshair and changing coordinate/bearing-style readout respond to the pointer over the
  hero. This is a visual surveying metaphor, not evidence of geographic telemetry. It makes the
  engineering language experiential rather than merely adding another static icon.
- On mobile, the aerial image is re-cropped and the large title reflows. The composition remains
  convincing without the desktop pointer effect; it is not just the desktop layout shrunk down.

### Transfer the reasoning

Use the business's subject to determine movement, framing, detail language and interaction. A tool
can inspire how the page responds: inspection, comparison, measuring or exploring material detail.
Give photographs a shared tonal language and use a local scrim when text needs it. The engineering
grid, serif/mono pairing and crosshair are outcomes of this business's subject, not defaults for a
florist, tailor or food shop.

## Apply and review the principles

| Principle | Authoring decision | Evidence the reviewer should inspect |
| --- | --- | --- |
| Composition | Focal hierarchy, visual mass, alignment, negative space, depth and a changing section rhythm | Where the eye goes first, how the image and title relate, and whether full-page/mobile silhouettes remain convincing |
| Texture and material | Relevant grain, weave, paper, metal, photographic detail or deliberate smoothness, with a controlled scale and strength | The visible material role; whether it helps the atmosphere without dirtying copy or becoming generic noise |
| Colour and grading | Surface/ink/accent roles plus a coherent photographic white balance, hue, saturation and tonal range | Images belong together; detail and contrast survive; logos and accurate product/material colours remain faithful |
| Interaction and motion | A behaviour tied to the business's subject and a strong static/touch alternative | Actual pointer/hover/focus/scroll response, entry and exit, readable active states and reduced-motion behaviour |
| Continuity | A motif transformed through image framing, layout, texture, type or behaviour | Several related decisions make a recognisable world; repeating one icon or effect is insufficient |

Record the selected decisions in the concept's art-direction notes before coding, and assess their
actual implementation after rendering. These are dimensions of design judgement, not a requirement
to add grain, a lens and a gradient to every page. A restrained direction can pass with equally
deliberate material, hierarchy and behaviour. Ask for revision when a concept claims a rich visual
world but delivers a generic composition with a stock image and an unrelated hover effect.
