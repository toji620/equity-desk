"""When New York sessions happen and when the free plan releases them."""

import datetime as dt
from functools import lru_cache
from zoneinfo import ZoneInfo

NEW_YORK = ZoneInfo("America/New_York")
# Massive's free plan releases a session at this time on the same day.
RELEASE_TIME = dt.time(20, 15)


def is_session(day: dt.date) -> bool:
    """Scheduled sessions only. Unplanned closures cannot be known ahead."""
    return day.weekday() < 5 and day not in _holidays(day.year)


def latest_released_session(now: dt.datetime) -> dt.date:
    local = now.astimezone(NEW_YORK)
    day = local.date()
    if local.time() < RELEASE_TIME:
        day -= dt.timedelta(days=1)
    while not is_session(day):
        day -= dt.timedelta(days=1)
    return day


def next_release(now: dt.datetime) -> dt.datetime:
    local = now.astimezone(NEW_YORK)
    day = local.date()
    if local.time() >= RELEASE_TIME:
        day += dt.timedelta(days=1)
    while not is_session(day):
        day += dt.timedelta(days=1)
    release = dt.datetime.combine(day, RELEASE_TIME, tzinfo=NEW_YORK)
    return release.astimezone(dt.UTC)


@lru_cache
def _holidays(year: int) -> frozenset[dt.date]:
    """Full-day closures under the exchange's standing rules."""
    fixed = [dt.date(year, 6, 19), dt.date(year, 7, 4), dt.date(year, 12, 25)]
    days = {_observed(day) for day in fixed}
    # New Year's Day on a Saturday is not moved to the Friday.
    new_year = dt.date(year, 1, 1)
    if new_year.weekday() != 5:
        days.add(_observed(new_year))
    days |= {
        _nth_monday(year, 1, 3),  # Martin Luther King Jr. Day
        _nth_monday(year, 2, 3),  # Presidents' Day
        _easter(year) - dt.timedelta(days=2),  # Good Friday
        _nth_monday(year, 6, 1) - dt.timedelta(days=7),  # Memorial Day
        _nth_monday(year, 9, 1),  # Labor Day
        _thanksgiving(year),
    }
    return frozenset(days)


def _observed(day: dt.date) -> dt.date:
    """Saturday moves to Friday and Sunday moves to Monday."""
    return day + dt.timedelta(days={5: -1, 6: 1}.get(day.weekday(), 0))


def _nth_monday(year: int, month: int, n: int) -> dt.date:
    first = dt.date(year, month, 1)
    return first + dt.timedelta(days=-first.weekday() % 7 + 7 * (n - 1))


def _thanksgiving(year: int) -> dt.date:
    """The fourth Thursday in November."""
    first = dt.date(year, 11, 1)
    return first + dt.timedelta(days=(3 - first.weekday()) % 7 + 21)


def _easter(year: int) -> dt.date:
    """The anonymous Gregorian algorithm."""
    a, b, c = year % 19, year // 100, year % 100
    d = (19 * a + b - b // 4 - (b - (b + 8) // 25 + 1) // 3 + 15) % 30
    e = (32 + 2 * (b % 4) + 2 * (c // 4) - d - c % 4) % 7
    f = d + e - 7 * ((a + 11 * d + 22 * e) // 451) + 114
    return dt.date(year, f // 31, f % 31 + 1)
