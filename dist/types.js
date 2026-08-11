// ─── Type guards ───────────────────────────────────────────────────────────────
export function isGenerateRequest(body) {
    const request = body;
    const style = request?.["styleIntent"];
    const axes = style?.["axes"];
    const styleKeys = new Set(["archetypeId", "registerId", "axes"]);
    const axisKeys = new Set(["density", "ornament", "motion", "mediaMode", "typographyContrast", "asymmetry"]);
    const validAxis = (key, values) => axes?.[key] === undefined || values.includes(String(axes[key]));
    const styleValid = style === undefined || (typeof style === "object" && style !== null &&
        Object.keys(style).every((key) => styleKeys.has(key)) &&
        (style["archetypeId"] === undefined || typeof style["archetypeId"] === "string") &&
        (style["registerId"] === undefined || typeof style["registerId"] === "string") &&
        (axes === undefined || (typeof axes === "object" && axes !== null &&
            Object.keys(axes).every((key) => axisKeys.has(key)) &&
            validAxis("density", ["airy", "balanced", "dense"]) &&
            validAxis("ornament", ["none", "restrained", "expressive", "maximal"]) &&
            validAxis("motion", ["still", "subtle", "expressive"]) &&
            validAxis("mediaMode", ["typographic", "geometric", "photographic", "illustrative", "data"]) &&
            validAxis("typographyContrast", ["restrained", "contrasted", "extreme"]) &&
            validAxis("asymmetry", ["none", "controlled", "pronounced"]))));
    const mediaAssetIds = request?.["mediaAssetIds"];
    const mediaValid = mediaAssetIds === undefined || (Array.isArray(mediaAssetIds) && mediaAssetIds.length <= 8 &&
        mediaAssetIds.every((id) => typeof id === "string" && /^asset_media_[a-f0-9]{24}$/.test(id)) &&
        new Set(mediaAssetIds).size === mediaAssetIds.length);
    return (typeof body === "object" &&
        body !== null &&
        typeof request["prompt"] === "string" &&
        styleValid && mediaValid);
}
export function isStyleDropRequest(body) {
    return (typeof body === "object" &&
        body !== null &&
        typeof body["designId"] === "string" &&
        typeof body["presetName"] === "string");
}
export function isForkRequest(body) {
    return (typeof body === "object" &&
        body !== null &&
        typeof body["designId"] === "string");
}
//# sourceMappingURL=types.js.map