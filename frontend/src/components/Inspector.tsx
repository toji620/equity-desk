import { X } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { FORM_NAMES, type Filing, type SupportedSymbol } from "../api/client";
import { useBars, useFilings, useIncome } from "../api/queries";
import { aroundDate } from "../lib/aroundDate";
import {
  direction,
  formatPercent,
  formatPrice,
  formatReported,
  formatUnit,
} from "../lib/format";
import { priceChange } from "../lib/priceChange";
import type { EventFocus } from "../lib/useEventFocus";
import type { Bar } from "../api/client";
import { DocumentLink } from "./DocumentLink";
import { IconButton } from "./IconButton";
import { Sparkline } from "./Sparkline";

interface Props {
  symbol: SupportedSymbol;
  open: boolean;
  focus: EventFocus;
}

/** Reads what the main view has loaded. It asks for nothing until told to. */
export function Inspector({ symbol, open, focus }: Props) {
  const bars = useBars(symbol, false).data;
  const filings = useFilings(symbol, false);
  const panel = useRef<HTMLElement>(null);
  const { pinned, active } = focus;

  // On a narrow screen this panel is below the chart, so bring it into view.
  useEffect(() => {
    if (pinned && window.matchMedia("(max-width: 64rem)").matches) {
      panel.current?.scrollIntoView?.({ block: "nearest" });
    }
  }, [pinned]);

  // With nothing chosen, the newest filing is the most useful thing to show.
  const date = active ?? filings.data?.filings[0]?.filing_date;
  const onDate = filings.data?.filings.filter((f) => f.filing_date === date) ?? [];

  return (
    <aside
      ref={panel}
      id="inspector"
      className="inspector"
      aria-label="Research inspector"
      inert={!open}
    >
      <div className="inspector-inner">
        <section className="event" aria-live={active && active === pinned ? "polite" : "off"}>
          {date && onDate.length > 0 ? (
            <EventDetails
              date={date}
              filings={onDate}
              bars={bars?.bars ?? []}
              state={!active ? "latest" : active === pinned ? "pinned" : "preview"}
              onUnpin={focus.clear}
            />
          ) : (
            <p className="empty">
              Filings appear here with the closes around them once they have loaded.
            </p>
          )}
        </section>
        <AnnualFigures key={symbol} symbol={symbol} />
        <section className="recent">
          <h3>Filings</h3>
          {filings.data ? (
            <ul onPointerLeave={() => focus.hover(null)}>
              {filings.data.filings.map((filing) => (
                <li key={filing.filing_id}>
                  <button
                    type="button"
                    aria-pressed={filing.filing_date === pinned}
                    data-active={filing.filing_date === active}
                    onPointerMove={() => focus.hover(filing.filing_date)}
                    onFocus={() => focus.hover(filing.filing_date)}
                    onBlur={() => focus.hover(null)}
                    onClick={() => focus.toggle(filing.filing_date)}
                  >
                    <b>{filing.form}</b> <span>{FORM_NAMES[filing.form]}</span>{" "}
                    <time>{filing.filing_date}</time>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <button
              type="button"
              disabled={filings.isFetching}
              onClick={() => void filings.refetch()}
            >
              {filings.isFetching ? "Loading" : "Load filings"}
            </button>
          )}
        </section>
      </div>
    </aside>
  );
}

function EventDetails(props: {
  date: string;
  filings: Filing[];
  bars: Bar[];
  state: "latest" | "preview" | "pinned";
  onUnpin: () => void;
}) {
  const { date, filings, bars, state, onUnpin } = props;
  const around = useMemo(() => aroundDate(bars, date), [bars, date]);

  return (
    <>
      <header>
        <h3>Filed on {date}</h3>
        {state === "pinned" ? (
          <IconButton icon={X} label="Unpin" hint="Esc" onClick={onUnpin} />
        ) : (
          <span className="tag">
            {state === "latest" ? "Latest" : "Preview, click to pin"}
          </span>
        )}
      </header>
      <ul className="documents">
        {filings.map((filing) => (
          <li key={filing.filing_id}>
            <b>{filing.form}</b>
            <span>
              {FORM_NAMES[filing.form]}
              {/* For an 8-K this is the day of the event, not the end of a period. */}
              {filing.report_date &&
                ` ${filing.form === "8-K" ? "dated" : "to"} ${filing.report_date}`}
              <br />
              <DocumentLink filing={filing} />
            </span>
          </li>
        ))}
      </ul>
      {around ? (
        <>
          <Sparkline bars={around.nearby} width={284} height={56} eventDate={date} />
          <table className="reaction">
            <caption className="visually-hidden">Closes around the filing, in USD</caption>
            <thead>
              <tr>
                <th scope="col">Close, USD</th>
                <th scope="col">Session</th>
                <th scope="col">Price</th>
                <th scope="col">Change</th>
              </tr>
            </thead>
            <tbody>
              <Row name="Before" bar={around.before} />
              <Row name="Filing day" bar={around.on} from={around.before} />
              <Row name="After" bar={around.after} from={around.on ?? around.before} />
              <Row
                name="Latest"
                bar={around.latest}
                from={around.on ?? around.before}
                note="since filing"
              />
            </tbody>
          </table>
          <p className="aside">
            A report can be filed after the close, and other news moves prices too.
          </p>
        </>
      ) : (
        <p className="aside">
          {bars.length > 0
            ? "The loaded prices do not reach this date."
            : "The closes around this date appear once prices have loaded."}
        </p>
      )}
    </>
  );
}

function Row(props: { name: string; bar: Bar | null; from?: Bar | null; note?: string }) {
  const { name, bar, from, note } = props;
  const change = bar && from && from.date < bar.date ? priceChange(from, bar) : null;
  return (
    <tr>
      <th scope="row">
        {name}
        {note && <span className="visually-hidden"> {note}</span>}
      </th>
      <td>{bar ? bar.date : "None"}</td>
      <td>{bar ? formatPrice(bar.close) : "-"}</td>
      <td data-direction={direction(change?.amount)}>
        {change ? formatPercent(change.percent) : "-"}
      </td>
    </tr>
  );
}

const KEY_LINES = [/revenue|sales/i, /^net income/i, /diluted.*(per share)|^diluted$/i];

/** The filing's own labels and figures. A line that is not found is left out. */
function AnnualFigures({ symbol }: { symbol: SupportedSymbol }) {
  const income = useIncome(symbol, false);
  const statement = income.data?.statement;
  const rows = KEY_LINES.flatMap(
    (label) =>
      statement?.rows.find(
        (row) => label.test(row.label) && row.values[0] != null && row.unit !== "shares",
      ) ?? [],
  );
  const period = statement?.periods[0];

  return (
    <section className="annual">
      <h3>
        Annual figures{period && <time> Year to {period.end}</time>}
      </h3>
      {statement ? (
        <dl>
          {rows.map((row) => (
            <div key={row.label}>
              <dt>
                {row.label} <small>{formatUnit(row.unit!)}</small>
              </dt>
              <dd>{formatReported(row.values[0]!)}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <>
          <p className="aside">
            {income.error || income.data
              ? "Not available. Open Financials for the reason."
              : "From the latest 10-K."}
          </p>
          <button
            type="button"
            disabled={income.isFetching}
            onClick={() => void income.refetch()}
          >
            {income.isFetching ? "Loading" : "Load annual figures"}
          </button>
        </>
      )}
    </section>
  );
}
