from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from equity_desk.config import Mode, Settings
from equity_desk.main import create_app
from equity_desk.providers.demo import DemoFilingsProvider, DemoPriceProvider
from tests.conftest import LOCAL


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
        "problem": None,
    }
    assert bars[-1]["date"] == body["as_of"]
    assert set(bars[0]) == {"date", "close"}


def test_symbol_is_case_insensitive(client: TestClient) -> None:
    assert client.get("/api/v1/aapl/bars").json()["symbol"] == "AAPL"


def test_unknown_symbol_lists_the_supported_ones(client: TestClient) -> None:
    response = client.get("/api/v1/TSLA/bars")
    assert response.status_code == 404
    assert response.json()["message"] == (
        "Unknown symbol. Supported symbols: AAPL, MSFT, NVDA, AMD, GOOGL."
    )


def test_filings_cover_18_months_newest_first(client: TestClient) -> None:
    body = client.get("/api/v1/AAPL/filings").json()
    dates = [filing["filing_date"] for filing in body["filings"]]
    assert body["searched_from"] == "2024-12-27"
    assert dates == sorted(dates, reverse=True)
    assert dates.count("2026-04-30") == 2


def test_income_comes_from_the_latest_annual_report(client: TestClient) -> None:
    body = client.get("/api/v1/NVDA/income").json()
    assert body["filing"]["form"] == "10-K"
    assert body["filing"]["filing_date"] == "2026-02-05"
    assert body["statement"]["periods"][0]["end"] == body["filing"]["report_date"]
    assert body["problem"] is None


def test_live_mode_without_keys_fails_and_never_shows_demo_data(tmp_path: Path) -> None:
    app = create_app(Settings(mode=Mode.LIVE, data_dir=tmp_path))
    client = TestClient(app, base_url=LOCAL)
    for path, name in [("bars", "MASSIVE_API_KEY"), ("filings", "SEC_CONTACT")]:
        response = client.get(f"/api/v1/AAPL/{path}")
        assert response.status_code == 503
        assert response.json()["code"] == "not_configured"
        assert name in response.json()["message"]


def test_demo_and_live_use_different_files(tmp_path: Path) -> None:
    demo = Settings(mode=Mode.DEMO, data_dir=tmp_path).database_path
    assert demo != Settings(mode=Mode.LIVE, data_dir=tmp_path).database_path


def test_other_hostnames_are_refused(demo: Settings) -> None:
    client = TestClient(create_app(demo), base_url="http://example.com")
    assert client.get("/api/v1/health").status_code == 400


def test_live_prices_behind_the_latest_session_are_stale(tmp_path: Path) -> None:
    # The demo series ends on a fixed past date, so it stands in for a source
    # that has stopped updating.
    live = Settings(mode=Mode.LIVE, data_dir=tmp_path)
    app = create_app(live, (DemoPriceProvider(), DemoFilingsProvider()))
    body = TestClient(app, base_url=LOCAL).get("/api/v1/AAPL/bars").json()
    assert (body["status"], body["problem"]) == ("stale", None)
