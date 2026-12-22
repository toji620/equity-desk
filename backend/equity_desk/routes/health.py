from fastapi import APIRouter

from equity_desk.config import Settings
from equity_desk.models import HealthResponse


def create_router(settings: Settings) -> APIRouter:
    router = APIRouter()

    @router.get("/health")
    def health() -> HealthResponse:
        return HealthResponse(status="ok", mode=settings.mode)

    return router
