import { useQuery } from "@tanstack/react-query";
import { fetchBars, type SupportedSymbol } from "./client";

export function useBars(symbol: SupportedSymbol) {
  return useQuery({
    // The symbol is part of the key, so each company has its own saved result.
    queryKey: ["bars", symbol],
    // No abort signal: a request that has started may already have used quota,
    // so let it finish and save the result.
    queryFn: () => fetchBars(symbol),
  });
}
