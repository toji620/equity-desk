// These types mirror backend/equity_desk/models.py.

export const SYMBOLS = ["AAPL", "MSFT", "NVDA", "AMD", "GOOGL"] as const;
export type SupportedSymbol = (typeof SYMBOLS)[number];

export const NAMES: Record<SupportedSymbol, string> = {
  AAPL: "Apple Inc.",
  MSFT: "Microsoft Corporation",
  NVDA: "NVIDIA Corporation",
  AMD: "Advanced Micro Devices, Inc.",
  GOOGL: "Alphabet Inc. Class A",
};

export const RANGES = ["1M", "3M", "1Y"] as const;
export type Range = (typeof RANGES)[number];

export type View = "price" | "filings" | "financials";

export interface Problem {
  code: string;
  message: string;
  retry_after: number | null;
}

export const FORMS = ["10-K", "10-Q", "8-K"] as const;
export type Form = (typeof FORMS)[number];

export const FORM_NAMES: Record<Form, string> = {
  "10-K": "Annual report",
  "10-Q": "Quarterly report",
  "8-K": "Current report",
};

interface Sourced {
  symbol: SupportedSymbol;
  source: string;
  fetched_at: string;
  status: Status;
  problem: Problem | null;
}

export type Status = "demo" | "fresh" | "stale";

export interface Bar {
  date: string;
  close: number;
}

export interface BarsResponse extends Sourced {
  currency: "USD";
  basis: "split_adjusted";
  as_of: string;
  bars: Bar[];
}

export interface Filing {
  filing_id: string;
  form: Form;
  filing_date: string;
  report_date: string | null;
  url: string | null;
}

export interface FilingsResponse extends Sourced {
  searched_from: string;
  searched_to: string;
  filings: Filing[];
}

export interface IncomeResponse {
  symbol: SupportedSymbol;
  status: Status;
  filing: Filing;
  statement: {
    source: string;
    fetched_at: string;
    periods: { start: string; end: string }[];
    rows: { label: string; unit: string | null; values: (number | null)[] }[];
  } | null;
  problem: Problem | null;
}

export interface WatchlistResponse {
  items: {
    symbol: SupportedSymbol;
    saved_price: {
      date: string;
      close: number;
      currency: "USD";
      source: string;
    } | null;
    /** Up to 30 saved sessions, oldest first. */
    recent: Bar[];
  }[];
}

export interface HealthResponse {
  status: "ok";
  mode: "demo" | "live";
}

const TIMEOUT_MS = 10_000;

export class ApiError extends Error {
  constructor(readonly problem: Problem) {
    super(problem.message);
  }
}

export async function request<T>(path: string, method = "GET"): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`/api/v1${path}`, {
      method,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (error) {
    const timedOut = error instanceof Error && error.name === "TimeoutError";
    throw failure(
      timedOut
        ? "This is taking more than ten seconds. It may be ready if you retry."
        : "The Equity Desk API is not running.",
    );
  }
  if (response.ok) return (await response.json()) as T;

  const body: unknown = await response.json().catch(() => null);
  throw isProblem(body)
    ? new ApiError(body)
    : failure(`The API answered with status ${response.status}. Is it running?`);
}

function failure(message: string): ApiError {
  return new ApiError({ code: "unavailable", message, retry_after: null });
}

function isProblem(body: unknown): body is Problem {
  return typeof body === "object" && body !== null && "message" in body;
}
