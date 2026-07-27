import type { ComponentAssetSlotDefinition } from "./contracts.js";

export const HERO_MEDIA_ASSET_SLOT: ComponentAssetSlotDefinition = {
  description: "Primary proposition media resolved from the registered asset manifest.",
  allowedKinds: ["image", "illustration", "video", "animation"],
  alt: "required",
  // texture only: a texture is background-grade by definition. Diagram-grade art in a hero is a
  // per-register judgment the media recipes already own (preferredForegroundRoles) — banning it here
  // broke the legitimate v6/v7 illustration-to-hero path the first time it was tried.
  disallowedRoles: ["texture"],
};

export const IMAGE_MEDIA_ASSET_SLOT: ComponentAssetSlotDefinition = {
  description: "Required informative foreground image with durable provenance.",
  allowedKinds: ["image", "illustration"],
  alt: "required",
  required: true,
};

export const BACKGROUND_MEDIA_ASSET_SLOT: ComponentAssetSlotDefinition = {
  description: "Decorative background media rendered behind semantic component content.",
  allowedKinds: ["image", "illustration", "video", "animation"],
  alt: "decorative",
};

export const MEDIA_SECTION_ASSET_SLOT: ComponentAssetSlotDefinition = {
  description: "Editorial or marketing media with durable caption and provenance.",
  allowedKinds: ["image", "illustration", "video", "animation"],
  alt: "required",
};

const ASSET_SLOT_POLICIES: Readonly<Record<string, Readonly<Record<string, ComponentAssetSlotDefinition>>>> = {
  Image: { media: IMAGE_MEDIA_ASSET_SLOT },
  Hero: { media: HERO_MEDIA_ASSET_SLOT, background: BACKGROUND_MEDIA_ASSET_SLOT },
  MediaSection: { media: MEDIA_SECTION_ASSET_SLOT },
  EditorialMasthead: { background: BACKGROUND_MEDIA_ASSET_SLOT },
  CTA: { background: BACKGROUND_MEDIA_ASSET_SLOT },
  SceneField: { background: BACKGROUND_MEDIA_ASSET_SLOT },
};

/** Browser-safe projection: no schemas, catalog registry, or compiler dependencies. */
export function getV7AssetSlotPolicy(component: string, slot: string): ComponentAssetSlotDefinition | undefined {
  return ASSET_SLOT_POLICIES[component]?.[slot];
}
