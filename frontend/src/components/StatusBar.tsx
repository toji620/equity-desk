import type { SupportedSymbol } from "../api/client";
import { useBars } from "../api/useBars";

export function StatusBar({ symbol }: { symbol: SupportedSymbol }) {
  // Same query key as PricePanel, so this shares its request.
  const { data, isFetching } = useBars(symbol);

  return (
    <footer className="status-bar">
      <span>{symbol}</span>
      {data ? (
        <>
          <span>Source: {data.source}</span>
          <span>Fetched: {data.fetched_at}</span>
          <span>{data.bars.length} sessions</span>
        </>
      ) : (
        <span>{isFetching ? "Loading" : "No data"}</span>
      )}
    </footer>
  );
}
