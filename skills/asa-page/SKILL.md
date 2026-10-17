---
name: asa-page
description: Design and build distinctive websites and homepages with ASA's V5-style freeform composition, optional identity tokens and media, and browser review. Use for custom landing pages, editorial sites, or multiple homepage concepts; also supports existing governed V7 PageDocuments when explicitly required.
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
- When references are supplied, inspect their rendered pages and relevant interactions. Read
  [reference studies](references/design-studies.md) for lessons from 6ixSummit Labs and Akili.
  Extract the reason a composition works, then translate that reason to this business.
- Establish a concise direction: atmosphere, type relationship, content hierarchy, material or image
  treatment, and a recognisable visual idea. Use **asa-identity** when its dossiers or token resolver
  help. An existing brand or a well-supported custom direction can stand on its own.
- Compose around the actual content. Write custom sections, crops, grids, overlaps, diagrams and
  interactions where they serve the business. A repeated hero → card grid → statistics → CTA spine
  should earn its place; it is not the default contract. Do not invent statistics to fill a section.
- Make one motif develop across the page: it can shape imagery, section transitions, navigation,
  process explanations or typography. It need not be an animation. Do not merely repeat an icon.

For several concepts, read [concept development](references/freeform-authoring.md). Make their
composition, storytelling or interaction meaningfully different while retaining the business facts
and original logo. When asked to preserve a palette in one concept, verify it on the rendered page;
passing palette values to a resolver does not establish that they survived the final CSS.

## Build in the deliverable's native format

For an existing site, work with its framework and conventions. For a standalone concept, author an
editable `index.html` with local assets, or a small project when its behaviour warrants one.
Use semantic markup and keep real contact actions operable. Write content for the business's customer,
not the generation system. Unconfirmed hours, addresses, reviews, prices and claims stay unconfirmed.

Use **asa-media** for a relevant procedural treatment, including its live fragment where appropriate.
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
See [preview details](references/preview.md) for setup, limits and supported options.

Look at the wide and narrow screenshots and the whole page. Check the type, pacing, image quality,
brand treatment and whether the visual idea survives mobile. Exercise navigation, contact actions,
forms and important interactions in a browser; inspect keyboard focus and reduced motion. Fix the
actual layout or behaviour rather than suppressing a finding. A clean report is mechanical evidence,
not a judgement of originality or a complete accessibility audit.

## Existing governed documents

When the user requests V7, or the task is to maintain an existing PageDocument, use
[the governed V7 workflow](references/governed-v7.md) and
[its document contract](references/page-document.md). The existing `page.sh` catalogue, seed,
compile and render commands remain available. Do not route a request for freer composition back
through a fixed PageDocument skeleton.
