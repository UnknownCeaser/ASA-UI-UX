/**
 * V6 — the human-readable DESIGN.md view of an ASA identity (an export/read view, à la Open Design's
 * DESIGN.md). The DTCG doc (dtcg.ts) is the machine/interop + import format; this is the ownable prose a
 * person reads or hand-edits. It follows a 9-section shape (theme / color / type / spacing / motion /
 * components / voice / anti-patterns / agent-guide) so it reads like a real brand contract, not a token dump.
 */

import type { DesignSystem, DesignVoice } from "../types.js";

const hex = (v: { hex: string }) => `\`${v.hex}\``;
const fam = (v: { family: string[] }) => v.family.join(", ");
const dim = (v: { value: number; unit: string }) => `${v.value}${v.unit}`;

function voiceBlock(voice?: DesignVoice): string[] {
  if (!voice || (!voice.tone && !voice.vocabulary?.length && !voice.avoid?.length)) {
    return ["_(inherits the aesthetic — no explicit voice set)_"];
  }
  const out: string[] = [];
  if (voice.tone) out.push(`**Tone** — ${voice.tone}`);
  if (voice.vocabulary?.length) out.push(`**Leans on** — ${voice.vocabulary.join(", ")}`);
  if (voice.avoid?.length) out.push(`**Avoids** — ${voice.avoid.join(", ")}`);
  return out;
}

/** Render a resolved DesignSystem to a DESIGN.md-style markdown document (export view; not the import format). */
export function toDesignMd(ds: DesignSystem): string {
  const t = ds.tokens;
  const c = t.color;
  const ty = t.typography;
  const L: string[] = [];

  L.push(`# ${ds.meta.name}`, "");
  L.push(`> ASA identity · archetype \`${ds.meta.archetypeId}\`${ds.meta.prompt ? ` · brief from: "${ds.meta.prompt}"` : ""}`, "");

  L.push("## 1. Visual Theme & Atmosphere", "");
  L.push(ds.brief?.trim() || "_(no brief)_", "");

  L.push("## 2. Color Palette & Roles", "");
  L.push(`- **Background** — ${hex(c.bg)}`);
  L.push(`- **Foreground / text** — ${hex(c.fg)}`);
  L.push(`- **Accent** — ${hex(c.accent)}`);
  L.push(`- **Muted / secondary** — ${hex(c.muted)}`);
  L.push(`- **Surface** — ${hex(c.surface)}`, "");

  L.push("## 3. Typography Rules", "");
  L.push(`- **Display** — ${fam(ty.displayFamily)} (weight ${ty.weightBold.weight})`);
  L.push(`- **Body** — ${fam(ty.bodyFamily)} (weight ${ty.weightRegular.weight})`);
  L.push(`- **Mono** — ${fam(ty.monoFamily)}`);
  L.push(`- **Scale** — ${dim(ty.scale.xs)} → ${dim(ty.scale["4xl"])}`, "");

  L.push("## 4. Spacing & Layout", "");
  L.push(`- **Space ramp** — ${dim(t.space.xs)} … ${dim(t.space["2xl"])}`);
  L.push(`- **Grid** — ${t.grid.columns.value} cols · gutter ${dim(t.grid.gutter)} · max-width ${dim(t.grid.maxWidth)}`);
  L.push(`- **Radius** — sm ${dim(t.radius.sm)} · md ${dim(t.radius.md)} · lg ${dim(t.radius.lg)}`, "");

  L.push("## 5. Motion", "");
  L.push(`- **Durations** — fast ${dim(t.motion.durationFast)} · base ${dim(t.motion.durationBase)} · slow ${dim(t.motion.durationSlow)}`);
  L.push(`- **Easing** — standard [${t.motion.easeStandard.value.join(", ")}]`, "");

  L.push("## 6. Component Stylings", "");
  L.push(`Derive surfaces, borders and elevation from the tokens above — surface ${hex(c.surface)} on ${hex(c.bg)}, accent ${hex(c.accent)} used sparingly.`, "");

  L.push("## 7. Voice", "");
  L.push(...voiceBlock(ds.voice), "");

  L.push("## 8. Anti-patterns (never do this)", "");
  if (ds.antiPatterns?.length) {
    for (const a of ds.antiPatterns) L.push(`- ${a}`);
  } else {
    L.push("_(none specified — the craft-floor bans still apply)_");
  }
  L.push("");

  L.push("## 9. Agent Prompt Guide", "");
  L.push("Read this identity as a locked contract: use the exact token values, keep the accent rare, honor the voice, and never do the anti-patterns above.", "");

  return L.join("\n").trimEnd() + "\n";
}
