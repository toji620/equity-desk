"""Acceptance test 05: saved once, removed for good, no downloads."""

from pathlib import Path

from fastapi.testclient import TestClient

from equity_desk.config import Mode, Settings
from equity_desk.main import create_app
from tests.conftest import LOCAL

URL = "/api/v1/watchlist"


def symbols(client: TestClient) -> list[str]:
    return [item["symbol"] for item in client.get(URL).json()["items"]]


def restart(tmp_path: Path) -> TestClient:
    settings = Settings(mode=Mode.DEMO, data_dir=tmp_path)
    return TestClient(create_app(settings), base_url=LOCAL)


def test_starts_with_five_symbols_and_no_prices(client: TestClient) -> None:
    items = client.get(URL).json()["items"]
    assert [i["symbol"] for i in items] == ["AAPL", "MSFT", "NVDA", "AMD", "GOOGL"]
    assert all(item["saved_price"] is None for item in items)


def test_adding_twice_saves_once_across_a_restart(tmp_path: Path) -> None:
    client = restart(tmp_path)
    client.delete(f"{URL}/AMD")
    first = client.put(f"{URL}/AMD")
    assert client.put(f"{URL}/AMD").json() == first.json()
    assert symbols(restart(tmp_path)) == ["AAPL", "MSFT", "NVDA", "GOOGL", "AMD"]


def test_removed_symbols_stay_removed_after_a_restart(tmp_path: Path) -> None:
    client = restart(tmp_path)
    for _ in range(2):
        assert client.delete(f"{URL}/AMD").status_code == 200
    assert "AMD" not in symbols(restart(tmp_path))


def test_an_emptied_list_stays_empty(tmp_path: Path) -> None:
    client = restart(tmp_path)
    for symbol in symbols(client):
        client.delete(f"{URL}/{symbol}")
    assert symbols(restart(tmp_path)) == []


def test_shows_the_saved_price_after_a_symbol_is_opened(client: TestClient) -> None:
    client.get("/api/v1/AAPL/bars")
    prices = {i["symbol"]: i["saved_price"] for i in client.get(URL).json()["items"]}
    assert prices["AAPL"] == {
        "date": "2026-06-30",
        "close": 210.0,
        "currency": "USD",
        "source": "demo",
    }
    assert prices["MSFT"] is None


def test_unknown_symbols_are_refused(client: TestClient) -> None:
    assert client.put(f"{URL}/TSLA").status_code == 404
    assert client.delete(f"{URL}/WATCH").status_code == 404


def test_recent_closes_come_only_from_saved_prices(client: TestClient) -> None:
    bars = client.get("/api/v1/AAPL/bars").json()["bars"]
    recent = {i["symbol"]: i["recent"] for i in client.get(URL).json()["items"]}
    assert recent["AAPL"] == bars[-30:]
    assert recent["MSFT"] == []
