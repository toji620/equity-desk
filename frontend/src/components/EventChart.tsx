import { useMemo, useState } from "react";
import type { BarsResponse, FilingsResponse } from "../api/client";
import { matchFilings } from "../lib/matchFilings";
import type { PriceWindow } from "../lib/priceChange";
import type { EventFocus } from "../lib/useEventFocus";
import { Chart, type ChartView } from "./Chart";
import { FilingLanes } from "./FilingLanes";

interface Props {
  data: BarsResponse;
  window: PriceWindow;
  filings: FilingsResponse | undefined;
  focus: EventFocus;
  spotDate?: string | null;
  compact?: boolean;
}

/** The chart and the filing lanes, sharing one time axis. */
export function EventChart(props: Props) {
  const { data, window: shown, filings, focus, spotDate = null, compact } = props;
  const [view, setView] = useState<ChartView | null>(null);
  const events = useMemo(
    () =>
      matchFilings(
        filings?.filings ?? [],
        data.bars.map((bar) => bar.date),
      ).matched,
    [filings, data],
  );
  const { first, last } = shown;

  return (
    <div className={compact ? "event-chart compact" : "event-chart"}>
      <Chart
        label={`${data.symbol} closing prices from ${first.date} to ${last.date}`}
        bars={data.bars}
        window={shown}
        events={events}
        activeDate={focus.active}
        pinnedDate={focus.pinned}
        spotDate={spotDate}
        synthetic={data.status === "demo"}
        view={view}
        onView={setView}
        onHoverDate={focus.hover}
        onPinDate={focus.toggle}
      />
      <FilingLanes
        events={events}
        from={first.date}
        to={last.date}
        view={view}
        focus={focus}
      />
    </div>
  );
}
