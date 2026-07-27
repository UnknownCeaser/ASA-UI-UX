/**
 * ASA V5 — layout fingerprinting (the measurement half of the template strategy).
 *
 * The composition agent invents a fresh layout every run. To know WHICH layouts to hand-author as
 * templates (and, later, which to auto-harvest), we need to see which structures recur. This computes a
 * coarse STRUCTURAL signature of an agent-produced page — robust to content + palette (those change every
 * run), sensitive to layout (section count, grid/flex usage, column text, rotation/layering, media kind).
 *
 * Two structurally-similar pages → the same `fingerprint`; grepping the emitted `[asa-layout]` log lines
 * across many jobs and counting fingerprints reveals the recurring layouts worth templatizing. This is
 * also the novelty detector a future harvest pipeline would reuse ("a layout we don't have").
 *
 * Heuristic + dependency-free (regex over the HTML string) — it is a signal, not a parser.
 */

const count = (html: string, re: RegExp): number => (html.match(re) ?? []).length;

export interface LayoutSignature {
  /** Short stable hash of the bucketed structure — the grouping key. */
  fingerprint: string;
  sections: number;
  articles: number;
  headings: number;
  images: number;
  svgs: number;
  /** `grid-template-columns` occurrences — a proxy for distinct grids. */
  grids: number;
  /** `display:flex` occurrences. */
  flexes: number;
  /** Multi-column running text (broadsheet). */
  columnText: boolean;
  /** CSS rotation present (collage / fractured / diagonal). */
  rotated: boolean;
  /** Absolutely-positioned layers (overlay / collage). */
  absolutes: number;
  /** A <canvas> is present (three.js / generative hero). */
  canvas: boolean;
}

/** djb2 → base36, 7 chars. */
function shortHash(s: string): string {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36).padStart(7, "0").slice(0, 7);
}

/** Compute the structural signature of a page. Pure. */
export function layoutFingerprint(html: string): LayoutSignature {
  const sections = count(html, /<section[\s/>]/gi);
  const articles = count(html, /<article[\s/>]/gi);
  const headings = count(html, /<h[123][\s/>]/gi);
  const images = count(html, /<img[\s/>]/gi);
  const svgs = count(html, /<svg[\s/>]/gi);
  const grids = count(html, /grid-template-columns/gi);
  const flexes = count(html, /display\s*:\s*flex/gi);
  const columnText = /column-count/i.test(html);
  const rotated = /rotate\s*\(/i.test(html);
  const absolutes = count(html, /position\s*:\s*absolute/gi);
  const canvas = /<canvas[\s/>]/i.test(html);

  // Bucket into a coarse tuple so near-identical structures collide (content/palette never enter it).
  const b = (n: number, max: number): number => Math.min(n, max);
  const media = images > 0 ? "img" : svgs > 0 ? "svg" : canvas ? "cnv" : "-";
  const gridB = grids === 0 ? "g0" : grids >= 3 ? "g3" : `g${grids}`;
  const flexB = flexes === 0 ? "f0" : flexes >= 4 ? "f4" : `f${flexes}`;
  const tuple = [
    `s${b(sections, 6)}`,
    `a${b(articles, 8)}`,
    `h${b(headings, 6)}`,
    media,
    gridB,
    flexB,
    columnText ? "col" : "-",
    rotated ? "rot" : "-",
    absolutes >= 2 ? "abs" : "-",
  ].join("|");

  return {
    fingerprint: shortHash(tuple),
    sections,
    articles,
    headings,
    images,
    svgs,
    grids,
    flexes,
    columnText,
    rotated,
    absolutes,
    canvas,
  };
}

/**
 * Emit one `[asa-layout]` line per agent-composed page. Grep + count `fp=` across runs → the recurring
 * layouts to templatize. Kept as a log (like the cost meter) rather than an SSE event — it's operator
 * telemetry, not user-facing.
 */
export function logLayoutFingerprint(html: string, archetypeId: string): LayoutSignature {
  const s = layoutFingerprint(html);
  console.log(
    `[asa-layout] fp=${s.fingerprint} arch=${archetypeId} sec=${s.sections} art=${s.articles} ` +
      `h=${s.headings} grid=${s.grids} flex=${s.flexes} rot=${s.rotated ? 1 : 0} col=${s.columnText ? 1 : 0} ` +
      `abs=${s.absolutes} media=${s.images > 0 ? "img" : s.svgs > 0 ? "svg" : s.canvas ? "canvas" : "none"}`,
  );
  return s;
}
