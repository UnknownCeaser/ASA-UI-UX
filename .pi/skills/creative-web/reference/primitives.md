# Primitive Integration Notes

Runtime libraries ASA archetypes may depend on. When an archetype declares a primitive, import it using the snippets below and make it do real work — a primitive in `<head>` that is never referenced in the body fails the archetype.

---

## pretext

**What it is:** A 15KB (MIT) text-layout engine by Cheng Lou that lays out text WITHOUT reflowing the DOM. It measures glyph widths off the main thread and draws characters at computed positions — enabling text to wrap around arbitrary shapes at 60fps, including SVG shapes that are themselves animating.

**When to use:** Any archetype that grants `violate-rectangular-text-flow`. Required for `Liquid Text`; optional but showcase-quality for `Editorial Kinetic`.

**Import (served from ASA's Express `/primitives/` route):**
```html
<script type="module">
  import { Pretext } from '/primitives/pretext.min.js';

  const container = document.querySelector('#text-stage');
  const shape = document.querySelector('#inset-shape'); // an SVG
  const pretext = new Pretext({
    container,
    text: "Your body copy here. Multiple paragraphs work. Line breaks respected.",
    font: "Fraunces",
    obstacles: [shape],
  });
  pretext.mount();

  // Re-layout when the obstacle moves
  const observer = new ResizeObserver(() => pretext.relayout());
  observer.observe(shape);
</script>
```

**Do not** import from npm directly in generated output — ASA vendors the bundle so every variant shares the same asset.

**Gotcha:** pretext wants a font to be loaded before it measures. Wrap your mount in `document.fonts.ready.then(...)` if you're using a Google Font, otherwise first layout will use fallback metrics.

---

## remotion

**What it is:** React + TypeScript compositions rendered server-side to video or GIF, using the full React ecosystem for each frame. Free for individuals and ≤3-employee companies.

**When to use:** Archetypes that grant `violate-motion-restraint` AND benefit from a pre-rendered hero loop — primarily `Collage Motion`. Optional in other kinetic archetypes when a short (1–3s) loop would carry the page.

**Flow:** The vibe composer may emit a `composition.tsx` alongside the HTML. A separate render step (not in the first generation call) invokes `npx remotion render` and produces `render.mp4` or `.gif`. The HTML references the rendered file via `<video autoplay loop muted playsinline>` or `<img>`.

```html
<video
  autoplay loop muted playsinline
  src="/primitives/renders/your-vibe-id.mp4"
  style="width: 100vw; height: 60vh; object-fit: cover;"
></video>
```

**Do not** embed Remotion's React runtime on the client side — that defeats the server-render model and bloats the page. The point is that only the finished video ships.

---

## three.js

**What it is:** The ubiquitous WebGL library. Loaded from jsDelivr CDN — no bundling needed.

**When to use:** Required for `WebGL Experience`. Optional for `Generative / Procedural` when you want scene graph over raw canvas.

**Import:**
```html
<script type="importmap">
  {
    "imports": {
      "three": "https://cdn.jsdelivr.net/npm/three@0.161.0/build/three.module.js",
      "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.161.0/examples/jsm/"
    }
  }
</script>
<script type="module">
  import * as THREE from 'three';
  import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 1000);
  camera.position.z = 5;

  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  document.querySelector('#scene').appendChild(renderer.domElement);

  // ... add meshes, lights, controls ...

  function tick() {
    renderer.render(scene, camera);
    requestAnimationFrame(tick);
  }
  tick();

  window.addEventListener('resize', () => {
    camera.aspect = window.innerWidth / window.innerHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(window.innerWidth, window.innerHeight);
  });
</script>
```

**Gotcha:** always include the resize handler and cap devicePixelRatio to 2 — generated outputs will render on Retina displays and unthrottled pixel ratios cause noticeable frame drops.

---

## canvas (vanilla) + shaders

**What it is:** A `<canvas>` element with a 2D or WebGL context, driven by a render loop. For generative work where three.js scene graph would be overkill.

**2D canvas skeleton:**
```html
<canvas id="art"></canvas>
<script>
  const canvas = document.getElementById('art');
  const ctx = canvas.getContext('2d');
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;

  // Simplex noise — vend from CDN
  // import { createNoise2D } from 'https://cdn.jsdelivr.net/npm/simplex-noise@4.0.1/+esm';

  let t = 0;
  function tick() {
    ctx.fillStyle = 'rgba(0,0,0,0.02)';  // trail effect
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // ... draw frame ...
    t += 0.01;
    requestAnimationFrame(tick);
  }
  tick();
</script>
```

**Fragment-shader background:** create a minimal WebGL2 context, compile a fragment shader that takes `u_time` and `u_resolution`, render a full-screen triangle. This is the right primitive for shader-art backgrounds.

---

## svg-filter

**What it is:** SVG `<filter>` elements applied to HTML via CSS `filter: url(#id)`. The glitch archetype's bread and butter.

**Glitch displacement filter:**
```html
<svg style="position: absolute; width: 0; height: 0;" aria-hidden="true">
  <filter id="glitch">
    <feTurbulence type="fractalNoise" baseFrequency="0.02 0.3" numOctaves="2" seed="3">
      <animate attributeName="baseFrequency" dur="2s"
               values="0.02 0.3; 0.05 0.5; 0.02 0.3" repeatCount="indefinite"/>
    </feTurbulence>
    <feDisplacementMap in="SourceGraphic" scale="8"/>
  </filter>
</svg>

<h1 style="filter: url(#glitch);">Distorted title</h1>
```

**RGB-split filter (chromatic aberration):**
```html
<svg style="position: absolute; width: 0; height: 0;" aria-hidden="true">
  <filter id="rgb-split">
    <feColorMatrix in="SourceGraphic" type="matrix"
      values="1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0" result="r"/>
    <feOffset in="r" dx="-3" dy="0" result="r-shifted"/>
    <feColorMatrix in="SourceGraphic" type="matrix"
      values="0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0" result="b"/>
    <feOffset in="b" dx="3" dy="0" result="b-shifted"/>
    <feBlend in="r-shifted" in2="b-shifted" mode="screen"/>
  </filter>
</svg>
```

**Gotcha:** SVG filters can be expensive on low-end GPUs. Apply them to a limited region (a single headline), not the whole `<body>`.

---

## css-only

**What it is:** The absence of a JS dependency. Chosen deliberately for archetypes like Brutalist Maximalist and Terminal Interactive where a JS reach would betray the aesthetic.

**No import needed.** The permission is the commitment: do not add runtime libraries, do not use animation frameworks, achieve the effect with HTML + CSS + perhaps SVG alone.

---

## Loading Order

When multiple primitives are in play:

1. Font preload in `<head>` (`<link rel="preload" as="font">`) — pretext and editorial work depend on fonts being ready.
2. Import maps (for three.js) in `<head>` before any module script.
3. Module scripts at end of `<body>` so DOM is parsed before they run.
4. Pretext mount wrapped in `document.fonts.ready.then(...)`.

## Bundle Sharing

All primitives ASA vendors live at `/primitives/` served by the Express backend (see Phase F). Generated HTML imports from that path, not from npm, so every vibe shares the same asset and the webview can cache aggressively.
