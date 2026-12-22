import { QueryClient } from "@tanstack/react-query";

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: {
        // Requests happen only when the user asks, because the live price
        // source allows only five calls a minute.
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
        // Opening a symbol again after this asks the local API, which decides
        // whether its saved copy is still current.
        staleTime: 5 * 60 * 1000,
        // Keep each symbol's result until the tab closes or reloads.
        gcTime: Infinity,
        // The API runs on this laptop, so it works without the internet.
        networkMode: "always",
      },
      mutations: { networkMode: "always" },
    },
  });
}
