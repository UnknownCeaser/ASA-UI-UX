import type { CatalogLockfile, ComponentDefinition, PageProps } from "./contracts.js";
/** The nesting allow-list for Stack/Grid/Field child slots. Hand-maintained; the NESTING table in
 *  capability-parity.test.ts forces every catalog component to declare its membership explicitly —
 *  before that ratchet, Diagram was silently absent and nobody had decided it should be. */
export declare const ALL_COMPONENTS: readonly ["Stack", "Grid", "Field", "Heading", "Text", "Button", "Link", "Icon", "Image", "Navbar", "Hero", "FeatureGrid", "EditorialMasthead", "StoryIndex", "ArticleBody", "CTA", "Footer", "MediaSection", "DataLedger", "StatBand", "Gallery", "Ticker", "TelemetryRail", "DataFigure", "SceneField", "FlowField", "SignalFrame", "DioramaStage", "InstrumentPanel", "Plate"];
export declare const COMPONENT_DEFINITIONS: readonly ComponentDefinition[];
export declare class ComponentCatalog {
    #private;
    constructor(definitions?: readonly ComponentDefinition[]);
    get(name: string): ComponentDefinition | undefined;
    list(): readonly ComponentDefinition[];
    lockfile(): CatalogLockfile;
    agentSummary(): readonly PageProps[];
}
export declare const V7_COMPONENT_CATALOG: ComponentCatalog;
//# sourceMappingURL=catalog.d.ts.map