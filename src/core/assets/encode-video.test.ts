import { test } from "node:test";
import assert from "node:assert/strict";
import { createCanvas } from "@napi-rs/canvas";
import { encodePngFramesToVideo, encodeRgbaFramesToVideo, videoDataUri, type VideoResult } from "./encode-video.js";
import type { RgbaFrame } from "./encode-gif.js";

/** A solid-colour PNG frame at a given hue phase. */
function pngFrame(phase: number, W = 64, H = 48): Buffer {
  const c = createCanvas(W, H);
  const x = c.getContext("2d");
  x.fillStyle = `hsl(${(phase * 40) % 360}, 70%, 50%)`;
  x.fillRect(0, 0, W, H);
  return c.encodeSync("png");
}
function rgbaFrame(shade: number, W = 40, H = 40): RgbaFrame {
  const data = new Uint8Array(W * H * 4);
  for (let i = 0; i < W * H; i++) { data[i * 4] = shade; data[i * 4 + 1] = shade; data[i * 4 + 2] = shade; data[i * 4 + 3] = 255; }
  return { data, width: W, height: H };
}

const isMp4 = (b: Buffer) => b.length > 12 && b.toString("ascii", 4, 8) === "ftyp";
const isWebm = (b: Buffer) => b.length > 4 && b[0] === 0x1a && b[1] === 0x45 && b[2] === 0xdf && b[3] === 0xa3;

test("PNG frames encode to a valid MP4 via the bundled ffmpeg", async () => {
  const frames = Array.from({ length: 8 }, (_, i) => pngFrame(i));
  const res = await encodePngFramesToVideo(frames, { fps: 8 });
  assert.equal(res.format, "mp4");
  assert.ok(isMp4(res.buffer), "MP4 ftyp box present");
  assert.equal(res.frames, 8);
  assert.equal(res.width, 64);
  assert.equal(res.height, 48);
});

test("odd dimensions are padded so H.264 doesn't reject them", async () => {
  const frames = Array.from({ length: 4 }, (_, i) => pngFrame(i, 63, 47)); // both odd
  const res = await encodePngFramesToVideo(frames, { fps: 6 });
  assert.ok(isMp4(res.buffer), "still a valid MP4 (padded to even)");
});

test("webm format encodes VP9 (EBML header)", async () => {
  const frames = Array.from({ length: 4 }, (_, i) => pngFrame(i));
  const res = await encodePngFramesToVideo(frames, { fps: 6, format: "webm" });
  assert.equal(res.format, "webm");
  assert.ok(isWebm(res.buffer), "EBML/WebM header present");
});

test("RGBA frames encode via the PNG path", async () => {
  const res = await encodeRgbaFramesToVideo([rgbaFrame(20), rgbaFrame(120), rgbaFrame(220)], { fps: 4 });
  assert.ok(isMp4(res.buffer));
  assert.deepEqual([res.width, res.height], [40, 40]);
});

test("empty frame lists throw (caller falls back)", async () => {
  await assert.rejects(() => encodePngFramesToVideo([], {}), /no frames/);
  await assert.rejects(() => encodeRgbaFramesToVideo([], {}), /no frames/);
});

test("videoDataUri wraps the buffer with the right mime", () => {
  const uri = videoDataUri({ buffer: Buffer.from([1, 2, 3]), format: "mp4" } as VideoResult);
  assert.ok(uri.startsWith("data:video/mp4;base64,"));
  assert.ok(videoDataUri({ buffer: Buffer.from([1]), format: "webm" } as VideoResult).startsWith("data:video/webm;base64,"));
});
