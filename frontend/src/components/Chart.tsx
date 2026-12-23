import {
  BaselineSeries,
  createChart,
  LineStyle,
  TickMarkType,
  type IChartApi,
  type IPriceLine,
  type ISeriesApi,
  type LogicalRange,
  type MouseEventParams,
  type Time,
} from "lightweight-charts";
import { RotateCcw } from "lucide-react";
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import type { Bar } from "../api/client";
import { direction, formatDay, formatPercent, formatPrice } from "../lib/format";
import { FilingMarks } from "../lib/filingMarks";
import type { MatchedFilings } from "../lib/matchFilings";
import { priceChange, type PriceWindow } from "../lib/priceChange";
import { clamp, glide, prefersStillness } from "../lib/motion";

/** Where things are on screen, so the filing lanes can line up with the chart. */
export interface ChartView {
  from: string;
  to: string;
  /** Pixels from the left edge, for each filing date. */
  x: Record<string, number>;
  /** The plot without the price axis. */
  width: number;
}

interface Props {
  label: string;
  /** Every session, so the reader can pan past the chosen range. */
  bars: Bar[];
  /** The chosen range. A new object each time the range changes. */
  window: PriceWindow;
  events: MatchedFilings[];
  activeDate: string | null;
  pinnedDate: string | null;
  /** A session to put the crosshair on, chosen outside the chart. */
  spotDate: string | null;
  synthetic: boolean;
  view: ChartView | null;
  onView: (view: ChartView) => void;
  onHoverDate: (date: string | null) => void;
  onPinDate: (date: string) => void;
}

interface Parts {
  chart: IChartApi;
  line: ISeriesApi<"Baseline">;
  marks: FilingMarks;
  start: IPriceLine;
}

interface Range {
  from: number;
  to: number;
}

interface Probe {
  index: number;
  x: number;
}

export function Chart(props: Props) {
  const { label, bars, events, activeDate, pinnedDate, spotDate, view } = props;
  const { first, last } = props.window;
  const container = useRef<HTMLDivElement>(null);
  const parts = useRef<Parts | null>(null);
  const loaded = useRef<Bar[] | null>(null);
  const stopGlide = useRef(() => {});
  // Where a moving chart will end up. Null when it is still.
  const heading = useRef<Range | null>(null);
  const [probe, setProbe] = useState<Probe | null>(null);
  // The range the reader has panned or zoomed away from, if any.
  const [left, setLeft] = useState<PriceWindow | null>(null);
  const moved = left === props.window;

  const indexOf = useMemo(
    () => new Map(bars.map((bar, index) => [bar.date, index])),
    [bars],
  );
  const eventOn = useMemo(
    () => new Map(events.map((event) => [event.date, event])),
    [events],
  );
  // Ranges are session indexes, and both ends are included.
  const home = {
    from: indexOf.get(first.date) ?? 0,
    to: indexOf.get(last.date) ?? 0,
  };

  // Which labels are hidden, as the library remembers them until told to forget.
  const labels = useRef("");

  const reportView = useEffectEvent(() => {
    const chart = parts.current?.chart;
    const range = chart?.timeScale().getVisibleLogicalRange();
    if (!chart || !range || chart.timeScale().width() === 0) return;
    const long = range.to - range.from > LONG_RANGE;
    const key = `${long} ${Math.round(range.from)}`;
    if (labels.current !== key) {
      labels.current = key;
      const tickMarkFormatter = (time: Time, type: TickMarkType) => {
        const x = chart.timeScale().timeToCoordinate(time);
        return x !== null && x < LABEL_ROOM ? "" : formatTick(time, type, long);
      };
      chart.applyOptions({ timeScale: { tickMarkFormatter } });
    }
    const at = (index: number) => bars[clamp(index, 0, bars.length - 1)]!.date;
    const x: Record<string, number> = {};
    for (const { date } of events) {
      const place = chart.timeScale().timeToCoordinate(date);
      if (place !== null) x[date] = place;
    }
    props.onView({
      from: at(Math.round(range.from)),
      to: at(Math.round(range.to)),
      x,
      width: chart.timeScale().width(),
    });
  });

  const onResize = useEffectEvent(() => {
    // The library keeps the bar width when resized. Keep the range instead.
    if (!moved) parts.current?.chart.timeScale().setVisibleLogicalRange(home);
    reportView();
  });

  const onPointer = useEffectEvent((event: MouseEventParams) => {
    const date = typeof event.time === "string" ? event.time : null;
    const index = date === null ? undefined : indexOf.get(date);
    if (index === undefined || !event.point) {
      setProbe(null);
      return;
    }
    showProbe(index);
    // The library also reports moves that no pointer made, such as a redraw.
    if (event.sourceEvent) props.onHoverDate(eventOn.has(date!) ? date : null);
  });

  const onClick = useEffectEvent(({ time }: MouseEventParams) => {
    // A click anywhere on the filing's day counts, since the dot is small.
    if (typeof time === "string" && eventOn.has(time)) props.onPinDate(time);
  });

  // The library owns the canvas. Create it once, then only feed it new data.
  useEffect(() => {
    if (!container.current) return;
    const style = getComputedStyle(container.current);
    const token = (name: string) => style.getPropertyValue(name).trim();
    const font = token("--font-mono");
    const chart: IChartApi = createChart(container.current, {
      autoSize: true,
      layout: {
        background: { color: token("--ground") },
        textColor: token("--text-2"),
        fontFamily: font,
        fontSize: 11,
        // The status bar carries the credit and the link.
        attributionLogo: false,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: token("--line-soft") },
      },
      rightPriceScale: {
        borderVisible: false,
        entireTextOnly: true,
        scaleMargins: { top: 0.1, bottom: 0.08 },
        tickMarkDensity: 5,
      },
      timeScale: {
        borderVisible: false,
        // Short labels, so a year shows every month.
        tickMarkMaxCharacterLength: 6,
        fixLeftEdge: true,
        fixRightEdge: true,
      },
      crosshair: {
        vertLine: { color: token("--text-3"), labelBackgroundColor: token("--raised") },
        horzLine: { color: token("--text-3"), labelBackgroundColor: token("--raised") },
      },
      // A vertical swipe on a phone should scroll the page.
      handleScroll: { vertTouchDrag: false },
      localization: { dateFormat: "yyyy-MM-dd" },
    });
    const rise = token("--rise");
    const fall = token("--fall");
    // Drawn around the first close, so the colour is the gain or the loss.
    const line = chart.addSeries(BaselineSeries, {
      topLineColor: rise,
      topFillColor1: `${rise}38`,
      topFillColor2: `${rise}0a`,
      bottomLineColor: fall,
      bottomFillColor1: `${fall}0a`,
      bottomFillColor2: `${fall}38`,
      lineWidth: 2,
      priceLineStyle: LineStyle.Dotted,
      crosshairMarkerRadius: 4,
      crosshairMarkerBorderColor: token("--ground"),
    });
    const start = line.createPriceLine({
      price: 0,
      color: token("--text-3"),
      lineStyle: LineStyle.Dashed,
      lineWidth: 1,
      axisLabelVisible: false,
      title: "",
    });
    const marks = new FilingMarks(token("--event"), token("--ground"));
    line.attachPrimitive(marks);
    parts.current = { chart, line, marks, start };

    const resized = () => onResize();
    const scrolled = () => reportView();
    const pointed = (event: MouseEventParams) => onPointer(event);
    const clicked = (event: MouseEventParams) => onClick(event);
    chart.timeScale().subscribeSizeChange(resized);
    chart.timeScale().subscribeVisibleLogicalRangeChange(scrolled);
    chart.subscribeCrosshairMove(pointed);
    chart.subscribeClick(clicked);
    // The canvas does not redraw by itself when the web font arrives.
    void document.fonts.load("11px 'IBM Plex Mono'").then(() => {
      if (parts.current?.chart === chart) {
        chart.applyOptions({ layout: { fontFamily: `${font}, monospace` } });
      }
    });
    return () => {
      stopGlide.current();
      parts.current = null;
      loaded.current = null;
      chart.remove();
    };
  }, []);

  function moveTo(range: Range, animate = true) {
    const scale = parts.current?.chart.timeScale();
    if (!scale) return;
    stopGlide.current();
    const from = scale.getVisibleLogicalRange();
    heading.current = null;
    if (!animate || !from) {
      scale.setVisibleLogicalRange(range);
      return;
    }
    heading.current = range;
    stopGlide.current = glide((t) => {
      if (t === 1) heading.current = null;
      scale.setVisibleLogicalRange({
        from: from.from + (range.from - from.from) * t,
        to: from.to + (range.to - from.to) * t,
      } as LogicalRange);
    });
  }

  const onRange = useEffectEvent(() => {
    const animate = loaded.current === bars;
    if (!animate) {
      parts.current?.line.setData(
        bars.map((bar) => ({ time: bar.date, value: bar.close })),
      );
      loaded.current = bars;
    }
    parts.current?.line.applyOptions({
      baseValue: { type: "price", price: first.close },
    });
    parts.current?.start.applyOptions({ price: first.close });
    moveTo(home, animate);
    reportView();
  });
  useEffect(() => onRange(), [bars, props.window]);

  useEffect(() => {
    parts.current?.marks.set(
      events.map(({ date }) => ({ date, close: bars[indexOf.get(date)!]!.close })),
      activeDate,
    );
    reportView();
  }, [events, activeDate, bars, indexOf]);

  // Pinning a filing outside the visible sessions brings it into view.
  const onPinned = useEffectEvent((date: string) => {
    const index = indexOf.get(date);
    const range =
      heading.current ?? parts.current?.chart.timeScale().getVisibleLogicalRange();
    if (index === undefined || !range) return;
    if (index >= range.from && index <= range.to) return;
    const width = range.to - range.from;
    const from = clamp(index - width / 2, 0, bars.length - 1 - width);
    setLeft(props.window);
    moveTo({ from, to: from + width });
  });
  useEffect(() => {
    if (pinnedDate) onPinned(pinnedDate);
  }, [pinnedDate]);

  function showProbe(index: number) {
    const x = parts.current?.chart.timeScale().timeToCoordinate(bars[index]!.date);
    if (x != null) setProbe({ index, x });
  }

  function putCrosshair(index: number) {
    const { chart, line } = parts.current ?? {};
    const bar = bars[index];
    if (!chart || !line || !bar) return;
    chart.setCrosshairPosition(bar.close, bar.date, line);
    showProbe(index);
  }

  const onSpot = useEffectEvent((date: string) => {
    const index = indexOf.get(date);
    if (index !== undefined) putCrosshair(index);
  });
  const offSpot = useEffectEvent(() => clearCrosshair());
  useEffect(() => {
    if (!spotDate) return;
    onSpot(spotDate);
    return () => offSpot();
  }, [spotDate]);

  function clearCrosshair() {
    parts.current?.chart.clearCrosshairPosition();
    setProbe(null);
  }

  function zoom(factor: number) {
    const range = parts.current?.chart.timeScale().getVisibleLogicalRange();
    if (!range) return;
    const centre = probe?.index ?? (range.from + range.to) / 2;
    const width = clamp((range.to - range.from) * factor, 8, bars.length - 1);
    const from = clamp(centre - width / 2, 0, bars.length - 1 - width);
    setLeft(props.window);
    moveTo({ from, to: from + width });
  }

  function reset() {
    setLeft(null);
    moveTo(home);
  }

  function onKeyDown(event: KeyboardEvent) {
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const range = parts.current?.chart.timeScale().getVisibleLogicalRange();
    if (!range) return;
    const start = Math.max(0, Math.round(range.from));
    const end = Math.min(bars.length - 1, Math.round(range.to));
    const step = event.shiftKey ? 10 : 1;
    const go = (index: number) => {
      const next = clamp(index, start, end);
      const { date } = bars[next]!;
      putCrosshair(next);
      props.onHoverDate(eventOn.has(date) ? date : null);
    };
    const keys: Record<string, () => void> = {
      ArrowLeft: () => go((probe?.index ?? end + step) - step),
      ArrowRight: () => go((probe?.index ?? start - step) + step),
      Home: () => go(start),
      End: () => go(end),
      Enter: () => {
        const date = probe && bars[probe.index]?.date;
        if (date && eventOn.has(date)) props.onPinDate(date);
      },
      "+": () => zoom(0.6),
      "=": () => zoom(0.6),
      "-": () => zoom(1 / 0.6),
      "0": reset,
    };
    const action = keys[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  }

  const shown = probe && bars[probe.index];
  const eventX = activeDate ? view?.x[activeDate] : undefined;
  const plot = view?.width ?? 0;

  return (
    <div
      className="chart-frame"
      role="group"
      aria-label="Price chart. Arrow keys move by session, Enter pins a filing."
      tabIndex={0}
      onKeyDown={onKeyDown}
      onBlur={() => {
        if (!probe) return;
        clearCrosshair();
        props.onHoverDate(null);
      }}
      onWheel={() => setLeft(props.window)}
      onPointerMove={(event) => {
        if (event.buttons === 1) setLeft(props.window);
      }}
      onPointerDown={() => {
        stopGlide.current();
        heading.current = null;
      }}
      onPointerLeave={() => props.onHoverDate(null)}
    >
      <div ref={container} className="chart" role="img" aria-label={label} />
      {props.synthetic && <span className="watermark">Invented prices</span>}
      {activeDate && eventX !== undefined && eventX >= 0 && eventX <= plot && (
        <EventLine
          x={eventX}
          date={activeDate}
          forms={eventOn.get(activeDate)?.filings.map((f) => f.form).join(", ") ?? ""}
          pinned={activeDate === pinnedDate}
          flip={eventX > plot - 90}
        />
      )}
      {probe && shown && (
        <Tooltip
          bar={shown}
          start={first}
          x={probe.x}
          plot={plot}
          forms={eventOn.get(shown.date)?.filings.map((f) => f.form)}
        />
      )}
      {moved && (
        <button type="button" className="reset" onClick={reset}>
          <RotateCcw size={12} aria-hidden="true" /> Reset view
        </button>
      )}
    </div>
  );
}

function Tooltip(props: {
  bar: Bar;
  start: Bar;
  x: number;
  plot: number;
  forms: string[] | undefined;
}) {
  const { bar, start, x, plot, forms } = props;
  const change = bar.date > start.date ? priceChange(start, bar) : null;
  const left = x + 14 + TOOLTIP_WIDTH > plot ? x - 14 - TOOLTIP_WIDTH : x + 14;
  return (
    <div
      className="tooltip"
      role="status"
      style={{ transform: `translateX(${Math.max(4, left)}px)`, width: TOOLTIP_WIDTH }}
    >
      <span>{formatDay(bar.date)}</span>
      <strong>{formatPrice(bar.close)} USD</strong>
      {change && (
        <span>
          <span data-direction={direction(change.amount)}>
            {formatPercent(change.percent)}
          </span>{" "}
          from range start
        </span>
      )}
      {forms && <span className="tooltip-event">{forms.join(", ")} filed</span>}
    </div>
  );
}

const TOOLTIP_WIDTH = 172;
/** Sessions, from which the axis names months only. */
const LONG_RANGE = 130;
/** Pixels. Closer to the left edge than this, a label would be cut off. */
const LABEL_ROOM = 14;

const MONTHS = "Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec".split(" ");

/** The library would show a bare "2" where the first session is 2 July. */
function formatTick(time: Time, type: TickMarkType, long: boolean): string | null {
  if (typeof time !== "string") return null;
  const [year = "", month, day] = time.split("-");
  const name = MONTHS[Number(month) - 1] ?? "";
  if (type === TickMarkType.Year) return year;
  // Over a long range, a stray day between months only breaks the rhythm.
  if (type !== TickMarkType.Month && long) return "";
  return type === TickMarkType.Month ? name : `${Number(day)} ${name}`;
}

/** Slides from one filing to the next, but stays put on the chart while panning. */
function EventLine(props: {
  x: number;
  date: string;
  forms: string;
  pinned: boolean;
  flip: boolean;
}) {
  const { x, date, forms, pinned, flip } = props;
  const element = useRef<HTMLDivElement>(null);
  const before = useRef<{ x: number; date: string } | null>(null);

  useLayoutEffect(() => {
    const last = before.current;
    before.current = { x, date };
    if (!last || last.date === date || prefersStillness()) return;
    element.current?.animate?.(
      [{ transform: `translateX(${last.x}px)` }, { transform: `translateX(${x}px)` }],
      { duration: 160, easing: "cubic-bezier(0.2, 0, 0, 1)" },
    );
  }, [x, date]);

  return (
    <div
      ref={element}
      className="event-line"
      data-pinned={pinned}
      data-flip={flip}
      style={{ transform: `translateX(${x}px)` }}
      aria-hidden="true"
    >
      <span>{forms}</span>
    </div>
  );
}
