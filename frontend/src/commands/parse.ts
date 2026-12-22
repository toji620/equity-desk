import {
  SYMBOLS,
  type Range,
  type SupportedSymbol,
  type View,
} from "../api/client";

export type Command =
  | { kind: "watch" }
  | { kind: "symbol"; symbol: SupportedSymbol; view: "price"; range: Range }
  | {
      kind: "symbol";
      symbol: SupportedSymbol;
      view: Exclude<View, "price">;
    };

export type ParseResult =
  | { ok: true; command: Command }
  | { ok: false; message: string };

// A Map, unlike an object, has no inherited keys such as "constructor".
const VIEWS = new Map<string, View>([
  ["GP", "price"],
  ["FIL", "filings"],
  ["FA", "financials"],
]);
const RANGES = new Map<string, Range>([
  ["1M", "1M"],
  ["3M", "3M"],
  ["1Y", "1Y"],
]);

/** SYMBOL [GP|FA|FIL] [1M|3M|1Y], or WATCH. A range is valid only with GP. */
export function parseCommand(text: string): ParseResult {
  const words = text.trim().toUpperCase().split(/\s+/);
  const [first = "", viewWord, rangeWord, ...extra] = words;

  if (first === "") return fail("Type a command, such as AAPL GP 3M.");
  if (first === "WATCH") {
    return words.length === 1
      ? { ok: true, command: { kind: "watch" } }
      : fail("WATCH is used on its own.");
  }

  const symbol = SYMBOLS.find((known) => known === first);
  if (!symbol) {
    return fail(`${first} is not supported. Choose ${SYMBOLS.join(", ")}.`);
  }
  if (extra.length > 0) return fail("Too many words. Try AAPL GP 3M.");

  const view = viewWord === undefined ? "price" : VIEWS.get(viewWord);
  if (!view) return fail(`${viewWord} is not a view. Choose GP, FA or FIL.`);

  if (view !== "price") {
    return rangeWord === undefined
      ? { ok: true, command: { kind: "symbol", symbol, view } }
      : fail(`A range works only with GP, not ${viewWord}.`);
  }

  const range = rangeWord === undefined ? "1Y" : RANGES.get(rangeWord);
  if (!range) return fail(`${rangeWord} is not a range. Choose 1M, 3M or 1Y.`);
  return { ok: true, command: { kind: "symbol", symbol, view, range } };
}

function fail(message: string): ParseResult {
  return { ok: false, message };
}
