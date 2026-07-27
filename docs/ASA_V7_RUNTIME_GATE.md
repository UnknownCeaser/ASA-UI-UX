# ASA v7 — Preact Runtime and Base Web Compatibility Gate

**Measured:** 2026-07-12
**Decision:** Use ASA-native Preact components for the v7 renderer. Do not adopt Base Web wholesale.

## Scope

The gate uses Preact 10.29.7, Base Web 18.2.0, Styletron React 6.1.1, and Styletron Atomic
1.6.2. Vite aliases React and React DOM imports to `preact/compat` in the isolated browser and
Storybook configurations. Base Web remains outside the durable `PageDocument`, catalog, compiler,
and production renderer.

The browser harness renders markup with `preact-render-to-string`, hydrates it in Chromium, records
console errors and root replacement, and exercises events, controlled inputs, keyboard behavior,
portals, focus entry/return, and layout-dependent rendering.

## Results

| Surface | Result | Evidence |
|---|---|---|
| ASA v7 Preact runtime | Pass | SSR root is retained, markup remains stable, no console errors, and same-page actions work after hydration. |
| Keyboard journey | Pass | Tab order and hash activation pass in Chromium. |
| Responsive rendering | Pass | Narrow 390x844, medium 768x900, and wide 1440x1000 baselines have no horizontal overflow. |
| Button | Conditional pass | Click state works after Preact hydration. |
| Input + FormControl | Conditional pass | Controlled text input works after Preact hydration. |
| Menu | Conditional pass | Item selection and state update work. |
| Select | Fail | A Styletron class changes during hydration, and identical Chromium runs alternate between accepting keyboard selection and remaining closed. |
| Modal | Conditional pass | Portal opens, focus enters and remains in the dialog, close works, and focus returns to the trigger. |
| Popover + Tooltip | Conditional pass | Both overlays open and render through portals. |
| DataTable | Fail strict SSR gate | The Preact root is retained, but the server fallback is replaced after browser measurement by virtualized layout DOM. |
| Styletron server extraction | Not accepted | Strict hydration already fails and the installed peer graph is invalid, so a production SSR styling contract was not approved. |

“Conditional pass” means the tested interaction works, not that the package is approved as a runtime
dependency. The representative set fails the gate as a whole.

## Dependency finding

Installing Base Web as an exact development dependency pulls React and React DOM 19.2.7 into the
workspace despite the Vite aliases. `npm ls` reports invalid legacy peer ranges from `react-uid`,
`react-virtualized-auto-sizer`, and `react-window`. This is an additional maintenance and bundle-graph
risk; aliases do not remove it from the installed dependency graph.

## Runtime measurement

The production ASA hydration entry contains seven modules and is 21,020 bytes uncompressed and 7,458
bytes gzip. An earlier compiler-coupled build was 104.98 kB uncompressed and 26.29 kB gzip; extracting
the browser-safe asset policy and the compile-and-render server convenience layer removed the catalog
and compiler from the client bundle.

For comparison only, the isolated Base Web compatibility story builds to a 1,172.95 kB minified chunk,
297.93 kB gzip. A Storybook chunk includes workshop integration and is not a production page budget,
but the difference is large enough to reject Base Web as the default substrate without a separately
proved, component-level production build.

The size is a recorded baseline, not yet a release budget. CSS, fonts, page content, and assets are not
included in this JavaScript measurement.

## Architecture decision

- Keep `PageDocument`, component contracts, and compiler output renderer-neutral.
- Keep the production v7 runtime on native Preact components.
- Treat the Base Web story and browser test as compatibility evidence only; do not expose Base Web or
  Styletron props to agents.
- Do not vendor Base Web. If a future component is reconsidered, wrap only that component behind an ASA
  contract and rerun SSR extraction, hydration, accessibility, interaction, and bundle gates.
- Prefer ASA-native Preact implementations for Select and DataTable, or introduce a separately measured
  React renderer for a product surface that truly requires them.

## Reproduction

```sh
npm run v7:runtime:build
npm run test:v7-browser
npm run test:storybook
```

The browser commands require permission to bind a local loopback port and launch headless Chromium.
