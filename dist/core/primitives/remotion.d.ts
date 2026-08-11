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
/** URL prefix served by the Express static route. */
export declare const REMOTION_URL_PREFIX = "/primitives/renders";
/** Subdirectory of output/ where rendered assets land. */
export declare const REMOTION_OUTPUT_SUBPATH = "primitives/renders";
/** Build the public URL for a vibe's rendered asset. */
export declare function remotionAssetUrl(vibeId: string, ext?: "mp4" | "webm" | "gif"): string;
/** Resolve the filesystem path for a vibe's rendered asset. */
export declare function remotionAssetPath(outputRoot: string, vibeId: string, ext?: "mp4" | "webm" | "gif"): string;
/**
 * Snippet shown to the LLM. Uses a <video> element with autoplay+muted+loop
 * (autoplay muted is the only combo browsers reliably allow). The archetype
 * should emit the composition to disk alongside its HTML so a future render
 * pass can populate the URL — for now, `poster` gives a graceful fallback.
 */
export declare const REMOTION_SNIPPET = "<!-- Hero asset slot: a Remotion composition.tsx should be written alongside\n     this HTML at output/vibes/<vibe-id>/composition.tsx. The render pipeline\n     populates the src/poster paths below in v4.1. For v4.0 the poster loads. -->\n<video\n  class=\"vibe-hero\"\n  autoplay muted loop playsinline\n  poster=\"/primitives/renders/placeholder-poster.jpg\"\n  src=\"/primitives/renders/<VIBE_ID>.mp4\"\n  style=\"width:100%;height:auto;display:block\"\n></video>";
/**
 * Minimal Remotion composition.tsx the archetype can write next to its HTML.
 * Consumed by a future `remotion render` pass (not wired in v4.0). Kept here
 * so the archetype has a real file to reference, not a fake.
 */
export declare const REMOTION_COMPOSITION_SKELETON = "// composition.tsx \u2014 Remotion entry for a Collage Motion vibe.\n// Render (v4.1): npx remotion render composition.tsx MainComposition out.mp4\nimport React from 'react';\nimport { Composition } from 'remotion';\n\nexport const MainComposition: React.FC<{ title: string }> = ({ title }) => {\n  // Replace with layered collage + scroll-driven drift/rotation.\n  return (\n    <div style={{ width: '100%', height: '100%', background: '#f5efe5' }}>\n      <h1 style={{ fontFamily: 'serif', fontSize: 120 }}>{title}</h1>\n    </div>\n  );\n};\n\nexport const RemotionRoot: React.FC = () => (\n  <Composition\n    id=\"MainComposition\"\n    component={MainComposition}\n    durationInFrames={180}\n    fps={30}\n    width={1920}\n    height={1080}\n    defaultProps={{ title: 'Replace me' }}\n  />\n);\n";
//# sourceMappingURL=remotion.d.ts.map