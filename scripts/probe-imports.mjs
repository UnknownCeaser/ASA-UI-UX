// Diagnostic: import each module the server depends on, in order,
// logging before/after so we can see which one hangs.
const modules = [
  "../src/db/client.ts",
  "../src/core/inspiration/engine.ts",
  "../src/core/generation/pipeline.ts",
  "../src/core/variation/matrix.ts",
  "../src/core/variation/classifier.ts",
  "../src/core/style-dropper/dropper.ts",
  "../src/core/generation/react-export.ts",
  "../src/core/primitives/pretext.ts",
  "../src/integrations/openpencil/client.ts",
  "../src/integrations/openpencil/convert.ts",
  "../src/core/archetypes/index.ts",
  "../src/core/generation/refine.ts",
  "../src/types.ts",
];

for (const m of modules) {
  process.stdout.write(`-> ${m} ... `);
  const t = Date.now();
  try {
    await import(m);
    process.stdout.write(`ok (${Date.now() - t}ms)\n`);
  } catch (e) {
    process.stdout.write(`ERROR: ${e.message}\n`);
  }
}
console.log("done");
