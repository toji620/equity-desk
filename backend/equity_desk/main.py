"""Application factory. Run with `uvicorn --factory equity_desk.main:create_app`."""

import os

from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware

from equity_desk.config import Mode, Settings, load_settings
from equity_desk.db import Database
from equity_desk.models import Problem, Symbol
from equity_desk.providers.base import (
    FilingsProvider,
    PriceProvider,
    ProviderError,
)
from equity_desk.providers.demo import DemoFilingsProvider, DemoPriceProvider
from equity_desk.providers.massive import MassivePriceProvider
from equity_desk.providers.sec import SecFilingsProvider
from equity_desk.routes import health, symbols, watchlist
from equity_desk.services.budget import RequestBudget
from equity_desk.services.cache import utc_now
from equity_desk.services.research import Research

HTTP_STATUS = {"quota": 429, "not_configured": 503, "no_annual_report": 404}


def create_providers(settings: Settings) -> tuple[PriceProvider, FilingsProvider]:
    if settings.mode is Mode.DEMO:
        return DemoPriceProvider(), DemoFilingsProvider()
    return (
        MassivePriceProvider(settings.massive_api_key, utc_now, RequestBudget()),
        SecFilingsProvider(
            settings.sec_contact, settings.data_dir / "openbb-sec", utc_now
        ),
    )


def create_app(
    settings: Settings | None = None,
    providers: tuple[PriceProvider, FilingsProvider] | None = None,
) -> FastAPI:
    settings = settings or load_settings(os.environ)
    prices, filings = providers or create_providers(settings)
    db = Database(settings.database_path)
    research = Research(db, prices, filings, utc_now)

    app = FastAPI(title="Equity Desk", version="0.1.0")
    # Stops another website from reaching this API through a borrowed hostname.
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=["127.0.0.1", "localhost"])
    app.include_router(health.create_router(settings), prefix="/api/v1")
    app.include_router(watchlist.create_router(db), prefix="/api/v1")
    app.include_router(symbols.create_router(research, settings.mode), prefix="/api/v1")

    @app.exception_handler(ProviderError)
    def provider_error(_: Request, error: ProviderError) -> JSONResponse:
        problem = symbols.to_problem(error)
        assert problem is not None
        return JSONResponse(
            problem.model_dump(),
            status_code=HTTP_STATUS.get(error.code, 502),
            headers={"Retry-After": str(error.retry_after)}
            if error.retry_after
            else None,
        )

    @app.exception_handler(symbols.UnknownSymbol)
    def unknown_symbol(_: Request, __: symbols.UnknownSymbol) -> JSONResponse:
        problem = Problem(
            code="unknown_symbol",
            message=f"Unknown symbol. Supported symbols: {', '.join(Symbol)}.",
        )
        return JSONResponse(problem.model_dump(), status_code=404)

    return app
