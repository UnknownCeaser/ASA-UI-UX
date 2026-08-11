/**
 * Anchors an author can guess, generated from what the page actually says.
 *
 * Sixteen of sixteen blind authors across rounds 7, 8 and 9 invented anchor ids — `#routes`,
 * `#tiers`, `#lead-article`, `#photo-feature`, `#incidents` — and every one was refused. The refusal
 * was correct and the diagnosis was wrong: they were not careless. They had just written a section
 * headed "Routes" and linked to it by the only name it had. The engine's real ids (`features_main`,
 * `media_register`) are addressing handles that appear nowhere a reader or a writer would look.
 *
 * Because every rejection is transactional, one guessed href discarded the whole call and the copy it
 * carried, which is how a single wrong link silently reverted six nodes to seed text. It cost a
 * repair cycle in every round of the arc.
 *
 * So the id is generated rather than demanded. Each node gets a slug derived from the heading it
 * renders, and an author linking to `#routes` from a section headed "Routes" resolves by
 * construction. The compiler normalizes the href to the element the page really emits, so nothing in
 * the DOM changes and no layout can shift — the affordance is in the vocabulary, not the markup.
 *
 * Craft in prose, rules in the compiler: this is the rule half of that split, and it deletes the
 * paragraph a dossier would otherwise have to spend on anchors.
 */
import type { PageNode } from "./contracts.js";

/** Props that carry a node's visible name, richest first. */
const TITLE_PROPS = ["heading", "headline", "title", "label", "brand", "kicker"] as const;

/** Long enough to stay meaningful, short enough to stay guessable. */
const MAX_SLUG = 40;

/**
 * A slug an author would plausibly type for this text. Deterministic and lossy on purpose: the point
 * is that two people naming the same section land on the same string.
 */
export function anchorSlug(text: string): string | undefined {
  const full = text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLocaleLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  // Cut on a word boundary. A hard slice produces "...-dependency-ren", which is not a string any
  // author would type, and a slug nobody guesses is the same as no slug at all.
  const slug = full.length <= MAX_SLUG
    ? full
    : (() => {
        const cut = full.slice(0, MAX_SLUG + 1);
        const boundary = cut.lastIndexOf("-");
        return (boundary > 0 ? cut.slice(0, boundary) : full.slice(0, MAX_SLUG)).replace(/-+$/g, "");
      })();
  // A purely numeric slug is an index, not a name, and would collide with story-NN aliases.
  return slug && !/^\d+$/.test(slug) ? slug : undefined;
}

function titleOf(node: PageNode): string | undefined {
  for (const key of TITLE_PROPS) {
    const value = node.props?.[key];
    if (typeof value === "string" && value.trim()) return value;
  }
  return undefined;
}

/**
 * The anchors authors DECLARED, normalized. This is the reliable half of the vocabulary: nothing is
 * inferred, so nothing can resolve to a section the author did not mean. `anchorSlug` is used here as
 * a normalizer rather than a guesser — the author supplies the name, the engine only canonicalizes it.
 *
 * A collision is refused, never suffixed. `#routes-2` is exactly the unguessable string that made
 * heading-derived anchors useless, so a second claim on a name is an error the author can act on.
 */
export function declaredAnchors(
  nodes: readonly PageNode[],
  reserved: ReadonlySet<string>,
  renderedIdFor: (node: PageNode) => string,
  /** Every id this node already answers to — its own id plus the aliases its component emits. */
  ownIdsOf: (node: PageNode) => readonly string[] = (node) => [renderedIdFor(node)],
): { anchors: Map<string, string>; conflicts: { nodeId: string; declared: string; reason: string }[] } {
  const anchors = new Map<string, string>();
  const conflicts: { nodeId: string; declared: string; reason: string }[] = [];
  const walk = (list: readonly PageNode[]): void => {
    for (const node of list) {
      const declared = typeof node.anchor === "string" ? node.anchor.trim() : "";
      if (declared) {
        const slug = anchorSlug(declared);
        if (!slug) conflicts.push({ nodeId: node.id, declared, reason: "it has no letters or digits to make a name from" });
        // Naming a section by a name it ALREADY answers to is redundant, not a collision. An
        // EditorialMasthead renders as "issue" and a CTA as "start", so an author that declares
        // "Issue" on the masthead has described it correctly; failing that would punish the exact
        // behaviour the affordance asks for.
        else if (ownIdsOf(node).includes(slug)) { /* already reachable by this name */ }
        else if (reserved.has(slug)) conflicts.push({ nodeId: node.id, declared, reason: `"${slug}" is already the id of a section this page renders` });
        else if (anchors.has(slug)) conflicts.push({ nodeId: node.id, declared, reason: `"${slug}" was already claimed by ${anchors.get(slug)}` });
        else anchors.set(slug, renderedIdFor(node));
      }
      for (const children of Object.values(node.slots ?? {})) walk(children as readonly PageNode[]);
    }
  };
  walk(nodes);
  return { anchors, conflicts };
}

/**
 * Slug → the id the page actually renders for that node.
 *
 * `reserved` is every id and alias the DOM already owns. A generated slug never shadows one: a real
 * id must keep meaning what it says, so the generated vocabulary only ever ADDS reachable names.
 * First node in document order wins a contested slug; later ones simply go unnamed rather than
 * taking a suffix, because `#routes-2` is not a name anyone would guess either.
 */
export function generatedAnchors(
  nodes: readonly PageNode[],
  reserved: ReadonlySet<string>,
  renderedIdFor: (node: PageNode) => string,
): ReadonlyMap<string, string> {
  const bySlug = new Map<string, string>();
  const taken = new Set<string>();
  const walk = (list: readonly PageNode[]): void => {
    for (const node of list) {
      const title = titleOf(node);
      const slug = title ? anchorSlug(title) : undefined;
      if (slug && !reserved.has(slug) && !taken.has(slug)) {
        taken.add(slug);
        bySlug.set(slug, renderedIdFor(node));
      }
      for (const children of Object.values(node.slots ?? {})) walk(children as readonly PageNode[]);
    }
  };
  walk(nodes);
  return bySlug;
}

/**
 * Resolve a target against the generated vocabulary. EXACT MATCH ONLY, deliberately.
 *
 * A looser rule was tried and measured against every anchor the blind boards invented. Matching a
 * target's words against section slugs raised resolution from 0/20 to 5/20 — and two of those five
 * were WRONG: `#status` and `#routes` landed on gallery plate captions rather than the sections about
 * status and routes, because a caption was the only slug containing the word. Uniqueness did not save
 * it; it only guaranteed a single answer, not the right one.
 *
 * Trading a visible refusal for a silently wrong link is strictly worse than the problem. A refused
 * href tells the author to fix it; a link that quietly points at the wrong section reaches a reader.
 * So this stays exact, and the unsolved half is handled by telling authors what exists rather than by
 * guessing what they meant.
 */
export function resolveAnchor(target: string, generated: ReadonlyMap<string, string>): string | undefined {
  return generated.get(target);
}

/** Rewrite every `#slug` href to the id the page renders, leaving real ids and externals untouched. */
export function normalizeAnchors<T>(props: T, resolve: (target: string) => string | undefined): T {
  if (Array.isArray(props)) {
    let changed = false;
    const next = props.map((item) => {
      const mapped = normalizeAnchors(item, resolve);
      if (mapped !== item) changed = true;
      return mapped;
    });
    return (changed ? next : props) as T;
  }
  if (!props || typeof props !== "object") return props;
  let changed = false;
  const next: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(props as Record<string, unknown>)) {
    if (key === "href" && typeof value === "string" && value.startsWith("#")) {
      const resolved = resolve(value.slice(1));
      next[key] = resolved === undefined ? value : `#${resolved}`;
      if (next[key] !== value) changed = true;
      continue;
    }
    const mapped = normalizeAnchors(value, resolve);
    if (mapped !== value) changed = true;
    next[key] = mapped;
  }
  return (changed ? next : props) as T;
}
