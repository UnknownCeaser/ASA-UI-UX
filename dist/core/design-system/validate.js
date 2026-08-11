/**
 * ASA V5 — DesignSystem value validation. The token primitives DOCUMENT invariants (hex format,
 * fontWeight ∈ [1,1000], cubicBezier x ∈ [0,1], finite non-negative dimensions/durations) but the
 * types can't enforce them. The curated v1 tables always pass; this is the choke point a LATER
 * generative resolver (palette synthesis from a seed) or a workbench token-edit must clear before
 * the tokens reach a rendered page or a bench asset — so a malformed value can't propagate silently.
 */
import { forEachToken } from "./project.js";
const HEX = /^#([0-9a-f]{6}|[0-9a-f]{8})$/;
export function validateDesignSystem(ds) {
    const errors = [];
    forEachToken(ds, (path, t) => {
        switch (t.kind) {
            case "color":
                if (!HEX.test(t.hex))
                    errors.push(`${path}: invalid hex "${t.hex}" (want #rrggbb or #rrggbbaa, lowercase)`);
                break;
            case "fontWeight":
                if (!Number.isFinite(t.weight) || t.weight < 1 || t.weight > 1000)
                    errors.push(`${path}: fontWeight ${t.weight} out of [1,1000]`);
                break;
            case "cubicBezier": {
                if (t.value.some((n) => !Number.isFinite(n)))
                    errors.push(`${path}: cubicBezier has a non-finite control point`);
                const [x1, , x2] = t.value;
                if (x1 < 0 || x1 > 1 || x2 < 0 || x2 > 1)
                    errors.push(`${path}: cubicBezier x control points must be in [0,1] (got x1=${x1}, x2=${x2})`);
                break;
            }
            case "dimension":
            case "duration":
                if (!Number.isFinite(t.value) || t.value < 0)
                    errors.push(`${path}: ${t.kind} value ${t.value} must be finite and ≥ 0`);
                break;
            case "number":
                if (!Number.isFinite(t.value))
                    errors.push(`${path}: number value is not finite`);
                break;
            case "fontFamily":
                if (t.family.length === 0)
                    errors.push(`${path}: fontFamily stack is empty`);
                break;
        }
    });
    return { ok: errors.length === 0, errors };
}
//# sourceMappingURL=validate.js.map