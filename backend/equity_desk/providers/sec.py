"""SEC filings and income statements through OpenBB's SEC provider.

OpenBB is optional: `make setup-live` installs it. It is imported inside the
functions that need it so that demo mode runs without it.
"""

import asyncio
import datetime as dt
import math
import os
from collections import Counter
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

# The heading of a statement of comprehensive income.
COMPREHENSIVE_INCOME = "us-gaap_StatementOfIncomeAndComprehensiveIncomeAbstract"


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
        match_facts(rows, facts)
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


def match_facts(rows: list[Any], facts: dict[str, Any]) -> None:
    """Check each annual figure against the facts stated in the same filing.

    This repairs three OpenBB errors:

    - It counts calendar months touched, so it sees 29 September 2024 to
      27 September 2025 as 13 months, not 12, and drops the link to the filing.
      That affects every company whose year is 52 or 53 weeks.
    - It can multiply per share figures by the scale of the statement, so 18.00
      in a statement in millions arrives as 18,000,000.
    - It guesses tags from values, so that scaled 1.00 can be taken for an
      unrelated 1,000,000 shares.

    A repair needs the facts to agree on one answer. A figure that matches no
    fact loses its context, so the statement is refused.
    """
    lines: dict[Any, list[Any]] = {}
    for row in rows:
        if row.value is not None:
            lines.setdefault(row.order, []).append(row)
    for line in lines.values():
        _restore_odd_tag(line, facts)

    for row in rows:
        if row.value is None or not row.period_ending:
            continue
        if row.context_ref and not _is_annual(_period(row)):
            continue  # Only annual figures are shown.
        annual = _annual_facts(facts, row.tag, row)
        if "PerShare" in (row.unit or ""):
            row.value = _unscaled(row.value, annual)
        starts = {
            fact["start"]: fact["context_ref"]
            for fact in annual
            if _same_size(fact.get("value"), row.value)
        }
        if row.context_ref and row.period_beginning in starts:
            continue
        row.context_ref = None
        if len(starts) == 1:
            [(row.period_beginning, row.context_ref)] = starts.items()


def _annual_facts(facts: dict[str, Any], tag: str, row: Any) -> list[dict[str, Any]]:
    """What the filing states under a tag for the year this figure is about."""
    end = str(row.period_ending).split(" -- ")[0]
    return [
        fact
        for fact in facts.get(tag, {}).get("context", [])
        if fact.get("end") == end
        and fact.get("start")
        and fact.get("context_ref")
        and _is_annual((_date(fact["start"]), _date(end)))
    ]


def _restore_odd_tag(line: list[Any], facts: dict[str, Any]) -> None:
    """Give a figure the per share tag that most of its line has.

    Only if the filing states this very figure, before scaling, under that tag.
    """
    [(tag, count)] = Counter(row.tag for row in line).most_common(1)
    unit = next(row.unit for row in line if row.tag == tag)
    if count * 2 <= len(line) or "PerShare" not in (unit or ""):
        return
    for row in line:
        if row.tag == tag or not row.period_ending:
            continue
        annual = _annual_facts(facts, tag, row)
        if _unscaled(row.value, annual) != row.value:
            row.tag, row.unit, row.context_ref = tag, unit, None


def _unscaled(shown: float, annual: list[dict[str, Any]]) -> float:
    """The stated per share figure, if the one shown is it times a scale."""
    whole = [fact.get("value") for fact in annual if not fact.get("dimensions")]
    try:
        stated = {abs(float(value)) for value in whole if value is not None}
    except ValueError:
        return shown
    if len(stated) != 1:
        return shown
    [size] = stated
    if any(math.isclose(abs(shown), size * scale) for scale in (1e3, 1e6, 1e9)):
        return math.copysign(size, shown)
    return shown


def _same_size(fact: Any, shown: Any) -> bool:
    """Ignore the sign, which a statement can flip for presentation."""
    try:
        return abs(float(fact)) == abs(float(shown))
    except (TypeError, ValueError):
        return False


def _statement(rows: list[Any]) -> tuple[list[Period], list[IncomeRow]]:
    """Turn one row per figure into one row per line, with a column per year."""
    rows = _without_comprehensive_income(rows)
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


def _without_comprehensive_income(rows: list[Any]) -> list[Any]:
    """Drop the separate statement that OpenBB can append to this one.

    A company may also file both as one statement under the same heading. Then
    the heading comes first, with no figures before it, and nothing is dropped.
    """
    for index, row in enumerate(rows):
        if row.tag == COMPREHENSIVE_INCOME and any(
            earlier.value is not None for earlier in rows[:index]
        ):
            return rows[:index]
    return rows


def _period(row: Any) -> tuple[dt.date, dt.date]:
    # Period ends can look like "2025-09-27 -- 12 Months Ended".
    end = str(row.period_ending).split(" -- ")[0]
    return _date(row.period_beginning), _date(end)


def _date(text: str) -> dt.date:
    return dt.date.fromisoformat(text)


def _is_annual(period: tuple[dt.date, dt.date]) -> bool:
    """A fiscal year is 52 or 53 weeks, or a calendar year."""
    return 357 <= (period[1] - period[0]).days <= 373
