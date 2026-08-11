/**
 * blueprint-variety ratchet — within a family, no two registers may offer the same skeleton.
 *
 * Two blinded rounds (v7-family-expansion-dimensional-chrome-variants-voice v1/v2) converged on one
 * cause above all others: every page in a family reads as "the same marketing/editorial skeleton"
 * because register blueprints differ only by which concrete component fills one slot. Collapsing
 * components into structural ROLES (frame/opening/scenic/evidence/index/close) captures exactly what
 * reviewers perceive: mercury and parallax were [frame>opening>scenic>evidence>index>close>frame]
 * twice over, however different their slot fillers. Literal blueprint duplicates are BANNED outright;
 * role-identical pairs are pinned debt that may only shrink (the variant-integrity idiom).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { ARCHETYPE_PROFILES } from "./profiles.js";

const ROLE: Readonly<Record<string, string>> = {
  Navbar: "frame", Ticker: "frame", Footer: "frame",
  Hero: "opening", EditorialMasthead: "opening",
  SceneField: "scenic", FlowField: "scenic", SignalFrame: "scenic", DioramaStage: "scenic", InstrumentPanel: "scenic",
  DataLedger: "evidence", Gallery: "evidence", MediaSection: "evidence", StatBand: "evidence", DataFigure: "evidence", TelemetryRail: "evidence", Image: "evidence",
  FeatureGrid: "index", StoryIndex: "index",
  CTA: "close", ArticleBody: "close",
};

const KNOWN_ROLE_IDENTICAL: readonly string[] = [
  // Cleared to zero (was 32 groups): every register in every family now runs a structurally
  // distinct arc even after role collapse. Kept as a tripwire — a new register or blueprint
  // edit that recreates a shared skeleton fails here with the exact group named.
];

function groups(collapse: (section: string) => string): string[] {
  const found: string[] = [];
  for (const profile of ARCHETYPE_PROFILES) {
    for (const kind of ["marketing", "editorial"] as const) {
      const seen = new Map<string, string[]>();
      for (const register of profile.registers) {
        const key = (register.layout.sectionBlueprint[kind] ?? []).map(collapse).join(">");
        if (!seen.has(key)) seen.set(key, []);
        seen.get(key)!.push(register.id);
      }
      for (const ids of seen.values()) if (ids.length > 1) found.push(`${profile.archetypeId}/${kind}|${ids.join(", ")}`);
    }
  }
  return found;
}

test("no two registers in a family share a literal blueprint", () => {
  assert.deepEqual(groups((section) => section), [], "identical section blueprints within a family");
});

test("role-identical blueprints within a family only shrink", () => {
  const current = groups((section) => ROLE[section] ?? section);
  const added = current.filter((entry) => !KNOWN_ROLE_IDENTICAL.includes(entry));
  const fixed = KNOWN_ROLE_IDENTICAL.filter((entry) => !current.includes(entry));
  assert.deepEqual(added, [], `new role-identical blueprint group(s): ${added.join(" · ")}`);
  assert.deepEqual(fixed, [], `now distinct — remove from the pin so the ratchet holds: ${fixed.join(" · ")}`);
});
