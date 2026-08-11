/**
 * The palette a page ACTUALLY renders in.
 *
 * A register's colour identity lives in the stylesheet — `.asa-v7-page[data-asa-register=X]` sets
 * `--asa-color-*` directly — while everything that generates art reads `DesignSystem.tokens.color`.
 * Those are two different palettes for one page, and 85 of 96 registers override at least one colour
 * this way, so for most of the board every generated plate was made from colours the page never
 * shows. Round 6 caught it in the plainest possible form: parallax-atrium renders near-black navy
 * with a cyan accent, and both reviewers of its editorial cell failed the acid yellow-green slab
 * sitting in the middle of it — #b6ff00, the *archetype token* accent, which appears nowhere on the
 * page. It is very likely the same cause behind "the same recoloured asset across most pages", since
 * every register of one archetype resolves to that archetype's one token palette.
 *
 * The fix keeps a single source of truth rather than adding a second one: the stylesheet the page is
 * about to render IS the answer, so the palette is read back out of it. Resolution follows the
 * cascade — tokens, then the archetype's override, then the register's — and merges per colour,
 * because most registers restate only the two or three that carry their identity.
 */

/** Only literal hex is usable: a `color-mix()` or `var()` value has no single colour to hand a plate. */
const HEX = /^#(?:[0-9a-f]{3}|[0-9a-f]{6}|[0-9a-f]{8})$/i;

export const V7_PALETTE_ROLES = ["bg", "fg", "accent", "muted", "surface"] as const;

export type V7PaletteRole = (typeof V7_PALETTE_ROLES)[number];

export type V7Palette = Record<V7PaletteRole, string>;

/**
 * Declarations inside a media query are a responsive variation, not the page's palette, so they are
 * removed before scanning. Nesting is one level deep in these sheets, but the scan balances braces
 * anyway so a future nested block cannot silently leak a breakpoint colour into asset generation.
 */
function stripAtRules(css: string): string {
  // Comments first: a naive selector scan otherwise reads the prose preceding a rule as part of its
  // selector, which silently drops that rule from every scan built on this — the on-accent
  // derivation lost corporate-1997 to a comment added directly above its palette block.
  css = css.replace(/\/\*[\s\S]*?\*\//g, "");
  let out = "";
  for (let index = 0; index < css.length; index += 1) {
    if (css[index] !== "@") {
      out += css[index];
      continue;
    }
    const open = css.indexOf("{", index);
    if (open === -1) break;
    let depth = 0;
    let cursor = open;
    for (; cursor < css.length; cursor += 1) {
      if (css[cursor] === "{") depth += 1;
      else if (css[cursor] === "}") {
        depth -= 1;
        if (depth === 0) break;
      }
    }
    index = cursor;
  }
  return out;
}

/** Every `--asa-color-*: #hex` a selector sets, last declaration winning as the cascade would. */
function declarationsFor(css: string, attribute: string, value: string): Partial<V7Palette> {
  const found: Partial<V7Palette> = {};
  const selector = `.asa-v7-page[data-asa-${attribute}=${value}]{`;
  let index = css.indexOf(selector);
  while (index !== -1) {
    const open = index + selector.length;
    const close = css.indexOf("}", open);
    if (close === -1) break;
    for (const match of css.slice(open, close).matchAll(/--asa-color-([a-z-]+)\s*:\s*([^;]+)/g)) {
      const role = match[1] as V7PaletteRole;
      const hex = match[2]!.trim();
      if (V7_PALETTE_ROLES.includes(role) && HEX.test(hex)) found[role] = hex;
    }
    index = css.indexOf(selector, close);
  }
  return found;
}

/**
 * The page's rendered palette: token defaults, overridden by the archetype's stylesheet colours, then
 * by the register's. Anything a sheet states as a non-literal keeps the token beneath it, which is
 * the same thing the browser resolves to.
 */
export function resolveRenderedPalette(options: {
  css: string;
  tokens: V7Palette;
  archetypeId: string;
  registerId?: string | undefined;
}): V7Palette {
  const css = stripAtRules(options.css);
  return {
    ...options.tokens,
    ...declarationsFor(css, "archetype", options.archetypeId),
    ...(options.registerId ? declarationsFor(css, "register", options.registerId) : {}),
  };
}

/**
 * Every register the sheet names, and whether it states its own `--asa-color-on-accent`.
 *
 * One pass, because the caller needs all of them: re-resolving 96 registers through
 * `resolveRenderedPalette` would re-scan a 590KB sheet 96 times on every render.
 */
function registerScopes(css: string): Map<string, { palette: Partial<V7Palette>; statesOnAccent: boolean }> {
  const scopes = new Map<string, { palette: Partial<V7Palette>; statesOnAccent: boolean }>();
  for (const rule of css.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const body = rule[2]!;
    if (!body.includes("--asa-color-")) continue;
    // Comma groups are common (three registers sharing one palette), so every branch is read, and
    // only a branch that IS the bare register scope counts — a descendant selector styles a part of
    // the page, not the page's palette.
    for (const branch of rule[1]!.split(",")) {
      const scope = branch.trim().match(/^\.asa-v7-page\[data-asa-register=("?)([a-z0-9-]+)\1\]$/);
      if (!scope) continue;
      const entry = scopes.get(scope[2]!) ?? { palette: {}, statesOnAccent: false };
      for (const declaration of body.matchAll(/--asa-color-([a-z-]+)\s*:\s*([^;]+)/g)) {
        const role = declaration[1] as V7PaletteRole | "on-accent";
        const value = declaration[2]!.trim();
        if (role === "on-accent") entry.statesOnAccent = true;
        else if (V7_PALETTE_ROLES.includes(role) && HEX.test(value)) entry.palette[role] = value;
      }
      scopes.set(scope[2]!, entry);
    }
  }
  return scopes;
}

/**
 * The ink that belongs on each register's accent, restated per register.
 *
 * `--asa-color-on-accent` is computed ONCE from the identity's token accent and set on `:root`. But
 * 38 register scopes restate `--asa-color-accent` in the stylesheet and none of them recompute the
 * ink that goes on it, so every `.asa-v7-button.is-solid` and boxed CTA in those registers wore an
 * ink chosen for a colour the page no longer uses. The surface-pairing matrix measured the result:
 * illuminated-manuscript's CTA headline at 2.46:1, ansi-bbs's button at 1.07:1 — mark-independent,
 * pre-existing, and invisible to every gate that reads tokens rather than the rendered sheet.
 *
 * Derived rather than hand-written, for the reason the whole module exists: the stylesheet is the
 * one place a register's colours are true, so the ink that pairs with them is computed from it and
 * cannot drift. A register that states its own on-accent keeps it — an explicit choice outranks a
 * derived one. Emitted last so it wins the cascade at equal specificity; rules for registers of
 * other archetypes never match the page and cost nothing but bytes.
 */
export function renderRegisterOnAccentCss(options: {
  css: string;
  tokens: V7Palette;
  archetypeId: string;
  onAccent: (accent: string, bg: string, fg: string) => string;
}): string {
  const css = stripAtRules(options.css);
  const archetype = declarationsFor(css, "archetype", options.archetypeId);
  const blocks: string[] = [];
  for (const [id, scope] of registerScopes(css)) {
    if (scope.statesOnAccent) continue;
    const palette = { ...options.tokens, ...archetype, ...scope.palette };
    if (!scope.palette.accent) continue; // Nothing moved; the root value still fits.
    // Always quoted: a register id may begin with a digit ("1963-art-department"), which is not a
    // valid unquoted attribute value.
    blocks.push(`.asa-v7-page[data-asa-register="${id}"]{--asa-color-on-accent:${options.onAccent(palette.accent, palette.bg, palette.fg)}}`);
  }
  return blocks.join("");
}
