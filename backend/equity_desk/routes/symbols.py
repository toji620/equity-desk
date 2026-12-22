"""Prices, filings and income statements for one company."""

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

    def status(problem: ProviderError | None, behind: bool = False) -> Status:
        if mode is Mode.DEMO:
            return "demo"
        return "stale" if problem or behind else "fresh"

    # Plain functions, so FastAPI runs each in a thread and slow sources do not
    # block other requests.

    @router.get("/{symbol}/bars")
    def bars(symbol: KnownSymbol) -> BarsResponse:
        found = research.prices(symbol)
        return BarsResponse(
            **found.value.model_dump(exclude={"as_of"}),
            status=status(found.problem, found.behind),
            problem=to_problem(found.problem),
        )

    @router.get("/{symbol}/filings")
    def filings(symbol: KnownSymbol) -> FilingsResponse:
        """About 18 months, which covers a year of prices that end before today."""
        found = research.filings(symbol)
        return FilingsResponse(
            **found.value.model_dump(),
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
