/**
 * Prints the surface-pairing matrix. The gate itself lives in `src/core/v7/surface-pairing.ts` and
 * is asserted by `surface-pairing.test.ts`; this is the readable form for working on the sheets —
 * it names every below-floor cell instead of failing on the first one.
 *
 * Run: npm run v7:surface-pairing        (exit 1 on any unregistered cell below the floor)
 */
import {
  measureSurfacePairing,
  surfacePairingKey,
  V7_REGISTERED_SUB_FLOOR,
  V7_SURFACE_PAIRING_FLOOR,
} from "../src/core/v7/surface-pairing.js";

const cells = await measureSurfacePairing();
const below = cells.filter((cell) => cell.contrast < V7_SURFACE_PAIRING_FLOOR);
const unregistered = below.filter((cell) => !V7_REGISTERED_SUB_FLOOR.includes(surfacePairingKey(cell)));
const stale = V7_REGISTERED_SUB_FLOOR.filter((entry) => !below.some((cell) => surfacePairingKey(cell) === entry));

console.log(`measured ${cells.length} cells across ${new Set(cells.map((cell) => cell.archetype)).size} archetypes / ${new Set(cells.map((cell) => cell.register)).size} registers`);
console.log(`below the ${V7_SURFACE_PAIRING_FLOOR}:1 composed-surface floor: ${below.length} (${unregistered.length} unregistered)`);
for (const cell of [...unregistered].sort((a, b) => a.contrast - b.contrast)) {
  console.log(`  ${cell.contrast.toFixed(2).padStart(6)}:1  ${cell.register} [${cell.archetype}] variant=${cell.variant} surface=${cell.surface} ${cell.role}`);
}
for (const entry of stale) console.log(`  STALE registration (now clears the floor, delete it): ${entry}`);
if (unregistered.length > 0 || stale.length > 0) process.exitCode = 1;
