import type { SupportedSymbol } from "../api/client";
import { useWatchlist } from "../api/queries";
import { direction, formatPercent, formatPrice } from "../lib/format";
import { priceChange } from "../lib/priceChange";
import { Sparkline } from "./Sparkline";

interface Props {
  selected: SupportedSymbol | null;
  /** Phone width only, where this is a drawer. */
  drawerOpen: boolean;
  onSelect: (symbol: SupportedSymbol) => void;
  onEdit: () => void;
}

export function Sidebar({ selected, drawerOpen, onSelect, onEdit }: Props) {
  const { data, error } = useWatchlist();
  const dates = data?.items.flatMap((item) => item.saved_price?.date ?? []) ?? [];
  const newest = dates.sort().at(-1);

  return (
    <nav
      id="watchlist"
      className="sidebar"
      aria-label="Watchlist"
      data-open={drawerOpen}
    >
      <h2>
        Watchlist
        <button type="button" className="edit" aria-label="Edit symbols" onClick={onEdit}>
          Edit
        </button>
      </h2>
      {newest && (
        <p className="columns" aria-hidden="true">
          <time>{newest}</time>
          <span>USD</span>
          <span>Day</span>
        </p>
      )}
      {error && !data && <p className="aside">Not available</p>}
      {data?.items.length === 0 && <p className="aside">Empty. Add symbols with Edit.</p>}
      <ul>
        {data?.items.map(({ symbol, saved_price: price, recent }) => {
          const day = priceChange(recent.at(-2), recent.at(-1));
          const move = day && formatPercent(day.percent);
          return (
            <li key={symbol}>
              <button
                type="button"
                className="instrument"
                aria-current={symbol === selected ? "true" : undefined}
                aria-label={
                  price
                    ? `${symbol}, saved close ${formatPrice(price.close)} ${price.currency} on ${price.date}${move ? `, ${move} on the session before` : ""}`
                    : `${symbol}, no saved price`
                }
                title={price ? undefined : "Open it once to save its prices"}
                onClick={() => onSelect(symbol)}
              >
                <span className="ticker">
                  <b>{symbol}</b>
                  {/* The heading gives the date, so only an older one is repeated. */}
                  {price && price.date !== newest && <small>{price.date}</small>}
                </span>
                <Sparkline bars={recent} width={40} height={20} />
                {price ? (
                  <>
                    <span className="quote">{formatPrice(price.close)}</span>
                    <span className="quote" data-direction={direction(day?.amount)}>
                      {move ?? "-"}
                    </span>
                  </>
                ) : (
                  <span className="quote none">- Not loaded</span>
                )}
              </button>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
