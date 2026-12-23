import type { SupportedSymbol } from "../api/client";
import { useBars, useHealth } from "../api/queries";
import { formatInstant } from "../lib/format";
import { sourceName } from "./Provenance";

const MODES = {
  demo: "Demo mode. All prices and filings are invented.",
  live: "Live mode",
};

export function StatusBar({
  symbol,
  onHelp,
}: {
  symbol: SupportedSymbol;
  onHelp: () => void;
}) {
  const { data, error } = useHealth();
  const bars = useBars(symbol, false).data;
  return (
    <footer className="status-bar">
      <span className="state" data-state={error ? "down" : data ? "up" : "waiting"}>
        {error ? error.message : data ? MODES[data.mode] : "Connecting"}
      </span>
      {bars && (
        <span className="freshness">
          {symbol} prices: {sourceName(bars.source)}, session {bars.as_of}, fetched{" "}
          {formatInstant(bars.fetched_at)}
        </span>
      )}
      <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">
        Charts by TradingView
      </a>
      <button type="button" onClick={onHelp}>
        Shortcuts <kbd>?</kbd>
      </button>
    </footer>
  );
}
