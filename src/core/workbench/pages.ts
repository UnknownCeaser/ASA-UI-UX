/**
 * addPageToSystem — "generate another page" within a committed identity (Phase 3).
 *
 * The new page is composed CONSTRAINED to the system's locked DesignSystem (same tokens, brief as
 * fixed art-direction) and reuses the system's bespoke logo, so it reads as a sibling of the
 * existing pages rather than a fresh take on the prompt. The composer is injected (ComposePageFn)
 * so this orchestration is unit-testable without the LLM; the server wires the real composeVibe.
 */

import type { Archetype } from "../archetypes/types.js";
import type { ProductContext } from "../../types.js";
import type { DesignSystem } from "../design-system/types.js";
import type { WorkbenchPage } from "./types.js";
import type { WorkbenchSessionManager } from "./session.js";

export interface ComposePageArgs {
  archetype: Archetype;
  prompt: string;
  productCtx: ProductContext;
  /** The committed system's design — composed against, not re-resolved. */
  lockedDesignSystem: DesignSystem;
  /** The system's bespoke logo URL, when one is ready (find_image's "logo" slot returns it). */
  brandLogoUrl?: string;
}

export type ComposePageFn = (args: ComposePageArgs) => Promise<{ html: string }>;

export interface AddPageDeps {
  sessions: WorkbenchSessionManager;
  getArchetype(id: string): Archetype | undefined;
  classifyProduct(prompt: string): Promise<ProductContext>;
  composePage: ComposePageFn;
}

export class AddPageError extends Error {}

/** A short, capitalized page title derived from the page prompt. */
export function deriveTitle(prompt: string, max = 48): string {
  const t = prompt.replace(/\s+/g, " ").trim();
  if (!t) return "Page";
  const titled = t.charAt(0).toUpperCase() + t.slice(1);
  return titled.length > max ? `${titled.slice(0, max - 1)}…` : titled;
}

export async function addPageToSystem(
  systemId: string,
  prompt: string,
  deps: AddPageDeps,
): Promise<WorkbenchPage> {
  const trimmed = prompt.trim();
  if (!trimmed) throw new AddPageError("page prompt is required");

  const sys = await deps.sessions.get(systemId);
  if (!sys) throw new AddPageError(`workbench system ${systemId} not found`);
  const archetype = deps.getArchetype(sys.archetypeId);
  if (!archetype) throw new AddPageError(`unknown archetype "${sys.archetypeId}" for system ${systemId}`);

  const productCtx = await deps.classifyProduct(trimmed);
  const logo = sys.assets.find((a) => a.slot === "logo" && a.status === "ready" && a.renderedPath);

  const { html } = await deps.composePage({
    archetype,
    prompt: trimmed,
    productCtx,
    lockedDesignSystem: sys.ds,
    ...(logo?.renderedPath ? { brandLogoUrl: logo.renderedPath } : {}),
  });

  // Next free index — page 0 is the seed; new pages append.
  const nextIdx = sys.pages.reduce((max, p) => Math.max(max, p.idx), -1) + 1;
  return deps.sessions.addPage(systemId, { idx: nextIdx, title: deriveTitle(trimmed), html });
}
