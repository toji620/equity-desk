import { QueryClient } from "@tanstack/react-query";

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Requests happen only when the user asks, because the live price
        // source will allow only five calls a minute.
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        staleTime: Infinity,
        // Keep each symbol's result until the tab closes or reloads.
        gcTime: Infinity,
        // The API runs on this laptop, so it works without the internet.
        networkMode: "always",
      },
    },
  });
}
