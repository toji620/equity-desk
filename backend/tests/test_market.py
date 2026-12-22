import datetime as dt

import pytest

from equity_desk.services.market import (
    NEW_YORK,
    is_session,
    latest_released_session,
    next_release,
)


def new_york(text: str) -> dt.datetime:
    return dt.datetime.fromisoformat(text).replace(tzinfo=NEW_YORK)


@pytest.mark.parametrize(
    "holiday",
    [
        "2026-01-01",
        "2026-01-19",
        "2026-02-16",
        "2026-04-03",
        "2026-05-25",
        "2026-06-19",
        "2026-07-03",  # 4 July is a Saturday
        "2026-09-07",
        "2026-11-26",
        "2026-12-25",
        "2027-03-26",
        "2027-07-05",  # 4 July is a Sunday
    ],
)
def test_holidays_are_not_sessions(holiday: str) -> None:
    assert not is_session(dt.date.fromisoformat(holiday))


def test_new_year_on_a_saturday_does_not_close_the_friday() -> None:
    assert is_session(dt.date(2027, 12, 31))


@pytest.mark.parametrize(
    ("now", "session", "release"),
    [
        ("2026-06-30T20:14", "2026-06-29", "2026-06-30"),
        ("2026-06-30T20:15", "2026-06-30", "2026-07-01"),
        ("2026-07-05T12:00", "2026-07-02", "2026-07-06"),  # holiday weekend
    ],
)
def test_release_times(now: str, session: str, release: str) -> None:
    assert latest_released_session(new_york(now)).isoformat() == session
    assert next_release(new_york(now)) == new_york(f"{release}T20:15")
