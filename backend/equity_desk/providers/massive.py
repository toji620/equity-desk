"""Daily closes from Massive's custom bars endpoint."""

import datetime as dt
from collections.abc import Callable
from typing import Any

import httpx2 as httpx
from pydantic import ValidationError

from equity_desk.models import Bar, PriceSeries, Symbol
from equity_desk.providers.base import ProviderError
from equity_desk.services.budget import RequestBudget, quota_error
from equity_desk.services.market import NEW_YORK, latest_released_session

BASE_URL = "https://api.massive.com"
HISTORY = dt.timedelta(days=400)


class MassivePriceProvider:
    source = "massive"

    def __init__(
        self,
        api_key: str,
        now: Callable[[], dt.datetime],
        budget: RequestBudget,
        transport: httpx.BaseTransport | None = None,
    ) -> None:
        self._api_key = api_key
        self._now = now
        self._budget = budget
        self._client = httpx.Client(base_url=BASE_URL, timeout=8, transport=transport)

    def get_bars(self, symbol: Symbol) -> PriceSeries:
        if not self._api_key:
            raise ProviderError(
                "not_configured", "Set MASSIVE_API_KEY in .env to load live prices."
            )
        fetched_at = self._now()
        # The free plan refuses a request that includes an unreleased day.
        last = latest_released_session(fetched_at)
        body = self._request(symbol, last - HISTORY, last)
        try:
            return _parse(symbol, body, last, fetched_at)
        except (KeyError, TypeError, ValueError, ValidationError) as error:
            raise ProviderError(
                "invalid_data", "The price source returned data that failed our checks."
            ) from error

    def _request(self, symbol: Symbol, first: dt.date, last: dt.date) -> Any:
        self._budget.spend()
        try:
            response = self._client.get(
                f"/v2/aggs/ticker/{symbol}/range/1/day/{first}/{last}",
                params={"adjusted": "true", "sort": "asc", "limit": 50000},
                # In a header the key stays out of URLs, which get logged.
                headers={"Authorization": f"Bearer {self._api_key}"},
            )
        except httpx.HTTPError as error:
            raise ProviderError(
                "unavailable", "The price source did not respond."
            ) from error
        if response.status_code == 429:
            wait = _seconds(response.headers.get("Retry-After"))
            self._budget.pause(wait)
            raise quota_error(wait)
        if response.status_code in (401, 403):
            raise ProviderError(
                "refused", "The price source refused the request. Check the API key."
            )
        if response.status_code != 200:
            raise ProviderError(
                "unavailable",
                f"The price source answered with status {response.status_code}.",
            )
        try:
            return response.json()
        except ValueError as error:
            raise ProviderError(
                "invalid_data", "The price source returned something unreadable."
            ) from error


def _parse(
    symbol: Symbol, body: Any, last: dt.date, fetched_at: dt.datetime
) -> PriceSeries:
    if body["ticker"] != symbol or body["adjusted"] is not True:
        raise ValueError("response is for another ticker or is not split-adjusted")
    if body.get("next_url"):
        raise ValueError("response is incomplete")
    bars = [
        Bar(date=_session_date(row["t"]), close=row["c"])
        for row in body.get("results") or []
    ]
    if any(bar.date.weekday() > 4 or bar.date > last for bar in bars):
        raise ValueError("a bar falls outside the requested sessions")
    return PriceSeries(
        symbol=symbol,
        currency="USD",
        source=MassivePriceProvider.source,
        basis="split_adjusted",
        fetched_at=fetched_at,
        bars=bars,
    )


def _session_date(milliseconds: int) -> dt.date:
    """The session a daily bar belongs to.

    From 2026-12-07 Massive stamps a daily bar 9 pm New York time on the evening
    before its session. Earlier responses used midnight. Moving forward six
    hours lands on the right date in both cases.
    """
    start = dt.datetime.fromtimestamp(milliseconds / 1000, NEW_YORK)
    return (start.replace(tzinfo=None) + dt.timedelta(hours=6)).date()


def _seconds(retry_after: str | None) -> int:
    """Read Retry-After in seconds, or wait a full minute if it is unclear."""
    return int(retry_after) if retry_after and retry_after.isdigit() else 60
