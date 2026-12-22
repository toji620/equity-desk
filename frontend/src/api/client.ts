// These types mirror backend/equity_desk/models.py.

export const SYMBOLS = ["AAPL", "MSFT", "NVDA", "AMD", "GOOGL"] as const;
export type SupportedSymbol = (typeof SYMBOLS)[number];

export interface Bar {
  date: string;
  close: number;
}

export interface BarsResponse {
  symbol: SupportedSymbol;
  currency: "USD";
  source: string;
  basis: "split_adjusted";
  status: "demo";
  as_of: string;
  fetched_at: string;
  bars: Bar[];
}

export async function fetchBars(
  symbol: SupportedSymbol,
  signal: AbortSignal,
): Promise<BarsResponse> {
  const response = await fetch(`/api/v1/${symbol}/bars`, { signal });
  if (!response.ok) {
    throw new Error(`The API answered with status ${response.status}.`);
  }
  return (await response.json()) as BarsResponse;
}
