/**
 * API types — mirror the ASA backend's wire shapes.
 *
 * Authoritative shapes are inferred from
 * asa/ide/vscode-extension/src/panel.ts and asa/SETUP.md. When the backend
 * adds a field, mirror it here so the frontend's React Query cache stays
 * typed end-to-end.
 */

export interface Design {
  id: string;
  prompt: string;
  createdAt: string; // ISO timestamp
  boardId?: string | null;
  archetypeId?: string;
  archetypeName?: string;
  fitReasoning?: string;
  resolvedV7Style?: import("./generate").StyleIntent & { registerId: string; axes: import("./generate").StyleAxes };
  filepath?: string;
}

export interface Board {
  id: string;
  name: string;
  createdAt?: string;
  count?: number;
}

export interface ArchetypeScore {
  archetypeId: string;
  archetypeName: string;
  reasoning: string;
}

export interface Vibe {
  vibeIndex: number;
  vibeId: string;
  archetypeId: string;
  archetypeName: string;
  filepath?: string;
  fitReasoning?: string;
  resolvedV7Style?: import("./generate").StyleIntent & { registerId: string; axes: import("./generate").StyleAxes };
}

export interface GenerationJob {
  jobId: string;
  prompt: string;
  variantCount: number;
  createdAt: number; // local epoch ms — frontend only
}

export interface HealthResponse {
  ok?: boolean;
  status?: string;
  openpencilEnabled?: boolean;
  openpencilPwaUrl?: string;
  /** Sandbox origin untrusted design HTML is served from (Phase 4d); null ⇒ same origin. The SPA builds
   *  iframe srcs from its build-time VITE_DESIGNS_ORIGIN — this is for parity/observability. */
  designsOrigin?: string | null;
}

// ─── V5 Workbench ───────────────────────────────────────────────────────────

export type AssetStatus = "poster" | "rendering" | "ready" | "error";

export interface WorkbenchPageSummary {
  id: string;
  idx: number;
  title: string | null;
  /** OpenPencil node id once the page has been opened on the canvas; null otherwise. */
  docRef?: string | null;
}

export interface WorkbenchAsset {
  slot: string; // 'logo' | 'hero' | …
  tool: string; // 'sanji' | 'picasso' | …
  status: AssetStatus;
  renderedPath: string | null; // served sidecar URL of the baked output
  error: string | null;
}

export interface WorkbenchPalette {
  bg: string;
  fg: string;
  accent: string;
  muted: string;
  surface: string;
}

/** A committed identity. `ds` is the full DesignSystem; the route reads `palette` for the editor. */
export interface Workbench {
  id: string;
  vibeId: string | null;
  prompt: string;
  archetypeId: string;
  ds: unknown;
  palette: WorkbenchPalette;
  pages: WorkbenchPageSummary[];
  assets: WorkbenchAsset[];
}

export interface RepropagateResult {
  pagesRethemed: number;
  assetsRecolored: string[];
  assetsNeedingRegen: string[];
}
