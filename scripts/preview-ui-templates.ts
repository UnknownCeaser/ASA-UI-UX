/**
 * Seed the library with UI-template renders — the zero-LLM "AI UI designer" preview.
 *
 *   npx tsx --env-file=.env scripts/preview-ui-templates.ts
 *
 * Renders every shell × region combo across three identities (one combo each, rotated) plus the
 * full 9-combo spread on the first identity, finalizes (safari fallbacks + section ids so the
 * refinement canvas can target elements), writes the HTML files, and inserts designs rows —
 * they appear in the library and open on the canvas like any vibe. $0.00 — no model calls.
 */

import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { EDITORIAL_KINETIC, TERMINAL_INTERACTIVE, BRUTALIST_MAXIMALIST } from "../src/core/archetypes/index.js";
import { resolveDesignSystem } from "../src/core/design-system/index.js";
import { finalizeDesignHtml } from "../src/core/generation/css-compat.js";
import { renderUIPage, uiTemplateCombos } from "../src/core/templates/ui/index.js";
import { saveDesign, closePool } from "../src/db/client.js";

const DESIGNS_DIR = resolve("output/designs");
await mkdir(DESIGNS_DIR, { recursive: true });

const IDENTITIES = [
  { archetype: EDITORIAL_KINETIC, prompt: "a food delivery admin dashboard" },
  { archetype: TERMINAL_INTERACTIVE, prompt: "a game ops console for players and sessions" },
  { archetype: BRUTALIST_MAXIMALIST, prompt: "an invoice tracker for freelancers" },
] as const;

let n = 0;
for (const [i, spec] of IDENTITIES.entries()) {
  const combos = i === 0 ? uiTemplateCombos() : [uiTemplateCombos()[(i * 4) % uiTemplateCombos().length]!];
  for (const combo of combos) {
    const id = randomUUID();
    const ds = resolveDesignSystem(spec.archetype as never, { vibeId: id, prompt: spec.prompt } as never);
    const { html, shellId, regionId } = renderUIPage(ds, { ...combo, prompt: spec.prompt });
    const finalized = finalizeDesignHtml(html, ds);
    const name = `ui-${shellId}-${regionId}-${id.slice(0, 8)}.html`;
    await writeFile(resolve(DESIGNS_DIR, name), finalized, "utf8");
    await saveDesign({
      id,
      prompt: `[UI] ${spec.prompt} — ${shellId} / ${regionId}`,
      filepath: resolve(DESIGNS_DIR, name),
      html: finalized,
      archetypeId: (spec.archetype as { id?: string }).id,
      ds: ds as unknown,
    });
    n++;
    console.log(`seeded ${name} (${(finalized.length / 1024).toFixed(0)} KB)`);
  }
}
console.log(`done — ${n} UI designs in the library`);
await closePool();
