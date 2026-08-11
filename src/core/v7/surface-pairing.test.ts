/**
 * The pair-split ratchet. Real browser, real stylesheet, the same contrast math capture applies —
 * so a cell that fails here is a page that would die at capture, found before a board is dumped
 * rather than after it costs a cell.
 *
 * The must-clear fixture is r13c's own geometry: parallax-atrium's boxed CTA with a raised surface,
 * which read 1.09:1 before the repairs (capture measured the live page at 1.1:1).
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import {
  measureSurfacePairing,
  surfacePairingKey,
  V7_REGISTERED_SUB_FLOOR,
  V7_SURFACE_PAIRING_FLOOR,
  type V7SurfacePairingCell,
} from "./surface-pairing.js";

let measured: readonly V7SurfacePairingCell[] | undefined;
const matrix = async (): Promise<readonly V7SurfacePairingCell[]> => (measured ??= await measureSurfacePairing());

test("every register x CTA variant x surface mark clears the composed-surface floor", async () => {
  const cells = await matrix();
  assert.ok(cells.length > 1000, `expected the full field, measured ${cells.length} cells`);
  const below = cells.filter((cell) => cell.contrast < V7_SURFACE_PAIRING_FLOOR);
  const unregistered = below.filter((cell) => !V7_REGISTERED_SUB_FLOOR.includes(surfacePairingKey(cell)));
  assert.deepEqual(
    unregistered.map((cell) => `${surfacePairingKey(cell)} ${cell.contrast.toFixed(2)}:1`),
    [],
    "ink and ground came from different rules; whoever repaints a ground must restate its ink",
  );
  // A registration that no longer describes a real failure is a stale exemption, and a list that
  // may only shrink has to be told when it can.
  const stale = V7_REGISTERED_SUB_FLOOR.filter((entry) => !below.some((cell) => surfacePairingKey(cell) === entry));
  assert.deepEqual(stale, [], "these registrations now clear the floor — delete them");
});

test("the r13c cell that died at capture now clears it", async () => {
  const cells = await matrix();
  const cell = cells.find((candidate) =>
    surfacePairingKey(candidate) === "parallax-atrium|boxed|raised|h2");
  assert.ok(cell, "the r13c geometry is missing from the matrix");
  assert.ok(
    cell.contrast >= V7_SURFACE_PAIRING_FLOOR,
    `parallax-atrium boxed/raised reads ${cell.contrast.toFixed(2)}:1 (it was 1.09 before the repair)`,
  );
});

test("a register that restates its accent gets the ink that belongs on it", async () => {
  // illuminated-manuscript replaces --asa-color-accent and never restated --asa-color-on-accent, so
  // its boxed CTA wore fantasy-mythic's token on-accent: 2.46:1. The derivation in
  // register-palette.ts is what makes this hold for all 38 registers in that position.
  const cells = await matrix();
  for (const key of ["illuminated-manuscript|boxed|none|h2", "ansi-bbs|band|none|button"]) {
    const cell = cells.find((candidate) => surfacePairingKey(candidate) === key);
    assert.ok(cell, `${key} is missing from the matrix`);
    assert.ok(cell.contrast >= V7_SURFACE_PAIRING_FLOOR, `${key} reads ${cell.contrast.toFixed(2)}:1`);
  }
});
