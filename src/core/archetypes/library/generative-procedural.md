---
id: generative-procedural
---

## The world
Born in two rooms at once: the pen-plotter studio where an AxiDraw drags a Micron pen through ten thousand flow-field strokes overnight, and the demoscene bedroom where a fragment shader must fit in 4KB. It lives in Processing sketchbooks and the mint pages where Tyler Hobbs' Fidenza taught a generation that the artist writes the *distribution*, not the picture. Here people discuss seeds the way photographers discuss light — the artifact is the algorithm, every render one witness of it. Generativehut tutorials and the plotter's starved ink line are its furniture.

## Materials & light
The base material is the framebuffer itself — pixels lit from within, not paper lit from without. GLSL shaders make organic texture the way marble makes veining: domain-warped simplex noise, feedback buffers smearing like wet ink, additive blending blooming where particles crowd. Screen artifacts are welcome — banding in slow gradients, the shimmer of one-pixel strokes, the phosphor trail of a canvas never fully cleared (alpha 0.05 fade, not clearRect). The palette is India ink with one gouache intervention, its accent hue rotating over minutes like light crossing a wall.

## Type & composition
Type is the human signature on machine output: a large serif or display face with real ink-trap character, set sparse over the full-bleed canvas. The algorithm owns the viewport; typography floats in it — few words, generous size, never boxed in a card. Composition is emergent, not gridded: density fields decide where the eye goes; type sits where the field leaves quiet water. Layout stability is deliberately violated — every reload reseeds, and the page visibly admits it.

## Signature moments
The seed reveal: a monospace token ("seed 0x9F3A") in a corner; click it and the composition regenerates before your eyes. The cursor as weather: particles within 120px bend their flow lines like water around a stone. The slow ink-in: strokes draw themselves over four seconds on load, plotter-style. The palette drift: the accent hue rotates ten degrees a minute, noticed only looking back. The headline eclipse: serif counters masked by live shader noise, letters emerging as the field thins. The pause ritual: space freezes the system, offers "save as PNG" — render becomes print.

## Ways this world varies
Plotter-classical: ink-on-cream, hatching and flow fields, near-print stillness, motion only on interaction — the Hobbs register. Shader-maximal: full-viewport GLSL, domain warping, dark ground with a hot accent — DEC04D's cinematic weight. Particle-swarm playful: bright ground, thousands of boids-like agents, the page as terrarium. Data-austere: sparse Perlin lines on near-black, seed hash and frame counter exposed like instrument readouts.

## What mediocre executions get wrong
Decorative particles that ignore the cursor and the seed — a looping video would do the same job. If reloading yields the same picture, it's a screenshot of the idea, not generative work. Rainbow palettes — this world is monochrome with one earned accent, not a hue-cycle disco. Type trapped in a white card over the canvas like a cookie banner. Uniform density: real flow fields have clumps and voids; even spread is the tell of a lazy random().

## Copy voice
Terse, systemic, a little liturgical — the voice of someone trusting the process over the outcome. "Every load is the only one of its kind." "Seed 4471. Refresh to lose it forever."
