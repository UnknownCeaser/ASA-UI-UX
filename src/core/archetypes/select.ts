/**
 * ASA v4 — Archetype Selection
 *
 * Step 1 of the new pipeline. A single fast LLM call scores all nine archetypes
 * against the user's prompt and returns the top-N (default 4) that will be
 * composed into vibes. This is the v4 equivalent of v3's diversity-manifesto
 * call — the difference is that archetype identities are pre-curated and
 * grounded, so there's no room for the LLM to hallucinate drift-toward-same
 * "contrasting" directions.
 *
 * Uses the archetype-select role + pi-ai's tool-call surface so the provider
 * returns a schema-validated arguments object. On any failure path we fall back
 * to a deterministic picker so the pipeline never stalls.
 */

import { completeSimple, type Tool } from "@earendil-works/pi-ai/compat";
import { type Static, Type } from "@sinclair/typebox";
import { ARCHETYPES, ARCHETYPE_IDS, getArchetype } from "./index.js";
import { getAsaApiKey, getAsaModel, forcedToolChoice } from "../generation/model-config.js";
import type { JobCostMeter } from "../generation/cost-meter.js";
import type { Archetype, ArchetypeScore } from "./types.js";

// ─── Schema ──────────────────────────────────────────────────────────────────

/** Constrain archetypeId to the registered ids — provider rejects hallucinated values. */
const archetypeIdSchema = Type.Union(
  ARCHETYPE_IDS.map((id) => Type.Literal(id)),
  { description: "Must be one of the ASA archetype ids exactly as provided." },
);

const selectionsSchema = Type.Object({
  selections: Type.Array(
    Type.Object({
      archetypeId: archetypeIdSchema,
      score: Type.Number({
        minimum: 1,
        maximum: 10,
        description:
          "Fit score 1-10. 9-10 = made-for-this-prompt match. 7-8 = strong fit. 4-6 = plausible but unremarkable. 1-3 = wrong tool.",
      }),
      reasoning: Type.String({
        minLength: 1,
        description: "One concrete line tying THIS prompt to THIS archetype's identity. Not generic archetype description.",
      }),
    }),
    {
      description:
        "Top-N archetypes ordered by fit. Must be diverse — do not return variations on the same aesthetic. The caller will trim to the requested N.",
    },
  ),
});

type ScoredSelection = Static<typeof selectionsSchema>["selections"][number];

const selectTool: Tool<typeof selectionsSchema> = {
  name: "submit_archetype_selections",
  description:
    "Submit the scored, ordered top-N archetype selections for the user's prompt. Call exactly once. Diversity over redundancy: do not include two archetypes that share the same primary aesthetic direction.",
  parameters: selectionsSchema,
};

// ─── Catalog rendering for the prompt ────────────────────────────────────────

function summarizeArchetype(a: Archetype): string {
  const primitive = a.primitives[0] ?? "css-only";
  return `- ${a.id} — ${a.name}: ${a.description} (primitive: ${primitive}, stance: ${a.colorMood} / ${a.typographyStance})`;
}

function buildUserPrompt(prompt: string, topN: number): string {
  const catalog = ARCHETYPES.map(summarizeArchetype).join("\n");
  return `USER PROMPT: ${prompt}

ARCHETYPE CATALOG:
${catalog}

Return the top ${topN} archetypes via the submit_archetype_selections tool. Diversity over redundancy.`;
}

// ─── Deterministic fallback ──────────────────────────────────────────────────

function fallbackSelection(topN: number): ArchetypeScore[] {
  const seen = new Set<string>();
  const picks: Archetype[] = [];
  for (const a of ARCHETYPES) {
    if (seen.has(a.colorMood)) continue;
    seen.add(a.colorMood);
    picks.push(a);
    if (picks.length >= topN) break;
  }
  for (const a of ARCHETYPES) {
    if (picks.length >= topN) break;
    if (!picks.includes(a)) picks.push(a);
  }
  return picks.slice(0, topN).map((a) => ({
    archetypeId: a.id,
    score: 5,
    reasoning: "Fallback selection — LLM scoring unavailable",
  }));
}

// ─── Aesthetic affinity (deterministic pull-through) ─────────────────────────
// The archetype-select LLM under-scores plainly-named directions — and on GLM providers frequently
// fails to tool-call AT ALL ("no tool call emitted by model"), so selection silently falls back to the
// prompt-BLIND colorMood picker. This guarantees that an aesthetic the user EXPLICITLY named surfaces
// and ranks competitively even in that case. Keyed on DISTINCTIVE vocabulary only (never generic product
// words like "dashboard"/"analytics"), so an ordinary prompt hits nothing. Idempotent; runs before the
// sort/slice + before caching so cached picks agree; only RAISES a score, never lowers an LLM's own pick.
// The three motion archetypes carry the extra mandate of exercising the cinemagraph engine.
const AESTHETIC_AFFINITY: { id: string; words: string[] }[] = [
  // motion archetypes (also guarantee the cinemagraph engine is exercised)
  { id: "fantasy-mythic", words: ["fantasy", "mythic", "myth", "legend", "dragon", "phoenix", "griffin", "wizard", "sorcer", "mage", "magic", "arcane", "rune", "elf", "elven", "dwarf", "orc", "realm", "kingdom", "quest", "saga", "enchant", "spell", "fae", "fairy", "medieval", "rpg", "lore", "guild", "dungeon", "wyvern", "wyrm"] },
  { id: "living-poster", words: ["cinematic", "cinema", "film", "movie", "trailer", "poster", "title sequence", "teaser", "noir", "blockbuster", "letterbox", "widescreen", "credits", "screening", "premiere"] },
  { id: "diorama-aquarium", words: ["aquarium", "underwater", "undersea", "diorama", "terrarium", "snow globe", "snowglobe", "jellyfish", "coral", "reef", "fish tank", "aquatic", "abyss", "deep sea", "biome", "habitat"] },
  // named still aesthetics
  { id: "solarpunk", words: ["solarpunk", "solar punk", "solar-punk", "eco-futur", "ecofutur", "biophilic", "greenhouse", "verdant", "botanical futur"] },
  { id: "steampunk", words: ["steampunk", "steam punk", "steam-punk", "victorian", "clockwork", "airship", "cogwork", "brass and copper"] },
  { id: "technical-blueprint", words: ["blueprint", "schematic", "technical drawing", "technical diagram", "cad drawing", "patent drawing", "engineering diagram", "design diagram", "draughting"] },
  { id: "cyberpunk-hud", words: ["cyberpunk", "cyber punk", "cyber-punk", "hud", "dystopian", "blade runner", "synthwave", "matrix rain", "neon-noir", "hacker terminal"] },
  { id: "y2k-vaporwave", words: ["y2k", "vaporwave", "vapor wave", "vapor-wave", "frutiger aero", "chrome dream", "early 2000s", "retrofuturistic 2000"] },
  { id: "brutalist-maximalist", words: ["brutalist", "brutalism", "raw concrete", "maximalist"] },
  { id: "neubrutalism-pop", words: ["neubrutalism", "neo-brutalis", "neobrutalism", "sticker-pop"] },
  { id: "bauhaus-constructivist", words: ["bauhaus", "constructivist", "constructivism", "de stijl", "suprematis"] },
  { id: "art-deco-luxe", words: ["art deco", "art-deco", "artdeco", "gatsby", "gilded age", "deco luxe", "1920s glamour"] },
  { id: "swiss-modernist", words: ["swiss style", "swiss design", "swiss modernist", "international typographic", "helvetica grid"] },
  { id: "newsprint-broadsheet", words: ["newsprint", "newspaper", "broadsheet", "tabloid", "gazette"] },
  { id: "terminal-interactive", words: ["terminal aesthetic", "retro terminal", "command line", "green phosphor", "console ui", "ascii terminal", "ssh into", "ssh'd", "tui"] },
  { id: "glitch-broken", words: ["glitch", "databend", "datamosh", "corrupted aesthetic", "broken web"] },
  { id: "soft-organic", words: ["soft organic", "biomorphic", "wellness brand", "calm natural", "blobby organic"] },
  { id: "liquid-text", words: ["liquid text", "fluid morph", "gooey", "metaball", "liquid metal"] },
  { id: "webgl-experience", words: ["webgl", "three.js", "threejs", "3d immersive", "shader experience", "webgl experience"] },
  { id: "generative-procedural", words: ["generative art", "procedural", "flow field", "algorithmic art", "particle system"] },
  { id: "collage-motion", words: ["collage", "cutout", "scrapbook", "zine", "mixed media"] },
];

// An explicitly-NAMED aesthetic is a guarantee, not a suggestion — it must outrank any LLM pick. The
// select schema caps scores at 10, so a floor ABOVE 10 pins a named aesthetic into the top-N even when
// the LLM independently scores an off-target archetype a 10 (e.g. reading "ascii" as terminal-interactive
// and burying the user's requested "solarpunk"). Still only RAISES a score, never lowers one.
const NAMED_AESTHETIC_SCORE = 11;

/** Ensure any archetype whose distinctive vocabulary the prompt hits is GUARANTEED into the top-N (a named
 *  aesthetic outranks the LLM's 1-10). Mutates in place. Exported (as applyMotionAffinity for back-compat). */
export function applyMotionAffinity(selections: ArchetypeScore[], prompt: string): void {
  const q = prompt.toLowerCase();
  for (const { id, words } of AESTHETIC_AFFINITY) {
    if (!words.some((w) => q.includes(w))) continue;
    const existing = selections.find((s) => s.archetypeId === id);
    const boosted = Math.max(existing?.score ?? 0, NAMED_AESTHETIC_SCORE);
    if (existing) {
      existing.score = boosted;
    } else {
      selections.push({
        archetypeId: id,
        score: boosted,
        reasoning: `Prompt explicitly names ${id}'s aesthetic — deterministically guaranteed in selection.`,
      });
    }
  }
}

// ─── Public API ──────────────────────────────────────────────────────────────

export interface SelectArchetypesResult {
  /** Ordered top-N — highest score first */
  selections: ArchetypeScore[];
  /** Resolved archetype objects in the same order as selections */
  archetypes: Archetype[];
  /** True if we had to fall back to the deterministic picker */
  fallbackUsed: boolean;
}

// A tool-call args object is tiny; the pi-ai default cap is model.maxTokens/3 (tens of thousands on a
// 1M-context model), which lets a mis-behaving provider (e.g. GLM ignoring a stop) ramble past the tool
// call. Bound it — the successful path stops at the tool call well under this. Env-overridable.
const SELECT_MAX_TOKENS = Math.max(256, Number(process.env["ASA_SELECT_MAX_TOKENS"] ?? 2048));

// Memoize the selection LLM call by (n, prompt). A fork / append / re-run on the SAME prompt reuses the
// directions instead of paying the call again (the pipeline already reuses directions WITHIN a job; this
// extends it ACROSS jobs). Only clean LLM results are cached — a fallback/padded result stays uncached so
// a transient failure is retried, not stuck. Process-local; prompts are bounded per session.
const selectionCache = new Map<string, SelectArchetypesResult>();
const cacheKey = (n: number, prompt: string): string => `${n}:${prompt}`;

/**
 * Score all nine archetypes against the prompt, return the top N.
 * Never throws — on any failure path the fallback picker guarantees a result.
 */
export async function selectArchetypes(
  prompt: string,
  topN: number = 4,
  meter?: JobCostMeter,
): Promise<SelectArchetypesResult> {
  const n = Math.max(1, Math.min(topN, ARCHETYPES.length));

  // Memo hit → skip the LLM entirely. Return a fresh copy so a caller can't mutate the cached arrays
  // (archetype refs are shared + immutable; the selection wrappers are cloned).
  const cached = selectionCache.get(cacheKey(n, prompt));
  if (cached) {
    return {
      selections: cached.selections.map((s) => ({ ...s })),
      archetypes: [...cached.archetypes],
      fallbackUsed: false,
    };
  }

  const model = getAsaModel("archetype-select");
  const apiKey = getAsaApiKey("archetype-select");
  const forceSelect = forcedToolChoice("archetype-select", selectTool.name);

  let selections: ArchetypeScore[] | null = null;

  try {
    const response = await completeSimple(
      model,
      {
        systemPrompt:
          "You curate creative directions for rule-breaking web design. Score every archetype 1-10 for fit with the user's prompt and call submit_archetype_selections exactly once with your top picks. Diversity over redundancy.",
        messages: [
          {
            role: "user",
            timestamp: Date.now(),
            content: [{ type: "text", text: buildUserPrompt(prompt, n) }],
          },
        ],
        tools: [selectTool],
      },
      {
        maxTokens: SELECT_MAX_TOKENS,
        ...(apiKey ? { apiKey } : {}),
        // V6: FORCE the tool call (weak tool-callers otherwise reply in prose → the fallback path).
        ...(forceSelect ? { toolChoice: forceSelect } : {}),
      },
    );

    // Meter the one live selection call (a cache hit returned above pays nothing, correctly).
    meter?.recordUsage("archetype-select", model.id, response.usage);

    const toolCall = response.content.find((c) => c.type === "toolCall" && c.name === selectTool.name);
    if (toolCall && toolCall.type === "toolCall") {
      const args = toolCall.arguments as Static<typeof selectionsSchema>;
      // De-duplicate — LLM occasionally returns the same id twice with different scores.
      const seen = new Set<string>();
      const deduped: ArchetypeScore[] = [];
      for (const s of args.selections as ScoredSelection[]) {
        if (seen.has(s.archetypeId)) continue;
        seen.add(s.archetypeId);
        deduped.push({ archetypeId: s.archetypeId, score: s.score, reasoning: s.reasoning.trim() });
      }
      selections = deduped.length > 0 ? deduped : null;
    } else {
      console.warn("[asa] archetype selection: no tool call emitted by model");
    }
  } catch (err) {
    console.warn(`[asa] archetype selection LLM call failed: ${String(err)}`);
  }

  let fallbackUsed = false;
  if (!selections || selections.length === 0) {
    selections = fallbackSelection(n);
    fallbackUsed = true;
  }

  // Deterministic pull-through: guarantee a motion archetype the prompt vocabulary calls for is present
  // and ranked before we trim to N (runs on both the LLM and fallback paths, and before the cache set).
  applyMotionAffinity(selections, prompt);

  selections.sort((a, b) => b.score - a.score);
  selections = selections.slice(0, n);

  if (selections.length < n) {
    const have = new Set(selections.map((s) => s.archetypeId));
    for (const a of ARCHETYPES) {
      if (selections.length >= n) break;
      if (have.has(a.id)) continue;
      selections.push({
        archetypeId: a.id,
        score: 4,
        reasoning: "Padded — LLM returned insufficient selections",
      });
    }
    fallbackUsed = true;
  }

  const archetypes = selections
    .map((s) => getArchetype(s.archetypeId))
    .filter((a): a is Archetype => a !== undefined);

  const result: SelectArchetypesResult = { selections, archetypes, fallbackUsed };
  // Cache only a CLEAN result (LLM succeeded + returned enough) — a fallback/padded one is degraded and
  // should be retried on the next same-prompt job, not memoized.
  if (!fallbackUsed) selectionCache.set(cacheKey(n, prompt), result);
  return result;
}

/** Clear the memo cache (tests; or an operator forcing fresh selection). */
export function clearSelectionCache(): void {
  selectionCache.clear();
}
