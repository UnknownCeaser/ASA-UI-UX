/**
 * Naked-runtime repair — heal pages where ASA's injected runtime bundle "bleeds" into the visible DOM.
 *
 * The skeleton injects a runtime `<script>` (scroll-reveal observer, custom cursor, marquee doubler)
 * before `</body>`. The composer agent edits the file with exact-string replacement, and sometimes an
 * edit near the bottom of the page swallows the bundle's OPENING `<script>` tag while leaving the JS
 * text and the closing `</script>` behind — the whole runtime then renders as a wall of visible
 * JavaScript. Observed signature (real corrupted outputs):
 *
 *     </main> var __asaIO=window.__asaIO||(new IntersectionObserver(...)...})();</script>
 *
 * The repair is deliberately CONSERVATIVE: only an ORPHANED `</script>` (no matching opener) whose
 * preceding text node contains a known ASA runtime marker is touched, and the naked segment is
 * DELETED (not re-wrapped — the surviving fragment is usually syntactically incomplete, and the
 * reveal FAILSAFE re-injects the load-bearing behaviour at finalize anyway). Anything else is left
 * for the slop lint to flag rather than risk eating page content.
 */
export interface NakedRuntimeRepair {
    html: string;
    /** Number of naked segments removed. */
    repaired: number;
}
export declare function repairNakedRuntime(html: string): NakedRuntimeRepair;
//# sourceMappingURL=repair-runtime.d.ts.map