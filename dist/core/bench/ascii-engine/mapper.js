// VENDORED from ascii-video/src/engine @ 3bb262e (the upgraded ASCII engine).
// Pure/DOM-free subset for headless image→ASCII in ASA. Do not edit here — sync from source.
// @ts-nocheck — vendored, type-checked upstream in ascii-video; ASA's stricter flags don't re-lint it.
// Luminance -> glyph. The ramp is dark->light; `invert` flips it for
// light-on-dark sources.
export function luminanceToChar(luminance, ramp, invert = false) {
    const l = invert ? 1 - luminance : luminance;
    const clamped = l < 0 ? 0 : l > 1 ? 1 : l;
    const index = Math.round(clamped * (ramp.length - 1));
    return ramp[index];
}
//# sourceMappingURL=mapper.js.map