import { QueryClient } from "@tanstack/react-query";

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Requests happen when the user asks. The live price source will allow
        // only five calls a minute, so nothing retries or refetches by itself.
        retry: false,
        staleTime: Infinity,
      },
    },
  });
}
