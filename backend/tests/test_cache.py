"""Saved prices: when they are reused, replaced, shared or kept after a failure."""

import datetime as dt
import threading
import time
from concurrent.futures import ThreadPoolExecutor

import pytest

from equity_desk.db import Database
from equity_desk.models import PriceSeries, Symbol
from equity_desk.providers.base import ProviderError
from equity_desk.providers.demo import DemoFilingsProvider
from equity_desk.services.budget import RequestBudget
from equity_desk.services.research import Research
from tests.conftest import Clock, SeriesFactory


class FakePrices:
    source = "synthetic"

    def __init__(self, result: PriceSeries | ProviderError, delay: float = 0) -> None:
        self.result = result
        self.delay = delay
        self.calls = 0

    def get_bars(self, symbol: Symbol) -> PriceSeries:
        self.calls += 1
        time.sleep(self.delay)
        if isinstance(self.result, ProviderError):
            raise self.result
        return self.result


def research(db: Database, prices: FakePrices, clock: Clock) -> Research:
    return Research(db, prices, DemoFilingsProvider(), clock)


def test_a_repeat_lookup_makes_no_request_even_after_a_restart(
    db: Database, clock: Clock, make_series: SeriesFactory
) -> None:
    prices = FakePrices(make_series())
    first = research(db, prices, clock).prices(Symbol.AAPL)
    assert not first.behind
    second = research(db, prices, clock).prices(Symbol.AAPL)
    assert prices.calls == 1
    assert second == first


def test_prices_refresh_after_the_next_release(
    db: Database, clock: Clock, make_series: SeriesFactory
) -> None:
    prices = FakePrices(make_series())
    desk = research(db, prices, clock)
    desk.prices(Symbol.AAPL)
    clock.advance(hours=23)
    desk.prices(Symbol.AAPL)
    assert prices.calls == 1
    clock.advance(minutes=20)
    desk.prices(Symbol.AAPL)
    assert prices.calls == 2


def test_a_missing_latest_session_is_checked_again_after_15_minutes(
    db: Database, clock: Clock, make_series: SeriesFactory
) -> None:
    prices = FakePrices(make_series(day=29))
    desk = research(db, prices, clock)
    assert desk.prices(Symbol.AAPL).behind
    clock.advance(minutes=14)
    desk.prices(Symbol.AAPL)
    assert prices.calls == 1
    clock.advance(minutes=1)
    desk.prices(Symbol.AAPL)
    assert prices.calls == 2


def test_a_refresh_replaces_the_whole_window(
    db: Database, clock: Clock, make_series: SeriesFactory
) -> None:
    prices = FakePrices(make_series((200.0, 210.0)))
    desk = research(db, prices, clock)
    desk.prices(Symbol.AAPL)
    # After a two-for-one split every past close is halved. The window has also
    # moved on, so the close from 29 June must go and not stay at its old price.
    clock.advance(days=1)
    halved = make_series().bars[1].model_copy(update={"close": 105.0})
    newer = halved.model_copy(update={"date": dt.date(2026, 7, 1), "close": 106.0})
    prices.result = make_series().model_copy(update={"bars": [halved, newer]})
    desk.prices(Symbol.AAPL)
    saved = db.load_prices("synthetic", Symbol.AAPL)
    assert saved and saved.value.bars == [halved, newer]


def test_a_failure_keeps_the_last_good_prices_and_says_why(
    db: Database, clock: Clock, make_series: SeriesFactory
) -> None:
    prices = FakePrices(make_series())
    desk = research(db, prices, clock)
    good = desk.prices(Symbol.AAPL).value
    prices.result = ProviderError("unavailable", "Down.")
    clock.advance(days=1)
    lookup = desk.prices(Symbol.AAPL)
    assert lookup.value == good
    assert lookup.problem is prices.result


def test_older_data_does_not_replace_newer(
    db: Database, clock: Clock, make_series: SeriesFactory
) -> None:
    prices = FakePrices(make_series(day=30))
    desk = research(db, prices, clock)
    desk.prices(Symbol.AAPL)
    prices.result = make_series(day=26)
    clock.advance(days=1)
    lookup = desk.prices(Symbol.AAPL)
    assert lookup.value.as_of.day == 30
    assert lookup.problem and lookup.problem.code == "invalid_data"


def test_a_failure_with_nothing_saved_is_an_error(db: Database, clock: Clock) -> None:
    prices = FakePrices(ProviderError("unavailable", "Down."))
    with pytest.raises(ProviderError):
        research(db, prices, clock).prices(Symbol.AAPL)


@pytest.mark.parametrize("fails", [False, True])
def test_simultaneous_lookups_share_one_request(
    db: Database, clock: Clock, make_series: SeriesFactory, fails: bool
) -> None:
    result = ProviderError("unavailable", "Down.") if fails else make_series()
    prices = FakePrices(result, delay=0.3)
    desk = research(db, prices, clock)
    together = threading.Barrier(8)

    def look(_: int) -> object:
        together.wait()
        try:
            return desk.prices(Symbol.AAPL).value
        except ProviderError as error:
            return error

    with ThreadPoolExecutor(8) as pool:
        answers = list(pool.map(look, range(8)))
    assert prices.calls == 1
    assert all(answer == result for answer in answers)


def test_an_interrupted_save_leaves_the_old_prices(
    db: Database, clock: Clock, make_series: SeriesFactory
) -> None:
    db.save_prices(make_series(), clock())
    broken = make_series((1.0, 2.0)).model_copy(update={"currency": None})
    with pytest.raises(Exception, match="NOT NULL"):
        db.save_prices(broken, clock())
    saved = db.load_prices("synthetic", Symbol.AAPL)
    assert saved and saved.value == make_series()


class Seconds:
    now = 0.0

    def __call__(self) -> float:
        return self.now


def test_budget_allows_five_requests_in_any_rolling_minute() -> None:
    clock = Seconds()
    budget = RequestBudget(clock=clock)
    for second in (0, 10, 20, 30, 40):
        clock.now = second
        budget.spend()
    clock.now = 45
    with pytest.raises(ProviderError) as caught:
        budget.spend()
    assert (caught.value.code, caught.value.retry_after) == ("quota", 15)
    clock.now = 60
    budget.spend()
    with pytest.raises(ProviderError):
        budget.spend()


def test_budget_obeys_a_pause() -> None:
    clock = Seconds()
    budget = RequestBudget(clock=clock)
    budget.pause(30)
    with pytest.raises(ProviderError) as caught:
        budget.spend()
    assert caught.value.retry_after == 30
    clock.now = 30
    budget.spend()
