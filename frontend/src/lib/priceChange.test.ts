import { describe, expect, test } from "vitest";
import type { Bar } from "../api/client";
import { monthsBefore, selectWindow } from "./priceChange";

// All prices here are synthetic.
const bars = (...pairs: [string, number][]): Bar[] =>
  pairs.map(([date, close]) => ({ date, close }));

describe("monthsBefore", () => {
  test.each([
    ["2026-06-30", 3, "2026-03-30"],
    ["2026-05-31", 3, "2026-02-28"],
    ["2028-05-31", 3, "2028-02-29"],
    ["2028-02-29", 12, "2027-02-28"],
    ["2026-01-31", 1, "2025-12-31"],
    ["2026-03-31", 1, "2026-02-28"],
  ])("%s minus %i months is %s", (date, months, expected) => {
    expect(monthsBefore(date, months)).toBe(expected);
  });
});

describe("selectWindow", () => {
  test("$200 to $210 is +$10 and +5%", () => {
    const window = selectWindow(
      bars(["2026-03-27", 150], ["2026-03-30", 200], ["2026-06-30", 210]),
      "3M",
    );
    expect(window?.first.date).toBe("2026-03-30");
    expect(window?.last.date).toBe("2026-06-30");
    expect(window?.change?.amount).toBeCloseTo(10);
    expect(window?.change?.percent).toBeCloseTo(5);
    expect(window?.complete).toBe(true);
  });

  test("a boundary on a weekend starts at the next session", () => {
    const window = selectWindow(
      bars(
        ["2026-05-22", 90],
        ["2026-05-26", 100],
        ["2026-06-24", 110],
      ),
      "1M",
    );
    // 24 May 2026 is a Sunday and 25 May is a holiday.
    expect(window?.boundary).toBe("2026-05-24");
    expect(window?.first.date).toBe("2026-05-26");
    expect(window?.change?.percent).toBeCloseTo(10);
    expect(window?.bars).toHaveLength(2);
  });

  test("a different range gives a different change", () => {
    const series = bars(
      ["2025-06-30", 100],
      ["2026-05-29", 180],
      ["2026-06-01", 200],
      ["2026-06-30", 210],
    );
    expect(selectWindow(series, "1Y")?.change?.percent).toBeCloseTo(110);
    expect(selectWindow(series, "1M")?.change?.percent).toBeCloseTo(5);
  });

  test("data that starts after the boundary is marked incomplete", () => {
    const window = selectWindow(
      bars(["2026-05-01", 100], ["2026-06-30", 110]),
      "1Y",
    );
    expect(window?.complete).toBe(false);
    expect(window?.first.date).toBe("2026-05-01");
  });

  test.each([0, -5, Number.NaN, Number.POSITIVE_INFINITY, null])(
    "a starting price of %s gives no change instead of a wrong one",
    (close) => {
      const window = selectWindow(
        bars(
          ["2026-03-30", close as number],
          ["2026-03-31", 200],
          ["2026-06-30", 210],
        ),
        "3M",
      );
      expect(window?.first.date).toBe("2026-03-30");
      expect(window?.change).toBeNull();
    },
  );

  test("one session is not enough for a change", () => {
    expect(selectWindow(bars(["2026-06-30", 210]), "1M")?.change).toBeNull();
  });

  test("no sessions gives no window", () => {
    expect(selectWindow([], "1M")).toBeNull();
  });
});
