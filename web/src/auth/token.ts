export type AccessTokenProvider = () => Promise<string | null>;

let accessTokenProvider: AccessTokenProvider | null = null;

/**
 * Keeps the API layer independent of Clerk while allowing the signed-in app to
 * supply a fresh, organization-aware token for every request.
 */
export function setAccessTokenProvider(provider: AccessTokenProvider | null): void {
  accessTokenProvider = provider;
}

export async function getAccessToken(): Promise<string | null> {
  return accessTokenProvider ? accessTokenProvider() : null;
}

