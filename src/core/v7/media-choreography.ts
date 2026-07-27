import type {
  ArchetypeRegisterMediaRecipe,
  AssetKind,
  DavinciBenchCapability,
  StyleMediaMode,
  V7MediaRole,
  V7MediaSemantics,
  V7MediaTreatment,
} from "./contracts.js";

const FOREGROUND_ROLES: readonly V7MediaRole[] = ["hero", "evidence", "product", "portrait", "diagram"];
const BACKGROUND_ROLES: readonly V7MediaRole[] = ["hero", "atmosphere", "texture"];

function treatmentFor(archetypeId: string, registerId: string, preferredMode: StyleMediaMode): V7MediaTreatment {
  const identity = `${archetypeId} ${registerId}`;
  if (/blueprint|aerospace|patent|wireframe|cartograph|schematic/.test(identity)) return "blueprint";
  if (/net-art|geocities|bbs|digital-violence/.test(identity)) return "dither";
  if (/cyberpunk|glitch|signal|neon|terminal-haunt|vaporwave/.test(identity)) return "signal";
  if (/newsprint|broadsheet|gray-lady|yellow-press|tabloid/.test(identity)) return "halftone";
  if (/zine|riso|constructivist|agit-/.test(identity)) return "duotone";
  if (/living-poster|cinematic|a24|trailer|noir|archival-print|ember-gloom/.test(identity)) return "cinematic";
  if (/solarpunk|organic|nursery|botanical|terrarium|aquarium|habitat/.test(identity)) return "botanical";
  if (/art-deco|gatsby|engraved|illuminated|salon-opulent|stationery/.test(identity)) return "ornamental";
  if (preferredMode === "geometric" || preferredMode === "data") return "geometric";
  return "neutral";
}

export function creativeCapabilitySemantics(capability: DavinciBenchCapability): V7MediaSemantics {
  if (capability === "generate_ascii_art" || capability === "generate_ascii_motion") {
    return { visualMode: "typographic", role: "diagram" };
  }
  if (capability === "generate_cinemagraph") return { visualMode: "photographic", role: "hero" };
  if (capability === "add_screen_fx") return { visualMode: "geometric", role: "texture" };
  if (capability === "add_lens") return { visualMode: "geometric", role: "hero" };
  if (capability === "add_mirror_hero") return { visualMode: "photographic", role: "hero" };
  if (capability === "add_interactive_character") return { visualMode: "illustrative", role: "portrait" };
  return { visualMode: "geometric", role: "diagram" };
}

/** Build the reviewed machine projection from the concise register seed. This keeps every register
 * explicit at runtime without duplicating the same policy fields across the hand-authored dossier. */
export function createRegisterMediaRecipe(input: {
  archetypeId: string;
  registerId: string;
  allowedModes: readonly StyleMediaMode[];
  preferredMode: StyleMediaMode;
}): ArchetypeRegisterMediaRecipe {
  const treatment = treatmentFor(input.archetypeId, input.registerId, input.preferredMode);
  const contain = input.preferredMode === "geometric" || input.preferredMode === "data" || input.preferredMode === "typographic";
  return {
    allowedModes: [...input.allowedModes],
    preferredMode: input.preferredMode,
    treatment,
    foregroundFit: contain ? "contain" : "cover",
    backgroundFit: "cover",
    foregroundBlend: treatment === "duotone" || treatment === "blueprint" ? "multiply" : "normal",
    backgroundBlend: treatment === "signal" ? "screen" : treatment === "botanical" || treatment === "ornamental" ? "soft-light" : "normal",
    preferredForegroundRoles: FOREGROUND_ROLES,
    preferredBackgroundRoles: BACKGROUND_ROLES,
  };
}

/** Apply the fully resolved page axis without weakening the register allowlist or treatment. */
export function resolveRegisterMediaRecipe(
  recipe: ArchetypeRegisterMediaRecipe,
  mediaMode: StyleMediaMode,
): ArchetypeRegisterMediaRecipe {
  const preferredMode = recipe.allowedModes.includes(mediaMode) ? mediaMode : recipe.preferredMode;
  return {
    ...recipe,
    preferredMode,
    foregroundFit: preferredMode === "geometric" || preferredMode === "data" || preferredMode === "typographic"
      ? "contain"
      : "cover",
  };
}

/** Deterministic, provider-free semantic classification for uploaded and migrated assets. Explicit
 * producer metadata should be preferred when available. */
export function inferV7MediaSemantics(description: string, kind: AssetKind): V7MediaSemantics {
  const value = description.toLocaleLowerCase();
  const role: V7MediaRole = /\btexture|grain|paper|pattern\b/.test(value) ? "texture"
    : /\bbackground|atmosphere|ambient|backdrop|sky|mist\b/.test(value) ? "atmosphere"
    : /\bportrait|headshot|person|character|profile\b/.test(value) ? "portrait"
    : /\bproduct|screenshot|interface|device|mockup\b/.test(value) ? "product"
    : /\bdiagram|chart|graph|map|blueprint|schematic|plan\b/.test(value) ? "diagram"
    : /\bhero|cover|key art|poster\b/.test(value) ? "hero"
    : "evidence";
  const visualMode: StyleMediaMode = /\bchart|graph|dashboard|telemetry|data\b/.test(value) ? "data"
    : /\bdiagram|blueprint|schematic|geometry|geometric|wireframe|map\b/.test(value) ? "geometric"
    : /\bascii|typograph|letter|text|type specimen\b/.test(value) ? "typographic"
    : kind === "illustration" || /\billustrat|drawing|painting|painted|collage|render\b/.test(value) ? "illustrative"
    : "photographic";
  return { visualMode, role };
}

export function mediaCompatibilityError(
  recipe: ArchetypeRegisterMediaRecipe,
  semantics: V7MediaSemantics,
  slot: string,
): { code: "V7_ASSET_MODE_INVALID" | "V7_ASSET_ROLE_INVALID"; message: string } | undefined {
  if (!recipe.allowedModes.includes(semantics.visualMode)) return {
    code: "V7_ASSET_MODE_INVALID",
    message: `${semantics.visualMode} media is not allowed by this register; expected ${recipe.allowedModes.join(", ")}.`,
  };
  const roles = slot === "background" ? recipe.preferredBackgroundRoles : recipe.preferredForegroundRoles;
  if (!roles.includes(semantics.role)) return {
    code: "V7_ASSET_ROLE_INVALID",
    message: `${semantics.role} media cannot be used as ${slot === "background" ? "decorative background" : "informative foreground"} media.`,
  };
  return undefined;
}
