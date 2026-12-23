const plain = new Intl.NumberFormat("en-US", {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const signedDollars = new Intl.NumberFormat("en-US", {
  style: "currency",
  currency: "USD",
  signDisplay: "exceptZero",
});
const signedPercent = new Intl.NumberFormat("en-US", {
  style: "percent",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
  signDisplay: "exceptZero",
});
const reported = new Intl.NumberFormat("en-US", { maximumFractionDigits: 6 });

export const formatPrice = (value: number) => plain.format(value);

export const formatPercent = (percent: number) =>
  signedPercent.format(percent / 100);

export const formatChange = (change: { amount: number; percent: number }) =>
  `${signedDollars.format(change.amount)} (${signedPercent.format(change.percent / 100)})`;

/** Figures from a filing are never rounded or scaled. */
export const formatReported = (value: number) => reported.format(value);

const UNITS: Record<string, string> = {
  USD: "USD",
  USDPerShares: "USD per share",
  shares: "shares",
};

export const formatUnit = (unit: string) => UNITS[unit] ?? unit;

/** "2026-07-01T01:00:00Z" becomes "2026-07-01 01:00 UTC". */
export const formatInstant = (iso: string) =>
  `${new Date(iso).toISOString().slice(0, 16).replace("T", " ")} UTC`;

const day = new Intl.DateTimeFormat("en-GB", {
  weekday: "short",
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/** "2026-06-30" becomes "Tue 30 Jun 2026". */
export const formatDay = (date: string) =>
  day.format(new Date(`${date}T00:00:00Z`)).replace(",", "");

export type Direction = "up" | "down" | "flat";

export const direction = (amount: number | undefined): Direction =>
  !amount ? "flat" : amount > 0 ? "up" : "down";
