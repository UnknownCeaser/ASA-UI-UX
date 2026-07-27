/** Deterministic, provider-free dotLottie v2 compiler for ASA Bench motion primitives. */

import { createHash } from "node:crypto";
import { deflateRawSync, inflateRawSync } from "node:zlib";
import type { DesignSystem } from "../design-system/types.js";

export const ASA_DOTLOTTIE_MIME = "application/zip+dotlottie" as const;
export const ASA_DOTLOTTIE_MAX_BYTES = 512_000;
const WIDTH = 1200;
const HEIGHT = 720;
const FRAME_RATE = 30;
const OUT_FRAME = 180;

export interface BenchMotionCompileInput {
  capability: "generate_cinemagraph" | "generate_ascii_motion";
  subject: string;
  designSystem: DesignSystem;
}

export interface CompiledBenchDotLottie {
  animationId: string;
  bytes: Buffer;
  posterSvg: string;
  width: number;
  height: number;
  frameRate: number;
  durationMs: number;
  sourceDigest: string;
  posterDigest: string;
}

export interface DotLottieInspection {
  entries: readonly string[];
  manifest: { version: "2"; generator?: string; initial?: { animation?: string }; animations: Array<{ id: string }> };
  animation: Record<string, unknown>;
}

function sha256(value: string | Buffer): string {
  return `sha256:${createHash("sha256").update(value).digest("hex")}`;
}

function xml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&apos;",
  })[character]!);
}

function color(hex: string): [number, number, number, number] {
  const normalized = /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1) : "000000";
  return [
    Number.parseInt(normalized.slice(0, 2), 16) / 255,
    Number.parseInt(normalized.slice(2, 4), 16) / 255,
    Number.parseInt(normalized.slice(4, 6), 16) / 255,
    1,
  ];
}

function staticTransform(position: [number, number, number] = [WIDTH / 2, HEIGHT / 2, 0]) {
  return {
    o: { a: 0, k: 100 }, r: { a: 0, k: 0 }, p: { a: 0, k: position },
    a: { a: 0, k: [0, 0, 0] }, s: { a: 0, k: [100, 100, 100] },
  };
}

function animatedScalar(start: number, end: number, middle?: number) {
  const ease = { x: [0.42], y: [0] };
  const easeIn = { x: [0.58], y: [1] };
  if (middle === undefined) return { a: 1, k: [
    { t: 0, s: [start], e: [end], i: easeIn, o: ease },
    { t: OUT_FRAME, s: [end] },
  ] };
  return { a: 1, k: [
    { t: 0, s: [start], e: [middle], i: easeIn, o: ease },
    { t: OUT_FRAME / 2, s: [middle], e: [end], i: easeIn, o: ease },
    { t: OUT_FRAME, s: [end] },
  ] };
}

function ellipse(size: [number, number], position: [number, number], name: string) {
  return { ty: "el", d: 1, s: { a: 0, k: size }, p: { a: 0, k: position }, nm: name, mn: "ADBE Vector Shape - Ellipse" };
}

function rectangle(size: [number, number], position: [number, number], radius: number, name: string) {
  return { ty: "rc", d: 1, s: { a: 0, k: size }, p: { a: 0, k: position }, r: { a: 0, k: radius }, nm: name, mn: "ADBE Vector Shape - Rect" };
}

function fill(hex: string, opacity = 100) {
  return { ty: "fl", c: { a: 0, k: color(hex) }, o: { a: 0, k: opacity }, r: 1, nm: "Fill", mn: "ADBE Vector Graphic - Fill" };
}

function stroke(hex: string, width: number, opacity = 100) {
  return { ty: "st", c: { a: 0, k: color(hex) }, o: { a: 0, k: opacity }, w: { a: 0, k: width }, lc: 2, lj: 2, ml: 4, nm: "Stroke", mn: "ADBE Vector Graphic - Stroke" };
}

function shapeTransform() {
  return {
    ty: "tr", p: { a: 0, k: [0, 0] }, a: { a: 0, k: [0, 0] },
    s: { a: 0, k: [100, 100] }, r: { a: 0, k: 0 }, o: { a: 0, k: 100 },
    sk: { a: 0, k: 0 }, sa: { a: 0, k: 0 }, nm: "Transform",
  };
}

function shapeLayer(index: number, name: string, shapes: unknown[], transform: Record<string, unknown> = staticTransform()) {
  return {
    ddd: 0, ind: index, ty: 4, nm: name, sr: 1, ks: transform, ao: 0,
    shapes: [...shapes, shapeTransform()], ip: 0, op: OUT_FRAME, st: 0, bm: 0,
  };
}

function orbitAnimation(subject: string, colors: string[], seed: number): Record<string, unknown> {
  const [bg, fg, accent, muted] = colors;
  const radius = 190 + seed % 70;
  const ring = shapeLayer(4, "Orbital field", [ellipse([radius * 2, radius * 2], [0, 0], "Orbit"), stroke(fg!, 5, 58)]);
  const satelliteTransform: Record<string, unknown> = staticTransform();
  satelliteTransform.r = animatedScalar(seed % 360, seed % 360 + 360);
  const satellite = shapeLayer(2, "Primary signal", [
    ellipse([74, 74], [radius, 0], "Signal"), fill(accent!),
  ], satelliteTransform);
  const counterTransform: Record<string, unknown> = staticTransform();
  counterTransform.r = animatedScalar(seed % 180, seed % 180 - 360);
  const counter = shapeLayer(3, "Counter signal", [
    rectangle([54, 54], [-radius * 0.68, 0], 6, "Counter"), fill(muted!),
  ], counterTransform);
  const coreTransform: Record<string, unknown> = staticTransform();
  coreTransform.s = { a: 1, k: [
    { t: 0, s: [92, 92, 100], e: [108, 108, 100], i: { x: [0.58], y: [1] }, o: { x: [0.42], y: [0] } },
    { t: 90, s: [108, 108, 100], e: [92, 92, 100], i: { x: [0.58], y: [1] }, o: { x: [0.42], y: [0] } },
    { t: OUT_FRAME, s: [92, 92, 100] },
  ] };
  const core = shapeLayer(1, "Archive core", [rectangle([270, 178], [0, 0], 12, "Core"), fill(fg!, 100)], coreTransform);
  return {
    v: "5.12.2", fr: FRAME_RATE, ip: 0, op: OUT_FRAME, w: WIDTH, h: HEIGHT,
    nm: subject, ddd: 0, assets: [], layers: [satellite, counter, core, ring, {
      ddd: 0, ind: 5, ty: 1, nm: "Background", sr: 1, ks: staticTransform(), ao: 0,
      sw: WIDTH, sh: HEIGHT, sc: bg, ip: 0, op: OUT_FRAME, st: 0, bm: 0,
    }], markers: [],
  };
}

function asciiAnimation(subject: string, colors: string[], seed: number): Record<string, unknown> {
  const [bg, fg, accent, muted] = colors;
  const cells: unknown[] = [];
  for (let row = 0; row < 6; row += 1) {
    for (let column = 0; column < 10; column += 1) {
      if ((row * 11 + column * 7 + seed) % 5 === 0) continue;
      cells.push(rectangle([62, 48], [-405 + column * 90, -215 + row * 86], 2, `Cell ${row}-${column}`));
    }
  }
  const gridTransform: Record<string, unknown> = staticTransform();
  gridTransform.o = animatedScalar(46, 92, 46);
  const grid = shapeLayer(3, "Signal matrix", [...cells, fill(muted!, 72)], gridTransform);
  const scanTransform: Record<string, unknown> = staticTransform([WIDTH / 2, 72, 0]);
  scanTransform.p = { a: 1, k: [
    { t: 0, s: [WIDTH / 2, 72, 0], e: [WIDTH / 2, HEIGHT - 72, 0], i: { x: [0.58], y: [1] }, o: { x: [0.42], y: [0] } },
    { t: OUT_FRAME, s: [WIDTH / 2, HEIGHT - 72, 0] },
  ] };
  const scan = shapeLayer(1, "Scan line", [rectangle([WIDTH - 120, 18], [0, 0], 0, "Scanner"), fill(accent!)], scanTransform);
  const frame = shapeLayer(2, "Terminal frame", [rectangle([WIDTH - 120, HEIGHT - 110], [0, 0], 8, "Frame"), stroke(fg!, 7, 100)]);
  return {
    v: "5.12.2", fr: FRAME_RATE, ip: 0, op: OUT_FRAME, w: WIDTH, h: HEIGHT,
    nm: subject, ddd: 0, assets: [], layers: [scan, frame, grid, {
      ddd: 0, ind: 4, ty: 1, nm: "Background", sr: 1, ks: staticTransform(), ao: 0,
      sw: WIDTH, sh: HEIGHT, sc: bg, ip: 0, op: OUT_FRAME, st: 0, bm: 0,
    }], markers: [],
  };
}

function posterSvg(capability: BenchMotionCompileInput["capability"], subject: string, colors: string[], seed: number): string {
  const [bg, fg, accent, muted] = colors;
  if (capability === "generate_ascii_motion") {
    const cells: string[] = [];
    for (let row = 0; row < 6; row += 1) for (let column = 0; column < 10; column += 1) {
      if ((row * 11 + column * 7 + seed) % 5 !== 0) cells.push(`<rect x="${165 + column * 90}" y="${120 + row * 86}" width="62" height="48" rx="2"/>`);
    }
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}"><title>${xml(subject)}</title><rect width="${WIDTH}" height="${HEIGHT}" fill="${bg}"/><g fill="${muted}" opacity=".72">${cells.join("")}</g><rect x="60" y="55" width="1080" height="610" rx="8" fill="none" stroke="${fg}" stroke-width="7"/><rect x="60" y="64" width="1080" height="18" fill="${accent}"/></svg>`;
  }
  const radius = 190 + seed % 70;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${WIDTH} ${HEIGHT}"><title>${xml(subject)}</title><rect width="${WIDTH}" height="${HEIGHT}" fill="${bg}"/><circle cx="600" cy="360" r="${radius}" fill="none" stroke="${fg}" stroke-width="5" opacity=".58"/><rect x="465" y="271" width="270" height="178" rx="12" fill="${fg}"/><circle cx="${600 + radius}" cy="360" r="37" fill="${accent}"/><rect x="${600 - radius * 0.68 - 27}" y="333" width="54" height="54" rx="6" fill="${muted}"/></svg>`;
}

let crcTable: Uint32Array | undefined;
function crc32(bytes: Buffer): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let index = 0; index < 256; index += 1) {
      let value = index;
      for (let bit = 0; bit < 8; bit += 1) value = value & 1 ? 0xedb88320 ^ value >>> 1 : value >>> 1;
      crcTable[index] = value >>> 0;
    }
  }
  let crc = 0xffffffff;
  for (const byte of bytes) crc = crcTable[(crc ^ byte) & 0xff]! ^ crc >>> 8;
  return (crc ^ 0xffffffff) >>> 0;
}

/** Encode a deterministic Deflate ZIP: fixed DOS timestamp, sorted entries, no data descriptors. */
function encodeZip(entries: Readonly<Record<string, Buffer>>): Buffer {
  const localParts: Buffer[] = [];
  const centralParts: Buffer[] = [];
  let offset = 0;
  for (const name of Object.keys(entries).sort()) {
    const nameBytes = Buffer.from(name, "utf8");
    const source = entries[name]!;
    const compressed = deflateRawSync(source, { level: 9 });
    const crc = crc32(source);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0800, 6);
    local.writeUInt16LE(8, 8); local.writeUInt16LE(0, 10); local.writeUInt16LE(0x21, 12);
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(compressed.length, 18); local.writeUInt32LE(source.length, 22);
    local.writeUInt16LE(nameBytes.length, 26); local.writeUInt16LE(0, 28);
    localParts.push(local, nameBytes, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0); central.writeUInt16LE(20, 4); central.writeUInt16LE(20, 6);
    central.writeUInt16LE(0x0800, 8); central.writeUInt16LE(8, 10); central.writeUInt16LE(0, 12); central.writeUInt16LE(0x21, 14);
    central.writeUInt32LE(crc, 16); central.writeUInt32LE(compressed.length, 20); central.writeUInt32LE(source.length, 24);
    central.writeUInt16LE(nameBytes.length, 28); central.writeUInt16LE(0, 30); central.writeUInt16LE(0, 32);
    central.writeUInt16LE(0, 34); central.writeUInt16LE(0, 36); central.writeUInt32LE(0, 38); central.writeUInt32LE(offset, 42);
    centralParts.push(central, nameBytes);
    offset += local.length + nameBytes.length + compressed.length;
  }
  const centralDirectory = Buffer.concat(centralParts);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(0, 4); end.writeUInt16LE(0, 6);
  end.writeUInt16LE(Object.keys(entries).length, 8); end.writeUInt16LE(Object.keys(entries).length, 10);
  end.writeUInt32LE(centralDirectory.length, 12); end.writeUInt32LE(offset, 16); end.writeUInt16LE(0, 20);
  return Buffer.concat([...localParts, centralDirectory, end]);
}

function decodeZip(bytes: Buffer): Map<string, Buffer> {
  if (bytes.length > ASA_DOTLOTTIE_MAX_BYTES) throw new Error("dotLottie package exceeds the 512 KB Bench limit.");
  const entries = new Map<string, Buffer>();
  let offset = 0;
  while (offset + 4 <= bytes.length && bytes.readUInt32LE(offset) === 0x04034b50) {
    if (offset + 30 > bytes.length) throw new Error("dotLottie ZIP local header is truncated.");
    const flags = bytes.readUInt16LE(offset + 6);
    const method = bytes.readUInt16LE(offset + 8);
    const expectedCrc = bytes.readUInt32LE(offset + 14);
    const compressedSize = bytes.readUInt32LE(offset + 18);
    const uncompressedSize = bytes.readUInt32LE(offset + 22);
    const nameLength = bytes.readUInt16LE(offset + 26);
    const extraLength = bytes.readUInt16LE(offset + 28);
    const nameStart = offset + 30;
    const dataStart = nameStart + nameLength + extraLength;
    const dataEnd = dataStart + compressedSize;
    if (flags & 0x0008 || method !== 8 || dataEnd > bytes.length || uncompressedSize > 1_000_000) throw new Error("dotLottie ZIP uses an unsupported or unsafe entry encoding.");
    const name = bytes.subarray(nameStart, nameStart + nameLength).toString("utf8");
    if (!name || name.startsWith("/") || name.includes("\\") || name.split("/").some((part) => part === ".." || part === ".") || entries.has(name)) throw new Error("dotLottie ZIP contains an unsafe or duplicate entry name.");
    const value = inflateRawSync(bytes.subarray(dataStart, dataEnd));
    if (value.length !== uncompressedSize || crc32(value) !== expectedCrc) throw new Error("dotLottie ZIP entry failed size or CRC verification.");
    entries.set(name, value);
    if (entries.size > 8) throw new Error("dotLottie package contains too many entries.");
    offset = dataEnd;
  }
  if (entries.size === 0) throw new Error("dotLottie ZIP contains no readable entries.");
  return entries;
}

export function inspectBenchDotLottie(bytes: Buffer): DotLottieInspection {
  const entries = decodeZip(bytes);
  const manifestBytes = entries.get("manifest.json");
  if (!manifestBytes) throw new Error("dotLottie package is missing manifest.json.");
  let manifest: DotLottieInspection["manifest"];
  try { manifest = JSON.parse(manifestBytes.toString("utf8")) as DotLottieInspection["manifest"]; }
  catch { throw new Error("dotLottie manifest is not valid JSON."); }
  if (manifest.version !== "2" || !Array.isArray(manifest.animations) || manifest.animations.length !== 1) throw new Error("dotLottie manifest must declare exactly one v2 animation.");
  const animationId = manifest.animations[0]?.id;
  if (!animationId || !/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(animationId) || manifest.initial?.animation !== animationId) throw new Error("dotLottie manifest has an invalid initial animation identity.");
  const animationBytes = entries.get(`a/${animationId}.json`);
  if (!animationBytes || entries.size !== 2) throw new Error("dotLottie package must contain only its manifest and one vector animation.");
  let animation: Record<string, unknown>;
  try { animation = JSON.parse(animationBytes.toString("utf8")) as Record<string, unknown>; }
  catch { throw new Error("dotLottie animation is not valid JSON."); }
  const width = Number(animation.w); const height = Number(animation.h); const frameRate = Number(animation.fr);
  const inFrame = Number(animation.ip); const outFrame = Number(animation.op);
  if (!Number.isInteger(width) || width < 64 || width > 2_000 || !Number.isInteger(height) || height < 64 || height > 2_000 || !Number.isFinite(frameRate) || frameRate < 1 || frameRate > 60 || !Number.isFinite(inFrame) || !Number.isFinite(outFrame) || outFrame <= inFrame || (outFrame - inFrame) / frameRate > 12 || !Array.isArray(animation.layers) || animation.layers.length < 1 || animation.layers.length > 32 || !Array.isArray(animation.assets) || animation.assets.length !== 0) {
    throw new Error("dotLottie animation exceeds governed vector, timing, or dimension bounds.");
  }
  return { entries: [...entries.keys()].sort(), manifest, animation };
}

export function compileBenchMotionToDotLottie(input: BenchMotionCompileInput): CompiledBenchDotLottie {
  const subject = input.subject.trim().replace(/\s+/g, " ").slice(0, 120);
  if (!subject) throw new Error("Bench motion subject cannot be empty.");
  const seedHex = createHash("sha256").update(JSON.stringify([input.capability, subject, input.designSystem.meta.id])).digest("hex");
  const seed = Number.parseInt(seedHex.slice(0, 8), 16) >>> 0;
  const animationId = `asa_${input.capability === "generate_ascii_motion" ? "ascii" : "cinema"}_${seedHex.slice(0, 12)}`;
  const colors = [
    input.designSystem.tokens.color.bg.hex,
    input.designSystem.tokens.color.fg.hex,
    input.designSystem.tokens.color.accent.hex,
    input.designSystem.tokens.color.muted.hex,
  ];
  const animation = input.capability === "generate_ascii_motion"
    ? asciiAnimation(subject, colors, seed)
    : orbitAnimation(subject, colors, seed);
  const manifest = { version: "2", generator: "ASA V7 Davinci Bench", initial: { animation: animationId }, animations: [{ id: animationId }] };
  const bytes = encodeZip({
    [`a/${animationId}.json`]: Buffer.from(JSON.stringify(animation)),
    "manifest.json": Buffer.from(JSON.stringify(manifest)),
  });
  inspectBenchDotLottie(bytes);
  const poster = posterSvg(input.capability, subject, colors, seed);
  return {
    animationId,
    bytes,
    posterSvg: poster,
    width: WIDTH,
    height: HEIGHT,
    frameRate: FRAME_RATE,
    durationMs: OUT_FRAME / FRAME_RATE * 1000,
    sourceDigest: sha256(bytes),
    posterDigest: sha256(poster),
  };
}
