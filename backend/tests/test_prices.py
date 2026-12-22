import datetime as dt
from typing import Any

import pytest
from pydantic import ValidationError

from equity_desk.models import PriceSeries, Symbol
from equity_desk.providers.demo import DemoPriceProvider


def series(bars: list[dict[str, Any]]) -> PriceSeries:
    return PriceSeries.model_validate(
        {
            "symbol": "AAPL",
            "currency": "USD",
            "source": "test",
            "basis": "split_adjusted",
            "fetched_at": "2026-07-01T01:00:00Z",
            "bars": bars,
        }
    )


@pytest.mark.parametrize("close", [0, -1, float("nan"), float("inf")])
def test_rejects_a_close_that_is_not_a_positive_number(close: float) -> None:
    with pytest.raises(ValidationError):
        series([{"date": "2026-06-30", "close": close}])


@pytest.mark.parametrize("second", ["2026-06-29", "2026-06-26"])
def test_rejects_repeated_or_descending_dates(second: str) -> None:
    with pytest.raises(ValidationError, match="unique and ascending"):
        series([{"date": "2026-06-29", "close": 1}, {"date": second, "close": 1}])


def test_rejects_an_empty_series() -> None:
    with pytest.raises(ValidationError):
        series([])


@pytest.mark.parametrize("symbol", list(Symbol))
def test_demo_series_has_every_weekday_in_a_400_day_window(symbol: Symbol) -> None:
    dates = [bar.date for bar in DemoPriceProvider().get_bars(symbol).bars]
    window = [dt.date(2025, 5, 26) + dt.timedelta(n) for n in range(401)]
    assert dates == [day for day in window if day.weekday() < 5]


def test_demo_series_is_the_same_on_every_run() -> None:
    # A close between the chosen ones, so it depends on the random walk.
    bars = DemoPriceProvider().get_bars(Symbol.AMD).bars
    assert (bars[5].date, bars[5].close) == (dt.date(2025, 6, 2), 140.92)


def test_demo_aapl_contains_the_example_from_the_spec() -> None:
    bars = DemoPriceProvider().get_bars(Symbol.AAPL).bars
    closes = {bar.date: bar.close for bar in bars}
    assert closes[dt.date(2026, 3, 30)] == 200.0
    assert closes[dt.date(2026, 6, 30)] == 210.0
