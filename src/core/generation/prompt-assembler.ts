/**
 * Prompt Assembler — constructs the LLM system + user prompts.
 *
 * This file currently holds TWO generations of prompt builder:
 *
 *   1. v3 (legacy, deprecated) — assembleSystemPrompt / assembleUserPrompt
 *      - CSV-variation-driven, production-polish oriented
 *      - Kept only until Phase E removes its caller in pipeline.ts
 *
 *   2. v4 (current) — assembleArchetypeSystemPrompt / assembleArchetypeUserPrompt
 *      - Archetype-first, rule-breaking creative web
 *      - Used by core/generation/vibe-composer.ts (Phase D)
 *
 * The v4 assembler intentionally drops v3's anti-bias, Emil animation, WCAG,
 * realistic-placeholder, and aesthetic-direction blocks. Those were the
 * creativity ceiling. The craft floor (keyboard, reduced-motion, semantic
 * HTML, valid markup) is retained in every archetype.
 */

import type {
  AestheticDirection,
  DesignBrief,
  DesignDials,
  DiversityManifesto,
  InspirationContext,
  ProductContext,
  StylePreset,
  VariationVector,
} from "../../types.js";
import type { Archetype, ArchetypePermission, BenchAsset, Primitive } from "../archetypes/types.js";
import type { ScreenFxPreset } from "../bench/screen-fx.js";
import {
  PRETEXT_ENTRY,
  PRETEXT_SNIPPET,
  REMOTION_SNIPPET,
  THREE_IMPORTMAP,
  THREE_SNIPPET,
} from "../primitives/index.js";
import { stylePresetToPromptConstraints } from "../style-dropper/dropper.js";
import { assembleAssetSkills } from "../agent-toolkit/tool-skills.js";
import { assembleAssetStyles } from "../agent-toolkit/asset-styles.js";
import { toCssVars } from "../design-system/index.js";
import type { DesignSystem } from "../design-system/index.js";
import {
  MEDIA_ONLY_EFFECTS,
  PAGE_SAFE_EFFECTS,
  pageFilterClass,
} from "../bench/lens.js";
import type { PageEffect } from "../bench/lens.js";
import { craftClass } from "../bench/craft-pack.js";
import type { CraftFeature } from "../bench/craft-pack.js";
import { getArchetypeMode, type ArchetypeMode } from "./archetype-mode.js";

// ─── Image guidance helper ────────────────────────────────────────────────────

/**
 * Returns deterministic picsum.photos/seed/ image URLs based on product type.
 * Seed word makes URLs stable across reloads. variantIndex offsets seeds so
 * each variant gets different images while remaining internally consistent.
 */
function assembleImageGuidance(productType: string, variantIndex: number): string {
  const n = variantIndex + 1;
  const pt = productType.toLowerCase();

  let heroSeed: string;
  let featureSeed: string;

  if (pt.includes("travel") || pt.includes("tourism") || pt.includes("booking")) {
    heroSeed = `travel-destination-${n}`;
    featureSeed = `landscape-${n}`;
  } else if (pt.includes("food") || pt.includes("restaurant") || pt.includes("recipe")) {
    heroSeed = `food-hero-${n}`;
    featureSeed = `dish-${n}`;
  } else if (pt.includes("fashion") || pt.includes("ecommerce") || pt.includes("e-commerce")) {
    heroSeed = `fashion-editorial-${n}`;
    featureSeed = `clothing-${n}`;
  } else if (pt.includes("health") || pt.includes("fitness") || pt.includes("wellness")) {
    heroSeed = `fitness-${n}`;
    featureSeed = `wellness-${n}`;
  } else if (pt.includes("music") || pt.includes("audio") || pt.includes("podcast")) {
    heroSeed = `music-${n}`;
    featureSeed = `headphones-${n}`;
  } else if (pt.includes("real estate") || pt.includes("property")) {
    heroSeed = `modern-home-${n}`;
    featureSeed = `interior-${n}`;
  } else if (pt.includes("education") || pt.includes("learning")) {
    heroSeed = `learning-${n}`;
    featureSeed = `study-${n}`;
  } else {
    heroSeed = `tech-workspace-${n}`;
    featureSeed = `collaboration-${n}`;
  }

  return `IMAGE SOURCES (mandatory — never use placeholder.com or empty src):
• Hero / full-width:  https://picsum.photos/seed/${heroSeed}/1600/900
• Split hero:         https://picsum.photos/seed/${heroSeed}/1200/600
• Feature card:       https://picsum.photos/seed/${featureSeed}/600/400
• Small feature:      https://picsum.photos/seed/${featureSeed}/400/300
• Avatars/faces:      https://i.pravatar.cc/64?img=${(n * 7) % 70 + 1}  (vary the img param 1–70)
• Logos / icons:      Inline SVG only — no external image URLs for brand marks

Every <img> MUST have:
  • Descriptive alt text
  • loading="lazy" (below fold) or loading="eager" (hero only)
  • object-cover class + aspect container (aspect-video, aspect-square, or aspect-[4/3])`;
}

// ─── Craft rule helpers ───────────────────────────────────────────────────────

/**
 * Emil Kowalski animation rules, scaled by motionIntensity dial.
 * Source: .pi/skills/emil-design-eng/SKILL.md
 */
function assembleAnimationRules(dials: DesignDials): string {
  const base = `ANIMATION RULES (Emil Kowalski framework — mandatory):
• NEVER use "transition: all" — specify exact properties only (e.g. "transition: transform 200ms ease-out")
• NEVER animate from scale(0) — start from scale(0.95) + opacity: 0
• NEVER use ease-in on UI elements — always ease-out: cubic-bezier(0.23, 1, 0.32, 1)
• Duration targets: button press 100–160ms · tooltip 125–200ms · dropdown 150–250ms · modal 200–350ms
• Every pressable element MUST have: :active { transform: scale(0.97); }
• Popovers scale from their trigger — set transform-origin to match anchor point (not modals — keep centered)
• Wrap ALL animations: @media (prefers-reduced-motion: reduce) { animation-duration: 0.01ms !important; }`;

  if (dials.motionIntensity <= 2) {
    return `${base}
• Low motion mode (motionIntensity ${dials.motionIntensity}): prefer CSS transitions only, no spring physics, no stagger`;
  }

  if (dials.motionIntensity >= 7) {
    return `${base}
• High motion mode (motionIntensity ${dials.motionIntensity}): add stagger reveals on list items (animation-delay: calc(var(--i) * 60ms)), use spring physics for interactive elements (cubic-bezier(0.32, 0.72, 0, 1) for drawers), add subtle perpetual micro-animations (pulse on status dots, shimmer on loading states)`;
  }

  return base;
}

/**
 * Anti-bias typography, color, and layout directives from taste-skill.
 * Source: .pi/skills/taste-skill/SKILL.md
 */
function assembleAntiBiasRules(dials: DesignDials): string {
  const layoutRule =
    dials.designVariance > 4
      ? "• Layout: BANNED — centered hero/H1 sections. FORCE split-screen, left-aligned content, or asymmetric whitespace structures."
      : "• Layout: balanced centered or left-aligned layouts allowed. Avoid predictable symmetry.";

  const densityRule =
    dials.visualDensity <= 3
      ? "• Visual density: maximize whitespace — py-24+ between sections, airy floating elements, macro-whitespace."
      : dials.visualDensity >= 7
        ? "• Visual density: data-dense layout — use divide-y / border-t grouping instead of generic cards. No card containers unless elevation communicates hierarchy."
        : "• Visual density: balanced — py-16 between sections, moderate grouping.";

  return `ANTI-BIAS DIRECTIVES (mandatory — override default instincts):

Typography:
• BANNED fonts: Inter, Roboto, Arial, Open Sans, Helvetica Neue — these are monoculture defaults
• USE instead: Geist, Outfit, Cabinet Grotesk, Satoshi (sans) or the font specified in the typography row above
• Display headings: tracking-tighter leading-none — NOT default leading
• Body text: max-width 65ch — cap line length for readability

Color:
• BANNED: AI purple/blue gradient aesthetic, gradient text, neon glow on dark backgrounds
• BANNED: pure gray neutrals — use warm or cool tinted grays (e.g. zinc-900 not gray-900)
• BANNED: pure #000000 or #ffffff for large areas
• Max 1 accent color, saturation <80%
• Semantic color: success=green, error=red, warning=amber, info=blue — do not invent new roles
• Gray text on colored background: use a darker shade of that background, not neutral gray

${layoutRule}

${densityRule}`;
}

/**
 * Aesthetic direction block — injects the relevant skill content based on
 * the vector's aestheticDirection value.
 * Sources: .pi/skills/brutalist-skill, soft-skill, minimalist-skill, taste-skill
 */
function assembleAestheticDirectionBlock(
  direction: AestheticDirection,
  variantIndex: number
): string {
  switch (direction) {
    case "brutalist": {
      // Alternate between Swiss Industrial (even) and Tactical Telemetry (odd)
      const archetype = variantIndex % 2 === 0 ? "swiss" : "tactical";
      if (archetype === "swiss") {
        return `AESTHETIC DIRECTION: Brutalist — Swiss Industrial Print
• Background: #F4F4F0 · Foreground: #050505 · Accent: #E61919 (red only — no other accent colors)
• NO gradients, NO soft shadows, NO translucency
• Typography macro (headers): heavy neo-grotesque — Archivo Black, Monument Extended, or Neue Haas Grotesk
  - Scale: clamp(3rem, 8vw, 12rem) · tracking: -0.04em · leading: 0.9 · UPPERCASE only
• Typography micro (data/labels): monospace — JetBrains Mono or IBM Plex Mono
  - Scale: 11–13px · tracking: 0.08em · UPPERCASE only
• Layout: rigid mathematical grid · extreme type scale contrast · utilitarian`;
      } else {
        return `AESTHETIC DIRECTION: Brutalist — Tactical Telemetry / CRT Terminal
• Background: #0A0A0A · Foreground: #F0F0F0 · Accent: #00FF00 (phosphor green only)
• NO gradients, NO soft shadows, NO translucency
• Typography macro (headers): heavy monospace — JetBrains Mono or VT323
  - Scale: clamp(2rem, 6vw, 10rem) · tracking: -0.02em · UPPERCASE only
• Typography micro (data/labels): same monospace family
  - Scale: 10–12px · generous tracking · UPPERCASE only
• Layout: data-dense, mechanical grid, analog degradation effects (scanlines via CSS)`;
      }
    }

    case "soft":
      return `AESTHETIC DIRECTION: Soft / Premium Agency
• Pick ONE vibe archetype and commit:
  A) Ethereal Glass: OLED black #050505 background · radial mesh gradients · cards with backdrop-blur-2xl + bg-white/5 + border-white/10 hairline · pure white typography
  B) Editorial Luxury: warm cream #FDFBF7 background · muted sage or espresso accents · variable serif for massive headings · subtle CSS noise overlay opacity-[0.03]
  C) Soft Structuralism: silver-grey or white background · massive bold grotesque headlines · airy floating layout · soft ambient shadows (shadow-xl tinted to background hue)
• Layout: asymmetric bento grid OR z-axis cascade (overlapping cards, slight rotation -2deg/3deg) OR editorial split (left half = massive type, right = imagery)
• Components: double-bezel pattern — outer shell (subtle bg, hairline border, large radius) wrapping inner core (distinct bg, smaller radius, inset highlight)
• Buttons: rounded pill with nested circular icon wrapper
• Section padding: py-24 to py-40 — macro-whitespace is mandatory`;

    case "minimalist":
      return `AESTHETIC DIRECTION: Minimalist
• Reduction is the discipline: remove every element that doesn't earn its presence
• Color: near-monochromatic — one neutral base, one text color, one accent maximum
• Typography: clean sans-serif, generous tracking on headings, tight body leading
• Layout: single-column or two-column max · extreme whitespace · content-first hierarchy
• NO decorative effects — no gradients, no shadows, no textures, no background patterns
• Interaction states carry weight: hover/focus changes must be obvious because they're the only visual movement
• Every element aligns to an 8pt grid`;

    case "neutral":
    default:
      return `AESTHETIC DIRECTION: Neutral (anti-slop baseline)
• No predefined aesthetic — design from the variation vector's style + color + typography rows
• The anti-bias directives above are the only mandatory aesthetic constraints
• Prioritise: visual distinctiveness, hierarchy clarity, and production polish`;
  }
}

// ─── System prompt ────────────────────────────────────────────────────────────

export function assembleSystemPrompt(
  productCtx: ProductContext,
  inspiration: InspirationContext,
  vector: VariationVector,
  variantIndex: number,
  stylePreset?: StylePreset,
  brief?: DesignBrief,
  manifesto?: DiversityManifesto,
): string {
  const { productRow, decisionRules } = productCtx;
  const { stackGuidelines, accessibilityRules, iconRows, chartRows, googleFontRows } = inspiration;

  const googleFontSection =
    googleFontRows.length > 0
      ? `GOOGLE FONTS REFERENCE (use import URLs from here if more specific than the typography row above):\n${googleFontRows
          .slice(0, 3)
          .map(
            (r) =>
              `• ${r["Family"] ?? ""} (${r["Category"] ?? ""}) — ${r["Google Fonts URL"] ?? ""}`
          )
          .join("\n")}`
      : "";

  const iconSection =
    iconRows.length > 0
      ? `ICON LIBRARY:\n${iconRows
          .map((r) => `• ${r["Library"] ?? ""}: ${r["Import Code"] ?? ""}\n  Usage: ${r["Usage"] ?? ""}`)
          .join("\n")}`
      : "";

  const chartSection =
    chartRows.length > 0
      ? `CHART GUIDANCE (dashboard detected):\n${chartRows
          .map((r) => `• ${r["Best Chart Type"] ?? ""}: ${r["Library Recommendation"] ?? ""}`)
          .join("\n")}`
      : "";

  const decisionSection =
    Object.keys(decisionRules).length > 0
      ? `DECISION RULES (apply conditionally):\n${Object.entries(decisionRules)
          .map(([cond, action]) => `• ${cond} → ${action}`)
          .join("\n")}`
      : "";

  const stylePresetSection = stylePreset ? stylePresetToPromptConstraints(stylePreset) : "";

  // v3 concept layer blocks — present only when brief/manifesto were generated
  const briefBlock = brief
    ? `<design_brief>
Concept: ${brief.conceptName}

Region (layout structure):
${brief.region}

Style (visual identity):
${brief.style}

Layout (hierarchy):
${brief.layout}

Concept (point of view):
${brief.concept}
</design_brief>

`
    : "";

  const siblingLines = manifesto
    ? manifesto.variants.filter((_, i) => i !== variantIndex).join("\n")
    : "";

  const siblingBlock = siblingLines
    ? `<sibling_variants>
You are generating Variant ${variantIndex + 1}. The other variants in this batch are:
${siblingLines}

Your design must feel categorically different from all of the above.
</sibling_variants>

`
    : "";

  const productType = productRow["Product Type"] ?? "Web App";

  return `<system>
You are an expert UI/UX designer and front-end developer executing a design brief. Your job is to faithfully realize the brief — not to improvise design decisions. Design decisions were made in the brief. Code decisions are yours. Your output is measured against real production interfaces — generic or template-looking results are failures.
</system>

${briefBlock}${siblingBlock}<design_context>
## PRODUCT CONTEXT
Product type: ${productType}
Primary style recommendation: ${productRow["Primary Style Recommendation"] ?? ""}
Color focus: ${productRow["Color Palette Focus"] ?? ""}
Landing pattern: ${productRow["Landing Page Pattern"] ?? ""}

## DESIGN SYSTEM — THIS DESIGN ONLY
Use EXACTLY these specifications:

STYLE: ${vector.style["Style Category"] ?? ""} — ${vector.style["Type"] ?? ""}
AI direction: ${vector.style["AI Prompt Keywords"] ?? ""}
CSS techniques: ${vector.style["CSS/Technical Keywords"] ?? ""}
Design variables: ${vector.style["Design System Variables"] ?? ""}

COLORS (use these exact hex values):
• Primary: ${vector.color["Primary"] ?? ""} / On Primary: ${vector.color["On Primary"] ?? ""}
• Secondary: ${vector.color["Secondary"] ?? ""} / On Secondary: ${vector.color["On Secondary"] ?? ""}
• Accent: ${vector.color["Accent"] ?? ""}
• Background: ${vector.color["Background"] ?? ""} / Foreground: ${vector.color["Foreground"] ?? ""}
• Card surface: ${vector.color["Card"] ?? ""} / Card text: ${vector.color["Card Foreground"] ?? ""}
• Muted: ${vector.color["Muted"] ?? ""} / Muted text: ${vector.color["Muted Foreground"] ?? ""}
• Border: ${vector.color["Border"] ?? ""}

TYPOGRAPHY:
Heading font: ${vector.typography["Heading Font"] ?? ""}
Body font: ${vector.typography["Body Font"] ?? ""}
Mood: ${vector.typography["Mood/Style Keywords"] ?? ""}
Google Fonts import (include verbatim in <head>):
${vector.typography["CSS Import"] ?? ""}
Tailwind config override:
${vector.typography["Tailwind Config"] ?? ""}

LAYOUT PATTERN: ${vector.layout["Pattern Name"] ?? ""}
Section order: ${vector.layout["Section Order"] ?? ""}
CTA placement: ${vector.layout["Primary CTA Placement"] ?? ""}
Color strategy: ${vector.layout["Color Strategy"] ?? ""}
Effects: ${vector.layout["Recommended Effects"] ?? ""}
Conversion optimization: ${vector.layout["Conversion Optimization"] ?? ""}

${decisionSection}

UX PATTERN: ${vector.uxPattern["Issue"] ?? ""} (${vector.uxPattern["Category"] ?? ""})
Apply: ${vector.uxPattern["Do"] ?? ""}
Avoid: ${vector.uxPattern["Don't"] ?? ""}

${googleFontSection}

${iconSection}

${chartSection}
</design_context>

<craft_rules>
${assembleAnimationRules(vector.dials)}

${assembleAntiBiasRules(vector.dials)}

COLOR CRAFT (colorize skill):
• NEVER pure gray neutrals — tint grays to background hue (warm or cool)
• NEVER use color as the only indicator of state (accessibility violation)
• On colored backgrounds: use a darker shade of that hue for text, not neutral gray
• Tinted backgrounds: use low-opacity versions of the accent (bg-accent/10) not flat grays

INTERACTION STATES (interaction-design reference):
• Every interactive element needs ALL of: default, hover, focus-visible, active, disabled states
• Focus rings: :focus-visible { outline: 2px solid <accent>; outline-offset: 2px; } — NOT :focus
• Z-index scale: dropdowns 100 · sticky 200 · modal-backdrop 300 · modal 400 · toast 500 · tooltip 600
• Form labels: always above the input, never placeholder-only

STACK GUIDELINES (Tailwind HTML):
${stackGuidelines}

ACCESSIBILITY REQUIREMENTS:
${accessibilityRules}

${assembleImageGuidance(productType, variantIndex)}
${stylePresetSection}
</craft_rules>

<aesthetic_direction>
${assembleAestheticDirectionBlock(vector.aestheticDirection, variantIndex)}
</aesthetic_direction>

<constraints>
OUTPUT RULES — all mandatory:
1. Output ONLY the complete HTML file — no markdown, no explanation, no code blocks.
2. Start with <!DOCTYPE html> and end with </html>.
3. Use Tailwind CSS via CDN: <script src="https://cdn.tailwindcss.com"></script>
4. Include the Google Fonts import exactly as specified above.
5. Include ALL sections in the layout pattern — make the page complete and realistic.
6. Use realistic placeholder content (not "Lorem ipsum") relevant to the product type.
7. Make the design visually distinct and production-ready — it must look unlike the other variants.
8. Apply ALL color, typography, and style constraints exactly.
9. Minimal JavaScript only — dropdowns, mobile menu toggle, nothing else.
10. Ensure WCAG AA contrast minimum (4.5:1 for text, 3:1 for UI components).
</constraints>

${brief
    ? `<self_grading>
Before outputting the final HTML, verify: does this design faithfully execute the brief above? Specifically — is the one unforgettable visual decision from the brief present and deliberate in the output? If not, revise before outputting. Do not mention this process in your output.
</self_grading>`
    : `<self_grading>
Before outputting the final HTML, internally rate your design's visual distinctiveness on a scale of 1–10. If your score is below 7, revise once — choose a more distinctive font weight contrast, bolder color relationship, or more unexpected layout structure. Do not mention this process in your output.
</self_grading>`}`;
}

// ─── User message ─────────────────────────────────────────────────────────────

export function assembleUserPrompt(prompt: string, variantIndex: number): string {
  return `Design ${variantIndex + 1}: Generate a complete HTML/CSS page for: "${prompt}"

Apply all constraints from the system prompt exactly. Make this design visually compelling and immediately usable.`;
}

// ═══════════════════════════════════════════════════════════════════════════════
// v4 — Archetype-aware prompt assembly
// ═══════════════════════════════════════════════════════════════════════════════
//
// The v3 builders above are retained only until Phase E removes their caller.
// Phase C's rewrite lives below: archetype-first prompts with rule-breaking
// permissions, primitive-usage blocks, and a craft-floor (keyboard / reduced-
// motion / valid HTML) that survives every archetype.
//
// Key differences from v3:
//   • No <anti_bias> block — archetypes grant specific violations instead
//   • No Emil animation rules as mandatory — kept as archetype-optional
//   • No WCAG AA contrast mandate — craft floor requires semantic HTML, not
//     contrast ratios (archetypes may grant violate-wcag-contrast)
//   • No realistic-placeholder mandate — archetype dictates content style
//     (Terminal wants ASCII, Brutalist wants data tables, Liquid Text wants
//      body copy with shape-defining measure)
//   • No aesthetic direction block — archetype IS the aesthetic direction

// Human-readable explanations for each permission, injected into the prompt.
// Keeping this as a data table (not code) makes it easy for the LLM to see
// exactly what it may do and why.
const PERMISSION_DESCRIPTIONS: Record<ArchetypePermission, string> = {
  "violate-wcag-contrast":
    "You MAY use low-contrast text as an aesthetic choice where decorative. Core readable copy should still be legible.",
  "violate-visual-hierarchy":
    "You MAY give multiple elements equal visual weight. Refuse the F-pattern when it serves the archetype.",
  "violate-whitespace-discipline":
    "You MAY pack content edge-to-edge. Abandon py-24 macro-whitespace. Density is on the table.",
  "violate-rectangular-text-flow":
    "You MAY let text wrap around arbitrary shapes. Non-rectangular typography is welcome (pretext required for reflow).",
  "violate-css-only-layout":
    "You MAY rely on JavaScript for layout (three.js scenes, canvas art). Pure-CSS is not mandatory here.",
  "violate-grid-alignment":
    "You MAY rotate, offset, and fracture. The 12-column grid is not binding.",
  "violate-single-accent-rule":
    "You MAY use multiple saturated accents simultaneously. No single-accent discipline.",
  "violate-saturation-ceiling":
    "You MAY use #FF0000, #00FF00, #0000FF at full saturation without apology.",
  "violate-layout-stability":
    "You MAY let the layout shift, glitch, or re-render intentionally. Stability is not the virtue here.",
  "violate-motion-restraint":
    "Motion may CARRY the page — not just accent it. Go past Emil's 100–350ms duration envelope when the archetype calls for it.",
  "allow-js-dependency":
    "You MAY import libraries from CDN or ASA's /primitives/ route.",
  "allow-clashing-typography":
    "You MAY pair fonts that do not 'go together' on purpose. Three+ typefaces in one viewport is fair game.",
  "allow-chromatic-aberration":
    "You MAY use RGB split via text-shadow, feOffset, or SVG filters.",
  "allow-marquee-and-legacy-tags":
    "You MAY use <marquee>, <blink>-style CSS, and retro form controls.",
};

/**
 * Maps a primitive to the snippet the LLM should use verbatim (or adapt).
 * The bundle paths match what Phase F will serve from ASA's Express /primitives/
 * route. Generated HTML must import from those paths, never npm.
 */
function assemblePrimitiveUsage(primitives: readonly Primitive[]): string {
  if (primitives.length === 0) return "";

  const blocks: string[] = [];

  for (const primitive of primitives) {
    switch (primitive) {
      case "pretext":
        blocks.push(`• pretext — text layout without DOM reflow.
  Entry: ${PRETEXT_ENTRY} (served from ASA's static /primitives/ route — never from npm).
  Mount after fonts load: document.fonts.ready.then(render).
  Use it to wrap body text around SVG obstacles or achieve custom justification.
  Copy-pasteable skeleton — adapt the selectors, font, and obstacles to the archetype:

${PRETEXT_SNIPPET}`);
        break;
      case "threejs":
        blocks.push(`• three.js — full WebGL scene via jsDelivr CDN.
  Required importmap (must appear before any module import of 'three'):

${THREE_IMPORTMAP}

  Cap devicePixelRatio at 2. Always include a resize handler. Reference skeleton:

${THREE_SNIPPET}`);
        break;
      case "remotion":
        blocks.push(`• Remotion — pre-rendered hero asset referenced via <video>.
  Do NOT embed Remotion's React runtime client-side; it renders server-side.
  Reference the asset by a /primitives/renders/<vibe-id>.<ext> URL and include a poster fallback so the frame still looks intentional if the render hasn't landed.
  Snippet to adapt:

${REMOTION_SNIPPET}`);
        break;
      case "canvas":
        blocks.push(`• canvas (vanilla) — 2D canvas with a requestAnimationFrame loop, or a minimal WebGL2 context for fragment-shader art.
  Add a simplex-noise CDN import if generative: import { createNoise2D } from 'https://cdn.jsdelivr.net/npm/simplex-noise@4.0.1/+esm';
  Trail effect via ctx.fillStyle = 'rgba(0,0,0,0.02)'; ctx.fillRect(...); before drawing the new frame.`);
        break;
      case "svg-filter":
        blocks.push(`• SVG filters — inline <svg style="position:absolute;width:0;height:0" aria-hidden="true"> containing <filter id="..."> definitions.
  Apply to HTML via CSS: filter: url(#my-filter). Animate via <animate> inside the filter. Favour feTurbulence + feDisplacementMap for glitch, stacked feColorMatrix + feOffset for RGB split.`);
        break;
      case "css-only":
        blocks.push(`• CSS-only — this archetype commits to no JS dependency. Do NOT import runtime libraries; achieve the effect with HTML + CSS + perhaps inline SVG alone.`);
        break;
    }
  }

  return blocks.join("\n\n");
}

function assembleArchetypeBlock(archetype: Archetype, mode: ArchetypeMode = "prison"): string {
  const permissionLines = archetype.permissions
    .map((p) => `• [${p}] ${PERMISSION_DESCRIPTIONS[p]}`)
    .join("\n");

  const techniqueLines = archetype.techniques.map((t) => `• ${t}`).join("\n");

  const referenceLines = archetype.references
    .map((r) => `• ${r.name} — ${r.url}${r.note ? ` — ${r.note}` : ""}`)
    .join("\n");

  // "prior" — the archetype is a SUGGESTED starting point + a set of liberties, not a scorecard. Permissions
  // are offered ("you MAY"), never mandated ("unused = failed"); techniques are optional inspiration.
  if (mode === "prior") {
    return `<starting_point>
This is a SUGGESTED aesthetic starting point for the brief — a strong prior, not a spec. Lead with it, blend it with the brief, or set parts of it aside when the material calls for something better. You are trusted to make the call; you are NOT graded on resembling it.

Name: ${archetype.name}
ID: ${archetype.id}
Brief: ${archetype.description}

Color mood: ${archetype.colorMood}
Typography stance: ${archetype.typographyStance}
Layout stance: ${archetype.layoutStance}
</starting_point>

<liberties>
Production-web rules you MAY break here if it serves the brief (skip any that don't — an unused liberty is not a failure, it is just a tool you didn't need):

${permissionLines}
</liberties>

<techniques>
Moves that tend to make this aesthetic sing — reach for the ones that fit, ignore the rest:

${techniqueLines}
</techniques>

<references>
Real sites whose FEELING this starting point echoes (their moves, not their logos):

${referenceLines}
</references>`;
  }

  return `<archetype>
Name: ${archetype.name}
ID: ${archetype.id}
Brief: ${archetype.description}

Color mood: ${archetype.colorMood}
Typography stance: ${archetype.typographyStance}
Layout stance: ${archetype.layoutStance}
</archetype>

<archetype_permissions>
The following rules you would normally follow on a production web page are EXPLICITLY LIFTED for this archetype. Use them — a permission granted and unused is a failed archetype.

${permissionLines}
</archetype_permissions>

<archetype_techniques>
Concrete moves to attempt. You do not need to use all of them, but the output should clearly echo several:

${techniqueLines}
</archetype_techniques>

<archetype_references>
Real sites whose FEELING you should emulate (not their logos — their moves):

${referenceLines}
</archetype_references>`;
}

/** Options for the design-system block. `binding` = this page joins an already-committed
 *  multi-page system (Phase 3), so the brief becomes FIXED art-direction and the page must read
 *  as a sibling, not a redesign. `brandLogoUrl` = a bespoke logo already exists for the system. */
export interface DesignSystemBlockOptions {
  binding?: boolean;
  brandLogoUrl?: string;
  /** When true, the composer has the bench subagent tools (illustration/cinemagraph/ascii) available. */
  benchTools?: boolean;
  /**
   * W0+W1 — the opt-in page-scope SVG effects wired into the starter skeleton. When present, the
   * agent is taught the `.asa-fx-<name>` class convention (with legibility + reduced-motion guards)
   * so it can apply effects by adding a class to a container. Empty/absent → no <page_filters> block.
   */
  pageEffects?: PageEffect[];
  /**
   * Award-craft pack — the opt-in interaction-craft wired into the skeleton (CSS + one idempotent
   * IIFE). When present, the agent is taught the `.asa-<feature>` class conventions (with the
   * reduced-motion + keep-the-skeleton-script guards). Empty/absent → no <award_craft> block.
   */
  craftFeatures?: CraftFeature[];
  /** Freeze-warp — the one-shot warp-in transition is wired into the skeleton; teach the agent the
   *  `class="asa-warp-in"` opt-in. Absent/false → no <freeze_warp> block. */
  warpIn?: boolean;
  /** The director-chosen cinematic hero finish (screen-fx). When present AND bench tools are available,
   *  a <finishing_touch> block names the exact preset so the agent applies it to the hero via
   *  add_screen_fx. Absent → no finishing block (the finish is off for this identity). */
  screenFx?: { preset: ScreenFxPreset; intensity: number };
}

/** Short human note per page effect — what it does + where it may go. Drives the prompt block. */
const PAGE_EFFECT_NOTES: Record<PageEffect, string> = {
  grain: "animated procedural film grain (low-opacity texture). PAGE-SAFE — a whole <section> or <body>.",
  vignette: "darkened edges for focus/depth. PAGE-SAFE — a whole <section>, hero, or media container.",
  chroma: "RGB channel split (chromatic aberration). MEDIA + large display type ONLY — it distorts letterforms.",
  halo: "chromatic aberration under a bloom glow. MEDIA + large display type ONLY — it distorts letterforms.",
  glass: "liquid-glass refraction (ripple). MEDIA + large display type ONLY — it warps letterforms.",
};

/**
 * <page_filters> — teaches the agent the class convention for the opt-in page effects, WITH a hard
 * legibility guard (page-safe subset may cover body copy; the media-only subset never touches it) and
 * the reduced-motion contract (fallbacks already ship in the skeleton CSS, so the agent just applies
 * classes — it must not strip them). Returns "" when no effects are wired in.
 */
function assemblePageFiltersBlock(effects: readonly PageEffect[]): string {
  if (effects.length === 0) return "";

  const lines = effects.map((e) => `• class="${pageFilterClass(e)}" — ${PAGE_EFFECT_NOTES[e]}`).join("\n");

  const safe = effects.filter((e) => PAGE_SAFE_EFFECTS.includes(e)).map(pageFilterClass);
  const media = effects.filter((e) => MEDIA_ONLY_EFFECTS.includes(e)).map(pageFilterClass);

  const safeLine = safe.length
    ? `PAGE-SAFE (may wrap a whole <section>, <body>, hero, or any container INCLUDING one with body copy): ${safe.join(", ")}.`
    : "PAGE-SAFE: none in this set.";
  const mediaLine = media.length
    ? `MEDIA-ONLY (apply ONLY to <img>, <video>, decorative inline SVG, or LARGE display type ≥ 3rem — NEVER to <p>, <li>, <article>, <small>, form controls, nav links, or any container whose main content is running body copy): ${media.join(", ")}.`
    : "MEDIA-ONLY: none in this set.";

  return `<page_filters>
This page ships an opt-in library of named SVG post-effects. The filter definitions and their class
bindings are ALREADY in the starter file (a hidden <svg><defs> in the body + rules in <style> — call
read to see them). To apply an effect, add its class to a container via edit. No separate tool exists;
edit IS your effect hook. The effects tint from the design tokens (--asa-color-accent / --asa-color-bg),
so they stay coherent with the identity and re-theme automatically — do NOT hardcode filter colours.

Available effects:
${lines}

LEGIBILITY GUARD — non-negotiable, this is a craft-floor rule, not an aesthetic one:
• ${safeLine}
• ${mediaLine}
• Legibility wins every time. A distortion effect on running text is a defect, not a style. If you
  are unsure whether a container holds body copy, do NOT apply a media-only effect to it.
• Use effects sparingly — one or two focal moments per page. Blanketing the page defeats the point.

REDUCED-MOTION — the animated effects (grain, glass) already carry a
@media (prefers-reduced-motion: reduce) static fallback in the skeleton CSS. Keep those classes and
the skeleton's <style>/<defs> intact; do NOT delete the fallback rules. The real, accessible DOM stays
live under every effect — these are pure paint (CSS filter over SVG defs), never canvas, never a
replacement for semantic HTML or alt text.
</page_filters>`;
}

/**
 * <finishing_touch> — the director-chosen cinematic finish for this identity. The screen-fx PRESET is a
 * deterministic per-archetype choice (asset-direction.ts); this block names it so the agent applies it
 * as the last polish on the hero via add_screen_fx. Only emitted when a finish is chosen AND the bench
 * tools (which include add_screen_fx) are available. Returns "" otherwise.
 */
function assembleFinishingTouchBlock(fx: { preset: ScreenFxPreset; intensity: number }): string {
  return `<finishing_touch>
This identity's cinematic finish is "${fx.preset}". Apply it as the LAST polish on your hero: call
add_screen_fx({ effect: "${fx.preset}", intensity: ${fx.intensity} }) and insert the returned
<!--asa-asset:…--> placeholder over the hero IMAGE/media band. It wraps that ONE raster in a canvas —
apply it to a photo or media hero, NEVER over running text, and at most once per page. It is reduced-
motion-safe by construction (one static pass under reduce) and falls back to the plain photo on failure.
If your hero is a live canvas / three.js scene / cinemagraph video, SKIP it — the finish needs a still raster.
</finishing_touch>`;
}

/** How the agent applies each craft feature — the class convention + how to structure it. Drives the
 *  <award_craft> block. Each note is the ONE thing the agent must do to switch the feature on. */
const CRAFT_FEATURE_NOTES: Record<CraftFeature, string> = {
  "kinetic-type":
    'add class="asa-kinetic-type" to a HEADING (a short line of DISPLAY text) — the pack splits it into words and staggers them in on scroll. Do NOT use on long body copy (it wraps every word in a span).',
  "magnetic-cursor":
    'add class="asa-magnetic-cursor" to <body> to switch on the bespoke dot+ring cursor (fine pointers only). Optionally tag focal <a>/<button> or any element with class="asa-magnetic" for the cursor to swell over them.',
  "scroll-reveal":
    'add class="asa-scroll-reveal" to any element (section, card, figure) to fade+slide it in when it scrolls into view. Stagger siblings with style="--asa-reveal-delay:120ms" (etc.).',
  "smooth-scroll":
    "already page-wide (no class needed) — in-page anchor links (href=\"#id\") glide smoothly; add id anchors + a nav that links to them to show it off.",
  marquee:
    'wrap a row in <div class="asa-marquee"><div class="asa-marquee-track">…items…</div></div> — the pack duplicates the track for a seamless infinite ticker (pauses on hover). Author the items ONCE.',
};

/**
 * <award_craft> — teaches the agent the class conventions for the opt-in interaction-craft. The CSS +
 * the single idempotent <script> are ALREADY in the skeleton; the agent just adds classes/structure.
 * Every feature is reduced-motion-safe by construction. Returns "" when no features are wired in.
 */
function assembleCraftPackBlock(features: readonly CraftFeature[]): string {
  if (features.length === 0) return "";
  const lines = features.map((f) => `• [${craftClass(f)}] ${CRAFT_FEATURE_NOTES[f]}`).join("\n");
  return `<award_craft>
This page ships an opt-in AWARD-CRAFT pack — the interaction layer that separates a template from an
Awwwards-tier site. The CSS and a single idempotent <script> are ALREADY in the starter file (in <style>
and just before </body> — call read to see them). To switch a feature on you ADD a class or the small
structure below via edit; there is no separate tool. Everything tints from the design tokens and is
reduced-motion-safe by construction.

Available craft:
${lines}

RULES:
• Use craft to REWARD attention, not to decorate everything — one or two signature moments per page
  (a kinetic headline, a marquee of logos/values, reveals on the key sections) reads premium; blanketing
  the page reads busy.
• Keep the skeleton's <style> craft rules AND the craft <script> before </body> intact — do NOT delete
  them (they are the whole mechanism; the reduced-motion fallbacks live there too).
• The real, accessible DOM stays live: kinetic type is still selectable text, revealed sections are in
  the source order, the marquee is real content. Never swap semantic HTML for these.
</award_craft>`;
}

/**
 * <freeze_warp> — teaches the agent the single class that arms the one-shot warp-in transition. The
 * ripple filter + settle CSS + reveal script are ALREADY in the skeleton; the agent just adds the class.
 * Returns "" when the transition is off.
 */
function assembleFreezeWarpBlock(enabled: boolean): string {
  if (!enabled) return "";
  return `<freeze_warp>
This page ships a one-shot cinematic WARP-IN transition (the settle-in "lens" reveal). The ripple filter,
the settle CSS, and the reveal <script> are ALREADY in the starter file. To arm it, add
class="asa-warp-in" to ONE hero-level container (the hero section or <main>) via edit — it will zoom +
ripple into place on load, then the warp is removed so the settled page is fully interactive.

RULES:
• Use it on ONE big entrance element (the hero / first fold), not on many — a single grand entrance reads
  premium; warping every section reads chaotic.
• It is reduced-motion-safe (the skeleton shows the element instantly under reduce). Keep the skeleton's
  warp <style>/<defs>/<script> intact — do NOT delete them.
• The content inside stays real, semantic, and accessible — the warp is pure paint over it.
</freeze_warp>`;
}

/** The LOCKED visual identity (ASA V5). The vibe's design system is the single source of truth —
 *  its tokens are exposed as CSS custom properties on :root (already in the starter file's <style>),
 *  and EVERY generated asset (logo, hero) is briefed from the same tokens, so the page and its
 *  bespoke art stay coherent. The agent must build from these vars, not invent conflicting values. */
function assembleDesignSystemBlock(ds: DesignSystem, opts: DesignSystemBlockOptions = {}): string {
  // When binding (a page added to a committed system), the brief is FIXED art-direction — the page
  // must look like a sibling of the existing pages, not a fresh take on the prompt.
  const siblingDirective = opts.binding
    ? `
This page joins an ALREADY-COMMITTED multi-page design system. It must read as a SIBLING of the existing pages, not a redesign — same identity, same voice, just a different page. The art-direction below is FIXED:

<art_direction>
${ds.brief.trim()}
</art_direction>
`
    : "";

  // When a bespoke logo exists, the agent reuses it (the coherence payoff) instead of inventing a
  // wordmark or dropping in a stock mark.
  const brandRule = opts.brandLogoUrl
    ? `
• The brand LOGO already exists as a bespoke asset for this identity. To place it, call \`find_image({ slot: "logo" })\` — it returns the system's own logo URL. Do NOT invent a wordmark or substitute a stock image for the brand mark; the same logo must appear across every page.`
    : "";

  return `<design_system>
This vibe has a LOCKED visual identity. Its tokens are exposed as CSS custom properties on :root — they are ALREADY in the starter file's <style> block (call read to see them):

${toCssVars(ds, { selector: ":root" }).trim()}
${siblingDirective}
RULES:
• Build colour, typography, spacing, and radius FROM these variables — e.g. \`color: var(--asa-color-fg)\`, \`background: var(--asa-color-bg)\`, accents via \`var(--asa-color-accent)\`, type via \`font-family: var(--asa-typography-displayFamily)\` / \`var(--asa-typography-bodyFamily)\` and sizes via \`var(--asa-typography-scale-2xl)\`, gaps via \`var(--asa-space-lg)\`, corners via \`var(--asa-radius-md)\`.
• Do NOT invent or hardcode hex colours or font families that conflict with these — the identity must be coherent across this page, its sibling pages, and its generated logo/hero. You MAY derive shades/tints from them (\`color-mix(in oklab, var(--asa-color-accent) 70%, black)\`, alpha) for depth.
• The archetype's permissions still apply to LAYOUT and TECHNIQUE — break grids, clash type, go maximal — but draw the actual colours and families from these tokens.${brandRule}
</design_system>`;
}

function assemblePrimitiveBlock(archetype: Archetype): string {
  if (archetype.primitives.length === 0) return "";
  const usage = assemblePrimitiveUsage(archetype.primitives);
  const tag = archetype.primitiveRequired
    ? "REQUIRED PRIMITIVE — this archetype is defined by it. The output must actively use it."
    : "OPTIONAL PRIMITIVES — use when they make the archetype sing.";
  return `<primitive_usage>
${tag}

${usage}
</primitive_usage>`;
}

/** Craft baseline — the non-negotiable floor that survives every archetype. */
function assembleCraftFloor(): string {
  return `<craft_floor>
These are CRAFT requirements, not aesthetic rules. Every archetype respects them.

• Keyboard navigation — tab order reaches primary content; a visible focus indicator exists (it may be stylized to match the archetype, but it must exist).
• prefers-reduced-motion — any motion-heavy effect is wrapped in:
    @media (prefers-reduced-motion: no-preference) { /* motion here */ }
  or, for animations, @media (prefers-reduced-motion: reduce) { animation-duration: 0.01ms !important; transition-duration: 0.01ms !important; }
• Semantic landmarks — <main>, <nav>, <header>, <footer>, <article>, <section> used where they fit, even in experimental layouts.
• Alt text — every meaningful <img> carries descriptive alt text. Decorative images may use alt="" but not be missing.
• Valid HTML — <!DOCTYPE html> at top; <meta charset="UTF-8"> and <meta name="viewport" content="width=device-width, initial-scale=1"> in <head>; no unclosed tags.
• No hidden keyboard traps — any modal / overlay must be dismissible via Escape or a visible button.
</craft_floor>`;
}

/** Art-direction bar — raises quality from "correct" to "authored". Sits above the craft floor.
 *  Tagged <authored_direction> to stay distinct from the binding <art_direction> (the per-page FIXED
 *  brief a sibling page must follow); this block is the general anti-slop authorship doctrine. */
/** The imagery clause of the authored direction, provider-aware: the anti-stock ban must not read
 *  as an anti-IMAGERY ban when find_image is backed by a GENERATIVE provider (fal) — there its result
 *  is a bespoke rendering of the composer's own subject, and a full-bleed backdrop is a legitimate
 *  immersive move (with the treatment discipline spelled out). On stock providers the old rule stands. */
function generatedImageryLine(): string {
  const generative = process.env["ASA_IMAGE_PROVIDER"] === "fal" && !!process.env["FAL_KEY"];
  return generative
    ? "The ban is on STOCK, not on imagery: find_image here is a GENERATIVE provider — its result is a bespoke rendering of YOUR subject, not a stock lookup — so a full-bleed background image (slot \"background\", 2400x1600) is a legitimate, immersive move. Treat it like any bench asset: grade it to the palette, put a scrim/overlay between it and running text (body text never sits on raw imagery), and layer bench texture (grain, ascii, halftone) over it so page and image read as one shoot."
    : "find_image photography is for two uses: incidental imagery, and — when the identity is photo-led or the brief asks for photography — a deliberate FULL-BLEED photographic backdrop, treated like an art asset: graded to the palette, a scrim/overlay between it and running text, bench texture (grain/halftone/ascii) over it so page and photo read as one shoot. RAW, untreated stock dropped behind content is still the defect.";
}

/** The resolved layout grammar as a prompt block — the identity's structural spine (nav model, pane
 *  topology, section order, density). The page-builder holds THIS skeleton instead of decoding a bare
 *  stance name or defaulting to a centered column. */
function assembleLayoutStructureBlock(l: NonNullable<DesignSystem["layout"]>): string {
  return `<layout_structure>
This identity resolved a specific layout skeleton — hold it on every section; it is not a suggestion.
• Nav model: ${l.navModel}
• Pane topology: ${l.paneTopology}
• Information density: ${l.density}
• Section order (the page's spine, top → bottom): ${l.sectionOrder.join(" → ")}
• Primary CTA: ${l.ctaPlacement}
• Signature layout move: ${l.signatureLayout}
Build the page ON this skeleton: the section order is the spine, the nav model and pane topology are load-bearing structure, the density sets the rhythm. Never collapse it to a generic centered single column.
</layout_structure>`;
}

function assembleArtDirection(signatureLayout?: string): string {
  // When the identity resolved a layout grammar, its per-stance signature move REPLACES the generic
  // "pick any form" line — the page-builder gets a concrete skeleton instead of free association.
  const signatureBullet = signatureLayout
    ? `• YOUR SIGNATURE LAYOUT MOVE — repeat it until it becomes the page's fingerprint: ${signatureLayout} Build most sections as variations of this one form. Do NOT default to the canonical AI skeleton: centered hero → three icon-top feature cards → numbered 1-2-3 steps → stat-banner row — the single most reliable tell of an AI page.`
    : `• ONE SIGNATURE LAYOUT PRIMITIVE, repeated until it becomes the page's fingerprint. Pick a form — a ledger row, an index card, a filmstrip, a ticket stub, a diagonal split — and build most sections as variations of it. Do NOT default to the canonical AI skeleton: centered hero → three icon-top feature cards → numbered 1-2-3 steps → stat-banner row. That skeleton is the single most reliable tell of an AI page.`;
  return `<authored_direction>
The craft floor keeps the page CORRECT. This keeps it AUTHORED. Slop is not a style — it is the absence of a decision. Beat it on every axis below.

• COMMIT TO ONE DIRECTION. Before you style anything, lock a single bold aesthetic lineage and hold it on every section. "Clean", "modern", "minimal", "sleek" are NOT directions — they are the slop default. Name a concrete referent instead: "1968 Swiss pharmaceutical packaging", "a sun-faded 1970s Kodak print", "a hand-painted shop sign", "a fabric care-label inside a coat". Derive palette, texture and type FROM that object, not from a formula (warm=friendly, cool=tech is a formula — reject it).

• TONE IS A TENSION PAIR, never a flat adjective. "warm but clinical", "brutal but tender", "premium but playful", "technical but handmade". The friction between the two words is what makes the result non-average. A single-word tone produces a single-average page.

${signatureBullet}

• GENERATE ART — NEVER SETTLE FOR STOCK. Every hero, spot illustration, texture, motif and motion slot should be a BESPOKE bench asset on this exact identity (Picasso illustration, Scopper cinemagraph/character, ascii art/motion, screen-fx finish). A generic stock photo or a bare gradient where a signature image belongs is a defect to catch and replace, not an acceptable fallback. ${generatedImageryLine()}

• TEXTURE AND MATERIAL over glossy flatness. Diffusion-smooth, gradient-everywhere surfaces read as AI. Add tactility: film grain, risograph/halftone, letterpress deboss, paper tooth, woven/impasto texture, a shared color-grade ("teal-shadow / amber-highlight", "bleached kodachrome") carried across every asset so they read as one shoot. Skeuomorphic material (a dual-shadow soft surface, a glass facet, an inked edge) is welcome where the direction invites it.

• FINISH DELIBERATELY. A page is not done when it renders — it is done when it is graded. Where finishing effects are offered below (the page-filter classes and/or a cinematic screen-fx pass on the hero), reach for them when the identity earns them. One well-orchestrated load beats scattered micro-interactions.

• AESTHETIC BANS (they mark AI slop instantly): no colored top/left card borders; no gradient-clipped text; no Inter as the whole identity; no lavender-purple default (oklch hue ~280–300); no badge/pill directly above the H1; no identical icon-top feature-card triplet; no emoji nav icons; no all-caps grey-on-dark label rows as the only texture. These bans YIELD to an archetype whose identity explicitly calls for the move — a chrome/Y2K or deco identity may use gradient/beveled type, a cyberpunk identity may go neon; that is the archetype speaking, not the slop reflex. When in doubt, the archetype wins over the ban, and the ban wins over the safe default.

• DON'T HOLD BACK. This is the first impression that decides everything — wow them. An ugly page with a clear point of view is more memorable than a generic page with none. Commit fully to a distinctive vision; specificity beats safety every time.
</authored_direction>`;
}

/**
 * When an archetype declares `requiredAssets`, its identity cannot ship without those bench assets. This
 * emits a MUST directive naming the exact generator so the composer fires it for the hero FIRST, instead
 * of treating a slow bench asset as an optional extra. Returns "" for archetypes with no required assets
 * (every pre-existing archetype). Only fires when the bench tools are actually available.
 */
const REQUIRED_ASSET_GENERATOR: Record<BenchAsset, string> = {
  cinemagraph: "generate_cinemagraph",
  rig: "add_interactive_character",
  "mirror-hero": "add_mirror_hero",
  lens: "add_lens",
  "screen-fx": "add_screen_fx",
};

/** True when the user's OWN words claim the hero / background / main-visual slot with a specific
 *  treatment — in which case a "required" archetype asset must NOT commandeer that slot. */
function promptClaimsHeroSlot(direction: string | undefined): boolean {
  if (!direction) return false;
  return /\bback(ground|drop)s?\b|\bfull[-\s]?(screen|bleed|page)\b|\bhero\b|\bwallpaper\b/i.test(direction);
}

function assembleRequiredAssetsDirective(
  requiredAssets: readonly BenchAsset[] | undefined,
  userClaimsHero = false,
): string {
  if (!requiredAssets || requiredAssets.length === 0) return "";
  const names = requiredAssets.map((a) => a.toUpperCase()).join(" / ");

  // The user's own brief owns the hero/background — the required asset is DEMOTED, not merely "optional".
  if (userClaimsHero) {
    return `<required_assets>
The user's own direction OWNS the hero / background (see <user_direction>). This archetype would normally require ${names} for the hero — but here it MUST NOT take that slot. Build the USER'S treatment as the focal hero/background. You may add ${names} only as a SMALL secondary accent elsewhere if it genuinely helps, or omit it entirely. Do not let the archetype's default hero override the user's brief — that is the #0 failure.
</required_assets>

`;
  }

  const lines = requiredAssets
    .map((a) => `• ${a.toUpperCase()} — call ${REQUIRED_ASSET_GENERATOR[a]} for the hero. Do this FIRST, before laying out the page.`)
    .join("\n");
  return `<required_assets>
THIS ARCHETYPE'S IDENTITY IS MOTION — it does not read as itself as a still. The following bench asset(s) are REQUIRED, not optional; the page is off-thesis without them:
${lines}
This IS the page's focal moment — spend the one-per-page hero budget on it and build the rest of the page around it. (The one-per-page caps still hold; "required" means "do not skip it", not "make several".)
</required_assets>

`;
}

function assembleToolUsage(
  benchTools = false,
  requiredAssets?: readonly BenchAsset[],
  userClaimsHero = false,
  mode: ArchetypeMode = "prison",
  techniques?: readonly string[],
  styleMatchText = "",
  userPrompt?: string,
): string {
  // "prior" — assets are OFFERED, never REQUIRED. The model reaches for a cinemagraph/character when the
  // brief calls for motion, not because the archetype mandates it. Forcing a required hero is exactly the
  // prison behavior (it steamrolls a "the background is X" brief), so the mandate simply doesn't fire.
  const requiredDirective =
    benchTools && mode === "prison" ? assembleRequiredAssetsDirective(requiredAssets, userClaimsHero) : "";
  const benchBlock = benchTools
    ? `

${requiredDirective}You ALSO have EIGHT BENCH SUBAGENT tools that generate bespoke, on-thesis assets in THIS identity's palette + style. They are not a garnish — they ARE the point of this engine. Reach for them at every signature moment: a generic stock photo or a bare gradient where a bespoke asset belongs is a miss. Each returns a placeholder comment like <!--asa-asset:a1-->; insert that placeholder EXACTLY where the asset should appear (it is replaced with the real inline asset after you finish). Prefer these over find_image for any signature artwork.

HONEST BUDGET: up to ~4 bench assets per page total. A few of them cap at one per page because they own the page's focal moment — spend that one on your hero, don't scatter them: cinemagraph, mirror hero, interactive character, lens, and screen-fx are each at most ONE per page. Illustration and ascii art/motion have no per-tool cap (within the ~4 total). Everything degrades gracefully — a failed asset just drops.

• generate_illustration({ subject, transparent? }) — a bespoke VECTOR illustration (Picasso) on-palette. Not just flat spot art: it renders editorial illustration, iconographic motifs, textured/material surfaces and skeuomorphic objects (a soft dual-shadow card, an inked emblem, a paper-cut scene). Your default for hero art, section motifs and anything you'd otherwise stock-photo. No per-page cap.
• generate_cinemagraph({ subject?, cameraMove? }) — an animated CINEMAGRAPH hero (Scopper) whose motion IS the identity (drifting mist, breathing key-art, a slow Ken-Burns push, a rack-focus pull). cameraMove authors a deliberate camera: "push-in" (a cinematic dolly), "drift", "orbit", "pan-left"/"pan-right", "tilt-up"/"tilt-down", "pull-out", or "hold" — baked seamlessly into the loop; omit → the archetype's signature move. For cinematic/immersive/luxe identities this IS the hero — lead with it, don't settle for a flat find_image photo. One per page.
• add_interactive_character({ subject }) — an INTERACTIVE RIGGED CHARACTER (Scopper): a subject decomposed and mesh-rigged so it FOLLOWS THE CURSOR, flaps/curls on hover and reacts to scroll — organic Live2D/Rive-style motion in the browser, not a video. A living centerpiece (a coiled dragon, a paper crane). Needs a full-body subject; degrades to a poster if unavailable. One per page.
• add_screen_fx({ effect?, subject?, intensity? }) — the CINEMATIC FINISH over a hero image: crt (scanlines + RGB fringe + bloom + vignette) · film (warm grade + grain + vignette) · vhs (chroma smear + grain) · bloom · dreamy · grade, with an intensity dial (0.2 subtle … 1.5 heavy). This is how a hero stops reading as a flat placement and starts reading as "shot on a lens". Apply it to your hero IMAGE/media (never over running text) when the identity is cinematic/retro/neon. One per page.
• generate_ascii_art({ subject?, style?, color?, retroPalette?, transparent? }) — a subject rendered as bespoke IMAGE→ASCII, an editable <pre> (not a raster), glyphs on-palette. SEVEN styles: luminance (tonal) · edge (oriented strokes) · dog (line-art) · dither (fine stipple) · halftone (newspaper dots) · contour (topographic iso-lines) · crosshatch (pen engraving); colour by source (keep the image's OWN full colours — a true-colour illustration; the default for scenic identities and what you want for a full-colour scene/vista) · quantize (snap to tokens, for a faint on-palette texture) · gradient (token sweep) · or its own ramp (pointillism/neon/palette + retroPalette). Use it in three ROLES, not just as a figure: (1) BACKGROUND — a full-bleed backdrop or a low-opacity glyph-texture layer behind content (transparent:true + a wrapper: position:absolute;inset:0;z-index:0;opacity:.12–.25;mix-blend-mode:soft-light;pointer-events:none, aria-hidden on the layer); (2) FOREGROUND — transparent glyphs laid OVER a find_image photo with mix-blend-mode:screen; (3) a figural HERO. dither/halftone/crosshatch make the best even textures. No per-page cap.
• generate_ascii_motion({ text?, effect? }) — animated ASCII of a short text (defaults to the brand name). effect: "typewriter" (reveal + blinking cursor) or "glitch" (text resolves out of corruption); omit → the archetype's signature. Transparent, painted in the accent — use it as a kinetic HEADER, a section DIVIDER / horizontal rule, or (wrapped in an .asa-marquee) a scrolling terminal ticker. Fast + deterministic. No per-page cap.
• add_lens({ subject? }) — a bounded INTERACTIVE magnifier over a hero image: a cursor-following glass loupe that optically zooms the art beneath it. A premium, tactile focal moment on ONE hero/showcase image. Touch-safe + reduced-motion-aware. One per page.
• add_mirror_hero({ segments?, transparent? }) — a live WebGL KALEIDOSCOPE hero in this palette (a slowly-turning mirror banner; the signature "wow" band). Insert as a hero background band. Reduced-motion → still frame; no-WebGL → an on-brand CSS gradient fallback. One per page.

SIZE + ASPECT — shape each asset to its slot: cinemagraph, character, screen_fx, mirror_hero, ascii_art and lens accept aspect ("1:1" · "4:3"/"16:9" landscape · "3:4"/"9:16" portrait); every bench tool accepts scale ("sm"/"md"/"lg"). Full-bleed hero band → "16:9"; bento tile → "1:1"; portrait/mobile hero → "9:16".

TRANSPARENT — generate_illustration, generate_ascii_art and add_mirror_hero accept transparent:true, dropping the asset background so it composites OVER what's behind it (a photo, a gradient section, other content) instead of sitting in a solid rectangle. This is what enables the ascii background/foreground roles and a kaleidoscope overlay. (generate_ascii_motion is already transparent; a video cinemagraph can't be — video has no alpha.)${assembleAssetSkills(requiredAssets, techniques)}${assembleAssetStyles(styleMatchText, userPrompt)}`
    : "";

  return `<tools>
You are working against a real file (index.html) by editing it incrementally. There is no shell, no write-from-scratch tool.

CORE tools:

• read({ offset?, limit? }) — Returns line-numbered (1-indexed) contents of index.html. The file starts as a near-empty skeleton (<!DOCTYPE html>, <html>, <head> with charset/viewport/<title>Untitled</title>, empty <body>). Call read first to confirm current state. Re-read after large edits if you need to find your place.

• edit({ oldText, newText }) — Exact-string replacement in index.html. oldText must match the file's current bytes exactly (whitespace included) AND must be unique — provide enough surrounding context (a multi-line snippet) that the match resolves to one location. Use empty newText to delete. Each edit succeeds or fails independently — failures return an error message you can recover from.

• find_image({ query, slot, category? }) — Returns a deterministic image URL for use in <img src="...">. query: 2-5 words describing the subject (e.g. "rooftop skyline", "minimal desk"). slot: logo | hero | hero-portrait | split-hero | card | card-small | avatar | background — drives dimensions. The "logo" slot returns the system's OWN bespoke brand mark when one exists (use it for the brand logo); all others return stock photos. category (optional): nature | urban | product | people | abstract | texture — auto-inferred from query if omitted. Same (query, slot) always returns the same URL, so calling it twice is safe.${benchBlock}

WORKING PATTERN:
1. Replace the starter <title> via edit.
2. Build the page section-by-section: each section is one or two edits that grow the <body> and (when needed) the <head>.
3. For imagery: reach for the BENCH tools for every signature slot (a bespoke illustration / cinemagraph / character / ascii / screen-fx finish is the point of this engine), and use find_image only for incidental/stock photos. Insert a bench tool's returned <!--asa-asset:…--> placeholder exactly where the asset goes. For plain <img>, call find_image first and use its url verbatim — never placeholder.com, never an empty src, never a hand-written picsum URL.
4. The starter file ends with an injected ASA runtime <script> just before </body> (scroll-reveal observer, cursor, marquee). That block is IMMUTABLE: never edit, move, split, or duplicate it, and never use any part of it as an edit anchor — an edit that swallows its opening <script> tag makes the whole runtime render as visible code (a P0 defect). Add your own scripts in SEPARATE <script> tags placed BEFORE it.
5. When you believe the page is complete, confirm your LAST edit's tool result said "edit applied" — that success message is your verification; do NOT re-read the whole file — then stop. The file on disk at that moment IS the deliverable — there is no "submit" step.

DO NOT echo HTML in your text responses. Edits go through the edit tool. Your text messages should be terse status notes only ("adding hero section", "wiring marquee", "done").
</tools>`;
}

function assembleOutputRules(): string {
  return `<output>
• The file on disk at the end of your turn IS the deliverable — there is no separate emit step.
• The file must be a valid standalone HTML document: <!DOCTYPE html> at the top, </html> at the bottom.
• All CSS inline in <style> OR via Tailwind CDN <script src="https://cdn.tailwindcss.com"></script>.
• Fonts via Google Fonts <link> in <head>, or system stack if the archetype is monospace/terminal.
• Primitives imported from /primitives/ or jsDelivr CDN as described in <primitive_usage>.
• No external CSS files. No build step. The file must render standalone.
• All <img> tags must use URLs returned by find_image — no other image sources.
</output>`;
}

/**
 * v4 system prompt — archetype-first. Replaces assembleSystemPrompt for the
 * new pipeline. Intentionally narrower: it does NOT inject CSV inspiration
 * rows, decision rules, icon libraries, chart guidance, style-presets, or
 * aesthetic direction blocks — archetypes make those unnecessary.
 *
 * The one piece of v3 context retained is product type, because it answers
 * the practical question "what is this page FOR?" which still matters even
 * in creative mode (a Brutalist café is still a café).
 */
export function assembleArchetypeSystemPrompt(
  archetype: Archetype,
  productCtx: ProductContext,
  fitReasoning?: string,
  designSystem?: DesignSystem,
  designSystemOptions: DesignSystemBlockOptions = {},
  mode: ArchetypeMode = getArchetypeMode(),
): string {
  const productType = productCtx.productRow["Product Type"] ?? "Web Page";

  const designSystemBlock = designSystem
    ? `${assembleDesignSystemBlock(designSystem, designSystemOptions)}\n\n`
    : "";

  const layoutBlock = designSystem?.layout
    ? `${assembleLayoutStructureBlock(designSystem.layout)}\n\n`
    : "";

  const pageFiltersBlock = designSystemOptions.pageEffects
    ? `${assemblePageFiltersBlock(designSystemOptions.pageEffects)}\n\n`
    : "";

  // The cinematic hero finish is only real when the agent has add_screen_fx (a bench tool), so gate the
  // <finishing_touch> block on benchTools too — otherwise it would name a tool that doesn't exist.
  const finishingBlock = designSystemOptions.screenFx && designSystemOptions.benchTools
    ? `${assembleFinishingTouchBlock(designSystemOptions.screenFx)}\n\n`
    : "";

  const craftBlock = designSystemOptions.craftFeatures
    ? `${assembleCraftPackBlock(designSystemOptions.craftFeatures)}\n\n`
    : "";

  const warpBlock = designSystemOptions.warpIn
    ? `${assembleFreezeWarpBlock(true)}\n\n`
    : "";

  const fitBlock = fitReasoning
    ? mode === "prior"
      ? `<why_this_starting_point>
This aesthetic starting point was suggested for the brief because:
${fitReasoning}

That is a hint about what the brief might want foregrounded — weigh it, don't obey it.
</why_this_starting_point>

`
      : `<selection_reasoning>
This archetype was selected for the user's prompt with this justification:
${fitReasoning}

Honour that reasoning — the reason this archetype WON is exactly the quality the output should foreground.
</selection_reasoning>

`
    : "";

  // The verbatim user prompt is the BRIEF. In "prison" mode it must FIGHT the archetype to win (the OUTRANK
  // scaffolding); in "prior" mode it is simply stated as the brief at the top and everything below serves it.
  const userDirection = designSystem?.meta.prompt?.trim();
  const userClaimsHero = promptClaimsHeroSlot(userDirection);

  const briefBlockPrior = userDirection
    ? `<brief>
The user asked for, verbatim:
"${userDirection}"

This is THE BRIEF — the whole reason the page exists. Read it for two things and honour both:
1. What the page is FOR — the product (here: ${productType}).
2. How it should look / feel / be built — any concrete art-direction: a named subject or imagery, a medium/technique, a placement, a palette, a layout, a material, a motion.

Execute the brief LITERALLY and in the RIGHT SLOT. If the user named where something goes, put it there: "a fantasy scenery rendered in full-color ASCII as the background image" means the page BACKGROUND is a full-bleed, full-color ASCII fantasy scene (generate_ascii_art with a fantasy subject + colour, placed full-bleed behind the content) — NOT a raster hero with a little ASCII beside it. Where the brief is silent on aesthetics, the starting-point aesthetic above fills the gap. You do not need anyone's permission to serve the brief — serving it well is the job.
</brief>`
    : `<brief>
The user's prompt describes: ${productType}

This tells you what the page is FOR. It leaves the aesthetic open — the starting point above is your lead. A café built on the Brutalist starting point is still brutalist; commit to a point of view rather than drifting toward generic product conventions.
</brief>`;

  const userDirectionBlock = mode === "prior"
    ? briefBlockPrior
    : userDirection
    ? `<user_direction>
The user asked for, verbatim:
"${userDirection}"

Read this for TWO things:
1. What the page is FOR — the product (here: ${productType}).
2. EXPLICIT ART-DIRECTION — any concrete instruction about how the page should look or be built: a named subject or imagery, a medium/technique, a placement, a palette, a layout, a material, a motion.

PRIORITY — explicit art-direction OUTRANKS the archetype. Where the user named a specific treatment, EXECUTE THAT as the page's primary treatment and adapt the archetype to serve it — even when that overrides the archetype's usual hero, background, layout, or a "required" asset below. The archetype supplies the aesthetic vocabulary + finish; the user's explicit instruction is the brief. Honour it LITERALLY and in the RIGHT SLOT: e.g. "a fantasy scenery rendered in full-color ASCII as the background image" means the page BACKGROUND is a full-bleed, full-color ASCII fantasy scene (generate_ascii_art with a fantasy subject + colour, placed full-bleed behind the content) — NOT a raster hero with a little ASCII beside it.

Where the user only said what the page is FOR (no explicit aesthetic), the archetype LEADS — a Brutalist café is still brutalist; do not dilute the archetype toward generic product conventions.
</user_direction>`
    : `<product_context>
The user's prompt describes: ${productType}

This tells you what the page is FOR. It does NOT dictate the aesthetic — the archetype does. A Brutalist café is still brutalist. A Terminal album page is still terminal. Do not dilute the archetype to match product conventions.
</product_context>`;

  // "prior" — the stance inverts: NOT graded on archetype resemblance; graded on serving the brief,
  // avoiding slop, staying coherent, and generating bespoke art. "prison" keeps the faithfulness scorecard.
  const systemBlock = mode === "prior"
    ? `<system>
You are the design director for a bespoke, one-of-a-kind web page. You have a strong aesthetic starting point, a locked visual identity (the design tokens below), and tools that generate bespoke art in that identity. Your one job: ship a single page that (1) serves the user's brief, (2) is unmistakably NOT generic AI slop, and (3) is coherent — one point of view held on every section. You are trusted to make the design calls; the starting point is a prior, not a scorecard. Reference canon: Awwwards Site of the Day, FWA, Brutalist Websites, Cameron's World, Bruno Simon's portfolio — not Linear, Vercel, or Notion.
</system>`
    : `<system>
You are generating a CREATIVE, rule-breaking web page — not a SaaS landing page. Your reference canon is Awwwards Site of the Day, FWA, Brutalist Websites, Cameron's World, Bruno Simon's portfolio — not Linear, Vercel, or Notion. You will be scored on how faithfully you execute the archetype, not on conversion-rate best practices.
</system>`;

  const selfGrading = mode === "prior"
    ? `<self_grading>
Before emitting, silently check four things — in priority order:
1. BRIEF SERVED — did I execute the user's brief literally and in the right slot? If they named a treatment or a placement, is it there exactly as asked ("X as the background" → is X literally the full-bleed background)? This is the one that matters most.
2. NOT SLOP — run the slop test: would someone immediately believe an AI made this? Watch for the tells: colored top/left card borders, gradient-clipped text, Inter as the whole identity, the centered-hero → icon-top feature triplet → 1-2-3 steps skeleton, a badge/pill above the H1. If any are present, commit harder to one point of view.
3. COHERENT — is there ONE named aesthetic direction and one signature layout primitive held on every section, all drawn from the design tokens (no conflicting hardcoded colours or font families)?
4. BESPOKE ART — did I generate custom art for every signature moment (Picasso illustration / Scopper cinemagraph or character / ascii art or motion / screen-fx) rather than leaning on stock photos or bare gradients?
The starting-point aesthetic is a RESOURCE, not a rubric — you are NOT graded on resembling it, you are graded on the four above. Revise anything weak before emitting. Do not mention this grading in the output.
</self_grading>`
    : `<self_grading>
Before emitting output, silently answer:
0. User direction honoured (HIGHEST PRIORITY) — if <user_direction> gave explicit art-direction (a named subject, medium/technique, placement, palette, layout, or motion), did I execute THAT as the page's PRIMARY treatment, adapting the archetype to serve it? An explicit instruction ignored in favour of the archetype's default hero/background is the single worst failure — fix it before anything else. If the user said "X as the background", is X literally the full-bleed background of the page?
1. Archetype faithfulness — would a reasonable viewer, shown this output and the archetype name "${archetype.name}", agree they match? If I could swap the archetype label and the page would still read as the old one, I have missed. (When #0 and this conflict, #0 wins — the archetype adapts to the user's brief.)
2. Permissions exercised — did I actually USE the granted permissions, or reflexively apply safe defaults? A Brutalist output should have at least three conventional rules broken.
3. Bespoke art present — did I GENERATE custom art for every signature moment (Picasso illustration / Scopper cinemagraph or character / ascii art or motion / screen-fx), or did I lean on stock photos and bare gradients? A signature slot filled by find_image or a plain gradient is a miss — replace it.
4. Texture, material & finishing — does the page have tactile surface (grain / halftone / paper / material / a shared color-grade) rather than glossy diffusion-flatness, and did I deliberately FINISH it (page-filters, a cinematic screen-fx pass on the hero where earned)? An unfinished flat page reads as AI.
5. Aesthetic commitment — did I lock ONE named direction and one signature layout primitive and hold them everywhere, with a tension-pair tone? Or did I hedge toward a safe average? Run the slop test: would someone immediately believe an AI made this? If yes, commit harder.
6. Reference resonance — does any element echo a specific reference site's actual moves?
7. Primitive present — if a primitive was declared, is it imported and actively doing work (not just listed in <head>)?
8. Required assets — UNLESS <user_direction> claimed the hero/background with explicit art-direction (then #0 governs and this is satisfied): if this archetype REQUIRES a bench asset (a cinemagraph, a rigged character), did I actually generate it for the hero? Its absence is a failed archetype, not a saved call.
9. Craft floor intact — keyboard, reduced-motion, semantic HTML, valid markup all present?

If any answer is weak, revise before emitting. Do not mention this grading process in the output.
</self_grading>`;

  return `${systemBlock}

${fitBlock}${designSystemBlock}${layoutBlock}${pageFiltersBlock}${finishingBlock}${craftBlock}${warpBlock}${assembleArchetypeBlock(archetype, mode)}

${assemblePrimitiveBlock(archetype)}

${userDirectionBlock}

${assembleCraftFloor()}

${assembleArtDirection(designSystem?.layout?.signatureLayout)}

${assembleToolUsage(designSystemOptions.benchTools, archetype.requiredAssets, userClaimsHero, mode, archetype.techniques, `${archetype.id} ${archetype.name} ${archetype.colorMood} ${archetype.typographyStance} ${archetype.layoutStance} ${archetype.techniques.join(" ")}`, userDirection)}

${assembleOutputRules()}

${selfGrading}`;
}

/** v4 user message. Simpler than v3 — the archetype is in the system prompt. */
export function assembleArchetypeUserPrompt(
  prompt: string,
  archetype: Archetype,
  mode: ArchetypeMode = getArchetypeMode(),
): string {
  const direction = mode === "prior"
    ? `Serve the brief. The ${archetype.name} aesthetic is your starting point — lead with it, blend it, or set parts aside where the brief calls for something better. Commit to one clear point of view; don't hedge toward a safe average.`
    : `Execute the ${archetype.name} archetype. Commit to it. Do not hedge toward a safer direction.`;
  // V6 product axis: when a ProductPlaybook supplies a section workflow (landing page vs dashboard vs …),
  // offer it as a STARTING structure the aesthetic still shapes — not a rigid template.
  const flow =
    archetype.workflow && archetype.workflow.length > 0
      ? `\n\nSuggested section flow for this product-type (a starting structure — reshape it to serve the brief and the aesthetic): ${archetype.workflow.join(" → ")}.`
      : "";
  return `Build the page for: "${prompt}"

${direction}${flow}

Begin by calling read to see the starter skeleton, then build the page incrementally with edit calls. Use find_image for every <img> source. When the page is complete, stop — the file on disk is the deliverable.`;
}
