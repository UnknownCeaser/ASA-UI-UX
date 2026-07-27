/**
 * The ember-forge backdrop — a sunset-harbor painting compiled through the bench MOSAIC screen
 * (public/mosaic-backdrop.webp; regenerate with scripts/make-mosaic-backdrop.ts <image>). One
 * rasterized WebP, not a live rect field — the "compile ASCII assets to media" pattern. The
 * warm-black ground, ember glow and vignette live in CSS (.asa-backdrop); the mosaic is the vista
 * layer, held at reduced opacity so it reads as atmosphere without fighting the UI. The previous
 * ember ASCII vista remains at public/ascii-backdrop.webp.
 */
export function Backdrop() {
  return (
    <div aria-hidden className="asa-backdrop">
      <div className="asa-backdrop-ascii" />
    </div>
  );
}
