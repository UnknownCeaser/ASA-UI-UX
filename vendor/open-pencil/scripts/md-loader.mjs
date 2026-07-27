/**
 * Node ESM load hook: import `*.md` as a default-exported string.
 *
 * `@open-pencil/core` does `export { default as CODEGEN_PROMPT } from './…/codegen.md'`.
 * Vite's inline `raw-md` plugin turns that into `export default "<text>"` for the
 * browser build; this hook does the same for the Node runtime (the MCP server),
 * so the vendored server runs without bun or a bundler.
 */
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

export async function load(url, context, nextLoad) {
  if (url.endsWith('.md')) {
    const source = await readFile(fileURLToPath(url), 'utf8')
    return { format: 'module', shortCircuit: true, source: `export default ${JSON.stringify(source)}` }
  }
  return nextLoad(url, context)
}
