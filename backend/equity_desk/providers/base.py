"""The interfaces a data source must satisfy."""

from typing import Protocol

from equity_desk.models import (
    Filing,
    FilingsSnapshot,
    IncomeStatement,
    PriceSeries,
    Symbol,
)


class ProviderError(Exception):
    """A failure the user should see. The message must never contain secrets."""

    def __init__(self, code: str, message: str, retry_after: int | None = None) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.retry_after = retry_after


class PriceProvider(Protocol):
    source: str

    def get_bars(self, symbol: Symbol) -> PriceSeries:
        """Return about 400 calendar days of daily closes, oldest first."""
        ...


class FilingsProvider(Protocol):
    source: str

    def get_filings(self, symbol: Symbol) -> FilingsSnapshot:
        """Return about 18 months of 10-K, 10-Q and 8-K filings, newest first."""
        ...

    def get_income(self, symbol: Symbol, filing: Filing) -> IncomeStatement:
        """Return the annual income statement inside one 10-K."""
        ...
