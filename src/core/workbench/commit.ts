/**
 * commitVibeToSystem — the click-in step.
 *
 * Turns a vibe (a cheap DIRECTION, stored as a `designs` row) into a committed
 * identity (a persistent workbench scoped to a DesignSystem). The bridge is the
 * vibe's PERSISTED DesignSystem (the `.ds.json` sidecar written at generation) —
 * the exact identity the page was built against, including its divergence seed,
 * palette-family variant, and any LLM-authored identity take. Legacy vibes with
 * no readable sidecar fall back to re-resolving {archetype, vibeId, prompt},
 * which reproduces only the canonical member (pre-variety behaviour).
 *
 * Deps are injected so this is unit-testable without a DB or the archetype registry
 * (commit.test.ts); the server wires the real getDesign / getArchetype / manager.
 */

import type { Archetype } from "../archetypes/types.js";
import { resolveDesignSystem } from "../design-system/index.js";
import { validateDesignSystem } from "../design-system/validate.js";
import type { DesignSystem } from "../design-system/types.js";
import type { WorkbenchSystem } from "./types.js";
import type { WorkbenchSessionManager } from "./session.js";
import type { AssetUpsert } from "./store.js";

export interface CommitDeps {
  /** Load the vibe's prompt + archetype id (from the designs row). */
  getVibe(vibeId: string): Promise<{ prompt: string; archetypeId: string | null } | null>;
  /** Load the vibe's HTML (page 0 seed). May be null for a legacy/empty row. */
  getVibeHtml(vibeId: string): Promise<string | null>;
  /**
   * Load the vibe's PERSISTED DesignSystem (the `.ds.json` sidecar written at generation) — the
   * exact identity the page was built against, carrying its divergence seed / palette variant /
   * authored take. Optional; null (or an invalid record) falls back to canonical re-resolve.
   */
  getVibeDs?(vibeId: string): Promise<DesignSystem | null>;
  /** Resolve an archetype id to its definition (the registry). */
  getArchetype(id: string): Archetype | undefined;
  /**
   * Load the vibe's fan-out-generated bench asset specs as ready-to-mark upserts (status "ready").
   * Click-in re-resolves the DS from scratch (empty assets), so these carry the generated, re-themeable
   * assets across the boundary into the committed system's manifest — where a token edit can then
   * reproject them. Optional: omitted (or → null) means the vibe had no bench assets.
   */
  getVibeAssets?(vibeId: string): Promise<AssetUpsert[] | null>;
  sessions: WorkbenchSessionManager;
}

/** The HTML page 0 falls back to when a vibe has no stored body (shouldn't happen for v5 vibes). */
const EMPTY_PAGE = `<!DOCTYPE html>
<html lang="en"><head><meta charset="UTF-8" /><title>Untitled</title></head>
<body></body></html>
`;

export class CommitError extends Error {}

/** Structural sanity for an untrusted persisted DesignSystem. validateDesignSystem only checks token
 *  LEAVES it can find — `{}`, a number, or a foreign JSON object all "pass" it — so gate on the shape
 *  every downstream consumer dereferences (meta.id + the five color roles) before trusting the record. */
function isDesignSystemShaped(ds: unknown): ds is DesignSystem {
  if (typeof ds !== "object" || ds === null) return false;
  const d = ds as { meta?: { id?: unknown }; tokens?: { color?: Record<string, { hex?: unknown } | undefined> } };
  if (typeof d.meta?.id !== "string" || !d.meta.id) return false;
  const color = d.tokens?.color;
  if (typeof color !== "object" || color === null) return false;
  return (["bg", "fg", "accent", "muted", "surface"] as const).every((k) => typeof color[k]?.hex === "string");
}

export async function commitVibeToSystem(
  vibeId: string,
  deps: CommitDeps,
): Promise<WorkbenchSystem> {
  const vibe = await deps.getVibe(vibeId);
  if (!vibe) throw new CommitError(`vibe ${vibeId} not found`);
  if (!vibe.archetypeId) {
    // v4 rows predate archetype_id — they can't be re-resolved into an identity.
    throw new CommitError(
      `vibe ${vibeId} has no archetype — only v5 vibes (with a recorded archetype) are committable`,
    );
  }
  const archetype = deps.getArchetype(vibe.archetypeId);
  if (!archetype) throw new CommitError(`unknown archetype "${vibe.archetypeId}" for vibe ${vibeId}`);

  // Prefer the persisted identity (exact, incl. divergence/authored take); re-resolve is the
  // legacy fallback and reproduces only the canonical member. A sidecar that fails validation
  // (corrupt/foreign/shapeless file) is treated as absent rather than committing a broken system.
  const persisted = (await deps.getVibeDs?.(vibeId)) ?? null;
  const persistedValid =
    persisted !== null && isDesignSystemShaped(persisted) && validateDesignSystem(persisted).errors.length === 0;
  const ds = persistedValid ? persisted : resolveDesignSystem(archetype, { id: vibeId, prompt: vibe.prompt });
  const seedHtml = (await deps.getVibeHtml(vibeId)) ?? EMPTY_PAGE;

  const system = await deps.sessions.commit({
    vibeId,
    prompt: vibe.prompt,
    archetypeId: vibe.archetypeId,
    ds,
    seedHtml,
  });

  // Re-attach the vibe's fan-out-generated assets to the committed system's manifest. The DS was
  // re-resolved above (empty assets), so this is what makes those assets reprojectable in the workbench.
  const assets = (await deps.getVibeAssets?.(vibeId)) ?? [];
  for (const asset of assets) {
    await deps.sessions.markAsset(system.id, asset);
  }

  return system;
}

/**
 * V6 — commit an IMPORTED DesignSystem directly (the "bring your own identity file" path), BYPASSING
 * resolveDesignSystem: the file itself IS the identity contract, so there's no archetype to re-resolve.
 * Validates the (untrusted) token values first, then commits a fresh system with no originating vibe
 * (vibeId null) and an empty page 0 for the user to build from. Throws CommitError on an invalid file.
 */
export async function commitDesignSystemFile(
  ds: DesignSystem,
  deps: Pick<CommitDeps, "sessions">,
): Promise<WorkbenchSystem> {
  const { errors } = validateDesignSystem(ds);
  if (errors.length) {
    throw new CommitError(`invalid identity file: ${errors.slice(0, 5).join("; ")}`);
  }
  return deps.sessions.commit({
    vibeId: null,
    prompt: ds.meta.prompt ?? "",
    archetypeId: ds.meta.archetypeId,
    ds,
    seedHtml: EMPTY_PAGE,
  });
}
