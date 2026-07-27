console.log("before pg import");
const t = Date.now();
const pg = await import("pg");
console.log(`after pg import (${Date.now() - t}ms)`, Object.keys(pg));
console.log("done");
