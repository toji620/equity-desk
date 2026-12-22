from fastapi import APIRouter, HTTPException

from equity_desk.models import BarsResponse, Symbol
from equity_desk.providers.base import PriceProvider


def create_router(prices: PriceProvider) -> APIRouter:
    router = APIRouter()

    @router.get("/{symbol}/bars")
    def bars(symbol: str) -> BarsResponse:
        try:
            known = Symbol(symbol.upper())
        except ValueError:
            supported = ", ".join(Symbol)
            raise HTTPException(
                status_code=404,
                detail=f"Unknown symbol. Supported symbols: {supported}.",
            ) from None
        series = prices.get_bars(known)
        return BarsResponse(
            **series.model_dump(exclude={"as_of"}),
            status="demo",
        )

    return router
