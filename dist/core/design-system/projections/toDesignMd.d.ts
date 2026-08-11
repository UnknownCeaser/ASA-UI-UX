/**
 * V6 — the human-readable DESIGN.md view of an ASA identity (an export/read view, à la Open Design's
 * DESIGN.md). The DTCG doc (dtcg.ts) is the machine/interop + import format; this is the ownable prose a
 * person reads or hand-edits. It follows a 9-section shape (theme / color / type / spacing / motion /
 * components / voice / anti-patterns / agent-guide) so it reads like a real brand contract, not a token dump.
 */
import type { DesignSystem } from "../types.js";
/** Render a resolved DesignSystem to a DESIGN.md-style markdown document (export view; not the import format). */
export declare function toDesignMd(ds: DesignSystem): string;
//# sourceMappingURL=toDesignMd.d.ts.map