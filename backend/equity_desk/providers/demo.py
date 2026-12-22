"""Invented prices and filings for demo mode. Nothing here is real.

Each price series is a random walk, seeded by symbol so it is the same on every run,
then bent so it passes through a few chosen closes.
"""

import datetime as dt
import math
import random
from itertools import pairwise
from typing import Literal

from equity_desk.models import (
    Bar,
    Filing,
    FilingsSnapshot,
    IncomeRow,
    IncomeStatement,
    Period,
    PriceSeries,
    Symbol,
)

START = dt.date(2025, 5, 26)
END = dt.date(2026, 6, 30)
GENERATED_AT = dt.datetime(2026, 7, 1, 1, 0, tzinfo=dt.UTC)
DAILY_VOLATILITY = 0.012

# Dates must be weekdays, with START first and END last.
# AAPL includes the $200 to $210 example from docs/SPEC.md.
ANCHORS: dict[Symbol, list[tuple[dt.date, float]]] = {
    Symbol.AAPL: [(START, 180.0), (dt.date(2026, 3, 30), 200.0), (END, 210.0)],
    Symbol.MSFT: [(START, 400.0), (END, 440.0)],
    Symbol.NVDA: [(START, 110.0), (END, 150.0)],
    Symbol.AMD: [(START, 140.0), (END, 125.0)],
    Symbol.GOOGL: [(START, 160.0), (END, 185.0)],
}


class DemoPriceProvider:
    source = "demo"

    def get_bars(self, symbol: Symbol) -> PriceSeries:
        return PriceSeries(
            symbol=symbol,
            currency="USD",
            source=self.source,
            basis="split_adjusted",
            fetched_at=GENERATED_AT,
            bars=_generate(symbol),
        )


def _weekdays() -> list[dt.date]:
    """Every weekday in the window. Market holidays are not modelled."""
    days = (START + dt.timedelta(n) for n in range((END - START).days + 1))
    return [day for day in days if day.weekday() < 5]


def _generate(symbol: Symbol) -> list[Bar]:
    rng = random.Random(f"equity-desk:{symbol}")
    days = _weekdays()

    # Work in logarithms so that steps are percentages and prices stay positive.
    walk = [0.0]
    for _ in days[1:]:
        walk.append(walk[-1] + rng.gauss(0, DAILY_VOLATILITY))

    # How far the walk misses each anchor, as (position, correction).
    misses = [
        (i, math.log(price) - walk[i])
        for day, price in ANCHORS[symbol]
        for i in [days.index(day)]
    ]

    # Spread the correction evenly between neighbouring anchors.
    logs = list(walk)
    for (left, miss_left), (right, miss_right) in pairwise(misses):
        for i in range(left, right + 1):
            progress = (i - left) / (right - left)
            logs[i] = walk[i] + miss_left + progress * (miss_right - miss_left)

    return [
        Bar(date=day, close=round(math.exp(value), 2))
        for day, value in zip(days, logs, strict=True)
    ]


# (id, form, filing date, end of the period covered). Two share a date, and one
# falls on a Saturday, so the app has to handle both.
_FILINGS: list[tuple[str, Literal["10-K", "10-Q", "8-K"], dt.date, dt.date | None]] = [
    ("demo-09", "8-K", dt.date(2026, 6, 13), None),
    ("demo-08", "8-K", dt.date(2026, 4, 30), None),
    ("demo-07", "10-Q", dt.date(2026, 4, 30), dt.date(2026, 3, 31)),
    ("demo-06", "8-K", dt.date(2026, 3, 12), None),
    ("demo-05", "10-K", dt.date(2026, 2, 5), dt.date(2025, 12, 31)),
    ("demo-04", "10-Q", dt.date(2025, 10, 30), dt.date(2025, 9, 30)),
    ("demo-03", "10-Q", dt.date(2025, 7, 31), dt.date(2025, 6, 30)),
    ("demo-02", "10-Q", dt.date(2025, 5, 1), dt.date(2025, 3, 31)),
    ("demo-01", "10-K", dt.date(2025, 2, 6), dt.date(2024, 12, 31)),
]

# Revenue in millions for 2025, 2024 and 2023. Other lines are shares of it.
_REVENUE: dict[Symbol, list[int]] = {
    Symbol.AAPL: [50_000, 46_000, 44_000],
    Symbol.MSFT: [40_000, 36_000, 31_000],
    Symbol.NVDA: [30_000, 21_000, 12_000],
    Symbol.AMD: [9_000, 8_200, 8_500],
    Symbol.GOOGL: [45_000, 41_000, 37_000],
}


class DemoFilingsProvider:
    source = "demo"

    def get_filings(self, symbol: Symbol) -> FilingsSnapshot:
        return FilingsSnapshot(
            symbol=symbol,
            source=self.source,
            fetched_at=GENERATED_AT,
            searched_from=END - dt.timedelta(days=550),
            searched_to=END,
            filings=[
                Filing(
                    filing_id=f"{symbol}-{name}",
                    form=form,
                    filing_date=filed,
                    report_date=covers,
                    url=None,
                )
                for name, form, filed, covers in _FILINGS
            ],
        )

    def get_income(self, symbol: Symbol, filing: Filing) -> IncomeStatement:
        revenue = _REVENUE[symbol]

        def line(label: str, percent: int) -> IncomeRow:
            values: list[float | None] = [r * 10_000 * percent for r in revenue]
            return IncomeRow(label=label, unit="USD", values=values)

        return IncomeStatement(
            symbol=symbol,
            source=self.source,
            fetched_at=GENERATED_AT,
            filing=filing,
            periods=[
                Period(start=dt.date(year, 1, 1), end=dt.date(year, 12, 31))
                for year in (2025, 2024, 2023)
            ],
            rows=[
                line("Net sales", 100),
                line("Cost of sales", 60),
                line("Gross margin", 40),
                IncomeRow(label="Operating expenses:", unit=None, values=[]),
                line("Research and development", 10),
                line("Selling, general and administrative", 5),
                line("Operating income", 25),
                line("Provision for income taxes", 5),
                line("Net income", 20),
                IncomeRow(
                    label="Diluted earnings per share",
                    unit="USDPerShares",
                    # One billion invented shares, so millions / 1,000.
                    values=[r * 0.2 / 1_000 for r in revenue],
                ),
            ],
        )
