import CanvasKitInit, { type CanvasKit } from 'canvaskit-wasm'

import { IS_BROWSER } from './constants'

let instance: CanvasKit | null = null

export interface CanvasKitOptions {
  locateFile?: (file: string) => string
}

export async function getCanvasKit(options?: CanvasKitOptions): Promise<CanvasKit> {
  if (instance) return instance

  const defaultLocate = (file: string) => {
    // Resolve against Vite's base so the wasm loads when the app is served under
    // a subpath (ASA embeds the PWA at /openpencil-app/). BASE_URL ends with "/"
    // and is "/" for a root-served build; it's undefined off the bundler (Node).
    if (IS_BROWSER) {
      const base = (import.meta.env?.BASE_URL as string | undefined) ?? '/'
      return `${base}${file}`
    }
    return file
  }

  instance = await CanvasKitInit({
    locateFile: options?.locateFile ?? defaultLocate
  })

  return instance
}
