import { useMemo, useState } from "react";
import {
  FORMS,
  type Form,
  type SupportedSymbol,
} from "../api/client";
import { useBars, useFilings } from "../api/queries";
import { moveAcross } from "../lib/aroundDate";
import { describeFiling, direction, formatPercent, formatPrice } from "../lib/format";
import { monthsBefore, selectWindow } from "../lib/priceChange";
import type { EventFocus } from "../lib/useEventFocus";
import { DocumentLink } from "./DocumentLink";
import { EventChart } from "./EventChart";
import { ProblemNotice } from "./ProblemNotice";
import { Segmented } from "./Segmented";
import { Skeleton } from "./Skeleton";

interface Props {
  symbol: SupportedSymbol;
  focus: EventFocus;
}

export function FilingsView({ symbol, focus }: Props) {
  const [form, setForm] = useState<Form | "All">("All");
  const { data, error, isFetching, refetch, errorUpdatedAt, dataUpdatedAt } =
    useFilings(symbol);
  // A chart above the table, but only from prices that are already loaded.
  const bars = useBars(symbol, false).data;
  const year = useMemo(() => bars && selectWindow(bars.bars, "1Y"), [bars]);
  const problem = error ?? data?.problem;
  // The API sends more than a year so that the chart can mark all of its days.
  const since = data ? monthsBefore(data.searched_to, 12) : "";
  const lastYear = data?.filings.filter((f) => f.filing_date >= since) ?? [];
  const rows = lastYear.filter((f) => form === "All" || f.form === form);
  const options = (["All", ...FORMS] as const).map((value) => ({
    value,
    label: value,
    count: lastYear.filter((f) => value === "All" || f.form === value).length,
  }));

  return (
    <>
      {problem && (
        <ProblemNotice
          lead={data ? "Showing a saved list." : `No ${symbol} filings to show.`}
          error={problem}
          since={error ? errorUpdatedAt : dataUpdatedAt}
          onRetry={() => void refetch()}
          busy={isFetching}
        />
      )}
      {!data && !problem && (
        <Skeleton kind="table" label={`Loading ${symbol} filings`} />
      )}
      {data && (
        <>
          {bars && year && (
            <EventChart data={bars} window={year} filings={data} focus={focus} compact />
          )}
          <Segmented label="Form" options={options} value={form} onChange={setForm} />
          {rows.length === 0 ? (
            <p className="empty">
              No {form === "All" ? "" : `${form} `}reports were filed in this period.
            </p>
          ) : (
            <div className="table-scroll">
              <table className="filings">
                <thead>
                  <tr>
                    <th scope="col">Filed</th>
                    <th scope="col">Report</th>
                    <th scope="col">Close before, USD</th>
                    <th scope="col">Close after, USD</th>
                    <th scope="col">Change</th>
                    <th scope="col">Document</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((filing) => {
                    const move = moveAcross(bars?.bars ?? [], filing.filing_date);
                    return (
                    <tr
                      key={filing.filing_id}
                      data-active={filing.filing_date === focus.active}
                      onPointerMove={() => focus.hover(filing.filing_date)}
                      onPointerLeave={() => focus.hover(null)}
                    >
                      <td>
                        <button
                          type="button"
                          className="event-date"
                          aria-pressed={filing.filing_date === focus.pinned}
                          onFocus={() => focus.hover(filing.filing_date)}
                          onBlur={() => focus.hover(null)}
                          onClick={() => focus.toggle(filing.filing_date)}
                        >
                          {filing.filing_date}
                        </button>
                      </td>
                      <td className="text">
                        <b className="form">{filing.form}</b> {describeFiling(filing)}
                      </td>
                      <td title={move?.before?.date}>
                        {move ? formatPrice(move.before!.close) : "-"}
                      </td>
                      <td title={move?.after?.date}>
                        {move ? formatPrice(move.after!.close) : "-"}
                      </td>
                      <td data-direction={direction(move?.percent)}>
                        {move ? formatPercent(move.percent) : "-"}
                      </td>
                      <td className="text">
                        <DocumentLink filing={filing} />
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </>
  );
}
