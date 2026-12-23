import { expect, test } from "vitest";
import { keyRows } from "./keyLines";

const row = (label: string, value: number | null = 1, unit = "USD") => ({
  label,
  unit,
  values: [value],
});

test("sales and profit are found under their usual names", () => {
  for (const label of ["Net sales", "Total net sales", "Revenue", "Revenues", "Net income"]) {
    expect(keyRows([row(label)]), label).toHaveLength(1);
  }
});

test("lines that only mention sales are not key lines", () => {
  const labels = ["Cost of sales", "Cost of revenue", "Sales, general and administrative"];
  expect(keyRows(labels.map((label) => row(label)))).toEqual([]);
});

test("a repeated label is a breakdown, so only the first counts", () => {
  const total = row("Net sales", 500);
  expect(keyRows([total, row("Net sales", 300), row("Net sales", 200)])).toEqual([total]);
});

test("diluted earnings count, but a diluted share count does not", () => {
  const earnings = row("Diluted", 4.9, "USDPerShares");
  expect(keyRows([row("Diluted", 9, "shares"), earnings])).toEqual([earnings]);
});

test("a figure the filing does not give is left out", () => {
  expect(keyRows([row("Net income", null)])).toEqual([]);
});
