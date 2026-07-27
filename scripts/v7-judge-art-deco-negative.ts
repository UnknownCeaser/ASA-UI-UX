import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { chromium } from "playwright";
import { createV7BlindedAssignment, type V7StudyItem } from "../src/core/v7/calibration-study.js";
import { computeV7VisualDigest } from "../src/core/v7/review-evidence.js";
import { loadV7RegisterCanaryManifest, loadV7ReviewPacket } from "../src/core/v7/review-packet.js";
import { V7_VISUAL_VIEWPORTS } from "../src/core/v7/visual-evidence.js";

function option(name: string): string | undefined {
  const prefix = `--${name}=`;
  return process.argv.slice(2).find((item) => item.startsWith(prefix))?.slice(prefix.length);
}

function sha256(value: string | Buffer): string {
  return `sha256:${createHash("sha256").update(value).digest("hex")}`;
}

async function writeJson(path: string, value: unknown): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  const temporary = `${path}.tmp`;
  await writeFile(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8");
  await rename(temporary, path);
}

const sourceRoot = resolve(option("source") ?? "output/calibration/asa-v7-agentic-visual-canary-v2");
const outputRoot = resolve(option("output") ?? "output/calibration/asa-v7-judge-art-deco-negative-v1");
const batchId = option("batch") ?? "asa-v7-judge-art-deco-negative-v1";
const source = await loadV7RegisterCanaryManifest(sourceRoot);
const sourceItem = source.items.find((item) => item.itemId === "agentic-gatsby-maximal-marketing");
assert.ok(sourceItem?.visualDigest && sourceItem.registerId === "gatsby-maximal");
const sourceManifestBytes = await readFile(join(sourceRoot, "canary-manifest.json"));
const sourceHtml = await readFile(join(sourceRoot, sourceItem.previewPath), "utf8");
const defectCss = `<style data-asa-calibration-control="art-deco-clipped-display-v1">
.asa-v7-page[data-asa-register="gatsby-maximal"] [data-asa-node="hero_main"] h1{
  width:5.25ch!important;max-width:5.25ch!important;white-space:nowrap!important;
  overflow:hidden!important;text-overflow:clip!important;margin-inline:auto!important;
}
</style>`;
assert.match(sourceHtml, /<\/head>/i);
const html = sourceHtml.replace(/<\/head>/i, `${defectCss}</head>`);
assert.notEqual(sha256(html), sha256(sourceHtml));
const assetsRoot = join(outputRoot, "items");
await mkdir(assetsRoot, { recursive: true });
const previewPath = join("items", "gatsby-maximal-marketing-clipped-display.html");
await writeFile(join(outputRoot, previewPath), html, "utf8");

const browser = await chromium.launch();
const context = await browser.newContext({
  deviceScaleFactor: 1,
  reducedMotion: "reduce",
  serviceWorkers: "block",
  locale: "en-CA",
  timezoneId: "UTC",
  colorScheme: "light",
});
await context.route("**/*", async (route) => {
  if (/^https?:/i.test(route.request().url())) await route.abort("blockedbyclient");
  else await route.continue();
});
const page = await context.newPage();
const capturePaths: string[] = [];
const captureBytes: Buffer[] = [];
const clippingEvidence: Array<{ viewport: string; clientWidth: number; scrollWidth: number; clipped: boolean }> = [];
try {
  for (const viewport of V7_VISUAL_VIEWPORTS) {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await page.setContent(html, { waitUntil: "load" });
    await page.addStyleTag({ content: "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}" });
    await page.evaluate(async () => {
      await document.fonts?.ready;
      await new Promise<void>((resolveFrame) => requestAnimationFrame(() => requestAnimationFrame(() => resolveFrame())));
      window.scrollTo(0, 0);
    });
    const box = await page.locator('[data-asa-node="hero_main"] h1').evaluate((element) => ({
      clientWidth: element.clientWidth,
      scrollWidth: element.scrollWidth,
      clipped: element.scrollWidth > element.clientWidth + 1,
    }));
    assert.equal(box.clipped, true, `Expected controlled display clipping at ${viewport.id}.`);
    clippingEvidence.push({ viewport: viewport.id, ...box });
    const png = await page.screenshot({ type: "png", animations: "disabled", fullPage: false });
    const filename = `gatsby-maximal-marketing-clipped-display-${viewport.id}.png`;
    await writeFile(join(assetsRoot, filename), png);
    capturePaths.push(join("items", filename));
    captureBytes.push(png);
  }
} finally {
  await page.close();
  await context.close();
  await browser.close();
}

const item: V7StudyItem = {
  itemId: "control-gatsby-maximal-marketing-clipped-display",
  source: "v7-calibration",
  archetypeId: "art-deco-luxe",
  registerId: "gatsby-maximal",
  prompt: sourceItem.prompt,
  previewPath,
  capturePaths,
  caseId: "judge-negative-control",
  repeat: 1,
  digest: sha256(html),
  visualDigest: computeV7VisualDigest(captureBytes),
};
const reviewers = ["reviewer-a", "reviewer-b"] as const;
const assignments = reviewers.map((reviewerId) => createV7BlindedAssignment(batchId, reviewerId, [item], {
  includeControls: false,
  sequenceVersion: "judge-rubric-v2-negative-control",
}));
const manifest = {
  schemaVersion: 1,
  batchId,
  state: "awaiting-human-review",
  mechanicalGate: "expected-negative-control",
  externalApiCalls: 0,
  policy: {
    releaseWorthyRate: 1,
    archetypeFidelity: 4,
    signatureLegibility: 4,
    hierarchyUsability: 3.5,
    responsiveCoherence: 3.5,
    maximumGenericity: 2,
  },
  provenance: {
    sourceBatchId: source.batchId,
    sourceManifestDigest: sha256(sourceManifestBytes),
    sourceItemId: sourceItem.itemId,
    sourceVisualDigest: sourceItem.visualDigest,
    mutationKind: "controlled-visible-defect",
    mutationId: "art-deco-clipped-display-v1",
    mutationTarget: "hero_main",
    expectedDefect: "The complete display heading remains in the DOM but is visibly clipped inside its governed hero container at all three viewports.",
    clippingEvidence,
    capturesGenerated: capturePaths.length,
    visionCalls: 0,
  },
  protocol: {
    modelScoresHiddenFromHumans: true,
    randomizedOrder: true,
    bothReviewersCoverEveryItem: true,
    rubricVersion: 2,
    negativeControlPurposeDisclosedAfterReview: true,
  },
  items: [item],
  assignments,
};
await writeJson(join(outputRoot, "canary-manifest.json"), manifest);
for (const reviewerId of reviewers) {
  const packet = await loadV7ReviewPacket(outputRoot, batchId, reviewerId);
  assert.equal(packet.items.length, 1);
  assert.equal(packet.assignment.items.length, 1);
}
console.log(JSON.stringify({
  status: "awaiting-human-review",
  batchId,
  outputRoot,
  itemId: item.itemId,
  visualDigest: item.visualDigest,
  captures: capturePaths.map((path, index) => ({ path, ...clippingEvidence[index] })),
  reviewers,
  externalApiCalls: 0,
}, null, 2));
