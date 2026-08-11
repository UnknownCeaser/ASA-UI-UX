import test from "node:test";
import assert from "node:assert/strict";
import { Type } from "@sinclair/typebox";
import { validateMcpInput } from "./input-validation.js";

test("MCP input validation enforces closed TypeBox records and bounded arrays", () => {
  const schema = Type.Object({ id: Type.String({ pattern: "^[a-z]+$" }), values: Type.Array(Type.Integer({ minimum: 1 }),
    { minItems: 2, maxItems: 3, uniqueItems: true }) }, { additionalProperties: false });
  assert.deepEqual(validateMcpInput(schema, { id: "valid", values: [1, 2] }), []);
  const issues = validateMcpInput(schema, { id: "INVALID", values: [0, 0], extra: true });
  assert.deepEqual(issues.map((issue) => issue.path), ["$/id", "$/values", "$/values/0", "$/values/1", "$/extra"]);
});

test("MCP input validation supports unions, tuples, records, null, and false item schemas", () => {
  const schema = Type.Object({ pair: Type.Tuple([Type.String(), Type.Integer()]), values: Type.Record(Type.String({ pattern: "^[a-z]+$" }), Type.String(), { additionalProperties: false }),
    nullable: Type.Union([Type.Null(), Type.Object({ enabled: Type.Boolean() }, { additionalProperties: false })]),
    empty: Type.Array(Type.Never(), { maxItems: 0 }) }, { additionalProperties: false });
  assert.deepEqual(validateMcpInput(schema, { pair: ["x", 1], values: { ok: "yes" }, nullable: null, empty: [] }), []);
  assert.ok(validateMcpInput(schema, { pair: [1, "x"], values: { BAD: 1 }, nullable: { enabled: "yes" }, empty: [1] }).length >= 5);
});
