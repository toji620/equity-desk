import { useMemo, useState } from "react";
import {
  RANGES,
  type BarsResponse,
  type FilingsResponse,
  type Range,
  type SupportedSymbol,
} from "../api/client";
import { useBars, useFilings } from "../api/queries";
import { formatChange, formatPrice } from "../lib/format";
import { matchFilings } from "../lib/matchFilings";
import { selectWindow } from "../lib/priceChange";
import { Chart } from "./Chart";
import { DocumentLink } from "./DocumentLink";
import { ProblemNotice } from "./ProblemNotice";
import { Provenance } from "./Provenance";

interface Props {
  symbol: SupportedSymbol;
  range: Range;
  onRange: (range: Range) => void;
}

export function PriceView({ symbol, range, onRange }: Props) {
  const bars = useBars(symbol);
  const filings = useFilings(symbol);
  const barsProblem = bars.error ?? bars.data?.problem;
  const filingsProblem = filings.error ?? filings.data?.problem;

  return (
    <>
      <div className="ranges" role="group" aria-label="Range">
        {RANGES.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={option === range}
            onClick={() => onRange(option)}
          >
            {option}
          </button>
        ))}
      </div>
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
      {bars.data ? (
        <Prices
          data={bars.data}
          failed={bars.isError}
          filings={filings.data} range={range} />
      ) : (
        !barsProblem && <p role="status">Loading {symbol} prices</p>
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
    </>
  );
}

interface PricesProps {
  data: BarsResponse;
  failed: boolean;
  filings: FilingsResponse | undefined;
  range: Range;
}

function Prices({ data, failed, filings, range }: PricesProps) {
  const [selected, setSelected] = useState<string | null>(null);
  const shown = useMemo(() => selectWindow(data.bars, range), [data, range]);
  const matched = useMemo(
    () =>
      matchFilings(
        filings?.filings ?? [],
        shown?.bars.map((bar) => bar.date) ?? [],
      ).matched,
    [filings, shown],
  );
  const markerDates = useMemo(() => matched.map((m) => m.date), [matched]);

  if (!shown) return <p role="status">There are no prices for {data.symbol}.</p>;

  const onDate = matched.find((match) => match.date === selected);
  const { first, last, change, complete } = shown;

  return (
    <>
      <p className="headline">
        <span className="last-close">
          {formatPrice(last.close)} {data.currency}
        </span>{" "}
        <span>
          {change ? formatChange(change) : "Change not available"} from {first.date}{" "}
          to {last.date}
        </span>
      </p>
      {!complete && (
        <p>
          The data starts on {data.bars[0]?.date}, so this covers less than {range}.
        </p>
      )}
      <Chart
        label={`${data.symbol} closing prices from ${first.date} to ${last.date}`}
        bars={shown.bars}
        markerDates={markerDates}
        selectedDate={selected}
        onSelectDate={setSelected}
      />
      <Provenance
        status={data.status}
        failed={failed}
        source={data.source}
        fetchedAt={data.fetched_at}
      >
        {`Daily closes in ${data.currency}, adjusted for splits but not dividends. Latest session ${data.as_of}.`}
      </Provenance>
      {matched.length > 0 && (
        <div className="marker-dates" role="group" aria-label="Filing dates on chart">
          <span aria-hidden="true">Filings</span>
          {matched.map(({ date, filings: sameDay }) => (
            <button
              key={date}
              type="button"
              aria-pressed={date === selected}
              onClick={() => setSelected(date === selected ? null : date)}
            >
              {date} {sameDay.map((filing) => filing.form).join(", ")}
            </button>
          ))}
        </div>
      )}
      {onDate && (
        <section className="filing-details" aria-live="polite">
          <h3>Filed on {onDate.date}</h3>
          <ul>
            {onDate.filings.map((filing) => (
              <li key={filing.filing_id}>
                <strong>{filing.form}</strong> <DocumentLink filing={filing} />
              </li>
            ))}
          </ul>
        </section>
      )}
      <small className="attribution">
        TradingView Lightweight Charts™ Copyright (c) 2025 TradingView, Inc.{" "}
        <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">
          tradingview.com
        </a>
      </small>
    </>
  );
}
