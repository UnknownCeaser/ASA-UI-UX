/**
 * ASA — template harvesting: turn an agent-authored design into a reusable, token-bound, role-tagged
 * structural IR (the meso/micro layers of the LAYOUT axis; see project_asa_layout_grammar).
 *
 * The thesis: color + typography are already RESOLVED, swappable token axes; layout is the deep one,
 * a hierarchy — macro skeleton (LayoutStructure), meso sections (this file), micro components. An agent
 * page is a one-off HTML blob; harvesting recovers its STRUCTURE as an editable, re-emittable source so
 * it can be re-themed, re-laid-out, and registered — all deterministically at reuse time. The (optional)
 * LLM cost lives at HARVEST time, ONCE; every reuse is $0.
 *
 * A harvested template is data, not a render function — that's what lets it be re-LAID-OUT (reordered /
 * re-placed), which a frozen render() could never do.
 */
export const SECTION_ROLES = [
    "nav",
    "hero",
    "feature-grid",
    "gallery",
    "content",
    "cta",
    "form",
    "data",
    "testimonial",
    "footer",
];
export const COMPONENT_TYPES = [
    "button",
    "input",
    "table",
    "nav",
    "media",
    "badge",
    "card",
];
//# sourceMappingURL=types.js.map