/** Registers the `.md` ESM load hook (see md-loader.mjs). Used via `node --import`. */
import { register } from 'node:module'

register('./md-loader.mjs', import.meta.url)
