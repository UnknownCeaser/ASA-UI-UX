/**
 * Deterministic static audit of governed stylesheet text. Complements the rendered-DOM gates
 * (glyph-bounds, layout-alignment) with cheap, provider-free invariants that hold for every
 * archetype/register without rendering a page. Enforced by governed-css-audit.test.ts against the
 * real emitted CSS, so a regression fails the mechanical suite rather than a human review board.
 */

export type V7GovernedCssFindingKind = "ink-gap-container" | "unpainted-palette";

export interface V7GovernedCssFinding {
  kind: V7GovernedCssFindingKind;
  selector: string;
  reason: string;
}

/** Innermost `selector{decls}` pairs; nested @media wrappers are skipped because their block holds braces. */
function* cssRules(css: string): Generator<{ selector: string; body: string }> {
  for (const match of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = (match[1] ?? "").trim();
    const body = (match[2] ?? "").toLowerCase();
    if (!selector || selector.startsWith("@")) continue;
    yield { selector, body };
  }
}

/**
 * Flags the "ink-gap container" anti-pattern: a grid/flex container that paints its own background
 * with `currentColor` and separates children with a positive `gap`, relying on the children to cover
 * the fill. Any track a child does not occupy — a 3-item strip wrapping into a 2-column grid, an
 * uneven final row — leaks the container ink as a solid phantom cell. The durable construction is a
 * transparent container plus a per-child `box-shadow`/`outline` hairline, which cannot paint an
 * unoccupied track. This exact pattern produced the diorama/steampunk instrument-mechanism ghost cell
 * and is latent in any component built the same way.
 */
export function findInkGapContainers(css: string): readonly V7GovernedCssFinding[] {
  const findings: V7GovernedCssFinding[] = [];
  const seen = new Set<string>();
  for (const { selector, body } of cssRules(css)) {
    const isTrack = /display\s*:\s*(inline-)?(grid|flex)/.test(body);
    const hasPositiveGap = /(?:^|;|\s)(?:gap|column-gap|row-gap)\s*:\s*(?!0(?:\D|$)|normal)[^;]/.test(body);
    const inkFill = /background(?:-color)?\s*:\s*currentcolor/.test(body);
    if (isTrack && hasPositiveGap && inkFill && !seen.has(selector)) {
      seen.add(selector);
      findings.push({
        kind: "ink-gap-container",
        selector,
        reason: "grid/flex container fills itself with currentColor and reveals it through a positive gap; an unoccupied track paints a solid phantom cell. Use a transparent container with a per-child hairline instead.",
      });
    }
  }
  return findings;
}

/**
 * Flags an archetype that redefines the governed palette but never paints it. A family scope that
 * sets `--asa-color-bg` / `--asa-color-fg` and applies neither `background` nor `color` leaves the
 * V5 root design system painting the page, so the family's own ink lands on a foreign ground —
 * light-on-light body text under a dark family, which surfaces late as a contrast failure during
 * capture. This is the Dimensional Chrome v1 defect.
 *
 * The invariant is archetype-scoped, not per-rule: register rules legitimately redefine only the
 * cascading custom properties, because the archetype rule is what paints. Verified against the
 * corpus at adoption — 21 of 24 archetypes redefine the palette and all 21 apply it.
 *
 * `registerOwners` maps registerId → archetypeId so register-scoped rules are attributed to the
 * family that owns them.
 */
export function findUnpaintedPalettes(
  css: string,
  registerOwners: Readonly<Record<string, string>>,
): readonly V7GovernedCssFinding[] {
  const scopes = new Map<string, { redefines: boolean; paintsBackground: boolean; paintsColor: boolean }>();
  for (const { selector, body } of cssRules(css)) {
    const archetypeMatch = selector.match(/data-asa-archetype=([a-z0-9-]+)/);
    const registerMatch = selector.match(/data-asa-register=([a-z0-9-]+)/);
    const archetypeId = archetypeMatch?.[1] ?? (registerMatch?.[1] ? registerOwners[registerMatch[1]] : undefined);
    if (!archetypeId) continue;
    const scope = scopes.get(archetypeId) ?? { redefines: false, paintsBackground: false, paintsColor: false };
    if (/--asa-color-(bg|fg)\s*:/.test(body)) scope.redefines = true;
    if (/(?:^|;)\s*background(?:-color|-image)?\s*:/.test(body)) scope.paintsBackground = true;
    if (/(?:^|;)\s*color\s*:/.test(body)) scope.paintsColor = true;
    scopes.set(archetypeId, scope);
  }
  const findings: V7GovernedCssFinding[] = [];
  for (const [archetypeId, scope] of scopes) {
    if (!scope.redefines) continue;
    const missing = [
      scope.paintsBackground ? "" : "background",
      scope.paintsColor ? "" : "color",
    ].filter(Boolean);
    if (missing.length === 0) continue;
    findings.push({
      kind: "unpainted-palette",
      selector: `.asa-v7-page[data-asa-archetype=${archetypeId}]`,
      reason: `redefines the governed palette but never applies ${missing.join(" or ")} in its own scope, ` +
        "so the root design system paints the page instead",
    });
  }
  return findings;
}

export interface V7GovernedCssReport {
  schemaVersion: 1;
  ruleCount: number;
  findings: readonly V7GovernedCssFinding[];
}

export interface AuditGovernedCssOptions {
  /** registerId → archetypeId, so register-scoped rules are attributed to their owning family. */
  registerOwners?: Readonly<Record<string, string>>;
}

/** Runs every governed-CSS invariant over one stylesheet and returns a stable report. */
export function auditGovernedCss(css: string, options: AuditGovernedCssOptions = {}): V7GovernedCssReport {
  let ruleCount = 0;
  for (const _ of cssRules(css)) ruleCount += 1;
  const findings = [
    ...findInkGapContainers(css),
    ...findUnpaintedPalettes(css, options.registerOwners ?? {}),
  ].sort((left, right) => left.kind.localeCompare(right.kind) || left.selector.localeCompare(right.selector));
  return { schemaVersion: 1, ruleCount, findings };
}
