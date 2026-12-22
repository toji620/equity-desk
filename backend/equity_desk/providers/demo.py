"""Invented prices for demo mode. No figure here is real market data.

Each series is a random walk, seeded by symbol so it is the same on every run,
then bent so it passes through a few chosen closes.
"""

import datetime as dt
import math
import random
from itertools import pairwise

from equity_desk.models import Bar, PriceSeries, Symbol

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
    def get_bars(self, symbol: Symbol) -> PriceSeries:
        return PriceSeries(
            symbol=symbol,
            currency="USD",
            source="demo",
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
