/**
 * Path-constrained read/edit tools for the vibe-composer scratch directory.
 *
 * The agent operates against a single real file (index.html inside the
 * per-vibe scratch dir). The schemas omit the `path` parameter entirely —
 * the model literally cannot ask for any other file. This is enforced at
 * the schema layer, validated by the provider, before any server-side
 * code runs.
 *
 * Implementations are intentionally minimal — line-numbered read, exact-
 * string replacement edit. We don't need pi-coding-agent's image handling,
 * byte truncation, or multi-root path resolution for a single HTML file.
 */
import { readFile, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { Type } from "@sinclair/typebox";
const SCRATCH_FILENAME = "index.html";
// A read with neither offset nor limit is capped to this many lines — the
// page grows to thousands of lines and returning it whole on every no-args
// read is the single worst token amplifier in the composer loop.
const DEFAULT_READ_LINES = 250;
function defaultReadLines() {
    const raw = Number(process.env.ASA_SCRATCH_READ_DEFAULT_LINES);
    return Number.isFinite(raw) && raw > 0 ? Math.floor(raw) : DEFAULT_READ_LINES;
}
const readSchema = Type.Object({
    offset: Type.Optional(Type.Number({ description: "1-indexed line to start reading from. Omit to read from the start." })),
    limit: Type.Optional(Type.Number({
        description: "Maximum number of lines to read. With an offset, omit to read all remaining lines; with no offset, an omitted limit returns only the file's first lines (a footer reports the total).",
    })),
});
const editSchema = Type.Object({
    oldText: Type.String({
        description: "Exact text in the current file to replace. Must match including whitespace. Use a unique multi-line snippet if a single line would be ambiguous.",
    }),
    newText: Type.String({ description: "Replacement text. Use empty string to delete." }),
});
function formatNumberedLines(lines, startIndex) {
    const width = String(startIndex + lines.length).length;
    return lines
        .map((line, i) => `${String(startIndex + i).padStart(width, " ")}\t${line}`)
        .join("\n");
}
export function createScratchTools(scratchDir) {
    const filePath = resolve(scratchDir, SCRATCH_FILENAME);
    const read = {
        name: "read",
        label: "read",
        description: `Read the current contents of the working HTML file (${SCRATCH_FILENAME}). Output is line-numbered (1-indexed). Use this whenever you need to see the latest state before editing — the file may have changed since your last edit. A no-args read returns only the first portion of the file (a footer reports the total line count); pass offset/limit to page through the rest.`,
        parameters: readSchema,
        execute: async (_toolCallId, args) => {
            const raw = await readFile(filePath, "utf8");
            const allLines = raw.split("\n");
            const capped = args.offset === undefined && args.limit === undefined;
            const offset = Math.max(1, args.offset ?? 1);
            const startIdx = offset - 1;
            const limit = args.limit ?? (capped ? defaultReadLines() : allLines.length - startIdx);
            const slice = allLines.slice(startIdx, startIdx + Math.max(0, limit));
            const numbered = formatNumberedLines(slice, offset);
            const totalLines = allLines.length;
            const shownEnd = startIdx + slice.length;
            const footer = shownEnd < totalLines
                ? capped
                    ? `\n… [file has ${totalLines} lines total; pass offset/limit to read more]`
                    : `\n[shown lines ${offset}-${shownEnd} of ${totalLines}; use offset=${shownEnd + 1} to continue]`
                : "";
            return {
                content: [{ type: "text", text: `${numbered}${footer}` }],
                details: undefined,
            };
        },
    };
    const edit = {
        name: "edit",
        label: "edit",
        description: `Replace exact text in the working HTML file (${SCRATCH_FILENAME}). The oldText must match the current file content exactly (including whitespace). The match must be unique — provide more surrounding context if a short snippet would be ambiguous. Make multiple small edits rather than one giant rewrite — each edit succeeds or fails independently.`,
        parameters: editSchema,
        execute: async (_toolCallId, args) => {
            const current = await readFile(filePath, "utf8");
            const occurrences = current.split(args.oldText).length - 1;
            if (occurrences === 0) {
                return {
                    content: [
                        {
                            type: "text",
                            text: "edit failed — oldText not found in file. The file may have changed since your last read; call `read` to see the current contents and retry with an exact match.",
                        },
                    ],
                    details: undefined,
                };
            }
            if (occurrences > 1) {
                return {
                    content: [
                        {
                            type: "text",
                            text: `edit failed — oldText matched ${occurrences} times; must be unique. Add more surrounding context (a multi-line snippet) so the match resolves to exactly one location.`,
                        },
                    ],
                    details: undefined,
                };
            }
            const updated = current.replace(args.oldText, args.newText);
            await writeFile(filePath, updated, "utf8");
            const before = current.split("\n").length;
            const after = updated.split("\n").length;
            const delta = after - before;
            const summary = delta === 0
                ? `edit applied (${after} lines, no line count change)`
                : `edit applied (${after} lines, ${delta > 0 ? "+" : ""}${delta} from previous)`;
            return {
                content: [{ type: "text", text: summary }],
                details: undefined,
            };
        },
    };
    return { read, edit };
}
export const VIBE_SCRATCH_FILENAME = SCRATCH_FILENAME;
//# sourceMappingURL=scratch-tools.js.map