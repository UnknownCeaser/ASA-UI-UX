import { postJson } from "./client";
import type { RefineTarget } from "@/components/canvas/targeting";
import type { StyleAxes } from "./generate";

export function startRefinement(
  designId: string,
  body: { turn: string; target?: RefineTarget; styleChange?: { registerId?: string; axes?: Partial<StyleAxes> } }
): Promise<{ jobId: string }> {
  return postJson<{ jobId: string }>(`/refine/${designId}`, body);
}
