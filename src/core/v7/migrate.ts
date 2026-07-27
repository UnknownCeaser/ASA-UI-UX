import type { Diagnostic, PageDocument, ValidationResult } from "./contracts.js";
import { validatePageDocument } from "./validate.js";
import { createDefaultArtistryIntent } from "./artistry.js";
import { getArchetypeProfile } from "./profiles.js";
import { CANONICAL_REGISTER_BY_ARCHETYPE, resolveStyleCommitment } from "./registers.js";

/**
 * Version choke-point for persisted PageDocuments. Version 3 adds the durable register commitment;
 * v1/v2 bytes are upgraded only in memory before validation.
 * through this function so future versions can migrate old artifacts before validation.
 */
export function migratePageDocument(input: unknown): ValidationResult<PageDocument> {
  if (!input || typeof input !== "object") return validatePageDocument(input);
  const version = (input as { schemaVersion?: unknown }).schemaVersion;
  if (version === 1 || version === 2) {
    try {
      const legacy = structuredClone(input) as {
        schemaVersion: number;
        identity?: { archetypeId?: string };
        nodes?: PageDocument["nodes"];
        artistry?: unknown;
        style?: unknown;
      };
      if (!legacy.identity?.archetypeId || !Array.isArray(legacy.nodes)) return validatePageDocument(input);
      const profile = getArchetypeProfile(legacy.identity.archetypeId);
      const registerId = CANONICAL_REGISTER_BY_ARCHETYPE[legacy.identity.archetypeId];
      const register = profile?.registers.find((candidate) => candidate.id === registerId);
      if (!register) return validatePageDocument(input);
      legacy.schemaVersion = 3;
      legacy.style = resolveStyleCommitment(register, {}, "migration");
      legacy.artistry = createDefaultArtistryIntent(legacy.identity.archetypeId, legacy.nodes, register.id);
      return validatePageDocument(legacy);
    } catch {
      return validatePageDocument(input);
    }
  }
  if (version !== 3) {
    const diagnostic: Diagnostic = {
      code: "V7_SCHEMA_UNSUPPORTED_VERSION",
      severity: "error",
      owner: "document",
      path: "/schemaVersion",
      message: `Unsupported PageDocument schema version: ${String(version)}.`,
    };
    return { ok: false, diagnostics: [diagnostic] };
  }
  return validatePageDocument(input);
}
