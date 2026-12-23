import { useMemo } from "react";
import { NAMES, type Range, type SupportedSymbol } from "../api/client";
import { useBars } from "../api/queries";
import { direction, formatChange, formatPrice } from "../lib/format";
import { selectWindow } from "../lib/priceChange";

/** Shows a price only once the price view has loaded one. */
export function InstrumentHeader(props: { symbol: SupportedSymbol; range: Range }) {
  const { symbol, range } = props;
  const { data } = useBars(symbol, false);
  const shown = useMemo(() => data && selectWindow(data.bars, range), [data, range]);

  return (
    <header className="instrument-header">
      <h2>{symbol}</h2>
      <p className="company">{NAMES[symbol]}</p>
      {data && shown && (
        <p className="price">
          <strong>
            {formatPrice(shown.last.close)} <span>{data.currency}</span>
          </strong>
          <span data-direction={direction(shown.change?.amount)}>
            {shown.change ? formatChange(shown.change) : "Change not available"}
          </span>
          <small>
            {shown.first.date} to {shown.last.date}
          </small>
        </p>
      )}
    </header>
  );
}
