import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

// Proxy all ASA backend routes during dev so the browser sees same-origin
// and SSE works without CORS configuration on the server side.
const ASA_SERVER = process.env.VITE_ASA_SERVER_URL ?? "http://localhost:3721";

const PROXIED_PATHS = [
  "/generate",
  "/stream",
  "/designs",
  "/design-file",
  "/v7",
  "/vibes",
  "/boards",
  "/fork",
  "/refine",
  "/style-drop",
  "/style-presets",
  "/export-react",
  "/openpencil",
  "/health",
];

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@": path.resolve(__dirname, "src") },
  },
  server: {
    port: 5174,
    proxy: Object.fromEntries(
      PROXIED_PATHS.map((p) => [
        p,
        {
          target: ASA_SERVER,
          changeOrigin: true,
          // SSE: disable response buffering so chunks stream through.
          configure: (proxy) => {
            proxy.on("proxyRes", (proxyRes) => {
              if (proxyRes.headers["content-type"]?.includes("text/event-stream")) {
                proxyRes.headers["cache-control"] = "no-cache";
                proxyRes.headers["x-accel-buffering"] = "no";
              }
            });
          },
        },
      ])
    ),
  },
  build: {
    outDir: "dist",
    sourcemap: true,
  },
});
