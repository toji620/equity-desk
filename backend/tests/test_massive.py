"""The Massive adapter, against synthetic responses with the documented shape."""

import datetime as dt
from collections.abc import Callable
from typing import Any

import httpx2 as httpx
import pytest

from equity_desk.models import PriceSeries, Symbol
from equity_desk.providers.base import ProviderError
from equity_desk.providers.massive import MassivePriceProvider
from equity_desk.services.budget import RequestBudget
from equity_desk.services.market import NEW_YORK
from tests.conftest import Clock

KEY = "synthetic-key"


def stamp(text: str) -> int:
    local = dt.datetime.fromisoformat(text).replace(tzinfo=NEW_YORK)
    return int(local.timestamp() * 1000)


def body(**changes: Any) -> dict[str, Any]:
    return {
        "ticker": "AAPL",
        "adjusted": True,
        "status": "OK",
        "resultsCount": 2,
        "results": [
            {"t": stamp("2026-06-29T00:00"), "o": 1, "h": 1, "l": 1, "c": 200, "v": 9},
            {"t": stamp("2026-06-30T00:00"), "o": 1, "h": 1, "l": 1, "c": 210, "v": 9},
        ],
    } | changes


def provider(
    clock: Clock, reply: Callable[[httpx.Request], httpx.Response], key: str = KEY
) -> MassivePriceProvider:
    return MassivePriceProvider(
        key, clock, RequestBudget(), transport=httpx.MockTransport(reply)
    )


def fetch(clock: Clock, response: httpx.Response) -> PriceSeries:
    return provider(clock, lambda _: response).get_bars(Symbol.AAPL)


def test_asks_for_400_released_days_with_the_key_only_in_a_header(clock: Clock) -> None:
    seen: list[httpx.Request] = []

    def reply(request: httpx.Request) -> httpx.Response:
        seen.append(request)
        return httpx.Response(200, json=body())

    series = provider(clock, reply).get_bars(Symbol.AAPL)
    [request] = seen
    path = "/v2/aggs/ticker/AAPL/range/1/day/2025-05-26/2026-06-30"
    assert request.url.path == path
    assert request.url.params["adjusted"] == "true"
    assert KEY not in str(request.url)
    assert request.headers["Authorization"] == f"Bearer {KEY}"
    assert [(b.date.isoformat(), b.close) for b in series.bars] == [
        ("2026-06-29", 200),
        ("2026-06-30", 210),
    ]


@pytest.mark.parametrize(
    ("start", "session"),
    [
        ("2026-06-29T00:00", "2026-06-29"),  # stamped at midnight
        ("2026-12-07T21:00", "2026-12-08"),  # stamped the evening before
        ("2026-12-13T21:00", "2026-12-14"),  # Sunday evening for Monday
        ("2027-03-14T21:00", "2027-03-15"),  # the day the clocks change
    ],
)
def test_session_dates(clock: Clock, start: str, session: str) -> None:
    clock.now = dt.datetime(2027, 4, 1, tzinfo=dt.UTC)
    results = [{"t": stamp(start), "c": 200}]
    series = fetch(clock, httpx.Response(200, json=body(results=results)))
    assert series.as_of.isoformat() == session


@pytest.mark.parametrize(
    "changes",
    [
        {"ticker": "MSFT"},
        {"adjusted": False},
        {"results": []},
        {"results": None},
        {"next_url": "https://api.massive.com/more"},
        {"results": [{"t": stamp("2026-06-30T00:00"), "c": 0}]},
        {"results": [{"t": stamp("2026-06-30T00:00")}]},
        {"results": [{"t": stamp("2026-06-28T00:00"), "c": 5}]},  # a Sunday
        {"results": [{"t": stamp("2026-07-01T00:00"), "c": 5}]},  # not released
    ],
)
def test_bad_data_is_refused(clock: Clock, changes: dict[str, Any]) -> None:
    with pytest.raises(ProviderError) as caught:
        fetch(clock, httpx.Response(200, json=body(**changes)))
    assert caught.value.code == "invalid_data"


def test_the_sources_own_quota_reply_pauses_further_requests(clock: Clock) -> None:
    calls = 0

    def reply(_: httpx.Request) -> httpx.Response:
        nonlocal calls
        calls += 1
        return httpx.Response(429, headers={"Retry-After": "30"})

    source = provider(clock, reply)
    for _ in range(2):
        with pytest.raises(ProviderError) as caught:
            source.get_bars(Symbol.AAPL)
        assert caught.value.code == "quota"
        assert caught.value.retry_after == 30
    assert calls == 1


@pytest.mark.parametrize(
    ("status", "code"), [(401, "refused"), (403, "refused"), (500, "unavailable")]
)
def test_refusals_and_outages(clock: Clock, status: int, code: str) -> None:
    with pytest.raises(ProviderError) as caught:
        fetch(clock, httpx.Response(status, text=f"echo {KEY}"))
    assert caught.value.code == code
    assert KEY not in caught.value.message


def test_a_timeout_is_reported(clock: Clock) -> None:
    def reply(_: httpx.Request) -> httpx.Response:
        raise httpx.ReadTimeout("slow")

    with pytest.raises(ProviderError) as caught:
        provider(clock, reply).get_bars(Symbol.AAPL)
    assert caught.value.code == "unavailable"


def test_no_key_means_no_request(clock: Clock) -> None:
    def reply(_: httpx.Request) -> httpx.Response:
        raise AssertionError("a request was sent")

    with pytest.raises(ProviderError) as caught:
        provider(clock, reply, key="").get_bars(Symbol.AAPL)
    assert caught.value.code == "not_configured"
