import { QueryClientProvider } from "@tanstack/react-query";
import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { StrictMode } from "react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import type { Problem } from "./api/client";
import { createQueryClient } from "./api/queryClient";
import { App } from "./App";

// jsdom has no canvas. The browser tests in e2e/ cover the real chart.
vi.mock("./components/Chart", () => ({
  Chart: ({ label }: { label: string }) => <div role="img" aria-label={label} />,
}));

type Reply = () => Response | Promise<Response>;
let replies: Record<string, Reply>;
let requests: string[];

const stamp = {
  source: "demo",
  fetched_at: "2026-07-01T01:00:00Z",
  status: "demo",
  problem: null as Problem | null,
};

// All figures are synthetic.
const barsBody = (symbol: string, last: number, changes = {}) => ({
  ...stamp,
  symbol,
  currency: "USD",
  basis: "split_adjusted",
  as_of: "2026-06-30",
  bars: [
    { date: "2025-06-27", close: 100 },
    { date: "2025-06-30", close: 105 },
    { date: "2026-03-30", close: 200 },
    { date: "2026-04-30", close: 205 },
    { date: "2026-06-30", close: last },
  ],
  ...changes,
});

const filing = (id: string, form: string, date: string, url: string | null) => ({
  filing_id: id,
  form,
  filing_date: date,
  report_date: null,
  url,
});

const filingsBody = (symbol: string) => ({
  ...stamp,
  symbol,
  searched_from: "2024-12-27",
  searched_to: "2026-06-30",
  filings: [
    filing("s", "8-K", "2026-06-13", null),
    filing("b", "8-K", "2026-04-30", "https://www.sec.gov/b"),
    filing("a", "10-Q", "2026-04-30", "https://sec.gov.evil.test/a"),
    filing("old", "10-K", "2025-06-27", null),
  ],
});

const watchlistBody = {
  items: ["AAPL", "MSFT", "NVDA", "AMD", "GOOGL"].map((symbol) => ({
    symbol,
    saved_price: null,
    recent: [],
  })),
};

const json =
  (body: unknown, status = 200): Reply =>
  () =>
    Response.json(body, { status });

beforeEach(() => {
  localStorage.clear();
  window.history.replaceState(null, "", "/");
  requests = [];
  replies = {
    "/health": json({ status: "ok", mode: "demo" }),
    "/watchlist": json(watchlistBody),
    "/AAPL/bars": json(barsBody("AAPL", 210)),
    "/MSFT/bars": json(barsBody("MSFT", 440)),
    "/AAPL/filings": json(filingsBody("AAPL")),
    "/MSFT/filings": json(filingsBody("MSFT")),
  };
  vi.stubGlobal("fetch", async (url: string, init?: RequestInit) => {
    const path = url.replace("/api/v1", "");
    const method = init?.method ?? "GET";
    requests.push(method === "GET" ? path : `${method} ${path}`);
    const reply = replies[path];
    if (!reply) throw new Error(`Unexpected request: ${path}`);
    return reply();
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

function open(url = "/") {
  window.history.replaceState(null, "", url);
  render(
    <StrictMode>
      <QueryClientProvider client={createQueryClient()}>
        <App />
      </QueryClientProvider>
    </StrictMode>,
  );
}

const command = (text: string) =>
  userEvent.type(screen.getByLabelText("Command"), `${text}{Enter}`);

/** The unit is a smaller element inside the price. */
const price = (text: string) => (_: string, element: Element | null) =>
  element?.tagName === "STRONG" && element.textContent === text;

const pause = () => act(() => new Promise((done) => setTimeout(done, 20)));

const address = () => window.location.pathname + window.location.search;

test("a command and the matching clicks open the same view", async () => {
  open();
  await command(" msft gp ");
  await screen.findByText(price("440.00 USD"));
  const typed = address();
  expect(typed).toBe("/s/MSFT/price?range=1y");

  cleanup();
  open("/s/AAPL/price?range=1y");
  await userEvent.click(await screen.findByRole("button", { name: /^MSFT/ }));
  await userEvent.click(screen.getByRole("button", { name: "1Y" }));
  expect(address()).toBe(typed);
});

test("a range changes the figures without another price request", async () => {
  open();
  await command("AAPL GP 3M");
  expect(await screen.findByText("+$10.00 (+5.00%)")).toBeTruthy();
  expect(screen.getByText("2026-03-30 to 2026-06-30")).toBeTruthy();
  await userEvent.click(screen.getByRole("button", { name: "1Y" }));
  expect(screen.getByText("+$105.00 (+100.00%)")).toBeTruthy();
  expect(screen.getByText("2025-06-30 to 2026-06-30")).toBeTruthy();
  expect(requests.filter((path) => path.endsWith("/bars"))).toEqual([
    "/AAPL/bars",
  ]);
});

test("prices show their source, date, unit and that they are invented", async () => {
  open();
  const line = await screen.findByText(/Daily closes in USD/);
  expect(line.textContent).toContain("Invented for the demo.");
  expect(line.textContent).toContain("Latest session 2026-06-30");
  expect(line.textContent).toContain("Source: demo data");
});

test("a bad command keeps the screen and lists the choices", async () => {
  open("/s/MSFT/price?range=3m");
  await screen.findByText(price("440.00 USD"));
  await command("TSLA GP");
  expect(screen.getByText(/AAPL, MSFT, NVDA, AMD, GOOGL/)).toBeTruthy();
  expect(screen.getByRole("heading", { name: "MSFT" })).toBeTruthy();
  expect(address()).toBe("/s/MSFT/price?range=3m");
});

test("changing company keeps the range, and Back returns", async () => {
  open("/s/AAPL/price?range=3m");
  await userEvent.click(await screen.findByRole("button", { name: /^MSFT/ }));
  expect(address()).toBe("/s/MSFT/price?range=3m");
  window.history.back();
  expect(await screen.findByRole("heading", { name: "AAPL" })).toBeTruthy();
});

test("a late AAPL answer never appears under MSFT", async () => {
  let finishAapl: (response: Response) => void = () => {};
  replies["/AAPL/bars"] = () =>
    new Promise((resolve) => (finishAapl = resolve));
  open();
  await userEvent.click(await screen.findByRole("button", { name: /^MSFT/ }));
  await screen.findByText(price("440.00 USD"));
  finishAapl(Response.json(barsBody("AAPL", 210)));
  await pause();
  expect(screen.getByText(price("440.00 USD"))).toBeTruthy();
  expect(screen.queryByText(price("210.00 USD"))).toBeNull();

  // It was saved for AAPL, so going back needs no new request.
  await userEvent.click(screen.getByRole("button", { name: /^AAPL/ }));
  await screen.findByText(price("210.00 USD"));
  expect(requests.filter((path) => path === "/AAPL/bars")).toHaveLength(1);
});

test("opening the app loads one company, not the whole watchlist", async () => {
  open();
  await screen.findByText(price("210.00 USD"));
  expect(requests.filter((path) => path.endsWith("/bars"))).toEqual([
    "/AAPL/bars",
  ]);
  expect(
    screen.getByRole("button", { name: "NVDA, no saved price" }).textContent,
  ).toContain("-");
});

test("both filings on one date open from the chart's date list", async () => {
  open();
  await userEvent.click(
    await screen.findByRole("button", { name: "2026-04-30 8-K, 10-Q" }),
  );
  const link = screen.getByRole("link", { name: /Open 8-K on sec.gov/ });
  expect(link.getAttribute("href")).toBe("https://www.sec.gov/b");
  // The second link has a lookalike hostname.
  expect(screen.getByText("Link withheld: not on sec.gov")).toBeTruthy();
});

test("a filing with no session stays in the list with its own date", async () => {
  open("/s/AAPL/filings");
  const rows = await screen.findAllByRole("row");
  expect(rows).toHaveLength(4);
  expect(within(rows[1]!).getByText("2026-06-13")).toBeTruthy();
});

test("a filings outage leaves prices usable", async () => {
  replies["/AAPL/filings"] = json(
    { code: "unavailable", message: "The SEC request failed.", retry_after: null },
    502,
  );
  open();
  expect(await screen.findByText(price("210.00 USD"))).toBeTruthy();
  expect(await screen.findByText(/SEC request failed/)).toBeTruthy();
});

test("old prices are labelled with their date and the reason", async () => {
  replies["/AAPL/bars"] = json(
    barsBody("AAPL", 210, {
      status: "stale",
      source: "massive",
      problem: { code: "unavailable", message: "Down.", retry_after: null },
    }),
  );
  open();
  expect((await screen.findByText(/Down\./)).textContent).toBe(
    "Showing saved prices to 2026-06-30. Down.",
  );
  expect(screen.getByText("Out of date.")).toBeTruthy();
  expect(screen.getByText(price("210.00 USD"))).toBeTruthy();
});

test("a used-up quota counts down before a retry is allowed", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  replies["/AAPL/bars"] = json(
    { code: "quota", message: "Five requests a minute.", retry_after: 30 },
    429,
  );
  open();
  const retry = await screen.findByRole<HTMLButtonElement>("button", {
    name: /Retry in (29|30) s/,
  });
  expect(retry.disabled).toBe(true);
  await act(() => vi.advanceTimersByTimeAsync(31_000));
  replies["/AAPL/bars"] = json(barsBody("AAPL", 210));
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  await user.click(screen.getByRole("button", { name: "Retry" }));
  expect(await screen.findByText(price("210.00 USD"))).toBeTruthy();
});

test("a failed request is not repeated when the window regains focus", async () => {
  replies["/AAPL/bars"] = () => new Response(null, { status: 500 });
  open();
  await screen.findByText(/status 500/);
  document.dispatchEvent(new Event("visibilitychange", { bubbles: true }));
  await pause();
  expect(requests.filter((path) => path === "/AAPL/bars")).toHaveLength(1);
});

test("the local API is still used when the laptop is offline", async () => {
  open();
  await screen.findByText(price("210.00 USD"));
  window.dispatchEvent(new Event("offline"));
  try {
    await command("MSFT");
    expect(await screen.findByText(price("440.00 USD"))).toBeTruthy();
  } finally {
    window.dispatchEvent(new Event("online"));
  }
});

test("unmatched figures are replaced by a link to the report", async () => {
  replies["/AAPL/income"] = json({
    symbol: "AAPL",
    status: "fresh",
    filing: filing("k", "10-K", "2026-02-05", "https://www.sec.gov/k"),
    statement: null,
    problem: { code: "unmatched", message: "Read the document.", retry_after: null },
  });
  open();
  await command("AAPL FA");
  expect(await screen.findByText(/The figures are not shown/)).toBeTruthy();
  expect(screen.getByRole("link", { name: /Open 10-K/ })).toBeTruthy();
  expect(within(screen.getByRole("main")).queryByRole("table")).toBeNull();
});

test("removing a symbol updates the sidebar", async () => {
  replies["/watchlist/AMD"] = json({
    items: watchlistBody.items.filter((item) => item.symbol !== "AMD"),
  });
  open();
  await command("WATCH");
  expect(address()).toBe("/watch");
  await userEvent.click(await screen.findByRole("button", { name: "Remove AMD" }));
  expect(await screen.findByRole("button", { name: "Add AMD" })).toBeTruthy();
  expect(requests).toContain("DELETE /watchlist/AMD");
  const sidebar = screen.getByRole("navigation", { name: "Watchlist" });
  expect(within(sidebar).queryByText("AMD")).toBeNull();
});

test("slash focuses the command bar and Escape leaves it", async () => {
  open();
  const input = screen.getByLabelText<HTMLInputElement>("Command");
  await userEvent.keyboard("/");
  expect(document.activeElement).toBe(input);
  await userEvent.keyboard("/AAPL");
  expect(input.value).toBe("AAPL");
  await userEvent.keyboard("{Escape}");
  expect(document.activeElement).not.toBe(input);
  expect(input.value).toBe("");
});

test("asking again for the open company refreshes data that has aged", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  open();
  await screen.findByText(price("210.00 USD"));
  const count = () => requests.filter((path) => path === "/AAPL/bars").length;
  await user.type(screen.getByLabelText("Command"), "AAPL{Enter}");
  expect(count()).toBe(1);

  await act(() => vi.advanceTimersByTimeAsync(24 * 60 * 60 * 1000));
  expect(count()).toBe(1);
  replies["/AAPL/bars"] = json(barsBody("AAPL", 220));
  await user.type(screen.getByLabelText("Command"), "AAPL{Enter}");
  expect(await screen.findByText(price("220.00 USD"))).toBeTruthy();
});

test("live prices stop saying up to date when a refresh fails", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
  replies["/AAPL/bars"] = json(barsBody("AAPL", 210, { status: "fresh" }));
  open();
  expect(await screen.findByText("Up to date.")).toBeTruthy();
  await act(() => vi.advanceTimersByTimeAsync(10 * 60 * 1000));
  replies["/AAPL/bars"] = () => new Response(null, { status: 500 });
  await user.type(screen.getByLabelText("Command"), "AAPL{Enter}");
  expect(await screen.findByText("Out of date.")).toBeTruthy();
  expect(screen.queryByText("Up to date.")).toBeNull();
});

test("the status bar recovers when the API comes back", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  replies["/health"] = () => new Response(null, { status: 500 });
  open();
  const bar = screen.getByRole("contentinfo");
  await within(bar).findByText(/status 500/);
  replies["/health"] = json({ status: "ok", mode: "live" });
  await act(() => vi.advanceTimersByTimeAsync(5_100));
  expect(await within(bar).findByText("Live mode")).toBeTruthy();
});

test("a slow older read does not bring a removed symbol back", async () => {
  open("/s/AAPL/price");
  await screen.findByText(price("210.00 USD"));
  await command("WATCH");
  await screen.findByRole("button", { name: "Remove AMD" });
  let finishRead: (response: Response) => void = () => {};
  replies["/watchlist"] = () => new Promise((resolve) => (finishRead = resolve));
  replies["/watchlist/AMD"] = json({
    items: watchlistBody.items.filter((item) => item.symbol !== "AMD"),
  });
  // Loading a company reads the watchlist again.
  await command("MSFT");
  await screen.findByText(price("440.00 USD"));
  await command("WATCH");
  await userEvent.click(await screen.findByRole("button", { name: "Remove AMD" }));
  await screen.findByRole("button", { name: "Add AMD" });
  finishRead(Response.json(watchlistBody));
  await pause();
  expect(screen.getByRole("button", { name: "Add AMD" })).toBeTruthy();
});

test("the palette suggests as you type, and Enter runs the marked one", async () => {
  open();
  await screen.findByText(price("210.00 USD"));
  await userEvent.keyboard("{Control>}k{/Control}");
  const input = screen.getByLabelText("Command");
  expect(document.activeElement).toBe(input);
  await userEvent.keyboard("ms");
  const [first, second] = screen.getAllByRole("option");
  expect(first!.textContent).toContain("MSFT GP 1Y");
  expect(first!.getAttribute("aria-selected")).toBe("true");
  await userEvent.keyboard("{ArrowDown}");
  expect(input.getAttribute("aria-activedescendant")).toBe(second!.id);
  await userEvent.keyboard("{Enter}");
  expect(address()).toBe("/s/MSFT/price?range=3m");
  expect(document.activeElement).not.toBe(input);

  await userEvent.keyboard("/");
  expect(screen.getAllByRole("option")[0]!.textContent).toContain("MSFT GP 3M");
});

test("Tab completes the marked command without running it", async () => {
  open();
  await userEvent.type(screen.getByLabelText("Command"), "ms");
  await userEvent.keyboard("{Tab}");
  expect(screen.getByLabelText<HTMLInputElement>("Command").value).toBe("MSFT GP 1Y");
  expect(address()).toBe("/");
});

test("pointing at a filing previews it, and a click pins it", async () => {
  open();
  const inspector = screen.getByRole("complementary");
  const lane = await screen.findByRole("button", { name: "2026-04-30 8-K, 10-Q" });
  expect(await within(inspector).findByText("Filed on 2026-06-13")).toBeTruthy();

  await userEvent.hover(lane);
  expect(within(inspector).getByText("Filed on 2026-04-30")).toBeTruthy();
  // The session before, 200, to the filing day, 205.
  expect(within(inspector).getAllByText("+2.50%")).toBeTruthy();
  await userEvent.unhover(lane);
  expect(within(inspector).getByText("Filed on 2026-06-13")).toBeTruthy();

  await userEvent.click(lane);
  await userEvent.unhover(lane);
  expect(within(inspector).getByText("Filed on 2026-04-30")).toBeTruthy();
  await userEvent.click(await screen.findByRole("button", { name: /^MSFT/ }));
  expect(await within(inspector).findByText("Filed on 2026-06-13")).toBeTruthy();
});

test("the inspector asks for annual figures only when told to", async () => {
  replies["/AAPL/income"] = json({
    symbol: "AAPL",
    status: "demo",
    filing: filing("k", "10-K", "2026-02-05", null),
    statement: {
      source: "demo",
      fetched_at: stamp.fetched_at,
      periods: [{ start: "2025-01-01", end: "2025-12-31" }],
      rows: [
        { label: "Net sales", unit: "USD", values: [500] },
        { label: "Net income", unit: "USD", values: [null] },
      ],
    },
    problem: null,
  });
  open();
  await screen.findByText(price("210.00 USD"));
  expect(requests).not.toContain("/AAPL/income");
  await userEvent.click(screen.getByRole("button", { name: "Load annual figures" }));
  expect(await screen.findByText("500")).toBeTruthy();
  // A figure the filing does not give is left out, not shown as zero.
  expect(screen.queryByText("Net income")).toBeNull();
});

test("single keys change the view but not while typing", async () => {
  open();
  await screen.findByText(price("210.00 USD"));
  await userEvent.keyboard("2");
  expect(address()).toBe("/s/AAPL/price?range=3m");
  await userEvent.keyboard("j");
  expect(address()).toBe("/s/MSFT/price?range=3m");
  await userEvent.type(screen.getByLabelText("Command"), "f");
  expect(address()).toBe("/s/MSFT/price?range=3m");
});

test("the watchlist shows saved closes and the last session's change", async () => {
  replies["/watchlist"] = json({
    items: [
      {
        symbol: "NVDA",
        saved_price: { date: "2026-06-30", close: 150, currency: "USD", source: "demo" },
        recent: [
          { date: "2026-06-29", close: 200 },
          { date: "2026-06-30", close: 150 },
        ],
      },
    ],
  });
  open();
  expect(
    await screen.findByRole("button", {
      name: "NVDA, saved close 150.00 USD on 2026-06-30, -25.00% on the session before",
    }),
  ).toBeTruthy();
});

test("reported figures stay exact, with their unit", async () => {
  replies["/AAPL/income"] = json({
    symbol: "AAPL",
    status: "demo",
    filing: filing("k", "10-K", "2026-02-05", null),
    statement: {
      source: "demo",
      fetched_at: stamp.fetched_at,
      periods: [{ start: "2025-01-01", end: "2025-12-31" }],
      rows: [
        { label: "Net sales", unit: "USD", values: [1_234_000_000] },
        { label: "Diluted", unit: "USDPerShares", values: [4.9] },
        { label: "Basic", unit: "USDPerShares", values: [4.935] },
      ],
    },
    problem: null,
  });
  open("/s/AAPL/financials");
  expect(await screen.findByRole("row", { name: "Net sales USD 1,234,000,000" })).toBeTruthy();
  expect(screen.getByRole("row", { name: "Diluted USD per share 4.90" })).toBeTruthy();
  expect(screen.getByRole("row", { name: "Basic USD per share 4.935" })).toBeTruthy();
});
