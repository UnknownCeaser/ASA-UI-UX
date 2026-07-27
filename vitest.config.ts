import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";
import { storybookTest } from "@storybook/addon-vitest/vitest-plugin";
import { playwright } from "@vitest/browser-playwright";
import type { Plugin } from "vite";
import { getArchetype } from "./src/core/archetypes/index.js";
import { compileBenchMotionToDotLottie } from "./src/core/bench/dotlottie.js";
import { resolveDesignSystem } from "./src/core/design-system/index.js";
import { createCanvas } from "@napi-rs/canvas";

const dirname = path.dirname(fileURLToPath(import.meta.url));

function benchDotLottieFixture(): Plugin {
  const archetype = getArchetype("swiss-modernist");
  if (!archetype) throw new Error("Missing Swiss fixture archetype.");
  const designSystem = resolveDesignSystem(archetype, { id: "browser_bench_lottie", prompt: "Signal archive" });
  const fixture = compileBenchMotionToDotLottie({
    capability: "generate_cinemagraph",
    subject: "browser runtime signal archive",
    designSystem,
  }).bytes;
  const rasterFixtures = new Map<number, Buffer>();
  for (const width of [480, 960]) {
    const canvas = createCanvas(width, width / 2);
    const context = canvas.getContext("2d");
    context.fillStyle = "#09243c";
    context.fillRect(0, 0, width, width / 2);
    context.fillStyle = "#f2b642";
    context.fillRect(width / 3, width / 8, width / 2, width / 4);
    rasterFixtures.set(width, canvas.encodeSync("webp", 82));
  }
  return {
    name: "asa-bench-dotlottie-fixture",
    configureServer(server) {
      server.middlewares.use("/asa-v7-bench-motion.lottie", (_request, response) => {
        response.statusCode = 200;
        response.setHeader("Content-Type", "application/zip+dotlottie");
        response.setHeader("Content-Length", fixture.byteLength);
        response.end(fixture);
      });
      for (const [width, bytes] of rasterFixtures) {
        server.middlewares.use(`/asa-v7-raster-w${width}.webp`, (_request, response) => {
          response.statusCode = 200;
          response.setHeader("Content-Type", "image/webp");
          response.setHeader("Content-Length", bytes.byteLength);
          response.end(bytes);
        });
      }
    },
  };
}

export default defineConfig({
  resolve: {
    alias: [
      { find: "react-dom/test-utils", replacement: "preact/test-utils" },
      { find: "react-dom/client", replacement: "preact/compat" },
      { find: "react-dom", replacement: "preact/compat" },
      { find: "react/jsx-runtime", replacement: "preact/jsx-runtime" },
      { find: "react/jsx-dev-runtime", replacement: "preact/jsx-runtime" },
      { find: "react", replacement: "preact/compat" },
    ],
  },
  optimizeDeps: {
    include: ["aria-query", "lz-string", "pretty-format"],
  },
  test: {
    projects: [
      {
        extends: true,
        plugins: [storybookTest({ configDir: path.join(dirname, ".storybook") })],
        test: {
          name: "storybook",
          exclude: ["src/core/v7/*.browser.test.ts"],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright({}),
            instances: [{ browser: "chromium" }],
          },
        },
      },
      {
        extends: true,
        plugins: [benchDotLottieFixture()],
        test: {
          name: "v7-browser",
          include: ["src/core/v7/*.browser.test.ts"],
          browser: {
            enabled: true,
            headless: true,
            provider: playwright({}),
            instances: [{ browser: "chromium" }],
            screenshotFailures: false,
          },
        },
      },
    ],
  },
});
