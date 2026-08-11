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
  plugins: [
    react(),
    {
      // Node's http server defaults requestTimeout to 5 minutes, which severs a long synchronous
      // /v7/generate held open through the proxy. The ASA API already clears its own; the dev
      // server in front of it must match or the browser sees 502 while the run continues headless.
      name: "asa-clear-request-timeout",
      configureServer(server) {
        server.httpServer?.on("listening", () => {
          if (server.httpServer && "requestTimeout" in server.httpServer) server.httpServer.requestTimeout = 0;
        });
      },
    },
  ],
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
          // POST /v7/generate is synchronous and can hold the connection for many minutes; the
          // dev proxy must never be the thing that severs a healthy run (it was, at Node's
          // 5-minute default — the browser saw 502 while the API kept composing into the void).
          timeout: 0,
          proxyTimeout: 0,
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
