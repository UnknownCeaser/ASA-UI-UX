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
/** Substrings that only ever occur inside ASA's injected runtime bundles. */
const RUNTIME_MARKERS = ["__asaIO", "__asaInit", "className='asa-cursor", "asaDoubled", "asa-cursor-ring'"];
/** True when the segment is recognizably ASA runtime text (not legit page prose). */
function isRuntimeText(segment) {
    return RUNTIME_MARKERS.some((m) => segment.includes(m));
}
export function repairNakedRuntime(html) {
    const tagRe = /<script\b[^>]*>|<\/script\s*>/gi;
    let repaired = 0;
    // Iterate until stable (positions shift after each deletion; corruption is rare so this is cheap).
    for (let pass = 0; pass < 4; pass++) {
        tagRe.lastIndex = 0;
        let open = -1; // index just past the last unmatched opener, -1 = none
        let prevCloserEnd = 0;
        let fixed = false;
        let m;
        while ((m = tagRe.exec(html)) !== null) {
            const isOpener = m[0].charAt(1) !== "/";
            if (isOpener) {
                if (open < 0)
                    open = tagRe.lastIndex;
                // nested "<script" inside a script body can't occur in valid HTML; treat as still open
            }
            else if (open >= 0) {
                open = -1;
                prevCloserEnd = tagRe.lastIndex;
            }
            else {
                // Orphaned closer: examine the text node right before it.
                const closerStart = m.index;
                const closerEnd = tagRe.lastIndex;
                const before = html.slice(prevCloserEnd, closerStart);
                if (isRuntimeText(before)) {
                    // The naked JS starts right after the last tag/comment boundary before its first marker.
                    const firstMarker = Math.min(...RUNTIME_MARKERS.map((k) => {
                        const i = before.indexOf(k);
                        return i < 0 ? Number.POSITIVE_INFINITY : i;
                    }));
                    const boundary = before.lastIndexOf(">", firstMarker);
                    const segStartInBefore = boundary >= 0 ? boundary + 1 : 0;
                    const segStart = prevCloserEnd + segStartInBefore;
                    html = html.slice(0, segStart) + html.slice(closerEnd);
                    repaired++;
                    fixed = true;
                    break; // restart the scan on the mutated string
                }
                prevCloserEnd = closerEnd;
            }
        }
        if (!fixed)
            break;
    }
    return { html, repaired };
}
//# sourceMappingURL=repair-runtime.js.map