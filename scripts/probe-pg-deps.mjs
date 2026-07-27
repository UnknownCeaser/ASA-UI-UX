const deps = ["pg-types", "pg-connection-string", "pg-pool", "pg-protocol", "pgpass"];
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
