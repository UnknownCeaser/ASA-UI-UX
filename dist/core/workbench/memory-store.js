/**
 * createMemoryWorkbenchStore — an in-memory WorkbenchStore.
 *
 * Stores normalized "rows" (a system row + separate page/asset arrays) and
 * reassembles them in loadSystem, exactly like the pg impl — and deep-clones on
 * every read/write so nothing shares references with the caller (a JSON round-trip,
 * like a real DB). That makes it a faithful stand-in for the session manager's
 * "survives restart" rehydration test, and a usable DB-less store for local dev.
 */
const clone = (v) => JSON.parse(JSON.stringify(v));
export function createMemoryWorkbenchStore() {
    const systems = new Map();
    const pages = new Map();
    const assets = new Map();
    let counter = 0;
    const id = (prefix) => `${prefix}-${++counter}`;
    return {
        async createSystem(s) {
            const sysId = s.id ?? id("sys");
            const row = {
                id: sysId,
                vibeId: s.vibeId,
                prompt: s.prompt,
                archetypeId: s.archetypeId,
                ds: clone(s.ds),
                createdAt: new Date(),
            };
            systems.set(sysId, row);
            pages.set(sysId, []);
            assets.set(sysId, []);
            return { ...clone(row), createdAt: row.createdAt, pages: [], assets: [] };
        },
        async loadSystem(sysId) {
            const row = systems.get(sysId);
            if (!row)
                return null;
            return {
                ...clone(row),
                createdAt: row.createdAt,
                pages: (pages.get(sysId) ?? []).map((p) => ({ ...clone(p), createdAt: p.createdAt })),
                assets: (assets.get(sysId) ?? []).map((a) => ({ ...clone(a), updatedAt: a.updatedAt })),
            };
        },
        async listSystems(limit = 100) {
            return [...systems.values()]
                .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
                .slice(0, limit)
                .map((r) => ({ id: r.id, prompt: r.prompt, archetypeId: r.archetypeId, createdAt: r.createdAt }));
        },
        async saveDs(sysId, ds) {
            const row = systems.get(sysId);
            if (!row)
                throw new Error(`system ${sysId} not found`);
            row.ds = clone(ds);
        },
        async addPage(sysId, page) {
            const list = pages.get(sysId);
            if (!list)
                throw new Error(`system ${sysId} not found`);
            const saved = {
                id: id("page"),
                systemId: sysId,
                idx: page.idx,
                title: page.title ?? null,
                html: page.html,
                docRef: page.docRef ?? null,
                activeV7RunId: null,
                createdAt: new Date(),
            };
            list.push(saved);
            return { ...clone(saved), createdAt: saved.createdAt };
        },
        async updatePageHtml(sysId, pageId, html) {
            const page = (pages.get(sysId) ?? []).find((p) => p.id === pageId);
            if (!page)
                throw new Error(`page ${pageId} not found in system ${sysId}`);
            page.html = html;
        },
        async setPageDocRef(sysId, pageId, docRef) {
            const page = (pages.get(sysId) ?? []).find((p) => p.id === pageId);
            if (!page)
                throw new Error(`page ${pageId} not found in system ${sysId}`);
            page.docRef = docRef;
        },
        async upsertAsset(sysId, asset) {
            const list = assets.get(sysId);
            if (!list)
                throw new Error(`system ${sysId} not found`);
            const existing = list.find((a) => a.slot === asset.slot);
            const saved = {
                id: existing?.id ?? id("asset"),
                systemId: sysId,
                slot: asset.slot,
                tool: asset.tool,
                status: asset.status,
                source: asset.source ?? null,
                renderedPath: asset.renderedPath ?? null,
                // Clone the array so the stored row can't be mutated through the caller's reference —
                // mirrors the pg store's serialize-on-write (else this test double would diverge).
                tokensConsumed: asset.tokensConsumed != null ? [...asset.tokensConsumed] : null,
                error: asset.error ?? null,
                updatedAt: new Date(),
            };
            if (existing)
                list[list.indexOf(existing)] = saved;
            else
                list.push(saved);
            return { ...clone(saved), updatedAt: saved.updatedAt };
        },
    };
}
//# sourceMappingURL=memory-store.js.map