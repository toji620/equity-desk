# Architecture

## Components

```mermaid
flowchart LR
    subgraph Browser
        C[Command bar] --> P[parseCommand]
        P --> S[Screen state and URL]
        W[Watchlist and buttons] --> S
        S --> V[Price, filings and financials views]
        V --> Q[TanStack Query]
    end
    Q -->|/api| X[Vite dev server]
    X --> R[FastAPI routes]
    R --> G[Research service]
    G --> D[(SQLite)]
    G --> A[Provider interfaces]
    A --> E[Demo]
    A --> M[Massive]
    A --> O[SEC through OpenBB]
```

- **Screen state** is the company, view and range. It matches the address, so reload and Back work.
- **Routes** check the symbol and shape the reply. They do not know which source is in use.
- **Research** decides whether saved data is current, and what to do when a refresh fails.
- **Providers** translate one source into the app's own models. A source's field names stop there.

## From Enter to a chart

1. `parseCommand("AAPL GP 3M")` returns a company, a view and a range, or an error that leaves the screen alone.
2. The address becomes `/s/AAPL/price?range=3m`.
3. The price view asks for bars and filings separately, so either can fail alone.
4. FastAPI looks in SQLite. If the saved prices are current, it returns them.
5. If not, it spends one request from the budget and calls Massive. Other callers wanting the same company wait for that one answer.
6. The reply is checked, then replaces the saved window in one transaction.
7. `selectWindow` cuts the series to three months and works out the change. Another range repeats only this step.
8. `matchFilings` pairs filings with sessions. The chart draws a dot and a stem for each and reports where it is on screen, so the filing lanes below use the same positions through zoom and pan.

## One filing in focus

`useEventFocus` holds one hovered and one pinned date for the open company. The chart, lanes, inspector and filing table all read it and set it, so pointing at a filing in any of them marks it in the others.

The inspector and status bar only read data that is already loaded. The annual figures have a button because loading them can contact the SEC. Watchlist sparklines use saved closes, so opening the app still loads one company.

## When saved data is refreshed

| Data | Refreshed |
| --- | --- |
| Prices | After the next 8:15 pm New York release on a trading day. If the newest session is missing, after 15 minutes. |
| Filing list | After six hours |
| Income statement | Never, because a filed report does not change |

A refresh happens only when someone opens the company. If it fails, the last good data stays on screen, marked as out of date, with the reason. Prices are also marked as out of date when the source answers but its newest session is missing.

## Rules that protect the figures

- `PriceSeries`, `Filing` and `IncomeStatement` cannot be built from invalid data: closes must be positive, dates ascending, links on `sec.gov`, and every figure must have a unit.
- An income statement must end on the date its 10-K covers. Otherwise the app shows the document link and no figures.
- A price change needs two valid closes. If the data starts too late for the range, the screen says so.
- Every result is stored under its company, so a slow answer cannot appear under another name.

## Two dates

`as_of` is the latest New York session in the series. `fetched_at` is when the data was obtained, in UTC. Keeping both means that downloading an old price again never makes it look new. In demo mode both are fixed and invented.

## Limits worth knowing

- The request budget is counted in memory. After a restart the count begins again, and Massive's own refusal is the backstop.
- Holidays follow the exchange's standing rules. An unplanned closure causes a harmless check every 15 minutes when that company is opened.
- One process is assumed. Several would each have their own budget and could fetch the same company twice.
