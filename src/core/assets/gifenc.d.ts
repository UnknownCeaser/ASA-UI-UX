// Minimal ambient types for `gifenc` (the package ships no declarations). Covers only the surface ASA uses.
// gifenc is CJS; import it as a default namespace (`import gifenc from "gifenc"`) and destructure.
declare module "gifenc" {
  type Rgb = number[]; // [r,g,b] or [r,g,b,a]
  type PixelFormat = "rgb565" | "rgb444" | "rgba4444";
  interface WriteFrameOpts {
    palette?: Rgb[];
    first?: boolean;
    transparent?: boolean;
    transparentIndex?: number;
    delay?: number;
    repeat?: number;
    dispose?: number;
  }
  interface Encoder {
    writeFrame(index: Uint8Array, width: number, height: number, opts?: WriteFrameOpts): void;
    finish(): void;
    bytes(): Uint8Array;
    reset(): void;
  }
  interface Gifenc {
    quantize(
      rgba: Uint8Array | Uint8ClampedArray,
      maxColors: number,
      opts?: { format?: PixelFormat; oneBitAlpha?: boolean | number; clearAlpha?: boolean },
    ): Rgb[];
    applyPalette(rgba: Uint8Array | Uint8ClampedArray, palette: Rgb[], format?: PixelFormat): Uint8Array;
    GIFEncoder(opts?: { auto?: boolean; initialCapacity?: number }): Encoder;
  }
  const gifenc: Gifenc;
  export default gifenc;
}
