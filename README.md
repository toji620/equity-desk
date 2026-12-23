# Equity Desk

A personal equity research terminal for five US companies, built to run on one laptop.

Type `AAPL GP 3M` to see three months of closing prices with a marker on each day the company filed a report. Then open the filing list or the annual income statement without touching the mouse.

![The app in demo mode: a year of invented AAPL prices with gold filing markers](docs/images/demo.png)

## Status

| Part | State |
| --- | --- |
| Commands, price chart, ranges and price change | Done |
| Filing markers, filing list and annual income statement | Done |
| Saved watchlist, keyboard use, phone layout | Done |
| Demo mode with invented data | Done |
| Live prices from Massive | Working. Loaded for all five companies on 23 December 2026. |
| Live SEC filings through OpenBB | Working. Loaded for all five companies on 23 December 2026. Most income statement figures were also matched to the SEC's own data service, which leaves out breakdowns. The comparison by hand is still to do. |
| v1.0.0 release | Waiting for the two rows above |

## Quick start

You need [uv](https://docs.astral.sh/uv/getting-started/installation/), Node.js 22.22.2 or later in the 22 series (or 24.15 or later in the 24 series), and Make. uv downloads Python 3.12 if you do not have it. Demo mode needs no API keys and no `.env` file.

From the root of your clone:

```bash
make setup
make dev
```

Open http://127.0.0.1:5173. Press Ctrl+C to stop both servers. Ports 5173 and 8000 must be free.

## Commands

Press `/` to reach the command bar from anywhere.

| Command | Opens |
| --- | --- |
| `AAPL` or `AAPL GP` | One year of prices |
| `AAPL GP 3M` | Prices for `1M`, `3M` or `1Y` |
| `AAPL FIL` | 10-K, 10-Q and 8-K filings from the last year |
| `AAPL FA` | The latest annual income statement |
| `WATCH` | The watchlist editor |

Supported symbols are AAPL, MSFT, NVDA, AMD and GOOGL.

## Live mode

This path has not been tried with real accounts yet. It needs your own Massive API key, and a name and email address for the SEC, which asks automated clients to say who they are.

```bash
make setup-live          # also installs OpenBB
cp .env.example .env     # then fill it in and set EQUITY_DESK_MODE=live
make check-live          # makes real requests and prints what to compare
make dev
```

Demo and live data are kept in separate files, and live mode never falls back to demo data. Massive's terms allow personal use only, so do not publish live prices.

## How a command becomes a chart

```mermaid
sequenceDiagram
    participant B as Browser
    participant F as FastAPI
    participant S as SQLite
    participant P as Price source
    B->>B: Parse AAPL GP 3M and update the address
    B->>F: GET /api/v1/AAPL/bars
    F->>S: Saved prices for AAPL?
    alt Saved and current
        S-->>F: Bars
    else Missing or out of date
        F->>P: One request, within five a minute
        P-->>F: Daily closes
        F->>S: Check, then replace in one transaction
    end
    F-->>B: Bars, source, dates and status
    B->>B: Cut to three months, work out the change, draw
```

[Architecture](docs/ARCHITECTURE.md) has more detail.

## Tech stack

| Choice | Reason |
| --- | --- |
| FastAPI and Pydantic | Check every price before it leaves the API, and document the API from the same types |
| SQLite | Keeps prices and the watchlist across restarts, with no server to run |
| React, TypeScript and Vite | Components for independent panels, with types that catch misspelt fields |
| TanStack Query | Keeps one result per symbol, so a slow response cannot appear under the wrong company |
| Lightweight Charts | Draws the line and filing markers. By TradingView, credited under the chart. |
| OpenBB, live mode only | Reads income statements with the filing's own labels and order |
| uv and npm | Lockfiles make every install the same |

## Testing

```bash
make test    # Python and TypeScript
make e2e     # the demo journey in a real browser
make lint    # formatting, lint and types
make speed   # the speed targets
```

Automated tests use synthetic data and never contact a data source. CI runs everything except the speed test.

Speed on the development laptop, in demo mode, over 20 commands switching between two companies already open in the tab:

| From Enter to | Target | Measured, 19th of 20 runs |
| --- | --- | --- |
| First visible response | 100 ms | 17 ms |
| Chart drawn | 500 ms | 50 ms |

## Roadmap

[docs/ROADMAP.md](docs/ROADMAP.md) lists the milestones, and [docs/SPEC.md](docs/SPEC.md) describes the first release. Reasons for the main choices are in [docs/decisions](docs/decisions).

## Data and disclaimer

This is a personal research project, not investment advice. **All prices in demo mode are invented** and are not based on market data. Demo filings and income statements are invented too. Live sources are Massive for prices and the SEC for filings. [docs/PROVIDERS.md](docs/PROVIDERS.md) records what has been checked about them.

## Licence

[MIT](LICENSE)
