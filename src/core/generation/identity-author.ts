/**
 * Identity authoring — the model wears the archetype loosely.
 *
 * The archetype system used to be a cage: the same archetype always resolved to the same palette,
 * faces, and techniques, so every take on a direction looked alike. This pass puts the MODEL in the
 * creative-director seat: given the archetype (the house style) and the user's prompt (the client),
 * it authors a distinct take — a riffed on-mood palette, a display face from the stance's own vocab,
 * fresh technique moves, a signature moment, a voice — all inside the Identity schema, validated and
 * clamped here, and only THEN locked by resolveDesignSystem. Determinism starts at commitment
 * (the vibe's persisted DesignSystem), not at conception.
 *
 * Fail-open by design: any error, refusal, missing key, or invalid output returns null and the
 * pipeline proceeds with the canonical archetype exactly as before. Kill switch:
 * ASA_IDENTITY_AUTHOR=off.
 */

import { completeSimple, type Tool } from "@earendil-works/pi-ai/compat";
import { type Static, Type } from "@sinclair/typebox";
import type { Archetype, Identity } from "../archetypes/types.js";
import { getArchetypeBody } from "../archetypes/index.js";
import type { DesignVoice } from "../design-system/types.js";
import { displaySiblingsFor } from "../design-system/font-vocab.js";
import { LAYOUT_BY_STANCE } from "../design-system/tables.js";
import { resolveDesignSystem } from "../design-system/resolve.js";
import { getAsaApiKey, getAsaModel, forcedToolChoice } from "./model-config.js";
import type { JobCostMeter } from "./cost-meter.js";

// ─── Schema ──────────────────────────────────────────────────────────────────

const takeSchema = Type.Object({
  name: Type.String({
    description: "A name for THIS take — a riff on the archetype's name, specific to the brief (≤ 60 chars).",
  }),
  concept: Type.String({
    description:
      "The signature moment: ONE distinctive visual idea that makes this take memorable (a scene, a motif, an unexpected move). Concrete, not vibes.",
  }),
  palette: Type.Object(
    {
      bg: Type.String({ description: "Page background, 6-digit hex like #0b0e14." }),
      fg: Type.String({ description: "Body text colour, 6-digit hex. MUST hit ≥ 4.5:1 contrast on bg." }),
      accent: Type.String({ description: "The one loud colour, 6-digit hex. MUST hit ≥ 2:1 contrast on bg." }),
      muted: Type.String({ description: "Secondary text / captions, 6-digit hex. MUST hit ≥ 2.5:1 contrast on bg." }),
      surface: Type.String({ description: "Cards / panels, 6-digit hex, near bg." }),
    },
    { description: "A fresh colour story ON the archetype's mood — do NOT return the house defaults." },
  ),
  displayFace: Type.Optional(
    Type.String({ description: "Display typeface — pick from the provided list EXACTLY, or omit to keep the default." }),
  ),
  techniques: Type.Array(Type.String({ description: "One concrete visual move (a technique, not a platitude)." }), {
    minItems: 2,
    maxItems: 6,
    description: "3–6 visual moves for THIS take, replacing the house defaults.",
  }),
  voiceTone: Type.Optional(Type.String({ description: "One-line copy tone, e.g. 'dry, precise, quietly funny'." })),
  voiceVocabulary: Type.Optional(Type.Array(Type.String(), { maxItems: 6, description: "Words the copy leans on." })),
  voiceAvoid: Type.Optional(Type.Array(Type.String(), { maxItems: 6, description: "Words the copy never uses." })),
  antiPatterns: Type.Optional(
    Type.Array(Type.String(), { maxItems: 5, description: "Moves that would ruin this take (concrete bans)." }),
  ),
  layout: Type.Optional(
    Type.Object(
      {
        variant: Type.Optional(
          Type.String({
            description:
              "A layout skeleton id from the provided list — EXACT string, or omit to keep the canonical skeleton.",
          }),
        ),
      },
      { description: "The layout skeleton for THIS take — pick a variant to change how the page is structured." },
    ),
  ),
});

const takeTool: Tool = {
  name: "submit_identity_take",
  description: "Submit your authored take on the archetype for this brief. Call exactly once.",
  parameters: takeSchema,
};

// ─── Result type ─────────────────────────────────────────────────────────────

/** A validated, clamped creative take. Every field optional — whatever failed validation is dropped
 *  and the archetype default silently stands in for it. */
export interface AuthoredIdentity {
  name?: string;
  /** The signature moment — merged into the identity's techniques (drives the brief + composer). */
  concept?: string;
  techniques?: string[];
  palette?: { bg: string; fg: string; accent: string; muted: string; surface: string };
  /** A display face from the stance's sibling vocab — applied as tokens.typography.displayFamily[0]. */
  displayFace?: string;
  voice?: DesignVoice;
  antiPatterns?: string[];
  /** A layout-skeleton pick — the INDEX of the chosen variant in the stance's `variants`, resolved
   *  from the authored variant id. Threaded to resolve as `layoutVariant` (like paletteVariant). */
  layoutVariant?: number;
}

// ─── Validation helpers ──────────────────────────────────────────────────────

const HEX_RE = /^#?([0-9a-fA-F]{6})$/;

function normHex(raw: string | undefined): string | null {
  if (!raw) return null;
  const m = HEX_RE.exec(raw.trim());
  return m ? `#${m[1]!.toLowerCase()}` : null;
}

/** WCAG relative luminance of a #rrggbb colour. */
function relLuminance(hex: string): number {
  const chan = (i: number): number => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * chan(1) + 0.7152 * chan(3) + 0.0722 * chan(5);
}

/** WCAG contrast ratio between two #rrggbb colours. */
export function contrastRatio(a: string, b: string): number {
  const la = relLuminance(a);
  const lb = relLuminance(b);
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** Collapse whitespace + cap length (the brief renderer treats these as single-line strings). */
function clampLine(s: string, max: number): string {
  const collapsed = s.replace(/\s+/g, " ").trim();
  return collapsed.length > max ? `${collapsed.slice(0, max - 1)}…` : collapsed;
}

function clampLines(xs: string[] | undefined, maxItems: number, maxLen: number): string[] | undefined {
  if (!xs?.length) return undefined;
  const out = xs
    .filter((x) => typeof x === "string" && x.trim().length > 0)
    .slice(0, maxItems)
    .map((x) => clampLine(x, maxLen));
  return out.length ? out : undefined;
}

/** Validate + clamp a raw tool-call payload into an AuthoredIdentity. Exported for tests.
 *  Returns null when nothing usable survived. */
export function validateTake(raw: Static<typeof takeSchema>, identity: Identity): AuthoredIdentity | null {
  const take: AuthoredIdentity = {};

  const name = typeof raw.name === "string" ? clampLine(raw.name, 60) : "";
  if (name) take.name = name;

  const concept = typeof raw.concept === "string" ? clampLine(raw.concept, 240) : "";
  if (concept) take.concept = concept;

  const techniques = clampLines(raw.techniques, 6, 160);
  if (techniques) take.techniques = techniques;

  // Palette: all five roles must be valid hex AND the text roles must be legible on bg — fg is body
  // text (WCAG 4.5:1), muted is secondary text (2.5:1 floor — dim is fine, invisible is not), accent
  // must at least register (2:1). Any miss drops the WHOLE palette (a half-authored palette mixed
  // with house colours is an incoherent risk).
  if (raw.palette && typeof raw.palette === "object") {
    const bg = normHex(raw.palette.bg);
    const fg = normHex(raw.palette.fg);
    const accent = normHex(raw.palette.accent);
    const muted = normHex(raw.palette.muted);
    const surface = normHex(raw.palette.surface);
    if (
      bg && fg && accent && muted && surface &&
      contrastRatio(bg, fg) >= 4.5 &&
      contrastRatio(bg, muted) >= 2.5 &&
      contrastRatio(bg, accent) >= 2.0
    ) {
      take.palette = { bg, fg, accent, muted, surface };
    }
  }

  // Display face: exact (case-insensitive) member of the stance's own sibling vocab, else dropped.
  if (typeof raw.displayFace === "string" && raw.displayFace.trim()) {
    const vocab = displaySiblingsFor(identity.typographyStance);
    const hit = vocab.find((f) => f.toLowerCase() === raw.displayFace!.trim().toLowerCase());
    if (hit) take.displayFace = hit;
  }

  const voice: DesignVoice = {};
  if (typeof raw.voiceTone === "string" && raw.voiceTone.trim()) voice.tone = clampLine(raw.voiceTone, 160);
  const vocab = clampLines(raw.voiceVocabulary, 6, 60);
  if (vocab) voice.vocabulary = vocab;
  const avoid = clampLines(raw.voiceAvoid, 6, 60);
  if (avoid) voice.avoid = avoid;
  if (Object.keys(voice).length) take.voice = voice;

  const anti = clampLines(raw.antiPatterns, 5, 120);
  if (anti) take.antiPatterns = anti;

  // Layout skeleton: an exact (case-insensitive) id from the stance's curated variants → its INDEX
  // (parallel to displayFace against the font vocab). resolve consumes the index as layoutVariant;
  // the stance itself is never authored (it stays the archetype's soul).
  if (raw.layout && typeof raw.layout === "object" && typeof raw.layout.variant === "string" && raw.layout.variant.trim()) {
    const variants = LAYOUT_BY_STANCE[identity.layoutStance].variants;
    const idx = variants.findIndex((v) => v.id.toLowerCase() === raw.layout!.variant!.trim().toLowerCase());
    if (idx >= 0) take.layoutVariant = idx;
  }

  return Object.keys(take).length ? take : null;
}

/** Merge an authored take over the archetype: name + techniques (with the signature moment leading)
 *  replace the house defaults; id / description / mood / stances keep the archetype's soul (they drive
 *  palette-family, template pick, and the perturb vocab). */
export function mergeAuthoredIdentity(archetype: Archetype, take: AuthoredIdentity): Archetype {
  return {
    ...archetype,
    ...(take.name ? { name: take.name } : {}),
    techniques: [
      ...(take.concept ? [`Signature moment: ${take.concept}`] : []),
      ...(take.techniques?.length ? take.techniques : archetype.techniques),
    ],
  };
}

// ─── The authoring call ──────────────────────────────────────────────────────

/** Blank / malformed env (".env.example ships the var empty") must mean the DEFAULT, not Number("")=0. */
function authorMaxTokens(): number {
  const n = Number(process.env["ASA_IDENTITY_AUTHOR_MAX_TOKENS"] || NaN);
  return Number.isFinite(n) && n > 0 ? Math.max(256, n) : 2048;
}

/** Hard ceiling on the authoring call — a stalled provider stream must degrade to the canonical
 *  archetype, never wedge the fan-out lane (the catch only sees rejections; this makes hangs reject). */
const AUTHOR_TIMEOUT_MS = 30_000;

/** Cap on the dossier excerpt — the whole essay informs the riff, but the author's output is small
 *  and the call runs once per vibe, so keep the input bounded. */
const DOSSIER_CAP = 4000;

function buildAuthorPrompt(archetype: Identity, prompt: string): string {
  // The canonical resolve is pure + cheap; its palette anchors the riff ("this is the house colour
  // story — yours must be on-mood but NOT this").
  const base = resolveDesignSystem(archetype);
  const c = base.tokens.color;
  const faces = displaySiblingsFor(archetype.typographyStance);
  const dossier = getArchetypeBody(archetype.id);
  const lines: string[] = [];
  lines.push(`## The house style (archetype)`);
  lines.push(`Name: ${archetype.name}`);
  lines.push(`Direction: ${archetype.description}`);
  lines.push(`Mood: ${archetype.colorMood} · Type: ${archetype.typographyStance} · Layout: ${archetype.layoutStance}`);
  lines.push(`House palette (do NOT return these): bg ${c.bg.hex} · fg ${c.fg.hex} · accent ${c.accent.hex} · muted ${c.muted.hex} · surface ${c.surface.hex}`);
  if (archetype.techniques.length) lines.push(`House techniques (replace, don't repeat): ${archetype.techniques.join(" · ")}`);
  if (dossier) {
    lines.push(``);
    lines.push(`## The house dossier (study it — this is the world your take must belong to)`);
    lines.push(dossier.length > DOSSIER_CAP ? `${dossier.slice(0, DOSSIER_CAP - 1)}…` : dossier);
  }
  lines.push(``);
  lines.push(`## Display faces you may pick from (exact strings)`);
  lines.push(faces.join(" · "));
  const layoutVariants = LAYOUT_BY_STANCE[archetype.layoutStance].variants;
  lines.push(``);
  lines.push(`## Layout skeletons you may pick from (exact ids — omit to keep the canonical first one)`);
  for (const v of layoutVariants) lines.push(`- ${v.id} — ${v.label}: ${v.note}`);
  lines.push(``);
  lines.push(`## The client brief`);
  lines.push(prompt.replace(/\s+/g, " ").trim().slice(0, 600));
  lines.push(``);
  lines.push(`Author YOUR take. Same soul, fresh execution: an on-mood palette that is clearly not the house one (body text ≥ 4.5:1 on the background), 3-6 concrete visual moves for THIS brief, one signature moment, a copy voice, 2-5 concrete anti-patterns, and the layout skeleton that best fits the brief. Call submit_identity_take once.`);
  return lines.join("\n");
}

export interface AuthorDeps {
  /** Injectable LLM call (tests). Defaults to pi-ai completeSimple. */
  complete?: typeof completeSimple;
  /** Per-job cost meter — the authoring call is metered under "identity-author". */
  meter?: JobCostMeter;
}

/**
 * Author a creative take on `archetype` for `prompt`. Returns a validated take, or null (canonical
 * path) on ANY failure — this must never be able to break generation.
 */
export async function authorIdentity(
  archetype: Archetype,
  prompt: string,
  deps: AuthorDeps = {},
): Promise<AuthoredIdentity | null> {
  if ((process.env["ASA_IDENTITY_AUTHOR"] ?? "").toLowerCase() === "off") return null;
  try {
    const model = getAsaModel("archetype-select");
    const apiKey = getAsaApiKey("archetype-select");
    const force = forcedToolChoice("archetype-select", takeTool.name);
    const complete = deps.complete ?? completeSimple;
    // Two layers against a wedged lane: the signal aborts the provider stream, and the race frees
    // this await even if a provider ignores the signal (the orphaned request is then harmless).
    const timeout = AbortSignal.timeout(AUTHOR_TIMEOUT_MS);
    const response = await Promise.race([
      complete(
        model,
        {
          systemPrompt:
            "You are the creative director of a design studio known for never shipping the same page twice. You take a house style and a client brief and author a DISTINCT take: same soul, fresh execution. You never repeat the house defaults verbatim. Call submit_identity_take exactly once.",
          messages: [
            {
              role: "user",
              timestamp: Date.now(),
              content: [{ type: "text", text: buildAuthorPrompt(archetype, prompt) }],
            },
          ],
          tools: [takeTool],
        },
        {
          maxTokens: authorMaxTokens(),
          signal: timeout,
          ...(apiKey ? { apiKey } : {}),
          ...(force ? { toolChoice: force } : {}),
        },
      ),
      new Promise<never>((_, reject) => {
        timeout.addEventListener("abort", () => reject(new Error(`identity author timed out after ${AUTHOR_TIMEOUT_MS}ms`)), {
          once: true,
        });
      }),
    ]);
    deps.meter?.recordUsage("identity-author", model.id, response.usage);
    const call = response.content.find((c) => c.type === "toolCall" && c.name === takeTool.name);
    if (!call || call.type !== "toolCall") return null;
    return validateTake(call.arguments as Static<typeof takeSchema>, archetype);
  } catch (err) {
    // Fail-open to the canonical archetype — but SAY so, or a persistent config/provider failure
    // (bad key, dead endpoint) silently disables the feature and every design quietly goes canonical.
    console.warn(`[asa] identity author failed (canonical fallback): ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}
