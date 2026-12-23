import { FORMS } from "../api/client";
import type { EventFocus } from "../lib/useEventFocus";
import type { MatchedFilings } from "../lib/matchFilings";
import type { ChartView } from "./Chart";

interface Props {
  events: MatchedFilings[];
  /** The chosen range, used until the chart has measured itself. */
  from: string;
  to: string;
  view: ChartView | null;
  focus: EventFocus;
}

/** One lane per form, on the same time axis as the chart above. */
export function FilingLanes({ events, from, to, view, focus }: Props) {
  const start = view?.from ?? from;
  const end = view?.to ?? to;
  const shown = events.filter(({ date }) => date >= start && date <= end);

  return (
    <div className="lanes">
      <div
        className="lanes-plot"
        role="group"
        aria-label="Filing dates on chart"
        style={view ? { width: view.width } : undefined}
        onPointerLeave={() => focus.hover(null)}
      >
        {shown.map(({ date, filings }, index) => {
          const x = view?.x[date];
          return (
            <button
              key={date}
              type="button"
              aria-label={`${date} ${filings.map((filing) => filing.form).join(", ")}`}
              aria-pressed={date === focus.pinned}
              data-active={date === focus.active}
              style={{ left: x ?? `${((index + 0.5) / shown.length) * 100}%` }}
              onPointerMove={() => focus.hover(date)}
              onFocus={() => focus.hover(date)}
              onBlur={() => focus.hover(null)}
              onClick={() => focus.toggle(date)}
            >
              {FORMS.map((form) => (
                <i
                  key={form}
                  data-filed={filings.some((filing) => filing.form === form)}
                />
              ))}
            </button>
          );
        })}
        {shown.length === 0 && <p>No filings in this range</p>}
      </div>
      <div className="lanes-names" aria-hidden="true">
        {FORMS.map((form) => (
          <span key={form}>{form}</span>
        ))}
      </div>
    </div>
  );
}
