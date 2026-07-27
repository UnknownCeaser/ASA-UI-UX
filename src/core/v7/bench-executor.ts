/** Provider-free Davinci Bench executor. Candidate bytes stay in memory until authoring commits the
 * asset IDs referenced by the final PageDocument. */

import type { DesignSystem } from "../design-system/types.js";
import {
  contentAddressedAssetSvgUrl,
  dotLottieBundleUrls,
  putContentAddressedAssetSvg,
  putDotLottieBundle,
} from "../persistence/vibe-assets.js";
import type { ObjectStore } from "../../storage/index.js";
import {
  ASA_DOTLOTTIE_MIME,
  compileBenchMotionToDotLottie,
} from "../bench/dotlottie.js";
import {
  compileLocalBenchSvg,
  type CommitableDavinciBenchExecutor,
  type DavinciBenchExecutionResult,
} from "./creative-assets.js";
import type { CreativeAssetRequest } from "./authoring-session.js";

export interface PersistentDavinciBenchExecutorOptions {
  designSystem: DesignSystem;
  workspaceId: string;
  store?: ObjectStore;
}

function digestFragment(digest: string): string {
  const match = /^sha256:([a-f0-9]{64})$/.exec(digest);
  if (!match) throw new Error("Davinci Bench produced an invalid source digest.");
  return match[1]!.slice(0, 16);
}

export function createPersistentDavinciBenchExecutor(
  options: PersistentDavinciBenchExecutorOptions,
): CommitableDavinciBenchExecutor {
  const staged = new Map<string, () => Promise<void>>();

  return {
    async execute(request: CreativeAssetRequest): Promise<DavinciBenchExecutionResult> {
      if (request.capability === "generate_cinemagraph" || request.capability === "generate_ascii_motion") {
        const bundle = compileBenchMotionToDotLottie({
          capability: request.capability,
          subject: request.subject,
          designSystem: options.designSystem,
        });
        const slot = `${request.capability}-${digestFragment(bundle.sourceDigest)}`;
        const urls = dotLottieBundleUrls(
          options.workspaceId,
          slot,
          bundle.sourceDigest,
          bundle.posterDigest,
        );
        staged.set(urls.animationUrl, async () => {
          await putDotLottieBundle(options.workspaceId, slot, bundle, options.store);
        });
        return {
          kind: "animation",
          src: urls.animationUrl,
          mimeType: ASA_DOTLOTTIE_MIME,
          width: bundle.width,
          height: bundle.height,
          lifecycle: "ready",
          sourceDigest: bundle.sourceDigest,
          playback: { autoplay: true, loop: true },
          poster: {
            kind: "illustration",
            src: urls.posterUrl,
            mimeType: "image/svg+xml",
            width: bundle.width,
            height: bundle.height,
            sourceDigest: bundle.posterDigest,
          },
        };
      }

      const compiled = compileLocalBenchSvg(options.designSystem, request);
      const slot = `${request.capability}-${digestFragment(compiled.sourceDigest)}`;
      const src = contentAddressedAssetSvgUrl(options.workspaceId, slot, compiled.sourceDigest);
      staged.set(src, async () => {
        await putContentAddressedAssetSvg(
          options.workspaceId,
          slot,
          compiled.svg,
          compiled.sourceDigest,
          options.store,
        );
      });
      return {
        kind: "illustration",
        src,
        mimeType: "image/svg+xml",
        width: 1200,
        height: 720,
        lifecycle: "ready",
        sourceDigest: compiled.sourceDigest,
      };
    },

    async commit(sources: readonly string[]): Promise<void> {
      for (const source of [...new Set(sources)].sort()) {
        const persist = staged.get(source);
        if (!persist) throw new Error(`Davinci Bench cannot commit an unknown staged source: ${source}`);
        await persist();
      }
    },
  };
}
