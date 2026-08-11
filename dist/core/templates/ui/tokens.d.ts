/**
 * Derive the UI token subset from a resolved DesignSystem — pure hex math, no schema change.
 * Semantic colours start from fixed anchors (green/amber/red) and are blended toward the identity
 * foreground/background so they sit in the identity's temperature; contrast is kept usable on both
 * grounds. When archetypes later AUTHOR these (a `ui` token group), this becomes their fallback.
 */
import type { DesignSystem } from "../../design-system/types.js";
import type { UiTokens } from "./types.js";
export declare function deriveUiTokens(ds: DesignSystem): UiTokens;
//# sourceMappingURL=tokens.d.ts.map