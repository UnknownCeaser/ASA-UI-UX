import type { PageDocument, ValidationResult } from "./contracts.js";
/**
 * Version choke-point for persisted PageDocuments. Version 3 adds the durable register commitment;
 * v1/v2 bytes are upgraded only in memory before validation.
 * through this function so future versions can migrate old artifacts before validation.
 */
export declare function migratePageDocument(input: unknown): ValidationResult<PageDocument>;
//# sourceMappingURL=migrate.d.ts.map