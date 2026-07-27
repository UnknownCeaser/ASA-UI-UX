/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_ASA_SERVER_URL?: string;
  readonly VITE_CLERK_PUBLISHABLE_KEY?: string;
  /** Optional custom JWT template. Omit to send Clerk's organization-aware session token. */
  readonly VITE_CLERK_JWT_TEMPLATE?: string;
  /** Sandbox origin for untrusted design HTML iframes (Phase 4d). Unset ⇒ same origin as the API (dev). */
  readonly VITE_DESIGNS_ORIGIN?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module "*.css";
