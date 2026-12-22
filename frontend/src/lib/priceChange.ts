import type { Bar, Range } from "../api/client";

const MONTHS: Record<Range, number> = { "1M": 1, "3M": 3, "1Y": 12 };

export interface PriceWindow {
  bars: Bar[];
  first: Bar;
  last: Bar;
  /** The calendar date the range starts from, which may not be a session. */
  boundary: string;
  /** False when the data starts too late to cover the whole range. */
  complete: boolean;
  /** Null when either end has no usable price. */
  change: { amount: number; percent: number } | null;
}

/** Counts back from the latest close, not from today. */
export function selectWindow(all: Bar[], range: Range): PriceWindow | null {
  const last = all.at(-1);
  if (!last) return null;

  const boundary = monthsBefore(last.date, MONTHS[range]);
  // ISO dates sort the same way as text.
  const bars = all.filter((bar) => bar.date >= boundary);
  const first = bars[0] ?? last;

  return {
    bars,
    first,
    last,
    boundary,
    // An earlier or equal session proves nothing is missing at the start.
    complete: all.some((bar) => bar.date <= boundary),
    change:
      bars.length > 1 && isPrice(first.close) && isPrice(last.close)
        ? {
            amount: last.close - first.close,
            percent: (last.close / first.close - 1) * 100,
          }
        : null,
  };
}

/** Clamps to the end of the month, so 31 May minus three is 28 February. */
export function monthsBefore(date: string, months: number): string {
  const [year = 0, month = 1, day = 1] = date.split("-").map(Number);
  // Day 0 of a month is the last day of the month before it.
  const lastDay = new Date(Date.UTC(year, month - months, 0)).getUTCDate();
  const result = new Date(
    Date.UTC(year, month - 1 - months, Math.min(day, lastDay)),
  );
  return result.toISOString().slice(0, 10);
}

function isPrice(close: number): boolean {
  return Number.isFinite(close) && close > 0;
}
