import { createHash } from "node:crypto";
import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative, resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { chromium } from "playwright";
import { canonicalV7Json } from "../src/core/v7/artifacts.js";

const root = resolve(process.argv.find((argument) => !argument.startsWith("--") && argument !== process.argv[0] && argument !== process.argv[1])
  ?? "output/calibration/asa-v7-calibration-v5-canary");
const replace = process.argv.includes("--replace");
const indexPath = join(root, "mcp-control-captures.json");
const digest = (bytes: Uint8Array) => `sha256:${createHash("sha256").update(bytes).digest("hex")}`;
const viewports = [
  { id: "narrow", width: 390, height: 844 },
  { id: "medium", width: 768, height: 900 },
  { id: "wide", width: 1440, height: 1000 },
] as const;

try {
  await stat(indexPath);
  if (!replace) throw new Error(`${relative(process.cwd(), indexPath)} already exists; pass --replace to deliberately recapture it.`);
} catch (error) {
  if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
}

const manifest = JSON.parse(await readFile(join(root, "manifest.json"), "utf8")) as {
  items?: { itemId?: unknown; source?: unknown; previewPath?: unknown }[];
};
if (!Array.isArray(manifest.items)) throw new Error("Control study manifest is malformed.");
const controls = manifest.items.filter((item) => item.source === "v5-control");
if (controls.length === 0) throw new Error("Control study contains no V5 controls.");

const browser = await chromium.launch({ headless: true });
const context = await browser.newContext({ colorScheme: "light", deviceScaleFactor: 1, locale: "en-US", reducedMotion: "reduce", timezoneId: "UTC" });
await context.route("**/*", async (route) => {
  const protocol = new URL(route.request().url()).protocol;
  if (protocol === "http:" || protocol === "https:") await route.abort("blockedbyclient");
  else await route.continue();
});
const page = await context.newPage();
const captured: { itemId: string; artifactDigest: string; capturePaths: string[] }[] = [];
try {
  for (const item of controls) {
    if (typeof item.itemId !== "string" || typeof item.previewPath !== "string") throw new Error("V5 control item is malformed.");
    const artifactPath = join(root, item.previewPath);
    const artifactBytes = await readFile(artifactPath);
    const captureDirectory = join(root, "controls", "captures", item.itemId);
    await mkdir(captureDirectory, { recursive: true });
    const capturePaths: string[] = [];
    for (const viewport of viewports) {
      await page.setViewportSize({ width: viewport.width, height: viewport.height });
      await page.goto(pathToFileURL(artifactPath).href, { waitUntil: "load" });
      await page.addStyleTag({ content: "*,*::before,*::after{animation:none!important;caret-color:transparent!important;scroll-behavior:auto!important;transition:none!important}" });
      await page.evaluate(async () => { await document.fonts.ready; window.scrollTo(0, 0); });
      const path = join(captureDirectory, `${viewport.id}.png`);
      await writeFile(path, await page.screenshot({ animations: "disabled", fullPage: false, type: "png" }));
      capturePaths.push(relative(root, path));
      if (viewport.id === "wide") {
        const fullPath = join(captureDirectory, "wide-full-page.png");
        const height = await page.evaluate(() => Math.max(document.documentElement.scrollHeight, document.body?.scrollHeight ?? 0));
        if (height > 20_000) throw new Error(`${item.itemId} exceeds the 20,000px frozen-control full-page limit.`);
        await writeFile(fullPath, await page.screenshot({ animations: "disabled", fullPage: true, type: "png" }));
        capturePaths.push(relative(root, fullPath));
      }
    }
    captured.push({ itemId: item.itemId, artifactDigest: digest(artifactBytes), capturePaths });
    process.stdout.write(`captured ${item.itemId}\n`);
  }
} finally {
  await context.close();
  await browser.close();
}

await mkdir(dirname(indexPath), { recursive: true });
await writeFile(indexPath, canonicalV7Json({ schemaVersion: 1, renderer: {
  engine: "playwright-chromium", colorScheme: "light", deviceScaleFactor: 1, locale: "en-US",
  reducedMotion: "reduce", timezoneId: "UTC", network: "blocked", viewports,
}, items: captured }), "utf8");
process.stdout.write(`${JSON.stringify({ index: relative(process.cwd(), indexPath), controls: captured.length, captures: captured.length * 4 }, null, 2)}\n`);
