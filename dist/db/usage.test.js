import { test } from "node:test";
import assert from "node:assert/strict";
import { periodKey, periodResetAt } from "./usage.js";
// Pure period-bucketing helpers (the DB reserve/release path is covered by a live integration run — the
// unit suite is DB-free). All computed in UTC so a period boundary doesn't drift with the server zone.
test("periodKey buckets by month / day in UTC", () => {
    const d = new Date("2026-07-11T23:30:00Z");
    assert.equal(periodKey("month", d), "2026-07");
    assert.equal(periodKey("day", d), "2026-07-11");
    // zero-padded
    assert.equal(periodKey("month", new Date("2026-03-04T00:00:00Z")), "2026-03");
    assert.equal(periodKey("day", new Date("2026-03-04T00:00:00Z")), "2026-03-04");
});
test("periodResetAt is the start of the NEXT bucket (UTC)", () => {
    const d = new Date("2026-07-11T23:30:00Z");
    assert.equal(periodResetAt("month", d).toISOString(), "2026-08-01T00:00:00.000Z");
    assert.equal(periodResetAt("day", d).toISOString(), "2026-07-12T00:00:00.000Z");
});
test("periodResetAt rolls the year over at December / month-end", () => {
    assert.equal(periodResetAt("month", new Date("2026-12-15T12:00:00Z")).toISOString(), "2027-01-01T00:00:00.000Z");
    assert.equal(periodResetAt("day", new Date("2026-12-31T12:00:00Z")).toISOString(), "2027-01-01T00:00:00.000Z");
    // day reset within a 31-day month
    assert.equal(periodResetAt("day", new Date("2026-01-31T09:00:00Z")).toISOString(), "2026-02-01T00:00:00.000Z");
});
//# sourceMappingURL=usage.test.js.map