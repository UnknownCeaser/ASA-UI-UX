/**
 * Harvest extractor — agent HTML → the structural IR. Dependency-free (a balanced-tag scanner over the
 * `data-asa-section` markers finalize already stamps, plus regex component signals — the same
 * regex-first discipline as layoutFingerprint). Deterministic.
 */

import type { DesignSystem } from "../design-system/types.js";
import { layoutFingerprint } from "../generation/layout-fingerprint.js";
import type { HarvestedTemplate, HarvestedSection, SectionRole, ComponentType } from "./types.js";

const STRUCTURAL = "section|main|header|footer|article";

interface RawSection {
  index: number;
  tag: string;
  start: number;
  end: number;
  outer: string;
}

/** Find the index just past the tag's matching close, from its opening `<tag …>` at `openStart`. */
export function matchingClose(html: string, openStart: number, tag: string): number {
  const re = new RegExp(`<${tag}\\b|</${tag}\\s*>`, "gi");
  re.lastIndex = openStart;
  let depth = 0;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    if (m[0][1] === "/") {
      depth--;
      if (depth === 0) return re.lastIndex;
    } else {
      depth++;
    }
  }
  return html.length; // unbalanced — take the rest (defensive)
}

/** Every stamped structural element with its byte range + outer html. */
export function sliceSections(html: string): RawSection[] {
  const out: RawSection[] = [];
  const tagRe = new RegExp(`<(${STRUCTURAL})\\b[^>]*\\bdata-asa-section="(\\d+)"`, "gi");
  let m: RegExpExecArray | null;
  while ((m = tagRe.exec(html))) {
    const tag = m[1]!.toLowerCase();
    const start = m.index;
    const end = matchingClose(html, start, tag);
    out.push({ index: Number(m[2]), tag, start, end, outer: html.slice(start, end) });
  }
  return out;
}

/** Keep the TOP-LEVEL content sections: drop `<main>` wrappers and unwrap them (a section whose only
 *  stamped ancestor is a `main` is still top-level). Sorted in source order. */
export function selectSections(all: RawSection[]): RawSection[] {
  const contains = (a: RawSection, b: RawSection): boolean => a !== b && a.start < b.start && a.end >= b.end;
  return all
    .filter((e) => e.tag !== "main" && all.filter((a) => contains(a, e)).every((a) => a.tag === "main"))
    .sort((a, b) => a.start - b.start);
}

const textOf = (html: string): string => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
const countOf = (html: string, re: RegExp): number => (html.match(re) ?? []).length;

/** Drop inline <script> — BEHAVIOR isn't part of the structural IR (it's regenerated per-identity), and a
 *  harvested page's scripts carry fragile absolute URLs (fal cinemagraph loaders) into a reusable template.
 *  Head-level reveal scripts aren't harvested anyway, so the re-emit already reveals via the finalize
 *  failsafe — stripping section scripts costs no reveal, and debloats the IR. */
const stripScripts = (html: string): string => html.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "");

/** Also drop <style> — its text (font names, url()s, quoted values) otherwise leaks into the role
 *  heuristics. Used ONLY to derive the classify/recognize signal, never for the stored html. WHY it
 *  matters: a section carrying a fal-loader `<script>` with `var SRC="https://…"` was classified
 *  "testimonial" (the quoted URL matched the pull-quote regex) — inert content must not drive the role. */
const stripInert = (html: string): string =>
  stripScripts(html).replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, "");

const NAMED_ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };
/** Decode HTML entities to PLAIN text. The captured <title> must be stored decoded, because the emitter
 *  HTML-escapes it once (esc) alongside the raw `ds.meta.name` fallback — storing the source's already-
 *  encoded form would double-escape (`&amp;` → `&amp;amp;`) and compound on every harvest→emit round-trip. */
const decodeEntities = (s: string): string =>
  s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return NAMED_ENTITIES[e.toLowerCase()] ?? m;
  });

/** Classify a section's role from its tag + contents. Heuristic, deterministic, closed-vocab. */
export function classifyRole(tag: string, outer: string): SectionRole {
  const text = textOf(outer); // visible text only — so HTML attribute quotes never fool the heuristics
  if (tag === "footer") return "footer";
  if (/<table\b/i.test(outer)) return "data";
  if (/<form\b/i.test(outer) || countOf(outer, /<input\b/gi) >= 2) return "form";
  if (tag === "header") return /<h1\b/i.test(outer) ? "hero" : "nav";
  if (/<blockquote\b/i.test(outer) || /["“][^"”]{25,}["”]/.test(text)) return "testimonial";
  if (countOf(outer, /<img\b|<figure\b/gi) >= 3) return "gallery";
  // Repeated cards/articles = a grid (the grid-template-columns itself usually lives in the <head>
  // stylesheet by class, not inline, so the repetition count is the reliable signal).
  if (Math.max(countOf(outer, /<article\b/gi), countOf(outer, /class="[^"]*\bcard\b/gi)) >= 2) {
    return "feature-grid";
  }
  if (/<button\b|class="[^"]*\bbtn\b|role="button"/i.test(outer) && text.length < 240) return "cta";
  if (/<h1\b/i.test(outer)) return "hero";
  return "content";
}

/** Recognize the component types present (micro layout — the leaves). */
export function recognizeComponents(outer: string): ComponentType[] {
  const found = new Set<ComponentType>();
  if (/<button\b|role="button"|class="[^"]*\bbtn\b/i.test(outer)) found.add("button");
  if (/<input\b|<textarea\b|<select\b/i.test(outer)) found.add("input");
  if (/<table\b/i.test(outer)) found.add("table");
  if (/<nav\b/i.test(outer)) found.add("nav");
  if (/<img\b|<svg\b|<video\b|<canvas\b|<figure\b/i.test(outer)) found.add("media");
  if (/class="[^"]*\b(badge|pill|chip|tag)\b/i.test(outer)) found.add("badge");
  if (/class="[^"]*\bcard\b/i.test(outer)) found.add("card");
  return [...found];
}

/** Pull every <style> block, and strip the source identity's `:root { --asa-* }` (the emitter supplies
 *  a fresh one) so re-theming isn't shadowed by the harvested page's own vars. */
export function extractCss(html: string): string {
  let css = "";
  for (const m of html.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) css += `${m[1]}\n`;
  return css.replace(/:root\s*\{[^{}]*--asa-[^{}]*\}/gi, "").trim();
}

const escapeRe = (s: string): string => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Rebind the source palette's LITERAL hexes to `var(--asa-color-*)` so the fragment re-themes under
 *  any identity. (ASA pages are mostly token-bound already; this catches the residual literals.) */
export function tokenBind(text: string, ds: DesignSystem): string {
  const c = ds.tokens.color;
  const map: [string | undefined, string][] = [
    [c.bg.hex, "var(--asa-color-bg)"],
    [c.fg.hex, "var(--asa-color-fg)"],
    [c.accent.hex, "var(--asa-color-accent)"],
    [c.muted.hex, "var(--asa-color-muted)"],
    [c.surface.hex, "var(--asa-color-surface)"],
  ];
  let out = text;
  for (const [hex, v] of map) {
    if (hex) out = out.replace(new RegExp(escapeRe(hex), "gi"), v);
  }
  return out;
}

/**
 * Harvest a design's HTML into the reusable structural IR. `ds` is the identity it was generated under
 * (drives the token-binding). Pure + deterministic — the (optional) LLM classify would live upstream.
 */
export function harvestTemplate(
  html: string,
  ds: DesignSystem,
  opts: { id: string; sourceDesignId?: string },
): HarvestedTemplate {
  const css = tokenBind(extractCss(html), ds);
  const sections: HarvestedSection[] = selectSections(sliceSections(html)).map((s) => {
    // `structural` = the stored fragment (behavior stripped, look kept); `signal` = classify/recognize
    // input (also style-free) so inert text can't misclassify a section or invent phantom components.
    const structural = stripScripts(s.outer);
    const signal = stripInert(s.outer);
    return {
      index: s.index,
      tag: s.tag,
      role: classifyRole(s.tag, signal),
      html: tokenBind(structural, ds),
      components: recognizeComponents(signal),
    };
  });
  const titleMatch = html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i);
  const title = titleMatch ? decodeEntities(textOf(titleMatch[1]!)) : "";
  return {
    id: opts.id,
    ...(opts.sourceDesignId ? { sourceDesignId: opts.sourceDesignId } : {}),
    ...(ds.meta.archetypeId ? { archetypeId: ds.meta.archetypeId } : {}),
    ...(title ? { title } : {}),
    ...(ds.layout?.stance ? { stance: ds.layout.stance } : {}),
    fingerprint: layoutFingerprint(html).fingerprint,
    css,
    sections,
    roleOrder: sections.map((s) => s.role),
  };
}
