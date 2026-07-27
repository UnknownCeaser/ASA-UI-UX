/**
 * Lens-aware critic (ASA V5, Lens Wave 4) — a DETERMINISTIC static audit of a composed page for lens /
 * effect / craft misuse. Cheap (no LLM, no render), falsifiable, and folded into the critique pass so
 * every generated page is checked for the failure modes the effect layers can introduce:
 *
 *   • a letterform-distorting MEDIA-ONLY effect (chroma / halo / glass) landing on body copy or on
 *     interactive text (the craft-floor legibility rule, mechanically enforced);
 *   • kinetic-type on long running copy (it wraps EVERY word in a span — fine for a headline, a mess on
 *     a paragraph);
 *   • an <img> under a media effect with no alt text;
 *   • hand-rolled motion (an agent-authored @keyframes / animation) with NO prefers-reduced-motion guard
 *     anywhere (the built-in effects ship their own guard; this catches motion the agent added on top);
 *   • a darkening page-safe effect (vignette / grain) wrapping a section of body copy — an advisory to
 *     verify text stays legible under the overlay.
 *
 * These are HEURISTICS over the HTML string (no DOM parser dependency) — tuned to be high-signal and
 * false-positive-averse. A finding names the effect + the offending tag so it is actionable.
 */

export type LensFindingSeverity = "P0" | "P1" | "P2";

export interface LensFinding {
  severity: LensFindingSeverity;
  /** Stable machine code for the rule (for tests / dedup). */
  code: string;
  /** Human-readable, actionable message (already priority-agnostic; the severity is separate). */
  message: string;
}

/** The letterform-distorting effects — never valid on running text or interactive labels. */
const MEDIA_ONLY = ["chroma", "halo", "glass"] as const;
/** Tags whose primary content is body copy or an interactive label. */
const TEXT_TAGS = ["p", "li", "small", "blockquote", "a", "button", "label", "input", "figcaption"];

/** Does this element's class attribute carry any media-only effect class? Returns the matched effect. */
function mediaEffectOn(classAttr: string): string | null {
  for (const e of MEDIA_ONLY) {
    if (new RegExp(`\\basa-fx-${e}\\b`).test(classAttr)) return e;
  }
  return null;
}

/** Extract the class="" value from an opening tag, or "" if none. */
function classOf(openTag: string): string {
  const m = /\bclass="([^"]*)"/i.exec(openTag) ?? /\bclass='([^']*)'/i.exec(openTag);
  return m ? m[1]! : "";
}

/**
 * Audit a composed HTML page for lens/effect/craft misuse. Pure + deterministic. Returns findings in a
 * stable order (P0 → P1 → P2); an empty array means the page is clean by these rules.
 */
export function auditLensUsage(html: string): LensFinding[] {
  const findings: LensFinding[] = [];
  const seen = new Set<string>();
  const push = (severity: LensFindingSeverity, code: string, message: string): void => {
    const key = `${code}|${message}`;
    if (seen.has(key)) return;
    seen.add(key);
    findings.push({ severity, code, message });
  };

  // ── Rule 1: media-only effect on a body/interactive TEXT tag ─────────────────────────────────
  // Distortion warps letterforms; on running text or an interactive label it is a legibility defect.
  const openTagRe = /<([a-zA-Z][a-zA-Z0-9]*)\b([^>]*)>/g;
  let m: RegExpExecArray | null;
  while ((m = openTagRe.exec(html)) !== null) {
    const tag = m[1]!.toLowerCase();
    const attrs = m[2]!;
    const cls = classOf(`<${tag} ${attrs}>`);
    if (!cls) continue;
    const effect = mediaEffectOn(cls);
    if (!effect) continue;

    if (TEXT_TAGS.includes(tag)) {
      push(
        "P1",
        "media-effect-on-text",
        `The letterform-distorting "${effect}" effect is on a <${tag}> — media-only effects must never touch body copy or interactive text (legibility craft-floor). Move it to an <img>/<video>/decorative SVG or large display type.`,
      );
    }
    if (tag === "nav") {
      push(
        "P1",
        "media-effect-on-nav",
        `The "${effect}" distortion is on a <nav> — it warps the nav's link text. Keep navigation crisp.`,
      );
    }
    // an <img> under a media effect must still carry alt text
    if (tag === "img" && !/\balt=/.test(attrs)) {
      push(
        "P1",
        "media-effect-img-no-alt",
        `An <img> under the "${effect}" effect has no alt attribute. Distorted or not, every meaningful image needs alt text.`,
      );
    }
  }

  // ── Rule 2: kinetic-type on long running copy ────────────────────────────────────────────────
  // The pack wraps every word in a span — great for a headline, wrong for a paragraph of body copy.
  const kineticRe = /<(p|li)\b[^>]*class="[^"]*\basa-kinetic-type\b[^"]*"[^>]*>([\s\S]*?)<\/\1>/gi;
  while ((m = kineticRe.exec(html)) !== null) {
    const text = m[2]!.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
    const words = text ? text.split(" ").length : 0;
    if (words > 14) {
      push(
        "P1",
        "kinetic-on-body-copy",
        `kinetic-type is on a <${m[1]!.toLowerCase()}> with ~${words} words — it splits every word into a span. Reserve kinetic-type for short display headings, not running copy.`,
      );
    }
  }

  // ── Rule 3: motion with no reduced-motion guard anywhere ─────────────────────────────────────
  // The built-in effects ship their own guard; this catches an agent-authored @keyframes/animation that
  // forgot one. Only flag when there IS motion but NO prefers-reduced-motion media query at all.
  const hasMotion = /@keyframes|animation\s*:/i.test(html);
  const hasReducedGuard = /@media[^{]*prefers-reduced-motion/i.test(html);
  if (hasMotion && !hasReducedGuard) {
    push(
      "P1",
      "motion-without-reduced-motion",
      `The page defines animation/@keyframes but has no @media (prefers-reduced-motion: reduce) guard anywhere. Wrap motion so reduced-motion users get a static fallback.`,
    );
  }

  // ── Rule 4 (advisory): a darkening page-safe effect wrapping a section of body copy ──────────
  // vignette/grain are legibility-safe by design, but a vignette that darkens the edges of a text-heavy
  // section can pull edge text below contrast. Low-confidence → advisory (P2), only when text is inside.
  const darkenRe = /<(section|div|main|article)\b[^>]*class="[^"]*\basa-fx-(vignette|grain)\b[^"]*"[^>]*>([\s\S]*?)<\/\1>/gi;
  while ((m = darkenRe.exec(html)) !== null) {
    if (/<p\b/i.test(m[3]!)) {
      push(
        "P2",
        "darkening-over-body-copy",
        `A "${m[2]!.toLowerCase()}" overlay wraps a <${m[1]!.toLowerCase()}> that contains body copy — verify text near the edges keeps ≥ 4.5:1 contrast under the darkening.`,
      );
    }
  }

  // Stable order: P0, then P1, then P2 (each group preserves discovery order).
  const rank: Record<LensFindingSeverity, number> = { P0: 0, P1: 1, P2: 2 };
  return findings.sort((a, b) => rank[a.severity] - rank[b.severity]);
}

/** Format findings as the `"P1: <message>"` issue strings the critique pass collects. */
export function lensFindingsAsIssues(findings: LensFinding[]): string[] {
  return findings.map((f) => `${f.severity}: ${f.message}`);
}
