import type { Diagnostic, PageDocument } from "./contracts.js";
import { compilePageDocument } from "./compiler.js";
import {
  applyAuthoringOperation,
  type AuthoringOperation,
  type AuthoringOperationResult,
  type AuthoringValidationMode,
} from "./authoring-operations.js";

export interface AuthoringHistoryEntry {
  sequence: number;
  operation: AuthoringOperation;
  document: PageDocument;
}

/** Provider- and transport-neutral mutable state for one bounded authoring transaction. */
export class AuthoringSession {
  #document: PageDocument;
  #history: AuthoringHistoryEntry[] = [];
  #initialDocument: PageDocument;
  #authorshipBaseline: PageDocument;
  #styleCommitted: boolean;
  #styleCommitSequence: number | null = null;

  constructor(
    initialDocument: PageDocument,
    readonly maxOperations = 32,
    readonly requireStyleCommitment = false,
    readonly validationMode: AuthoringValidationMode = "complete",
  ) {
    // The initial draft must be structurally legal, but distinctiveness belongs to the completed page.
    const compiled = compilePageDocument(initialDocument, { distinctivenessGate: "report" });
    if (!compiled.ok) throw new Error(`Invalid initial v7 document: ${compiled.diagnostics.map((item) => item.message).join("; ")}`);
    this.#document = structuredClone(initialDocument);
    this.#initialDocument = structuredClone(initialDocument);
    this.#authorshipBaseline = structuredClone(initialDocument);
    this.#styleCommitted = !requireStyleCommitment;
  }

  get operationCount(): number { return this.#history.length; }
  snapshot(): PageDocument { return structuredClone(this.#document); }
  history(): readonly AuthoringHistoryEntry[] { return structuredClone(this.#history); }
  initialSnapshot(): PageDocument { return structuredClone(this.#initialDocument); }
  authorshipBaseline(): PageDocument { return structuredClone(this.#authorshipBaseline); }
  get styleCommitSequence(): number | null { return this.#styleCommitSequence; }

  apply(operation: AuthoringOperation): AuthoringOperationResult {
    if (!this.#styleCommitted && operation.type !== "setStyleCommitment") {
      return { ok: false, diagnostics: [{ code: "V7_OPERATION_REJECTED", severity: "error", owner: "author",
        message: "Commit one shortlisted register with commitStyleChoice before structural authoring." }] };
    }
    // Content inventory is release metadata and neither consumes nor competes with composition budget.
    const spent = this.#history.filter((entry) => entry.operation.type !== "setContentInventory").length;
    if (operation.type !== "setContentInventory" && spent >= this.maxOperations) {
      return { ok: false, diagnostics: [{ code: "V7_OPERATION_REJECTED", severity: "error", owner: "author",
        message: `Authoring operation budget of ${this.maxOperations} has been exhausted. (setContentInventory remains available — the inventory is exempt.)` }] };
    }
    const result = applyAuthoringOperation(this.#document, operation, { validationMode: this.validationMode });
    if (result.ok && result.document) {
      this.#document = result.document;
      this.#history.push({ sequence: this.#history.length + 1, operation: structuredClone(operation), document: this.snapshot() });
      if (operation.type === "setStyleCommitment") {
        this.#styleCommitted = true;
        this.#styleCommitSequence = this.#history.length;
        this.#authorshipBaseline = this.snapshot();
      }
    }
    return result;
  }

  /** Apply several content edits atomically while retaining per-operation provenance and budget accounting. */
  applyBatch(operations: readonly AuthoringOperation[]): AuthoringOperationResult {
    if (!this.#styleCommitted) {
      return { ok: false, diagnostics: [{ code: "V7_OPERATION_REJECTED", severity: "error", owner: "author",
        message: "Commit one shortlisted register with commitStyleChoice before batched authoring." }] };
    }
    if (operations.length < 2 || operations.length > 8) {
      return { ok: false, diagnostics: [{ code: "V7_OPERATION_REJECTED", severity: "error", owner: "author",
        message: "A content batch must contain between 2 and 8 updates." }] };
    }
    if (operations.some((operation) => operation.type !== "setProps")) {
      return { ok: false, diagnostics: [{ code: "V7_OPERATION_REJECTED", severity: "error", owner: "author",
        message: "The content batch accepts setProps operations only." }] };
    }
    const spentBeforeBatch = this.#history.filter((entry) => entry.operation.type !== "setContentInventory").length;
    if (spentBeforeBatch + operations.length > this.maxOperations) {
      return { ok: false, diagnostics: [{ code: "V7_OPERATION_REJECTED", severity: "error", owner: "author",
        message: `Content batch would exceed the authoring operation budget of ${this.maxOperations}.` }] };
    }

    let next = this.#document;
    let finalDiagnostics: Diagnostic[] = [];
    const accepted: Array<{ operation: AuthoringOperation; document: PageDocument }> = [];
    for (const operation of operations) {
      const result = applyAuthoringOperation(next, operation, { validationMode: this.validationMode });
      if (!result.ok || !result.document) return result;
      next = result.document;
      finalDiagnostics = result.diagnostics;
      accepted.push({ operation, document: next });
    }
    this.#document = next;
    for (const entry of accepted) {
      this.#history.push({ sequence: this.#history.length + 1, operation: structuredClone(entry.operation),
        document: structuredClone(entry.document) });
    }
    return { ok: true, document: this.snapshot(), diagnostics: finalDiagnostics.filter((item) => item.severity === "warning") };
  }
}
