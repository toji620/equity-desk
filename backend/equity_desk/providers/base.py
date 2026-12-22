"""The interface a price source must satisfy."""

from typing import Protocol

from equity_desk.models import PriceSeries, Symbol


class PriceProvider(Protocol):
    def get_bars(self, symbol: Symbol) -> PriceSeries:
        """Return about 400 calendar days of daily closes, oldest first."""
        ...
