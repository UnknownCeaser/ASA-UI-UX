/**
 * Deterministic UI content fabrication — the zero-LLM slot filler for UI templates.
 *
 * A UI render needs plausible DOMAIN data (nav labels, table columns, rows, form groups), not
 * marketing copy. A small keyword→domain table maps the prompt to a schema ("food" → Orders with
 * dish/courier columns); everything else (row values, deltas, dates) is fabricated from a seeded
 * PRNG hashed off the prompt, so the same prompt always renders the same surface. A cheap copy
 * pass can replace this wholesale — the contract is just UIContent.
 */
// ─── Seeded PRNG (fnv-1a hash → mulberry32) — determinism is the point ──────────────────────────
function hash(s) {
    let h = 0x811c9dc5;
    for (let i = 0; i < s.length; i++) {
        h ^= s.charCodeAt(i);
        h = Math.imul(h, 0x01000193);
    }
    return h >>> 0;
}
function mulberry32(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const STATUS_OPS = [
    { text: "Active", tone: "success" },
    { text: "Pending", tone: "warn" },
    { text: "Failed", tone: "danger" },
    { text: "Archived", tone: "muted" },
];
const DOMAINS = [
    {
        match: /food|restaurant|delivery|kitchen|menu|recipe|cafe|coffee/i,
        entity: "Orders",
        nav: ["Overview", "Orders", "Menu", "Couriers", "Customers", "Settings"],
        columns: [
            { label: "Order", kind: "text" },
            { label: "Customer", kind: "text" },
            { label: "Items", kind: "number" },
            { label: "Total", kind: "number" },
            { label: "Status", kind: "badge" },
            { label: "Placed", kind: "date" },
        ],
        names: ["Miso Ramen ×2", "Ember Flatbread", "Citrus Salad", "House Espresso", "Harvest Bowl", "Sourdough Kit", "Braised Greens", "Night Market Box"],
        statuses: [
            { text: "Delivered", tone: "success" },
            { text: "Preparing", tone: "warn" },
            { text: "Refunded", tone: "danger" },
            { text: "Queued", tone: "muted" },
        ],
        settingsGroups: [
            {
                title: "Storefront",
                description: "What customers see when your kitchen is open.",
                fields: [
                    { label: "Store name", kind: "text", value: "Ember Kitchen" },
                    { label: "Cuisine", kind: "select", value: "Contemporary", options: ["Contemporary", "Comfort", "Market", "Tasting"] },
                    { label: "Accepting orders", kind: "toggle", on: true, help: "Pause during rush without closing the store." },
                ],
            },
            {
                title: "Delivery",
                description: "Zones, couriers and hand-off rules.",
                fields: [
                    { label: "Delivery radius (km)", kind: "text", value: "6" },
                    { label: "Courier hand-off notes", kind: "textarea", value: "Ring twice. Leave at the bench if no answer." },
                    { label: "Contactless by default", kind: "toggle", on: true },
                ],
            },
        ],
    },
    {
        match: /game|player|guild|quest|arcade|studio|world/i,
        entity: "Players",
        nav: ["Dashboard", "Players", "Sessions", "Economy", "Reports", "Settings"],
        columns: [
            { label: "Player", kind: "text" },
            { label: "Realm", kind: "text" },
            { label: "Level", kind: "number" },
            { label: "Hours", kind: "number" },
            { label: "Standing", kind: "badge" },
            { label: "Last seen", kind: "date" },
        ],
        names: ["Vessel_of_Ash", "moonwright", "KAEL", "sundered.oak", "Pilgrim99", "the_cartographer", "emberfall", "QuietMachine"],
        statuses: [
            { text: "In good standing", tone: "success" },
            { text: "Under review", tone: "warn" },
            { text: "Suspended", tone: "danger" },
            { text: "Dormant", tone: "muted" },
        ],
        settingsGroups: [
            {
                title: "World rules",
                description: "The knobs that shape every session.",
                fields: [
                    { label: "World name", kind: "text", value: "Emberwold" },
                    { label: "Season", kind: "select", value: "Season 3 — Cinders", options: ["Season 1", "Season 2", "Season 3 — Cinders"] },
                    { label: "Cross-realm play", kind: "toggle", on: true },
                ],
            },
            {
                title: "Moderation",
                description: "Automated standing and report thresholds.",
                fields: [
                    { label: "Auto-suspend threshold", kind: "text", value: "5 verified reports" },
                    { label: "Appeal instructions", kind: "textarea", value: "Appeals are read by a human within 48 hours." },
                    { label: "Shadow queue", kind: "toggle", on: false, help: "Hold flagged chat for review instead of blocking." },
                ],
            },
        ],
    },
    {
        match: /invoice|finance|billing|payment|bank|expense|ledger/i,
        entity: "Invoices",
        nav: ["Home", "Invoices", "Clients", "Payouts", "Tax", "Settings"],
        columns: [
            { label: "Invoice", kind: "text" },
            { label: "Client", kind: "text" },
            { label: "Amount", kind: "number" },
            { label: "Status", kind: "badge" },
            { label: "Issued", kind: "date" },
            { label: "Due", kind: "date" },
        ],
        names: ["Halcyon Studio", "North & Co", "Aster Labs", "Foundry Eight", "Bright Harbor", "Kiln Works", "Meridian Press", "Oxbow Partners"],
        statuses: [
            { text: "Paid", tone: "success" },
            { text: "Overdue", tone: "danger" },
            { text: "Sent", tone: "muted" },
            { text: "Partially paid", tone: "warn" },
        ],
        settingsGroups: [
            {
                title: "Billing profile",
                description: "Appears on every document you issue.",
                fields: [
                    { label: "Legal name", kind: "text", value: "Emberline Consulting Inc." },
                    { label: "Default currency", kind: "select", value: "CAD", options: ["CAD", "USD", "EUR", "GBP"] },
                    { label: "Tax registered", kind: "toggle", on: true },
                ],
            },
            {
                title: "Reminders",
                description: "How firmly unpaid invoices are chased.",
                fields: [
                    { label: "First reminder after", kind: "select", value: "7 days", options: ["3 days", "7 days", "14 days"] },
                    { label: "Reminder note", kind: "textarea", value: "A gentle nudge — the invoice below is past due." },
                    { label: "Auto-apply late fees", kind: "toggle", on: false },
                ],
            },
        ],
    },
];
/** Generic fallback domain — "Projects" — for prompts no schema matches. */
const GENERIC = {
    match: /./,
    entity: "Projects",
    nav: ["Overview", "Projects", "Activity", "Members", "Reports", "Settings"],
    columns: [
        { label: "Project", kind: "text" },
        { label: "Owner", kind: "text" },
        { label: "Tasks", kind: "number" },
        { label: "Progress", kind: "number" },
        { label: "Status", kind: "badge" },
        { label: "Updated", kind: "date" },
    ],
    names: ["Aurora Refresh", "Kestrel Migration", "Ledger Cleanup", "Atlas Onboarding", "Ember Redesign", "Harbor Sync", "Quill Rollout", "Beacon Audit"],
    statuses: STATUS_OPS,
    settingsGroups: [
        {
            title: "Workspace",
            description: "Identity and defaults for everyone in this space.",
            fields: [
                { label: "Workspace name", kind: "text", value: "Emberline" },
                { label: "Default view", kind: "select", value: "Board", options: ["Board", "Table", "Timeline"] },
                { label: "Weekly digest", kind: "toggle", on: true, help: "One summary email, Monday morning." },
            ],
        },
        {
            title: "Permissions",
            description: "Who can create, archive and invite.",
            fields: [
                { label: "Member invites", kind: "select", value: "Admins only", options: ["Everyone", "Admins only"] },
                { label: "Guest note", kind: "textarea", value: "Guests can comment but never edit." },
                { label: "Public share links", kind: "toggle", on: false },
            ],
        },
    ],
};
// ─── Fabrication ─────────────────────────────────────────────────────────────────────────────────
const PEOPLE = ["A. Okafor", "J. Marsh", "R. Devine", "T. Nakamura", "S. Iqbal", "L. Moreau", "K. Osei", "M. Straka"];
const DATES = ["Jul 2", "Jul 4", "Jul 5", "Jul 7", "Jul 8", "Jun 28", "Jun 30", "Jul 1"];
function deriveProduct(prompt, ds) {
    const words = prompt.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !/^(the|for|and|with|app|tool|admin|dashboard|make|design|build)$/.test(w));
    const w = words[0];
    return w ? w[0].toUpperCase() + w.slice(1) : ds.meta.name;
}
export function deriveUIContent(prompt, ds) {
    const cleaned = prompt.replace(/\s+/g, " ").trim();
    const domain = DOMAINS.find((d) => d.match.test(cleaned)) ?? GENERIC;
    const rnd = mulberry32(hash(cleaned || ds.meta.name));
    const pick = (arr) => arr[Math.floor(rnd() * arr.length)];
    const rows = Array.from({ length: 8 }, (_, i) => {
        const status = pick(domain.statuses);
        return domain.columns.map((col, ci) => {
            switch (col.kind) {
                case "badge":
                    return { text: status.text, tone: status.tone };
                case "number":
                    return { text: ci % 2 ? `$${(Math.floor(rnd() * 9000) / 10 + 24).toFixed(2)}` : String(Math.floor(rnd() * 96) + 2) };
                case "date":
                    return { text: pick(DATES) };
                default:
                    return { text: ci === 0 ? `${domain.entity.slice(0, 3).toUpperCase()}-${1040 + i * 7}` : ci === 1 ? (domain.names[i % domain.names.length] ?? pick(domain.names)) : pick(PEOPLE) };
            }
        });
    });
    const product = deriveProduct(cleaned, ds);
    const owner = pick(PEOPLE);
    return {
        product,
        entity: domain.entity,
        pageTitle: domain.entity,
        user: { name: owner, initials: owner.split(/\s+/).map((p) => p[0]).join("").replace(".", "").slice(0, 2).toUpperCase() },
        nav: domain.nav.map((label, i) => ({ label, active: i === 1 })),
        breadcrumb: [product, domain.entity],
        kpis: [
            { label: `Open ${domain.entity.toLowerCase()}`, value: String(Math.floor(rnd() * 140) + 12), delta: `+${Math.floor(rnd() * 12) + 1}%`, tone: "success" },
            { label: "Needs attention", value: String(Math.floor(rnd() * 9) + 1), delta: `+${Math.floor(rnd() * 3) + 1}`, tone: "warn" },
            { label: "Failed today", value: String(Math.floor(rnd() * 4)), tone: "danger" },
            { label: "Median time", value: `${Math.floor(rnd() * 40) + 8}m`, tone: "muted" },
        ],
        columns: domain.columns,
        rows,
        formGroups: domain.settingsGroups,
        listItems: rows.slice(0, 6).map((r, i) => ({
            title: r[0].text + (r[1] ? ` — ${r[1].text}` : ""),
            meta: `${r[r.length - 1].text} · ${r.find((c) => c.tone)?.text ?? "—"}`,
            excerpt: `Updated ${pick(DATES)} by ${pick(PEOPLE)}.`,
            tone: r.find((c) => c.tone)?.tone ?? "muted",
            active: i === 1,
        })),
        detail: {
            title: rows[1][0].text,
            meta: `${domain.entity.slice(0, -1)} · owned by ${owner}`,
            sections: [
                { title: "Summary", body: `Everything ${product} knows about this ${domain.entity.slice(0, -1).toLowerCase()}, in one place — status, history and the people attached to it.` },
                { title: "Latest activity", body: `${pick(PEOPLE)} changed the status ${pick(DATES)}. ${pick(PEOPLE)} left a note the day before.` },
            ],
        },
        emptyTitle: `No ${domain.entity.toLowerCase()} yet`,
        emptyBody: `When ${product} records its first ${domain.entity.slice(0, -1).toLowerCase()}, it lands here.`,
    };
}
//# sourceMappingURL=content.js.map