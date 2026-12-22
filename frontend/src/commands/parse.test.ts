import { describe, expect, test } from "vitest";
import { parseCommand } from "./parse";

const price = (symbol: string, range: string) => ({
  ok: true,
  command: { kind: "symbol", symbol, view: "price", range },
});

describe("parseCommand", () => {
  test.each([
    ["AAPL GP 3M", price("AAPL", "3M")],
    ["AAPL GP 1M", price("AAPL", "1M")],
    ["MSFT GP", price("MSFT", "1Y")],
    ["MSFT", price("MSFT", "1Y")],
    ["  msft   gp ", price("MSFT", "1Y")],
    ["googl\tgp 1y", price("GOOGL", "1Y")],
  ])("%j opens the price view", (text, expected) => {
    expect(parseCommand(text)).toEqual(expected);
  });

  test("FIL and FA open their views without choosing a range", () => {
    expect(parseCommand("aapl fil")).toEqual({
      ok: true,
      command: { kind: "symbol", symbol: "AAPL", view: "filings" },
    });
    expect(parseCommand("NVDA FA")).toEqual({
      ok: true,
      command: { kind: "symbol", symbol: "NVDA", view: "financials" },
    });
  });

  test("WATCH is a word of its own, not a ticker", () => {
    expect(parseCommand(" watch ")).toEqual({
      ok: true,
      command: { kind: "watch" },
    });
    expect(parseCommand("WATCH GP").ok).toBe(false);
  });

  test.each([
    "",
    "   ",
    "GP",
    "GP AAPL",
    "AAPL 3M",
    "AAPL GP 5Y",
    "AAPL GP 3M 1Y",
    "AAPL FIL 3M",
    "AAPL FA 1Y",
    "AAPL DCF",
    "AAPL MSFT",
    "AAPLGP",
  ])("%j is an error", (text) => {
    expect(parseCommand(text).ok).toBe(false);
  });

  test("an unknown ticker lists the supported ones", () => {
    const result = parseCommand("TSLA GP");
    expect(result.ok).toBe(false);
    expect(!result.ok && result.message).toContain(
      "AAPL, MSFT, NVDA, AMD, GOOGL",
    );
  });

  test("names on the object prototype are not commands", () => {
    expect(parseCommand("AAPL constructor").ok).toBe(false);
    expect(parseCommand("AAPL toString").ok).toBe(false);
  });
});
