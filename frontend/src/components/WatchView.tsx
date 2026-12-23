import { NAMES, SYMBOLS, type SupportedSymbol } from "../api/client";
import { useWatchlist, useWatchlistChange } from "../api/queries";
import { formatPrice } from "../lib/format";
import { ProblemNotice } from "./ProblemNotice";
import { Skeleton } from "./Skeleton";

export function WatchView({
  onOpen,
}: {
  onOpen: (symbol: SupportedSymbol) => void;
}) {
  const list = useWatchlist();
  const change = useWatchlistChange();
  const saved = new Map(list.data?.items.map((item) => [item.symbol, item]));

  return (
    <>
      <h2>Edit watchlist</h2>
      <p className="aside">
        Prices are the last ones saved on this computer. Open a symbol to load its own.
      </p>
      {list.error && (
        <ProblemNotice
          lead="The watchlist did not load."
          error={list.error}
          since={list.errorUpdatedAt}
          onRetry={() => void list.refetch()}
          busy={list.isFetching}
        />
      )}
      {change.error && (
        <p role="alert">The change was not saved. {change.error.message}</p>
      )}
      {list.isPending && <Skeleton kind="table" label="Loading watchlist" />}
      {list.data && (
        <div className="table-scroll">
          <table className="editor">
            <thead>
              <tr>
                <th scope="col">Symbol</th>
                <th scope="col">Company</th>
                <th scope="col">Saved close, USD</th>
                <th scope="col">Session</th>
                <th scope="col">
                  <span className="visually-hidden">Watchlist</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {SYMBOLS.map((symbol) => {
                const price = saved.get(symbol)?.saved_price;
                const isSaved = saved.has(symbol);
                return (
                  <tr key={symbol}>
                    <td className="text">
                      <button
                        type="button"
                        className="plain"
                        aria-label={`Open ${symbol}`}
                        onClick={() => onOpen(symbol)}
                      >
                        {symbol}
                      </button>
                    </td>
                    <td className="text">{NAMES[symbol]}</td>
                    <td>
                      {price ? formatPrice(price.close) : "-"}
                    </td>
                    <td>{price?.date ?? "-"}</td>
                    <td className="text">
                      <button
                        type="button"
                        className="plain"
                        aria-label={`${isSaved ? "Remove" : "Add"} ${symbol}`}
                        disabled={change.isPending}
                        onClick={() => change.mutate({ symbol, saved: !isSaved })}
                      >
                        {isSaved ? "Remove" : "Add"}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
