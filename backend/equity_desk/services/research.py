"""What the routes ask for: prices, filings and income statements."""

import datetime as dt
from collections.abc import Callable
from dataclasses import dataclass, replace

from equity_desk.db import Database
from equity_desk.models import (
    Filing,
    FilingsSnapshot,
    IncomeStatement,
    PriceSeries,
    Symbol,
)
from equity_desk.providers.base import FilingsProvider, PriceProvider, ProviderError
from equity_desk.services.cache import CachedSource, Lookup, SingleFlight
from equity_desk.services.market import latest_released_session, next_release

FILINGS_LIFETIME = dt.timedelta(hours=6)
LATE_RELEASE_RETRY = dt.timedelta(minutes=15)


@dataclass(frozen=True)
class IncomeLookup:
    filing: Filing
    statement: IncomeStatement | None
    problem: ProviderError | None


class Research:
    def __init__(
        self,
        db: Database,
        prices: PriceProvider,
        filings: FilingsProvider,
        now: Callable[[], dt.datetime],
    ) -> None:
        self._db = db
        self._filings_provider = filings
        self._now = now
        self._prices = CachedSource(
            load=lambda symbol: db.load_prices(prices.source, symbol),
            fetch=prices.get_bars,
            save=self._save_prices,
            now=now,
        )
        self._filings = CachedSource(
            load=lambda symbol: db.load_filings(filings.source, symbol),
            fetch=filings.get_filings,
            save=lambda found: db.save_filings(found, now() + FILINGS_LIFETIME),
            now=now,
        )
        self._income: SingleFlight[IncomeStatement] = SingleFlight()

    def prices(self, symbol: Symbol) -> Lookup[PriceSeries]:
        lookup = self._prices.get(symbol)
        return replace(lookup, behind=self._is_behind(lookup.value))

    def filings(self, symbol: Symbol) -> Lookup[FilingsSnapshot]:
        return self._filings.get(symbol)

    def income(self, symbol: Symbol) -> IncomeLookup:
        """The latest 10-K's statement, or the 10-K alone if it does not match."""
        lookup = self._filings.get(symbol)
        annual = next((f for f in lookup.value.filings if f.form == "10-K"), None)
        if annual is None:
            raise ProviderError(
                "no_annual_report", f"No 10-K found for {symbol} in the last 18 months."
            )
        statement = self._db.load_income(symbol, annual.filing_id)
        if statement is None:
            try:
                statement = self._income.do(
                    annual.filing_id, lambda: self._fetch_income(symbol, annual)
                )
            except ProviderError as error:
                return IncomeLookup(annual, None, error)
        return IncomeLookup(annual, statement, lookup.problem)

    def _fetch_income(self, symbol: Symbol, filing: Filing) -> IncomeStatement:
        statement = self._filings_provider.get_income(symbol, filing)
        self._db.save_income(statement)
        return statement

    def _save_prices(self, series: PriceSeries) -> None:
        saved = self._db.load_prices(series.source, series.symbol)
        if saved and series.as_of < saved.value.as_of:
            raise ProviderError(
                "invalid_data", "The price source returned older data than we have."
            )
        now = self._now()
        # If the newest session is not there yet, look again soon. A demo series
        # is always old, and checking it costs nothing.
        self._db.save_prices(
            series,
            now + LATE_RELEASE_RETRY if self._is_behind(series) else next_release(now),
        )

    def _is_behind(self, series: PriceSeries) -> bool:
        return series.as_of < latest_released_session(self._now())
