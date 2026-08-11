type JsonSchema = boolean | Record<string, unknown>;

export interface McpInputIssue {
  path: string;
  message: string;
}

function kind(value: unknown): string {
  if (value === null) return "null";
  if (Array.isArray(value)) return "array";
  return typeof value;
}

function stable(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.entries(value as Record<string, unknown>)
    .sort(([left], [right]) => left.localeCompare(right)).map(([key, child]) => `${JSON.stringify(key)}:${stable(child)}`).join(",")}}`;
  return JSON.stringify(value);
}

function matchesType(expected: string, value: unknown): boolean {
  if (expected === "null") return value === null;
  if (expected === "array") return Array.isArray(value);
  if (expected === "object") return value !== null && typeof value === "object" && !Array.isArray(value);
  if (expected === "integer") return typeof value === "number" && Number.isInteger(value);
  if (expected === "number") return typeof value === "number" && Number.isFinite(value);
  return typeof value === expected;
}

function check(schema: JsonSchema, value: unknown, path: string, issues: McpInputIssue[]): void {
  if (schema === true) return;
  if (schema === false) { issues.push({ path, message: "value is forbidden" }); return; }
  if (schema.not && (typeof schema.not === "boolean" || typeof schema.not === "object")) {
    const rejected: McpInputIssue[] = [];
    check(schema.not as JsonSchema, value, path, rejected);
    if (rejected.length === 0) { issues.push({ path, message: "matches a forbidden shape" }); return; }
  }
  const oneOf = Array.isArray(schema.oneOf) ? schema.oneOf as JsonSchema[] : undefined;
  const anyOf = Array.isArray(schema.anyOf) ? schema.anyOf as JsonSchema[] : undefined;
  const allOf = Array.isArray(schema.allOf) ? schema.allOf as JsonSchema[] : undefined;
  if (oneOf || anyOf) {
    const branches = oneOf ?? anyOf!;
    const matches = branches.filter((branch) => {
      const branchIssues: McpInputIssue[] = []; check(branch, value, path, branchIssues); return branchIssues.length === 0;
    }).length;
    if ((oneOf && matches !== 1) || (anyOf && matches === 0)) issues.push({ path, message: `does not match ${oneOf ? "exactly one" : "any"} permitted shape` });
    return;
  }
  if (allOf) for (const branch of allOf) check(branch, value, path, issues);
  if (Object.prototype.hasOwnProperty.call(schema, "const") && !Object.is(value, schema.const)) {
    issues.push({ path, message: `must equal ${JSON.stringify(schema.const)}` }); return;
  }
  if (Array.isArray(schema.enum) && !schema.enum.some((candidate) => Object.is(candidate, value))) {
    issues.push({ path, message: "is not an allowed value" }); return;
  }
  const expected = typeof schema.type === "string" ? [schema.type]
    : Array.isArray(schema.type) ? schema.type.filter((item): item is string => typeof item === "string") : [];
  if (expected.length > 0 && !expected.some((item) => matchesType(item, value))) {
    issues.push({ path, message: `must be ${expected.join(" or ")}, received ${kind(value)}` }); return;
  }
  if (typeof value === "string") {
    if (typeof schema.minLength === "number" && value.length < schema.minLength) issues.push({ path, message: `must contain at least ${schema.minLength} characters` });
    if (typeof schema.maxLength === "number" && value.length > schema.maxLength) issues.push({ path, message: `must contain at most ${schema.maxLength} characters` });
    if (typeof schema.pattern === "string") {
      try { if (!new RegExp(schema.pattern, "u").test(value)) issues.push({ path, message: "does not match the required pattern" }); }
      catch { issues.push({ path, message: "tool schema contains an invalid pattern" }); }
    }
  }
  if (typeof value === "number") {
    if (typeof schema.minimum === "number" && value < schema.minimum) issues.push({ path, message: `must be at least ${schema.minimum}` });
    if (typeof schema.maximum === "number" && value > schema.maximum) issues.push({ path, message: `must be at most ${schema.maximum}` });
    if (typeof schema.exclusiveMinimum === "number" && value <= schema.exclusiveMinimum) issues.push({ path, message: `must be greater than ${schema.exclusiveMinimum}` });
    if (typeof schema.exclusiveMaximum === "number" && value >= schema.exclusiveMaximum) issues.push({ path, message: `must be less than ${schema.exclusiveMaximum}` });
  }
  if (Array.isArray(value)) {
    if (typeof schema.minItems === "number" && value.length < schema.minItems) issues.push({ path, message: `must contain at least ${schema.minItems} items` });
    if (typeof schema.maxItems === "number" && value.length > schema.maxItems) issues.push({ path, message: `must contain at most ${schema.maxItems} items` });
    if (schema.uniqueItems === true && new Set(value.map(stable)).size !== value.length) issues.push({ path, message: "must contain unique items" });
    const prefixItems = Array.isArray(schema.prefixItems) ? schema.prefixItems as JsonSchema[]
      : Array.isArray(schema.items) ? schema.items as JsonSchema[] : undefined;
    if (prefixItems) prefixItems.forEach((item, index) => { if (index < value.length) check(item, value[index], `${path}/${index}`, issues); });
    else if (typeof schema.items === "boolean" || (schema.items && typeof schema.items === "object")) {
      value.forEach((item, index) => check(schema.items as JsonSchema, item, `${path}/${index}`, issues));
    }
  }
  if (value !== null && typeof value === "object" && !Array.isArray(value)) {
    const record = value as Record<string, unknown>;
    const properties = schema.properties && typeof schema.properties === "object" ? schema.properties as Record<string, JsonSchema> : {};
    const patterns = schema.patternProperties && typeof schema.patternProperties === "object" ? schema.patternProperties as Record<string, JsonSchema> : {};
    const required = Array.isArray(schema.required) ? schema.required.filter((item): item is string => typeof item === "string") : [];
    for (const key of required) if (!Object.prototype.hasOwnProperty.call(record, key)) issues.push({ path: `${path}/${key}`, message: "is required" });
    if (typeof schema.minProperties === "number" && Object.keys(record).length < schema.minProperties) issues.push({ path, message: `must contain at least ${schema.minProperties} properties` });
    if (typeof schema.maxProperties === "number" && Object.keys(record).length > schema.maxProperties) issues.push({ path, message: `must contain at most ${schema.maxProperties} properties` });
    for (const [key, child] of Object.entries(record)) {
      if (schema.propertyNames && (typeof schema.propertyNames === "boolean" || typeof schema.propertyNames === "object")) check(schema.propertyNames as JsonSchema, key, `${path}/${key}`, issues);
      if (properties[key]) { check(properties[key]!, child, `${path}/${key}`, issues); continue; }
      const matched = Object.entries(patterns).filter(([pattern]) => new RegExp(pattern, "u").test(key));
      if (matched.length > 0) { for (const [, childSchema] of matched) check(childSchema, child, `${path}/${key}`, issues); continue; }
      if (schema.additionalProperties === false) issues.push({ path: `${path}/${key}`, message: "is not permitted" });
      else if (schema.additionalProperties && typeof schema.additionalProperties === "object") check(schema.additionalProperties as JsonSchema, child, `${path}/${key}`, issues);
    }
  }
}

/** Validate the JSON-Schema subset emitted by ASA's TypeBox and literal MCP schemas. */
export function validateMcpInput(schema: JsonSchema, value: unknown): McpInputIssue[] {
  const issues: McpInputIssue[] = [];
  check(schema, value, "$", issues);
  return issues.slice(0, 24);
}
