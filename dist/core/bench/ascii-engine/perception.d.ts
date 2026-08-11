import type { Grid } from './types.js';
/**
 * Compute Sobel edge magnitude + direction over the cell luminance field and
 * write edgeMagnitude / edgeDirection / edgeDirQuadrant onto a FRESH Grid.
 *
 * - Border cells clamp/replicate (edge samples reuse the nearest in-bounds cell).
 * - magnitude = sqrt(Gx*Gx + Gy*Gy) / (4*sqrt(2)), clamped to [0,1].
 * - direction = atan2(Gy, Gx); 0 by convention when magnitude ~ 0.
 * - quadrant  = direction folded into [0,PI) then floor((a/PI)*4), clamped to 3.
 *
 * r/g/b/luminance are copied verbatim — this pass is purely additive.
 */
export declare function computeEdges(grid: Grid): Grid;
//# sourceMappingURL=perception.d.ts.map