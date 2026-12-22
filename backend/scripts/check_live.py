"""Check the live sources by hand. Uses real requests, so it is not a test.

Run `make check-live` after setting MASSIVE_API_KEY and SEC_CONTACT in .env.
It makes one price request and reads the filings and annual report of one
company, then prints what to compare with the originals. It never prints keys.
"""

import os
import sys
from dataclasses import replace

from equity_desk.config import Mode, load_settings
from equity_desk.db import Database
from equity_desk.main import create_providers
from equity_desk.models import Symbol
from equity_desk.providers.base import ProviderError
from equity_desk.services.cache import utc_now
from equity_desk.services.research import Research


def main() -> int:
    symbol = Symbol((sys.argv[1] if len(sys.argv) > 1 else "AAPL").upper())
    settings = replace(load_settings(os.environ), mode=Mode.LIVE)
    db = Database(settings.database_path)
    research = Research(db, *create_providers(settings), utc_now)
    failed = False

    try:
        prices = research.prices(symbol)
        series = prices.value
        print(f"Prices: {len(series.bars)} sessions, {series.bars[0].date} to")
        print(f"  {series.as_of}, last close {series.bars[-1].close} {series.currency}")
        if prices.problem:
            raise prices.problem
    except ProviderError as error:
        failed = True
        print(f"Prices failed: {error.code}: {error.message}")

    try:
        filings = research.filings(symbol).value.filings
        print(f"Filings: {len(filings)} in 18 months")
        for filing in filings[:3]:
            print(f"  {filing.form} filed {filing.filing_date} {filing.url}")
        income = research.income(symbol)
        print(f"Annual report: {income.filing.url}")
        if income.statement is None:
            assert income.problem is not None
            raise income.problem
        print(f"  Year to {income.statement.periods[0].end}. Compare these rows:")
        for row in [r for r in income.statement.rows if r.values][:5]:
            print(f"  {row.label}: {row.values[0]} {row.unit}")
    except ProviderError as error:
        failed = True
        print(f"Filings failed: {error.code}: {error.message}")

    return int(failed)


if __name__ == "__main__":
    sys.exit(main())
