"""SEC filings and income statements through OpenBB's SEC provider.

OpenBB is optional: `make setup-live` installs it. It is imported inside the
functions that need it so that demo mode runs without it.
"""

import asyncio
import datetime as dt
import os
from collections.abc import Callable
from pathlib import Path
from types import SimpleNamespace
from typing import Any

from pydantic import ValidationError

from equity_desk.models import (
    Filing,
    FilingsSnapshot,
    IncomeRow,
    IncomeStatement,
    Period,
    Symbol,
)
from equity_desk.providers.base import ProviderError
from equity_desk.services.market import NEW_YORK

# Passing the SEC's company number saves OpenBB a download of every company.
CIK = {
    Symbol.AAPL: "320193",
    Symbol.MSFT: "789019",
    Symbol.NVDA: "1045810",
    Symbol.AMD: "2488",
    Symbol.GOOGL: "1652044",
}
FORMS = ("10-K", "10-Q", "8-K")
HISTORY = dt.timedelta(days=550)

type Fetch = Callable[[dict[str, Any]], list[Any]]


class SecFilingsProvider:
    source = "sec"

    def __init__(
        self,
        contact: str,
        cache_dir: Path,
        now: Callable[[], dt.datetime],
        fetch_filings: Fetch | None = None,
        fetch_statement: Fetch | None = None,
    ) -> None:
        self._contact = contact
        self._now = now
        self._fetch_filings = fetch_filings or self._openbb_filings
        self._fetch_statement = fetch_statement or self._openbb_statement
        os.environ.setdefault("OPENBB_SEC_CACHE_DIR", str(cache_dir))
        os.environ.setdefault("OPENBB_SEC_CACHE_SIZE_LIMIT", "200MB")

    def get_filings(self, symbol: Symbol) -> FilingsSnapshot:
        fetched_at = self._now()
        today = fetched_at.astimezone(NEW_YORK).date()
        since = today - HISTORY
        query: dict[str, Any] = {
            "cik": CIK[symbol],
            "start_date": since,
            "use_cache": False,
        }
        rows = self._call(self._fetch_filings, query)
        if not any(row.report_type == "10-K" for row in rows):
            # A busy company can push its 10-K out of the SEC's recent list.
            # Naming the form makes OpenBB read the older lists as well.
            rows += self._call(self._fetch_filings, query | {"form_type": "10-K"})
        try:
            filings = {
                filing.filing_id: filing
                for filing in (_filing(row) for row in rows if row.report_type in FORMS)
            }
            return FilingsSnapshot(
                symbol=symbol,
                source=self.source,
                fetched_at=fetched_at,
                searched_from=since,
                searched_to=today,
                filings=sorted(
                    filings.values(),
                    key=lambda f: (f.filing_date, f.filing_id),
                    reverse=True,
                ),
            )
        except ValidationError as error:
            raise ProviderError(
                "invalid_data", "The SEC filing list failed our checks."
            ) from error

    def get_income(self, symbol: Symbol, filing: Filing) -> IncomeStatement:
        rows = self._call(
            self._fetch_statement,
            {"symbol": symbol, "url": filing.url, "statement_type": "income"},
        )
        try:
            periods, lines = _statement(rows)
            return IncomeStatement(
                symbol=symbol,
                source=self.source,
                fetched_at=self._now(),
                filing=filing,
                periods=periods,
                rows=lines,
            )
        except ValueError as error:
            raise ProviderError(
                "unmatched",
                "The figures could not be matched to this filing. Read the document.",
            ) from error

    def _call(self, fetch: Fetch, query: dict[str, Any]) -> list[Any]:
        if not self._contact:
            raise ProviderError(
                "not_configured", "Set SEC_CONTACT in .env to load SEC filings."
            )
        try:
            return fetch(query)
        except ImportError as error:
            raise ProviderError(
                "not_configured", "Run make setup-live to install SEC support."
            ) from error
        except Exception as error:
            # OpenBB raises many kinds of error, and none of them are ours.
            raise ProviderError("unavailable", "The SEC request failed.") from error

    def _openbb_filings(self, query: dict[str, Any]) -> list[Any]:
        from openbb_core.provider.utils.errors import EmptyDataError
        from openbb_sec.models.company_filings import SecCompanyFilingsFetcher

        self._identify()
        try:
            return list(asyncio.run(SecCompanyFilingsFetcher.fetch_data(query, {})))
        except EmptyDataError:
            return []

    def _openbb_statement(self, query: dict[str, Any]) -> list[Any]:
        from openbb_sec.models.sec_as_filed_statements import (
            SecAsFiledStatementsFetcher,
        )
        from openbb_sec.models.sec_financials import FinancialStatements

        self._identify()
        found = asyncio.run(SecAsFiledStatementsFetcher.fetch_data(query, {}))
        rows = [SimpleNamespace(**row.model_dump()) for row in found]
        # The same parsed filing, from OpenBB's memory. This attribute is
        # private, so a test checks that it still exists.
        facts = FinancialStatements.from_url(query["url"])._instance
        restore_periods(rows, facts)
        return rows

    def _identify(self) -> None:
        """Replace the invented name and email that OpenBB sends to the SEC."""
        from openbb_sec.utils import definitions

        for headers in (definitions.HEADERS, definitions.SEC_HEADERS):
            headers["User-Agent"] = self._contact


def _filing(row: Any) -> Filing:
    return Filing(
        filing_id=str(row.accession_number or row.report_url),
        form=row.report_type,
        filing_date=row.filing_date,
        report_date=row.report_date,
        url=row.report_url,
    )


def restore_periods(rows: list[Any], facts: dict[str, Any]) -> None:
    """Give figures the period the filing states where OpenBB lost it.

    OpenBB counts calendar months touched, so it sees 29 September 2024 to
    27 September 2025 as 13 months, not 12, and drops the link to the filing.
    That affects every company whose year is 52 or 53 weeks. A period is used
    only if exactly one annual fact has the same tag, end date and size.
    """
    for row in rows:
        if row.value is None or row.context_ref or not row.period_ending:
            continue
        end = str(row.period_ending).split(" -- ")[0]
        matches = {
            fact["start"]: fact["context_ref"]
            for fact in facts.get(row.tag, {}).get("context", [])
            if fact.get("end") == end
            and fact.get("start")
            and fact.get("context_ref")
            and not fact.get("dimensions")
            and _is_annual((_date(fact["start"]), _date(end)))
            and _same_size(fact.get("value"), row.value)
        }
        if len(matches) == 1:
            [(row.period_beginning, row.context_ref)] = matches.items()


def _same_size(fact: Any, shown: Any) -> bool:
    """Ignore the sign, which a statement can flip for presentation."""
    try:
        return abs(float(fact)) == abs(float(shown))
    except (TypeError, ValueError):
        return False


def _statement(rows: list[Any]) -> tuple[list[Period], list[IncomeRow]]:
    """Turn one row per figure into one row per line, with a column per year."""
    figures = [row for row in rows if row.value is not None]
    for row in figures:
        # Without a context OpenBB estimates the period, so do not trust it.
        if not (row.context_ref and row.period_beginning and row.period_ending):
            raise ValueError("a figure has no stated period")
        if not isinstance(row.value, int | float):
            raise ValueError("a figure is not a number")

    annual = sorted(
        {_period(row) for row in figures if _is_annual(_period(row))},
        key=lambda period: period[1],
        reverse=True,
    )
    if not annual:
        raise ValueError("no annual period")

    # OpenBB can give one line different tags in different years, so the position
    # in the statement is what identifies it.
    lines: dict[int, IncomeRow] = {}
    for row in rows:
        if not row.label or row.order is None:
            raise ValueError("a line has no label or position")
        key = row.order
        if row.value is None:
            lines.setdefault(key, IncomeRow(label=row.label, unit=None, values=[]))
            continue
        if _period(row) not in annual:
            continue
        line = lines.get(key)
        if line is None or not line.values:
            line = IncomeRow(
                label=row.label, unit=row.unit, values=[None] * len(annual)
            )
            lines[key] = line
        column = annual.index(_period(row))
        if line.unit != row.unit or line.values[column] not in (None, row.value):
            raise ValueError("one line has conflicting figures")
        line.values[column] = row.value
    return [Period(start=start, end=end) for start, end in annual], list(lines.values())


def _period(row: Any) -> tuple[dt.date, dt.date]:
    # Period ends can look like "2025-09-27 -- 12 Months Ended".
    end = str(row.period_ending).split(" -- ")[0]
    return _date(row.period_beginning), _date(end)


def _date(text: str) -> dt.date:
    return dt.date.fromisoformat(text)


def _is_annual(period: tuple[dt.date, dt.date]) -> bool:
    """A fiscal year is 52 or 53 weeks, or a calendar year."""
    return 357 <= (period[1] - period[0]).days <= 373
