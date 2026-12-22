import { SYMBOLS, type SupportedSymbol } from "../api/client";
import { useWatchlist, useWatchlistChange } from "../api/queries";
import { formatPrice } from "../lib/format";
import { ProblemNotice } from "./ProblemNotice";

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
      <p>
        Choose which symbols appear in the watchlist. Prices are the last ones saved
        on this computer. Open a symbol to load its prices.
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
      {list.isPending && <p role="status">Loading watchlist</p>}
      {list.data && (
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Symbol</th>
                <th scope="col">Saved close</th>
                <th scope="col">Session</th>
                <th scope="col">Watchlist</th>
              </tr>
            </thead>
            <tbody>
              {SYMBOLS.map((symbol) => {
                const price = saved.get(symbol)?.saved_price;
                const isSaved = saved.has(symbol);
                return (
                  <tr key={symbol}>
                    <td>
                      <button type="button" onClick={() => onOpen(symbol)}>
                        Open {symbol}
                      </button>
                    </td>
                    <td>
                      {price ? `${formatPrice(price.close)} ${price.currency}` : "-"}
                    </td>
                    <td>{price?.date ?? "-"}</td>
                    <td>
                      <button
                        type="button"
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
