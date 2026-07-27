import type { Config } from "tailwindcss";

export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        // Ember-forge identity: warm near-black grounds (not neutral grey), parchment text, ember accent.
        ink: {
          0: "#0a0603",
          1: "#110b06",
          2: "#19110a",
          3: "#231710",
          4: "#2f2016",
        },
        // Warm parchment (was pure-white alpha) — text, borders, hover surfaces read as aged paper.
        bone: {
          50: "rgba(245,237,222,0.94)",
          60: "rgba(245,237,222,0.80)",
          70: "rgba(243,232,214,0.64)",
          80: "rgba(240,227,205,0.44)",
          90: "rgba(238,220,190,0.24)",
          95: "rgba(236,214,180,0.12)",
          98: "rgba(236,214,180,0.055)",
        },
        // Ember red-orange (kills the AI-blue default) + a gilt gold for secondary highlights.
        accent: {
          DEFAULT: "#d4552e",
          hover: "#e86a3c",
          ring: "rgba(212,85,46,0.40)",
        },
        gold: {
          DEFAULT: "#c9a24b",
          soft: "rgba(201,162,75,0.5)",
        },
      },
      fontFamily: {
        // Fantasy display serif for titles/wordmark; parchment-readable sans for UI body; rune mono for labels.
        display: ["'Cormorant Garamond'", "Georgia", "serif"],
        sans: [
          "-apple-system",
          "BlinkMacSystemFont",
          "Inter",
          "Segoe UI",
          "Helvetica Neue",
          "sans-serif",
        ],
        mono: [
          "'IBM Plex Mono'",
          "ui-monospace",
          "SFMono-Regular",
          "Menlo",
          "Consolas",
          "monospace",
        ],
      },
      fontSize: {
        "2xs": ["10px", "14px"],
      },
      boxShadow: {
        rail: "0 0 0 1px rgba(255,255,255,0.06) inset",
        soft: "0 2px 18px rgba(0,0,0,0.35)",
        lift: "0 12px 40px rgba(0,0,0,0.55)",
      },
      keyframes: {
        pulse: { "0%,100%": { opacity: "1" }, "50%": { opacity: "0.45" } },
        spin: { to: { transform: "rotate(360deg)" } },
        slideUp: {
          from: { opacity: "0", transform: "translateY(6px)" },
          to: { opacity: "1", transform: "translateY(0)" },
        },
      },
      animation: {
        pulse: "pulse 1.6s ease-in-out infinite",
        spin: "spin 1s linear infinite",
        slideUp: "slideUp 180ms ease-out",
      },
    },
  },
  plugins: [],
} satisfies Config;
