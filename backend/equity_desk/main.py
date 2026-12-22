"""Application factory. Run with `uvicorn --factory equity_desk.main:create_app`."""

import os

from fastapi import FastAPI

from equity_desk.config import Mode, Settings, load_settings
from equity_desk.providers.demo import DemoPriceProvider
from equity_desk.routes import bars, health


def create_app(settings: Settings | None = None) -> FastAPI:
    settings = settings or load_settings(os.environ)
    if settings.mode is Mode.LIVE:
        # Refuse to start rather than show invented prices as if they were live.
        raise RuntimeError("Live mode is not built yet. Set EQUITY_DESK_MODE=demo.")

    app = FastAPI(title="Equity Desk", version="0.1.0")
    app.include_router(health.create_router(settings), prefix="/api/v1")
    app.include_router(bars.create_router(DemoPriceProvider()), prefix="/api/v1")
    return app
