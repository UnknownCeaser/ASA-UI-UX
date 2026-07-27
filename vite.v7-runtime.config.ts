import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

export default defineConfig({
  base: "/v7/runtime/",
  build: {
    outDir: "dist-v7-runtime",
    emptyOutDir: true,
    sourcemap: true,
    lib: {
      entry: fileURLToPath(new URL("./src/core/v7/runtime-preact-entry.ts", import.meta.url)),
      formats: ["es"],
      fileName: () => "v7-runtime.js",
    },
  },
});
