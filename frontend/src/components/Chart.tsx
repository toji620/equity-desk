import {
  createChart,
  createSeriesMarkers,
  LineSeries,
  type IChartApi,
  type ISeriesApi,
  type ISeriesMarkersPluginApi,
  type Time,
} from "lightweight-charts";
import { useEffect, useRef } from "react";
import type { Bar } from "../api/client";

interface Props {
  label: string;
  bars: Bar[];
  /** Sessions with a filing, in date order. */
  markerDates: string[];
  selectedDate: string | null;
  onSelectDate: (date: string) => void;
}

interface Parts {
  chart: IChartApi;
  line: ISeriesApi<"Line">;
  markers: ISeriesMarkersPluginApi<Time>;
}

export function Chart({
  label,
  bars,
  markerDates,
  selectedDate,
  onSelectDate,
}: Props) {
  const container = useRef<HTMLDivElement>(null);
  const parts = useRef<Parts | null>(null);

  // The library owns the canvas. Create it once, then only feed it new data.
  useEffect(() => {
    if (!container.current) return;
    const style = getComputedStyle(container.current);
    const color = (name: string) => style.getPropertyValue(name).trim();
    const chart = createChart(container.current, {
      autoSize: true,
      layout: {
        background: { color: color("--ink") },
        textColor: color("--muted"),
        fontFamily: style.fontFamily,
        attributionLogo: true,
      },
      grid: {
        vertLines: { visible: false },
        horzLines: { color: color("--panel") },
      },
      rightPriceScale: { borderColor: color("--line") },
      timeScale: { borderColor: color("--line") },
      localization: { dateFormat: "yyyy-MM-dd" },
    });
    const line = chart.addSeries(LineSeries, {
      color: color("--select"),
      lineWidth: 2,
      priceLineVisible: false,
    });
    parts.current = { chart, line, markers: createSeriesMarkers(line, []) };
    return () => {
      parts.current = null;
      chart.remove();
    };
  }, []);

  useEffect(() => {
    if (!parts.current) return;
    parts.current.line.setData(
      bars.map((bar) => ({ time: bar.date, value: bar.close })),
    );
    parts.current.chart.timeScale().fitContent();
  }, [bars]);

  useEffect(() => {
    if (!container.current) return;
    const gold = getComputedStyle(container.current).getPropertyValue("--filing");
    parts.current?.markers.setMarkers(
      markerDates.map((date) => ({
        time: date,
        id: date,
        position: "aboveBar",
        shape: "circle",
        color: gold.trim(),
        size: date === selectedDate ? 2 : 1,
      })),
    );
  }, [markerDates, selectedDate]);

  useEffect(() => {
    const chart = parts.current?.chart;
    if (!chart) return;
    // A click anywhere on the marker's day counts, since the dot is small.
    const onClick = ({ time }: { time?: Time }) => {
      if (typeof time === "string" && markerDates.includes(time)) {
        onSelectDate(time);
      }
    };
    chart.subscribeClick(onClick);
    return () => chart.unsubscribeClick(onClick);
  }, [markerDates, onSelectDate]);

  return <div ref={container} className="chart" role="img" aria-label={label} />;
}
