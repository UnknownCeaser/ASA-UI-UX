/**
 * DesignFeedPanel — VS Code Webview Panel (ASA v4)
 *
 * The panel runs in three modes, gated by a `phase` state:
 *   - null         → library view: saved designs / boards / empty state
 *   - "picker"     → active generation: vibe cards with archetype badges
 *   - "refinement" → a vibe has been selected; full-screen iframe preview +
 *                    hook points for Phase H's embedded OpenPencil canvas
 *
 * SSE events drive phase transitions, not the user. Entering/exiting happens on:
 *   - job_start              → phase = "picker"
 *   - archetypes_selected    → populate picker slots with archetype metadata
 *   - vibe_start / _complete → swap skeleton for live preview
 *   - click a completed card → phase = "refinement"
 *   - back button            → phase = null
 */

import * as vscode from "vscode";
import * as path from "path";
import { getServerUrl } from "./extension";

// ─── Panel singleton ──────────────────────────────────────────────────────────

export class DesignFeedPanel {
  static current: DesignFeedPanel | undefined;

  private readonly _panel: vscode.WebviewPanel;
  private readonly _context: vscode.ExtensionContext;
  private _disposables: vscode.Disposable[] = [];

  static getOrCreate(context: vscode.ExtensionContext): DesignFeedPanel {
    if (DesignFeedPanel.current) {
      DesignFeedPanel.current._panel.reveal(vscode.ViewColumn.One);
      return DesignFeedPanel.current;
    }
    return new DesignFeedPanel(context);
  }

  private constructor(context: vscode.ExtensionContext) {
    this._context = context;

    this._panel = vscode.window.createWebviewPanel(
      "asaDesignFeed",
      "ASA Design Feed",
      vscode.ViewColumn.One,
      {
        enableScripts: true,
        retainContextWhenHidden: true,
        localResourceRoots: [
          vscode.Uri.file(path.join(context.extensionPath, "..", "..", "output", "designs")),
          vscode.Uri.file(path.join(context.extensionPath, "..", "..", "ide", "vscode-extension", "media")),
        ],
      }
    );

    this._panel.webview.html = this._buildWebviewHtml();

    this._panel.webview.onDidReceiveMessage(
      (msg: WebviewMessage) => this._handleMessage(msg),
      undefined,
      this._disposables
    );

    this._panel.onDidDispose(
      () => this._dispose(),
      undefined,
      this._disposables
    );

    DesignFeedPanel.current = this;
  }

  // ─── Public methods called by extension commands ────────────────────────────

  startGeneration(prompt: string, variantCount?: number): void {
    this._panel.reveal(vscode.ViewColumn.One);
    this._panel.webview.postMessage({
      type: "start_generation",
      prompt,
      variantCount: variantCount ?? vscode.workspace.getConfiguration("asa").get<number>("defaultVariantCount") ?? 4,
      serverUrl: getServerUrl(),
    });
  }

  refreshBoards(): void {
    this._panel.webview.postMessage({ type: "refresh_boards", serverUrl: getServerUrl() });
  }

  activateStyleDropMode(): void {
    this._panel.webview.postMessage({ type: "activate_style_drop" });
  }

  exportSelectedReact(): void {
    this._panel.webview.postMessage({ type: "export_react" });
  }

  openSelectedInOpenPencil(): void {
    this._panel.webview.postMessage({ type: "open_openpencil", serverUrl: getServerUrl() });
  }

  // ─── Message handler (webview → extension) ─────────────────────────────────

  private _handleMessage(msg: WebviewMessage): void {
    switch (msg.type) {
      case "open_external":
        if (msg.url) vscode.env.openExternal(vscode.Uri.parse(msg.url));
        break;

      case "show_info":
        if (msg.text) vscode.window.showInformationMessage(msg.text);
        break;

      case "show_error":
        if (msg.text) vscode.window.showErrorMessage(msg.text);
        break;

      case "copy_code":
        if (msg.code) {
          void vscode.env.clipboard.writeText(msg.code).then(() =>
            vscode.window.showInformationMessage("React component copied to clipboard.")
          );
        }
        break;

      case "ready":
        this._panel.webview.postMessage({ type: "init", serverUrl: getServerUrl() });
        break;
    }
  }

  private _dispose(): void {
    DesignFeedPanel.current = undefined;
    this._panel.dispose();
    for (const d of this._disposables) d.dispose();
    this._disposables = [];
  }

  // ─── Webview HTML ──────────────────────────────────────────────────────────

  private _buildWebviewHtml(): string {
    const nonce = generateNonce();
    const serverUrl = getServerUrl();

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <meta http-equiv="Content-Security-Policy"
    content="default-src 'none';
             script-src 'nonce-${nonce}' https://cdn.tailwindcss.com;
             style-src 'unsafe-inline' https://fonts.googleapis.com https://cdn.tailwindcss.com;
             font-src https://fonts.gstatic.com;
             connect-src http://localhost:*;
             frame-src http://localhost:* vscode-resource:;
             img-src https: data: vscode-resource:;" />
  <title>ASA Design Feed</title>
  <script src="https://cdn.tailwindcss.com" nonce="${nonce}"></script>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; background: #0f0f10; color: #e2e8f0; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif; }
    iframe { border: none; width: 100%; height: 100%; }
    .card { transition: transform 0.15s, box-shadow 0.15s, border-color 0.15s; }
    .card:hover { transform: translateY(-2px); box-shadow: 0 8px 32px rgba(0,0,0,0.4); border-color: rgba(255,255,255,0.2); }
    .spinner { animation: spin 1s linear infinite; }
    @keyframes spin { to { transform: rotate(360deg); } }
    .pulse { animation: pulse 1.5s ease-in-out infinite; }
    @keyframes pulse { 0%,100% { opacity: 1; } 50% { opacity: 0.4; } }
    /* Archetype badge — sits over the preview, never blocks scaled iframe input (pointer-events:none on iframe anyway). */
    .archetype-badge {
      position: absolute; top: 8px; left: 8px;
      background: rgba(0,0,0,0.75); color: #fff;
      font-size: 10px; font-weight: 600; letter-spacing: 0.02em;
      padding: 3px 8px; border-radius: 4px;
      border: 1px solid rgba(255,255,255,0.12);
      backdrop-filter: blur(6px);
      pointer-events: none;
      z-index: 2;
    }
    /* Fit-reasoning tooltip — sits in card footer but expands on hover. */
    .fit-reasoning {
      display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
      overflow: hidden; text-overflow: ellipsis;
      transition: -webkit-line-clamp 0.2s;
    }
    .card:hover .fit-reasoning { -webkit-line-clamp: 6; }
    /* Hide the library grid when in picker/refinement phase; shown again on back. */
    body[data-phase="picker"] #libraryHeader,
    body[data-phase="refinement"] #libraryHeader,
    body[data-phase="picker"] #boardsSidebar,
    body[data-phase="refinement"] #boardsSidebar { display: none !important; }
    /* Refinement view takes the entire panel; picker/library share the grid. */
    body[data-phase="refinement"] #designGrid { display: none; }
    body[data-phase="refinement"] #refinementView { display: flex; }
    /* Canvas mode toggle: highlight the active button. */
    .canvas-mode-btn.active { background: rgba(255,255,255,0.12); color: #fff; }
    /* OpenPencil status dot colors. */
    .op-status-connected { background: #22c55e !important; }
    .op-status-no-app { background: #f59e0b !important; }
    .op-status-unreachable { background: #ef4444 !important; }
    /* Chat turn bubbles. */
    .chat-turn { padding: 8px 12px; border-radius: 8px; line-height: 1.4; }
    .chat-turn.user { background: rgba(59,130,246,0.15); color: #dbeafe; align-self: flex-end; max-width: 90%; }
    .chat-turn.assistant { background: rgba(255,255,255,0.05); color: #e2e8f0; max-width: 95%; }
    .chat-turn.assistant.pending { color: #94a3b8; font-style: italic; }
    .chat-turn.assistant.error { background: rgba(239,68,68,0.1); color: #fca5a5; }
  </style>
</head>
<body data-phase="">

<!-- ═══ HEADER ═══════════════════════════════════════════════════════════════ -->
<div id="libraryHeader" class="flex items-center gap-3 px-4 py-3 border-b border-white/10 bg-black/40 sticky top-0 z-50">
  <span class="font-bold text-white tracking-tight">ASA</span>
  <input
    id="promptInput"
    type="text"
    placeholder='e.g. "lunar almanac, brutalist, no grid"'
    class="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-1.5 text-sm text-white placeholder-white/30 focus:outline-none focus:border-blue-500 focus:bg-white/8"
  />
  <select id="variantSelect" class="bg-white/5 border border-white/10 rounded-lg px-2 py-1.5 text-sm text-white">
    <option value="2">2 vibes</option>
    <option value="4" selected>4 vibes</option>
    <option value="6">6 vibes</option>
    <option value="8">8 vibes</option>
  </select>
  <button id="generateBtn" class="bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium px-4 py-1.5 rounded-lg transition-colors">Generate</button>
  <button id="toggleBoardsBtn" class="text-white/50 hover:text-white text-sm px-2 py-1.5 rounded transition-colors" title="Boards">⊞</button>
</div>

<!-- ═══ PICKER HEADER (shown only in picker phase) ═══════════════════════════ -->
<div id="pickerHeader" class="hidden items-center gap-3 px-4 py-3 border-b border-white/10 bg-black/60 sticky top-0 z-50">
  <button id="cancelGenerationBtn" class="text-white/60 hover:text-white text-sm px-2 py-1.5 rounded transition-colors" title="Cancel">←</button>
  <span class="text-white/80 text-sm font-medium truncate">Pick a vibe</span>
  <span id="pickerPromptLabel" class="text-white/40 text-sm truncate"></span>
  <div class="ml-auto flex items-center gap-2">
    <div id="pickerSpinner" class="hidden w-3 h-3 rounded-full border-2 border-blue-400 border-t-transparent spinner"></div>
    <span id="pickerStatusText" class="text-xs text-white/50"></span>
  </div>
</div>

<!-- ═══ STATUS BAR ═══════════════════════════════════════════════════════════ -->
<div id="statusBar" class="hidden px-4 py-2 text-xs text-white/50 border-b border-white/5 flex items-center gap-2">
  <div class="w-3 h-3 rounded-full border-2 border-blue-400 border-t-transparent spinner"></div>
  <span id="statusText">Generating...</span>
</div>

<!-- ═══ DESIGN / VIBE GRID ═══════════════════════════════════════════════════ -->
<!-- The same grid container renders both library cards (null phase) and vibe cards (picker). -->
<div id="designGrid" class="grid gap-4 p-4" style="grid-template-columns: repeat(auto-fill, minmax(600px, 1fr));">
  <div id="emptyState" class="col-span-full flex flex-col items-center justify-center py-24 text-white/20">
    <div class="text-5xl mb-4">◈</div>
    <div class="text-sm">Enter a prompt above to generate vibes</div>
  </div>
</div>

<!-- ═══ REFINEMENT VIEW — embedded OpenPencil canvas + AI chat (Phase H) ═════
     Left pane shows one of two iframes (preview / OpenPencil PWA) toggled by
     #canvasMode.  The PWA iframe is only mounted when OpenPencil's app is
     connected; otherwise we fall back to the HTML preview so the user is never
     blocked. Phase I drops a real agent loop behind the chat input. -->
<div id="refinementView" class="hidden flex-col fixed inset-0 bg-[#0f0f10] z-40" style="display:none">
  <div class="flex items-center gap-3 px-4 py-3 border-b border-white/10 bg-black/60">
    <button id="backToPickerBtn" class="text-white/60 hover:text-white text-sm px-2 py-1.5 rounded transition-colors" title="Back to picker">←</button>
    <span id="refinementArchetypeLabel" class="text-white/80 text-sm font-medium"></span>
    <span id="refinementPromptLabel" class="text-white/40 text-sm truncate"></span>
    <!-- Canvas mode toggle — Preview (raw HTML) | OpenPencil (live editor) -->
    <div class="flex items-center gap-1 ml-3 border border-white/10 rounded-md p-0.5">
      <button id="canvasModePreviewBtn" data-mode="preview" class="canvas-mode-btn text-xs text-white/60 hover:text-white px-2 py-1 rounded transition-colors" title="HTML preview">Preview</button>
      <button id="canvasModeOpenPencilBtn" data-mode="openpencil" class="canvas-mode-btn text-xs text-white/60 hover:text-white px-2 py-1 rounded transition-colors" title="OpenPencil canvas">OpenPencil</button>
    </div>
    <span id="openpencilStatusDot" class="w-1.5 h-1.5 rounded-full bg-white/20" title="OpenPencil status"></span>
    <div class="ml-auto flex gap-2">
      <button id="pushToCanvasBtn" class="text-xs text-white/60 hover:text-white px-2 py-1.5 rounded border border-white/10 hover:border-white/30 transition-colors hidden" title="Re-render this vibe into OpenPencil's active document">Push to canvas</button>
      <button id="switchArchetypeBtn" class="text-xs text-white/60 hover:text-white px-2 py-1.5 rounded border border-white/10 hover:border-white/30 transition-colors">Switch archetype</button>
      <button id="openInOpenPencilBtn" class="text-xs bg-blue-600 hover:bg-blue-500 text-white px-3 py-1.5 rounded transition-colors">Open in OpenPencil</button>
    </div>
  </div>
  <div class="flex-1 flex">
    <!-- Left pane: one of two iframes is visible at a time, controlled by canvasMode. -->
    <div id="refinementCanvas" class="flex-1 bg-black/40 relative">
      <iframe id="refinementIframe" sandbox="allow-same-origin allow-scripts" title="Refinement preview"></iframe>
      <iframe id="openpencilIframe" sandbox="allow-same-origin allow-scripts allow-forms allow-popups" title="OpenPencil canvas" class="hidden absolute inset-0 w-full h-full"></iframe>
      <!-- Banner shown when OpenPencil is unavailable; clickable retry. -->
      <div id="openpencilOfflineBanner" class="hidden absolute bottom-3 left-3 right-3 px-3 py-2 bg-amber-500/10 border border-amber-500/30 rounded-md text-amber-200 text-xs flex items-center gap-2">
        <span class="flex-1" id="openpencilOfflineMsg">OpenPencil not detected — start it with <code class="font-mono text-amber-100">bun packages/cli/src/index.ts mcp</code> for live editing.</span>
        <button id="openpencilRetryBtn" class="text-amber-200 hover:text-amber-50 underline text-xs">Retry</button>
      </div>
    </div>
    <!-- Right pane: chat. Posts to /refine/:designId; Phase I provides the agent. -->
    <div id="refinementChat" class="w-[380px] border-l border-white/10 bg-black/60 flex flex-col">
      <div class="px-4 py-3 border-b border-white/10 text-white/60 text-xs font-semibold tracking-wide uppercase flex items-center justify-between">
        <span>Refinement chat</span>
        <span id="refinementPhaseBadge" class="text-white/30 normal-case tracking-normal text-[10px] font-normal">Phase I scaffold</span>
      </div>
      <div id="refinementHistory" class="flex-1 overflow-y-auto p-4 space-y-3 text-sm">
        <div class="text-white/30 text-xs leading-relaxed">
          Type intents like <span class="text-white/50">"swap accent to red"</span> or <span class="text-white/50">"move hero left"</span>. They'll route through OpenPencil's MCP tools once Phase I's agent is wired up.
        </div>
      </div>
      <form id="refinementForm" class="p-3 border-t border-white/10 flex gap-2">
        <input
          id="refinementInput"
          type="text"
          placeholder="Describe a change…"
          class="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-white/30 focus:outline-none focus:border-blue-500"
          autocomplete="off"
        />
        <button type="submit" id="refinementSendBtn" class="bg-blue-600 hover:bg-blue-500 text-white text-sm font-medium px-3 py-2 rounded-lg transition-colors disabled:opacity-50">Send</button>
      </form>
    </div>
  </div>
</div>

<!-- ═══ BOARDS SIDEBAR ═══════════════════════════════════════════════════════ -->
<div id="boardsSidebar" class="hidden fixed right-0 top-0 h-full w-64 bg-black/90 border-l border-white/10 p-4 z-40 overflow-y-auto">
  <div class="flex items-center justify-between mb-4">
    <span class="font-semibold text-sm">Boards</span>
    <button id="closeBoardsBtn" class="text-white/40 hover:text-white">✕</button>
  </div>
  <div id="boardsList" class="space-y-1 text-sm"></div>
</div>

<script nonce="${nonce}">
// ─── State ──────────────────────────────────────────────────────────────────
const vscode = acquireVsCodeApi();
let serverUrl = '${serverUrl}';
let activeJobId = null;
let eventSource = null;
let selectedDesignId = null;
let styleDropMode = false;
let designs = [];

// v4: phase state machine + vibe-picker state
let phase = null;                // null | 'picker' | 'refinement'
let currentPrompt = '';
let activeSelections = [];       // ArchetypeScore[] from archetypes_selected event
let activeVibes = new Map();     // vibeIndex -> { vibeId, archetypeId, archetypeName, filepath, fitReasoning }
let selectedVibe = null;         // the vibe entered into refinement phase

// Phase H: OpenPencil embedded-canvas state
let openpencilEnabled = false;   // OPENPENCIL_ENABLED — server-config flag
let openpencilPwaUrl = '';       // OPENPENCIL_PWA_URL from /health
let openpencilStatus = 'unknown'; // 'unknown'|'connected'|'no_app'|'unreachable'
let canvasMode = 'preview';      // 'preview' (HTML iframe) | 'openpencil' (PWA iframe)
let currentDocRef = null;        // node id returned by /openpencil/create-doc
let refinementBusy = false;      // suppress duplicate /refine submissions

// ─── Desktop preview scaling ──────────────────────────────────────────────────
const DESKTOP_WIDTH = 1440;
const DESKTOP_HEIGHT = 960;

function scaleAllPreviews() {
  document.querySelectorAll('.preview-container').forEach((container) => {
    const w = container.clientWidth;
    if (!w) return;
    const scale = w / DESKTOP_WIDTH;
    const iframe = container.querySelector('iframe');
    if (iframe) iframe.style.transform = \`scale(\${scale})\`;
    container.style.height = Math.round(DESKTOP_HEIGHT * scale) + 'px';
  });
}

function applyPreviewScale(container) {
  const w = container.clientWidth;
  const scale = w ? w / DESKTOP_WIDTH : 0.2639;
  const iframe = container.querySelector('iframe');
  if (iframe) iframe.style.transform = \`scale(\${scale})\`;
  container.style.height = Math.round(DESKTOP_HEIGHT * scale) + 'px';
}

new ResizeObserver(scaleAllPreviews).observe(document.getElementById('designGrid') || document.body);

// ─── Phase transitions ─────────────────────────────────────────────────────
function setPhase(next) {
  phase = next;
  document.body.dataset.phase = next ?? '';

  const grid = document.getElementById('designGrid');
  const pickerHeader = document.getElementById('pickerHeader');
  const libraryHeader = document.getElementById('libraryHeader');

  if (next === 'picker') {
    // Smaller 2-column vibe cards — tighter than the 600px library grid.
    grid.style.gridTemplateColumns = 'repeat(auto-fill, minmax(400px, 1fr))';
    pickerHeader.classList.remove('hidden');
    pickerHeader.classList.add('flex');
    libraryHeader.classList.add('hidden');
  } else if (next === 'refinement') {
    pickerHeader.classList.add('hidden');
    libraryHeader.classList.add('hidden');
  } else {
    // null — library/saved view
    grid.style.gridTemplateColumns = 'repeat(auto-fill, minmax(600px, 1fr))';
    pickerHeader.classList.add('hidden');
    pickerHeader.classList.remove('flex');
    libraryHeader.classList.remove('hidden');
  }
}

async function enterRefinement(vibe) {
  selectedVibe = vibe;
  currentDocRef = null;
  resetRefinementChat();
  setPhase('refinement');
  document.getElementById('refinementArchetypeLabel').textContent = vibe.archetypeName;
  document.getElementById('refinementPromptLabel').textContent = currentPrompt;

  // Always wire the HTML preview first — it's the safety-net that works offline.
  const previewIframe = document.getElementById('refinementIframe');
  previewIframe.src = \`\${serverUrl}/design-file/\${vibe.vibeId}\`;

  // Probe OpenPencil. If app is connected, jump straight into canvas mode and
  // push the vibe in. If not, stay in preview with the offline banner showing.
  await probeOpenPencil();
  if (openpencilStatus === 'connected') {
    setCanvasMode('openpencil');
    void pushCurrentVibeToCanvas();
  } else {
    setCanvasMode('preview');
  }
}

function exitToLibrary() {
  if (eventSource) { eventSource.close(); eventSource = null; }
  if (refinementEventSource) { refinementEventSource.close(); refinementEventSource = null; }
  refinementBusy = false;
  activeJobId = null;
  selectedVibe = null;
  activeVibes.clear();
  activeSelections = [];
  currentDocRef = null;
  document.getElementById('refinementIframe').src = 'about:blank';
  document.getElementById('openpencilIframe').src = 'about:blank';
  setPhase(null);
  clearDesignGrid();
  loadSavedDesigns();
}

// ─── OpenPencil + chat helpers (Phase H) ─────────────────────────────────────

// Pull server-side flags so the panel knows whether to show the OpenPencil
// canvas and where the PWA lives. Cheap to call repeatedly; we fetch once at
// boot and again on every refinement entry in case the user started OpenPencil
// mid-session.
async function refreshServerConfig() {
  try {
    const res = await fetch(\`\${serverUrl}/health\`);
    if (!res.ok) return;
    const data = await res.json();
    openpencilEnabled = !!data.openpencilEnabled;
    openpencilPwaUrl = data.openpencilPwaUrl || '';
  } catch { /* server not up yet — ok, retry on next refinement */ }
}

// Returns 'connected' (app open), 'no_app' (server up, app closed), or
// 'unreachable' (OpenPencil server not running).
async function probeOpenPencil() {
  try {
    const res = await fetch(\`\${serverUrl}/openpencil/health\`);
    if (res.status === 503) {
      openpencilStatus = 'unreachable';
    } else if (res.ok) {
      const data = await res.json();
      openpencilStatus = data.status === 'ok' ? 'connected' : 'no_app';
    } else {
      openpencilStatus = 'unreachable';
    }
  } catch {
    openpencilStatus = 'unreachable';
  }
  applyOpenPencilStatus();
  return openpencilStatus;
}

function applyOpenPencilStatus() {
  const dot = document.getElementById('openpencilStatusDot');
  if (!dot) return;
  dot.classList.remove('op-status-connected', 'op-status-no-app', 'op-status-unreachable');
  if (openpencilStatus === 'connected') dot.classList.add('op-status-connected');
  else if (openpencilStatus === 'no_app') dot.classList.add('op-status-no-app');
  else if (openpencilStatus === 'unreachable') dot.classList.add('op-status-unreachable');
  dot.title = ({
    connected: 'OpenPencil app connected',
    no_app: 'OpenPencil server up — open the app to enable live editing',
    unreachable: 'OpenPencil not running',
    unknown: 'OpenPencil status unknown',
  })[openpencilStatus] || '';

  const banner = document.getElementById('openpencilOfflineBanner');
  const msg = document.getElementById('openpencilOfflineMsg');
  if (openpencilStatus === 'connected') {
    banner.classList.add('hidden');
  } else if (openpencilStatus === 'no_app') {
    msg.innerHTML = 'OpenPencil server is up but no document is open — open OpenPencil and load a doc, then click Retry.';
    banner.classList.remove('hidden');
  } else {
    msg.innerHTML = 'OpenPencil not detected — start it with <code class="font-mono text-amber-100">bun packages/cli/src/index.ts mcp</code> for live editing, then click Retry.';
    banner.classList.remove('hidden');
  }

  // Disable canvas-mode toggle to OpenPencil if server is unreachable.
  const opBtn = document.getElementById('canvasModeOpenPencilBtn');
  if (opBtn) {
    opBtn.disabled = openpencilStatus === 'unreachable' || openpencilStatus === 'unknown';
    opBtn.classList.toggle('opacity-40', opBtn.disabled);
    opBtn.classList.toggle('cursor-not-allowed', opBtn.disabled);
  }
}

function setCanvasMode(mode) {
  canvasMode = mode;
  const previewIframe = document.getElementById('refinementIframe');
  const opIframe = document.getElementById('openpencilIframe');
  const previewBtn = document.getElementById('canvasModePreviewBtn');
  const opBtn = document.getElementById('canvasModeOpenPencilBtn');
  const pushBtn = document.getElementById('pushToCanvasBtn');

  if (mode === 'openpencil') {
    previewIframe.classList.add('hidden');
    opIframe.classList.remove('hidden');
    // Lazy-mount the PWA iframe — only when user actually wants to see it.
    if (openpencilPwaUrl && opIframe.src !== openpencilPwaUrl) {
      opIframe.src = openpencilPwaUrl;
    }
    pushBtn.classList.remove('hidden');
  } else {
    previewIframe.classList.remove('hidden');
    opIframe.classList.add('hidden');
    pushBtn.classList.add('hidden');
  }
  previewBtn.classList.toggle('active', mode === 'preview');
  opBtn.classList.toggle('active', mode === 'openpencil');
}

// Fires the create-doc RPC, capturing the docRef so refinement turns can
// target it later. Surfaces errors as chat-style status messages.
async function pushCurrentVibeToCanvas() {
  if (!selectedVibe) return;
  try {
    const res = await fetch(\`\${serverUrl}/openpencil/create-doc/\${selectedVibe.vibeId}\`, {
      method: 'POST',
    });
    if (res.status === 503) {
      openpencilStatus = 'no_app';
      applyOpenPencilStatus();
      appendChatTurn('assistant', 'OpenPencil app is not connected — open it and click Push to canvas.', { kind: 'error' });
      return;
    }
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      appendChatTurn('assistant', \`Push to OpenPencil failed: \${data.error || res.statusText}\`, { kind: 'error' });
      return;
    }
    const data = await res.json();
    currentDocRef = data.docRef;
    if (data.canvasUrl && !openpencilPwaUrl) openpencilPwaUrl = data.canvasUrl;
    appendChatTurn('assistant', 'Vibe rendered into OpenPencil. You can edit it directly in the canvas, or describe changes here.', {});
  } catch (err) {
    appendChatTurn('assistant', 'Could not reach the ASA server.', { kind: 'error' });
  }
}

// ─── Chat ────────────────────────────────────────────────────────────────────

function resetRefinementChat() {
  const history = document.getElementById('refinementHistory');
  history.innerHTML = \`
    <div class="text-white/30 text-xs leading-relaxed">
      Type intents like <span class="text-white/50">"swap accent to red"</span> or <span class="text-white/50">"move hero left"</span>. They'll route through OpenPencil's MCP tools once Phase I's agent is wired up.
    </div>
  \`;
  history.style.display = 'flex';
  history.style.flexDirection = 'column';
  history.style.gap = '8px';
}

function appendChatTurn(role, text, opts) {
  opts = opts || {};
  const history = document.getElementById('refinementHistory');
  const div = document.createElement('div');
  div.className = 'chat-turn ' + role + (opts.kind ? ' ' + opts.kind : '');
  div.textContent = text;
  if (opts.id) div.id = opts.id;
  history.appendChild(div);
  history.scrollTop = history.scrollHeight;
  return div;
}

// Tracks the SSE stream for the in-flight refinement turn so we can tear it
// down if the user navigates away or starts a new turn mid-stream.
let refinementEventSource = null;

function finishRefinementTurn() {
  refinementBusy = false;
  const btn = document.getElementById('refinementSendBtn');
  if (btn) btn.disabled = false;
  if (refinementEventSource) {
    refinementEventSource.close();
    refinementEventSource = null;
  }
}

function appendToolStatus(toolCallId, label) {
  const history = document.getElementById('refinementHistory');
  const div = document.createElement('div');
  div.className = 'chat-turn assistant pending';
  div.id = 'tool-' + toolCallId;
  div.textContent = '• ' + label + '…';
  history.appendChild(div);
  history.scrollTop = history.scrollHeight;
  return div;
}

function updateToolStatus(toolCallId, summary, isError) {
  const el = document.getElementById('tool-' + toolCallId);
  if (!el) return;
  const original = el.textContent || '';
  const prefix = original.replace(/…$/, '');
  el.textContent = prefix + ' — ' + summary;
  el.classList.remove('pending');
  if (isError) el.classList.add('error');
}

async function submitRefinementTurn(turn) {
  if (!selectedVibe || refinementBusy) return;
  refinementBusy = true;
  document.getElementById('refinementSendBtn').disabled = true;

  appendChatTurn('user', turn);
  const pendingId = 'pending-' + Date.now();
  const pendingEl = appendChatTurn('assistant', 'Thinking…', { kind: 'pending', id: pendingId });

  let res;
  try {
    res = await fetch(\`\${serverUrl}/refine/\${selectedVibe.vibeId}\`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        turn,
        archetypeId: selectedVibe.archetypeId,
        docRef: currentDocRef,
      }),
    });
  } catch (err) {
    pendingEl.remove();
    appendChatTurn('assistant', 'Cannot reach the ASA server.', { kind: 'error' });
    finishRefinementTurn();
    return;
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data.jobId) {
    pendingEl.remove();
    appendChatTurn('assistant', data.error || \`Refinement failed (\${res.status}).\`, { kind: 'error' });
    finishRefinementTurn();
    return;
  }

  // Replace the opaque "Thinking…" bubble with a tool-call status container.
  pendingEl.textContent = 'Working…';

  // Close any prior in-flight refinement stream before opening a new one.
  if (refinementEventSource) refinementEventSource.close();
  refinementEventSource = new EventSource(\`\${serverUrl}/stream/\${data.jobId}\`);

  refinementEventSource.onmessage = (evt) => {
    let payload;
    try { payload = JSON.parse(evt.data); } catch { return; }
    switch (payload.type) {
      case 'refinement_start':
        // No-op — we already showed the "Working…" bubble.
        break;
      case 'refinement_tool':
        appendToolStatus(payload.toolCallId, payload.label);
        break;
      case 'refinement_tool_result':
        updateToolStatus(payload.toolCallId, payload.summary, payload.isError);
        break;
      case 'refinement_complete':
        pendingEl.remove();
        appendChatTurn('assistant', payload.summary || 'Done.');
        finishRefinementTurn();
        break;
      case 'refinement_error':
        pendingEl.remove();
        appendChatTurn('assistant', payload.error || 'Refinement failed.', { kind: 'error' });
        finishRefinementTurn();
        break;
    }
  };

  refinementEventSource.onerror = () => {
    // Stream drops sometimes fire after completion events — only flag if we
    // haven't already cleared the pending state.
    if (!refinementBusy) return;
    pendingEl.remove();
    appendChatTurn('assistant', 'Lost connection to refinement stream.', { kind: 'error' });
    finishRefinementTurn();
  };
}

// ─── VS Code message handler ─────────────────────────────────────────────────
window.addEventListener('message', (event) => {
  const msg = event.data;
  switch (msg.type) {
    case 'init':
      serverUrl = msg.serverUrl;
      void refreshServerConfig();
      loadSavedDesigns();
      break;
    case 'start_generation':
      serverUrl = msg.serverUrl;
      document.getElementById('promptInput').value = msg.prompt;
      document.getElementById('variantSelect').value = String(msg.variantCount);
      triggerGeneration(msg.prompt, msg.variantCount);
      break;
    case 'refresh_boards':
      serverUrl = msg.serverUrl;
      loadBoards();
      break;
    case 'activate_style_drop':
      styleDropMode = true;
      setStatus('Click a vibe to absorb its style...');
      showStatus(true);
      break;
    case 'export_react':
      if (selectedDesignId) exportReact(selectedDesignId);
      else setStatus('Select a vibe first.');
      break;
    case 'open_openpencil':
      serverUrl = msg.serverUrl;
      if (selectedDesignId) openInOpenPencilFromLibrary(selectedDesignId);
      break;
  }
});

// ─── Static element event listeners ─────────────────────────────────────────
document.getElementById('generateBtn').addEventListener('click', onGenerate);
document.getElementById('toggleBoardsBtn').addEventListener('click', toggleBoards);
document.getElementById('closeBoardsBtn').addEventListener('click', toggleBoards);
document.getElementById('promptInput').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') onGenerate();
});
document.getElementById('cancelGenerationBtn').addEventListener('click', exitToLibrary);
document.getElementById('backToPickerBtn').addEventListener('click', () => {
  // If we still have active vibes, go back to picker; else library.
  if (activeVibes.size > 0) {
    setPhase('picker');
    document.getElementById('refinementIframe').src = 'about:blank';
    selectedVibe = null;
  } else {
    exitToLibrary();
  }
});
document.getElementById('switchArchetypeBtn').addEventListener('click', () => {
  // Regenerate with the same prompt (archetype selection runs again).
  const prompt = currentPrompt;
  const variantCount = parseInt(document.getElementById('variantSelect').value) || 4;
  exitToLibrary();
  if (prompt) triggerGeneration(prompt, variantCount);
});
document.getElementById('openInOpenPencilBtn').addEventListener('click', async () => {
  if (!selectedVibe) return;
  // Re-probe in case the user just opened the app.
  await probeOpenPencil();
  if (openpencilStatus !== 'connected') {
    vscode.postMessage({
      type: 'show_error',
      text: openpencilStatus === 'unreachable'
        ? 'OpenPencil is not running. Start it with: bun packages/cli/src/index.ts mcp'
        : 'Open OpenPencil and load a document, then retry.',
    });
    return;
  }
  await pushCurrentVibeToCanvas();
  if (openpencilPwaUrl) {
    vscode.postMessage({ type: 'open_external', url: openpencilPwaUrl });
  }
});

// Canvas mode toggle (Preview ↔ OpenPencil) + push/retry buttons.
document.querySelectorAll('.canvas-mode-btn').forEach((btn) => {
  btn.addEventListener('click', async () => {
    if (btn.disabled) return;
    const mode = btn.dataset.mode;
    if (mode === 'openpencil' && openpencilStatus !== 'connected') {
      await probeOpenPencil();
      if (openpencilStatus !== 'connected') return;
    }
    setCanvasMode(mode);
    if (mode === 'openpencil' && !currentDocRef) {
      void pushCurrentVibeToCanvas();
    }
  });
});

document.getElementById('pushToCanvasBtn').addEventListener('click', () => {
  void pushCurrentVibeToCanvas();
});

document.getElementById('openpencilRetryBtn').addEventListener('click', async () => {
  await refreshServerConfig();
  await probeOpenPencil();
  if (openpencilStatus === 'connected') {
    setCanvasMode('openpencil');
    void pushCurrentVibeToCanvas();
  }
});

// Chat form — submits a refinement turn to /refine/:designId.
document.getElementById('refinementForm').addEventListener('submit', (e) => {
  e.preventDefault();
  const input = document.getElementById('refinementInput');
  const turn = input.value.trim();
  if (!turn) return;
  input.value = '';
  void submitRefinementTurn(turn);
});

// ─── Event delegation for dynamic card buttons ────────────────────────────────
document.getElementById('designGrid').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  const id = btn.dataset.id;
  if (action === 'save') saveToBoard(id);
  else if (action === 'fork') forkDesign(id);
  else if (action === 'style-drop') styleDrop(id);
  else if (action === 'react') exportReact(id);
  else if (action === 'openpencil') openInOpenPencilFromLibrary(id);
  else if (action === 'select-vibe') selectVibe(btn.dataset.vibeIndex);
  else if (action === 'select') selectDesign(e, id, btn.dataset.index);
  else if (action === 'show-all') loadSavedDesigns();
});

document.getElementById('boardsSidebar').addEventListener('click', (e) => {
  const btn = e.target.closest('[data-action]');
  if (!btn) return;
  if (btn.dataset.action === 'filter-board') filterByBoard(btn.dataset.id);
});

vscode.postMessage({ type: 'ready' });

// ─── Generate ────────────────────────────────────────────────────────────────
function onGenerate() {
  const prompt = document.getElementById('promptInput').value.trim();
  const variantCount = parseInt(document.getElementById('variantSelect').value);
  if (!prompt) return;
  triggerGeneration(prompt, variantCount);
}

async function triggerGeneration(prompt, variantCount) {
  if (activeJobId && eventSource) { eventSource.close(); eventSource = null; }

  currentPrompt = prompt;
  clearDesignGrid();
  setPhase('picker');
  document.getElementById('pickerPromptLabel').textContent = \`"\${prompt}"\`;
  setPickerStatus(\`Classifying "\${prompt}"...\`, true);

  try {
    const res = await fetch(\`\${serverUrl}/generate\`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, variantCount })
    });
    const { jobId } = await res.json();
    activeJobId = jobId;
    subscribeToJob(jobId, variantCount);
  } catch (err) {
    setPickerStatus('', false);
    vscode.postMessage({ type: 'show_error', text: 'Cannot reach ASA server. Run: npm run dev in the asa/ directory.' });
  }
}

// ─── SSE subscription ────────────────────────────────────────────────────────
function subscribeToJob(jobId, totalCount) {
  let pendingCount = totalCount;

  eventSource = new EventSource(\`\${serverUrl}/stream/\${jobId}\`);

  eventSource.onmessage = (e) => {
    const event = JSON.parse(e.data);

    switch (event.type) {
      case 'job_start':
        setPickerStatus(\`Selecting archetypes...\`, true);
        pendingCount = event.variantCount;
        break;

      case 'archetypes_selected':
        // Now we know which archetypes landed — render skeleton cards with badges.
        activeSelections = event.selections;
        for (let i = 0; i < event.selections.length; i++) {
          addVibeSkeleton(jobId, i, event.selections[i]);
        }
        setPickerStatus(\`Composing \${event.selections.length} vibes\${event.fallbackUsed ? ' (fallback selection)' : ''}...\`, true);
        break;

      case 'vibe_start':
        markVibeSkeletonGenerating(jobId, event.vibeIndex);
        break;

      case 'vibe_complete':
        replaceSkeletonWithVibe(jobId, event);
        pendingCount--;
        setPickerStatus(pendingCount > 0 ? \`\${pendingCount} remaining...\` : 'Complete', pendingCount > 0);
        break;

      case 'vibe_error':
        markVibeError(jobId, event.vibeIndex, event.error);
        pendingCount--;
        break;

      case 'job_complete':
        setPickerStatus('Pick a vibe to refine', false);
        if (eventSource) { eventSource.close(); eventSource = null; }
        activeJobId = null;
        break;

      case 'job_error':
        setPickerStatus('Generation failed — see error message', false);
        vscode.postMessage({ type: 'show_error', text: explainServerError(event.error) });
        if (eventSource) { eventSource.close(); eventSource = null; }
        activeJobId = null;
        break;
    }
  };

  eventSource.onerror = () => {
    if (activeJobId) {
      setPickerStatus('Lost connection to server — generation may have crashed', false);
      vscode.postMessage({ type: 'show_error', text: 'Lost SSE connection. Check the asa terminal for crashes.' });
    } else {
      setPickerStatus('', false);
    }
    if (eventSource) { eventSource.close(); eventSource = null; }
    activeJobId = null;
  };
}

// Maps raw server error messages to actionable user-facing hints. The raw
// text is preserved at the end so debugging info isn't lost.
function explainServerError(raw) {
  const text = String(raw || 'Unknown error');
  if (/no (style|color|typography|layout) rows/i.test(text)) {
    return 'Inspiration search returned zero results. Likely causes: the LLM classifier produced an empty query, data CSVs are missing, or scripts/search.py crashed. Check the asa terminal for upstream errors. (' + text + ')';
  }
  if (/spawn python3|search\.py exited|unparseable JSON/i.test(text)) {
    return 'BM25 search subprocess failed. Verify python3 is on PATH and scripts/search.py runs standalone (cd asa/scripts && python3 search.py "test" --domain typography --json). (' + text + ')';
  }
  if (/API[_ ]KEY|api key|401|403/i.test(text)) {
    return 'LLM API call rejected. Verify the relevant *_API_KEY in asa/.env matches ASA_PROVIDER. (' + text + ')';
  }
  if (/EADDRINUSE|listen|ECONNREFUSED/i.test(text)) {
    return 'Server port conflict or connection refused. Restart npm run dev in asa/. (' + text + ')';
  }
  return text;
}

// ─── Vibe picker cards ─────────────────────────────────────────────────────
function clearDesignGrid() {
  const grid = document.getElementById('designGrid');
  grid.innerHTML = '';
  designs = [];
  selectedDesignId = null;
}

function addVibeSkeleton(jobId, vibeIndex, selection) {
  const grid = document.getElementById('designGrid');
  const card = document.createElement('div');
  card.id = \`card-\${jobId}-\${vibeIndex}\`;
  card.className = 'card bg-white/3 border border-white/10 overflow-hidden rounded-lg';
  card.innerHTML = \`
    <div class="relative w-full bg-white/5 pulse" style="aspect-ratio: 3/2; display:flex; align-items:center; justify-content:center;">
      <span class="archetype-badge">\${escapeHtml(selection.archetypeName)}</span>
      <div class="text-white/20 text-xs">Queued</div>
    </div>
    <div class="p-3 border-t border-white/10">
      <div class="text-xs font-medium text-white/80 truncate">\${escapeHtml(selection.archetypeName)}</div>
      <div class="fit-reasoning text-xs text-white/40 mt-1">\${escapeHtml(selection.reasoning || '')}</div>
    </div>
  \`;
  grid.appendChild(card);
}

function markVibeSkeletonGenerating(jobId, vibeIndex) {
  const card = document.getElementById(\`card-\${jobId}-\${vibeIndex}\`);
  if (!card) return;
  const placeholder = card.querySelector('.pulse .text-white\\\\/20, .pulse > div');
  if (placeholder) placeholder.textContent = 'Composing...';
}

function replaceSkeletonWithVibe(jobId, event) {
  const card = document.getElementById(\`card-\${jobId}-\${event.vibeIndex}\`);
  if (!card) return;

  const vibe = {
    vibeId: event.vibeId,
    archetypeId: event.archetypeId,
    archetypeName: event.archetypeName,
    filepath: event.filepath,
    fitReasoning: event.fitReasoning ?? activeSelections[event.vibeIndex]?.reasoning ?? '',
  };
  activeVibes.set(event.vibeIndex, vibe);

  card.innerHTML = \`
    <div class="preview-container w-full relative bg-white/5 cursor-pointer overflow-hidden"
         data-action="select-vibe" data-vibe-index="\${event.vibeIndex}">
      <span class="archetype-badge">\${escapeHtml(event.archetypeName)}</span>
      <iframe
        src="\${serverUrl}/design-file/\${event.vibeId}"
        sandbox="allow-same-origin allow-scripts"
        loading="lazy"
        title="\${escapeHtml(event.archetypeName)}"
        style="width: 1440px; height: 960px; border: none; transform-origin: top left; pointer-events: none;"
      ></iframe>
    </div>
    <div class="p-3 border-t border-white/10 flex items-start justify-between gap-2">
      <div class="min-w-0 flex-1">
        <div class="text-xs font-medium text-white truncate">\${escapeHtml(event.archetypeName)}</div>
        <div class="fit-reasoning text-xs text-white/40 mt-1" title="\${escapeHtml(vibe.fitReasoning)}">\${escapeHtml(vibe.fitReasoning)}</div>
      </div>
      <div class="flex gap-1 shrink-0">
        <button data-action="save" data-id="\${event.vibeId}" class="text-xs px-2 py-1 bg-white/5 hover:bg-white/10 rounded text-white/60 hover:text-white transition-colors" title="Save to board">⊕</button>
        <button data-action="fork" data-id="\${event.vibeId}" class="text-xs px-2 py-1 bg-white/5 hover:bg-white/10 rounded text-white/60 hover:text-white transition-colors" title="Fork">⎇</button>
      </div>
    </div>
  \`;

  designs.push({ id: event.vibeId, index: event.vibeIndex });
  applyPreviewScale(card.querySelector('.preview-container'));
}

function markVibeError(jobId, vibeIndex, error) {
  const card = document.getElementById(\`card-\${jobId}-\${vibeIndex}\`);
  if (!card) return;
  const selection = activeSelections[vibeIndex];
  card.innerHTML = \`
    <div class="relative w-full bg-red-900/20 flex items-center justify-center p-4" style="aspect-ratio: 3/2;">
      \${selection ? \`<span class="archetype-badge">\${escapeHtml(selection.archetypeName)}</span>\` : ''}
      <div class="text-center">
        <div class="text-red-400 text-sm mb-1">Composition failed</div>
        <div class="text-white/30 text-xs">\${escapeHtml(error)}</div>
      </div>
    </div>
    <div class="p-3 border-t border-red-900/20">
      <span class="text-xs text-red-400">Error</span>
    </div>
  \`;
}

function selectVibe(vibeIndexStr) {
  const vibeIndex = parseInt(vibeIndexStr, 10);
  const vibe = activeVibes.get(vibeIndex);
  if (!vibe) return;
  selectedDesignId = vibe.vibeId;
  enterRefinement(vibe);
}

// ─── Library card (saved designs) interactions ──────────────────────────────
function selectDesign(e, designId, cardId) {
  e.stopPropagation();
  selectedDesignId = designId;
  document.querySelectorAll('.card').forEach(c => c.classList.remove('ring-2', 'ring-blue-500'));
  const card = document.getElementById(cardId);
  if (card) card.classList.add('ring-2', 'ring-blue-500');
  if (styleDropMode) {
    styleDropMode = false;
    promptStyleDrop(designId);
  }
}

async function saveToBoard(designId) {
  try {
    const res = await fetch(\`\${serverUrl}/boards\`);
    const boards = await res.json();
    if (boards.length === 0) {
      vscode.postMessage({ type: 'show_info', text: 'No boards yet — use "ASA: New Board" command to create one.' });
      return;
    }
    const listText = boards.map((b, i) => \`\${i + 1}. \${b.name}\`).join('\\n');
    const input = await promptInput(\`Select a board:\\n\${listText}\\n\\nEnter number:\`, '1');
    if (!input) return;
    const idx = parseInt(input, 10) - 1;
    if (idx < 0 || idx >= boards.length) {
      vscode.postMessage({ type: 'show_error', text: 'Invalid board selection.' });
      return;
    }
    const boardId = boards[idx].id;
    const patchRes = await fetch(\`\${serverUrl}/designs/\${designId}\`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ boardId })
    });
    if (patchRes.ok) {
      vscode.postMessage({ type: 'show_info', text: \`Design saved to board "\${boards[idx].name}".\` });
    } else {
      vscode.postMessage({ type: 'show_error', text: 'Failed to save design to board.' });
    }
  } catch {
    vscode.postMessage({ type: 'show_error', text: 'Cannot reach ASA server.' });
  }
}

async function forkDesign(designId) {
  const newPrompt = await promptInput('Fork vibe — new prompt (leave blank to re-gen same):', '');
  const res = await fetch(\`\${serverUrl}/fork/\${designId}\`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ designId, newPrompt: newPrompt || undefined, variantCount: 1 })
  });
  const { jobId } = await res.json();
  // Fork treats this as a fresh generation — enter picker with new job.
  currentPrompt = newPrompt || currentPrompt;
  clearDesignGrid();
  setPhase('picker');
  document.getElementById('pickerPromptLabel').textContent = \`"\${currentPrompt}"\`;
  activeJobId = jobId;
  subscribeToJob(jobId, 1);
}

async function promptStyleDrop(designId) {
  const name = await promptInput('Style Drop — name this preset:', 'my-style');
  if (!name) return;
  setStatus('Absorbing style...');
  showStatus(true);
  try {
    await fetch(\`\${serverUrl}/style-drop/\${designId}\`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ designId, presetName: name })
    });
    showStatus(false);
    vscode.postMessage({ type: 'show_info', text: \`Style preset "\${name}" saved.\` });
  } catch {
    showStatus(false);
    vscode.postMessage({ type: 'show_error', text: 'Style Drop failed.' });
  }
}

function styleDrop(designId) { promptStyleDrop(designId); }

async function exportReact(designId) {
  setStatus('Exporting to React...');
  showStatus(true);
  try {
    const res = await fetch(\`\${serverUrl}/export-react/\${designId}\`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ framework: 'react' })
    });
    const { code } = await res.json();
    showStatus(false);
    vscode.postMessage({ type: 'copy_code', code });
  } catch {
    showStatus(false);
    vscode.postMessage({ type: 'show_error', text: 'React export failed.' });
  }
}

async function openInOpenPencilFromLibrary(designId) {
  try {
    const res = await fetch(\`\${serverUrl}/openpencil/create-doc/\${designId}\`, { method: 'POST' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      vscode.postMessage({ type: 'show_error', text: data.error || \`Failed (\${res.status})\` });
      return;
    }
    vscode.postMessage({ type: 'show_info', text: 'Vibe rendered into OpenPencil.' });
    if (data.canvasUrl) vscode.postMessage({ type: 'open_external', url: data.canvasUrl });
  } catch {
    vscode.postMessage({ type: 'show_error', text: 'Cannot reach OpenPencil. Is the app running?' });
  }
}

// ─── Boards ──────────────────────────────────────────────────────────────────
async function loadBoards() {
  try {
    const res = await fetch(\`\${serverUrl}/boards\`);
    const boards = await res.json();
    const list = document.getElementById('boardsList');
    list.innerHTML = boards.length === 0
      ? '<div class="text-white/30 text-xs">No boards yet. Use ASA: New Board command.</div>'
      : boards.map(b => \`<button data-action="filter-board" data-id="\${b.id}" class="w-full text-left px-2 py-1.5 rounded hover:bg-white/5 text-white/70 hover:text-white transition-colors truncate">\${escapeHtml(b.name)}</button>\`).join('');
  } catch { /* server not ready */ }
}

function toggleBoards() {
  const sidebar = document.getElementById('boardsSidebar');
  sidebar.classList.toggle('hidden');
  if (!sidebar.classList.contains('hidden')) loadBoards();
}

async function filterByBoard(boardId) {
  try {
    const res = await fetch(\`\${serverUrl}/designs?boardId=\${boardId}\`);
    const filteredDesigns = await res.json();
    const grid = document.getElementById('designGrid');
    const emptyState = document.getElementById('emptyState');
    if (emptyState) emptyState.remove();
    const existing = document.getElementById('boardFilterLabel');
    if (existing) existing.remove();
    grid.innerHTML = '';
    designs = [];
    selectedDesignId = null;
    if (filteredDesigns.length === 0) {
      grid.innerHTML = \`<div class="col-span-full flex flex-col items-center justify-center py-24 text-white/20">
        <div class="text-5xl mb-4">◈</div>
        <div class="text-sm">No designs in this board yet</div>
        <button data-action="show-all" class="mt-4 text-xs text-white/40 hover:text-white underline">Show all designs</button>
      </div>\`;
      return;
    }
    filteredDesigns.forEach((design, i) => renderSavedCard(grid, design, i));
  } catch {
    vscode.postMessage({ type: 'show_error', text: 'Failed to load board designs.' });
  }
}

async function loadSavedDesigns() {
  try {
    const res = await fetch(\`\${serverUrl}/designs\`);
    const savedDesigns = await res.json();
    if (savedDesigns.length === 0) return;
    const emptyState = document.getElementById('emptyState');
    if (emptyState) emptyState.remove();
    const grid = document.getElementById('designGrid');
    savedDesigns.slice(0, 12).forEach((design, i) => renderSavedCard(grid, design, i));
  } catch { /* server not ready yet */ }
}

function renderSavedCard(grid, design, i) {
  const card = document.createElement('div');
  card.id = \`card-saved-\${i}\`;
  card.className = 'card bg-white/3 border border-white/10 overflow-hidden rounded-lg';
  card.innerHTML = \`
    <div class="preview-container w-full relative bg-white/5 cursor-pointer overflow-hidden"
         data-action="select" data-id="\${design.id}" data-index="card-saved-\${i}">
      <iframe
        src="\${serverUrl}/design-file/\${design.id}"
        sandbox="allow-same-origin allow-scripts"
        loading="lazy"
        title="\${escapeHtml(design.prompt || '')}"
        style="width: 1440px; height: 960px; border: none; transform-origin: top left; pointer-events: none;"
      ></iframe>
    </div>
    <div class="p-3 border-t border-white/10 flex items-center justify-between gap-2">
      <div class="min-w-0">
        <div class="text-xs font-medium text-white truncate">\${escapeHtml(design.prompt || '')}</div>
        <div class="text-xs text-white/30">\${new Date(design.createdAt).toLocaleDateString()}</div>
      </div>
      <div class="flex gap-1 shrink-0">
        <button data-action="fork" data-id="\${design.id}" class="text-xs px-2 py-1 bg-white/5 hover:bg-white/10 rounded text-white/60 hover:text-white transition-colors">⎇</button>
        <button data-action="style-drop" data-id="\${design.id}" class="text-xs px-2 py-1 bg-white/5 hover:bg-white/10 rounded text-white/60 hover:text-white transition-colors">◈</button>
        <button data-action="react" data-id="\${design.id}" class="text-xs px-2 py-1 bg-white/5 hover:bg-white/10 rounded text-white/60 hover:text-white transition-colors">⚛</button>
      </div>
    </div>
  \`;
  grid.appendChild(card);
  applyPreviewScale(card.querySelector('.preview-container'));
  designs.push({ id: design.id, index: \`saved-\${i}\` });
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function setStatus(text) {
  document.getElementById('statusText').textContent = text;
}
function showStatus(visible) {
  document.getElementById('statusBar').classList.toggle('hidden', !visible);
}
function setPickerStatus(text, spinning) {
  document.getElementById('pickerStatusText').textContent = text;
  document.getElementById('pickerSpinner').classList.toggle('hidden', !spinning);
}

function promptInput(message, defaultValue) {
  return new Promise(resolve => {
    const val = window.prompt(message, defaultValue);
    resolve(val);
  });
}

function escapeHtml(s) {
  if (s == null) return '';
  return String(s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
</script>

</body>
</html>`;
  }
}

// ─── Nonce helper ─────────────────────────────────────────────────────────────

function generateNonce(): string {
  const chars = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  return Array.from({ length: 32 }, () => chars[Math.floor(Math.random() * chars.length)]).join("");
}

// ─── Message type ─────────────────────────────────────────────────────────────

interface WebviewMessage {
  type: string;
  url?: string;
  text?: string;
  code?: string;
}
