/**
 * ASA — Shared Type System
 *
 * CSV rows use branded intersection types:  CsvRow & { readonly __brand: "X" }
 * This lets us keep the raw Record<string,string> shape (for CSV parsing)
 * while preventing accidental row-type mix-ups at the generation site.
 */
import type { StyleAxisPreferences } from "./core/v7/contracts.js";

export interface V7StyleIntent {
  archetypeId?: string;
  registerId?: string;
  axes?: StyleAxisPreferences;
}

// ─── Branded CSV row types ────────────────────────────────────────────────────

type Brand<T extends string> = { readonly __brand: T };

/** Row from data/styles.csv */
export type StyleRow = Record<string, string> &
  Brand<"StyleRow"> & {
    No: string;
    "Style Category": string;
    Type: string;
    Keywords: string;
    "AI Prompt Keywords": string;
    "CSS/Technical Keywords": string;
    "Design System Variables": string;
    "Best For": string;
    Era?: string;
  };

/** Row from data/colors.csv */
export type ColorRow = Record<string, string> &
  Brand<"ColorRow"> & {
    No: string;
    "Product Type": string;
    Primary: string;
    "On Primary": string;
    Secondary: string;
    "On Secondary": string;
    Accent: string;
    Background: string;
    Foreground: string;
    Notes: string;
  };

/** Row from data/typography.csv */
export type TypographyRow = Record<string, string> &
  Brand<"TypographyRow"> & {
    No: string;
    "Font Pairing Name": string;
    "Heading Font": string;
    "Body Font": string;
    "Mood/Style Keywords": string;
    "Best For": string;
    "Google Fonts URL": string;
    "CSS Import": string;
    "Tailwind Config": string;
  };

/** Row from data/landing.csv */
export type LandingRow = Record<string, string> &
  Brand<"LandingRow"> & {
    No: string;
    "Pattern Name": string;
    Keywords: string;
    "Section Order": string;
    "Primary CTA Placement": string;
    "Color Strategy": string;
    "Recommended Effects": string;
    "Conversion Optimization": string;
  };

/** Row from data/ux-guidelines.csv */
export type UxGuidelinesRow = Record<string, string> &
  Brand<"UxGuidelinesRow"> & {
    No: string;
    Category: string;
    Issue: string;
    Platform: string;
    Description: string;
    Do: string;
    "Don't": string;
    Severity: string;
  };

/** Row from data/products.csv */
export type ProductRow = Record<string, string> &
  Brand<"ProductRow"> & {
    No: string;
    "Product Type": string;
    Keywords: string;
    "Primary Style Recommendation": string;
    "Secondary Styles": string;
    "Landing Page Pattern": string;
    "Color Palette Focus": string;
  };

/** Row from data/ui-reasoning.csv */
export type UiReasoningRow = Record<string, string> &
  Brand<"UiReasoningRow"> & {
    No: string;
    UI_Category: string;
    Recommended_Pattern: string;
    Style_Priority: string;
    Color_Mood: string;
    Decision_Rules: string; // JSON string: { if_data_heavy: "...", ... }
    Anti_Patterns: string;
  };

/** Row from data/google-fonts.csv — output_cols from core.py */
export type GoogleFontRow = Record<string, string> &
  Brand<"GoogleFontRow"> & {
    Family: string;
    Category: string;
    Stroke: string;
    Classifications: string;
    Styles: string;
    "Variable Axes": string;
    Subsets: string;
    Designers: string;
    "Popularity Rank": string;
    "Google Fonts URL": string;
  };

/** Row from data/icons.csv */
export type IconRow = Record<string, string> &
  Brand<"IconRow"> & {
    No: string;
    Category: string;
    "Icon Name": string;
    Keywords: string;
    Library: string;
    "Import Code": string;
    Usage: string;
  };

/** Row from data/charts.csv */
export type ChartRow = Record<string, string> &
  Brand<"ChartRow"> & {
    No: string;
    "Data Type": string;
    Keywords: string;
    "Best Chart Type": string;
    "Library Recommendation": string;
  };

// ─── Variation Matrix ──────────────────────────────────────────────────────────

/**
 * Design intensity dials sourced from taste-skill.
 * Auto-varied per variant via DIAL_PRESETS in matrix.ts — not user-configurable.
 */
export interface DesignDials {
  /** 1 = perfect symmetry, 10 = artsy chaos */
  designVariance: number;
  /** 1 = static/no movement, 10 = cinematic/magic physics */
  motionIntensity: number;
  /** 1 = art gallery/airy, 10 = pilot cockpit/packed data */
  visualDensity: number;
}

/**
 * Aesthetic direction injected into the prompt's <aesthetic_direction> block.
 * Backed by brutalist-skill, soft-skill, minimalist-skill, and taste-skill.
 */
export type AestheticDirection = "neutral" | "brutalist" | "soft" | "minimalist";

/**
 * One unique combination of design axes assigned to a single generation agent.
 * Sampled from the data/ CSVs with a diversity constraint (no duplicate style rows per batch).
 */
export interface VariationVector {
  style: StyleRow;
  color: ColorRow;
  typography: TypographyRow;
  layout: LandingRow;
  uxPattern: UxGuidelinesRow;
  /** Auto-cycled from DIAL_PRESETS — drives prompt intensity and density */
  dials: DesignDials;
  /** Auto-shuffled — selects which aesthetic skill block is injected */
  aestheticDirection: AestheticDirection;
}

// ─── Product Classification ────────────────────────────────────────────────────

/**
 * Result of the product classification step (Step 1 in the data flow).
 * Shared across all agents in a generation batch.
 */
export interface ProductContext {
  productRow: ProductRow;
  reasoningRow: UiReasoningRow | null;
  /** Parsed decision rules from ui-reasoning.csv Decision_Rules JSON column */
  decisionRules: Record<string, string>;
}

// ─── Inspiration Context ───────────────────────────────────────────────────────

/**
 * Result of the inspiration engine (Step 2).
 * Provides enrichment data injected into every agent in the batch.
 */
export interface InspirationContext {
  styleRows: StyleRow[];
  colorRows: ColorRow[];
  fontRows: TypographyRow[];
  layoutRows: LandingRow[];
  uxRows: UxGuidelinesRow[];
  googleFontRows: GoogleFontRow[];
  /** Top icon library match for the prompt */
  iconRows: IconRow[];
  /** Chart guidance — only populated when "dashboard" detected in prompt */
  chartRows: ChartRow[];
  /** Raw stack guidelines from html-tailwind.csv (injected into every HTML prompt) */
  stackGuidelines: string;
  /** Accessibility rules from app-interface.csv */
  accessibilityRules: string;
}

// ─── Style Dropper ─────────────────────────────────────────────────────────────

/**
 * W3C Design Token JSON — matches Dembrandt --dtcg output format.
 * Dembrandt uses "radius" (not "borderRadius") and W3C color objects
 * (colorSpace + components + hex) rather than plain hex strings.
 */
export interface DesignTokenJSON {
  color?: Record<string, { $value: { colorSpace: string; components: number[]; hex: string }; $type: "color" }>;
  typography?: Record<string, { $value: string; $type: "fontFamily" | "fontSize" | "fontWeight" }>;
  spacing?: Record<string, { $value: string; $type: "dimension" }>;
  /** Dembrandt uses "radius", not "borderRadius" */
  radius?: Record<string, { $value: string; $type: "dimension" }>;
  border?: Record<string, { $value: string; $type: "border" }>;
  shadow?: Record<string, { $value: string; $type: "shadow" }>;
}

/**
 * A named style preset extracted from an existing design.
 * Stored in the style_presets table and used as a generation constraint.
 */
export interface StylePreset {
  name: string;
  primary: StyleRow;
  secondary?: StyleRow;
  color: ColorRow;
  typography: TypographyRow;
  layout: LandingRow;
  /** How strictly the LLM follows the preset (borrowed from klingai intensity concept) */
  intensity: "subtle" | "balanced" | "heavy";
  /** Raw W3C tokens from Dembrandt CSS extraction */
  tokens: DesignTokenJSON;
}

// ─── Concept Layer (v3) ────────────────────────────────────────────────────────

/**
 * Cross-variant diversity manifesto — written once before any HTML agent starts.
 * Each variant receives the full manifesto so it knows what it's being different from.
 */
export interface DiversityManifesto {
  /** One identity line per variant, e.g. "Variant 1 — The maximalist: loud, editorial..." */
  variants: string[];
  /** Full text for injection into <sibling_variants> prompt block */
  raw: string;
}

/**
 * Per-variant design brief — generated with extended thinking before the HTML agent.
 * Schema: ScreenCoder planning agent structure + SpecifyUI SPEC layers + ASA Concept layer.
 */
export interface DesignBrief {
  /** One memorable concept name/phrase: "Terminal Luxe", "Editorial Glass", "The Warm Grid" */
  conceptName: string;
  /** ScreenCoder-derived: layout sections, component inventory, spatial flow */
  region: string;
  /** SpecifyUI-derived: palette decisions, typography choices, effects */
  style: string;
  /** SpecifyUI-derived: visual hierarchy, reading order, what the eye finds first */
  layout: string;
  /** ASA-specific: point of view, the one unforgettable visual decision, what obvious pattern is broken */
  concept: string;
}

// ─── Generation Job ────────────────────────────────────────────────────────────

/** Style-seed palette (Phase 6) — pins the whole batch's base colours to a reference aesthetic. */
export interface SeedPalette {
  bg?: string;
  fg?: string;
  accent?: string;
  muted?: string;
  surface?: string;
}

export interface GenerationJob {
  jobId: string;
  prompt: string;
  variantCount: number;
  productContext: ProductContext;
  inspirationContext: InspirationContext;
  variationVectors: VariationVector[];
  stylePreset?: StylePreset;
  boardId?: string;
  /** When true, runs a critique pass after each design completes */
  enableCritique?: boolean;
  /** V6 — critique loop: keep revising until the audit score reaches this (default 7). */
  critiqueThreshold?: number;
  /** V6 — critique loop: hard cap on revise+re-audit rounds (default 2). */
  critiqueMaxIterations?: number;
  /** Optional style-seed palette pinning the batch's base colours (feeds resolveDesignSystem). */
  seedPalette?: SeedPalette;
  /** Pin the run's divergence offset for a reproducible batch (default: hashed from jobId, so every
   *  run explores a fresh intra-archetype variant). 0 = the canonical, unperturbed identities. */
  varietySeed?: number;
  styleIntent?: V7StyleIntent;
}

// ─── v4 Archetype / Vibe re-exports ───────────────────────────────────────────

// Re-exported from core/archetypes/types so server, webview, and DB all speak
// the same language without reaching into an internal path.
export type {
  Archetype,
  ArchetypePermission,
  ArchetypeReference,
  ArchetypeScore,
  ColorMood,
  LayoutStance,
  Primitive,
  TypographyStance,
  Vibe,
} from "./core/archetypes/types.js";

// ─── SSE Event Types ───────────────────────────────────────────────────────────

/**
 * Discriminated union of all events emitted over the SSE stream to the webview.
 * Each event maps to a UI state transition in the design feed.
 *
 * v4 events (`archetypes_selected`, `vibe_start`, `vibe_complete`, `vibe_error`)
 * sit alongside v3 events so legacy UI code keeps compiling during migration.
 * Phases G/H strip the unused v3 event handlers from the webview.
 */
export type AsaSSEEvent =
  // ─ v3 (legacy, still emitted for callers that haven't migrated) ─
  | { type: "job_start"; jobId: string; variantCount: number }
  | { type: "design_start"; jobId: string; variantIndex: number }
  | { type: "design_chunk"; jobId: string; variantIndex: number; chunk: string }
  | {
      type: "design_complete";
      jobId: string;
      variantIndex: number;
      designId: string;
      filepath: string;
      variationVector: VariationVector;
    }
  | { type: "design_error"; jobId: string; variantIndex: number; error: string }
  | { type: "job_complete"; jobId: string; completedCount: number }
  | { type: "job_error"; jobId: string; error: string }
  | { type: "critique_start"; jobId: string; variantIndex: number }
  | {
      type: "critique_complete";
      jobId: string;
      variantIndex: number;
      score: number;
      issues: string[];
      improved: boolean;
      /** V6 — how many revise+re-audit rounds the critique loop ran (0 = shipped as-is). */
      iterations?: number;
    }
  | { type: "critique_error"; jobId: string; variantIndex: number; error: string }
  | { type: "manifesto_start"; jobId: string }
  | { type: "manifesto_complete"; jobId: string }
  | { type: "briefs_start"; jobId: string; variantCount: number }
  | { type: "briefs_complete"; jobId: string }
  // ─ v4 archetype / vibe pipeline ─
  | {
      type: "archetypes_selected";
      jobId: string;
      selections: {
        archetypeId: string;
        archetypeName: string;
        score: number;
        reasoning: string;
      }[];
      fallbackUsed: boolean;
    }
  | {
      type: "vibe_start";
      jobId: string;
      vibeIndex: number;
      archetypeId: string;
      archetypeName: string;
    }
  | {
      type: "vibe_complete";
      jobId: string;
      vibeIndex: number;
      vibeId: string;
      archetypeId: string;
      archetypeName: string;
      filepath: string;
      primitiveBundle: string[];
      fitReasoning?: string;
      resolvedV7Style?: import("./core/v7/contracts.js").PageStyleCommitment;
    }
  | {
      type: "vibe_error";
      jobId: string;
      vibeIndex: number;
      archetypeId: string;
      error: string;
    }
  // A late-arriving asset (currently the fan-out logo) swapped into an already-completed vibe. The
  // asset URL is STABLE — the client just cache-busts its preview to re-fetch. Lets the logo generation
  // run fully off the critical path: a fast vibe ships with a placeholder mark and the bespoke mark
  // swaps in when it lands, instead of the vibe waiting on it.
  | {
      type: "vibe_asset_update";
      jobId: string;
      vibeIndex: number;
      slot: "logo";
      url: string;
    }
  // ─ v4 refinement (Phase I) — agent loop driving OpenPencil MCP tools ─
  | {
      type: "refinement_start";
      jobId: string;
      designId: string;
      docRef: string | null;
      turn: string;
    }
  | {
      type: "refinement_tool";
      jobId: string;
      toolCallId: string;
      toolName: string;
      args: unknown;
      /** Human-readable label, e.g. "Setting fill on hero". */
      label: string;
    }
  | {
      type: "refinement_tool_result";
      jobId: string;
      toolCallId: string;
      toolName: string;
      isError: boolean;
      summary: string;
    }
  | {
      type: "refinement_complete";
      jobId: string;
      designId: string;
      summary: string;
      toolCallCount: number;
      /** True when the design's HTML actually changed — the client reloads its artboards. */
      htmlUpdated: boolean;
    }
  | {
      type: "refinement_error";
      jobId: string;
      designId: string;
      error: string;
    };

// ─── Refinement session memory (Phase I) ─────────────────────────────────────
// Refinement turns persist in-memory per-design for the lifetime of the server.
// Keeps cross-turn context (so "make it darker" after "swap to red" knows what
// "it" referred to) without needing a DB migration in v4.0.
export interface RefinementTurn {
  user: string;
  assistantSummary: string;
  toolCalls: { name: string; args: unknown }[];
  at: number;
}

// ─── Database Records ──────────────────────────────────────────────────────────

export interface DesignRecord {
  id: string;
  prompt: string;
  filepath: string;
  variation: VariationVector | null;
  stylePreset: StylePreset | null;
  boardId: string | null;
  /** v5: the archetype this vibe resolved from — lets click-in re-resolve its DesignSystem. Null on v4 rows. */
  archetypeId: string | null;
  createdAt: Date;
}

export interface BoardRecord {
  id: string;
  name: string;
  createdAt: Date;
}

export interface StylePresetRecord {
  id: string;
  name: string;
  preset: StylePreset;
  sourceId: string | null;
  createdAt: Date;
}

// ─── API Request/Response ──────────────────────────────────────────────────────

export interface GenerateRequest {
  prompt: string;
  /** Number of design variants to generate. Default: 4. Max: 8 for local perf. */
  variantCount?: number;
  boardId?: string;
  stylePresetId?: string;
  /** Run a post-generation critique pass scoring each design 1–10 */
  enableCritique?: boolean;
  /** Optional V7 archetype-family preference. Register choice is a batch bias, not a hard lock. */
  styleIntent?: V7StyleIntent;
  /** Tenant-owned sanitized raster assets previously returned by POST /v7/assets/images. */
  mediaAssetIds?: string[];
}

export interface StyleDropRequest {
  designId: string;
  presetName: string;
}

export interface ForkRequest {
  designId: string;
  newPrompt?: string;
  variantCount?: number;
}

// ─── Type guards ───────────────────────────────────────────────────────────────

export function isGenerateRequest(body: unknown): body is GenerateRequest {
  const request = body as Record<string, unknown>;
  const style = request?.["styleIntent"] as Record<string, unknown> | undefined;
  const axes = style?.["axes"] as Record<string, unknown> | undefined;
  const styleKeys = new Set(["archetypeId", "registerId", "axes"]);
  const axisKeys = new Set(["density", "ornament", "motion", "mediaMode", "typographyContrast", "asymmetry"]);
  const validAxis = (key: string, values: readonly string[]) => axes?.[key] === undefined || values.includes(String(axes[key]));
  const styleValid = style === undefined || (
    typeof style === "object" && style !== null &&
    Object.keys(style).every((key) => styleKeys.has(key)) &&
    (style["archetypeId"] === undefined || typeof style["archetypeId"] === "string") &&
    (style["registerId"] === undefined || typeof style["registerId"] === "string") &&
    (axes === undefined || (typeof axes === "object" && axes !== null &&
      Object.keys(axes).every((key) => axisKeys.has(key)) &&
      validAxis("density", ["airy", "balanced", "dense"]) &&
      validAxis("ornament", ["none", "restrained", "expressive", "maximal"]) &&
      validAxis("motion", ["still", "subtle", "expressive"]) &&
      validAxis("mediaMode", ["typographic", "geometric", "photographic", "illustrative", "data"]) &&
      validAxis("typographyContrast", ["restrained", "contrasted", "extreme"]) &&
      validAxis("asymmetry", ["none", "controlled", "pronounced"])))
  );
  const mediaAssetIds = request?.["mediaAssetIds"];
  const mediaValid = mediaAssetIds === undefined || (
    Array.isArray(mediaAssetIds) && mediaAssetIds.length <= 8 &&
    mediaAssetIds.every((id) => typeof id === "string" && /^asset_media_[a-f0-9]{24}$/.test(id)) &&
    new Set(mediaAssetIds).size === mediaAssetIds.length
  );
  return (
    typeof body === "object" &&
    body !== null &&
    typeof request["prompt"] === "string" &&
    styleValid && mediaValid
  );
}

export function isStyleDropRequest(body: unknown): body is StyleDropRequest {
  return (
    typeof body === "object" &&
    body !== null &&
    typeof (body as Record<string, unknown>)["designId"] === "string" &&
    typeof (body as Record<string, unknown>)["presetName"] === "string"
  );
}

export function isForkRequest(body: unknown): body is ForkRequest {
  return (
    typeof body === "object" &&
    body !== null &&
    typeof (body as Record<string, unknown>)["designId"] === "string"
  );
}
