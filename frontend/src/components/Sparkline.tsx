import type { Bar } from "../api/client";

interface Props {
  bars: Bar[];
  width: number;
  height: number;
  /** A filing date to mark. */
  eventDate?: string;
}

const PAD = 3;

/** A shape only. The figures it is drawn from are always written beside it. */
export function Sparkline({ bars, width, height, eventDate }: Props) {
  if (bars.length < 2) return <svg className="sparkline" width={width} height={height} />;

  const closes = bars.map((bar) => bar.close);
  const low = Math.min(...closes);
  const spread = Math.max(...closes) - low || 1;
  const x = (i: number) => PAD + (i / (bars.length - 1)) * (width - 2 * PAD);
  const y = (close: number) =>
    height - PAD - ((close - low) / spread) * (height - 2 * PAD);

  // The first session on or after the date, as a filing can land on a weekend.
  const at = eventDate ? bars.findIndex((bar) => bar.date >= eventDate) : -1;
  const dot = at === -1 ? bars.length - 1 : at;

  return (
    <svg
      className="sparkline"
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      {at !== -1 && <path className="event" d={`M${x(at)} 0V${height}`} />}
      <polyline points={closes.map((close, i) => `${x(i)},${y(close)}`).join(" ")} />
      <circle
        className={at === -1 ? undefined : "event"}
        cx={x(dot)}
        cy={y(closes[dot]!)}
        r={2}
      />
    </svg>
  );
}
