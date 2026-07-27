/**
 * Primitive barrel — one import site for every primitive's URL constants,
 * snippet templates, and lifecycle helpers. prompt-assembler imports from here
 * so the prompt text and the runtime contract can't drift.
 */

export {
  PRETEXT_ENTRY,
  PRETEXT_OUTPUT_SUBPATH,
  PRETEXT_SNIPPET,
  PRETEXT_URL_PATH,
  ensurePretextBundle,
} from "./pretext.js";

export {
  THREE_ADDONS_URL,
  THREE_CDN_BASE,
  THREE_IMPORTMAP,
  THREE_MODULE_URL,
  THREE_SNIPPET,
  THREE_VERSION,
} from "./threejs.js";

export {
  REMOTION_COMPOSITION_SKELETON,
  REMOTION_OUTPUT_SUBPATH,
  REMOTION_SNIPPET,
  REMOTION_URL_PREFIX,
  remotionAssetPath,
  remotionAssetUrl,
} from "./remotion.js";
