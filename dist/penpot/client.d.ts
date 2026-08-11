/**
 * PenpotMCPClient — thin HTTP wrapper around the Penpot MCP server.
 *
 * Only instantiated when Penpot is detected at the configured MCP URL.
 * All callers must guard with isPenpotAvailable() first — nothing breaks
 * when Penpot is offline because the guard short-circuits before any call.
 *
 * Architecture note: This is NOT an LLM agent. Calls go directly over HTTP.
 */
export interface PenpotFrame {
    id: string;
    name: string;
    x: number;
    y: number;
    width: number;
    height: number;
}
export interface PenpotTextParams {
    frameId: string;
    content: string;
    x: number;
    y: number;
    width?: number;
    fontSize?: number;
    fontFamily?: string;
    color?: string;
}
export interface PenpotRectParams {
    frameId: string;
    x: number;
    y: number;
    width: number;
    height: number;
    fillColor?: string;
    borderRadius?: number;
}
export interface PenpotShapeUpdateParams {
    shapeId: string;
    x?: number;
    y?: number;
    width?: number;
    height?: number;
    fillColor?: string;
    opacity?: number;
}
export declare class PenpotMCPClient {
    private readonly baseUrl;
    constructor(baseUrl?: string);
    /**
     * Returns true if the Penpot MCP server is reachable.
     * Times out after 2 seconds to avoid blocking generation.
     */
    isPenpotAvailable(): Promise<boolean>;
    private call;
    /** Create a new frame (artboard) in the active Penpot file. */
    createFrame(params: Omit<PenpotFrame, "id">): Promise<PenpotFrame>;
    /** Create a text element inside a frame. */
    createText(params: PenpotTextParams): Promise<{
        id: string;
    }>;
    /** Create a rectangle element inside a frame. */
    createRectangle(params: PenpotRectParams): Promise<{
        id: string;
    }>;
    /** Update any shape's properties. */
    updateShape(params: PenpotShapeUpdateParams): Promise<void>;
    /** Export a frame as SVG string. */
    exportSvg(params: {
        frameId: string;
    }): Promise<{
        svg: string;
    }>;
    /** Get the active Penpot file metadata. */
    getFile(params: {
        fileId?: string;
    }): Promise<unknown>;
    /** Get all properties of a shape by ID. */
    getShapeProperties(params: {
        shapeId: string;
    }): Promise<unknown>;
    /** Extract color palette from the active file or a frame. */
    extractColors(params: {
        frameId?: string;
    }): Promise<{
        colors: string[];
    }>;
}
/**
 * Pushes a design HTML file to Penpot as a native frame.
 *
 * This is a best-effort structural reconstruction — it creates frames and
 * text blocks, not a pixel-perfect clone. Visual editing in Penpot is the goal.
 *
 * Returns the Penpot frame URL to open in the browser, or null if unavailable.
 */
export declare function pushDesignToPenpot(client: PenpotMCPClient, params: {
    designName: string;
    prompt: string;
    primaryColor: string;
    accentColor: string;
    headingFont: string;
    bodyFont: string;
}): Promise<{
    frameId: string;
} | null>;
/**
 * Exports a Penpot frame as SVG and wraps it in an HTML file.
 * Saved as a new variant alongside the original design.
 */
export declare function syncFromPenpot(client: PenpotMCPClient, frameId: string): Promise<string>;
//# sourceMappingURL=client.d.ts.map