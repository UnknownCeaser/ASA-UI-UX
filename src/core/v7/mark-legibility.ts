/**
 * Mark-pair integrity — the r13b control-arm finding, made checkable before pixels.
 *
 * A surface mark is an ink/ground PAIR: `[data-asa-surface=inverted]` paints ground fg and ink bg
 * together, and rule 907's doctrine ("ink and ground move together") is what makes it legible. The
 * r13b parallax CTA showed the pair being SPLIT: the register's own section styling overrode the
 * marked ground (a near-black gradient, higher specificity) while the mark's near-black ink stood,
 * and the capture gate measured the h2 at 1:1. Neither declaration was wrong alone; the
 * combination was.
 *
 * The true composed result is only knowable in a browser — the capture gate stays the authority —
 * but the RISK is statically decidable: a register whose CSS restyles a component's background is
 * a register whose ground a surface mark cannot promise to survive. This module extracts that
 * fact from the expansion sheet once, and the compiler warns when an author marks a surface the
 * committed register is known to re-ground. Warning-only in both modes for now: some register
 * grounds are perfectly mark-compatible, so refusing outright would be taste wearing a gate's
 * clothes — the enforce decision is data-gated, same doctrine as provenance before r13.
 */
import { V7_EXPANSION_FAMILY_CSS } from "./register-expression-expansion.js";
import { V7_COMPONENT_CATALOG } from "./catalog.js";

let cache: Map<string, Set<string>> | undefined;

/** scope key (register:<id> | archetype:<id>) → component names whose ground the scope restyles. */
function overrideIndex(): Map<string, Set<string>> {
  if (cache) return cache;
  const classToComponent = new Map<string, string>(
    V7_COMPONENT_CATALOG.list().map((definition) => [`asa-v7-${definition.name.toLowerCase()}`, definition.name]),
  );
  cache = new Map();
  for (const match of V7_EXPANSION_FAMILY_CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = match[1]!;
    const body = match[2]!;
    if (!/background(?:-color|-image)?\s*:/.test(body)) continue;
    const scopes = [
      ...[...selector.matchAll(/data-asa-register=([a-z0-9-]+)/g)].map((scope) => `register:${scope[1]}`),
      ...[...selector.matchAll(/data-asa-archetype=([a-z0-9-]+)/g)].map((scope) => `archetype:${scope[1]}`),
    ];
    if (scopes.length === 0) continue;
    for (const token of selector.matchAll(/asa-v7-([a-z]+)\b/g)) {
      const component = classToComponent.get(`asa-v7-${token[1]}`);
      if (!component) continue;
      for (const scope of scopes) {
        if (!cache.has(scope)) cache.set(scope, new Set());
        cache.get(scope)!.add(component);
      }
    }
  }
  return cache;
}

/** Components whose ground this register (or its family) is known to restyle. */
export function surfaceOverriddenComponents(registerId: string, archetypeId: string): ReadonlySet<string> {
  const index = overrideIndex();
  const merged = new Set<string>();
  for (const component of index.get(`register:${registerId}`) ?? []) merged.add(component);
  for (const component of index.get(`archetype:${archetypeId}`) ?? []) merged.add(component);
  return merged;
}
