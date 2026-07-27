import type { DeviceKey } from "./canvasMath";

/**
 * Element targeting — pick an element on an artboard, get a compact, LLM-friendly description of it.
 *
 * The DOM inspection (elementFromPoint, [data-asa-section] resolution, selector derivation) now runs
 * INSIDE the design iframe, in a server-injected bridge (src/server/untrusted-html.ts) that reports the
 * result over postMessage. That's what lets the artboard iframe be a SEPARATE, sandboxed origin (Phase 4d)
 * — the parent can no longer read the frame's DOM directly. This module keeps the shared shape + the
 * parent-side glue: the bridge payload (everything but the device) plus the artboard's device key.
 */

export interface RefineTarget {
  device: DeviceKey;
  /** Nearest [data-asa-section] ancestor's index, when present. */
  section: number | null;
  tag: string;
  /** Concise, stable-ish selector the refine agent can grep for. */
  selector: string;
  /** Text content snippet (≤80 chars) to disambiguate in prose. */
  text: string | null;
}

/** The bridge's picked-element payload — a RefineTarget minus the device (the frame doesn't know which
 *  artboard it is; the parent stamps it). */
export interface BridgeTargetPayload {
  section: number | null;
  tag: string;
  selector: string;
  text: string | null;
}

/** Build a full RefineTarget from a bridge payload + the artboard's device. */
export function targetFromBridge(payload: BridgeTargetPayload, device: DeviceKey): RefineTarget {
  return {
    device,
    section: payload.section,
    tag: payload.tag,
    selector: payload.selector,
    text: payload.text ?? null,
  };
}

/** Human-readable chip label: `§3 · button "Get started" · mobile`. */
export function targetLabel(t: RefineTarget): string {
  const parts: string[] = [];
  if (t.section !== null) parts.push(`§${t.section}`);
  parts.push(t.text ? `${t.tag} "${t.text.slice(0, 24)}${t.text.length > 24 ? "…" : ""}"` : t.tag);
  parts.push(t.device);
  return parts.join(" · ");
}
