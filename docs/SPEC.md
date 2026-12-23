# A personal equity research terminal

## Amendments

These override the rest of this document wherever the two disagree.

**Scope.** Only V1 is in scope: `GP`, `FA`, `FIL` and `WATCH`, for AAPL, MSFT, NVDA, AMD and GOOGL. Later ideas live in [ROADMAP.md](ROADMAP.md) and get no stubs, tables or abstractions. V1 does not use Pandas, NumPy, PostgreSQL, Redis, WebSockets, Docker or an LLM SDK.

1. **Fetch more than one year of bars.** The 1Y range is anchored to the latest close, which can be several days before today. Fetch about 400 calendar days and slice in the app.
2. **Clamp month arithmetic.** 31 May minus three months is the last day of February.
3. **Look back further for the annual report.** Consecutive 10-Ks can be filed more than 365 days apart. Search about 18 months when finding the latest 10-K for `FA`. The filing list still shows one year.
4. **Give the command grammar one definition.** `SYMBOL [GP|FA|FIL] [1M|3M|1Y]`, or `WATCH`. A range is valid only with `GP`. Anything else is an error that leaves the current screen alone. `WATCH` is a reserved word, never a ticker.
5. **Calculate price change in one place.** It lives in one pure TypeScript function and is not duplicated in Python.
6. **Keep demo and live data apart.** `EQUITY_DESK_MODE` is `demo` or `live` and defaults to `demo`. Each mode has its own SQLite file. Live mode never falls back to demo data.
7. **The interface has an inspector and a palette.** The command bar suggests commands, filing details open in a side panel instead of under the chart, and filings have lanes on the chart's time axis. The colours are mint for rises, red for falls and amber for filings only. [Decision 5](decisions/0005-interface-design.md) has the reasons.

Claims about providers below came from planning. [PROVIDERS.md](PROVIDERS.md) records which ones have been checked.

Type a ticker, see how its price moved and open the company’s original filing from the chart. Build this complete workflow for five US companies first.

**Desktop layout**: Command bar at the top, watchlist on the left, chart or reports in the main area and status at the bottom. A filing marker opens the filing details under the chart.

### How the screen works

**Command bar.** Press `/`, type `AAPL GP 3M` and hit Enter. The first word selects Apple, GP opens the price graph and 3M selects the last three months. Clicking the controls does the same thing.

**Watchlist.** Switch to Microsoft without losing the selected range. Show a dash beside symbols that have no saved price. Opening the app should never trigger five separate price downloads.

**Linked views.** Select a gold marker to see the form, filing date and source link. Use the filing list to reach the same document by keyboard. The Financials tab shows the latest annual income statement.

**First release.** One person, one laptop, US dollars and daily closing prices. A separate demo mode works offline with invented data. Keep trading, live quotes, accounts and AI outside this release.

## What happens when you press Enter?

Your browser decides which screen to show. A Python program on the same laptop collects the data. Both speak a common language through a small set of web requests.

React sends HTTP requests to FastAPI. FastAPI reads SQLite, calls Massive for price data and calls the SEC through OpenBB for company reports.

### React decodes the command

The browser turns `AAPL GP 3M` into three values and updates the URL to `/s/AAPL/price?range=3m`. A normal lookup table translates GP to “price”. This works without a language model.

### Two independent requests leave the browser

The chart asks for `GET /api/v1/AAPL/bars`. At the same time, markers request `GET /api/v1/AAPL/filings`. Each panel can finish even if the other one fails.

### FastAPI checks for a saved copy

Python validates the ticker and reads SQLite, a database stored in one local file. If Apple’s latest eligible price history is already there, it returns those rows immediately. This is a cache hit.

### On a cache miss, Python calls the relevant source

For prices, Python calls Massive directly. For reports, it calls OpenBB’s SEC connector. Each adapter translates its source’s response into the app’s own field names, validates the rows and updates the database.

### The two responses meet on screen

The API sends JSON, a text format containing fields and lists. React plots the closing prices and puts a marker on each matching filing date. Switching to 1M slices the saved series without another price request.

**Why this separation matters.** If you replace Massive later, the new price adapter still returns dates and closes. The command bar, chart, filing links and keyboard shortcuts keep working.

## One browser app and one Python service

Keep both in one Git repository. During development, Vite forwards requests beginning with `/api` to FastAPI. For local use, FastAPI can serve the built interface too.

| Responsibility | Choice | What it does here |
| --- | --- | --- |
| Interface | React, TypeScript, Vite and CSS | Builds the watchlist, command bar and tabs. TypeScript catches mismatched data fields. |
| Browser data | TanStack Query | Tracks loading and errors per symbol. Reuses a request when two panels need the same data. |
| Chart | TradingView Lightweight Charts | Draws a zoomable price line, crosshair and filing markers. Include its attribution and link. |
| Local API | Python 3.12, FastAPI, Pydantic, HTTPX | Validates requests and data, calls external services and serves JSON. Keep keys here. |
| Filing connector | OpenBB Python V5, SEC provider | Retrieves filing metadata and as-filed statements. Import the library inside Python. |
| Storage | SQLite via sqlite3 | Keeps watchlist choices and permitted cached data across restarts. No database server to run. |
| Tests | pytest, Vitest, Playwright | Check calculations in Python, command parsing in TypeScript and the complete browser journey. |

### First technical check

Use Python 3.12 in a virtual environment and Node.js LTS. Install the OpenBB runtime and SEC extension, check both V5 functions, then lock the working versions.

```
python -m pip install openbb-core openbb-sec
openbb-build
python -c "from openbb import obb; print(obb.sec.company_filings,
obb.sec.financial_statements)"
```

This checks the installed interface only. Before connecting real data, test one authorised request per source and compare a returned filing with its original. Use synthetic responses for automated tests.

**When to add more infrastructure.** Consider PostgreSQL for concurrent users, Redis for a cache shared by several servers and WebSockets for licensed streaming quotes. Daily charts on one laptop need none of these.

## What counts as a working terminal?

Start with AAPL, MSFT, NVDA, AMD and GOOGL. A small supported list makes it practical to check every chart and filing against the original sources.

| Action | Required behaviour | Acceptance test |
| --- | --- | --- |
| 01   Navigate / `MSFT GP` | Allow upper or lower case and extra spaces. A ticker alone opens the graph. Default to one year when the range is omitted. | Enter “ msft gp ”. It opens the same view as clicking MSFT and choosing 1Y. An unknown ticker keeps the last valid screen and lists the supported choices. |
| 02   Chart / `AAPL GP 3M` | Offer 1M, 3M and 1Y. Show closing price, USD, source, session date, freshness and price change over the selected window. | On the sample series, $200 to $210 shows +$10 and +5.00%. Changing range updates both values. A missing starting price never becomes zero. |
| 03   Filings / `AAPL FIL` | List annual 10-Ks, quarterly 10-Qs and current reports on 8-K from the last year, newest first. Link to original documents. | Select a chart marker and verify that the form, date and URL match the list. Keep two filings on the same date separately accessible. |
| 04   Financials / `NVDA FA` | Display the latest annual income statement in filing order with original labels, periods, units and a link to the matched source. | Compare two rows with the original report. If the period, units or source cannot be matched, flag the issue and offer the document instead. |
| 05   Watchlist / `WATCH` | Add and remove supported symbols. Use saved prices with dates, and load new data only on selection. | Save AMD twice, restart the app and see it once. Remove AMD and check it stays removed after reload. |
| 06   Recovery | Keep panels independent. Show loading, empty, stale, quota and error states. Offer a retry when allowed. | Delay AAPL, switch to MSFT and complete AAPL last. No Apple values appear under Microsoft. An SEC outage leaves prices usable. |

### Interaction and speed targets

At 1280 × 800, keep the ticker, active range, source and chart visible together. At phone width move the watchlist into a drawer. Tab, Enter and Escape should work without a mouse. Use signs and text alongside colour.

On the development laptop, aim for a visible response to input within 100 ms and a cached chart within 500 ms on at least 19 of 20 warm runs. Measure from Enter to chart paint. Track external fetch time separately.

## The contract between Python and React

These proposed routes define what the browser can ask your Python service for and what each response should contain.

| Under /api/v1 | Result and source |
| --- | --- |
| `GET /{symbol}/bars` | One year of split-adjusted daily closes in USD from Massive Custom Bars. Request `1/day` with `adjusted=true`. |
| `GET /{symbol}/filings` | Call `obb.sec.company_filings` for dates, forms, IDs and report URLs. Filter by symbol, form and date. |
| `GET /{symbol}/income` | Annual rows from `obb.sec.financial_statements` using the matching annual filing URL. Load on tab selection. |
| `GET /watchlist` / `PUT /watchlist/{symbol}` / `DELETE /watchlist/{symbol}` | Return the saved list. Repeating an add or removal leaves the same final state. |

### A price response, shortened to two invented points

```
{
  "symbol": "AAPL", "currency": "USD", "source": "demo",
  "as_of": "2026-06-30", "fetched_at": "2026-07-01T01:00:00Z",
  "basis": "split_adjusted", "status": "demo",
  "bars": [{"date":"2026-03-30","close":200.00},
           {"date":"2026-06-30","close":210.00}]
}
```

**Two clocks.** Use New York session dates for prices. Save the fetch time in UTC so that a fresh download of an old price never looks like a new close.

### SQLite tables and keys

| Table and unique key | Stored fields |
| --- | --- |
| `watchlist(symbol)` | Added time and display order. Limit to the supported list. |
| `bars(source, symbol, date)` | Close, currency and basis. Refresh the whole window for splits. |
| `filings(symbol, filing_id)` | Form, filing date and SEC URL. Use the accession number as ID, falling back to the canonical report URL. |
| `income(symbol, filing_id)` | Ordered rows with original periods and units, stored as JSON. |
| `sync(source, symbol, dataset)` | Last success, coverage and next refresh. Isolate demo data. |

## How to keep the numbers honest

Turn these examples into tests for dates, calculation rules and failure handling.

### 01   Calculate the selected price change

Anchor the range to the latest available close. Subtract the chosen number of calendar months, then use the first available session on or after that boundary. Show both actual dates. Require two valid closes and a positive starting price.

```
Price change = (last close / first close − 1) × 100
Example      = (210 / 200 − 1) × 100 = +5.00%
```

This excludes dividends. Split adjustment helps prevent a two-for-one split from looking like a 50% loss. If coverage is incomplete, label the shorter period or suppress the full-period figure. Never invent weekend prices.

### 02   Place filings on the right date

Use the filing date for the marker. A quarter ending in March may have its report filed in May. If no bar matches the filing date, keep that report in the list with its actual date. A filing after the close cannot explain an earlier price move by itself. Avoid causal labels.

### 03   Budget the requests

Massive Stocks Basic lists five calls per minute, two years of history and end-of-day data. Allow at most five outgoing requests in any rolling minute, including retries. Merge simultaneous requests for the same symbol. Display a countdown if the budget is used up.

Account for US market holidays and the plan’s 8:15 pm New York release time. Refresh on demand after the next eligible release. Recheck filings after six hours, and reuse annual reports by filing ID. Store data only to the extent permitted by the source.

### 04   Make failure visible

Validate positive, finite prices and unique, ascending dates before replacing data in a transaction. Time out the panel after ten seconds. On failure show the last good result with a stale label and date, or a clear unavailable state. Respect server retry instructions. Never silently substitute sample prices.

**Private by default.** Bind the API to localhost. Keep the Massive key in a server environment variable, exclude secrets and databases from Git, and redact logs. Use SEC fair access identification and limits. Only open validated HTTPS filing links on SEC domains. Use synthetic data for a public demo.

## Build one working path at a time

Estimated solo effort is 40–65 focused hours, or roughly 4–7 weeks at ten hours a week. This assumes familiarity with Python and basic React. Treat the estimates as planning ranges.

| Milestone | Build | Move on when… |
| --- | --- | --- |
| 1   Prove access / `4–7 hours` | Check provider terms and credentials. Inspect one daily series, one filing link and one annual statement. Create tiny synthetic equivalents. | You can identify the session, close, filing date, document URL and statement units. Record any blocked integration separately. |
| 2   First chart / `8–12 hours` | Build the command parser, one FastAPI route and one line chart. Start with synthetic Apple data, then plug in the price adapter. | `AAPL GP 3M` draws a chart and calculates the correct price change. A repeat lookup uses the cache. |
| 3   Research / `12–20 hours` | Connect OpenBB, implement markers and the filing list, then add the annual statement. Verify all five companies. | A selected marker opens the right report. The financials tab preserves labels, dates and units, with an explicit fallback. |
| 4   Personalise / `6–10 hours` | Add the watchlist, navigation, responsive layout, quota handling and persistent storage. | Reloading restores the list. Switching tickers cannot mix up data. The keyboard reaches every view. |
| 5   Demonstrate / `10–16 hours` | Test errors, dates, quotas and speed. Document setup and create an offline demo with synthetic data. | A fresh checkout can run the demo without keys. Private mode passes a separate provider smoke test. |

### What to add after version one

For portfolio research, import two ETF holdings files and calculate their overlap by summing the smaller weight of each shared security. For AI research, compare two filings with page or section references and let Python verify numerical claims. Choose one extension first.

### Technical references

- **OpenBB V5**: [Installation](https://docs.openbb.co/odp/python/installation)  ·  [Provider changes](https://docs.openbb.co/odp/python/faqs/data_providers)  ·  [Filings](https://docs.openbb.co/odp/python/reference/sec/company_filings)  ·  [Financial statements](https://docs.openbb.co/odp/python/reference/sec/financial_statements)
- **Massive**: [Plan limits](https://massive.com/pricing?product=stocks)  ·  [Daily bars](https://massive.com/docs/rest/stocks/aggregates/custom-bars)  ·  [Adjustments](https://massive.com/knowledge-base/article/is-massives-stock-data-adjusted-for-splits-or-dividends)  ·  [Release timing](https://massive.com/knowledge-base/article/on-the-free-basic-plan-when-can-i-pull-the-previous-trading-days-data)
- **Usage**: [SEC fair access](https://www.sec.gov/search-filings/edgar-search-assistance/accessing-edgar-data)  ·  [Chart attribution](https://github.com/tradingview/lightweight-charts/blob/master/website/versioned_docs/version-5.1/intro.mdx)  ·  [OpenBB licence](https://docs.openbb.co/odp/python/faqs/license)
