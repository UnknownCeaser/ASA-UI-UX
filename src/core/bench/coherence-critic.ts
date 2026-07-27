/**
 * Coherence critic (ASA V5, Wave 4) — a DETERMINISTIC gate that verifies a composed page actually built
 * from its identity, rather than reinventing colours/fonts. The whole coherence spine of ASA V5 is that
 * the page CSS and every bench asset (logo / cinemagraph / ascii-art / lens / mirror hero) are briefed
 * from ONE token tree; a page that ignores the `--asa-*` tokens and hardcodes its own palette will not
 * re-theme and will drift from its own logo and generated assets. That's the failure this catches.
 *
 * High-signal + false-positive-averse: it fires only when the token spine is EGREGIOUSLY ignored (zero
 * token colour usage on a colour-heavy page), not when a page merely derives a few shades (which the
 * design-system prompt explicitly allows). Folded into critiqueDesign next to the lens critic.
 */

import type { DesignSystem } from "../design-system/types.js";

export type CoherenceSeverity = "P0" | "P1" | "P2";

export interface CoherenceFinding {
  severity: CoherenceSeverity;
  code: string;
  message: string;
}

/** Audit a page's use of the identity token spine. Pure. `ds` supplies the identity fonts to look for. */
export function auditCoherence(html: string, ds: DesignSystem): CoherenceFinding[] {
  const findings: CoherenceFinding[] = [];
  const lowered = html.toLowerCase();

  const colorVarUses = (html.match(/var\(--asa-color-/g) ?? []).length;
  const typoVarUses = (html.match(/var\(--asa-typography-/g) ?? []).length;
  // 6- or 3-digit hex literals actually used as colours (rough — good enough to gauge palette source).
  const hexUses = (html.match(/#[0-9a-fA-F]{6}\b/g) ?? []).length + (html.match(/#[0-9a-fA-F]{3}\b/g) ?? []).length;

  // ── Rule 1 (P1): the colour spine was ignored ────────────────────────────────────────────────
  // A colour-heavy page that references the accent/bg/fg tokens ZERO times built its own palette from
  // scratch — it can't re-theme and won't match its logo or bench assets.
  if (colorVarUses === 0 && hexUses >= 10) {
    findings.push({
      severity: "P1",
      code: "color-spine-ignored",
      message: `The page hardcodes ${hexUses} colours and references the identity colour tokens (var(--asa-color-*)) ZERO times — it will not re-theme and will drift from its own logo + generated assets. Build colour from the --asa-color-* tokens (deriving shades via color-mix is fine).`,
    });
  }

  // ── Rule 2 (P2): the type spine was ignored ──────────────────────────────────────────────────
  // Collect the identity's own family names; if the page declares font-family but references neither the
  // typography tokens nor any identity family, its typography has drifted from the system.
  const identityFamilies = [
    ...ds.tokens.typography.displayFamily.family,
    ...ds.tokens.typography.bodyFamily.family,
    ...ds.tokens.typography.monoFamily.family,
  ]
    .map((f) => f.toLowerCase().replace(/["']/g, "").trim())
    .filter((f) => f.length > 2 && !["serif", "sans-serif", "monospace", "system-ui"].includes(f));

  const declaresFont = /font-family\s*:/.test(lowered);
  const usesIdentityFamily = identityFamilies.some((f) => lowered.includes(f));
  if (declaresFont && typoVarUses === 0 && !usesIdentityFamily && identityFamilies.length > 0) {
    findings.push({
      severity: "P2",
      code: "type-spine-ignored",
      message: `The page sets font-family but uses neither the typography tokens (var(--asa-typography-*)) nor any of the identity's families (${identityFamilies.slice(0, 3).join(", ")}). Its type has drifted from the system.`,
    });
  }

  return findings;
}

/** Format findings as the `"P1: <message>"` issue strings the critique pass collects. */
export function coherenceFindingsAsIssues(findings: CoherenceFinding[]): string[] {
  return findings.map((f) => `${f.severity}: ${f.message}`);
}
