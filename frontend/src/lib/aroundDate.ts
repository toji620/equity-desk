import type { Bar } from "../api/client";
import { priceChange } from "./priceChange";

export interface AroundDate {
  before: Bar | null;
  /** Null when the date was not a session. */
  on: Bar | null;
  after: Bar | null;
  latest: Bar;
  /** The sessions either side, for a small chart. */
  nearby: Bar[];
}

const EACH_SIDE = 15;

/** The closes around a date, or null when the prices do not reach it. */
export function aroundDate(bars: Bar[], date: string): AroundDate | null {
  const latest = bars.at(-1);
  const next = bars.findIndex((bar) => bar.date >= date);
  if (!latest || next === -1 || (next === 0 && bars[0]!.date !== date)) return null;

  const on = bars[next]!.date === date ? bars[next]! : null;
  return {
    before: bars[next - 1] ?? null,
    on,
    after: (on ? bars[next + 1] : bars[next]) ?? null,
    latest,
    nearby: bars.slice(Math.max(0, next - EACH_SIDE), next + EACH_SIDE + 1),
  };
}

/** From the last close before a filing to the first close after its day. */
export function moveAcross(bars: Bar[], date: string) {
  const { before, after } = aroundDate(bars, date) ?? {};
  const change = before && after && priceChange(before, after);
  return change ? { before, after, percent: change.percent } : null;
}
