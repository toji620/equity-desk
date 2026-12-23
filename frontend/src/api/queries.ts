import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  request,
  type BarsResponse,
  type FilingsResponse,
  type HealthResponse,
  type IncomeResponse,
  type SupportedSymbol,
  type WatchlistResponse,
} from "./client";

// The symbol is part of every key, so each company has its own saved result and
// a late answer cannot appear under another name.
//
// Pass enabled = false to read what is already loaded without asking for it.

export function useBars(symbol: SupportedSymbol, enabled = true) {
  return useQuery({
    enabled,
    queryKey: ["bars", symbol],
    queryFn: async ({ client }) => {
      const bars = await request<BarsResponse>(`/${symbol}/bars`);
      // The watchlist shows saved prices, and one has just been saved.
      void client.invalidateQueries({ queryKey: ["watchlist"] });
      return bars;
    },
  });
}

export function useFilings(symbol: SupportedSymbol, enabled = true) {
  return useQuery({
    enabled,
    queryKey: ["filings", symbol],
    queryFn: () => request<FilingsResponse>(`/${symbol}/filings`),
  });
}

export function useIncome(symbol: SupportedSymbol, enabled = true) {
  return useQuery({
    enabled,
    queryKey: ["income", symbol],
    queryFn: () => request<IncomeResponse>(`/${symbol}/income`),
  });
}

export function useWatchlist() {
  return useQuery({
    queryKey: ["watchlist"],
    queryFn: () => request<WatchlistResponse>("/watchlist"),
  });
}

export function useWatchlistChange() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ symbol, saved }: { symbol: SupportedSymbol; saved: boolean }) =>
      request<WatchlistResponse>(
        `/watchlist/${symbol}`,
        saved ? "PUT" : "DELETE",
      ),
    onSuccess: async (list) => {
      // An older read that is still running must not overwrite this answer.
      await client.cancelQueries({ queryKey: ["watchlist"] });
      client.setQueryData(["watchlist"], list);
    },
  });
}

export function useHealth() {
  return useQuery({
    queryKey: ["health"],
    queryFn: () => request<HealthResponse>("/health"),
    // Local and free, so keep checking: the API can restart, or change mode.
    refetchInterval: (query) => (query.state.error ? 5_000 : 30_000),
  });
}
