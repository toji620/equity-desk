"""The app's own data shapes, shared by providers and routes."""

import datetime as dt
from enum import StrEnum
from itertools import pairwise
from typing import Literal, Self

from pydantic import AwareDatetime, BaseModel, Field, computed_field, model_validator


class Symbol(StrEnum):
    AAPL = "AAPL"
    MSFT = "MSFT"
    NVDA = "NVDA"
    AMD = "AMD"
    GOOGL = "GOOGL"


class Bar(BaseModel):
    """One session's close. `date` is the New York session date."""

    date: dt.date
    close: float = Field(gt=0, allow_inf_nan=False)


class PriceSeries(BaseModel):
    """What every price provider returns. Invalid data cannot be constructed."""

    symbol: Symbol
    currency: Literal["USD"]
    source: str
    basis: Literal["split_adjusted"]
    fetched_at: AwareDatetime
    bars: list[Bar] = Field(min_length=1)

    @model_validator(mode="after")
    def dates_must_ascend(self) -> Self:
        if any(a.date >= b.date for a, b in pairwise(self.bars)):
            raise ValueError("bar dates must be unique and ascending")
        return self

    @computed_field  # type: ignore[prop-decorator]
    @property
    def as_of(self) -> dt.date:
        """The latest session in the series, not the time it was fetched."""
        return self.bars[-1].date


class BarsResponse(PriceSeries):
    """A price series plus how far the reader should trust its freshness."""

    status: Literal["demo"]


class HealthResponse(BaseModel):
    status: Literal["ok"]
    mode: str
