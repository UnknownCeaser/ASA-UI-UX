/** Bounded, provider-free raster ingestion. Every accepted input is decoded and re-encoded so EXIF,
 * ICC comments, trailing payloads, and format-specific metadata never enter the published asset. */

import { createHash } from "node:crypto";
import { createCanvas, loadImage } from "@napi-rs/canvas";

export const V7_RASTER_INPUT_MAX_BYTES = 10_000_000;
export const V7_RASTER_MAX_PIXELS = 24_000_000;
export const V7_RASTER_MAX_DIMENSION = 12_000;
export const V7_RASTER_OUTPUT_MAX_WIDTH = 1_920;
const DERIVATIVE_WIDTHS = [480, 960, 1_600, V7_RASTER_OUTPUT_MAX_WIDTH] as const;

export type AcceptedRasterMime = "image/png" | "image/jpeg" | "image/webp";

export interface RasterImageDerivative {
  width: number;
  height: number;
  bytes: Buffer;
  mimeType: "image/webp";
  digest: string;
}

export interface CompiledRasterImage {
  inputMimeType: AcceptedRasterMime;
  inputWidth: number;
  inputHeight: number;
  sourceDigest: string;
  derivatives: readonly RasterImageDerivative[];
}

function sha256(value: Buffer): string {
  return `sha256:${createHash("sha256").update(value).digest("hex")}`;
}

export function sniffRasterMime(bytes: Buffer): AcceptedRasterMime | null {
  if (bytes.length >= 8 && bytes.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length >= 12 && bytes.subarray(0, 4).toString("ascii") === "RIFF" && bytes.subarray(8, 12).toString("ascii") === "WEBP") return "image/webp";
  return null;
}

export async function compileRasterImage(
  bytes: Buffer,
  options: { declaredMimeType?: string; quality?: number } = {},
): Promise<CompiledRasterImage> {
  if (bytes.length < 12) throw new Error("Raster image is empty or truncated.");
  if (bytes.length > V7_RASTER_INPUT_MAX_BYTES) throw new Error("Raster image exceeds the 10 MB input limit.");
  const inputMimeType = sniffRasterMime(bytes);
  if (!inputMimeType) throw new Error("Raster image must be a decoded PNG, JPEG, or WebP source.");
  if (options.declaredMimeType && options.declaredMimeType.toLowerCase().split(";", 1)[0] !== inputMimeType) {
    throw new Error(`Declared image MIME ${options.declaredMimeType} does not match decoded bytes (${inputMimeType}).`);
  }
  let image;
  try { image = await loadImage(bytes); }
  catch { throw new Error("Raster image bytes could not be decoded."); }
  const inputWidth = image.naturalWidth || image.width;
  const inputHeight = image.naturalHeight || image.height;
  if (!Number.isInteger(inputWidth) || !Number.isInteger(inputHeight) || inputWidth < 1 || inputHeight < 1) {
    throw new Error("Raster image has invalid intrinsic dimensions.");
  }
  if (inputWidth > V7_RASTER_MAX_DIMENSION || inputHeight > V7_RASTER_MAX_DIMENSION || inputWidth * inputHeight > V7_RASTER_MAX_PIXELS) {
    throw new Error("Raster image exceeds the 12,000px or 24-megapixel decode limit.");
  }
  const largestWidth = Math.min(inputWidth, V7_RASTER_OUTPUT_MAX_WIDTH);
  const widths = [...new Set([...DERIVATIVE_WIDTHS.filter((width) => width < largestWidth), largestWidth])].sort((a, b) => a - b);
  const quality = Math.max(40, Math.min(92, Math.round(options.quality ?? 82)));
  const derivatives: RasterImageDerivative[] = [];
  for (const width of widths) {
    const height = Math.max(1, Math.round(inputHeight * width / inputWidth));
    const canvas = createCanvas(width, height);
    const context = canvas.getContext("2d");
    context.imageSmoothingEnabled = true;
    context.imageSmoothingQuality = "high";
    context.drawImage(image, 0, 0, width, height);
    const output = canvas.encodeSync("webp", quality);
    derivatives.push({ width, height, bytes: output, mimeType: "image/webp", digest: sha256(output) });
  }
  return { inputMimeType, inputWidth, inputHeight, sourceDigest: sha256(bytes), derivatives };
}
