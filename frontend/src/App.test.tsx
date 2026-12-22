import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render, screen } from "@testing-library/react";
import { StrictMode } from "react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { createQueryClient } from "./api/queryClient";
import { App } from "./App";

const fetchMock = vi.fn<(url: string) => Promise<Response>>();

function barsResponse(symbol: string, close: number) {
  return Response.json({
    symbol,
    currency: "USD",
    source: "demo",
    basis: "split_adjusted",
    status: "demo",
    as_of: "2026-06-30",
    fetched_at: "2026-07-01T01:00:00Z",
    bars: [
      { date: "2026-06-29", close: 1 },
      { date: "2026-06-30", close },
    ],
  });
}

function renderApp() {
  render(
    <StrictMode>
      <QueryClientProvider client={createQueryClient()}>
        <App />
      </QueryClientProvider>
    </StrictMode>,
  );
}

beforeEach(() => {
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  cleanup();
  fetchMock.mockReset();
  vi.unstubAllGlobals();
});

test("shows closes newest first with their source, date and unit", async () => {
  fetchMock.mockResolvedValue(barsResponse("AAPL", 1210));
  renderApp();

  expect(await screen.findByText("Invented demo prices.")).toBeTruthy();
  expect(screen.getByText(/Latest session 2026-06-30/)).toBeTruthy();
  expect(screen.getByText("Source: demo")).toBeTruthy();
  const rows = screen.getAllByRole("row").map((row) => row.textContent);
  expect(rows).toEqual([
    "SessionClose (USD)",
    "2026-06-301,210.00",
    "2026-06-291.00",
  ]);
});

test("opening the app requests only the selected symbol, once", async () => {
  fetchMock.mockResolvedValue(barsResponse("AAPL", 210));
  renderApp();

  await screen.findByText("210.00");
  expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
    "/api/v1/AAPL/bars",
  ]);
});

test("a late AAPL response never appears under MSFT", async () => {
  let finishAapl: (response: Response) => void = () => {};
  fetchMock.mockImplementation((url) =>
    url.includes("AAPL")
      ? new Promise((resolve) => (finishAapl = resolve))
      : Promise.resolve(barsResponse("MSFT", 440)),
  );
  renderApp();

  await userEvent.click(screen.getByRole("button", { name: "MSFT" }));
  await screen.findByText("440.00");
  finishAapl(barsResponse("AAPL", 210));
  await new Promise((resolve) => setTimeout(resolve, 20));

  expect(screen.getByText("440.00")).toBeTruthy();
  expect(screen.queryByText("210.00")).toBeNull();

  // It was saved for AAPL, so going back needs no new request.
  await userEvent.click(screen.getByRole("button", { name: "AAPL" }));
  await screen.findByText("210.00");
  expect(fetchMock).toHaveBeenCalledTimes(2);
});

test("a failed request shows an error that can be retried", async () => {
  fetchMock.mockResolvedValueOnce(new Response(null, { status: 500 }));
  renderApp();

  const alert = await screen.findByRole("alert");
  expect(alert.textContent).toContain("status 500");
  expect(screen.queryByRole("table")).toBeNull();

  fetchMock.mockResolvedValueOnce(barsResponse("AAPL", 210));
  await userEvent.click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByText("210.00")).toBeTruthy();
});

test("a failed request is not repeated when the window regains focus", async () => {
  fetchMock.mockImplementation(async () => new Response(null, { status: 500 }));
  renderApp();
  await screen.findByRole("alert");

  document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
  await new Promise((resolve) => setTimeout(resolve, 20));

  expect(fetchMock).toHaveBeenCalledTimes(1);
});

test("the local API is still used when the laptop is offline", async () => {
  fetchMock.mockImplementation(async (url) =>
    url.includes("AAPL") ? barsResponse("AAPL", 210) : barsResponse("MSFT", 440),
  );
  renderApp();
  await screen.findByText("210.00");

  window.dispatchEvent(new Event("offline"));
  try {
    await userEvent.click(screen.getByRole("button", { name: "MSFT" }));
    expect(await screen.findByText("440.00")).toBeTruthy();
  } finally {
    window.dispatchEvent(new Event("online"));
  }
});
