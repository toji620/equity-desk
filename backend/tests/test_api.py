import pytest
from fastapi.testclient import TestClient

from equity_desk.config import Mode, Settings
from equity_desk.main import create_app


@pytest.fixture
def client() -> TestClient:
    return TestClient(create_app(Settings(mode=Mode.DEMO)))


def test_health_reports_the_mode(client: TestClient) -> None:
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok", "mode": "demo"}


@pytest.mark.parametrize("symbol", ["AAPL", "MSFT", "NVDA", "AMD", "GOOGL"])
def test_bars_are_labelled_with_source_date_and_unit(
    client: TestClient, symbol: str
) -> None:
    body = client.get(f"/api/v1/{symbol}/bars").json()
    bars = body.pop("bars")
    assert body == {
        "symbol": symbol,
        "currency": "USD",
        "source": "demo",
        "basis": "split_adjusted",
        "status": "demo",
        "as_of": "2026-06-30",
        "fetched_at": "2026-07-01T01:00:00Z",
    }
    assert bars[-1]["date"] == body["as_of"]
    assert set(bars[0]) == {"date", "close"}


def test_symbol_is_case_insensitive(client: TestClient) -> None:
    assert client.get("/api/v1/aapl/bars").json()["symbol"] == "AAPL"


def test_unknown_symbol_lists_the_supported_ones(client: TestClient) -> None:
    response = client.get("/api/v1/TSLA/bars")
    assert response.status_code == 404
    assert response.json()["detail"] == (
        "Unknown symbol. Supported symbols: AAPL, MSFT, NVDA, AMD, GOOGL."
    )


def test_live_mode_refuses_to_start() -> None:
    with pytest.raises(RuntimeError, match="Live mode is not built yet"):
        create_app(Settings(mode=Mode.LIVE))
