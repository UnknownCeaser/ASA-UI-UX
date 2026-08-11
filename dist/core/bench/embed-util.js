/**
 * Helpers for baking data into a self-contained widget's inline <script>.
 *
 * Inlining `JSON.stringify(x)` straight into a <script> is an XSS vector: a value containing the
 * literal "</script>" closes the tag early, and the JS line separators (char codes 0x2028 / 0x2029)
 * are valid in JSON but terminate a JS string literal. jsonForScript() escapes all three so arbitrary
 * (incl. user-derived) strings embed safely. Used by the cinemagraph + ascii widget builders.
 */
export function jsonForScript(value) {
    let out = "";
    for (const ch of JSON.stringify(value)) {
        const code = ch.charCodeAt(0);
        // "<" neutralizes "</script>" and "<!--"; 0x2028/0x2029 keep the JS string literal intact.
        out += ch === "<" || code === 0x2028 || code === 0x2029 ? "\\u" + code.toString(16).padStart(4, "0") : ch;
    }
    return out;
}
//# sourceMappingURL=embed-util.js.map