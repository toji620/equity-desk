import { expect, test } from "vitest";
import { isKeyLine } from "./keyLines";

const usd = (label: string) => isKeyLine({ label, unit: "USD" });

test("sales and profit stand out under any of their usual names", () => {
  for (const label of ["Net sales", "Total net sales", "Revenue", "Revenues", "Net income"]) {
    expect(usd(label), label).toBe(true);
  }
});

test("lines that only mention sales do not", () => {
  for (const label of ["Cost of sales", "Cost of revenue", "Sales, general and administrative"]) {
    expect(usd(label), label).toBe(false);
  }
});

test("diluted earnings count, but a diluted share count does not", () => {
  expect(isKeyLine({ label: "Diluted", unit: "USDPerShares" })).toBe(true);
  expect(isKeyLine({ label: "Diluted", unit: "shares" })).toBe(false);
});
