import { asaFetch, postJson, ApiError } from "./client";

export type StyleAxes = {
  density: "airy" | "balanced" | "dense";
  ornament: "none" | "restrained" | "expressive" | "maximal";
  motion: "still" | "subtle" | "expressive";
  mediaMode: "typographic" | "geometric" | "photographic" | "illustrative" | "data";
  typographyContrast: "restrained" | "contrasted" | "extreme";
  asymmetry: "none" | "controlled" | "pronounced";
};

export type StyleIntent = { archetypeId?: string; registerId?: string; axes?: Partial<StyleAxes> };

export interface UploadedV7Image {
  id: string;
  src: string;
  description: string;
  width: number;
  height: number;
}

export async function uploadV7Image(file: File): Promise<UploadedV7Image> {
  const description = file.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").trim() || "Uploaded image";
  const response = await asaFetch(`/v7/assets/images?description=${encodeURIComponent(description)}`, {
    method: "POST",
    headers: { "Content-Type": file.type },
    body: file,
  });
  if (!response.ok) {
    const body = await response.text().catch(() => "");
    throw new ApiError(`Image upload → HTTP ${response.status}`, response.status, body);
  }
  const result = await response.json() as { asset: UploadedV7Image };
  return result.asset;
}

export function startGeneration(body: {
  prompt: string;
  variantCount: number;
  /** Phase 6 style seed — pins the batch's base palette to a named colorMood (or explicit palette). */
  styleSeed?: { colorMood?: string };
  styleIntent?: StyleIntent;
  mediaAssetIds?: string[];
}): Promise<{ jobId: string }> {
  return postJson<{ jobId: string }>(`/generate`, body);
}

export interface V7GenerateResult {
  status: "complete" | "rejected" | "skipped" | "failed" | "disabled";
  designId?: string;
  reason?: string;
  error?: string;
}

/**
 * The V7 engine path: one governed agent-authored page, synchronous — the response arrives when
 * the agent finishes (or a gate refuses), so expect this to hold the connection for a while.
 * A "rejected" result is a design worth opening: the gates say exactly what they refused.
 */
export function startV7Generation(body: {
  prompt: string;
  archetypeId?: string;
  registerId?: string;
}): Promise<V7GenerateResult> {
  return postJson<V7GenerateResult>(`/v7/generate`, body);
}

/**
 * Grow an existing feed: append `count` more vibes by deepening the job's already-selected
 * directions (intra-archetype divergence). Returns the index range the server will emit, so the
 * UI can seed placeholders. New vibe_* events arrive on the same SSE stream.
 */
export function appendGeneration(
  jobId: string,
  count: number,
): Promise<{ jobId: string; startIndex: number; count: number }> {
  return postJson<{ jobId: string; startIndex: number; count: number }>(
    `/generate/${jobId}/append`,
    { count },
  );
}
