import type { SupportedSymbol } from "../api/client";
import { useBars } from "../api/useBars";

const price = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function PricePanel({ symbol }: { symbol: SupportedSymbol }) {
  const { data, error, isFetching, refetch } = useBars(symbol);

  return (
    <main className="price-panel">
      <h2>{symbol} daily closes</h2>
      {data ? (
        <>
          <p className="provenance">
            {data.status === "demo" && <strong>Invented demo prices. </strong>}
            {data.currency}, adjusted for splits. Latest session {data.as_of}.
          </p>
          <div
            className="closes"
            role="region"
            aria-label={`${symbol} closes`}
            tabIndex={0}
          >
            <table>
              <thead>
                <tr>
                  <th scope="col">Session</th>
                  <th scope="col">Close ({data.currency})</th>
                </tr>
              </thead>
              <tbody>
                {data.bars.toReversed().map((bar) => (
                  <tr key={bar.date}>
                    <td>{bar.date}</td>
                    <td>{price.format(bar.close)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : isFetching ? (
        <p role="status">Loading {symbol} prices</p>
      ) : (
        <div role="alert">
          <p>
            Could not load {symbol} prices. {error?.message} Check that the API
            is running, then retry.
          </p>
          <button type="button" onClick={() => void refetch()}>
            Retry
          </button>
        </div>
      )}
    </main>
  );
}
