import { SYMBOLS, type SupportedSymbol } from "../api/client";

interface Props {
  selected: SupportedSymbol;
  onSelect: (symbol: SupportedSymbol) => void;
}

export function Watchlist({ selected, onSelect }: Props) {
  return (
    <nav className="watchlist" aria-label="Watchlist">
      <h2>Watchlist</h2>
      <ul>
        {SYMBOLS.map((symbol) => (
          <li key={symbol}>
            <button
              type="button"
              aria-current={symbol === selected ? "true" : undefined}
              onClick={() => onSelect(symbol)}
            >
              {symbol}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}
