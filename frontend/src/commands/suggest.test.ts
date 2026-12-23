import { expect, test } from "vitest";
import { suggest } from "./suggest";

const texts = (text: string, recent: string[] = []) =>
  suggest(text, "AAPL", recent).map((item) => item.text);

test.each([
  ["nv", "NVDA GP 1Y"],
  ["nda", "NVDA GP 1Y"],
  ["nvfa", "NVDA FA"],
  ["microsoft filings", "MSFT FIL"],
  ["alphabet income", "GOOGL FA"],
  ["amd 3m", "AMD GP 3M"],
  ["wat", "WATCH"],
])("%s suggests %s first", (typed, first) => {
  expect(texts(typed)[0]).toBe(first);
});

test.each([
  ["aapl", "AAPL GP 1Y"],
  ["msft gp", "MSFT GP 1Y"],
  ["goog fa", "GOOGL FA"],
])("a complete command, %s, comes first as %s", (typed, first) => {
  expect(texts(typed)[0]).toBe(first);
});

test.each(["TSLA GP", "MSFT FA 3M", "WATCH AAPL", "meta", "zzz"])(
  "%s has no match, so Enter explains the problem",
  (typed) => {
    expect(texts(typed)).toEqual([]);
  },
);

test("with nothing typed, recent commands come first and appear once", () => {
  const items = texts("", ["MSFT FIL", "AAPL FA"]);
  expect(items.slice(0, 2)).toEqual(["MSFT FIL", "AAPL FA"]);
  expect(new Set(items).size).toBe(items.length);
});

test("an unknown saved command is ignored", () => {
  expect(texts("", ["TSLA GP"])).not.toContain("TSLA GP");
});
