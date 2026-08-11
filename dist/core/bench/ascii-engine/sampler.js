// VENDORED from ascii-video/src/engine @ 3bb262e (the upgraded ASCII engine).
// Pure/DOM-free subset for headless image→ASCII in ASA. Do not edit here — sync from source.
// @ts-nocheck — vendored, type-checked upstream in ascii-video; ASA's stricter flags don't re-lint it.
// Frame sampling: ImageData -> Grid of {r,g,b,luminance} cells.
// Pure function over ImageData — works with both <canvas> and OffscreenCanvas.
/**
 * Derive the row count so that each character cell maps to a source region with
 * the same aspect ratio as the displayed glyph (charWidth × lineHeight).
 * Without this, the ASCII image looks vertically squashed or stretched, because
 * monospace cells are ~2× taller than they are wide.
 */
export function deriveRows(videoWidth, videoHeight, cols, charWidth, lineHeight) {
    if (videoWidth <= 0 || videoHeight <= 0)
        return 1;
    const cellAspect = charWidth / lineHeight; // ~0.5 for monospace
    const rows = Math.round(cols * (videoHeight / videoWidth) * cellAspect);
    return Math.max(1, rows);
}
/**
 * Average the pixels in each cell of `cols × rows` to produce its color and
 * luminance. `sampleStep` skips pixels for speed (1 = exact, 2 = quarter cost).
 */
export function sampleFrame(imageData, cols, rows, sampleStep = 1) {
    const { data, width, height } = imageData;
    const step = Math.max(1, Math.floor(sampleStep));
    const grid = new Array(rows);
    const cellW = width / cols;
    const cellH = height / rows;
    for (let row = 0; row < rows; row++) {
        const cellRow = new Array(cols);
        const y0 = Math.floor(row * cellH);
        const y1 = Math.min(height, Math.floor((row + 1) * cellH));
        for (let col = 0; col < cols; col++) {
            const x0 = Math.floor(col * cellW);
            const x1 = Math.min(width, Math.floor((col + 1) * cellW));
            let rSum = 0;
            let gSum = 0;
            let bSum = 0;
            let count = 0;
            for (let py = y0; py < y1; py += step) {
                const rowOffset = py * width;
                for (let px = x0; px < x1; px += step) {
                    const i = (rowOffset + px) * 4;
                    rSum += data[i];
                    gSum += data[i + 1];
                    bSum += data[i + 2];
                    count++;
                }
            }
            if (count === 0) {
                cellRow[col] = { r: 0, g: 0, b: 0, luminance: 0, edgeMagnitude: 0, edgeDirection: 0, edgeDirQuadrant: 0 };
                continue;
            }
            const r = rSum / count;
            const g = gSum / count;
            const b = bSum / count;
            // Perceptual (Rec. 601) luminance, normalized to 0-1.
            const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
            cellRow[col] = { r, g, b, luminance, edgeMagnitude: 0, edgeDirection: 0, edgeDirQuadrant: 0 };
        }
        grid[row] = cellRow;
    }
    return grid;
}
//# sourceMappingURL=sampler.js.map