/**
 * populate-assets — generate a design system's bespoke bench assets and store them as editable SOURCES.
 *
 * Called ONCE on click-in (the moment ASA commits an identity), per the V5 flow — not during the cheap
 * vibe fan-out. The asset's SOURCE (the Sanji IR) is the contract stored on the DesignSystem; the
 * rendered SVG is returned alongside for immediate placement (and is always re-derivable from the
 * source via BenchClient.recolorFromIr). `tokensConsumed` is recorded so a later token edit knows which
 * assets to re-project (recolor) vs leave alone.
 */
/** Generate the logo and store it as `ds.assets.logo` (an editable Sanji IR source). Mutates + returns ds. */
export async function populateLogo(ds, client, opts = {}) {
    const { svg, source, tokensConsumed } = await client.generateLogo(ds, opts);
    ds.assets.logo = { tool: "sanji", source, tokensConsumed };
    return { ds, svg };
}
//# sourceMappingURL=populate-assets.js.map