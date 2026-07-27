const deps = [
  "postgres-array",
  "postgres-bytea",
  "postgres-date",
  "postgres-interval",
  "pg-int8",
];
for (const d of deps) {
  process.stdout.write(`-> ${d} ... `);
  const t = Date.now();
  try {
    await import(d);
    process.stdout.write(`ok (${Date.now() - t}ms)\n`);
  } catch (e) {
    process.stdout.write(`ERROR: ${e.message}\n`);
  }
}
console.log("done");
