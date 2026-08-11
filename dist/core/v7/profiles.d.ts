import type { ArchetypeProfile } from "./contracts.js";
import { type StyleIntent } from "./registers.js";
export declare const ARCHETYPE_PROFILES: readonly ArchetypeProfile[];
export declare function getArchetypeProfile(archetypeId: string): ArchetypeProfile | undefined;
export declare function getArchetypeRegister(archetypeId: string, registerId: string): import("./contracts.js").ArchetypeRegister | undefined;
export declare function resolveV7StyleIntentOwnership(intent: StyleIntent | undefined): {
    ok: true;
    value: StyleIntent | undefined;
} | {
    ok: false;
    error: string;
};
//# sourceMappingURL=profiles.d.ts.map