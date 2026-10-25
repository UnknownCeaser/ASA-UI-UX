---
name: asa-page
description: Design and build distinctive websites and homepages with ASA's V5-style freeform composition, optional identity tokens and media, and browser review. Use for custom landing pages and conversion pages (booking, inquiry, signup), editorial sites, multiple homepage concepts, or a pre-launch review of an existing page's layout, copy and launch readiness; also supports existing governed V7 PageDocuments when explicitly required.
---

# ASA Page

Use **V5-style freeform composition by default**: the coding agent authors the actual HTML/CSS/JS
or the project's native components. ASA supplies useful aesthetic knowledge, tokens, media and
review tools; its V7 component catalogue does not set the limits of the design.

This changes the skill's authoring workflow. It does not check out an ASA branch, roll back an
application, or run ASA's model-backed generation service. That service is a separate integration.

## Establish a direction, then compose

- Start with the business: its offer, customer, existing logo, colours, imagery, services and primary
  action. Distinguish observed brand cues from proposed design ideas. Preserve an existing logo as
  an original asset; colour and typography exploration should not silently redraw or recolour it.
- When the page exists to win one action (a booking, inquiry, trial or signup), read
  [conversion pages](references/conversion.md) for intake, page shape, the argument and launch
  readiness. It shapes the content order, not the visual style.
- For business-homepage concepts, read [reference studies](references/design-studies.md) and
  translate the lessons from 6ixSummit Labs and Akili: composition, material texture, photographic
  grading, depth and purposeful interaction. Inspect any additional supplied references in the
  browser, including their interactive states. Make these principles visible in the result.
- Establish a concise direction: atmosphere, type relationship, content hierarchy, material or image
  treatment, and a recognisable visual idea. Use **asa-identity** when its dossiers or token resolver
  help. An existing brand or a well-supported custom direction can stand on its own.
- For business homepages, read [art direction and imagery](references/art-direction.md) before
  authoring. Resolve actual media assets alongside the direction. A logo enlarged inside a
  decorative shape is not a substitute for showing the business's subject, materials or work.
- Compose around the actual content. Write custom sections, crops, grids, overlaps, diagrams and
  interactions where they serve the business. A repeated hero → card grid → statistics → CTA spine
  should earn its place; it is not the default contract. Do not invent statistics to fill a section.
- Make one motif develop across the page: it can shape imagery, section transitions, navigation,
  process explanations or typography. It need not be an animation. Do not merely repeat an icon.
- Plan the page as an art-directed environment. Decide its focal hierarchy, material quality,
  photographic tone, section rhythm and interaction vocabulary together. Custom masks, layered
  photography, tactile surfaces, pointer reveals and motion are available design tools. Explore
  them when they serve the brief; select a coherent treatment rather than a fixed effect bundle.

For several concepts, read [concept development](references/freeform-authoring.md). Make their
composition, storytelling or interaction meaningfully different while retaining the business facts
and original logo. When asked to preserve a palette in one concept, verify it on the rendered page;
passing palette values to a resolver does not establish that they survived the final CSS.
Compare the concepts with their names and colours mentally removed. Their image placement, type
hierarchy and section silhouettes should still distinguish them. Also compare across businesses
in a batch; do not reuse one composition with a different trade name.

## Build in the deliverable's native format

For an existing site, work with its framework and conventions. For a standalone concept, author an
editable `index.html` with local assets, or a small project when its behaviour warrants one.
Use semantic markup and keep real contact actions operable. Write content for the business's customer,
not the generation system. Unconfirmed hours, addresses, reviews, prices and claims stay unconfirmed.

Use **asa-media** for a relevant procedural treatment, including its live fragment where appropriate.
Original business assets, public-domain/openly licensed imagery, licensed stock and generated
conceptual imagery are all available choices. ImageGen is optional; mix sources for the direction
and quality required, retaining source/licence provenance and any required credit in the page.
Its `lens` and `screen-fx` engines can support image exploration and tonal treatments; author custom
CSS/SVG/canvas behaviour when the intended experience calls for it. If a live effect is part of the
direction, deliver and exercise that behaviour, not only its still capture. Keep a strong static
composition for touch, keyboard and reduced-motion use.
Use the available **vectorcraft-draw** skill for editable proposed identity artwork or illustrations
when it suits the brief. An existing logo is an input to preserve. Choose other media tools when
they better serve the requested asset; no effect or provider is mandatory.

## Render, inspect, refine

Capture standalone HTML and its local assets:

```bash
bash <skill-dir>/scripts/preview.sh ./concept/index.html ./review
```

Or inspect an already-running local app:

```bash
bash <skill-dir>/scripts/preview.sh http://127.0.0.1:5173/ ./review
```

The helper writes 320/390/768/1440px screenshots and `findings.json`; it checks overflow, broken
local resources, fragment targets, duplicate ids, missing control names and measurable text contrast.
Remote resources are blocked by default; bundle them locally or explicitly allow their origin with
`--allow-origin https://fonts.example.org`. Use `--motion` for a second capture with normal motion.
When the brief requires content imagery, add `--require-content-image`. This checks for a loaded,
substantial local image or explicitly marked illustration near the opening at every viewport;
logos, icons and gradients do not satisfy it. See the imagery reference for supported markup.
Placeholder copy (Lorem ipsum, "John Doe", "Acme") is always a finding. For a page meant to go live,
add `--require-launch-ready` so missing title, meta description, `og:image`, favicon, `lang`,
`<main>`, single `h1` and skip link become findings. The report also lists stock phrases under
`launch.copyReview` and one-word last lines in headings under each viewport's `headingOrphans`;
these are review prompts, not failures.
See [preview details](references/preview.md) for setup, limits and supported options.

Look at the wide and narrow screenshots and the whole page. Check the type, pacing, image quality,
brand treatment and whether the visual idea survives mobile. Exercise navigation, contact actions,
forms and important interactions in a browser; inspect keyboard focus and reduced motion. Fix the
actual layout or behaviour rather than suppressing a finding. A clean report is mechanical evidence,
not a judgement of originality or a complete accessibility audit.
Review art direction separately: business fit, substantive imagery, purposeful type, page rhythm
and a recognisable composition. Return a mechanically clean but interchangeable design for
revision. Record concrete visual evidence and remaining weaknesses rather than declaring it
"premium" or "distinctive" because the automated checks passed.
For business homepages, assess imagery throughout the page using the section-level review in the
art-direction reference. A passing image minimum does not establish enough imagery. Accept a
single-image design only with reasons grounded in that page's content and rendered composition.
Also assess the reference principles in the actual page: texture should have a material role,
grading should unite the photography, and composition should establish clear emphasis and rhythm.
Exercise chosen pointer effects over imagery, headlines and controls, and inspect entry/exit,
normal motion, touch, keyboard and reduced-motion states. Request revision when the claimed visual
idea or interaction is absent, generic or harms reading; names in a direction note are not evidence.

## Existing governed documents

When the user requests V7, or the task is to maintain an existing PageDocument, use
[the governed V7 workflow](references/governed-v7.md) and
[its document contract](references/page-document.md). The existing `page.sh` catalogue, seed,
compile and render commands remain available. Do not route a request for freer composition back
through a fixed PageDocument skeleton.
