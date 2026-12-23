# Equity Desk

A personal equity research terminal for five US companies, built to run on one laptop.

Prices and filings share one time axis. Point at a filing, in the lanes under the chart or in any list, and a line slides to that day on the chart while the inspector shows the report and the closes around it. Click to pin it.

![A filing previewed in demo mode: a line on the chart, its mark in the filing lanes, and the closes around it in the inspector](docs/images/demo.png)

The screenshots use demo mode, where every price and filing is invented.

## Status

| Part | State |
| --- | --- |
| Command palette, price chart with zoom and pan, ranges and price change | Done |
| Filing lanes, inspector, filing list and annual income statement | Done |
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

Press `/`, Cmd+K or Ctrl+K to reach the command bar from anywhere. It suggests commands as you type, so `nv` offers NVDA and `microsoft filings` offers `MSFT FIL`. Tab completes and Enter runs.

![The command palette suggesting NVDA commands](docs/images/palette.png)

| Command | Opens |
| --- | --- |
| `AAPL` or `AAPL GP` | One year of prices |
| `AAPL GP 3M` | Prices for `1M`, `3M` or `1Y` |
| `AAPL FIL` | 10-K, 10-Q and 8-K filings from the last year |
| `AAPL FA` | The latest annual income statement |
| `WATCH` | The watchlist editor |

Supported symbols are AAPL, MSFT, NVDA, AMD and GOOGL.

Single keys work when you are not typing: `J` and `K` move through the watchlist, `P`, `F` and `I` change the view, `1`, `2` and `3` change the range, and `[` and `]` fold the side panels. With the chart focused, the arrow keys move by session and Enter pins a filing. Press `?` for the full list.

![The filings view, with the same filing marked in the table, chart and inspector](docs/images/filings.png)

## Live mode

It needs your own Massive API key, and a name and email address for the SEC, which asks automated clients to say who they are.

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
| Lightweight Charts | Draws the price line and filing markers. By TradingView, credited in the status bar. |
| Inter, IBM Plex Mono and Lucide | Interface type, figures and icons, all served locally |
| Plain CSS with custom properties | One set of design tokens. [Decision 5](docs/decisions/0005-interface-design.md) explains why there is no animation library. |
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
| Chart drawn | 500 ms | 51 ms |

## Roadmap

[docs/ROADMAP.md](docs/ROADMAP.md) lists the milestones, and [docs/SPEC.md](docs/SPEC.md) describes the first release. Reasons for the main choices are in [docs/decisions](docs/decisions).

## Data and disclaimer

This is a personal research project, not investment advice. **All prices in demo mode are invented** and are not based on market data. Demo filings and income statements are invented too. Live sources are Massive for prices and the SEC for filings. [docs/PROVIDERS.md](docs/PROVIDERS.md) records what has been checked about them.

## Licence

[MIT](LICENSE)
