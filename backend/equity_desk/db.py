"""The SQLite file: schema, connections and queries."""

import datetime as dt
import sqlite3
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path

from equity_desk.models import (
    Bar,
    Filing,
    FilingsSnapshot,
    IncomeStatement,
    PriceSeries,
    SavedPrice,
    Symbol,
)

SCHEMA = """
CREATE TABLE watchlist (
    symbol TEXT PRIMARY KEY,
    added_at TEXT NOT NULL,
    position INTEGER NOT NULL
);
CREATE TABLE bars (
    source TEXT, symbol TEXT, date TEXT,
    close REAL NOT NULL, currency TEXT NOT NULL, basis TEXT NOT NULL,
    PRIMARY KEY (source, symbol, date)
);
CREATE TABLE filings (
    symbol TEXT, filing_id TEXT,
    form TEXT NOT NULL, filing_date TEXT NOT NULL, report_date TEXT, url TEXT,
    PRIMARY KEY (symbol, filing_id)
);
CREATE TABLE income (
    symbol TEXT, filing_id TEXT, statement TEXT NOT NULL,
    PRIMARY KEY (symbol, filing_id)
);
CREATE TABLE sync (
    source TEXT, symbol TEXT, dataset TEXT,
    last_success TEXT NOT NULL,
    covers_from TEXT NOT NULL, covers_to TEXT NOT NULL,
    next_refresh TEXT NOT NULL,
    PRIMARY KEY (source, symbol, dataset)
);
"""


@dataclass(frozen=True)
class Saved[T]:
    value: T
    next_refresh: dt.datetime


class Database:
    def __init__(self, path: Path) -> None:
        self._path = path
        path.parent.mkdir(parents=True, exist_ok=True)
        with self.transaction() as tx:
            if tx.execute("PRAGMA user_version").fetchone()[0] == 0:
                # Only a new file starts with all five symbols, so a symbol the
                # user removes stays removed.
                now = dt.datetime.now(dt.UTC).isoformat()
                for statement in SCHEMA.split(";"):
                    tx.execute(statement)
                tx.executemany(
                    "INSERT INTO watchlist VALUES (?, ?, ?)",
                    [(symbol, now, i) for i, symbol in enumerate(Symbol)],
                )
                tx.execute("PRAGMA user_version = 1")

    @contextmanager
    def transaction(self) -> Iterator[sqlite3.Connection]:
        """A new connection per use, so threads never share one."""
        connection = sqlite3.connect(self._path, isolation_level=None)
        connection.row_factory = sqlite3.Row
        try:
            connection.execute("BEGIN IMMEDIATE")
            try:
                yield connection
            except BaseException:
                connection.execute("ROLLBACK")
                raise
            connection.execute("COMMIT")
        finally:
            connection.close()

    # Prices

    def load_prices(self, source: str, symbol: Symbol) -> Saved[PriceSeries] | None:
        with self.transaction() as tx:
            sync = _load_sync(tx, source, symbol, "bars")
            if sync is None:
                return None
            rows = tx.execute(
                "SELECT date, close, currency, basis FROM bars"
                " WHERE source = ? AND symbol = ? ORDER BY date",
                (source, symbol),
            ).fetchall()
        series = PriceSeries(
            symbol=symbol,
            source=source,
            currency=rows[0]["currency"],
            basis=rows[0]["basis"],
            fetched_at=sync["last_success"],
            bars=[Bar(date=row["date"], close=row["close"]) for row in rows],
        )
        return Saved(series, dt.datetime.fromisoformat(sync["next_refresh"]))

    def save_prices(self, series: PriceSeries, next_refresh: dt.datetime) -> None:
        """Replace the whole window, because a split changes every past close."""
        with self.transaction() as tx:
            tx.execute(
                "DELETE FROM bars WHERE source = ? AND symbol = ?",
                (series.source, series.symbol),
            )
            tx.executemany(
                "INSERT INTO bars (source, symbol, date, close, currency, basis)"
                " VALUES (?, ?, ?, ?, ?, ?)",
                [
                    (
                        series.source,
                        series.symbol,
                        bar.date.isoformat(),
                        bar.close,
                        series.currency,
                        series.basis,
                    )
                    for bar in series.bars
                ],
            )
            _save_sync(
                tx,
                (series.source, series.symbol, "bars"),
                series.fetched_at,
                (series.bars[0].date, series.as_of),
                next_refresh,
            )

    # Filings

    def load_filings(
        self, source: str, symbol: Symbol
    ) -> Saved[FilingsSnapshot] | None:
        with self.transaction() as tx:
            sync = _load_sync(tx, source, symbol, "filings")
            if sync is None:
                return None
            rows = tx.execute(
                "SELECT filing_id, form, filing_date, report_date, url FROM filings"
                " WHERE symbol = ? ORDER BY filing_date DESC, filing_id DESC",
                (symbol,),
            ).fetchall()
        snapshot = FilingsSnapshot(
            symbol=symbol,
            source=source,
            fetched_at=sync["last_success"],
            searched_from=sync["covers_from"],
            searched_to=sync["covers_to"],
            filings=[Filing.model_validate(dict(row)) for row in rows],
        )
        return Saved(snapshot, dt.datetime.fromisoformat(sync["next_refresh"]))

    def save_filings(self, found: FilingsSnapshot, next_refresh: dt.datetime) -> None:
        with self.transaction() as tx:
            tx.execute("DELETE FROM filings WHERE symbol = ?", (found.symbol,))
            tx.executemany(
                "INSERT INTO filings"
                " (symbol, filing_id, form, filing_date, report_date, url)"
                " VALUES (?, ?, ?, ?, ?, ?)",
                [
                    (
                        found.symbol,
                        filing.filing_id,
                        filing.form,
                        filing.filing_date.isoformat(),
                        filing.report_date and filing.report_date.isoformat(),
                        filing.url,
                    )
                    for filing in found.filings
                ],
            )
            _save_sync(
                tx,
                (found.source, found.symbol, "filings"),
                found.fetched_at,
                (found.searched_from, found.searched_to),
                next_refresh,
            )

    # Income statements. A filed report does not change, so these never expire.

    def load_income(self, symbol: Symbol, filing_id: str) -> IncomeStatement | None:
        with self.transaction() as tx:
            row = tx.execute(
                "SELECT statement FROM income WHERE symbol = ? AND filing_id = ?",
                (symbol, filing_id),
            ).fetchone()
        return row and IncomeStatement.model_validate_json(row["statement"])

    def save_income(self, statement: IncomeStatement) -> None:
        with self.transaction() as tx:
            tx.execute(
                "INSERT OR REPLACE INTO income (symbol, filing_id, statement)"
                " VALUES (?, ?, ?)",
                (
                    statement.symbol,
                    statement.filing.filing_id,
                    statement.model_dump_json(),
                ),
            )

    # Watchlist

    def watchlist(self) -> list[tuple[Symbol, SavedPrice | None]]:
        """Saved symbols in order, each with its latest saved close if any."""
        with self.transaction() as tx:
            rows = tx.execute(
                "SELECT w.symbol, b.date, b.close, b.currency, b.source"
                " FROM watchlist w LEFT JOIN bars b ON b.symbol = w.symbol"
                " AND b.date = (SELECT MAX(date) FROM bars WHERE symbol = w.symbol)"
                " ORDER BY w.position"
            ).fetchall()
        return [
            (
                Symbol(row["symbol"]),
                SavedPrice.model_validate(dict(row)) if row["date"] else None,
            )
            for row in rows
        ]

    def recent_bars(self, symbol: Symbol, sessions: int = 30) -> list[Bar]:
        """The last saved closes, oldest first. Each database has one source."""
        with self.transaction() as tx:
            rows = tx.execute(
                "SELECT date, close FROM bars WHERE symbol = ?"
                " ORDER BY date DESC LIMIT ?",
                (symbol, sessions),
            ).fetchall()
        return [Bar.model_validate(dict(row)) for row in reversed(rows)]

    def add_to_watchlist(self, symbol: Symbol, now: dt.datetime) -> None:
        with self.transaction() as tx:
            tx.execute(
                "INSERT INTO watchlist (symbol, added_at, position)"
                " SELECT ?, ?, COALESCE(MAX(position), -1) + 1 FROM watchlist"
                " WHERE true ON CONFLICT (symbol) DO NOTHING",
                (symbol, now.isoformat()),
            )

    def remove_from_watchlist(self, symbol: Symbol) -> None:
        with self.transaction() as tx:
            tx.execute("DELETE FROM watchlist WHERE symbol = ?", (symbol,))


def _load_sync(
    tx: sqlite3.Connection, source: str, symbol: Symbol, dataset: str
) -> sqlite3.Row | None:
    row: sqlite3.Row | None = tx.execute(
        "SELECT * FROM sync WHERE source = ? AND symbol = ? AND dataset = ?",
        (source, symbol, dataset),
    ).fetchone()
    return row


def _save_sync(
    tx: sqlite3.Connection,
    key: tuple[str, Symbol, str],
    last_success: dt.datetime,
    covers: tuple[dt.date, dt.date],
    next_refresh: dt.datetime,
) -> None:
    tx.execute(
        "INSERT OR REPLACE INTO sync (source, symbol, dataset, last_success,"
        " covers_from, covers_to, next_refresh) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (
            *key,
            last_success.isoformat(),
            covers[0].isoformat(),
            covers[1].isoformat(),
            next_refresh.isoformat(),
        ),
    )
