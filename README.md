# Equity Desk

A personal equity research terminal for five US companies, built to run on one laptop.

The goal is to type a ticker, see how its price moved and open the original SEC filing from the chart. The project is at an early stage: today it shows invented daily closes in demo mode, and the rest is planned.

![The app in demo mode: a watchlist on the left and a table of invented AAPL daily closes](docs/images/demo.png)

## Status

| Part | State |
| --- | --- |
| Demo API: health and daily closes for AAPL, MSFT, NVDA, AMD, GOOGL | Done |
| App layout with a clickable watchlist and a table of closes | Done |
| Checking provider access and terms | Planned, milestone 1 |
| Typed commands, price chart, live prices, saved data | Planned, milestone 2 |
| SEC filings and annual income statements | Planned, milestone 3 |
| Editable watchlist, full keyboard use, stale and quota states | Planned, milestone 4 |
| Browser tests, speed measurements, first release | Planned, milestone 5 |

## Quick start

You need [uv](https://docs.astral.sh/uv/getting-started/installation/), Node.js 22.22.2 or later in the 22 series (or 24.15 or later in the 24 series), and Make. uv downloads Python 3.12 if you do not have it. Demo mode needs no API keys and no `.env` file.

From the root of your clone:

```bash
make setup
make dev
```

Open http://127.0.0.1:5173. Press Ctrl+C to stop both servers. Ports 5173 and 8000 must be free.

The API's own documentation is at http://127.0.0.1:8000/docs while it runs. That page loads its styling from the internet; the app itself does not.

## How it works

Choosing a symbol starts this sequence:

```mermaid
sequenceDiagram
    participant R as React
    participant Q as TanStack Query
    participant F as FastAPI
    participant P as Demo provider
    R->>Q: Bars for MSFT
    alt Already loaded in this tab
        Q-->>R: Saved response
    else Not loaded yet
        Q->>F: GET /api/v1/MSFT/bars
        F->>P: get_bars(MSFT)
        P-->>F: Validated price series
        F-->>Q: JSON
        Q-->>R: Closes, source, date and currency
    end
```

Milestone 2 puts a command parser in front of this and a chart at the end, so that `MSFT GP 3M` does the same job from the keyboard. [Architecture](docs/ARCHITECTURE.md) has more detail.

## Tech stack

| Choice | Reason |
| --- | --- |
| FastAPI and Pydantic | Check every price before it leaves the API, and document the API from the same types |
| React, TypeScript and Vite | Components for independent panels, with types that catch misspelt fields |
| TanStack Query | Keeps one result per symbol, so a slow response cannot appear under the wrong company |
| uv and npm | Lockfiles make every install the same |

## Testing

```bash
make test
make lint
```

Tests never use the network. They cover the API's responses, price validation, the demo data, and the interface's loading, failure and symbol switching. CI is set up to run the same checks on GitHub.

## Roadmap

[docs/ROADMAP.md](docs/ROADMAP.md) lists the milestones, and [docs/SPEC.md](docs/SPEC.md) describes the first release. Reasons for the main choices are in [docs/decisions](docs/decisions).

## Data and disclaimer

This is a personal research project, not investment advice. **All prices shown today are invented** and are not based on market data. Planned sources are Massive for prices and the SEC for filings. [docs/PROVIDERS.md](docs/PROVIDERS.md) records what has been checked about them.

## Licence

[MIT](LICENSE)
