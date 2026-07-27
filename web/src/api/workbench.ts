import { getJson, postJson, asaUrl, designUrl } from "./client";
import type { Workbench, WorkbenchPalette, RepropagateResult } from "./types";

/** Click-in: commit a vibe into a persistent workbench system. Returns its id. */
export function commitFromVibe(vibeId: string): Promise<{ systemId: string }> {
  return postJson<{ systemId: string }>(`/workbench/from-vibe/${vibeId}`);
}

/** The committed identity + its pages + the bench asset manifest. */
export function getWorkbench(systemId: string): Promise<Workbench> {
  return getJson<Workbench>(`/workbench/${systemId}`);
}

/** Lightweight committed-system summary (for the Style-Dropper source picker). */
export interface SystemSummary {
  id: string;
  prompt: string;
  archetypeId: string;
  createdAt: string;
}

/** All committed systems (most recent first) — to pick a style-drop source. */
export function listSystems(): Promise<SystemSummary[]> {
  return getJson<SystemSummary[]>(`/workbench`);
}

/** Style-Dropper (workbench surface): transfer a source system's identity onto this one. */
export function applyWorkbenchStyle(
  targetId: string,
  sourceSystemId: string,
  groups?: string[],
): Promise<RepropagateResult> {
  return postJson<RepropagateResult>(
    `/workbench/${targetId}/style-drop`,
    groups && groups.length ? { sourceSystemId, groups } : { sourceSystemId },
  );
}

/** Add a page within the locked identity — composed as a sibling of the existing pages. */
export function addWorkbenchPage(
  systemId: string,
  prompt: string,
): Promise<{ id: string; idx: number; title: string | null }> {
  return postJson(`/workbench/${systemId}/pages`, { prompt });
}

/** Edit the identity's colour tokens — re-themes every page + recolors palette-by-name assets. */
export function editWorkbenchTokens(
  systemId: string,
  color: Partial<WorkbenchPalette>,
): Promise<RepropagateResult> {
  return postJson(`/workbench/${systemId}/tokens`, { color });
}

/** Edit ANY token groups (colour + structural: radius/grid/typography/…) — the full TokenEdit. */
export function editWorkbenchTokensRaw(
  systemId: string,
  edit: Record<string, unknown>,
): Promise<RepropagateResult> {
  return postJson(`/workbench/${systemId}/tokens`, edit);
}

/** Download URL for the system's DTCG token export (Figma / Style Dictionary / Tokens Studio). */
export function tokensExportUrl(systemId: string): string {
  return asaUrl(`/workbench/${systemId}/tokens.json`);
}

/** Generate a bespoke vector illustration (Picasso) coherent with the system identity. */
export function generateIllustration(systemId: string, subject: string): Promise<{ slot: string }> {
  return postJson(`/workbench/${systemId}/illustrations`, { subject });
}

/** Generate a cinemagraph hero (Scopper) — a self-contained, embeddable animated widget. */
export function generateHero(systemId: string): Promise<{ slot: string }> {
  return postJson(`/workbench/${systemId}/hero`);
}

/** Generate a terminal/glitch ASCII motion widget (deterministic, no key). */
export function generateAsciiMotion(systemId: string): Promise<{ slot: string; renderedPath: string }> {
  return postJson(`/workbench/${systemId}/ascii`);
}

/** Apply an optical lens (chroma | bloom | halo) to a vector asset (logo/illustration). */
export function applyAssetLens(
  systemId: string,
  slot: string,
  preset: "chroma" | "bloom" | "halo",
): Promise<{ slot: string; preset: string; renderedPath: string }> {
  return postJson(`/workbench/${systemId}/assets/${slot}/lens`, { preset });
}

/** Open a page on the embedded OpenPencil canvas — pushes it into the app, returns its node id. */
export function openPageOnCanvas(
  systemId: string,
  pageId: string,
): Promise<{ docRef: string; canvasUrl: string | null }> {
  return postJson(`/workbench/${systemId}/pages/${pageId}/canvas`);
}

/** URL of a page's raw HTML (for the preview iframe) — untrusted, so served from the designs origin. */
export function workbenchPageFileUrl(systemId: string, pageId: string): string {
  return designUrl(`/workbench/${systemId}/pages/${pageId}/file`);
}

/** Resolve a manifest renderedPath (already root-relative, e.g. /vibes/<id>/logo.svg) to a fetchable URL.
 *  These are untrusted bench-asset widgets/images → the designs origin (Phase 4d). */
export function assetUrl(renderedPath: string): string {
  return designUrl(renderedPath);
}
