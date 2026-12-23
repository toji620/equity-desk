import { expect, test } from "vitest";
import { aroundDate } from "./aroundDate";

const bars = [
  { date: "2026-04-30", close: 100 },
  { date: "2026-05-01", close: 110 },
  { date: "2026-05-04", close: 121 },
];

test("a session has the closes on either side", () => {
  const found = aroundDate(bars, "2026-05-01")!;
  expect([found.before, found.on, found.after]).toEqual(bars);
});

test("a weekend has no close of its own", () => {
  const found = aroundDate(bars, "2026-05-02")!;
  expect([found.before, found.on, found.after]).toEqual([bars[1], null, bars[2]]);
});

test("the first and last sessions have one side missing", () => {
  expect(aroundDate(bars, "2026-04-30")?.before).toBeNull();
  expect(aroundDate(bars, "2026-05-04")?.after).toBeNull();
});

test("a date outside the prices has nothing to show", () => {
  expect(aroundDate(bars, "2026-04-29")).toBeNull();
  expect(aroundDate(bars, "2026-05-05")).toBeNull();
  expect(aroundDate([], "2026-05-01")).toBeNull();
});
