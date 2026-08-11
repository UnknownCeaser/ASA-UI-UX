/** Zero-API creative asset capabilities for v7 authoring. */

import { createHash } from "node:crypto";
import type { DesignSystem } from "../design-system/types.js";
import type {
  AvailableAuthoringAsset,
  CreativeAssetGenerator,
  CreativeAssetRequest,
} from "./authoring-session.js";
import type { V7AnimationPlayback } from "./contracts.js";
import type { RenderableV7Asset } from "./renderer-preact.js";
import { creativeCapabilitySemantics } from "./media-choreography.js";

export interface GeneratedV7CreativeAsset extends AvailableAuthoringAsset, RenderableV7Asset {}

export interface LocalCreativeAssetSurface {
  generator: CreativeAssetGenerator;
  assets: GeneratedV7CreativeAsset[];
  /** Persist only generated assets referenced by the accepted in-memory document. */
  commitReferencedAssets?: (assetIds: readonly string[]) => Promise<void>;
}

export interface DavinciBenchMediaExecutionResult {
  kind: "image" | "video" | "illustration";
  src: string;
  mimeType?: string;
  width?: number;
  height?: number;
  lifecycle: "ready" | "pending" | "failed" | "unresolved";
  sourceDigest: string;
}

export interface DavinciBenchAnimationExecutionResult {
  kind: "animation";
  src: string;
  mimeType: "application/zip+dotlottie";
  width: number;
  height: number;
  lifecycle: "ready" | "pending" | "failed" | "unresolved";
  sourceDigest: string;
  playback: Omit<V7AnimationPlayback, "posterAssetId" | "format" | "reducedMotion">;
  poster: {
    kind: "image" | "illustration";
    src: string;
    mimeType?: string;
    width: number;
    height: number;
    sourceDigest: string;
  };
}

export type DavinciBenchExecutionResult = DavinciBenchMediaExecutionResult | DavinciBenchAnimationExecutionResult;

/** Adapter boundary for Davinci's Bench. Implementations may call a local project or provider,
 * but must return one bounded media result rather than editable IR or an HTML widget. */
export interface DavinciBenchExecutor {
  execute(request: CreativeAssetRequest): Promise<DavinciBenchExecutionResult>;
}

export interface CommitableDavinciBenchExecutor extends DavinciBenchExecutor {
  commit(sources: readonly string[]): Promise<void>;
}

function xml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&apos;",
  })[character]!);
}

function dataSvg(svg: string): string {
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`;
}

type CreativePalette = readonly [background: string, foreground: string, accent: string, muted: string];

export interface V7CreativeAssetGlyphFinding {
  text: string;
  left: number;
  top: number;
  right: number;
  bottom: number;
  reason: "missing-metrics" | "horizontal-escape" | "vertical-escape";
}

export interface V7CreativeAssetGlyphReport {
  schemaVersion: 1;
  width: number;
  height: number;
  glyphCount: number;
  findings: readonly V7CreativeAssetGlyphFinding[];
}

function decodeXml(value: string): string {
  return value.replace(/&(?:amp|lt|gt|quot|apos);/g, (entity) => ({
    "&amp;": "&", "&lt;": "<", "&gt;": ">", "&quot;": "\"", "&apos;": "'",
  })[entity]!);
}

function numericAttribute(attributes: string, name: string): number | undefined {
  const match = attributes.match(new RegExp(`(?:^|\\s)${name}="([0-9.]+)"`));
  if (!match) return undefined;
  const value = Number(match[1]);
  return Number.isFinite(value) ? value : undefined;
}

/** Inspect text inside a provider-free SVG rather than assuming the surrounding img box makes it
 * legible. Local SVG text uses an explicit textLength contract, making this check deterministic and
 * independent of whichever fallback monospace font happens to be installed on the capture host. */
export function inspectCreativeAssetSvgGlyphBounds(svg: string): V7CreativeAssetGlyphReport {
  const viewBox = svg.match(/\bviewBox="([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)\s+([0-9.]+)"/);
  const originX = Number(viewBox?.[1] ?? 0);
  const originY = Number(viewBox?.[2] ?? 0);
  const width = Number(viewBox?.[3] ?? 0);
  const height = Number(viewBox?.[4] ?? 0);
  const findings: V7CreativeAssetGlyphFinding[] = [];
  let glyphCount = 0;
  for (const match of svg.matchAll(/<text\b([^>]*)>([\s\S]*?)<\/text>/g)) {
    const attributes = match[1] ?? "";
    const text = decodeXml((match[2] ?? "").replace(/<[^>]+>/g, ""));
    const x = numericAttribute(attributes, "x");
    const y = numericAttribute(attributes, "y");
    const fontSize = numericAttribute(attributes, "font-size");
    const textLength = numericAttribute(attributes, "textLength");
    glyphCount += [...text].length;
    if (!width || !height || x === undefined || y === undefined || fontSize === undefined || textLength === undefined) {
      findings.push({ text, left: x ?? 0, top: y ?? 0, right: x ?? 0, bottom: y ?? 0, reason: "missing-metrics" });
      continue;
    }
    const anchor = attributes.match(/\btext-anchor="(start|middle|end)"/)?.[1] ?? "start";
    const left = anchor === "middle" ? x - textLength / 2 : anchor === "end" ? x - textLength : x;
    const right = left + textLength;
    const top = y - fontSize;
    const bottom = y + fontSize * .25;
    if (left < originX || right > originX + width) findings.push({ text, left, top, right, bottom, reason: "horizontal-escape" });
    if (top < originY || bottom > originY + height) findings.push({ text, left, top, right, bottom, reason: "vertical-escape" });
  }
  return { schemaVersion: 1, width, height, glyphCount, findings };
}

function assertCreativeAssetSvgGlyphBounds(svg: string): void {
  const report = inspectCreativeAssetSvgGlyphBounds(svg);
  if (report.findings.length > 0) {
    const first = report.findings[0]!;
    throw new Error(`Local creative SVG failed glyph bounds: ${first.reason} for ${JSON.stringify(first.text)}.`);
  }
}

function boundedText(
  text: string,
  options: { x: number; y: number; fontSize: number; maxWidth: number; fill: string; weight?: number; anchor?: "start" | "middle" | "end" },
): string {
  const naturalWidth = Math.max(1, [...text].length * options.fontSize * .62);
  const textLength = Math.round(Math.min(options.maxWidth, naturalWidth) * 10) / 10;
  return `<text x="${options.x}" y="${options.y}" fill="${options.fill}" font-family="ui-monospace,monospace" font-size="${options.fontSize}" font-weight="${options.weight ?? 700}" textLength="${textLength}" lengthAdjust="spacingAndGlyphs"${options.anchor ? ` text-anchor="${options.anchor}"` : ""}>${xml(text)}</text>`;
}

function boundedLines(value: string, maxCharacters = 42, maximumLines = 2): string[] {
  const words = value.trim().toUpperCase().split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  for (const originalWord of words) {
    let word = originalWord;
    while (word.length > maxCharacters) {
      const chunk = word.slice(0, maxCharacters);
      word = word.slice(maxCharacters);
      if (lines.length < maximumLines) lines.push(chunk);
    }
    if (lines.length >= maximumLines) break;
    const current = lines.at(-1);
    if (!current) lines.push(word);
    else if (`${current} ${word}`.length <= maxCharacters) lines[lines.length - 1] = `${current} ${word}`;
    else if (lines.length < maximumLines) lines.push(word);
  }
  const consumed = lines.join(" ").length;
  if (consumed < value.trim().length && lines.length > 0) {
    lines[lines.length - 1] = `${lines.at(-1)!.slice(0, Math.max(1, maxCharacters - 1))}…`;
  }
  return lines.length > 0 ? lines : ["UNTITLED STUDY"];
}

function labelBlock(subject: string, fill: string, options: { x?: number; firstY?: number; fontSize?: number; maxWidth?: number } = {}): string {
  const x = options.x ?? 60;
  const firstY = options.firstY ?? 626;
  const fontSize = options.fontSize ?? 28;
  const maxWidth = options.maxWidth ?? 1080;
  return boundedLines(subject).map((line, index) => boundedText(line, {
    x,
    y: firstY + index * (fontSize + 10),
    fontSize,
    maxWidth,
    fill,
  })).join("");
}

export function safeCreativeAssetSubject(value: string): string {
  return value.trim().replace(/\s+/g, " ").slice(0, 120);
}

function assetId(request: CreativeAssetRequest, archetypeId: string): string {
  const key = JSON.stringify([request.capability, request.subject, request.effect ?? null, archetypeId]);
  return `asset_v7_${request.capability.replace(/-/g, "_")}_${createHash("sha256").update(key).digest("hex").slice(0, 16)}`;
}

function illustrationSvg(subject: string, colors: CreativePalette): string {
  const [bg, fg, accent, muted] = colors;
  const labelMarkup = labelBlock(subject, fg, { x: 70, firstY: 620, fontSize: 30, maxWidth: 1060 });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 720" role="img" aria-label="${xml(subject)}">
<rect width="1200" height="720" fill="${bg}"/><path d="M0 570 360 170l210 210L790 80l410 490v150H0Z" fill="${muted}" stroke="${fg}" stroke-width="12"/>
<circle cx="920" cy="190" r="116" fill="${accent}" stroke="${fg}" stroke-width="12"/><path d="M72 76h480M72 116h350M72 156h240" stroke="${fg}" stroke-width="10"/>
${labelMarkup}</svg>`;
}

function asciiSvg(subject: string, colors: CreativePalette): string {
  const [bg, fg, accent] = colors;
  const label = boundedLines(subject, 34, 1)[0]!;
  const rows = Array.from({ length: 13 }, (_, row) => {
    const lead = "·".repeat((row * 3) % 11);
    const body = row === 6 ? `[[ ${label} ]]` : `${"/\\".repeat(8 + (row % 5))}${lead}`;
    return boundedText(body, { x: 60, y: 82 + row * 45, fontSize: 29, maxWidth: 790, fill: fg, weight: 400 });
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 720" role="img" aria-label="${xml(subject)}"><rect width="1200" height="720" fill="${bg}"/>${rows}<rect x="880" y="70" width="250" height="580" fill="none" stroke="${accent}" stroke-width="14"/></svg>`;
}

function motionSvg(subject: string, colors: CreativePalette): string {
  const [bg, fg, accent, muted] = colors;
  const normalized = subject.toLocaleLowerCase();
  const scene = /server room|cable|rack/.test(normalized)
    ? `<defs><pattern id="dots" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="4" cy="4" r="2.5" fill="${fg}" opacity=".34"/></pattern></defs><rect x="74" y="112" width="290" height="430" fill="${muted}" stroke="${fg}" stroke-width="12"/><rect x="430" y="112" width="290" height="430" fill="url(#dots)" stroke="${fg}" stroke-width="12"/><rect x="786" y="112" width="290" height="430" fill="${muted}" stroke="${fg}" stroke-width="12"/><g class="drift" fill="none" stroke="${accent}" stroke-width="14"><path d="M120 188C340 188 250 466 500 466S710 190 1020 190"/><path d="M120 392C370 392 380 256 620 256s210 218 400 218"/></g><path d="M38 82h300M38 82v160M1162 560H862m300 0V400" fill="none" stroke="${accent}" stroke-width="8"/>`
    : /night|neon|wet|asphalt/.test(normalized)
      ? `<defs><linearGradient id="sky" x2="0" y2="1"><stop stop-color="${bg}"/><stop offset="1" stop-color="${muted}"/></linearGradient></defs><rect width="1200" height="590" fill="url(#sky)"/><path d="M0 360h170V180h120v180h120V110h190v250h120V210h140v150h150V145h190v445H0Z" fill="${muted}" stroke="${fg}" stroke-width="9"/><path d="m430 590 130-230h80l150 230M0 590h1200" fill="none" stroke="${fg}" stroke-width="12"/><g class="pulse" stroke="${accent}" stroke-width="24" opacity=".82"><path d="M120 260h170M760 278h210M330 420 210 584M880 418l150 166"/></g><g stroke="${accent}" stroke-width="8" opacity=".55"><path d="M160 590v80M330 590v55M780 590v64M1010 590v78"/></g>`
      : /square|street|plaza|crowd|assembly|public/.test(normalized)
        ? `<defs><linearGradient id="civic-sky" x2="0" y2="1"><stop stop-color="${bg}"/><stop offset="1" stop-color="${muted}"/></linearGradient></defs><g id="civic-plaza"><rect width="1200" height="590" fill="url(#civic-sky)"/><circle class="pulse" cx="918" cy="150" r="62" fill="${accent}"/><path d="M0 345h125V205h150v140h100V145h190v200h115V235h150v110h115V175h175v415H0Z" fill="${muted}" stroke="${fg}" stroke-width="9"/><path d="M180 590 510 335h180l330 255M600 335v255M340 590l180-255M860 590 680 335" fill="none" stroke="${fg}" stroke-width="10"/><g fill="${fg}" stroke="${accent}" stroke-width="6">${[[250,430],[385,455],[520,425],[670,450],[815,415],[945,460]].map(([x,y]) => `<circle cx="${x}" cy="${y}" r="18"/><path d="M${x} ${Number(y) + 18}v70m-34-42h68m-52 96 18-26 18 26" fill="none"/>`).join("")}</g><g fill="none" stroke="${accent}" stroke-width="10"><path d="M120 210v245m0-225h100l-100 72M1080 210v245m0-225H980l100 72"/></g></g>`
      : /trace|distributed|causal|service|system/.test(normalized)
        ? `<defs><pattern id="pixels" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="7" height="7" fill="${fg}" opacity=".25"/></pattern></defs><rect x="58" y="110" width="1084" height="440" fill="url(#pixels)" stroke="${fg}" stroke-width="10"/><g class="drift" fill="${accent}" stroke="${fg}" stroke-width="10"><circle cx="190" cy="270" r="58"/><circle cx="458" cy="188" r="58"/><circle cx="710" cy="378" r="58"/><circle cx="1010" cy="238" r="58"/></g><g fill="none" stroke="${accent}" stroke-width="18"><path d="M248 255 400 202M512 214 660 354M768 350 952 255M242 296 658 392"/></g>`
        : `<path d="M0 420 180 300l120 80 160-210 150 170 180-230 160 260 250-130v350H0Z" fill="${muted}" stroke="${fg}" stroke-width="12"/><g class="drift" fill="${accent}" stroke="${fg}" stroke-width="12"><circle cx="270" cy="350" r="54"/><circle cx="590" cy="292" r="54"/><circle cx="910" cy="350" r="54"/></g><g fill="none" stroke="${accent}" stroke-width="12"><path d="M120 520q110-170 220 0M490 520q100-190 210 0M810 520q100-170 220 0"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 720" role="img" aria-label="${xml(subject)}">
<style>@keyframes drift{50%{transform:translateX(170px) rotate(8deg)}}@keyframes pulse{50%{opacity:.35;transform:scale(.82)}}.drift{animation:drift 8s ease-in-out infinite;transform-origin:center}.pulse{animation:pulse 5s ease-in-out infinite;transform-origin:center}@media(prefers-reduced-motion:reduce){.drift,.pulse{animation:none}}</style>
<rect width="1200" height="720" fill="${bg}"/>${scene}
<path d="M60 620h1080M60 92h1080M60 662h520" stroke="${fg}" stroke-width="8"/><circle cx="1110" cy="662" r="24" fill="${accent}" stroke="${fg}" stroke-width="8"/></svg>`;
}

function characterSvg(subject: string, colors: CreativePalette): string {
  const [bg, fg, accent, muted] = colors;
  const botanical = /orchard|conservatory|pastoral|garden|botanical|brass/.test(subject.toLocaleLowerCase());
  const environment = botanical
    ? `<path d="M70 570V90h1060v480M70 250h1060M350 90v480M710 90v480" fill="none" stroke="${fg}" stroke-width="10" opacity=".65"/><g fill="${accent}" stroke="${fg}" stroke-width="8"><path d="M120 570q20-190 170-240-10 170-170 240Z"/><path d="M900 570q-10-210 160-275 15 190-160 275Z"/><circle cx="220" cy="180" r="48"/></g><path d="M0 575q250-70 480 0t720 0v145H0Z" fill="${muted}"/>`
    : `<defs><pattern id="deco" width="96" height="96" patternUnits="userSpaceOnUse"><path d="M48 4 92 48 48 92 4 48Z" fill="none" stroke="${accent}" stroke-width="5" opacity=".42"/></pattern></defs><rect x="38" y="38" width="1124" height="644" fill="url(#deco)" stroke="${fg}" stroke-width="12"/><path d="M600 72 730 250 600 428 470 250Z" fill="${muted}" stroke="${accent}" stroke-width="12"/><g fill="none" stroke="${accent}" stroke-width="10"><path d="M120 170h250l130 120M1080 170H830L700 290M120 500h280l105-110M1080 500H800L695 390"/><circle cx="120" cy="170" r="24" fill="${accent}"/><circle cx="1080" cy="170" r="24" fill="${accent}"/><circle cx="120" cy="500" r="24" fill="${accent}"/><circle cx="1080" cy="500" r="24" fill="${accent}"/></g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 720" role="img" aria-label="${xml(subject)}"><rect width="1200" height="720" fill="${bg}"/>${environment}<g><circle cx="600" cy="265" r="92" fill="${accent}" stroke="${fg}" stroke-width="14"/><path d="M430 590q30-225 170-225t170 225" fill="${muted}" stroke="${fg}" stroke-width="14"/><circle cx="568" cy="252" r="11" fill="${fg}"/><circle cx="632" cy="252" r="11" fill="${fg}"/><path d="M565 302q35 24 70 0" fill="none" stroke="${fg}" stroke-width="9"/></g><path d="M70 650h1060M70 676h410M720 676h410" stroke="${fg}" stroke-width="8"/><circle cx="600" cy="676" r="18" fill="${accent}" stroke="${fg}" stroke-width="7"/></svg>`;
}

function lensSvg(subject: string, colors: CreativePalette): string {
  const [bg, fg, accent, muted] = colors;
  const patent = /patent|claim|figure|callout|trace path/.test(subject.toLocaleLowerCase());
  const motif = patent
    ? `<defs><pattern id="grid" width="34" height="34" patternUnits="userSpaceOnUse"><path d="M34 0H0v34" fill="none" stroke="${fg}" stroke-width="2" opacity=".18"/></pattern></defs><rect x="52" y="52" width="1096" height="616" fill="url(#grid)" stroke="${fg}" stroke-width="8"/><g fill="${muted}" stroke="${fg}" stroke-width="10"><rect x="160" y="190" width="190" height="118"/><rect x="505" y="130" width="190" height="118"/><rect x="850" y="250" width="190" height="118"/><rect x="500" y="430" width="200" height="118"/></g><g fill="none" stroke="${accent}" stroke-width="12"><path d="M350 250 505 190M695 190 850 290M945 368 700 475M500 475 255 308"/></g>${[[130,160,"1"],[760,116,"2"],[1070,420,"3"],[390,560,"4"]].map(([x,y,n]) => `<circle cx="${x}" cy="${y}" r="30" fill="${bg}" stroke="${fg}" stroke-width="7"/>${boundedText(String(n), { x: Number(x), y: Number(y) + 10, fontSize: 26, maxWidth: 22, fill: fg, anchor: "middle" })}`).join("")}`
    : `<path d="M110 560C250 110 520 110 620 355S920 650 1090 140" fill="none" stroke="${accent}" stroke-width="34"/><g fill="${muted}" stroke="${fg}" stroke-width="12"><circle cx="260" cy="250" r="92"/><circle cx="600" cy="355" r="132"/><circle cx="945" cy="300" r="78"/></g><path d="M80 610h1040M80 92h1040" stroke="${fg}" stroke-width="9"/>`;
  const label = patent ? "FIG. 01 / GOVERNED TRACE PATHS" : "CONSTRUCTIVE FIELD / LENS 01";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 720" role="img" aria-label="${xml(subject)}"><rect width="1200" height="720" fill="${bg}"/>${motif}<rect x="50" y="620" width="1100" height="66" fill="${bg}" opacity=".92"/>${boundedText(label, { x: 70, y: 664, fontSize: 27, maxWidth: 1060, fill: fg })}</svg>`;
}

/**
 * In-world nouns for capability ids. Authors quote manifest descriptions into visible captions —
 * round 10's board read a caption paraphrasing catalog language as the system describing itself —
 * so a description must never lead with harness vocabulary like "generate_illustration".
 */
const CAPABILITY_DESCRIPTION_NOUNS: Record<string, string> = {
  generate_illustration: "Flat editorial illustration",
  generate_ascii_art: "Typographic character-grid artwork",
  generate_ascii_motion: "Typographic character-grid animation",
  generate_cinemagraph: "Still scene with one living element",
  add_lens: "Optical lens accent",
  add_interactive_character: "Character figure",
  add_mirror_hero: "Mirrored hero treatment",
  add_screen_fx: "Screen-texture treatment",
};

function capabilityNoun(capability: string): string {
  return CAPABILITY_DESCRIPTION_NOUNS[capability] ?? capability.replace(/_/g, " ");
}

function benchFallbackSvg(request: CreativeAssetRequest, subject: string, colors: CreativePalette): string {
  const [bg, fg, accent, muted] = colors;
  const label = subject.toUpperCase();
  const capability = request.capability;
  if (capability === "generate_illustration") return illustrationSvg(subject, colors);
  if (capability === "generate_ascii_art") return asciiSvg(subject, colors);
  if (capability === "generate_ascii_motion" || capability === "generate_cinemagraph") {
    return capability === "generate_ascii_motion" ? asciiSvg(`${subject} / MOTION`, colors) : motionSvg(subject, colors);
  }
  if (capability === "add_lens") return lensSvg(subject, colors);
  if (capability === "add_interactive_character") return characterSvg(subject, colors);
  const motif = capability === "add_mirror_hero"
    ? `<path d="M110 110h430v500H110zM660 110h430v500H660z" fill="${muted}" stroke="${fg}" stroke-width="14"/><path d="m540 110 120 500M660 110 540 610" stroke="${accent}" stroke-width="18"/>`
    : `<defs><pattern id="scan" width="12" height="12" patternUnits="userSpaceOnUse"><path d="M0 2h12" stroke="${accent}" stroke-width="4" opacity=".55"/></pattern></defs><rect x="75" y="75" width="1050" height="570" fill="${muted}" stroke="${fg}" stroke-width="14"/><rect x="75" y="75" width="1050" height="570" fill="url(#scan)"/>`;
  const effectLabel = capability === "add_screen_fx" && request.effect ? ` / ${request.effect.toUpperCase()}` : "";
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 720" role="img" aria-label="${xml(subject)}"><rect width="1200" height="720" fill="${bg}"/>${motif}<rect x="40" y="620" width="1120" height="70" fill="${bg}" opacity=".9"/>${boundedText(`${label}${effectLabel}`, { x: 60, y: 668, fontSize: 28, maxWidth: 1080, fill: fg })}</svg>`;
}

/** Compile the provider-free static Bench projection without embedding or persisting it. */
export function compileLocalBenchSvg(designSystem: DesignSystem, request: CreativeAssetRequest): {
  svg: string;
  subject: string;
  sourceDigest: string;
} {
  const subject = safeCreativeAssetSubject(request.subject);
  if (!subject) throw new Error("Creative asset subject cannot be empty.");
  const colors: CreativePalette = [
    designSystem.tokens.color.bg.hex,
    designSystem.tokens.color.fg.hex,
    designSystem.tokens.color.accent.hex,
    designSystem.tokens.color.muted.hex,
  ];
  const svg = benchFallbackSvg({ ...request, subject }, subject, colors);
  assertCreativeAssetSvgGlyphBounds(svg);
  return {
    svg,
    subject,
    sourceDigest: `sha256:${createHash("sha256").update(svg).digest("hex")}`,
  };
}

export function createLocalCreativeAssetSurface(designSystem: DesignSystem, maxAssets = 4): LocalCreativeAssetSurface {
  const assets: GeneratedV7CreativeAsset[] = [];
  const colors: CreativePalette = [
    designSystem.tokens.color.bg.hex,
    designSystem.tokens.color.fg.hex,
    designSystem.tokens.color.accent.hex,
    designSystem.tokens.color.muted.hex,
  ];
  return {
    assets,
    generator: {
      async generate(request) {
        const subject = safeCreativeAssetSubject(request.subject);
        if (subject.length < 1) throw new Error("Creative asset subject cannot be empty.");
        const id = assetId({ ...request, subject }, designSystem.meta.archetypeId);
        const existing = assets.find((asset) => asset.id === id);
        if (existing) return existing;
        if (assets.length >= maxAssets) throw new Error(`The v7 creative asset budget of ${maxAssets} has been exhausted.`);
        const svg = benchFallbackSvg(request, subject, colors);
        assertCreativeAssetSvgGlyphBounds(svg);
        const asset: GeneratedV7CreativeAsset = {
          id,
          kind: "illustration",
          src: dataSvg(svg),
          mimeType: "image/svg+xml",
          width: 1200,
          height: 720,
          description: `${capabilityNoun(request.capability)} for ${subject}`,
          altRequired: true,
          semantics: creativeCapabilitySemantics(request.capability),
          lifecycle: "authored-fallback",
          provenance: {
            origin: "v7-local-creative",
            capability: request.capability,
            sourceDigest: `sha256:${createHash("sha256").update(svg).digest("hex")}`,
          },
        };
        assets.push(asset);
        return asset;
      },
    },
  };
}

export function createDavinciBenchAssetSurface(
  executor: DavinciBenchExecutor,
  workspaceId: string,
  maxAssets = 4,
): LocalCreativeAssetSurface {
  const assets: GeneratedV7CreativeAsset[] = [];
  let generatedCount = 0;
  const surface: LocalCreativeAssetSurface = {
    assets,
    generator: {
      async generate(request) {
        const subject = safeCreativeAssetSubject(request.subject);
        if (!subject) throw new Error("Davinci Bench subject cannot be empty.");
        const normalized = { ...request, subject };
        const id = assetId(normalized, workspaceId);
        const existing = assets.find((asset) => asset.id === id);
        if (existing) return existing;
        if (generatedCount >= maxAssets) throw new Error(`The Davinci Bench asset budget of ${maxAssets} has been exhausted.`);
        const output = await executor.execute(normalized);
        if (output.mimeType === "text/html" || /^\s*</.test(output.src) && !output.src.startsWith("data:")) {
          throw new Error("Davinci Bench returned executable or raw markup; v7 accepts typed media assets only.");
        }
        if (!/^sha256:[a-f0-9]{64}$/.test(output.sourceDigest)) {
          throw new Error("Davinci Bench output is missing a valid source digest.");
        }
        const animation = output.kind === "animation" ? output : undefined;
        if (animation && !/^sha256:[a-f0-9]{64}$/.test(animation.poster.sourceDigest)) {
          throw new Error("Davinci Bench animation poster is missing a valid source digest.");
        }
        if (animation && (
          !/^\/(?!\/)[^?#]*\.lottie(?:[?#].*)?$/i.test(animation.src) ||
          animation.mimeType !== "application/zip+dotlottie" ||
          !Number.isInteger(animation.width) || animation.width < 1 || animation.width > 20_000 ||
          !Number.isInteger(animation.height) || animation.height < 1 || animation.height > 20_000 ||
          typeof animation.playback.autoplay !== "boolean" ||
          typeof animation.playback.loop !== "boolean" ||
          (animation.playback.stateMachineId !== undefined && !/^[A-Za-z][A-Za-z0-9_.-]{0,63}$/.test(animation.playback.stateMachineId))
        )) {
          throw new Error("Davinci Bench animation does not satisfy the governed dotLottie contract.");
        }
        const durablePosterSource = animation && (
          /^\/(?!\/)/.test(animation.poster.src) ||
          /^data:image\/(?:svg\+xml|png|jpeg|webp|gif|avif);base64,[A-Za-z0-9+/=]+$/.test(animation.poster.src)
        );
        if (animation && (
          !durablePosterSource ||
          animation.poster.mimeType === "text/html" ||
          /^\s*</.test(animation.poster.src) && !animation.poster.src.startsWith("data:") ||
          !Number.isInteger(animation.poster.width) || animation.poster.width < 1 || animation.poster.width > 20_000 ||
          !Number.isInteger(animation.poster.height) || animation.poster.height < 1 || animation.poster.height > 20_000
        )) {
          throw new Error("Davinci Bench animation is missing a safe durable poster.");
        }
        const posterId = animation ? `${id}_poster` : undefined;
        if (animation && posterId) {
          assets.push({
            id: posterId,
            kind: animation.poster.kind,
            src: animation.poster.src,
            ...(animation.poster.mimeType ? { mimeType: animation.poster.mimeType } : {}),
            width: animation.poster.width,
            height: animation.poster.height,
            lifecycle: animation.lifecycle,
            description: `Poster frame — ${capabilityNoun(request.capability)} for ${subject}`,
            altRequired: false,
            semantics: creativeCapabilitySemantics(request.capability),
            provenance: {
              origin: "davinci-bench",
              capability: request.capability,
              sourceDigest: animation.poster.sourceDigest,
            },
          });
        }
        const asset: GeneratedV7CreativeAsset = {
          id,
          kind: output.kind,
          src: output.src,
          ...(output.mimeType ? { mimeType: output.mimeType } : {}),
          ...(output.width ? { width: output.width } : {}),
          ...(output.height ? { height: output.height } : {}),
          lifecycle: output.lifecycle,
          description: `${capabilityNoun(request.capability)} for ${subject}`,
          altRequired: true,
          semantics: creativeCapabilitySemantics(request.capability),
          ...(animation && posterId ? { animation: {
            format: "dotlottie" as const,
            posterAssetId: posterId,
            autoplay: animation.playback.autoplay,
            loop: animation.playback.loop,
            reducedMotion: "poster" as const,
            ...(animation.playback.stateMachineId ? { stateMachineId: animation.playback.stateMachineId } : {}),
          } } : {}),
          provenance: {
            origin: "davinci-bench",
            capability: request.capability,
            sourceDigest: output.sourceDigest,
          },
        };
        assets.push(asset);
        generatedCount += 1;
        return asset;
      },
    },
  };
  if ("commit" in executor && typeof executor.commit === "function") {
    surface.commitReferencedAssets = async (assetIds) => {
      const selected = new Set(assetIds);
      const sources = assets
        .filter((asset) => selected.has(asset.id) && asset.kind !== "animation")
        .map((asset) => asset.src);
      for (const asset of assets) {
        if (asset.kind !== "animation" || !selected.has(asset.id)) continue;
        sources.push(asset.src);
      }
      await (executor as CommitableDavinciBenchExecutor).commit(sources);
    };
  }
  return surface;
}

/** Rebuild durable local-creative assets after a source-controlled renderer repair. Stable subjects
 * retain their asset IDs; unchanged SVG programs remain byte-identical. */
export async function refreshLocalCreativeAssets(
  designSystem: DesignSystem,
  assets: readonly RenderableV7Asset[],
): Promise<RenderableV7Asset[]> {
  const local = assets.filter((asset) => asset.provenance?.origin === "v7-local-creative");
  const surface = createLocalCreativeAssetSurface(designSystem, Math.max(4, local.length));
  const refreshed = new Map<string, RenderableV7Asset>();
  for (const asset of local) {
    const described = asset as RenderableV7Asset & Partial<Pick<AvailableAuthoringAsset, "description">>;
    const capability = asset.provenance?.capability;
    if (
      capability !== "generate_illustration"
      && capability !== "generate_cinemagraph"
      && capability !== "generate_ascii_motion"
      && capability !== "generate_ascii_art"
      && capability !== "add_screen_fx"
      && capability !== "add_lens"
      && capability !== "add_mirror_hero"
      && capability !== "add_interactive_character"
    ) continue;
    const prefix = `${capability} for `;
    if (!described.description?.startsWith(prefix)) continue;
    const declared = await surface.generator.generate({
      capability,
      subject: described.description.slice(prefix.length),
      alt: described.description.slice(prefix.length),
    });
    const generated = surface.assets.find((candidate) => candidate.id === declared.id);
    if (!generated) throw new Error(`Refreshed local asset ${asset.id} was not retained by its surface.`);
    if (generated.id !== asset.id) throw new Error(`Refreshed local asset identity drifted for ${asset.id}.`);
    refreshed.set(asset.id, generated);
  }
  return assets.map((asset) => refreshed.get(asset.id) ?? asset);
}
