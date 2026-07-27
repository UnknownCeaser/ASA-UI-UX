/** Durable content-addressed persistence for sanitized V7 raster derivatives. */

import type { CompiledRasterImage } from "../assets/raster-image.js";
import type { V7ResponsiveImage, V7ResponsiveImageSource } from "../v7/contracts.js";
import { getObjectStore, type ObjectStore } from "../../storage/index.js";
import { DEFAULT_TENANT, vibeAsset } from "../../storage/keys.js";
import { slotFile } from "./vibe-assets.js";

function digestFragment(digest: string): string {
  const match = /^sha256:([a-f0-9]{64})$/.exec(digest);
  if (!match) throw new Error("Raster persistence requires a sha256 digest.");
  return match[1]!.slice(0, 16);
}

export function rasterImageBundleProjection(
  systemId: string,
  slot: string,
  image: CompiledRasterImage,
): { src: string; width: number; height: number; image: V7ResponsiveImage } {
  const safeSystem = slotFile(systemId);
  const safeSlot = slotFile(slot);
  const sources: V7ResponsiveImageSource[] = image.derivatives.map((derivative) => {
    const file = `${safeSlot}-w${derivative.width}-${digestFragment(derivative.digest)}.webp`;
    return {
      src: `/vibes/${safeSystem}/${file}`,
      mimeType: derivative.mimeType,
      width: derivative.width,
      height: derivative.height,
      digest: derivative.digest,
    };
  });
  const largest = sources.at(-1);
  if (!largest) throw new Error("Raster image has no compiled derivatives.");
  return {
    src: largest.src,
    width: largest.width,
    height: largest.height,
    image: {
      format: "webp",
      sources,
      original: { mimeType: image.inputMimeType, width: image.inputWidth, height: image.inputHeight },
    },
  };
}

/** Write all derivative objects, removing only newly created objects when a later write fails. */
export async function putRasterImageBundle(
  systemId: string,
  slot: string,
  image: CompiledRasterImage,
  store: ObjectStore = getObjectStore(),
): Promise<ReturnType<typeof rasterImageBundleProjection>> {
  const projection = rasterImageBundleProjection(systemId, slot, image);
  const created: string[] = [];
  try {
    for (let index = 0; index < image.derivatives.length; index += 1) {
      const source = projection.image.sources[index]!;
      const file = new URL(source.src, "https://asa.invalid").pathname.split("/").at(-1)!;
      const key = vibeAsset(DEFAULT_TENANT, slotFile(systemId), file);
      const existed = await store.head(key) !== null;
      await store.put(key, image.derivatives[index]!.bytes, {
        contentType: "image/webp",
        cacheControl: "public, max-age=31536000, immutable",
      });
      if (!existed) created.push(key);
    }
  } catch (error) {
    await Promise.all(created.map((key) => store.delete(key).catch(() => undefined)));
    throw error;
  }
  return projection;
}
