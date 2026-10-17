# Design studies: business-specific visual language

Studied on 17 October 2026. These are references the user supplied, not templates to clone or
permission to reuse their photographs, copy, logos or claims in other businesses' pages.

## 6ixSummit Labs

Evidence: the local SixthSummitLabs website source and rendered desktop/mobile pages. The public
`https://6ixsummitlabs.com` could not be retrieved by the research browser; findings below describe
the inspected local version, not a verified production deployment.

Source landmarks, relative to that project:

- `src/components/Hero.jsx` and `Hero.css`: large stacked display type, a blue accent phrase, custom
  ridge linework, introductory copy and contact actions arranged as a composed opening.
- `src/components/EraBackdrop.jsx`, `EraBackdrop.css` and `src/hooks/useCursorLens.js`: a continuous
  backdrop of city imagery, tint and scrim, with a cursor reveal treatment for fine pointers.
- `src/components/Process.jsx`: an engagement process described through the expedition/camp metaphor.
- `src/components/Work.jsx`: real project screenshots with clear project names and supporting detail.
- `src/styles/tokens.css`: near-black surfaces, electric-blue brand colour, a display/body/mono type
  relationship and translucent surfaces that admit the shared backdrop.

### Lessons to transfer

The mountain idea has several jobs: identity, hero geometry and process storytelling. The historical
city imagery suggests building and progress; it supplies a second layer of meaning across the page.
Supporting labels establish a precise technical voice while the large headline remains the focus.
Real work makes the studio's offer concrete. Together these choices make the design recognisable
without requiring every section to look the same.

For another business, find its equivalent of that connected motif. Decide which ideas deserve to
carry through several sections and which belong to a single moment. Keep atmosphere subordinate to
readability. Do not prescribe black, blue, mountain lines, a cursor lens or a historical backdrop for
unrelated businesses.

This reference is not an accessibility or performance certificate. The local site has known narrow
layout issues; inspect the outcome at 320px, with keyboard navigation and with reduced motion rather
than copying its behaviour uncritically.

## Akili Development Group

Evidence: [the live homepage](https://akilidevgroup.com/), rendered at desktop and mobile widths.

### Observed design choices

- A large aerial infrastructure photograph creates the opening composition. A darker lower treatment
  supports the overlaid headline; a fine grid and small directional markings extend the engineering
  subject into the interface.
- Playfair Display headlines contrast with IBM Plex Mono labels and supporting information. Warm
  paper surfaces, dark brown text and blue accents create a different atmosphere from 6ixSummit.
- The initial image and headline are followed by a distinct explanatory/action band. The primary
  inquiry action remains easy to find without making the whole hero a generic centred card.
- Subsequent sections vary their visual treatment: image-backed pillars, a ruled expertise strip,
  a dark impact section, service explanations, sector information and named leadership.
- The mobile opening re-crops the image, reflows the headline and compacts navigation. The composition
  retains its material and typographic character at the narrower measure.

### Lessons to transfer

The engineering theme becomes composition, linework, image choice and information hierarchy. Specific
services and visible leadership support the inquiry action. Section changes create a rhythm while
the type and material vocabulary keep the page coherent.

For a different trade, choose equally relevant subject matter and a deliberate contrast between
display and supporting type. Structure service information around how customers evaluate that trade.
Do not copy a coordinate overlay, an infrastructure photo, serif/mono pairing or a bilingual control
unless it serves the actual business and the requested functionality exists.

## Synthesis

Learn the relationship **business cue → visual vocabulary → composition → useful action**.
The references differ in palette, imagery and type but both carry a coherent idea through changing
section structures. A new concept should have its own such relationship. Use these studies as
evidence for decisions, not as a requirement for more animation, a particular palette or a fixed
sequence of sections.
