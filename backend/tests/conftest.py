import datetime as dt
from collections.abc import Callable
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from equity_desk.config import Mode, Settings
from equity_desk.db import Database
from equity_desk.main import create_app
from equity_desk.models import Bar, PriceSeries, Symbol

LOCAL = "http://127.0.0.1"


@pytest.fixture
def demo(tmp_path: Path) -> Settings:
    return Settings(mode=Mode.DEMO, data_dir=tmp_path)


@pytest.fixture
def client(demo: Settings) -> TestClient:
    return TestClient(create_app(demo), base_url=LOCAL)


@pytest.fixture
def db(tmp_path: Path) -> Database:
    return Database(tmp_path / "test.sqlite3")


class Clock:
    def __init__(self, now: dt.datetime) -> None:
        self.now = now

    def __call__(self) -> dt.datetime:
        return self.now

    def advance(self, **by: float) -> None:
        self.now += dt.timedelta(**by)


@pytest.fixture
def clock() -> Clock:
    """Tuesday 30 June 2026, 9 pm in New York, after that day's release."""
    return Clock(dt.datetime(2026, 7, 1, 1, 0, tzinfo=dt.UTC))


SeriesFactory = Callable[..., PriceSeries]


@pytest.fixture
def make_series(clock: Clock) -> SeriesFactory:
    """A synthetic two-session series, dated 29 and 30 June 2026 by default."""

    def make(
        closes: tuple[float, float] = (200.0, 210.0), day: int = 30
    ) -> PriceSeries:
        return PriceSeries(
            symbol=Symbol.AAPL,
            currency="USD",
            source="synthetic",
            basis="split_adjusted",
            fetched_at=clock(),
            bars=[
                Bar(date=dt.date(2026, 6, day - 1), close=closes[0]),
                Bar(date=dt.date(2026, 6, day), close=closes[1]),
            ],
        )

    return make
