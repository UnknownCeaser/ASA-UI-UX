import { useLayoutEffect, useRef, type ReactNode } from "react";
import {
  ClerkLoaded,
  ClerkLoading,
  Show,
  SignIn,
  useAuth,
} from "@clerk/react";
import { setAccessTokenProvider } from "./token";
import { queryClient } from "@/state/queryClient";
import { useStore } from "@/state/store";

const JWT_TEMPLATE = import.meta.env.VITE_CLERK_JWT_TEMPLATE;

function TokenBridge({ children }: { children: ReactNode }) {
  const { getToken, orgId, userId } = useAuth();
  const principal = `${userId ?? ""}:${orgId ?? "personal"}`;
  const previousPrincipal = useRef(principal);

  // Layout effect runs before query/fetch effects in the application below.
  useLayoutEffect(() => {
    setAccessTokenProvider(() =>
      getToken(JWT_TEMPLATE ? { template: JWT_TEMPLATE } : undefined)
    );
    return () => setAccessTokenProvider(null);
  }, [getToken]);

  // Query keys are intentionally tenant-agnostic because only one Clerk
  // organization is active at a time. Purge cached server data and in-flight
  // runs before exposing a newly selected organization.
  useLayoutEffect(() => {
    if (previousPrincipal.current === principal) return;
    previousPrincipal.current = principal;
    queryClient.clear();
    useStore.setState({
      runs: new Map(),
      selectedDesignId: null,
      inspectorOpen: false,
      canvasTarget: null,
    });
  }, [principal]);

  return children;
}

export function ClerkAuth({ children }: { children: ReactNode }) {
  return (
    <>
      <ClerkLoading>
        <AuthScreen message="Loading your workspace…" />
      </ClerkLoading>
      <ClerkLoaded>
        <Show when="signed-out">
          <div className="min-h-full grid place-items-center px-4 py-12">
            <SignIn />
          </div>
        </Show>
        <Show when="signed-in">
          <TokenBridge>{children}</TokenBridge>
        </Show>
      </ClerkLoaded>
    </>
  );
}

function AuthScreen({ message }: { message: string }) {
  return (
    <div className="min-h-full grid place-items-center text-bone-70">
      <p className="text-sm">{message}</p>
    </div>
  );
}
