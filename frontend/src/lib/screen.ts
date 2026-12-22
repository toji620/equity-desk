import {
  RANGES,
  SYMBOLS,
  type Range,
  type SupportedSymbol,
  type View,
} from "../api/client";
import type { Command } from "../commands/parse";

export interface Screen {
  /** The watchlist editor covers the company, which stays selected behind it. */
  watch: boolean;
  symbol: SupportedSymbol;
  view: View;
  range: Range;
}

export const VIEWS: readonly View[] = ["price", "filings", "financials"];

const START: Screen = {
  watch: false,
  symbol: "AAPL",
  view: "price",
  range: "1Y",
};

export function toUrl(screen: Screen): string {
  return screen.watch
    ? "/watch"
    : `/s/${screen.symbol}/${screen.view}?range=${screen.range.toLowerCase()}`;
}

/** Anything missing or unknown in the address falls back to the start screen. */
export function fromUrl(url: { pathname: string; search: string }): Screen {
  if (url.pathname === "/watch") return { ...START, watch: true };
  const [, prefix, symbolPart, viewPart] = url.pathname.split("/");
  const symbol = SYMBOLS.find((known) => known === symbolPart?.toUpperCase());
  if (prefix !== "s" || !symbol) return START;
  const range = new URLSearchParams(url.search).get("range")?.toUpperCase();
  return {
    watch: false,
    symbol,
    view: VIEWS.find((known) => known === viewPart) ?? START.view,
    range: RANGES.find((known) => known === range) ?? START.range,
  };
}

/** FIL and FA say nothing about the range, so the current one is kept. */
export function applyCommand(screen: Screen, command: Command): Screen {
  return command.kind === "watch"
    ? { ...screen, watch: true }
    : { ...screen, ...pick(command), watch: false };
}

function pick(command: Extract<Command, { kind: "symbol" }>) {
  const { symbol, view } = command;
  return view === "price"
    ? { symbol, view, range: command.range }
    : { symbol, view };
}
