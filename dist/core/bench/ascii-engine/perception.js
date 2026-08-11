// VENDORED from ascii-video/src/engine @ 3bb262e (the upgraded ASCII engine).
// Pure/DOM-free subset for headless image→ASCII in ASA. Do not edit here — sync from source.
// @ts-nocheck — vendored, type-checked upstream in ascii-video; ASA's stricter flags don't re-lint it.
// Perception: a pure Sobel-over-luminance pass that fills the edge* fields on a
// Grid. Kept separate from sampler.ts so the hot averaging loop stays untouched
// and edges are an explicit, testable, opt-in stage.
// Standard 3x3 Sobel kernels.
//   Gx = [ -1 0 +1        Gy = [ -1 -2 -1
//          -2 0 +2               0  0  0
//          -1 0 +1 ]            +1 +2 +1 ]
// Theoretical max magnitude of a normalized (0..1) step edge:
//   |Gx| max = 4, |Gy| max = 4 -> sqrt(4^2 + 4^2) = 4*sqrt(2).
const SOBEL_MAX = 4 * Math.SQRT2;
// Below this normalized magnitude a cell is treated as flat: floating-point
// residuals from summing equal luminances (e.g. -5.5e-17) must not manufacture
// a spurious gradient direction/quadrant on a uniform field.
const EDGE_EPSILON = 1e-9;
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
export function computeEdges(grid) {
    const rows = grid.length;
    if (rows === 0)
        return [];
    const cols = grid[0].length;
    // Replicating sampler: clamp indices into range so borders replicate.
    const lumAt = (r, c) => {
        const rr = r < 0 ? 0 : r >= rows ? rows - 1 : r;
        const cc = c < 0 ? 0 : c >= cols ? cols - 1 : c;
        return grid[rr][cc].luminance;
    };
    const out = new Array(rows);
    for (let row = 0; row < rows; row++) {
        const outRow = new Array(cols);
        for (let col = 0; col < cols; col++) {
            const tl = lumAt(row - 1, col - 1);
            const tc = lumAt(row - 1, col);
            const tr = lumAt(row - 1, col + 1);
            const ml = lumAt(row, col - 1);
            const mr = lumAt(row, col + 1);
            const bl = lumAt(row + 1, col - 1);
            const bc = lumAt(row + 1, col);
            const br = lumAt(row + 1, col + 1);
            const gx = -tl + tr - 2 * ml + 2 * mr - bl + br;
            const gy = -tl - 2 * tc - tr + bl + 2 * bc + br;
            let magnitude = Math.sqrt(gx * gx + gy * gy) / SOBEL_MAX;
            if (magnitude > 1)
                magnitude = 1;
            else if (magnitude < EDGE_EPSILON)
                magnitude = 0;
            let direction = 0;
            let quadrant = 0;
            if (magnitude > EDGE_EPSILON) {
                direction = Math.atan2(gy, gx);
                // Edges are undirected: fold into [0, PI).
                let folded = direction;
                if (folded < 0)
                    folded += Math.PI;
                // atan2 returns (-PI, PI]; folding can land exactly on PI -> wrap to 0.
                if (folded >= Math.PI)
                    folded -= Math.PI;
                let q = Math.floor((folded / Math.PI) * 4);
                if (q > 3)
                    q = 3;
                else if (q < 0)
                    q = 0;
                quadrant = q;
            }
            const src = grid[row][col];
            const cell = {
                r: src.r,
                g: src.g,
                b: src.b,
                luminance: src.luminance,
                edgeMagnitude: magnitude,
                edgeDirection: direction,
                edgeDirQuadrant: quadrant,
            };
            if (src.flow !== undefined)
                cell.flow = src.flow;
            outRow[col] = cell;
        }
        out[row] = outRow;
    }
    return out;
}
//# sourceMappingURL=perception.js.map