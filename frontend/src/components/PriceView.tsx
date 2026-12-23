import { useMemo, useState } from "react";
import type {
  BarsResponse,
  FilingsResponse,
  Range,
  SupportedSymbol,
} from "../api/client";
import { useBars, useFilings } from "../api/queries";
import { formatPrice } from "../lib/format";
import { selectWindow, type PriceWindow } from "../lib/priceChange";
import type { EventFocus } from "../lib/useEventFocus";
import { EventChart } from "./EventChart";
import { ProblemNotice } from "./ProblemNotice";
import { Provenance } from "./Provenance";
import { Skeleton } from "./Skeleton";

interface Props {
  symbol: SupportedSymbol;
  range: Range;
  focus: EventFocus;
}

export function PriceView({ symbol, range, focus }: Props) {
  const bars = useBars(symbol);
  const filings = useFilings(symbol);
  const barsProblem = bars.error ?? bars.data?.problem;
  const filingsProblem = filings.error ?? filings.data?.problem;

  return (
    <div className="price-view">
      {barsProblem && (
        <ProblemNotice
          lead={
            bars.data
              ? `Showing saved prices to ${bars.data.as_of}.`
              : `No ${symbol} prices to show.`
          }
          error={barsProblem}
          since={bars.error ? bars.errorUpdatedAt : bars.dataUpdatedAt}
          onRetry={() => void bars.refetch()}
          busy={bars.isFetching}
        />
      )}
      {filingsProblem && (
        <ProblemNotice
          lead={
            filings.data
              ? "Filing markers come from a saved list."
              : "Filing markers are missing."
          }
          error={filingsProblem}
          since={filings.error ? filings.errorUpdatedAt : filings.dataUpdatedAt}
          onRetry={() => void filings.refetch()}
          busy={filings.isFetching}
        />
      )}
      {bars.data ? (
        <Prices
          data={bars.data}
          failed={bars.isError}
          filings={filings.data}
          range={range}
          focus={focus}
        />
      ) : (
        !barsProblem && <Skeleton kind="chart" label={`Loading ${symbol} prices`} />
      )}
    </div>
  );
}

interface PricesProps {
  data: BarsResponse;
  failed: boolean;
  filings: FilingsResponse | undefined;
  range: Range;
  focus: EventFocus;
}

function Prices({ data, failed, filings, range, focus }: PricesProps) {
  const [spot, setSpot] = useState<string | null>(null);
  const shown = useMemo(() => selectWindow(data.bars, range), [data, range]);

  if (!shown) return <p role="status">There are no prices for {data.symbol}.</p>;
  const { complete } = shown;

  return (
    <>
      <RangeStats window={shown} onSpot={setSpot} />
      {!complete && (
        <p className="aside">
          The data starts on {data.bars[0]?.date}, so this covers less than {range}.
        </p>
      )}
      <EventChart
        data={data}
        window={shown}
        filings={filings}
        focus={focus}
        spotDate={spot}
      />
      <Provenance
        status={data.status}
        failed={failed}
        source={data.source}
        fetchedAt={data.fetched_at}
      >
        {`Daily closes in ${data.currency}, adjusted for splits but not dividends. Latest session ${data.as_of}.`}
      </Provenance>
    </>
  );
}

/** Each figure points at its own session on the chart. */
function RangeStats({
  window: { bars, first },
  onSpot,
}: {
  window: PriceWindow;
  onSpot: (date: string | null) => void;
}) {
  const high = bars.reduce((best, bar) => (bar.close > best.close ? bar : best));
  const low = bars.reduce((best, bar) => (bar.close < best.close ? bar : best));
  const stats = [
    { name: "Range start", bar: first },
    { name: "Highest close", bar: high },
    { name: "Lowest close", bar: low },
  ];
  return (
    <ul className="stats" aria-label="Closes in this range, in USD">
      {stats.map(({ name, bar }) => (
        <li key={name}>
          <button
            type="button"
            onPointerEnter={() => onSpot(bar.date)}
            onPointerLeave={() => onSpot(null)}
            onFocus={() => onSpot(bar.date)}
            onBlur={() => onSpot(null)}
          >
            <span>{name}</span> <b>{formatPrice(bar.close)}</b> <time>{bar.date}</time>
          </button>
        </li>
      ))}
    </ul>
  );
}
