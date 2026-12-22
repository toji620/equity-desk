import type { SupportedSymbol } from "../api/client";
import { useWatchlist } from "../api/queries";
import { formatPrice } from "../lib/format";

interface Props {
  selected: SupportedSymbol | null;
  open: boolean;
  onSelect: (symbol: SupportedSymbol) => void;
  onEdit: () => void;
}

export function Watchlist({ selected, open, onSelect, onEdit }: Props) {
  const { data, error } = useWatchlist();

  return (
    <nav id="watchlist" className="watchlist" aria-label="Watchlist" data-open={open}>
      <h2>Watchlist</h2>
      {error && !data && <p>Not available</p>}
      {data?.items.length === 0 && <p>Empty. Add symbols with Edit.</p>}
      <ul>
        {data?.items.map(({ symbol, saved_price: price }) => (
          <li key={symbol}>
            <button
              type="button"
              aria-current={symbol === selected ? "true" : undefined}
              aria-label={
                price
                  ? `${symbol}, saved close ${formatPrice(price.close)} ${price.currency} on ${price.date}`
                  : `${symbol}, no saved price`
              }
              onClick={() => onSelect(symbol)}
            >
              <span>{symbol}</span>
              <span className="saved-price">
                {price ? formatPrice(price.close) : "-"}
                {price && <small>{price.date}</small>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      <button type="button" className="edit" onClick={onEdit}>
        Edit
      </button>
    </nav>
  );
}
