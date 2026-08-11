/**
 * Pure recolor primitives for bench assets — the deterministic "reproject" building blocks.
 *
 * These live in the assets layer (not workbench/repropagate) so BOTH the `AssetGenerator` registry
 * and the workbench re-propagation orchestrator can depend on them without a cycle: the dependency
 * direction is orchestration → assets, never the reverse. `repropagate.ts` re-exports
 * `remapSanjiPalette` / `ColorTokenEdit` for back-compat with existing importers.
 */
export const PALETTE_KEYS = ["bg", "fg", "accent", "muted", "surface"];
/**
 * Remap a Sanji IR's named palette to a set of colour-token edits, returning new IR JSON — or null
 * when deterministic recolor isn't possible (no palette, or no entry matches, i.e. the source
 * inlined hexes / legibility-adjusted them → caller falls back to regenerate).
 *
 * Sanji names palette entries however it likes — by SEMANTIC role ("accent") OR by colour DESCRIPTION
 * ("copper") — so an entry is matched by EITHER its key (== the token name) OR its current hex value
 * (== the briefed token hex). This is robust to both naming conventions seen in real Sanji output.
 */
export function remapSanjiPalette(irJson, edits) {
    let doc;
    try {
        doc = JSON.parse(irJson);
    }
    catch {
        return null;
    }
    if (!doc || typeof doc !== "object")
        return null;
    const palette = doc.palette;
    if (!palette || typeof palette !== "object")
        return null;
    const pal = palette;
    let changed = false;
    for (const [name, color] of Object.entries(pal)) {
        const isHex = !!color && typeof color === "object" && color.kind === "hex";
        const curHex = isHex ? String(color.value ?? "").toLowerCase() : null;
        const edit = edits.find((e) => name.toLowerCase() === e.key || (curHex !== null && curHex === e.oldHex));
        if (edit) {
            pal[name] = { kind: "hex", value: edit.newHex };
            changed = true;
        }
    }
    return changed ? JSON.stringify(doc) : null;
}
//# sourceMappingURL=recolor.js.map