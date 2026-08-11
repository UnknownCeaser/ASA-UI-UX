import { createHash } from "node:crypto";
import { createCanvas, loadImage } from "@napi-rs/canvas";
import { chromium } from "playwright";
import { installNetworkGuard } from "../assets/capture-html.js";
import type {
  DistinctivenessAssessment,
  VisualDistinctivenessAssessment,
  VisualDistinctivenessEvidence,
} from "./contracts.js";
import { assessVisualDistinctiveness } from "./artistry.js";
import { inspectV7GlyphBounds, type V7GlyphBoundsReport } from "./glyph-bounds.js";
import { inspectV7LayoutAlignment, type V7LayoutAlignmentReport } from "./layout-alignment.js";
import { inspectV7ScrollAffordance } from "./scroll-affordance.js";
import { inspectV7TextMeasure } from "./text-measure.js";
import { inspectV7BackdropContrast } from "./backdrop-contrast.js";

export type V7VisualViewportId = "narrow" | "medium" | "wide";

export interface V7VisualViewport {
  id: V7VisualViewportId;
  width: number;
  height: number;
}

export const V7_VISUAL_VIEWPORTS: readonly V7VisualViewport[] = [
  { id: "narrow", width: 390, height: 844 },
  { id: "medium", width: 768, height: 900 },
  { id: "wide", width: 1440, height: 1000 },
] as const;

export interface V7VisualCandidate {
  candidateId: string;
  archetypeId: string;
  registerId?: string;
  html: string;
  staticAssessment: DistinctivenessAssessment;
  verifierRubric: readonly string[];
}

export interface V7CapturedViewport {
  viewport: V7VisualViewport;
  png: Buffer;
  /** Complete page evidence for audit/replay; the fixed viewport PNG remains the distance input. */
  fullPagePng?: Buffer;
  evidenceNodes?: readonly V7CapturedEvidenceNode[];
  /** Every direct PageDocument node, used to build auditable whole-page review packets. */
  reviewSections?: readonly V7CapturedEvidenceNode[];
  /** Deterministic pre-capture glyph-ink and overlap inspection. Findings must be empty. */
  glyphBounds?: V7GlyphBoundsReport;
  /** Governed column-baseline and heading/body flow inspection. Findings must be empty. */
  layoutAlignment?: V7LayoutAlignmentReport;
}

export interface V7CapturedEvidenceNode {
  nodeId: string;
  png: Buffer;
}

export interface V7CapturedCandidate {
  candidateId: string;
  archetypeId: string;
  registerId?: string;
  captures: readonly V7CapturedViewport[];
}

export interface V7VisualJudgement {
  verifierScore: number;
  signatureLegibilityScore: number;
  genericityScore: number;
  /** Rubric-v2 calibration dimensions. Optional only for immutable rubric-v1 evidence. */
  hierarchyUsabilityScore?: number;
  responsiveCoherenceScore?: number;
  /** Model recommendation for calibration; source-controlled Phase 3 policy remains authoritative. */
  releaseRecommendation?: boolean;
  findings: readonly V7VisualFinding[];
  provenance?: V7VisualJudgeProvenance;
}

export interface V7VisualJudgeProvenance {
  judgeKind: "model" | "human";
  provider: string;
  modelId: string;
  api: string;
  rubricVersion: 1 | 2;
  promptDigest: string;
  judgedAt: string;
}

export interface V7VisualFinding {
  category: "signature" | "genericity" | "composition" | "responsive";
  severity: "major" | "minor";
  message: string;
  evidenceNodeIds: readonly string[];
  viewports: readonly V7VisualViewportId[];
  suggestedAction: "adjust_variant" | "adjust_props" | "move_node" | "revise_composition";
}

export interface V7VisualJudgementInput {
  candidate: V7VisualCandidate;
  captures: readonly V7CapturedViewport[];
  pairwiseArchetypeDistance: Readonly<Record<string, number>>;
}

export type V7VisualBatchJudge = (
  inputs: readonly V7VisualJudgementInput[],
) => Promise<ReadonlyMap<string, V7VisualJudgement>>;

export interface V7VisualJudge {
  (input: V7VisualJudgementInput): Promise<V7VisualJudgement>;
  /** Optional cost-optimized path. It must return one independent judgement for every input ID. */
  batch?: V7VisualBatchJudge;
}
export type V7CandidateCapturer = (
  candidates: readonly V7VisualCandidate[],
  viewports: readonly V7VisualViewport[],
) => Promise<readonly V7CapturedCandidate[]>;

export interface V7CaptureEvidence {
  viewport: V7VisualViewportId;
  width: number;
  height: number;
  digest: string;
  bytes: number;
  fullPage?: V7CaptureImageEvidence;
  evidenceNodes?: readonly (V7CaptureImageEvidence & { nodeId: string })[];
}

export interface V7CaptureImageEvidence {
  width: number;
  height: number;
  digest: string;
  bytes: number;
}

export interface V7PairwiseMeasurement {
  archetypeId: string;
  /** Strict aggregation: the least-distinct responsive view is the candidate's distance. */
  distance: number;
  byViewport: Readonly<Record<V7VisualViewportId, number>>;
}

export type V7VisualCandidateStatus = "pending_judgement" | "accepted" | "eliminated";

export interface V7VisualCandidateResult {
  candidateId: string;
  archetypeId: string;
  registerId?: string;
  status: V7VisualCandidateStatus;
  staticAssessment: DistinctivenessAssessment;
  captures: readonly V7CaptureEvidence[];
  pairwise: readonly V7PairwiseMeasurement[];
  judgement?: V7VisualJudgement;
  evidence?: VisualDistinctivenessEvidence;
  assessment?: VisualDistinctivenessAssessment;
}

export interface V7RenderedDistinctivenessReport {
  schemaVersion: 1 | 2 | 3;
  algorithm: "asa-structural-distance-v1";
  viewports: readonly V7VisualViewport[];
  candidates: readonly V7VisualCandidateResult[];
  acceptedCandidateIds: readonly string[];
  eliminatedCandidateIds: readonly string[];
  pendingCandidateIds: readonly string[];
  /** Comparison foils whose reprojection could not be captured; they lose by absence. */
  forfeitedCandidates?: readonly { candidateId: string; reason: string }[];
}

const SHA256_DIGEST = /^sha256:[a-f0-9]{64}$/;

function finiteUnit(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1;
}

function validCaptureImage(value: unknown): value is V7CaptureImageEvidence {
  if (!value || typeof value !== "object") return false;
  const image = value as Partial<V7CaptureImageEvidence>;
  return Number.isInteger(image.width) && image.width! > 0 && image.width! <= 20_000 &&
    Number.isInteger(image.height) && image.height! > 0 && image.height! <= 20_000 &&
    typeof image.digest === "string" && SHA256_DIGEST.test(image.digest) &&
    Number.isInteger(image.bytes) && image.bytes! >= 100 && image.bytes! <= 8_000_000;
}

function sameIds(actual: unknown, expected: readonly string[]): boolean {
  return Array.isArray(actual) && actual.length === expected.length &&
    new Set(actual).size === actual.length && expected.every((id) => actual.includes(id));
}

/** Runtime guard for direct persistence callers and immutable artifact reads. */
export function isV7RenderedDistinctivenessReport(value: unknown): value is V7RenderedDistinctivenessReport {
  if (!value || typeof value !== "object") return false;
  const report = value as Partial<V7RenderedDistinctivenessReport>;
  if ((report.schemaVersion !== 1 && report.schemaVersion !== 2 && report.schemaVersion !== 3) || report.algorithm !== "asa-structural-distance-v1" ||
      !Array.isArray(report.viewports) || !Array.isArray(report.candidates) ||
      report.candidates.length < 3 || report.candidates.length > 24) return false;
  if (report.viewports.length !== V7_VISUAL_VIEWPORTS.length || !V7_VISUAL_VIEWPORTS.every((expected) =>
    report.viewports!.some((viewport) => viewport.id === expected.id && viewport.width === expected.width && viewport.height === expected.height)
  )) return false;
  const ids = report.candidates.map((candidate) => candidate.candidateId);
  if (new Set(ids).size !== ids.length) return false;
  for (const candidate of report.candidates) {
    if (!candidate.candidateId || !candidate.archetypeId ||
        !["pending_judgement", "accepted", "eliminated"].includes(candidate.status) ||
        typeof candidate.staticAssessment?.passed !== "boolean" ||
        !Array.isArray(candidate.captures) || candidate.captures.length !== V7_VISUAL_VIEWPORTS.length ||
        !Array.isArray(candidate.pairwise) || candidate.pairwise.length < 2) return false;
    for (const expected of V7_VISUAL_VIEWPORTS) {
      const capture = candidate.captures.find((item: V7CaptureEvidence) => item.viewport === expected.id);
      if (!capture || capture.width !== expected.width || capture.height !== expected.height ||
          !SHA256_DIGEST.test(capture.digest) || !Number.isInteger(capture.bytes) || capture.bytes < 1) return false;
      if (report.schemaVersion === 3) {
        const nodeEvidence = capture.evidenceNodes as readonly (V7CaptureImageEvidence & { nodeId: string })[] | undefined;
        if (!capture.fullPage || !validCaptureImage(capture.fullPage) || capture.fullPage.width !== expected.width ||
            capture.fullPage.height < expected.height || !Array.isArray(nodeEvidence) ||
            nodeEvidence.length !== candidate.staticAssessment.evidenceNodeIds.length ||
            !nodeEvidence.every((item) => typeof item.nodeId === "string" &&
              candidate.staticAssessment.evidenceNodeIds.includes(item.nodeId) && validCaptureImage(item)) ||
            new Set(nodeEvidence.map((item) => item.nodeId)).size !== nodeEvidence.length) return false;
      }
    }
    for (const measurement of candidate.pairwise) {
      if (!measurement.archetypeId || !finiteUnit(measurement.distance) ||
          !V7_VISUAL_VIEWPORTS.every((viewport) => finiteUnit(measurement.byViewport[viewport.id]))) return false;
    }
    if (candidate.status === "pending_judgement") {
      if (candidate.judgement !== undefined || candidate.evidence !== undefined || candidate.assessment !== undefined) return false;
    } else {
      if (!candidate.evidence || !candidate.assessment ||
          candidate.evidence.candidateId !== candidate.candidateId ||
          candidate.assessment.candidateId !== candidate.candidateId ||
          !candidate.pairwise.every((measurement: V7PairwiseMeasurement) =>
            candidate.evidence!.pairwiseArchetypeDistance[measurement.archetypeId] === measurement.distance
          )) return false;
      if ((report.schemaVersion === 2 || report.schemaVersion === 3) && (!candidate.judgement || !isV7VisualJudgement(candidate.judgement))) return false;
      if (report.schemaVersion === 3 && !candidate.judgement?.provenance) return false;
      if (candidate.judgement && (
        candidate.judgement.verifierScore !== candidate.evidence.verifierScore ||
        candidate.judgement.signatureLegibilityScore !== candidate.evidence.signatureLegibilityScore ||
        candidate.judgement.genericityScore !== candidate.evidence.genericityScore ||
        candidate.judgement.findings.some((finding: V7VisualFinding) =>
          finding.evidenceNodeIds.some((id: string) => !candidate.staticAssessment.evidenceNodeIds.includes(id))
        )
      )) return false;
      const recomputed = assessVisualDistinctiveness(candidate.staticAssessment, candidate.evidence).assessment;
      if (recomputed.passed !== (candidate.status === "accepted") ||
          recomputed.passed !== candidate.assessment.passed ||
          recomputed.minimumPairwiseDistance !== candidate.assessment.minimumPairwiseDistance) return false;
    }
  }
  const accepted = report.candidates.filter((candidate) => candidate.status === "accepted").map((candidate) => candidate.candidateId);
  const eliminated = report.candidates.filter((candidate) => candidate.status === "eliminated").map((candidate) => candidate.candidateId);
  const pending = report.candidates.filter((candidate) => candidate.status === "pending_judgement").map((candidate) => candidate.candidateId);
  return sameIds(report.acceptedCandidateIds, accepted) && sameIds(report.eliminatedCandidateIds, eliminated) &&
    sameIds(report.pendingCandidateIds, pending);
}

function digest(buffer: Buffer): string {
  return `sha256:${createHash("sha256").update(buffer).digest("hex")}`;
}

async function captureImageEvidence(png: Buffer): Promise<V7CaptureImageEvidence> {
  const image = await loadImage(png);
  return { width: image.width, height: image.height, digest: digest(png), bytes: png.byteLength };
}

function roundDistance(value: number): number {
  return Math.round(Math.max(0, Math.min(1, value)) * 10_000) / 10_000;
}

interface ImageFeatures {
  luminance: Float32Array;
  chromaA: Float32Array;
  chromaB: Float32Array;
  edgeX: Float32Array;
  edgeY: Float32Array;
}

const FEATURE_WIDTH = 64;
const FEATURE_HEIGHT = 64;

async function imageFeatures(png: Buffer): Promise<ImageFeatures> {
  const image = await loadImage(png);
  const canvas = createCanvas(FEATURE_WIDTH, FEATURE_HEIGHT);
  const context = canvas.getContext("2d");
  context.drawImage(image, 0, 0, FEATURE_WIDTH, FEATURE_HEIGHT);
  const pixels = context.getImageData(0, 0, FEATURE_WIDTH, FEATURE_HEIGHT).data;
  const size = FEATURE_WIDTH * FEATURE_HEIGHT;
  const luminance = new Float32Array(size);
  const chromaA = new Float32Array(size);
  const chromaB = new Float32Array(size);
  for (let index = 0; index < size; index++) {
    const offset = index * 4;
    const red = pixels[offset]! / 255;
    const green = pixels[offset + 1]! / 255;
    const blue = pixels[offset + 2]! / 255;
    luminance[index] = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    chromaA[index] = (red - green + 1) / 2;
    chromaB[index] = (blue - green + 1) / 2;
  }
  const edgeX = new Float32Array(size);
  const edgeY = new Float32Array(size);
  for (let y = 0; y < FEATURE_HEIGHT; y++) {
    for (let x = 0; x < FEATURE_WIDTH; x++) {
      const index = y * FEATURE_WIDTH + x;
      const left = luminance[y * FEATURE_WIDTH + Math.max(0, x - 1)]!;
      const right = luminance[y * FEATURE_WIDTH + Math.min(FEATURE_WIDTH - 1, x + 1)]!;
      const top = luminance[Math.max(0, y - 1) * FEATURE_WIDTH + x]!;
      const bottom = luminance[Math.min(FEATURE_HEIGHT - 1, y + 1) * FEATURE_WIDTH + x]!;
      edgeX[index] = (right - left) / 2;
      edgeY[index] = (bottom - top) / 2;
    }
  }
  return { luminance, chromaA, chromaB, edgeX, edgeY };
}

/**
 * A bounded perceptual distance designed for archetype comparison, not screenshot regression.
 * Structural edge displacement owns 82% of the score, so a palette swap alone cannot clear the
 * product's 0.20 distinctiveness threshold. Tone and chroma catch meaningful surface divergence.
 */
export async function structuralImageDistance(left: Buffer, right: Buffer): Promise<number> {
  const [a, b] = await Promise.all([imageFeatures(left), imageFeatures(right)]);
  let edge = 0;
  let silhouette = 0;
  let tone = 0;
  let chroma = 0;
  const meanA = a.luminance.reduce((sum, value) => sum + value, 0) / a.luminance.length;
  const meanB = b.luminance.reduce((sum, value) => sum + value, 0) / b.luminance.length;
  for (let index = 0; index < a.luminance.length; index++) {
    const edgeX = Math.min(1, Math.abs(Math.abs(a.edgeX[index]!) - Math.abs(b.edgeX[index]!)) * 24);
    const edgeY = Math.min(1, Math.abs(Math.abs(a.edgeY[index]!) - Math.abs(b.edgeY[index]!)) * 24);
    edge += (edgeX + edgeY) / 2;
    silhouette += Math.min(1, Math.abs(
      Math.abs(a.luminance[index]! - meanA) - Math.abs(b.luminance[index]! - meanB),
    ) * 2);
    tone += Math.abs(a.luminance[index]! - b.luminance[index]!);
    chroma += (Math.abs(a.chromaA[index]! - b.chromaA[index]!) + Math.abs(a.chromaB[index]! - b.chromaB[index]!)) / 2;
  }
  const count = a.luminance.length;
  return roundDistance(0.22 * edge / count + 0.60 * silhouette / count + 0.10 * tone / count + 0.08 * chroma / count);
}

async function assertLocalRenderSmoke(
  page: import("playwright").Page,
  candidate: V7VisualCandidate,
  viewport: V7VisualViewport,
): Promise<{ glyphBounds: V7GlyphBoundsReport; layoutAlignment: V7LayoutAlignmentReport }> {
  // tsx/esbuild annotates nested browser helpers with this no-op; Playwright's isolated world does not.
  await page.evaluate("globalThis.__name ||= function(target){ return target; };");
  const glyphReport = await page.evaluate(inspectV7GlyphBounds, {
    rootSelector: ".asa-v7-page",
    tolerance: 1,
    maximumFindings: 100,
  });
  const glyphFinding = glyphReport.findings[0];
  if (glyphFinding) {
    const other = glyphFinding.other ? ` against ${glyphFinding.other}` : "";
    const overlap = glyphFinding.overlap
      ? ` at ${glyphFinding.overlap.left},${glyphFinding.overlap.top}..${glyphFinding.overlap.right},${glyphFinding.overlap.bottom}`
      : "";
    const bounds = glyphFinding.boundary
      ? ` glyph=${glyphFinding.glyph.left},${glyphFinding.glyph.top}..${glyphFinding.glyph.right},${glyphFinding.glyph.bottom} boundary=${glyphFinding.boundary.left},${glyphFinding.boundary.top}..${glyphFinding.boundary.right},${glyphFinding.boundary.bottom}`
      : "";
    const clearance = glyphFinding.clearance === undefined
      ? ""
      : ` clearance=${glyphFinding.clearance}px expected>=${glyphFinding.expectedClearance}px`;
    throw new Error(`${candidate.candidateId}/${viewport.id}: ${glyphFinding.kind} for ${glyphFinding.owner}${other} (${JSON.stringify(glyphFinding.text)}${glyphFinding.otherText ? ` / ${JSON.stringify(glyphFinding.otherText)}` : ""})${overlap}${bounds}${clearance}.`);
  }
  const layoutAlignment = await page.evaluate(inspectV7LayoutAlignment, {
    rootSelector: ".asa-v7-page",
    tolerance: 4,
    maximumFindings: 100,
  });
  const alignmentFinding = layoutAlignment.findings[0];
  if (alignmentFinding) {
    const other = alignmentFinding.other ? ` against ${alignmentFinding.other}` : "";
    throw new Error(`${candidate.candidateId}/${viewport.id}: ${alignmentFinding.kind} for ${alignmentFinding.owner}${other} in ${alignmentFinding.container} (actual=${alignmentFinding.actual}, expected=${alignmentFinding.expected}, delta=${alignmentFinding.delta}).`);
  }
  // Round 8: glyph-bounds rightly exempts ink inside a designed scroll container, which meant a strip
  // hiding a caption behind an affordance-free edge passed capture and failed the blinded board. The
  // exemption is now conditional: a scroller must LOOK scrollable in a still frame.
  const scrollAffordance = await page.evaluate(inspectV7ScrollAffordance);
  const scrollFinding = scrollAffordance.findings[0];
  if (scrollFinding) {
    throw new Error(`${candidate.candidateId}/${viewport.id}: ${scrollFinding.kind} for ${scrollFinding.owner} (${scrollFinding.detail}).`);
  }
  // Round 9: a gallery caption rendered one character per line — legal ink, unreadable page. The
  // measure contract is one invariant, not another bespoke component check.
  const textMeasure = await page.evaluate(inspectV7TextMeasure, {});
  const measureFinding = textMeasure.findings[0];
  if (measureFinding) {
    throw new Error(`${candidate.candidateId}/${viewport.id}: ${measureFinding.kind} for ${measureFinding.owner} (${JSON.stringify(measureFinding.text)} wraps to ${measureFinding.lineCount} lines in a ${measureFinding.measureEm}em measure).`);
  }
  // Round 10: the atrium hero shipped white copy near 2:1 over pale chrome behind a correctly
  // rendered scrim. Scrim presence was enforced; sufficiency is only decidable from pixels.
  const backdropContrast = await page.evaluate(inspectV7BackdropContrast, {});
  const backdropFinding = backdropContrast.findings[0];
  if (backdropFinding) {
    const against = backdropFinding.kind === "surface-contrast"
      ? `against its composed surface (${backdropFinding.scrim}), under the ${backdropFinding.minimumContrast}:1 floor — choose a surface whose ink clears the floor, or drop the mark`
      : `against its background image over ${Math.round(backdropFinding.shortfallShare * 100)}% of its footprint, under the ${backdropFinding.minimumContrast}:1 floor with scrim "${backdropFinding.scrim}" — raise the scrim or move the copy off the image`;
    throw new Error(`${candidate.candidateId}/${viewport.id}: ${backdropFinding.kind} for ${backdropFinding.owner} (${JSON.stringify(backdropFinding.text)} reads at ${backdropFinding.contrast}:1 ${against}).`);
  }
  const result = await page.evaluate(({ archetypeId, evidenceNodeIds }) => {
    const visible = (element: HTMLElement): boolean => {
      const style = getComputedStyle(element);
      const box = element.getBoundingClientRect();
      return style.display !== "none" && style.visibility !== "hidden" && Number(style.opacity) > 0 && box.width > 0 && box.height > 0;
    };
    const parseRgb = (value: string): [number, number, number, number] | undefined => {
      const srgb = value.match(/^color\(srgb\s+([\d.-]+)\s+([\d.-]+)\s+([\d.-]+)(?:\s*\/\s*([\d.-]+))?\)$/);
      if (srgb) {
        return [Number(srgb[1]) * 255, Number(srgb[2]) * 255, Number(srgb[3]) * 255, Number(srgb[4] ?? 1)];
      }
      const parts = value.match(/[\d.]+/g)?.map(Number);
      if (!parts || parts.length < 3) return undefined;
      return [parts[0]!, parts[1]!, parts[2]!, parts[3] ?? 1];
    };
    const luminance = ([red, green, blue]: [number, number, number, number]): number => {
      const channels = [red, green, blue].map((channel) => {
        const normalized = channel / 255;
        return normalized <= .04045 ? normalized / 12.92 : ((normalized + .055) / 1.055) ** 2.4;
      });
      return .2126 * channels[0]! + .7152 * channels[1]! + .0722 * channels[2]!;
    };
    const contrastRatio = (left: [number, number, number, number], right: [number, number, number, number]): number => {
      const values = [luminance(left), luminance(right)].sort((a, b) => b - a);
      return (values[0]! + .05) / (values[1]! + .05);
    };
    // Returns the surface AND its owner, because the failure message must print what the ratio
    // actually used. r13's mercury refusal printed the element's own transparent backgroundColor,
    // which sent the whole investigation hunting a missing background while the real defect was an
    // opaque fg-colored ancestor three levels up. A gate that misreports its own measurement costs
    // more than the defect it caught.
    const background = (element: HTMLElement): { rgb: [number, number, number, number]; css: string; owner: string } | undefined => {
      let current: HTMLElement | null = element;
      while (current) {
        const css = getComputedStyle(current).backgroundColor;
        const parsed = parseRgb(css);
        if (parsed && parsed[3] >= .95) {
          return { rgb: parsed, css, owner: [current.tagName.toLowerCase(), ...current.classList].join(".") };
        }
        current = current.parentElement;
      }
      const bodyCss = getComputedStyle(document.body).backgroundColor;
      const parsed = parseRgb(bodyCss);
      return parsed ? { rgb: parsed, css: bodyCss, owner: "body" } : undefined;
    };
    const criticalSelector = [
      ".asa-v7-nav-links a", ".asa-v7-editorial-folio > *", ".asa-v7-hero h1", ".asa-v7-lede",
      ".asa-v7-editorialmasthead h1", ".asa-v7-editorial-deck", ".asa-v7-ticker li", ".asa-v7-ticker span",
      ".asa-v7-metric strong", ".asa-v7-metric span", ".asa-v7-telemetryrail h2",
      ".asa-v7-telemetryrail dt", ".asa-v7-telemetryrail dd", ".asa-v7-scene-caption h2",
      ".asa-v7-flowfield h2", ".asa-v7-flow-copy", ".asa-v7-signalframe h2", ".asa-v7-signal-message",
    ].join(",");
    const critical = [...document.querySelectorAll<HTMLElement>(criticalSelector)].filter(visible);
    for (const element of critical) {
      const box = element.getBoundingClientRect();
      if (box.left < -1 || box.right > window.innerWidth + 1) {
        return { error: `${element.tagName.toLowerCase()} critical text clips horizontally (${box.left.toFixed(1)}..${box.right.toFixed(1)})` };
      }
      if (element.scrollWidth > element.clientWidth + 1) {
        return { error: `${element.tagName.toLowerCase()} critical text exceeds its horizontal content box (${element.scrollWidth} > ${element.clientWidth})` };
      }
      const foreground = parseRgb(getComputedStyle(element).color);
      const surface = background(element);
      if (foreground && surface) {
        const style = getComputedStyle(element);
        const large = Number.parseFloat(style.fontSize) >= 24 || (Number.parseFloat(style.fontSize) >= 18 && Number(style.fontWeight) >= 700);
        const required = large ? 3 : 4.5;
        const actual = contrastRatio(foreground, surface.rgb);
        if (actual + .01 < required) {
          const identity = [element.tagName.toLowerCase(), ...element.classList].join(".");
          return { error: `${identity} contrast ${actual.toFixed(2)} < ${required} (${style.color} on ${surface.css} from ${surface.owner})` };
        }
      }
      const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const value = node.textContent ?? "";
        for (const match of value.matchAll(/[\p{L}\p{N}]{4,}/gu)) {
          const range = document.createRange();
          range.setStart(node, match.index!);
          range.setEnd(node, match.index! + match[0].length);
          if (range.getClientRects().length > 1) {
            const identity = [element.tagName.toLowerCase(), ...element.classList].join(".");
            return { error: `${identity} word "${match[0]}" fragments across lines` };
          }
        }
      }
      const contentRange = document.createRange();
      contentRange.selectNodeContents(element);
      const textRects = [...contentRange.getClientRects()].filter((rect) => rect.width > 0 && rect.height > 0);
      for (const rect of textRects) {
        if (rect.left < -1 || rect.right > window.innerWidth + 1) {
          return { error: `${element.tagName.toLowerCase()} glyphs clip at the viewport edge (${rect.left.toFixed(1)}..${rect.right.toFixed(1)})` };
        }
        let ancestor: HTMLElement | null = element;
        while (ancestor) {
          const ancestorStyle = getComputedStyle(ancestor);
          const clipsX = /^(?:hidden|clip|auto|scroll)$/.test(ancestorStyle.overflowX);
          const clipsY = /^(?:hidden|clip|auto|scroll)$/.test(ancestorStyle.overflowY);
          if (clipsX || clipsY) {
            const ancestorBox = ancestor.getBoundingClientRect();
            if ((clipsX && (rect.left < ancestorBox.left - 1 || rect.right > ancestorBox.right + 1)) ||
                (clipsY && (rect.top < ancestorBox.top - 1 || rect.bottom > ancestorBox.bottom + 1))) {
              return { error: `${element.tagName.toLowerCase()} glyphs are clipped by ${ancestor.className || ancestor.tagName.toLowerCase()} (text ${rect.left.toFixed(1)},${rect.top.toFixed(1)}..${rect.right.toFixed(1)},${rect.bottom.toFixed(1)}; box ${ancestorBox.left.toFixed(1)},${ancestorBox.top.toFixed(1)}..${ancestorBox.right.toFixed(1)},${ancestorBox.bottom.toFixed(1)})` };
            }
          }
          ancestor = ancestor.parentElement;
        }
      }
    }
    const visitorText = [...document.querySelectorAll<HTMLElement>(
      ".asa-v7-page h1,.asa-v7-page h2,.asa-v7-page h3,.asa-v7-page p,.asa-v7-page a,.asa-v7-page button,.asa-v7-page li,.asa-v7-page strong,.asa-v7-page small,.asa-v7-page dt,.asa-v7-page dd"
    )].filter((element) => visible(element) && !element.closest(".asa-v7-visually-hidden,[aria-hidden='true'],[data-asa-register-ornament]"));
    for (const element of visitorText) {
      const style = getComputedStyle(element);
      const clipsX = /^(?:hidden|clip)$/.test(style.overflowX);
      const clipsY = /^(?:hidden|clip)$/.test(style.overflowY);
      if (clipsX && element.scrollWidth > element.clientWidth + 1) {
        return { error: `${element.tagName.toLowerCase()} visitor text clips horizontally inside its content box (${element.scrollWidth} > ${element.clientWidth})` };
      }
      if (clipsY && element.scrollHeight > element.clientHeight + 1) {
        return { error: `${element.tagName.toLowerCase()} visitor text clips vertically inside its content box (${element.scrollHeight} > ${element.clientHeight})` };
      }
      const range = document.createRange();
      range.selectNodeContents(element);
      for (const rect of [...range.getClientRects()].filter((item) => item.width > 0 && item.height > 0)) {
        let ancestor: HTMLElement | null = element.parentElement;
        while (ancestor && ancestor !== document.body) {
          const ancestorStyle = getComputedStyle(ancestor);
          const ancestorClipsX = /^(?:hidden|clip)$/.test(ancestorStyle.overflowX);
          const ancestorClipsY = /^(?:hidden|clip)$/.test(ancestorStyle.overflowY);
          if (ancestorClipsX || ancestorClipsY) {
            const box = ancestor.getBoundingClientRect();
            if ((ancestorClipsX && (rect.left < box.left - 1 || rect.right > box.right + 1)) ||
                (ancestorClipsY && (rect.top < box.top - 1 || rect.bottom > box.bottom + 1))) {
              return { error: `${element.tagName.toLowerCase()} visitor text "${(element.textContent ?? "").trim().replace(/\s+/g, " ").slice(0, 80)}" is clipped by ${ancestor.className || ancestor.tagName.toLowerCase()} (text ${rect.left.toFixed(1)},${rect.top.toFixed(1)}..${rect.right.toFixed(1)},${rect.bottom.toFixed(1)}; box ${box.left.toFixed(1)},${box.top.toFixed(1)}..${box.right.toFixed(1)},${box.bottom.toFixed(1)})` };
            }
          }
          ancestor = ancestor.parentElement;
        }
      }
    }
    for (const element of [...document.querySelectorAll<HTMLElement>(".asa-v7-nav-links span")].filter(visible)) {
      const foreground = parseRgb(getComputedStyle(element).color);
      const surface = background(element);
      if (foreground && surface) {
        const actual = contrastRatio(foreground, surface.rgb);
        if (actual + .01 < 4.5) return { error: `navigation index contrast ${actual.toFixed(2)} < 4.5 (${getComputedStyle(element).color} on ${surface.css} from ${surface.owner})` };
      }
    }
    for (const heading of [...document.querySelectorAll<HTMLElement>(".asa-v7-hero h1,.asa-v7-editorialmasthead h1")].filter(visible)) {
      const range = document.createRange();
      range.selectNodeContents(heading);
      const lines = [...range.getClientRects()].sort((left, right) => left.top - right.top || left.left - right.left);
      for (let index = 1; index < lines.length; index += 1) {
        const prior = lines[index - 1]!;
        const current = lines[index]!;
        if (current.top < prior.bottom - Math.min(prior.height, current.height) * .18) {
          return { error: `display lines collide by ${(prior.bottom - current.top).toFixed(1)}px` };
        }
      }
    }
    for (const item of [...document.querySelectorAll<HTMLElement>(".asa-v7-feature-list>li")].filter(visible)) {
      const heading = item.querySelector<HTMLElement>("h3");
      const body = item.querySelector<HTMLElement>("p");
      if (!heading || !body || !visible(heading) || !visible(body)) continue;
      const itemBox = item.getBoundingClientRect();
      for (const copy of [heading, body]) {
        const range = document.createRange();
        range.selectNodeContents(copy);
        for (const copyBox of [...range.getClientRects()]) {
          if (copyBox.left < itemBox.left - 1 || copyBox.right > itemBox.right + 1 ||
              copyBox.top < itemBox.top - 1 || copyBox.bottom > itemBox.bottom + 1) {
            return { error: `feature ${copy.tagName.toLowerCase()} escapes its card boundary` };
          }
        }
      }
      const headingBox = heading.getBoundingClientRect();
      const bodyBox = body.getBoundingClientRect();
      const overlapX = Math.min(headingBox.right, bodyBox.right) - Math.max(headingBox.left, bodyBox.left);
      const overlapY = Math.min(headingBox.bottom, bodyBox.bottom) - Math.max(headingBox.top, bodyBox.top);
      if (overlapX > 1 && overlapY > 1) return { error: "feature heading and description collide" };
    }
    for (const intro of [...document.querySelectorAll<HTMLElement>(".asa-v7-story-index-intro")].filter(visible)) {
      const heading = intro.querySelector<HTMLElement>("h2");
      const body = intro.querySelector<HTMLElement>("p");
      if (!heading || !body || !visible(heading) || !visible(body)) continue;
      const headingBox = heading.getBoundingClientRect();
      const bodyBox = body.getBoundingClientRect();
      const overlapX = Math.min(headingBox.right, bodyBox.right) - Math.max(headingBox.left, bodyBox.left);
      const overlapY = Math.min(headingBox.bottom, bodyBox.bottom) - Math.max(headingBox.top, bodyBox.top);
      if (overlapX > 1 && overlapY > 1) return { error: "story index heading and description collide" };
    }
    const root = document.querySelector<HTMLElement>(".asa-v7-page");
    if (!root) return { error: "missing .asa-v7-page root" };
    if (root.dataset.asaArchetype !== archetypeId) {
      return { error: `expected archetype ${archetypeId}, received ${root.dataset.asaArchetype ?? "none"}` };
    }
    const sections = [...root.querySelectorAll<HTMLElement>(":scope > [data-asa-node]")];
    if (sections.length < 4 || new Set(sections.map((section) => section.dataset.asaNode)).size !== sections.length) {
      return { error: "whole-page evidence requires at least four unique top-level component nodes" };
    }
    for (const section of sections) {
      const box = section.getBoundingClientRect();
      if (!visible(section) || box.width < 1 || box.height < 1) {
        return { error: `top-level section ${section.dataset.asaNode ?? "unknown"} has no visible rendered box` };
      }
      if (box.left < -1 || box.right > window.innerWidth + 1) {
        return { error: `top-level section ${section.dataset.asaNode ?? "unknown"} escapes horizontally (${box.left.toFixed(1)}..${box.right.toFixed(1)})` };
      }
    }
    const footer = root.querySelector<HTMLElement>(":scope > footer[data-asa-node]");
    if (!footer) return { error: "whole-page evidence requires a top-level footer" };
    const footerBox = footer.getBoundingClientRect();
    if (footerBox.bottom > document.documentElement.scrollHeight + 1) {
      return { error: `footer is not reachable within the document scroll extent (${footerBox.bottom.toFixed(1)} > ${document.documentElement.scrollHeight})` };
    }
    const overlaps = (left: DOMRect, right: DOMRect): boolean =>
      Math.min(left.right, right.right) - Math.max(left.left, right.left) > 1 &&
      Math.min(left.bottom, right.bottom) - Math.max(left.top, right.top) > 1;
    const footerBrand = footer.querySelector<HTMLElement>(".asa-v7-footer-brand strong");
    if (footerBrand) {
      const brandBox = footerBrand.getBoundingClientRect();
      for (const label of [...footer.querySelectorAll<HTMLElement>(".asa-v7-footer-groups h2,.asa-v7-footer-groups a")].filter(visible)) {
        if (overlaps(brandBox, label.getBoundingClientRect())) return { error: `footer brand collides with ${label.textContent?.trim() || label.tagName.toLowerCase()}` };
      }
    }
    for (const article of [...root.querySelectorAll<HTMLElement>(".asa-v7-story-list article")].filter(visible)) {
      const heading = article.querySelector<HTMLElement>("h3");
      const body = article.querySelector<HTMLElement>("p");
      if (heading && body && visible(heading) && visible(body) && overlaps(heading.getBoundingClientRect(), body.getBoundingClientRect())) {
        return { error: "story heading and description collide" };
      }
    }
    if (root.dataset.asaArchetype === "swiss-modernist") {
      const featureGrid = root.querySelector<HTMLElement>(".asa-v7-featuregrid");
      if (featureGrid) {
        const pseudo = getComputedStyle(featureGrid, "::before");
        const left = Number.parseFloat(pseudo.left);
        const width = Number.parseFloat(pseudo.width);
        if (pseudo.content !== "none" && Number.isFinite(left) && Number.isFinite(width) && width > 0) {
          const featureBox = featureGrid.getBoundingClientRect();
          const rail = new DOMRect(featureBox.left + left, featureBox.top, width, featureBox.height);
          for (const copy of [...featureGrid.querySelectorAll<HTMLElement>("h2,h3,p")].filter(visible)) {
            const range = document.createRange();
            range.selectNodeContents(copy);
            if ([...range.getClientRects()].some((rect) => overlaps(rail, rect))) return { error: `Swiss feature rail collides with ${copy.tagName.toLowerCase()} copy` };
          }
        }
      }
    }
    if (window.scrollX !== 0 || window.scrollY !== 0) {
      return { error: `capture viewport is offset at ${window.scrollX},${window.scrollY}` };
    }
    if (root.dataset.asaArchetype === "swiss-modernist") {
      const hero = root.querySelector<HTMLElement>(".asa-v7-hero");
      if (hero) {
        const pseudo = getComputedStyle(hero, "::before");
        const left = Number.parseFloat(pseudo.left);
        const width = Number.parseFloat(pseudo.width);
        if (pseudo.content !== "none" && Number.isFinite(left) && Number.isFinite(width) && width > 0) {
          const heroBox = hero.getBoundingClientRect();
          const barLeft = heroBox.left + left;
          const barRight = barLeft + width;
          const heroCopy = [...hero.querySelectorAll<HTMLElement>("h1,.asa-v7-eyebrow,.asa-v7-lede,.asa-v7-actions")].filter(visible);
          for (const copy of heroCopy) {
            const range = document.createRange();
            range.selectNodeContents(copy);
            for (const copyBox of [...range.getClientRects()]) {
              if (Math.min(barRight, copyBox.right) - Math.max(barLeft, copyBox.left) > 1) {
                return { error: `Swiss construction rule collides with ${copy.tagName.toLowerCase()} copy` };
              }
            }
          }
        }
      }
    }
    if (root.dataset.asaArchetype === "art-deco-luxe") {
      const heroCopy = root.querySelector<HTMLElement>(".asa-v7-hero-copy");
      const heading = heroCopy?.querySelector<HTMLElement>("h1");
      if (heroCopy && heading && visible(heroCopy) && visible(heading)) {
        const container = heroCopy.getBoundingClientRect();
        const range = document.createRange();
        range.selectNodeContents(heading);
        for (const rect of [...range.getClientRects()]) {
          if (rect.left < container.left - 3 || rect.right > container.right + 3) {
            return { error: "Art Deco display copy escapes its governed hero frame" };
          }
        }
      }
    }
    const collisionCopy = visitorText;
    for (const ornament of [...document.querySelectorAll<HTMLElement>("[data-asa-register-ornament]")].filter(visible)) {
      const ornamentBox = ornament.getBoundingClientRect();
      const ornamentStyle = getComputedStyle(ornament);
      const lineWidth = Math.max(1, Number.parseFloat(ornamentStyle.borderLeftWidth) || 0, Number.parseFloat(ornamentStyle.borderRightWidth) || 0);
      const collisionBox = new DOMRect(ornamentBox.left, ornamentBox.top, Math.max(ornamentBox.width, lineWidth), ornamentBox.height);
      for (const copy of collisionCopy) {
        const range = document.createRange();
        range.selectNodeContents(copy);
        for (const copyBox of [...range.getClientRects()]) {
          if (overlaps(collisionBox, copyBox)) {
            return { error: `governed ornament ${ornament.dataset.asaRegisterOrnament ?? "unknown"} collides with visitor copy` };
          }
        }
      }
    }
    for (const nodeId of evidenceNodeIds) {
      const node = [...document.querySelectorAll<HTMLElement>("[data-asa-node]")]
        .find((element) => element.dataset.asaNode === nodeId);
      if (!node) return { error: `missing artistry evidence node ${nodeId}` };
      const box = node.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) return { error: `artistry evidence node ${nodeId} has no rendered box` };
    }
    const documentIds = [...root.querySelectorAll<HTMLElement>("[id]")].map((element) => element.id);
    if (new Set(documentIds).size !== documentIds.length) return { error: "duplicate DOM ids violate the accessibility contract" };
    // Round 9's board named this first: nav and CTA links promising sections that never render.
    // The mechanical half is decidable — every internal anchor must resolve to a real id. The
    // semantic half (whether the page SHOULD promise a lineup) stays with the author.
    for (const anchor of [...root.querySelectorAll<HTMLAnchorElement>('a[href^="#"]')]) {
      const target = (anchor.getAttribute("href") ?? "").slice(1);
      if (!target || !document.getElementById(target)) {
        const label = (anchor.textContent ?? "").replace(/\s+/g, " ").trim().slice(0, 40);
        return { error: `link ${JSON.stringify(label)} promises "#${target}" but no such section renders — a dead end the page cannot keep` };
      }
    }
    for (const image of [...root.querySelectorAll<HTMLImageElement>("img")]) {
      if (!image.complete || image.naturalWidth < 1 || image.naturalHeight < 1) {
        return { error: `image ${image.currentSrc || image.src || "unknown"} did not decode` };
      }
      const decorative = !!image.closest("[aria-hidden='true']");
      if (!image.hasAttribute("alt") || (!decorative && !(image.alt ?? "").trim())) {
        return { error: "informative image is missing meaningful alternative text" };
      }
      if (decorative && image.alt !== "") return { error: "decorative image must use empty alternative text" };
    }
    for (const control of [...root.querySelectorAll<HTMLElement>("a,button")]) {
      const name = (control.getAttribute("aria-label") ?? control.textContent ?? "").trim();
      if (!name) return { error: `${control.tagName.toLowerCase()} has no accessible name` };
      if (control instanceof HTMLAnchorElement && /^(?:javascript|data):/i.test(control.getAttribute("href") ?? "")) {
        return { error: "link uses an unsafe executable destination" };
      }
    }
    for (const media of [...root.querySelectorAll<HTMLElement>(".asa-v7-bound-media")].filter(visible)) {
      const frame = media.closest<HTMLElement>(".asa-v7-hero-media,.asa-v7-image-frame,.asa-v7-media-frame");
      if (!frame) return { error: "bound foreground media has no governed frame" };
      const mediaBox = media.getBoundingClientRect();
      const frameBox = frame.getBoundingClientRect();
      if (mediaBox.left < frameBox.left - 1 || mediaBox.right > frameBox.right + 1 ||
          mediaBox.top < frameBox.top - 1 || mediaBox.bottom > frameBox.bottom + 1) {
        return { error: `bound media escapes its governed frame (${mediaBox.left.toFixed(1)},${mediaBox.top.toFixed(1)}..${mediaBox.right.toFixed(1)},${mediaBox.bottom.toFixed(1)} vs ${frameBox.left.toFixed(1)},${frameBox.top.toFixed(1)}..${frameBox.right.toFixed(1)},${frameBox.bottom.toFixed(1)})` };
      }
    }
    if (document.documentElement.scrollWidth > window.innerWidth + 1) {
      return { error: `horizontal overflow ${document.documentElement.scrollWidth}px > ${window.innerWidth}px` };
    }
    return { error: null };
  }, { archetypeId: candidate.archetypeId, evidenceNodeIds: candidate.staticAssessment.evidenceNodeIds });
  if (result.error) throw new Error(`${candidate.candidateId}/${viewport.id}: ${result.error}.`);
  return { glyphBounds: glyphReport, layoutAlignment };
}

export interface V7CandidateCaptureOptions {
  /**
   * Permit hatched authored-fallback media in an ONLINE capture. Only for deliberate
   * authoring-stage captures; release captures must never set this.
   */
  allowUnboundMedia?: boolean;
  /**
   * Decide what a candidate's capture failure means. The default rethrows — the historical
   * fail-closed contract, right for packets and smokes where every candidate is a real page. The
   * distinctiveness tournament passes a handler that forfeits comparison FOILS instead: a
   * reprojection that cannot render cleanly loses by absence, it does not abort the authored page's
   * run. Twenty-six standalone runs failed to complete before this distinction existed.
   */
  onCandidateError?: (candidateId: string, error: Error) => "forfeit" | "rethrow";
}

async function captureCandidates(
  candidates: readonly V7VisualCandidate[],
  viewports: readonly V7VisualViewport[],
  offline: boolean,
  fullEvidence = true,
  options: V7CandidateCaptureOptions = {},
): Promise<readonly V7CapturedCandidate[]> {
  // This gate once exempted offline capture, on the premise that provider-free pages could not bind
  // media at all. The deterministic asset catalog ended that: offline packets bind lumen plates and
  // dump-captured photography, so an offline placeholder is an authoring miss, not scaffolding. Round
  // r5 proved the cost — a MediaSection whose caption named two photographs shipped as a hatched box
  // and BOTH blinded reviewers failed the page. The check is DOM-only, so network mode is irrelevant
  // to it: every capture requires bound media, with an explicit opt-out for authoring-stage captures.
  const requireBoundMedia = options.allowUnboundMedia !== true;
  const browser = await chromium.launch();
  const context = await browser.newContext({
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
    serviceWorkers: "block",
    locale: "en-CA",
    timezoneId: "UTC",
    colorScheme: "light",
  });
  try {
    if (offline) {
      await context.route("**/*", async (route) => {
        if (/^https?:/i.test(route.request().url())) await route.abort("blockedbyclient");
        else await route.continue();
      });
    }
    const results: V7CapturedCandidate[] = [];
    for (const candidate of candidates) {
      const page = await context.newPage();
      if (!offline) await installNetworkGuard(page);
      const pageErrors: string[] = [];
      const blockedNetwork: string[] = [];
      page.on("pageerror", (error) => pageErrors.push(error.message));
      if (offline) page.on("request", (request) => {
        if (/^https?:/i.test(request.url())) blockedNetwork.push(request.url());
      });
      const captures: V7CapturedViewport[] = [];
      try {
        for (const viewport of viewports) {
          pageErrors.length = 0;
          blockedNetwork.length = 0;
          await page.setViewportSize({ width: viewport.width, height: viewport.height });
          await page.setContent(candidate.html, { waitUntil: "load" });
          await page.addStyleTag({ content: "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}" });
          await page.evaluate(async () => {
            await document.fonts?.ready;
            // Evidence needs every pixel, and loading=lazy is a fetch-scheduling hint, not
            // composition: a below-fold gallery panel an author correctly marked lazy would never
            // decode in a viewport-height capture, and the smoke check would misread deliberate
            // deferral as a broken image (round 9, mercury-atelier at narrow). Forcing the decode
            // here keeps the check's real claim intact — an image that still fails to decode after
            // this is genuinely broken, and decode() rejections are left for the check to find.
            await Promise.all([...document.images].map((image) => {
              image.loading = "eager";
              return image.decode().catch(() => undefined);
            }));
            await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
            window.scrollTo(0, 0);
          });
          if (blockedNetwork.length > 0) {
            throw new Error(`${candidate.candidateId}/${viewport.id}: attempted external network access (${blockedNetwork[0]}).`);
          }
          if (pageErrors.length > 0) {
            throw new Error(`${candidate.candidateId}/${viewport.id}: page error: ${pageErrors[0]}.`);
          }
          const { glyphBounds, layoutAlignment } = await assertLocalRenderSmoke(page, candidate, viewport);
          if (requireBoundMedia) {
            const unbound = await page.evaluate(() => {
              const placeholder = [...document.querySelectorAll<HTMLElement>("[data-asa-media-state=authored-fallback], .asa-v7-media-fallback")]
                .find((node) => { const box = node.getBoundingClientRect(); return box.width > 8 && box.height > 8; });
              if (!placeholder) return null;
              return placeholder.closest<HTMLElement>("[data-asa-node]")?.getAttribute("data-asa-node") ?? placeholder.className;
            });
            if (unbound) throw new Error(`${candidate.candidateId}/${viewport.id}: unbound media placeholder at release capture (${unbound}) — bind an asset or remove the section.`);
          }
          const png = await page.screenshot({ type: "png", animations: "disabled", fullPage: false });
          const image = await loadImage(png);
          if (image.width !== viewport.width || image.height !== viewport.height || png.length < 100) {
            throw new Error(`${candidate.candidateId}/${viewport.id}: invalid ${image.width}x${image.height} PNG capture.`);
          }
          const fullPagePng = fullEvidence
            ? await page.screenshot({ type: "png", animations: "disabled", fullPage: true })
            : undefined;
          if (fullPagePng) {
            const fullPageImage = await loadImage(fullPagePng);
            if (fullPageImage.width !== viewport.width || fullPageImage.height < viewport.height || fullPageImage.height > 20_000 ||
                fullPagePng.length > 8_000_000) {
              throw new Error(`${candidate.candidateId}/${viewport.id}: invalid full-page evidence capture.`);
            }
          }
          const evidenceNodes: V7CapturedEvidenceNode[] = [];
          if (fullEvidence) {
            for (const nodeId of candidate.staticAssessment.evidenceNodeIds) {
              const nodePng = await page.locator(`[data-asa-node="${nodeId}"]`).screenshot({
                type: "png",
                animations: "disabled",
              });
              const nodeImage = await loadImage(nodePng);
              if (nodeImage.width < 1 || nodeImage.height < 1 || nodeImage.width > 20_000 || nodeImage.height > 20_000 ||
                  nodePng.length > 8_000_000) {
                throw new Error(`${candidate.candidateId}/${viewport.id}: invalid evidence crop for ${nodeId}.`);
              }
              evidenceNodes.push({ nodeId, png: nodePng });
            }
          }
          const reviewSections: V7CapturedEvidenceNode[] = [];
          if (fullEvidence) {
            const sectionLocator = page.locator(".asa-v7-page > [data-asa-node]");
            for (let index = 0; index < await sectionLocator.count(); index += 1) {
              const section = sectionLocator.nth(index);
              const nodeId = await section.getAttribute("data-asa-node");
              if (!nodeId || reviewSections.some((item) => item.nodeId === nodeId)) {
                throw new Error(`${candidate.candidateId}/${viewport.id}: invalid or duplicate top-level section node.`);
              }
              const sectionPng = await section.screenshot({ type: "png", animations: "disabled" });
              const sectionImage = await loadImage(sectionPng);
              if (sectionImage.width < 1 || sectionImage.height < 1 || sectionImage.width > 20_000 || sectionImage.height > 20_000 ||
                  sectionPng.length > 8_000_000) {
                throw new Error(`${candidate.candidateId}/${viewport.id}: invalid review crop for ${nodeId}.`);
              }
              reviewSections.push({ nodeId, png: sectionPng });
            }
          }
          captures.push({
            viewport,
            png,
            ...(fullPagePng ? { fullPagePng } : {}),
            ...(fullEvidence ? { evidenceNodes, reviewSections } : {}),
            glyphBounds,
            layoutAlignment,
          });
        }
      } catch (error) {
        if (options.onCandidateError?.(candidate.candidateId, error instanceof Error ? error : new Error(String(error))) !== "forfeit") throw error;
        continue;
      } finally {
        await page.close();
      }
      results.push({ candidateId: candidate.candidateId, archetypeId: candidate.archetypeId, ...(candidate.registerId ? { registerId: candidate.registerId } : {}), captures });
    }
    return results;
  } finally {
    await context.close();
    await browser.close();
  }
}

/** Capture every candidate in one isolated browser using fixed viewports and frozen motion. */
export async function captureVisualCandidates(
  candidates: readonly V7VisualCandidate[],
  viewports: readonly V7VisualViewport[] = V7_VISUAL_VIEWPORTS,
  options: V7CandidateCaptureOptions = {},
): Promise<readonly V7CapturedCandidate[]> {
  return captureCandidates(candidates, viewports, false, true, options);
}

/** Strict localhost smoke capturer: any HTTP(S) attempt fails before a screenshot can be accepted. */
export async function captureVisualCandidatesOffline(
  candidates: readonly V7VisualCandidate[],
  viewports: readonly V7VisualViewport[] = V7_VISUAL_VIEWPORTS,
  options: V7CandidateCaptureOptions = {},
): Promise<readonly V7CapturedCandidate[]> {
  return captureCandidates(candidates, viewports, true, true, options);
}

/** Provider-free mechanical sweep without materializing full-page and per-section review evidence. */
export async function inspectVisualCandidatesOffline(
  candidates: readonly V7VisualCandidate[],
  viewports: readonly V7VisualViewport[] = V7_VISUAL_VIEWPORTS,
  options: V7CandidateCaptureOptions = {},
): Promise<readonly V7CapturedCandidate[]> {
  return captureCandidates(candidates, viewports, true, false, options);
}

export function isV7VisualFinding(finding: unknown): finding is V7VisualFinding {
  return (
    !!finding && typeof finding === "object" &&
    ["signature", "genericity", "composition", "responsive"].includes((finding as V7VisualFinding).category) &&
    ["major", "minor"].includes((finding as V7VisualFinding).severity) &&
    typeof (finding as V7VisualFinding).message === "string" &&
    (finding as V7VisualFinding).message.trim().length >= 8 && (finding as V7VisualFinding).message.length <= 600 &&
    Array.isArray((finding as V7VisualFinding).evidenceNodeIds) &&
    (finding as V7VisualFinding).evidenceNodeIds.length >= 1 && (finding as V7VisualFinding).evidenceNodeIds.length <= 12 &&
    (finding as V7VisualFinding).evidenceNodeIds.every((id: unknown) => typeof id === "string" && id.length > 0) &&
    Array.isArray((finding as V7VisualFinding).viewports) && (finding as V7VisualFinding).viewports.length >= 1 &&
    (finding as V7VisualFinding).viewports.every((viewport: unknown) =>
      typeof viewport === "string" && ["narrow", "medium", "wide"].includes(viewport)
    ) &&
    ["adjust_variant", "adjust_props", "move_node", "revise_composition"].includes((finding as V7VisualFinding).suggestedAction)
  );
}

export function isV7VisualJudgement(value: unknown): value is V7VisualJudgement {
  if (!value || typeof value !== "object") return false;
  const judgement = value as Partial<V7VisualJudgement>;
  for (const value of [judgement.verifierScore, judgement.signatureLegibilityScore, judgement.genericityScore]) {
    if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100) return false;
  }
  const hasAnyV2Dimension = judgement.hierarchyUsabilityScore !== undefined ||
    judgement.responsiveCoherenceScore !== undefined || judgement.releaseRecommendation !== undefined;
  if (hasAnyV2Dimension) {
    for (const value of [judgement.hierarchyUsabilityScore, judgement.responsiveCoherenceScore]) {
      if (typeof value !== "number" || !Number.isFinite(value) || value < 0 || value > 100) return false;
    }
    if (typeof judgement.releaseRecommendation !== "boolean") return false;
  }
  return Array.isArray(judgement.findings) && judgement.findings.length <= 12 && judgement.findings.every(isV7VisualFinding) &&
    (judgement.provenance === undefined || (isV7VisualJudgeProvenance(judgement.provenance) &&
      (judgement.provenance.rubricVersion !== 2 || hasAnyV2Dimension)));
}

export function isV7VisualJudgeProvenance(value: unknown): value is V7VisualJudgeProvenance {
  if (!value || typeof value !== "object") return false;
  const provenance = value as Partial<V7VisualJudgeProvenance>;
  return (provenance.judgeKind === "model" || provenance.judgeKind === "human") &&
    [provenance.provider, provenance.modelId, provenance.api].every((item) =>
      typeof item === "string" && item.trim().length > 0 && item.length <= 200
    ) && (provenance.rubricVersion === 1 || provenance.rubricVersion === 2) &&
    typeof provenance.promptDigest === "string" && SHA256_DIGEST.test(provenance.promptDigest) &&
    typeof provenance.judgedAt === "string" && !Number.isNaN(Date.parse(provenance.judgedAt));
}

function validateJudgement(judgement: V7VisualJudgement, candidate: V7VisualCandidate): void {
  if (!isV7VisualJudgement(judgement)) throw new Error("Visual judge returned an invalid structured judgement.");
  const allowedNodes = new Set(candidate.staticAssessment.evidenceNodeIds);
  if (judgement.findings.some((finding) => finding.evidenceNodeIds.some((id) => !allowedNodes.has(id)))) {
    throw new Error("Visual judge targeted a node outside the candidate's declared artistry evidence.");
  }
}

function captureMap(captured: readonly V7CapturedCandidate[]): Map<string, V7CapturedCandidate> {
  const result = new Map<string, V7CapturedCandidate>();
  for (const item of captured) {
    if (result.has(item.candidateId)) throw new Error(`Duplicate captured candidate ${item.candidateId}.`);
    result.set(item.candidateId, item);
  }
  return result;
}

/**
 * Measure a bounded candidate set and apply Phase 3 only when a real visual judge is present.
 * Without a judge the report is useful shadow telemetry, but its status is explicitly pending and
 * cannot enter ranking or acceptance.
 */
export async function evaluateRenderedDistinctiveness(
  candidates: readonly V7VisualCandidate[],
  options: {
    capture?: V7CandidateCapturer;
    judge?: V7VisualJudge;
    onCaptured?: (captured: readonly V7CapturedCandidate[]) => void | Promise<void>;
    /**
     * The authored candidate's id. When set, a comparison foil whose capture fails FORFEITS the
     * tournament (it is dropped from the field and recorded) instead of aborting the run; the
     * authored candidate itself stays fail-closed. Without it, every capture failure rethrows —
     * the packet/smoke contract, where every candidate is a real page.
     */
    requiredCandidateId?: string;
  } = {},
): Promise<V7RenderedDistinctivenessReport> {
  if (candidates.length < 3 || candidates.length > 24) {
    throw new Error("Rendered distinctiveness requires a bounded set of 3 to 24 candidates.");
  }
  if (new Set(candidates.map((candidate) => candidate.candidateId)).size !== candidates.length) {
    throw new Error("Rendered distinctiveness candidate IDs must be unique.");
  }
  const forfeited: { candidateId: string; reason: string }[] = [];
  const captured = options.capture
    ? await options.capture(candidates, V7_VISUAL_VIEWPORTS)
    : await captureVisualCandidates(candidates, V7_VISUAL_VIEWPORTS, options.requiredCandidateId === undefined ? {} : {
        onCandidateError: (candidateId, error) => {
          if (candidateId === options.requiredCandidateId) return "rethrow";
          forfeited.push({ candidateId, reason: error.message });
          return "forfeit";
        },
      });
  await options.onCaptured?.(captured);
  if (forfeited.length > 0) {
    const survivingIds = new Set(captured.map((candidate) => candidate.candidateId));
    candidates = candidates.filter((candidate) => survivingIds.has(candidate.candidateId));
    if (candidates.length < 3) {
      throw new Error(`Distinctiveness field collapsed: ${forfeited.length} foils forfeited capture (${forfeited[0]?.reason}), fewer than 3 candidates remain.`);
    }
  }
  const byCandidate = captureMap(captured);
  const featureDistances = new Map<string, number>();
  const distanceFor = async (leftId: string, rightId: string, viewport: V7VisualViewportId): Promise<number> => {
    const ids = [leftId, rightId].sort();
    const key = `${ids[0]}|${ids[1]}|${viewport}`;
    const existing = featureDistances.get(key);
    if (existing !== undefined) return existing;
    const left = byCandidate.get(leftId)?.captures.find((item) => item.viewport.id === viewport)?.png;
    const right = byCandidate.get(rightId)?.captures.find((item) => item.viewport.id === viewport)?.png;
    if (!left || !right) throw new Error(`Missing ${viewport} capture for candidate comparison ${leftId} / ${rightId}.`);
    const measured = await structuralImageDistance(left, right);
    featureDistances.set(key, measured);
    return measured;
  };

  const results: V7VisualCandidateResult[] = [];
  const judgementInputs: V7VisualJudgementInput[] = [];
  for (const candidate of candidates) {
    const candidateCapture = byCandidate.get(candidate.candidateId);
    if (!candidateCapture) throw new Error(`Capturer omitted candidate ${candidate.candidateId}.`);
    const pairwise: V7PairwiseMeasurement[] = [];
    for (const sibling of candidates) {
      if (sibling.candidateId === candidate.candidateId) continue;
      const byViewport = Object.fromEntries(await Promise.all(V7_VISUAL_VIEWPORTS.map(async (viewport) => [
        viewport.id,
        await distanceFor(candidate.candidateId, sibling.candidateId, viewport.id),
      ]))) as unknown as Record<V7VisualViewportId, number>;
      pairwise.push({
        archetypeId: sibling.archetypeId,
        distance: roundDistance(Math.min(...Object.values(byViewport))),
        byViewport,
      });
    }
    const pairwiseArchetypeDistance = Object.fromEntries(pairwise.map((item) => [item.archetypeId, item.distance]));
    const captures = await Promise.all(candidateCapture.captures.map(async ({ viewport, png, fullPagePng, evidenceNodes }) => ({
      viewport: viewport.id,
      width: viewport.width,
      height: viewport.height,
      digest: digest(png),
      bytes: png.byteLength,
      ...(fullPagePng ? { fullPage: await captureImageEvidence(fullPagePng) } : {}),
      ...(evidenceNodes ? { evidenceNodes: await Promise.all(evidenceNodes.map(async (node) => ({
        nodeId: node.nodeId,
        ...await captureImageEvidence(node.png),
      }))) } : {}),
    })));
    judgementInputs.push({ candidate, captures: candidateCapture.captures, pairwiseArchetypeDistance });
    results.push({
      candidateId: candidate.candidateId,
      archetypeId: candidate.archetypeId,
      ...(candidate.registerId ? { registerId: candidate.registerId } : {}),
      status: "pending_judgement",
      staticAssessment: candidate.staticAssessment,
      captures,
      pairwise,
    });
  }

  if (options.judge) {
    // Tournament mode judges ONLY the authored candidate: the foils' whole contribution is the
    // mechanical pairwise distance already computed above, and sending the full field's screenshots
    // to a multimodal judge multiplied the request by the field size — the payload that erred at
    // the provider on every large batch. Foils stay pending; nothing downstream gates on them.
    const judged = options.requiredCandidateId === undefined
      ? judgementInputs
      : judgementInputs.filter((input) => input.candidate.candidateId === options.requiredCandidateId);
    const batched = options.judge.batch && judged.length > 1
      ? await options.judge.batch(judged)
      : undefined;
    if (batched && (batched.size !== judged.length ||
        judged.some((input) => !batched.has(input.candidate.candidateId)))) {
      throw new Error("Batched visual judge must return exactly one judgement for every candidate ID.");
    }
    for (const input of judged) {
      const candidate = input.candidate;
      const index = results.findIndex((item) => item.candidateId === candidate.candidateId);
      const judgement = batched?.get(candidate.candidateId) ?? await options.judge(input);
    validateJudgement(judgement, candidate);
    const evidence: VisualDistinctivenessEvidence = {
      version: 1,
      candidateId: candidate.candidateId,
      viewports: V7_VISUAL_VIEWPORTS.map((viewport) => viewport.id),
      verifierScore: judgement.verifierScore,
      signatureLegibilityScore: judgement.signatureLegibilityScore,
      genericityScore: judgement.genericityScore,
      pairwiseArchetypeDistance: input.pairwiseArchetypeDistance,
    };
    const gate = assessVisualDistinctiveness(candidate.staticAssessment, evidence);
      results[index] = {
      ...results[index]!,
      status: gate.assessment.passed ? "accepted" : "eliminated",
      judgement,
      evidence,
      assessment: gate.assessment,
      };
    }
  }
  const hasCompleteCaptureEvidence = results.every((candidate) => candidate.captures.every((capture) =>
    capture.fullPage && capture.evidenceNodes?.length === candidate.staticAssessment.evidenceNodeIds.length
  ));
  const hasProvenance = !options.judge || results.every((candidate) => candidate.status === "pending_judgement" || candidate.judgement?.provenance);
  return {
    schemaVersion: hasCompleteCaptureEvidence && hasProvenance ? 3 : 2,
    algorithm: "asa-structural-distance-v1",
    viewports: V7_VISUAL_VIEWPORTS,
    candidates: results,
    acceptedCandidateIds: results.filter((item) => item.status === "accepted").map((item) => item.candidateId),
    eliminatedCandidateIds: results.filter((item) => item.status === "eliminated").map((item) => item.candidateId),
    pendingCandidateIds: results.filter((item) => item.status === "pending_judgement").map((item) => item.candidateId),
    ...(forfeited.length > 0 ? { forfeitedCandidates: forfeited } : {}),
  };
}

/** Ranking is a separate concern and can consume only candidates that passed Phase 3. */
export function phase3AcceptedCandidateIds(report: V7RenderedDistinctivenessReport): readonly string[] {
  return report.candidates.filter((candidate) => candidate.status === "accepted" && candidate.assessment?.passed).map((candidate) => candidate.candidateId);
}
