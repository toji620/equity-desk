import { ListPlus } from "lucide-react";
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

  return (
    <nav
      id="watchlist"
      className="sidebar"
      aria-label="Watchlist"
      data-open={drawerOpen}
    >
      <h2>
        Watchlist <small>Saved close, USD</small>
      </h2>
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
                  <small>{price ? price.date : "Not loaded"}</small>
                </span>
                <Sparkline bars={recent} width={56} height={26} />
                <span className="quote">
                  <span>{price ? formatPrice(price.close) : "-"}</span>
                  {day && <small data-direction={direction(day.amount)}>{move}</small>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className="edit" aria-label="Edit symbols" onClick={onEdit}>
        <ListPlus size={15} aria-hidden="true" /> <span>Edit</span>
      </button>
    </nav>
  );
}
