"""Prices, filings and income statements for one company."""

import calendar
import datetime as dt
from typing import Annotated

from fastapi import APIRouter, Depends

from equity_desk.config import Mode
from equity_desk.models import (
    BarsResponse,
    FilingsResponse,
    IncomeResponse,
    Problem,
    Status,
    Symbol,
)
from equity_desk.providers.base import ProviderError
from equity_desk.services.research import Research


class UnknownSymbol(Exception):
    pass


def known_symbol(symbol: str) -> Symbol:
    try:
        return Symbol(symbol.upper())
    except ValueError:
        raise UnknownSymbol from None


KnownSymbol = Annotated[Symbol, Depends(known_symbol)]


def create_router(research: Research, mode: Mode) -> APIRouter:
    router = APIRouter()

    def status(problem: ProviderError | None) -> Status:
        if mode is Mode.DEMO:
            return "demo"
        return "stale" if problem else "fresh"

    # Plain functions, so FastAPI runs each in a thread and slow sources do not
    # block other requests.

    @router.get("/{symbol}/bars")
    def bars(symbol: KnownSymbol) -> BarsResponse:
        found = research.prices(symbol)
        return BarsResponse(
            **found.value.model_dump(exclude={"as_of"}),
            status=status(found.problem),
            problem=to_problem(found.problem),
        )

    @router.get("/{symbol}/filings")
    def filings(symbol: KnownSymbol) -> FilingsResponse:
        """One year. The saved snapshot is longer, to be sure of finding a 10-K."""
        found = research.filings(symbol)
        since = _a_year_before(found.value.searched_to)
        recent = [f for f in found.value.filings if f.filing_date >= since]
        return FilingsResponse(
            **found.value.model_dump(exclude={"filings", "searched_from"}),
            searched_from=since,
            filings=recent,
            status=status(found.problem),
            problem=to_problem(found.problem),
        )

    @router.get("/{symbol}/income")
    def income(symbol: KnownSymbol) -> IncomeResponse:
        found = research.income(symbol)
        return IncomeResponse(
            symbol=symbol,
            status=status(found.problem),
            filing=found.filing,
            statement=found.statement,
            problem=to_problem(found.problem),
        )

    return router


def to_problem(error: ProviderError | None) -> Problem | None:
    if error is None:
        return None
    return Problem(
        code=error.code, message=error.message, retry_after=error.retry_after
    )


def _a_year_before(day: dt.date) -> dt.date:
    last = calendar.monthrange(day.year - 1, day.month)[1]
    return day.replace(year=day.year - 1, day=min(day.day, last))
