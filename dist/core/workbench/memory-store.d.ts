/**
 * createMemoryWorkbenchStore — an in-memory WorkbenchStore.
 *
 * Stores normalized "rows" (a system row + separate page/asset arrays) and
 * reassembles them in loadSystem, exactly like the pg impl — and deep-clones on
 * every read/write so nothing shares references with the caller (a JSON round-trip,
 * like a real DB). That makes it a faithful stand-in for the session manager's
 * "survives restart" rehydration test, and a usable DB-less store for local dev.
 */
import type { WorkbenchStore } from "./store.js";
export declare function createMemoryWorkbenchStore(): WorkbenchStore;
//# sourceMappingURL=memory-store.d.ts.map