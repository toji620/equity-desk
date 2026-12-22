import { expect, test } from "vitest";
import type { Filing } from "../api/client";
import { matchFilings } from "./matchFilings";

const filing = (filing_id: string, filing_date: string): Filing => ({
  filing_id,
  form: "8-K",
  filing_date,
  report_date: null,
  url: null,
});

const sessions = ["2026-04-29", "2026-04-30", "2026-05-01", "2026-05-04"];

test("two filings on one date share a session and stay separate", () => {
  const { matched } = matchFilings(
    [filing("b", "2026-04-30"), filing("a", "2026-04-30")],
    sessions,
  );
  expect(matched).toHaveLength(1);
  expect(matched[0]?.date).toBe("2026-04-30");
  expect(matched[0]?.filings.map((f) => f.filing_id)).toEqual(["b", "a"]);
});

test("a filing on a day with no bar is never moved to another day", () => {
  const saturday = filing("s", "2026-05-02");
  const { matched, unmatched } = matchFilings([saturday], sessions);
  expect(matched).toEqual([]);
  expect(unmatched).toEqual([saturday]);
});

test("matches come out in date order, as the chart needs", () => {
  const { matched } = matchFilings(
    [filing("new", "2026-05-04"), filing("old", "2026-04-29")],
    sessions,
  );
  expect(matched.map((m) => m.date)).toEqual(["2026-04-29", "2026-05-04"]);
});

test("nothing in gives nothing out", () => {
  expect(matchFilings([], sessions)).toEqual({ matched: [], unmatched: [] });
  expect(matchFilings([filing("a", "2026-04-30")], []).unmatched).toHaveLength(1);
});
