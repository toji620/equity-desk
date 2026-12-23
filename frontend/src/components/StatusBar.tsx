import type { SupportedSymbol, View } from "../api/client";
import { useBars, useFilings, useHealth, useIncome } from "../api/queries";
import { monthsBefore } from "../lib/priceChange";
import { Provenance } from "./Provenance";

interface Props {
  symbol: SupportedSymbol;
  /** Null while the watchlist is being edited. */
  view: View | null;
  onHelp: () => void;
}

/** The one place that says where the figures on screen came from. */
export function StatusBar({ symbol, view, onHelp }: Props) {
  const { data, error } = useHealth();
  const state = error ? "down" : data ? "up" : "waiting";
  const text = error ? error.message : data ? data.mode === "live" && "Live mode" : "Connecting";
  return (
    <footer className="status-bar">
      {text && (
        <span className="state" data-state={state}>
          {text}
        </span>
      )}
      {view === "price" && <PriceSource symbol={symbol} />}
      {view === "filings" && <FilingsSource symbol={symbol} />}
      {view === "financials" && <IncomeSource symbol={symbol} />}
      <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">
        Charts by TradingView
      </a>
      <button type="button" onClick={onHelp}>
        Shortcuts <kbd>?</kbd>
      </button>
    </footer>
  );
}

function PriceSource({ symbol }: { symbol: SupportedSymbol }) {
  const { data, isError } = useBars(symbol, false);
  if (!data) return null;
  return (
    <Provenance
      status={data.status}
      failed={isError}
      source={data.source}
      fetchedAt={data.fetched_at}
    >
      {`Daily closes in ${data.currency}, adjusted for splits but not dividends. Latest session ${data.as_of}.`}
    </Provenance>
  );
}

function FilingsSource({ symbol }: { symbol: SupportedSymbol }) {
  const { data, isError } = useFilings(symbol, false);
  if (!data) return null;
  return (
    <Provenance
      status={data.status}
      failed={isError}
      source={data.source}
      fetchedAt={data.fetched_at}
    >
      {`Reports filed from ${monthsBefore(data.searched_to, 12)} to ${data.searched_to}.`}
    </Provenance>
  );
}

function IncomeSource({ symbol }: { symbol: SupportedSymbol }) {
  const { data, isError } = useIncome(symbol, false);
  if (!data?.statement) return null;
  return (
    <Provenance
      status={data.status}
      failed={isError}
      source={data.statement.source}
      fetchedAt={data.statement.fetched_at}
    >
      Annual income statement with the filing’s own labels and order.
    </Provenance>
  );
}
