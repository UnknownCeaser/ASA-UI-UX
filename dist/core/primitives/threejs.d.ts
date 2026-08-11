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
export declare const THREE_VERSION = "0.161.0";
/** jsDelivr base URL (deliberately no trailing slash for easy concat). */
export declare const THREE_CDN_BASE = "https://cdn.jsdelivr.net/npm/three@0.161.0";
/** ES module entry — goes inside the importmap. */
export declare const THREE_MODULE_URL = "https://cdn.jsdelivr.net/npm/three@0.161.0/build/three.module.js";
/** Addons root — imports like `three/addons/controls/OrbitControls.js` resolve here. */
export declare const THREE_ADDONS_URL = "https://cdn.jsdelivr.net/npm/three@0.161.0/examples/jsm/";
/**
 * Importmap fragment for the generated HTML. Must appear BEFORE any
 * `<script type="module">` that imports `three` or `three/addons/*`.
 */
export declare const THREE_IMPORTMAP = "<script type=\"importmap\">\n{\n  \"imports\": {\n    \"three\": \"https://cdn.jsdelivr.net/npm/three@0.161.0/build/three.module.js\",\n    \"three/addons/\": \"https://cdn.jsdelivr.net/npm/three@0.161.0/examples/jsm/\"\n  }\n}\n</script>";
/**
 * Minimal boilerplate shown to the LLM as a starting point. Covers the parts
 * that are easy to get wrong: devicePixelRatio cap, resize handling, and
 * clean disposal on unload.
 */
export declare const THREE_SNIPPET = "<script type=\"importmap\">\n{\n  \"imports\": {\n    \"three\": \"https://cdn.jsdelivr.net/npm/three@0.161.0/build/three.module.js\",\n    \"three/addons/\": \"https://cdn.jsdelivr.net/npm/three@0.161.0/examples/jsm/\"\n  }\n}\n</script>\n<canvas id=\"scene\" style=\"display:block;width:100vw;height:100vh\"></canvas>\n<script type=\"module\">\n  import * as THREE from 'three';\n\n  const canvas = document.getElementById('scene');\n  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });\n  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));\n\n  const scene = new THREE.Scene();\n  const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 1000);\n  camera.position.z = 5;\n\n  function resize() {\n    const w = canvas.clientWidth;\n    const h = canvas.clientHeight;\n    renderer.setSize(w, h, false);\n    camera.aspect = w / h;\n    camera.updateProjectionMatrix();\n  }\n  resize();\n  window.addEventListener('resize', resize);\n\n  // Example geometry \u2014 replace with archetype-specific scene.\n  const mesh = new THREE.Mesh(\n    new THREE.IcosahedronGeometry(1, 1),\n    new THREE.MeshNormalMaterial({ flatShading: true }),\n  );\n  scene.add(mesh);\n\n  function frame(t) {\n    mesh.rotation.y = t * 0.0005;\n    renderer.render(scene, camera);\n    requestAnimationFrame(frame);\n  }\n  requestAnimationFrame(frame);\n</script>";
//# sourceMappingURL=threejs.d.ts.map