import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30_000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

export const queryKeys = {
  health: ["health"] as const,
  designs: (boardId?: string) => ["designs", boardId ?? null] as const,
  design: (id: string) => ["design", id] as const,
  boards: ["boards"] as const,
};
