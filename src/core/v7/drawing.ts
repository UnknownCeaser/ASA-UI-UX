/**
 * The drawing surface — Rung 3 of docs/ASA_V8_LADDER.md. Authored geometry, governed.
 *
 * WHY THIS SHAPE. The catalog is semantic, so it has a primitive meaning "bind a picture" and none
 * meaning "make a picture". The blinded human pass refused pages for "weak abstract asset" while
 * both arms held byte-identical plates, and 19 archived V5 pages made their own textures with 512
 * SVG filter primitives that a V7 author cannot express at all. `Diagram` is the existing proof that
 * the additive form works: a governed component whose PROPS are authored geometry, rendered inside
 * its own wrapper, so `asa-v7-*` selectors and all 353,840 bytes of register CSS keep matching. This
 * generalizes that, and deliberately does not replace any component's body — the substitutive form
 * is what disqualified the geometric-floor proposal in DESIGN_LANGUAGE_RESEARCH.md.
 *
 * WHY IT BORROWS FROM SANJI. Davinci's Bench already solved this vocabulary in `svg-agent`: a shape
 * union over a normalized [-1,1] space, palette-REFERENCE colors rather than literals, and a seeded
 * PRNG documented as "never Math.random". The first two are exactly the governance ASA needs and the
 * third is exactly the determinism the replay harness needs, so the vocabulary here is a governed
 * subset of that IR rather than a new invention.
 *
 * WHAT IS DELIBERATELY NOT HERE, and why:
 *   text / outlineText — would bypass copy budgets, display-fit and the measured font advance tables,
 *                        i.e. every gate that exists because text on a page is not decoration.
 *   rasterFragment     — that is the asset BINDING path, which already exists and is governed there.
 *   boolean / offset / extrude / lens — need a geometry engine; deferred, not rejected.
 *   symmetry           — cheap and wanted; deferred to keep the first slice auditable.
 *
 * PAINT IS THE ANTI-SAMENESS MECHANISM, not merely a restriction. A new component inherits no
 * per-register CSS, which is precisely how a proposed `figure` primitive would have rendered
 * identically across all 96 registers and reintroduced the sameness it meant to cure. Because paint
 * here can only name a governed token, and 38 register scopes restate those tokens, a drawing
 * recolors per register by construction with no per-register rule written for it.
 */

/** The closed paint vocabulary. A literal colour is unrepresentable, not merely discouraged. */
export const V7_DRAWING_TOKENS = ["accent", "fg", "bg", "surface", "muted", "on-accent"] as const;
export type V7DrawingToken = (typeof V7_DRAWING_TOKENS)[number];

export interface V7DrawingPaint {
  fill?: V7DrawingToken;
  stroke?: V7DrawingToken;
  /** In normalized units, where the drawing spans 2.0 edge to edge. */
  strokeWidth?: number;
  opacity?: number;
}

export interface V7DrawingTransform {
  translate?: readonly [number, number];
  /** Degrees, about the shape's own origin — the group wraps it, so this never means world origin. */
  rotate?: number;
  scale?: number;
}

interface V7DrawingBase {
  id?: string;
  paint?: V7DrawingPaint;
  transform?: V7DrawingTransform;
  /** Deterministic displacement amplitude, resolved from the drawing's seed. Never Math.random. */
  jitter?: number;
}

export interface V7DrawingGroup extends V7DrawingBase {
  kind: "group";
  children: readonly V7DrawingShape[];
}
export interface V7DrawingRect extends V7DrawingBase {
  kind: "rect";
  x: number;
  y: number;
  width: number;
  height: number;
  radius?: number;
}
export interface V7DrawingCircle extends V7DrawingBase {
  kind: "circle";
  cx: number;
  cy: number;
  r: number;
}
export interface V7DrawingEllipse extends V7DrawingBase {
  kind: "ellipse";
  cx: number;
  cy: number;
  rx: number;
  ry: number;
}
export interface V7DrawingLine extends V7DrawingBase {
  kind: "line";
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}
export interface V7DrawingPolyline extends V7DrawingBase {
  kind: "polyline";
  points: readonly (readonly [number, number])[];
}
export interface V7DrawingPolygon extends V7DrawingBase {
  kind: "polygon";
  points: readonly (readonly [number, number])[];
}
/** Path commands are a closed set; arcs are excluded so no flag-parsing ambiguity reaches the DOM. */
export type V7DrawingPathCommand =
  | { readonly op: "M"; readonly to: readonly [number, number] }
  | { readonly op: "L"; readonly to: readonly [number, number] }
  | { readonly op: "Q"; readonly control: readonly [number, number]; readonly to: readonly [number, number] }
  | {
      readonly op: "C";
      readonly control1: readonly [number, number];
      readonly control2: readonly [number, number];
      readonly to: readonly [number, number];
    }
  | { readonly op: "Z" };
export interface V7DrawingPath extends V7DrawingBase {
  kind: "path";
  commands: readonly V7DrawingPathCommand[];
}

export type V7DrawingShape =
  | V7DrawingGroup
  | V7DrawingRect
  | V7DrawingCircle
  | V7DrawingEllipse
  | V7DrawingLine
  | V7DrawingPolyline
  | V7DrawingPolygon
  | V7DrawingPath;

export interface V7Drawing {
  version: 1;
  /** Alternative text. A drawing is content, so it owes the same account of itself an image does. */
  alt: string;
  root: V7DrawingGroup;
  /** Seeds every jitter in document order. Absent means no jitter resolves at all. */
  seed?: number;
}

export const V7_DRAWING_LIMITS = {
  /** Shapes, whole tree. A plate is a plate; past this it is a scene and belongs in an asset. */
  maxShapes: 240,
  maxDepth: 12,
  /** Coordinates may bleed past the [-1,1] viewBox, but not arbitrarily far. */
  maxCoordinate: 4,
  maxStrokeWidth: 0.5,
  maxJitter: 0.25,
} as const;

export interface V7DrawingFinding {
  kind:
    | "paint-not-governed"
    | "too-many-shapes"
    | "too-deep"
    | "coordinate-out-of-bounds"
    | "stroke-too-heavy"
    | "jitter-too-large"
    | "empty"
    | "missing-alt";
  path: string;
  message: string;
}

/** mulberry32 — small, stable, and dependency-free. Determinism is a gate requirement here. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fixed precision so the same drawing always renders the same bytes for the capture comparison. */
function num(value: number): string {
  return String(Math.round(value * 1e4) / 1e4);
}

function isFinitePair(pair: readonly [number, number]): boolean {
  return Number.isFinite(pair[0]) && Number.isFinite(pair[1]);
}

function coordinatesOf(shape: V7DrawingShape): (readonly [number, number])[] {
  switch (shape.kind) {
    case "group":
      return [];
    case "rect":
      return [[shape.x, shape.y], [shape.x + shape.width, shape.y + shape.height]];
    case "circle":
      return [[shape.cx - shape.r, shape.cy - shape.r], [shape.cx + shape.r, shape.cy + shape.r]];
    case "ellipse":
      return [[shape.cx - shape.rx, shape.cy - shape.ry], [shape.cx + shape.rx, shape.cy + shape.ry]];
    case "line":
      return [[shape.x1, shape.y1], [shape.x2, shape.y2]];
    case "polyline":
    case "polygon":
      return [...shape.points];
    case "path":
      return shape.commands.flatMap((command) =>
        command.op === "Z"
          ? []
          : command.op === "C"
            ? [command.control1, command.control2, command.to]
            : command.op === "Q"
              ? [command.control, command.to]
              : [command.to],
      );
  }
}

/**
 * Deterministic static audit. Legality only — whether a drawing is any GOOD is a judgement, and this
 * is not the place that makes it.
 */
export function auditDrawing(drawing: V7Drawing): readonly V7DrawingFinding[] {
  const findings: V7DrawingFinding[] = [];
  if (drawing.alt.trim().length === 0) {
    findings.push({ kind: "missing-alt", path: "/alt", message: "A drawing owes an alt text the same way an image does." });
  }

  let shapes = 0;
  const visit = (shape: V7DrawingShape, path: string, depth: number): void => {
    shapes += 1;
    if (depth > V7_DRAWING_LIMITS.maxDepth) {
      findings.push({ kind: "too-deep", path, message: `Nesting passes ${V7_DRAWING_LIMITS.maxDepth} levels.` });
      return;
    }
    for (const key of ["fill", "stroke"] as const) {
      const token = shape.paint?.[key];
      if (token !== undefined && !V7_DRAWING_TOKENS.includes(token)) {
        findings.push({
          kind: "paint-not-governed",
          path: `${path}/paint/${key}`,
          message: `"${String(token)}" is not a governed colour token (${V7_DRAWING_TOKENS.join(", ")}).`,
        });
      }
    }
    const strokeWidth = shape.paint?.strokeWidth;
    if (strokeWidth !== undefined && (!Number.isFinite(strokeWidth) || strokeWidth < 0 || strokeWidth > V7_DRAWING_LIMITS.maxStrokeWidth)) {
      findings.push({
        kind: "stroke-too-heavy",
        path: `${path}/paint/strokeWidth`,
        message: `Stroke width ${strokeWidth} is outside 0..${V7_DRAWING_LIMITS.maxStrokeWidth} normalized units.`,
      });
    }
    if (shape.jitter !== undefined && (!Number.isFinite(shape.jitter) || shape.jitter < 0 || shape.jitter > V7_DRAWING_LIMITS.maxJitter)) {
      findings.push({
        kind: "jitter-too-large",
        path: `${path}/jitter`,
        message: `Jitter ${shape.jitter} is outside 0..${V7_DRAWING_LIMITS.maxJitter}.`,
      });
    }
    for (const point of coordinatesOf(shape)) {
      if (!isFinitePair(point) || Math.abs(point[0]) > V7_DRAWING_LIMITS.maxCoordinate || Math.abs(point[1]) > V7_DRAWING_LIMITS.maxCoordinate) {
        findings.push({
          kind: "coordinate-out-of-bounds",
          path,
          message: `A coordinate leaves the drawable field (limit ±${V7_DRAWING_LIMITS.maxCoordinate}).`,
        });
        break;
      }
    }
    if (shape.kind === "group") shape.children.forEach((child, index) => visit(child, `${path}/children/${index}`, depth + 1));
  };
  visit(drawing.root, "/root", 0);

  if (shapes > V7_DRAWING_LIMITS.maxShapes) {
    findings.push({ kind: "too-many-shapes", path: "/root", message: `${shapes} shapes passes the ${V7_DRAWING_LIMITS.maxShapes} ceiling.` });
  }
  if (drawing.root.children.length === 0) {
    findings.push({ kind: "empty", path: "/root/children", message: "The drawing has nothing in it." });
  }
  return findings;
}

/**
 * Token-or-nothing. The schema and `auditDrawing` both refuse an ungoverned token upstream, but this
 * markup is injected as raw HTML, so the RENDERER must be safe on its own: a value that is not one
 * of the six governed names cannot be interpolated at all. Same posture as the icon renderer, where
 * an author only ever selects a name. Every other attribute this module emits is numeric.
 */
function token(value: unknown): V7DrawingToken | undefined {
  return V7_DRAWING_TOKENS.includes(value as V7DrawingToken) ? (value as V7DrawingToken) : undefined;
}

function paintAttrs(paint: V7DrawingPaint | undefined): string {
  if (!paint) return ' fill="none"';
  const parts: string[] = [];
  const fill = token(paint.fill);
  const stroke = token(paint.stroke);
  parts.push(fill ? ` fill="var(--asa-color-${fill})"` : ' fill="none"');
  if (stroke) parts.push(` stroke="var(--asa-color-${stroke})"`);
  if (paint.strokeWidth !== undefined) parts.push(` stroke-width="${num(paint.strokeWidth)}"`);
  if (paint.opacity !== undefined) parts.push(` opacity="${num(paint.opacity)}"`);
  return parts.join("");
}

function transformAttr(transform: V7DrawingTransform | undefined, offset: readonly [number, number]): string {
  const parts: string[] = [];
  const [dx, dy] = [(transform?.translate?.[0] ?? 0) + offset[0], (transform?.translate?.[1] ?? 0) + offset[1]];
  if (dx !== 0 || dy !== 0) parts.push(`translate(${num(dx)} ${num(dy)})`);
  if (transform?.rotate) parts.push(`rotate(${num(transform.rotate)})`);
  if (transform?.scale !== undefined && transform.scale !== 1) parts.push(`scale(${num(transform.scale)})`);
  return parts.length === 0 ? "" : ` transform="${parts.join(" ")}"`;
}

function pathData(commands: readonly V7DrawingPathCommand[]): string {
  return commands
    .map((command) => {
      switch (command.op) {
        case "M":
        case "L":
          return `${command.op}${num(command.to[0])} ${num(command.to[1])}`;
        case "Q":
          return `Q${num(command.control[0])} ${num(command.control[1])} ${num(command.to[0])} ${num(command.to[1])}`;
        case "C":
          return `C${num(command.control1[0])} ${num(command.control1[1])} ${num(command.control2[0])} ${num(command.control2[1])} ${num(command.to[0])} ${num(command.to[1])}`;
        case "Z":
          return "Z";
      }
    })
    .join("");
}

function points(list: readonly (readonly [number, number])[]): string {
  return list.map((point) => `${num(point[0])},${num(point[1])}`).join(" ");
}

/**
 * Renders to inline SVG in the normalized [-1,1] field. Deterministic: jitter walks the tree in
 * document order from `seed`, coordinates are fixed-precision, and attribute order never varies —
 * the replay harness compares bytes.
 */
export function renderDrawingBody(drawing: V7Drawing): string {
  const random = seededRandom(drawing.seed ?? 0);
  const displace = (shape: V7DrawingShape): readonly [number, number] => {
    if (!shape.jitter || drawing.seed === undefined) return [0, 0];
    return [(random() - 0.5) * 2 * shape.jitter, (random() - 0.5) * 2 * shape.jitter];
  };

  const emit = (shape: V7DrawingShape): string => {
    const offset = displace(shape);
    const common = `${transformAttr(shape.transform, offset)}${paintAttrs(shape.paint)}`;
    switch (shape.kind) {
      case "group":
        return `<g${transformAttr(shape.transform, offset)}>${shape.children.map(emit).join("")}</g>`;
      case "rect":
        return `<rect x="${num(shape.x)}" y="${num(shape.y)}" width="${num(shape.width)}" height="${num(shape.height)}"${shape.radius ? ` rx="${num(shape.radius)}"` : ""}${common}/>`;
      case "circle":
        return `<circle cx="${num(shape.cx)}" cy="${num(shape.cy)}" r="${num(shape.r)}"${common}/>`;
      case "ellipse":
        return `<ellipse cx="${num(shape.cx)}" cy="${num(shape.cy)}" rx="${num(shape.rx)}" ry="${num(shape.ry)}"${common}/>`;
      case "line":
        return `<line x1="${num(shape.x1)}" y1="${num(shape.y1)}" x2="${num(shape.x2)}" y2="${num(shape.y2)}"${common}/>`;
      case "polyline":
        return `<polyline points="${points(shape.points)}"${common}/>`;
      case "polygon":
        return `<polygon points="${points(shape.points)}"${common}/>`;
      case "path":
        return `<path d="${pathData(shape.commands)}"${common}/>`;
    }
  };

  return drawing.root.children.map(emit).join("");
}

/** The standalone element, for tests, audits, and anything outside the Preact renderer. */
export function renderDrawingSvg(drawing: V7Drawing): string {
  return `<svg viewBox="${V7_DRAWING_VIEWBOX}" preserveAspectRatio="xMidYMid meet" role="img" aria-label="${escapeAttribute(drawing.alt)}" focusable="false">${renderDrawingBody(drawing)}</svg>`;
}

/** The normalized field every drawing is authored in. The renderer and any audit must agree on it. */
export const V7_DRAWING_VIEWBOX = "-1 -1 2 2";

function escapeAttribute(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}
