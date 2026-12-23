"""The app's own data shapes, shared by providers, services and routes."""

import datetime as dt
from enum import StrEnum
from itertools import pairwise
from typing import Literal, Self
from urllib.parse import urlsplit

from pydantic import (
    AwareDatetime,
    BaseModel,
    Field,
    computed_field,
    field_validator,
    model_validator,
)


class Symbol(StrEnum):
    AAPL = "AAPL"
    MSFT = "MSFT"
    NVDA = "NVDA"
    AMD = "AMD"
    GOOGL = "GOOGL"


Status = Literal["demo", "fresh", "stale"]


class Problem(BaseModel):
    """Why something could not be fetched, in words fit for the screen."""

    code: str
    message: str
    retry_after: int | None = None


# Prices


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
    status: Status
    problem: Problem | None


# Filings


def is_sec_url(url: str) -> bool:
    """Compare the parsed hostname, so sec.gov.example.com does not pass."""
    try:
        parts = urlsplit(url)
        host, port = parts.hostname or "", parts.port
    except ValueError:
        return False
    return (
        parts.scheme == "https"
        and (host == "sec.gov" or host.endswith(".sec.gov"))
        and parts.username is None
        and port in (None, 443)
    )


class Filing(BaseModel):
    filing_id: str = Field(min_length=1)
    form: Literal["10-K", "10-Q", "8-K"]
    filing_date: dt.date
    # The end of the period the report covers, when the source gives one.
    report_date: dt.date | None
    # None only for invented demo filings, which have no document.
    url: str | None

    @field_validator("url")
    @classmethod
    def url_must_be_on_sec_gov(cls, url: str | None) -> str | None:
        if url is not None and not is_sec_url(url):
            raise ValueError("filing links must be HTTPS links on sec.gov")
        return url


class FilingsSnapshot(BaseModel):
    """Every supported filing found between two dates, newest first."""

    symbol: Symbol
    source: str
    fetched_at: AwareDatetime
    searched_from: dt.date
    searched_to: dt.date
    filings: list[Filing]

    @model_validator(mode="after")
    def ids_must_be_unique(self) -> Self:
        if len({f.filing_id for f in self.filings}) != len(self.filings):
            raise ValueError("filing ids must be unique")
        return self


class FilingsResponse(FilingsSnapshot):
    status: Status
    problem: Problem | None


# Income statement


class Period(BaseModel):
    start: dt.date
    end: dt.date


class IncomeRow(BaseModel):
    """One line of the statement. A heading has no unit and no values."""

    label: str = Field(min_length=1)
    unit: str | None
    values: list[float | None]


class IncomeStatement(BaseModel):
    symbol: Symbol
    source: str
    fetched_at: AwareDatetime
    filing: Filing
    periods: list[Period] = Field(min_length=1)
    rows: list[IncomeRow] = Field(min_length=1)

    @model_validator(mode="after")
    def must_match_its_filing(self) -> Self:
        if self.periods[0].end != self.filing.report_date:
            raise ValueError("latest period does not match the filing")
        for row in self.rows:
            if row.values and len(row.values) != len(self.periods):
                raise ValueError("each row needs one value per period")
            if any(v is not None for v in row.values) and not row.unit:
                raise ValueError("a value has no unit")
        return self


class IncomeResponse(BaseModel):
    symbol: Symbol
    status: Status
    filing: Filing
    # None when the figures could not be matched to the filing.
    statement: IncomeStatement | None
    problem: Problem | None


# Watchlist and health


class SavedPrice(BaseModel):
    date: dt.date
    close: float
    currency: Literal["USD"]
    source: str


class WatchlistItem(BaseModel):
    symbol: Symbol
    saved_price: SavedPrice | None
    # Up to 30 sessions ending with the saved price, oldest first.
    recent: list[Bar]


class WatchlistResponse(BaseModel):
    items: list[WatchlistItem]


class HealthResponse(BaseModel):
    status: Literal["ok"]
    mode: str
