"""The saved list. PUT and DELETE can be repeated with the same result."""

from fastapi import APIRouter

from equity_desk.db import Database
from equity_desk.models import WatchlistItem, WatchlistResponse
from equity_desk.routes.symbols import KnownSymbol
from equity_desk.services.cache import utc_now


def create_router(db: Database) -> APIRouter:
    router = APIRouter()

    def current() -> WatchlistResponse:
        return WatchlistResponse(
            items=[
                WatchlistItem(
                    symbol=symbol, saved_price=price, recent=db.recent_bars(symbol)
                )
                for symbol, price in db.watchlist()
            ]
        )

    @router.get("/watchlist")
    def read() -> WatchlistResponse:
        """Saved prices only. This never contacts a source."""
        return current()

    @router.put("/watchlist/{symbol}")
    def add(symbol: KnownSymbol) -> WatchlistResponse:
        db.add_to_watchlist(symbol, utc_now())
        return current()

    @router.delete("/watchlist/{symbol}")
    def remove(symbol: KnownSymbol) -> WatchlistResponse:
        db.remove_from_watchlist(symbol)
        return current()

    return router
