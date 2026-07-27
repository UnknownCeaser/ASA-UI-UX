import { del, getJson, patchJson, postJson, designUrl } from "./client";
import type { Design } from "./types";

export function listDesigns(boardId?: string): Promise<Design[]> {
  const qs = boardId ? `?boardId=${encodeURIComponent(boardId)}` : "";
  return getJson<Design[]>(`/designs${qs}`);
}

export function getDesign(id: string): Promise<Design> {
  return getJson<Design>(`/designs/${id}`);
}

export function patchDesign(
  id: string,
  patch: Partial<Pick<Design, "boardId">>
): Promise<Design> {
  return patchJson<Design>(`/designs/${id}`, patch);
}

export function forkDesign(
  id: string,
  body: { newPrompt?: string; variantCount?: number } = {}
): Promise<{ jobId: string }> {
  // the endpoint requires designId in the BODY too (isForkRequest) — posting without it 400s
  return postJson<{ jobId: string }>(`/fork/${id}`, { designId: id, ...body });
}

export interface RemixLayoutResponse {
  design: { id: string; filepath: string };
  variantId: string;
  fromVariantId: string | null;
  surface: "ui" | "page";
  distinct: boolean;
}

/** Deterministic ($0, no LLM) layout remix — re-renders the identity at its next layout skeleton and
 *  returns a NEW design. 422 when the design has no resolved identity (legacy) — fall back to fork. */
export function remixLayout(id: string): Promise<RemixLayoutResponse> {
  return postJson<RemixLayoutResponse>(`/remix-layout/${id}`, {});
}

export function designFileUrl(id: string): string {
  return designUrl(`/design-file/${id}`);
}

/** Style-Dropper (feed surface): re-skin the target vibe with the source vibe's identity. */
export function applyVibeStyle(
  targetId: string,
  sourceVibeId: string,
  groups?: string[],
): Promise<{ ok: boolean; rethemed: boolean }> {
  return postJson<{ ok: boolean; rethemed: boolean }>(
    `/style-drop-vibe/${targetId}`,
    groups && groups.length ? { sourceVibeId, groups } : { sourceVibeId },
  );
}

export function deleteDesign(id: string): Promise<void> {
  return del(`/designs/${id}`);
}
