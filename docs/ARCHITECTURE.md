# Architecture

This describes the code as it is now. Planned parts are named as planned.

## Components

```mermaid
flowchart LR
    subgraph Browser
        W[Watchlist] --> A[App: selected symbol]
        A --> P[Price panel]
        A --> S[Status bar]
        P --> Q[TanStack Query]
        S --> Q
    end
    Q -->|/api| V[Vite dev server]
    V --> F[FastAPI routes]
    F --> I[PriceProvider interface]
    I --> D[Demo provider]
```

- **App** holds one piece of state, the selected symbol. Nothing else decides which company is on screen.
- **Price panel and status bar** both ask for the same query. TanStack Query sends one request and gives both the result.
- **Vite** forwards `/api` to port 8000, so the browser sees one origin and the API needs no cross-origin rules.
- **Routes** check the symbol, call a provider and add a status. They use the interface, not a specific source. The bars route labels every response `demo`, because that is the only status that exists so far.
- **PriceProvider** is the boundary. The planned Massive adapter will satisfy the same interface.

## A request, step by step

1. The user clicks MSFT. `App` stores the symbol.
2. `useBars("MSFT")` looks up the key `["bars", "MSFT"]`. If it has a result, no request is sent.
3. Otherwise the browser requests `GET /api/v1/MSFT/bars`.
4. The route turns the text into a `Symbol`. An unknown one gets a 404 that lists the supported symbols.
5. The provider returns a `PriceSeries`. Building one checks that closes are positive and finite, and that dates are unique and ascending.
6. The route adds `status` and FastAPI sends JSON.

If the user has moved to another symbol by then, the result is stored under its own key and cannot appear on the wrong screen.

## Two dates

`as_of` is the latest New York session in the series. `fetched_at` is when the data was obtained, in UTC. Keeping both means that downloading an old price again never makes it look new. In demo mode both are fixed and invented.

## Modes

`EQUITY_DESK_MODE` defaults to `demo`. Setting `live` stops the API from starting, because live mode is not built. A misspelt value also stops it.

## Not built yet

SQLite storage, the request budget, filings, income statements, the command parser and the chart. See [ROADMAP.md](ROADMAP.md).
