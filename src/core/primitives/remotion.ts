/**
 * Remotion primitive — React compositions rendered server-side to video/GIF.
 *
 * v4.0 scope (intentionally minimal): the Collage Motion archetype references
 * a rendered asset URL in its generated HTML (`<video>` or animated `<img>`).
 * Actual server-side rendering via `remotion render` CLI is a v4.1 target —
 * see README Risk list (rendering latency > picker phase tolerance).
 *
 * v4.0 contract:
 *   - vibe-composer emits HTML with a placeholder asset URL under
 *     /primitives/renders/<vibe-id>.<ext>
 *   - if a composition.tsx was produced alongside, the caller MAY later
 *     invoke `renderComposition()` to populate that URL
 *   - if no render happens, the generated HTML should degrade gracefully —
 *     use a poster frame or CSS-only fallback
 *
 * Do NOT embed Remotion's React runtime client-side. The package is for
 * server-side rendering only.
 */

import { resolve } from "node:path";

/** URL prefix served by the Express static route. */
export const REMOTION_URL_PREFIX = "/primitives/renders";

/** Subdirectory of output/ where rendered assets land. */
export const REMOTION_OUTPUT_SUBPATH = "primitives/renders";

/** Build the public URL for a vibe's rendered asset. */
export function remotionAssetUrl(vibeId: string, ext: "mp4" | "webm" | "gif" = "mp4"): string {
  return `${REMOTION_URL_PREFIX}/${vibeId}.${ext}`;
}

/** Resolve the filesystem path for a vibe's rendered asset. */
export function remotionAssetPath(
  outputRoot: string,
  vibeId: string,
  ext: "mp4" | "webm" | "gif" = "mp4",
): string {
  return resolve(outputRoot, REMOTION_OUTPUT_SUBPATH, `${vibeId}.${ext}`);
}

/**
 * Snippet shown to the LLM. Uses a <video> element with autoplay+muted+loop
 * (autoplay muted is the only combo browsers reliably allow). The archetype
 * should emit the composition to disk alongside its HTML so a future render
 * pass can populate the URL — for now, `poster` gives a graceful fallback.
 */
export const REMOTION_SNIPPET = `<!-- Hero asset slot: a Remotion composition.tsx should be written alongside
     this HTML at output/vibes/<vibe-id>/composition.tsx. The render pipeline
     populates the src/poster paths below in v4.1. For v4.0 the poster loads. -->
<video
  class="vibe-hero"
  autoplay muted loop playsinline
  poster="/primitives/renders/placeholder-poster.jpg"
  src="/primitives/renders/<VIBE_ID>.mp4"
  style="width:100%;height:auto;display:block"
></video>`;

/**
 * Minimal Remotion composition.tsx the archetype can write next to its HTML.
 * Consumed by a future `remotion render` pass (not wired in v4.0). Kept here
 * so the archetype has a real file to reference, not a fake.
 */
export const REMOTION_COMPOSITION_SKELETON = `// composition.tsx — Remotion entry for a Collage Motion vibe.
// Render (v4.1): npx remotion render composition.tsx MainComposition out.mp4
import React from 'react';
import { Composition } from 'remotion';

export const MainComposition: React.FC<{ title: string }> = ({ title }) => {
  // Replace with layered collage + scroll-driven drift/rotation.
  return (
    <div style={{ width: '100%', height: '100%', background: '#f5efe5' }}>
      <h1 style={{ fontFamily: 'serif', fontSize: 120 }}>{title}</h1>
    </div>
  );
};

export const RemotionRoot: React.FC = () => (
  <Composition
    id="MainComposition"
    component={MainComposition}
    durationInFrames={180}
    fps={30}
    width={1920}
    height={1080}
    defaultProps={{ title: 'Replace me' }}
  />
);
`;
