/**
 * PenpotMCPClient — thin HTTP wrapper around the Penpot MCP server.
 *
 * Only instantiated when Penpot is detected at the configured MCP URL.
 * All callers must guard with isPenpotAvailable() first — nothing breaks
 * when Penpot is offline because the guard short-circuits before any call.
 *
 * Architecture note: This is NOT an LLM agent. Calls go directly over HTTP.
 */

// ─── Types ────────────────────────────────────────────────────────────────────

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

// ─── Client ───────────────────────────────────────────────────────────────────

export class PenpotMCPClient {
  private readonly baseUrl: string;

  constructor(baseUrl?: string) {
    this.baseUrl =
      baseUrl ??
      process.env["PENPOT_MCP_URL"] ??
      "http://localhost:4401/mcp";
  }

  // ─── Health check ───────────────────────────────────────────────────────────

  /**
   * Returns true if the Penpot MCP server is reachable.
   * Times out after 2 seconds to avoid blocking generation.
   */
  async isPenpotAvailable(): Promise<boolean> {
    try {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 2000);
      const res = await fetch(`${this.baseUrl}/health`, {
        signal: controller.signal,
      });
      clearTimeout(timer);
      return res.ok;
    } catch {
      return false;
    }
  }

  // ─── Core MCP call ──────────────────────────────────────────────────────────

  private async call<T = unknown>(
    tool: string,
    parameters: object
  ): Promise<T> {
    const res = await fetch(this.baseUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tool, parameters }),
    });

    if (!res.ok) {
      throw new Error(
        `Penpot MCP error: ${res.status} ${res.statusText} for tool="${tool}"`
      );
    }

    return res.json() as Promise<T>;
  }

  // ─── Frame operations ───────────────────────────────────────────────────────

  /** Create a new frame (artboard) in the active Penpot file. */
  createFrame(params: Omit<PenpotFrame, "id">): Promise<PenpotFrame> {
    return this.call<PenpotFrame>("create_frame", params);
  }

  /** Create a text element inside a frame. */
  createText(params: PenpotTextParams): Promise<{ id: string }> {
    return this.call<{ id: string }>("create_text", params);
  }

  /** Create a rectangle element inside a frame. */
  createRectangle(params: PenpotRectParams): Promise<{ id: string }> {
    return this.call<{ id: string }>("create_rectangle", params);
  }

  /** Update any shape's properties. */
  updateShape(params: PenpotShapeUpdateParams): Promise<void> {
    return this.call<void>("update_shape", params);
  }

  /** Export a frame as SVG string. */
  exportSvg(params: { frameId: string }): Promise<{ svg: string }> {
    return this.call<{ svg: string }>("export_to_svg", params);
  }

  /** Get the active Penpot file metadata. */
  getFile(params: { fileId?: string }): Promise<unknown> {
    return this.call("get_file", params);
  }

  /** Get all properties of a shape by ID. */
  getShapeProperties(params: { shapeId: string }): Promise<unknown> {
    return this.call("get_shape_properties", params);
  }

  /** Extract color palette from the active file or a frame. */
  extractColors(params: { frameId?: string }): Promise<{ colors: string[] }> {
    return this.call<{ colors: string[] }>("extract_colors", params);
  }
}

// ─── "Open in Penpot" flow ────────────────────────────────────────────────────

/**
 * Pushes a design HTML file to Penpot as a native frame.
 *
 * This is a best-effort structural reconstruction — it creates frames and
 * text blocks, not a pixel-perfect clone. Visual editing in Penpot is the goal.
 *
 * Returns the Penpot frame URL to open in the browser, or null if unavailable.
 */
export async function pushDesignToPenpot(
  client: PenpotMCPClient,
  params: {
    designName: string;
    prompt: string;
    primaryColor: string;
    accentColor: string;
    headingFont: string;
    bodyFont: string;
  }
): Promise<{ frameId: string } | null> {
  if (!(await client.isPenpotAvailable())) {
    console.warn(
      "[asa/penpot] Penpot is not available. Start Penpot Docker to enable visual editing."
    );
    return null;
  }

  // Create a 1440×900 design frame
  const frame = await client.createFrame({
    name: params.designName,
    x: 0,
    y: 0,
    width: 1440,
    height: 900,
  });

  // Add a title placeholder with the prompt text
  await client.createText({
    frameId: frame.id,
    content: params.prompt,
    x: 80,
    y: 80,
    width: 800,
    fontSize: 48,
    fontFamily: params.headingFont,
    color: params.primaryColor,
  });

  // Add a background rect using the design's accent color
  await client.createRectangle({
    frameId: frame.id,
    x: 0,
    y: 0,
    width: 1440,
    height: 900,
    fillColor: "#FFFFFF",
  });

  return { frameId: frame.id };
}

// ─── Sync back from Penpot ────────────────────────────────────────────────────

/**
 * Exports a Penpot frame as SVG and wraps it in an HTML file.
 * Saved as a new variant alongside the original design.
 */
export async function syncFromPenpot(
  client: PenpotMCPClient,
  frameId: string
): Promise<string> {
  if (!(await client.isPenpotAvailable())) {
    throw new Error("Penpot is not available. Start Penpot Docker first.");
  }

  const { svg } = await client.exportSvg({ frameId });

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Design (Penpot Export)</title>
  <style>
    body { margin: 0; padding: 0; background: #f0f0f0; display: flex; justify-content: center; align-items: flex-start; min-height: 100vh; }
    .penpot-export { max-width: 1440px; width: 100%; }
  </style>
</head>
<body>
  <div class="penpot-export">${svg}</div>
</body>
</html>`;
}
