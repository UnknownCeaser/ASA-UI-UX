/**
 * Component harvesting (micro layout — the leaves). Extract each component INSTANCE as a token-bound
 * subtree plus the css rules scoped to it, so it re-themes and drops into any page. Deduplicated across
 * harvests by a style signature → an accumulating design-system inventory. Dependency-free.
 */

import type { DesignSystem } from "../design-system/types.js";
import { matchingClose, tokenBind } from "./extract.js";
import type { ComponentType, HarvestedComponent } from "./types.js";

/** Candidate opening tags to consider — tag-driven components + common containers that may carry a
 *  component class (btn/card/badge). Non-components classify to null and are skipped. */
const CANDIDATE =
  /<(button|input|textarea|select|table|nav|img|svg|video|canvas|figure|a|div|span|article|li|label)\b([^>]*)>/gi;
const VOID = new Set(["input", "img", "br", "hr"]);

/** The component type for a tag + its classes, or null if it isn't a recognized component. */
function typeOf(tag: string, classes: string[]): ComponentType | null {
  const t = tag.toLowerCase();
  if (t === "button") return "button";
  if (t === "input" || t === "textarea" || t === "select") return "input";
  if (t === "table") return "table";
  if (t === "nav") return "nav";
  if (["img", "svg", "video", "canvas", "figure"].includes(t)) return "media";
  const cls = classes.join(" ");
  if (/\b(btn|button)\b/i.test(cls)) return "button";
  if (/\bcard\b/i.test(cls)) return "card";
  if (/\b(badge|chip|pill)\b/i.test(cls)) return "badge";
  return null;
}

function classesOf(attrs: string): string[] {
  const m = /\bclass="([^"]*)"/i.exec(attrs);
  return m ? m[1]!.trim().split(/\s+/).filter(Boolean) : [];
}

// ─── CSS scoping ────────────────────────────────────────────────────────────────

interface CssNode {
  kind: "rule" | "at";
  prelude: string;
  body: string;
  raw: string;
}

/** Split a stylesheet into TOP-LEVEL nodes (rules + @media/@supports blocks), brace-depth aware. */
export function splitCssTopLevel(css: string): CssNode[] {
  const nodes: CssNode[] = [];
  let prelude = "";
  let i = 0;
  while (i < css.length) {
    const ch = css[i];
    if (ch === "{") {
      let depth = 1;
      let j = i + 1;
      while (j < css.length && depth > 0) {
        if (css[j] === "{") depth++;
        else if (css[j] === "}") depth--;
        j++;
      }
      const body = css.slice(i + 1, j - 1);
      const pre = prelude.trim();
      if (pre) nodes.push({ kind: pre.startsWith("@") ? "at" : "rule", prelude: pre, body, raw: `${pre}{${body}}` });
      prelude = "";
      i = j;
    } else {
      prelude += ch;
      i++;
    }
  }
  return nodes;
}

const wordRe = (w: string): RegExp => new RegExp(`(^|[\\s,>+~(])${w}([\\s,.:#\\[>+~)]|$)`, "i");

/** Does a selector target this tag or any of these classes? (Over-includes descendant rules — safer
 *  than dropping styles the component needs.) */
function selectorHits(selector: string, tag: string, classes: string[]): boolean {
  if (classes.some((c) => selector.includes(`.${c}`))) return true;
  return wordRe(tag).test(selector);
}

/** The css rules from `css` that style a component of `tag` with `classes`. Keeps matching top-level
 *  rules and any @media block that contains a matching rule. */
export function scopeCss(css: string, tag: string, classes: string[]): string {
  const out: string[] = [];
  for (const node of splitCssTopLevel(css)) {
    if (node.kind === "rule") {
      if (selectorHits(node.prelude, tag, classes)) out.push(node.raw);
    } else {
      const inner = splitCssTopLevel(node.body).filter(
        (n) => n.kind === "rule" && selectorHits(n.prelude, tag, classes),
      );
      if (inner.length) out.push(`${node.prelude}{${inner.map((n) => n.raw).join("")}}`);
    }
  }
  return out.join("\n");
}

/** djb2 → base36 (filename-safe). */
function hash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

/**
 * Extract the component instances from a page as token-bound, css-scoped, deduplicated units.
 * `css` is the page stylesheet (token-bound already, from harvestTemplate). Pure + deterministic.
 */
export function extractComponents(
  html: string,
  css: string,
  ds: DesignSystem,
  opts: { idOf: (sig: string) => string; sourceTemplateId?: string; sourceDesignId?: string } = { idOf: (s) => s },
): HarvestedComponent[] {
  const bySignature = new Map<string, HarvestedComponent>();
  let m: RegExpExecArray | null;
  CANDIDATE.lastIndex = 0;
  while ((m = CANDIDATE.exec(html))) {
    const tag = m[1]!.toLowerCase();
    const attrs = m[2] ?? "";
    const classes = classesOf(attrs);
    const type = typeOf(tag, classes);
    if (!type) continue;

    const start = m.index;
    const outer = VOID.has(tag) ? m[0] : html.slice(start, matchingClose(html, start, tag));
    const boundHtml = tokenBind(outer, ds);
    const scoped = tokenBind(scopeCss(css, tag, classes), ds);
    const signature = `${type}-${hash(`${tag}|${[...classes].sort().join(",")}|${scoped.replace(/\s+/g, "")}`)}`;
    if (bySignature.has(signature)) continue;

    bySignature.set(signature, {
      id: opts.idOf(signature),
      type,
      signature,
      tag,
      classes,
      html: boundHtml,
      css: scoped,
      ...(opts.sourceTemplateId ? { sourceTemplateId: opts.sourceTemplateId } : {}),
      ...(opts.sourceDesignId ? { sourceDesignId: opts.sourceDesignId } : {}),
    });
  }
  return [...bySignature.values()];
}
