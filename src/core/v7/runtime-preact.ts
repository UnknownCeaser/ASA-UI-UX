import { hydrate } from "preact";
import type { CompiledPage, Diagnostic } from "./contracts.js";
import {
  createPageVNode,
  renderCompiledPage,
  validateRenderableAssets,
  type RenderableDesignSystem,
  type RenderableV7Asset,
  type RenderedV7Page,
} from "./renderer-preact.js";

export const V7_HYDRATION_PAYLOAD_VERSION = 1 as const;
export const V7_HYDRATION_ROOT_ID = "asa-v7-hydration-root";
export const V7_HYDRATION_PAYLOAD_ID = "asa-v7-hydration-payload";

export interface V7HydrationPayload {
  version: 1;
  page: CompiledPage;
  assets: readonly RenderableV7Asset[];
}

export type HydrateV7Result =
  | { ok: true; root: HTMLElement; diagnostics: [] }
  | { ok: false; diagnostics: Diagnostic[] };

function runtimeDiagnostic(message: string): Diagnostic {
  return { code: "V7_ARTIFACT_INVALID", severity: "error", owner: "renderer", message };
}

export interface V7DotLottieConfig {
  canvas: HTMLCanvasElement;
  src: string;
  autoplay: boolean;
  loop: boolean;
  layout: { fit: "contain" | "cover" | "fill"; align: [number, number] };
  renderConfig: { autoResize: true; freezeOnOffscreen: true };
  stateMachineId?: string;
  stateMachineConfig?: { openUrlPolicy: { requireUserInteraction: true; whitelist: [] } };
}

export interface V7DotLottieInstance {
  addEventListener(type: "load" | "loadError" | "renderError", listener: () => void): void;
  destroy(): void;
  freeze(): void;
  unfreeze(): void;
  play(): void;
  setFrame(frame: number): void;
}

export type V7DotLottieLoader = () => Promise<{
  DotLottie: new (config: V7DotLottieConfig) => V7DotLottieInstance;
}>;

export interface HydrateV7Options {
  /** Injectable only at the engine boundary so browser tests do not fetch provider assets. */
  dotLottieLoader?: V7DotLottieLoader;
}

interface V7DotLottieRecord {
  src: string;
  token: symbol;
  media: MediaQueryList;
  onPreferenceChange: () => void;
  player?: V7DotLottieInstance;
}

const dotLottieRecords = new WeakMap<HTMLElement, V7DotLottieRecord>();
const observedDocuments = new WeakMap<Document, MutationObserver>();

const defaultDotLottieLoader: V7DotLottieLoader = async () => {
  const [runtime, wasm] = await Promise.all([
    import("@lottiefiles/dotlottie-web"),
    import("@lottiefiles/dotlottie-web/dotlottie-player.wasm?url&no-inline"),
  ]);
  // The upstream default is a public CDN. ASA always pins the player to the Vite-emitted,
  // same-origin WASM asset so offline/local rendering and CSP remain deterministic.
  runtime.DotLottie.setWasmUrl(wasm.default);
  return { DotLottie: runtime.DotLottie as unknown as new (config: V7DotLottieConfig) => V7DotLottieInstance };
};

function disposeDotLottieElement(element: HTMLElement): void {
  const record = dotLottieRecords.get(element);
  if (!record) return;
  record.media.removeEventListener("change", record.onPreferenceChange);
  record.player?.destroy();
  dotLottieRecords.delete(element);
  delete element.dataset.asaLottieInstalled;
}

/** Release render loops and media-query listeners for a removed or replaced V7 subtree. */
export function disposeV7DotLottieAnimations(root: ParentNode): void {
  if (root instanceof HTMLElement && root.matches(".asa-v7-lottie")) disposeDotLottieElement(root);
  for (const element of root.querySelectorAll<HTMLElement>(".asa-v7-lottie")) disposeDotLottieElement(element);
}

function observeAnimationRemoval(documentRef: Document): void {
  if (observedDocuments.has(documentRef) || !documentRef.documentElement) return;
  const observer = new MutationObserver((mutations) => {
    for (const mutation of mutations) {
      for (const removed of mutation.removedNodes) {
        if (removed instanceof HTMLElement) disposeV7DotLottieAnimations(removed);
      }
    }
  });
  observer.observe(documentRef.documentElement, { childList: true, subtree: true });
  observedDocuments.set(documentRef, observer);
}

function boundedUnit(value: string | undefined): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.min(1, Math.max(0, parsed)) : 0.5;
}

/** Mount engine-owned dotLottie players over their SSR posters. Document-authored data never enters
 * the player configuration; every attribute was emitted from a validated asset manifest. */
export function installV7DotLottieAnimations(
  root: HTMLElement,
  loader: V7DotLottieLoader = defaultDotLottieLoader,
): void {
  observeAnimationRemoval(root.ownerDocument);
  for (const element of root.querySelectorAll<HTMLElement>(".asa-v7-lottie")) {
    const src = element.dataset.asaLottieSrc;
    const canvas = element.querySelector<HTMLCanvasElement>(".asa-v7-lottie-canvas");
    if (!src || !canvas) continue;
    const current = dotLottieRecords.get(element);
    if (current?.src === src) continue;
    if (current) disposeDotLottieElement(element);

    const media = root.ownerDocument.defaultView?.matchMedia("(prefers-reduced-motion: reduce)");
    if (!media) {
      element.dataset.asaLottieState = "failed";
      continue;
    }
    const record: V7DotLottieRecord = {
      src,
      token: Symbol(src),
      media,
      onPreferenceChange: () => undefined,
    };
    dotLottieRecords.set(element, record);
    element.dataset.asaLottieInstalled = "true";

    const applyMotionPreference = () => {
      if (media.matches) {
        record.player?.freeze();
        record.player?.setFrame(0);
        element.dataset.asaLottieState = "reduced";
      } else if (record.player) {
        record.player.unfreeze();
        if (element.dataset.asaLottieAutoplay === "true") record.player.play();
        element.dataset.asaLottieState = "ready";
      } else {
        mount();
      }
    };
    record.onPreferenceChange = applyMotionPreference;
    media.addEventListener("change", record.onPreferenceChange);

    let mounting = false;
    const mount = () => {
      if (mounting || record.player || media.matches) return;
      mounting = true;
      element.dataset.asaLottieState = "loading";
      const token = record.token;
      void loader().then(({ DotLottie }) => {
        if (dotLottieRecords.get(element)?.token !== token || !element.isConnected) return;
        const fitValue = element.dataset.asaLottieFit;
        const fit = fitValue === "contain" || fitValue === "fill" ? fitValue : "cover";
        const stateMachineId = element.dataset.asaLottieStateMachine;
        const player = new DotLottie({
          canvas,
          src,
          autoplay: element.dataset.asaLottieAutoplay === "true",
          loop: element.dataset.asaLottieLoop === "true",
          layout: { fit, align: [boundedUnit(element.dataset.asaLottieX), boundedUnit(element.dataset.asaLottieY)] },
          renderConfig: { autoResize: true, freezeOnOffscreen: true },
          ...(stateMachineId ? {
            stateMachineId,
            stateMachineConfig: { openUrlPolicy: { requireUserInteraction: true, whitelist: [] } },
          } : {}),
        });
        record.player = player;
        const fail = () => {
          if (dotLottieRecords.get(element)?.token === token) element.dataset.asaLottieState = "failed";
        };
        player.addEventListener("load", applyMotionPreference);
        player.addEventListener("loadError", fail);
        player.addEventListener("renderError", fail);
      }).catch(() => {
        if (dotLottieRecords.get(element)?.token === token) element.dataset.asaLottieState = "failed";
      });
    };
    applyMotionPreference();
  }
}

function installTerminalKeyboardNavigation(root: HTMLElement): void {
  const pageRoot = root.querySelector<HTMLElement>('.asa-v7-page[data-asa-archetype="terminal-interactive"]');
  if (!pageRoot || pageRoot.dataset.asaTerminalKeyboard === "true") return;
  pageRoot.dataset.asaTerminalKeyboard = "true";
  pageRoot.tabIndex = 0;
  const targets = () => [...pageRoot.querySelectorAll<HTMLElement>('a[href],button:not([disabled]),[tabindex]:not([tabindex="-1"])')]
    .filter((element) => element !== pageRoot && !element.hasAttribute("hidden"));
  const select = (index: number) => {
    const available = targets();
    if (available.length === 0) return;
    const normalized = (index + available.length) % available.length;
    for (const candidate of available) candidate.classList.remove("asa-v7-terminal-active");
    available[normalized]!.classList.add("asa-v7-terminal-active");
    available[normalized]!.focus();
  };
  pageRoot.addEventListener("keydown", (event) => {
    const active = event.target;
    if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement || active instanceof HTMLSelectElement) return;
    const available = targets();
    const current = available.findIndex((candidate) => candidate === root.ownerDocument.activeElement);
    if (event.key === "j" || event.key === "ArrowDown") {
      event.preventDefault();
      select(current + 1);
    } else if (event.key === "k" || event.key === "ArrowUp") {
      event.preventDefault();
      select(current <= 0 ? available.length - 1 : current - 1);
    } else if (event.key === "Enter" && root.ownerDocument.activeElement instanceof HTMLElement && root.ownerDocument.activeElement.classList.contains("asa-v7-terminal-active")) {
      root.ownerDocument.activeElement.click();
    }
  });
}

function hashSceneSeed(seed: string): number {
  let value = 0x811c9dc5;
  for (let index = 0; index < seed.length; index += 1) {
    value ^= seed.charCodeAt(index);
    value = Math.imul(value, 0x01000193);
  }
  return value >>> 0;
}

function sceneRandom(initial: number): () => number {
  let value = initial || 0x6d2b79f5;
  return () => {
    value += 0x6d2b79f5;
    let result = value;
    result = Math.imul(result ^ (result >>> 15), result | 1);
    result ^= result + Math.imul(result ^ (result >>> 7), result | 61);
    return ((result ^ (result >>> 14)) >>> 0) / 4294967296;
  };
}

function drawSceneField(canvas: HTMLCanvasElement, seed: string, variant: string): boolean {
  const context = canvas.getContext("2d");
  if (!context) return false;
  const width = canvas.width;
  const height = canvas.height;
  const random = sceneRandom(hashSceneSeed(`${seed}:${variant}`));
  const dark = ["museum-void", "arcade-neon", "atmospheric-cinematic", "shader-field", "particle-swarm", "depth-planes", "liquid-chrome"].includes(variant);
  context.clearRect(0, 0, width, height);
  context.fillStyle = dark ? "#03040a" : "#f1ead8";
  context.fillRect(0, 0, width, height);
  context.lineCap = "round";
  context.lineJoin = "round";

  if (variant === "plotter-field") {
    context.strokeStyle = "#171612";
    context.lineWidth = 1.3;
    for (let line = 0; line < 34; line += 1) {
      context.beginPath();
      for (let step = 0; step < 54; step += 1) {
        const x = 42 + step * 16.2;
        const y = 70 + line * 13 + Math.sin(step * 0.27 + line * 0.42) * (10 + random() * 24);
        step === 0 ? context.moveTo(x, y) : context.lineTo(x, y);
      }
      context.stroke();
    }
    context.strokeStyle = "#e3422f";
    context.lineWidth = 5;
    context.strokeRect(744, 86, 108, 108);
  } else if (variant === "data-field" || variant === "wireframe-schematic") {
    context.strokeStyle = variant === "data-field" ? "#171612" : "#62f5ff";
    context.fillStyle = context.strokeStyle;
    context.lineWidth = 1;
    for (let column = 0; column < 13; column += 1) {
      const x = 50 + column * 70;
      context.beginPath(); context.moveTo(x, 48); context.lineTo(x, 590); context.stroke();
    }
    for (let row = 0; row < 8; row += 1) {
      const y = 48 + row * 77;
      context.beginPath(); context.moveTo(50, y); context.lineTo(890, y); context.stroke();
    }
    for (let index = 0; index < 22; index += 1) {
      const x = 70 + random() * 790;
      const y = 70 + random() * 490;
      const size = 6 + random() * 44;
      context.strokeRect(x, y, size * 1.7, size);
    }
  } else if (variant === "particle-swarm") {
    context.fillStyle = "#f1ead8";
    context.strokeStyle = "rgba(98,245,255,.32)";
    const points = Array.from({ length: 86 }, () => ({ x: 70 + random() * 790, y: 70 + random() * 490 }));
    for (let index = 1; index < points.length; index += 1) {
      const point = points[index]!;
      const previous = points[Math.max(0, index - 1)]!;
      if (point.x > 560 && point.y < 330) continue;
      context.beginPath(); context.moveTo(previous.x, previous.y); context.lineTo(point.x, point.y); context.stroke();
      context.beginPath(); context.arc(point.x, point.y, 1.5 + random() * 3, 0, Math.PI * 2); context.fill();
    }
  } else if (variant === "shader-field") {
    const gradient = context.createRadialGradient(250, 180, 20, 470, 330, 560);
    gradient.addColorStop(0, "#ff6a26"); gradient.addColorStop(.38, "#ca1dff"); gradient.addColorStop(.72, "#1e35d8"); gradient.addColorStop(1, "#03040a");
    context.fillStyle = gradient; context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = "screen";
    for (let index = 0; index < 12; index += 1) {
      context.strokeStyle = `rgba(98,245,255,${.14 + random() * .28})`;
      context.lineWidth = 2 + random() * 8;
      context.beginPath(); context.arc(480, 320, 70 + index * 28, random() * 2, Math.PI * (1.1 + random())); context.stroke();
    }
    context.globalCompositeOperation = "source-over";
  } else if (variant === "liquid-chrome") {
    const backdrop = context.createLinearGradient(0, 0, 0, height);
    backdrop.addColorStop(0, "#05060d"); backdrop.addColorStop(1, "#101528");
    context.fillStyle = backdrop; context.fillRect(0, 0, width, height);
    context.globalCompositeOperation = "lighter";
    for (let index = 0; index < 9; index += 1) {
      const x = 90 + random() * (width - 180);
      const y = 110 + random() * (height - 220);
      const radius = 46 + random() * 130;
      const blob = context.createRadialGradient(x - radius * .3, y - radius * .35, radius * .08, x, y, radius);
      blob.addColorStop(0, "rgba(240,248,255,.92)");
      blob.addColorStop(.34, "rgba(148,170,214,.55)");
      blob.addColorStop(.7, "rgba(64,88,150,.28)");
      blob.addColorStop(1, "rgba(5,6,13,0)");
      context.fillStyle = blob;
      context.beginPath(); context.arc(x, y, radius, 0, Math.PI * 2); context.fill();
    }
    context.globalCompositeOperation = "source-over";
    context.strokeStyle = "rgba(240,248,255,.6)";
    for (let index = 0; index < 5; index += 1) {
      context.lineWidth = 1 + random() * 2.5;
      const cx = 140 + random() * (width - 280);
      const cy = 150 + random() * (height - 300);
      context.beginPath(); context.arc(cx, cy, 24 + random() * 60, Math.PI * (1.05 + random() * .3), Math.PI * (1.6 + random() * .3)); context.stroke();
    }
  } else if (variant === "depth-planes") {
    const fog = context.createLinearGradient(0, 0, 0, height);
    fog.addColorStop(0, "#03040a"); fog.addColorStop(.62, "#0a1124"); fog.addColorStop(1, "#03040a");
    context.fillStyle = fog; context.fillRect(0, 0, width, height);
    const vpX = width / 2;
    const vpY = height * .42;
    for (let index = 0; index < 11; index += 1) {
      const x = index * (width / 10);
      context.strokeStyle = `rgba(98,245,255,${.04 + Math.abs(index - 5) * .016})`;
      context.lineWidth = .8;
      context.beginPath(); context.moveTo(x, height); context.lineTo(vpX, vpY); context.stroke();
    }
    for (let index = 0; index < 9; index += 1) {
      const towardHorizon = (index / 8) ** 2.1;
      const y = height - towardHorizon * (height - vpY - 24);
      context.strokeStyle = `rgba(98,245,255,${.05 + (1 - towardHorizon) * .2})`;
      context.lineWidth = .7 + (1 - towardHorizon) * 1.5;
      context.beginPath(); context.moveTo(0, y); context.lineTo(width, y); context.stroke();
    }
    for (let index = 6; index >= 0; index -= 1) {
      const depth = index / 6;
      const scale = 1 / (1 + depth * 2.3);
      const halfWidth = width * .47 * scale;
      const top = vpY - (vpY - height * .08) * scale;
      const bottom = vpY + (height - vpY - height * .05) * scale;
      context.strokeStyle = `rgba(98,245,255,${.14 + (1 - depth) * .5})`;
      context.lineWidth = .9 + (1 - depth) * 2.6;
      context.strokeRect(vpX - halfWidth, top, halfWidth * 2, bottom - top);
    }
    for (let index = 0; index < 8; index += 1) {
      const depth = random();
      const scale = 1 / (1 + depth * 2.3);
      const size = (26 + random() * 64) * scale;
      const x = vpX + (random() - .5) * width * .82 * scale;
      const y = vpY + (random() * .9 - .25) * (height - vpY) * scale;
      const shear = (vpX - x) * .08;
      context.fillStyle = `rgba(98,245,255,${.05 + (1 - depth) * .16})`;
      context.strokeStyle = `rgba(240,248,255,${.22 + (1 - depth) * .5})`;
      context.lineWidth = .8 + (1 - depth) * 1.6;
      context.beginPath();
      context.moveTo(x - size / 2 + shear, y - size * .31);
      context.lineTo(x + size / 2 + shear, y - size * .31);
      context.lineTo(x + size / 2, y + size * .31);
      context.lineTo(x - size / 2, y + size * .31);
      context.closePath();
      context.fill();
      context.stroke();
    }
  } else {
    const horizon = variant === "arcade-neon" ? 330 : 390;
    const accent = variant === "atmospheric-cinematic" ? "#f09a67" : "#62f5ff";
    const fog = context.createLinearGradient(0, 0, 0, height);
    fog.addColorStop(0, "#03040a"); fog.addColorStop(.65, variant === "atmospheric-cinematic" ? "#29223b" : "#081228"); fog.addColorStop(1, "#03040a");
    context.fillStyle = fog; context.fillRect(0, 0, width, height);
    context.strokeStyle = accent;
    context.lineWidth = variant === "arcade-neon" ? 3 : 1.5;
    for (let index = 0; index < 12; index += 1) {
      const x = index * (width / 11);
      context.beginPath(); context.moveTo(width / 2, horizon); context.lineTo(x, height); context.stroke();
    }
    for (let index = 0; index < 9; index += 1) {
      const y = horizon + ((index / 8) ** 1.7) * (height - horizon);
      context.beginPath(); context.moveTo(0, y); context.lineTo(width, y); context.stroke();
    }
    for (let index = 0; index < (variant === "museum-void" ? 4 : 9); index += 1) {
      const x = 90 + random() * 760;
      const y = 90 + random() * 260;
      const size = 16 + random() * 64;
      context.strokeRect(x, y, size, size * (1.2 + random()));
    }
  }
  return true;
}

function installDeterministicSceneFields(root: HTMLElement): void {
  for (const field of root.querySelectorAll<HTMLElement>(".asa-v7-scenefield[data-asa-scene-seed]")) {
    if (field.dataset.asaSceneInstalled === "true") continue;
    const canvas = field.querySelector<HTMLCanvasElement>(".asa-v7-scene-canvas");
    const button = field.querySelector<HTMLButtonElement>("[data-asa-scene-regenerate]");
    const status = field.querySelector<HTMLElement>(".asa-v7-scene-status");
    if (!canvas || !button) continue;
    field.dataset.asaSceneInstalled = "true";
    const variant = field.dataset.asaSceneVariant ?? "museum-void";
    let generation = 0;
    const paint = () => {
      const base = field.dataset.asaSceneSeed ?? "ASA-00000000";
      const seed = generation === 0 ? base : `${base}-${String(generation).padStart(2, "0")}`;
      if (drawSceneField(canvas, seed, variant)) field.dataset.asaSceneReady = "true";
      // Provenance stays inspectable but never becomes visible copy; the button keeps its stable label.
      field.dataset.asaSceneGeneration = String(generation);
      field.dataset.asaSceneRenderedSeed = seed;
      if (status) status.textContent = generation === 0 ? "Scene ready." : `Scene variation ${generation + 1}.`;
    };
    paint();
    button.addEventListener("click", () => { generation += 1; paint(); });
    if (variant === "depth-planes" && typeof window.matchMedia === "function" &&
        !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const visual = field.querySelector<HTMLElement>(".asa-v7-scene-visual");
      if (visual) {
        visual.addEventListener("pointermove", (event) => {
          const bounds = visual.getBoundingClientRect();
          const tiltX = ((event.clientX - bounds.left) / Math.max(1, bounds.width) - .5) * 7;
          const tiltY = (.5 - (event.clientY - bounds.top) / Math.max(1, bounds.height)) * 5;
          field.style.setProperty("--asa-scene-tilt-x", `${tiltX.toFixed(2)}deg`);
          field.style.setProperty("--asa-scene-tilt-y", `${tiltY.toFixed(2)}deg`);
        }, { passive: true });
        visual.addEventListener("pointerleave", () => {
          field.style.setProperty("--asa-scene-tilt-x", "0deg");
          field.style.setProperty("--asa-scene-tilt-y", "0deg");
        }, { passive: true });
      }
    }
  }
}

function installFlowFields(root: HTMLElement): void {
  for (const field of root.querySelectorAll<HTMLElement>(".asa-v7-flowfield")) {
    if (field.dataset.asaFlowInstalled === "true") continue;
    const button = field.querySelector<HTMLButtonElement>("[data-asa-flow-toggle]");
    const status = field.querySelector<HTMLElement>(".asa-v7-flow-status");
    if (!button) continue;
    field.dataset.asaFlowInstalled = "true";
    button.addEventListener("click", () => {
      const settled = field.dataset.asaFlowState === "settled";
      field.dataset.asaFlowState = settled ? "released" : "settled";
      button.textContent = settled ? "Settle contour" : "Release contour";
      if (status) status.textContent = settled
        ? "Contour released; passage remains in reading order."
        : "Contour settled; passage remains in reading order.";
    });
  }
}

function installSignalFrames(root: HTMLElement): void {
  for (const frame of root.querySelectorAll<HTMLElement>(".asa-v7-signalframe")) {
    if (frame.dataset.asaSignalInstalled === "true") continue;
    const button = frame.querySelector<HTMLButtonElement>("[data-asa-signal-reset]");
    const status = frame.querySelector<HTMLElement>(".asa-v7-signal-status");
    if (!button) continue;
    frame.dataset.asaSignalInstalled = "true";
    let pulse = 0;
    button.addEventListener("click", () => {
      pulse += 1;
      frame.dataset.asaSignalState = pulse % 2 ? "fractured" : "stable";
      if (status) status.textContent = pulse % 2
        ? `Signal ${frame.dataset.asaSignalId ?? "local"} reseated with one bounded fracture.`
        : `Signal ${frame.dataset.asaSignalId ?? "local"} stable; message intact.`;
    });
  }
}

function installDioramaStages(root: HTMLElement): void {
  for (const stage of root.querySelectorAll<HTMLElement>(".asa-v7-dioramastage")) {
    if (stage.dataset.asaDioramaInstalled === "true") continue;
    const button = stage.querySelector<HTMLButtonElement>("[data-asa-diorama-tap]");
    const status = stage.querySelector<HTMLElement>(".asa-v7-diorama-status");
    if (!button) continue;
    stage.dataset.asaDioramaInstalled = "true";
    button.addEventListener("click", () => {
      const startled = stage.dataset.asaDioramaState === "startled";
      stage.dataset.asaDioramaState = startled ? "calm" : "startled";
      button.textContent = startled ? "Tap the glass" : "Let it settle";
      if (status) status.textContent = startled
        ? "Habitat calm; specimen visible."
        : `Habitat ${stage.dataset.asaHabitatId ?? "local"} stirred; specimen moved within the glass.`;
    });
  }
}

function installInstrumentPanels(root: HTMLElement): void {
  for (const panel of root.querySelectorAll<HTMLElement>(".asa-v7-instrumentpanel")) {
    if (panel.dataset.asaInstrumentInstalled === "true") continue;
    const button = panel.querySelector<HTMLButtonElement>("[data-asa-instrument-toggle]");
    const status = panel.querySelector<HTMLElement>(".asa-v7-instrument-status");
    if (!button) continue;
    panel.dataset.asaInstrumentInstalled = "true";
    button.addEventListener("click", () => {
      const engaged = panel.dataset.asaInstrumentState === "engaged";
      panel.dataset.asaInstrumentState = engaged ? "nominal" : "engaged";
      button.textContent = engaged ? "Engage governor" : "Disengage governor";
      if (status) status.textContent = engaged
        ? "Instrument panel nominal."
        : `Instrument system ${panel.dataset.asaSystemId ?? "local"} engaged; gauges remain readable.`;
    });
  }
}

export function createV7HydrationPayload(
  page: CompiledPage,
  assets: readonly RenderableV7Asset[] = [],
): V7HydrationPayload {
  return { version: V7_HYDRATION_PAYLOAD_VERSION, page, assets: [...assets] };
}

/** JSON safe inside a non-executable application/json script element. */
export function serializeV7HydrationPayload(payload: V7HydrationPayload): string {
  return JSON.stringify(payload)
    .replaceAll("<", "\\u003c")
    .replaceAll("\u2028", "\\u2028")
    .replaceAll("\u2029", "\\u2029");
}

export function hydrateCompiledV7Page(
  root: HTMLElement,
  payload: V7HydrationPayload,
  options: HydrateV7Options = {},
): HydrateV7Result {
  if (payload.version !== V7_HYDRATION_PAYLOAD_VERSION) {
    return { ok: false, diagnostics: [runtimeDiagnostic(`Unsupported v7 hydration payload version ${String(payload.version)}.`)] };
  }
  const diagnostics = validateRenderableAssets(payload.page, payload.assets);
  if (diagnostics.length > 0) return { ok: false, diagnostics };
  hydrate(createPageVNode(payload.page, payload.assets), root);
  root.dataset.asaHydrated = "true";
  installTerminalKeyboardNavigation(root);
  installDeterministicSceneFields(root);
  installFlowFields(root);
  installSignalFrames(root);
  installDioramaStages(root);
  installInstrumentPanels(root);
  installV7DotLottieAnimations(root, options.dotLottieLoader);
  return { ok: true, root, diagnostics: [] };
}

export function readV7HydrationPayload(element: HTMLScriptElement): V7HydrationPayload | undefined {
  try {
    const parsed = JSON.parse(element.textContent ?? "") as Partial<V7HydrationPayload>;
    if (parsed.version !== 1 || !parsed.page || typeof parsed.page !== "object" || !Array.isArray(parsed.assets)) return undefined;
    return parsed as V7HydrationPayload;
  } catch {
    return undefined;
  }
}

/** Browser entrypoint for a rendered shell. It never evaluates document-authored strings as code. */
export function hydrateV7PageFromDocument(documentRef: Document = document, options: HydrateV7Options = {}): HydrateV7Result {
  const root = documentRef.getElementById(V7_HYDRATION_ROOT_ID);
  const payloadElement = documentRef.getElementById(V7_HYDRATION_PAYLOAD_ID);
  if (!(root instanceof HTMLElement) || !(payloadElement instanceof HTMLScriptElement)) {
    return { ok: false, diagnostics: [runtimeDiagnostic("The v7 hydration root or payload is missing.")] };
  }
  const payload = readV7HydrationPayload(payloadElement);
  if (!payload) return { ok: false, diagnostics: [runtimeDiagnostic("The v7 hydration payload is malformed.")] };
  return hydrateCompiledV7Page(root, payload, options);
}

export interface HydratableV7Page extends RenderedV7Page {
  payload: V7HydrationPayload;
}

/**
 * Produce an SSR shell whose data and runtime references are engine-owned. `runtimeSrc` must be a
 * same-origin absolute path; PageDocument authors never control it.
 */
export function renderHydratableV7Page(
  page: CompiledPage,
  ds: RenderableDesignSystem,
  assets: readonly RenderableV7Asset[] = [],
  runtimeSrc?: string,
): HydratableV7Page {
  if (runtimeSrc && (!runtimeSrc.startsWith("/") || runtimeSrc.startsWith("//"))) {
    throw new Error("The v7 hydration runtime must use a same-origin absolute path.");
  }
  const rendered = renderCompiledPage(page, ds, assets);
  const payload = createV7HydrationPayload(page, assets);
  const body = `<div id="${V7_HYDRATION_ROOT_ID}">${rendered.body}</div>` +
    `<script id="${V7_HYDRATION_PAYLOAD_ID}" type="application/json">${serializeV7HydrationPayload(payload)}</script>` +
    (runtimeSrc ? `<script type="module" src="${runtimeSrc}"></script>` : "");
  return {
    ...rendered,
    body,
    html: rendered.html.replace(/<body>[\s\S]*<\/body>/, `<body>${body}</body>`),
    payload,
  };
}
