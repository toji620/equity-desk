"""The SEC adapter, against synthetic rows with OpenBB's field names."""

import datetime as dt
from pathlib import Path
from types import SimpleNamespace
from typing import Any

import pytest

from equity_desk.models import Filing, IncomeStatement, Symbol, is_sec_url
from equity_desk.providers.base import ProviderError
from equity_desk.providers.sec import (
    COMPREHENSIVE_INCOME,
    SecFilingsProvider,
    match_facts,
)
from tests.conftest import Clock

URL = "https://www.sec.gov/Archives/edgar/data/1/000000000026000001/synthetic.htm"
ANNUAL = Filing(
    filing_id="0000000000-26-000001",
    form="10-K",
    filing_date=dt.date(2026, 2, 5),
    report_date=dt.date(2025, 12, 31),
    url=URL,
)


def filing_row(number: int, form: str, filed: str, **changes: Any) -> SimpleNamespace:
    row = {
        "accession_number": f"0000000000-26-{number:06}",
        "report_type": form,
        "filing_date": dt.date.fromisoformat(filed),
        "report_date": None,
        "report_url": URL,
    }
    return SimpleNamespace(**(row | changes))


def figure(
    order: int, label: str, year: int, value: float | None, **changes: Any
) -> SimpleNamespace:
    row = {
        "order": order,
        "tag": f"synthetic_{order}",
        "label": label,
        "unit": "USD",
        "value": value,
        "context_ref": f"c-{year}",
        "period_beginning": f"{year}-01-01",
        "period_ending": f"{year}-12-31 -- 12 Months Ended",
    }
    return SimpleNamespace(**(row | changes))


def source(
    clock: Clock, tmp_path: Path, rows: list[Any], contact: str = "Synthetic test"
) -> tuple[SecFilingsProvider, list[dict[str, Any]]]:
    queries: list[dict[str, Any]] = []

    def fetch(query: dict[str, Any]) -> list[Any]:
        queries.append(query)
        return list(rows)

    return SecFilingsProvider(contact, tmp_path, clock, fetch, fetch), queries


def income(clock: Clock, tmp_path: Path, rows: list[Any]) -> IncomeStatement:
    return source(clock, tmp_path, rows)[0].get_income(Symbol.AAPL, ANNUAL)


def test_keeps_supported_forms_newest_first(clock: Clock, tmp_path: Path) -> None:
    rows = [
        filing_row(1, "10-K", "2026-02-05"),
        filing_row(2, "4", "2026-03-01"),
        filing_row(3, "8-K", "2026-04-30"),
        filing_row(4, "10-Q", "2026-04-30"),
        filing_row(5, "10-K/A", "2026-05-01"),
    ]
    provider, queries = source(clock, tmp_path, rows)
    found = provider.get_filings(Symbol.AAPL)
    assert [f.form for f in found.filings] == ["10-Q", "8-K", "10-K"]
    assert len(queries) == 1
    assert (found.searched_to - found.searched_from).days == 550


def test_looks_further_back_when_the_recent_list_has_no_10k(
    clock: Clock, tmp_path: Path
) -> None:
    provider, queries = source(clock, tmp_path, [filing_row(3, "8-K", "2026-04-30")])
    assert len(provider.get_filings(Symbol.AAPL).filings) == 1
    assert [q.get("form_type") for q in queries] == [None, "10-K"]


def test_a_link_outside_sec_gov_is_refused(clock: Clock, tmp_path: Path) -> None:
    row = filing_row(1, "10-K", "2026-02-05", report_url="https://sec.gov.evil.test/x")
    with pytest.raises(ProviderError) as caught:
        source(clock, tmp_path, [row])[0].get_filings(Symbol.AAPL)
    assert caught.value.code == "invalid_data"


@pytest.mark.parametrize(
    ("url", "ok"),
    [
        ("https://www.sec.gov/a", True),
        ("https://sec.gov/a", True),
        ("http://www.sec.gov/a", False),
        ("https://notsec.gov/a", False),
        ("https://sec.gov.evil.test/a", False),
        ("https://evil.test/sec.gov", False),
        ("https://sec.gov@evil.test/a", False),
        ("https://user@sec.gov/a", False),
        ("https://sec.gov:99999/a", False),
        ("javascript:alert(1)//sec.gov", False),
    ],
)
def test_sec_links(url: str, ok: bool) -> None:
    assert is_sec_url(url) is ok


def test_statement_keeps_order_labels_periods_and_units(
    clock: Clock, tmp_path: Path
) -> None:
    statement = income(
        clock,
        tmp_path,
        [
            figure(1, "Net sales", 2025, 500),
            figure(1, "Net sales", 2024, 400),
            figure(2, "Operating expenses:", 2025, None, unit=None),
            figure(3, "Restructuring", 2024, -7),
            figure(4, "Diluted (in dollars per share)", 2025, 1.5, unit="USDPerShares"),
            # A quarter inside the same filing is not an annual figure.
            figure(1, "Net sales", 2025, 130, period_beginning="2025-10-01"),
        ],
    )
    assert [p.end.year for p in statement.periods] == [2025, 2024]
    assert [(r.label, r.unit, r.values) for r in statement.rows] == [
        ("Net sales", "USD", [500, 400]),
        ("Operating expenses:", None, []),
        ("Restructuring", "USD", [None, -7]),
        ("Diluted (in dollars per share)", "USDPerShares", [1.5, None]),
    ]


@pytest.mark.parametrize(
    "rows",
    [
        [],
        [figure(1, "Net sales", 2024, 400)],  # not the period the filing covers
        [figure(1, "Net sales", 2025, 500, unit=None)],
        [figure(1, "Net sales", 2025, 500, context_ref=None)],
        [figure(1, "", 2025, 500)],
        [figure(1, "Net sales", 2025, 500), figure(1, "Net sales", 2025, 501)],
    ],
)
def test_figures_that_do_not_match_the_filing_are_withheld(
    clock: Clock, tmp_path: Path, rows: list[Any]
) -> None:
    with pytest.raises(ProviderError) as caught:
        income(clock, tmp_path, rows)
    assert caught.value.code == "unmatched"


def test_no_contact_means_no_request(clock: Clock, tmp_path: Path) -> None:
    provider, queries = source(clock, tmp_path, [], contact="")
    with pytest.raises(ProviderError) as caught:
        provider.get_filings(Symbol.AAPL)
    assert caught.value.code == "not_configured"
    assert queries == []


def test_replaces_the_invented_identity_openbb_sends(
    clock: Clock, tmp_path: Path
) -> None:
    definitions = pytest.importorskip(
        "openbb_sec.utils.definitions", reason="needs make setup-live"
    )
    SecFilingsProvider("Synthetic test", tmp_path, clock)._identify()
    assert definitions.HEADERS["User-Agent"] == "Synthetic test"
    assert definitions.SEC_HEADERS["User-Agent"] == "Synthetic test"


def test_openbb_itself_accepts_our_query_and_returns_these_fields(
    clock: Clock, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    """Runs OpenBB's own code on a synthetic SEC reply, with no network."""
    cache = pytest.importorskip("openbb_sec.utils.cache", reason="needs live extra")
    requested: list[str] = []

    async def reply(url: str, **_: Any) -> dict[str, Any]:
        requested.append(url)
        row = {
            "accessionNumber": "0000000000-26-000001",
            "filingDate": "2026-02-05",
            "reportDate": "2025-12-31",
            "acceptanceDateTime": "2026-02-05T21:00:00.000Z",
            "act": "34",
            "form": "10-K",
            "items": "",
            "primaryDocDescription": "10-K",
            "primaryDocument": "synthetic.htm",
            "fileNumber": "000-00000",
            "filmNumber": "0",
            "isInlineXBRL": 1,
            "isXBRL": 1,
            "size": 1,
        }
        return {"filings": {"recent": [row], "files": []}}

    monkeypatch.setattr(cache, "cached_request", reply)
    found = SecFilingsProvider("Synthetic test", tmp_path, clock).get_filings(
        Symbol.AAPL
    )
    assert requested == ["https://data.sec.gov/submissions/CIK0000320193.json"]
    [filing] = found.filings
    assert filing.filing_id == "0000000000-26-000001"
    assert filing.report_date == dt.date(2025, 12, 31)
    assert filing.url and filing.url.endswith("/000000000026000001/synthetic.htm")


def test_one_line_with_different_tags_stays_one_line(
    clock: Clock, tmp_path: Path
) -> None:
    rows = [
        figure(1, "Net sales", 2025, 500, tag="a"),
        figure(1, "Net sales", 2024, 400, tag="b"),
        figure(2, "Restructuring", 2025, 9, tag="c"),
        figure(2, "Restructuring", 2024, None, tag="d", unit=None),
    ]
    lines = income(clock, tmp_path, rows).rows
    assert [(line.label, line.values) for line in lines] == [
        ("Net sales", [500, 400]),
        ("Restructuring", [9, None]),
    ]


def fact(start: str, value: str = "500", **changes: Any) -> dict[str, Any]:
    row = {"context_ref": "c-1", "start": start, "end": "2025-09-27", "value": value}
    return row | changes


def lost_period() -> SimpleNamespace:
    """A 52-week year as OpenBB returns it, with a start it guessed."""
    return figure(
        1,
        "Net sales",
        2025,
        500,
        tag="t",
        context_ref=None,
        period_beginning="2025-09-01",
        period_ending="2025-09-27 -- 12 Months Ended",
    )


@pytest.mark.parametrize(
    ("facts", "start"),
    [
        ([fact("2024-09-29")], "2024-09-29"),
        ([fact("2024-09-22")], "2024-09-22"),  # 53 weeks
        ([fact("2024-09-29", "-500")], "2024-09-29"),
        ([fact("2024-09-29"), fact("2025-06-29")], "2024-09-29"),
        ([fact("2024-09-29"), fact("2024-09-28")], None),  # they disagree
        ([fact("2024-09-29", "501")], None),
        ([fact("2025-06-29")], None),  # a quarter
        ([fact("2024-09-29", end="2025-09-26")], None),
        ([fact("2024-09-29", dimensions={"segment": "x"})], "2024-09-29"),
        (
            [fact("2024-09-29"), fact("2024-09-29", dimensions={"segment": "x"})],
            "2024-09-29",
        ),
        ([], None),
    ],
)
def test_a_lost_period_comes_only_from_facts_that_agree(
    facts: list[dict[str, Any]], start: str | None
) -> None:
    row = lost_period()
    match_facts([row], {"t": {"context": facts}})
    assert (row.period_beginning if row.context_ref else None) == start


def test_a_52_week_year_loads_through_openbb(
    clock: Clock, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    financials = pytest.importorskip(
        "openbb_sec.models.sec_financials", reason="needs live extra"
    )
    pandas = pytest.importorskip("pandas")
    statements = financials.FinancialStatements
    assert "_instance" in statements.__private_attributes__

    class Parsed:
        _instance = {"t": {"context": [fact("2024-09-29")]}}

        def get_statement(self, _: str) -> tuple[Any, None]:
            return pandas.DataFrame([vars(lost_period())]), None

    monkeypatch.setattr(statements, "from_url", lambda *_: Parsed())
    filing = ANNUAL.model_copy(update={"report_date": dt.date(2025, 9, 27)})
    statement = SecFilingsProvider("Synthetic test", tmp_path, clock).get_income(
        Symbol.AAPL, filing
    )
    assert statement.periods[0].start == dt.date(2024, 9, 29)
    assert statement.rows[0].values == [500]


def test_an_empty_openbb_answer_keeps_the_filings_already_found(
    clock: Clock, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    filings = pytest.importorskip(
        "openbb_sec.models.company_filings", reason="needs live extra"
    )
    errors = pytest.importorskip("openbb_core.provider.utils.errors")

    async def reply(query: dict[str, Any], _: Any) -> list[Any]:
        if "form_type" in query:
            raise errors.EmptyDataError("none")
        return [filing_row(3, "8-K", "2026-04-30")]

    monkeypatch.setattr(filings.SecCompanyFilingsFetcher, "fetch_data", reply)
    provider = SecFilingsProvider("Synthetic test", tmp_path, clock)
    assert len(provider.get_filings(Symbol.AAPL).filings) == 1


@pytest.mark.parametrize(
    ("shown", "stated", "expected"),
    [
        (18_000_000.0, ["18.00", "18"], 18.0),
        (-2_630.0, ["-2.63"], -2.63),
        (4.9, ["4.90"], 4.9),
        (18_000_000.0, ["18.00", "17.00"], None),  # the filing disagrees
        (18_000_001.0, ["18.00"], None),
        (18.5, ["18.00"], None),
    ],
)
@pytest.mark.parametrize("context_ref", ["c-1", None])
def test_per_share_figures_must_match_the_filing(
    context_ref: str | None, shown: float, stated: list[str], expected: float | None
) -> None:
    row = figure(
        1,
        "Basic",
        2025,
        shown,
        tag="t",
        unit="USDPerShares",
        context_ref=context_ref,
        period_beginning="2024-09-29",
        period_ending="2025-09-27 -- 12 Months Ended",
    )
    facts = [fact("2024-09-29", value) for value in stated]
    match_facts([row], {"t": {"context": facts}})
    assert (row.value if row.context_ref else None) == expected


def test_only_per_share_figures_are_rescaled() -> None:
    row = lost_period()
    row.context_ref, row.period_beginning = "c-1", "2024-09-29"
    match_facts([row], {"t": {"context": [fact("2024-09-29", "0.0005")]}})
    assert row.context_ref is None
    assert row.value == 500


def test_an_appended_comprehensive_income_statement_is_dropped(
    clock: Clock, tmp_path: Path
) -> None:
    heading = figure(2, "Heading", 2025, None, unit=None, tag=COMPREHENSIVE_INCOME)
    untraceable = figure(3, "Net change", 2025, 7, tag=None, context_ref=None)
    rows = [figure(1, "Net sales", 2025, 500), heading, untraceable]
    assert [r.label for r in income(clock, tmp_path, rows).rows] == ["Net sales"]

    combined = [heading, figure(3, "Net sales", 2025, 500)]
    lines = income(clock, tmp_path, combined).rows
    assert [line.label for line in lines] == ["Heading", "Net sales"]


@pytest.mark.parametrize(("stated", "repaired"), [("1.00", True), ("1.10", False)])
def test_a_per_share_figure_taken_for_a_share_count(
    clock: Clock, tmp_path: Path, stated: str, repaired: bool
) -> None:
    per_share = {"tag": "eps", "unit": "USDPerShares"}
    rows = [
        figure(1, "Diluted", 2025, 2.61, **per_share),
        figure(1, "Diluted", 2024, 1_000_000.0, tag="other", unit="shares"),
        figure(1, "Diluted", 2023, 0.53, **per_share),
    ]

    def year(number: int, value: str) -> dict[str, Any]:
        return fact(
            f"{number}-01-01", value, end=f"{number}-12-31", context_ref=f"c-{number}"
        )

    eps = [year(2025, "2.61"), year(2024, stated), year(2023, "0.53")]
    match_facts(
        rows,
        {"eps": {"context": eps}, "other": {"context": [year(2024, "1000000")]}},
    )
    if repaired:
        [line] = income(clock, tmp_path, rows).rows
        assert (line.values, line.unit) == ([2.61, 1.0, 0.53], "USDPerShares")
    else:
        with pytest.raises(ProviderError):
            income(clock, tmp_path, rows)
