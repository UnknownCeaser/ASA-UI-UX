/**
 * three.js primitive — full WebGL scenes via jsDelivr CDN.
 *
 * Unlike pretext (vendored) three.js is served from CDN because (a) it's
 * widely cached across the web, (b) the full build is ~600KB which we don't
 * want to re-serve from ASA, and (c) examples/jsm/ addons expect a specific
 * directory layout that's awkward to mirror locally.
 *
 * The archetype shipping three.js is "WebGL Experience" — full-bleed 3D scenes
 * where the UI lives inside the scene.
 */
/** Pinned three.js release — bump here to update everything downstream. */
export const THREE_VERSION = "0.161.0";
/** jsDelivr base URL (deliberately no trailing slash for easy concat). */
export const THREE_CDN_BASE = `https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}`;
/** ES module entry — goes inside the importmap. */
export const THREE_MODULE_URL = `${THREE_CDN_BASE}/build/three.module.js`;
/** Addons root — imports like `three/addons/controls/OrbitControls.js` resolve here. */
export const THREE_ADDONS_URL = `${THREE_CDN_BASE}/examples/jsm/`;
/**
 * Importmap fragment for the generated HTML. Must appear BEFORE any
 * `<script type="module">` that imports `three` or `three/addons/*`.
 */
export const THREE_IMPORTMAP = `<script type="importmap">
{
  "imports": {
    "three": "${THREE_MODULE_URL}",
    "three/addons/": "${THREE_ADDONS_URL}"
  }
}
</script>`;
/**
 * Minimal boilerplate shown to the LLM as a starting point. Covers the parts
 * that are easy to get wrong: devicePixelRatio cap, resize handling, and
 * clean disposal on unload.
 */
export const THREE_SNIPPET = `${THREE_IMPORTMAP}
<canvas id="scene" style="display:block;width:100vw;height:100vh"></canvas>
<script type="module">
  import * as THREE from 'three';

  const canvas = document.getElementById('scene');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);
  camera.position.z = 5;

  function resize() {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
  }
  resize();
  window.addEventListener('resize', resize);

  // Example geometry — replace with archetype-specific scene.
  const mesh = new THREE.Mesh(
    new THREE.IcosahedronGeometry(1, 1),
    new THREE.MeshNormalMaterial({ flatShading: true }),
  );
  scene.add(mesh);

  function frame(t) {
    mesh.rotation.y = t * 0.0005;
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
</script>`;
//# sourceMappingURL=threejs.js.map