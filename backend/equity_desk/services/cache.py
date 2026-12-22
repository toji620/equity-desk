"""Return saved data when it is current, and fetch it once when it is not."""

import datetime as dt
import threading
from collections.abc import Callable
from concurrent.futures import Future
from dataclasses import dataclass

from equity_desk.db import Saved
from equity_desk.models import Symbol
from equity_desk.providers.base import ProviderError


def utc_now() -> dt.datetime:
    return dt.datetime.now(dt.UTC)


class SingleFlight[T]:
    """Callers that arrive while a key is being fetched share its outcome."""

    def __init__(self) -> None:
        self._running: dict[str, Future[T]] = {}
        self._lock = threading.Lock()

    def do(self, key: str, work: Callable[[], T]) -> T:
        with self._lock:
            running = self._running.get(key)
            if running is None:
                mine: Future[T] = Future()
                self._running[key] = mine
        if running is not None:
            return running.result()
        try:
            result = work()
        except BaseException as error:
            mine.set_exception(error)
            raise
        else:
            mine.set_result(result)
            return result
        finally:
            with self._lock:
                del self._running[key]


@dataclass(frozen=True)
class Lookup[T]:
    value: T
    # Set when the value is old because refreshing it failed.
    problem: ProviderError | None = None
    # True when the source answered but newer data should exist by now.
    behind: bool = False


class CachedSource[T]:
    def __init__(
        self,
        load: Callable[[Symbol], Saved[T] | None],
        fetch: Callable[[Symbol], T],
        save: Callable[[T], None],
        now: Callable[[], dt.datetime],
    ) -> None:
        self._load = load
        self._fetch = fetch
        self._save = save
        self._now = now
        self._flight: SingleFlight[T] = SingleFlight()

    def get(self, symbol: Symbol) -> Lookup[T]:
        saved = self._load(symbol)
        if saved and self._now() < saved.next_refresh:
            return Lookup(saved.value)
        try:
            return Lookup(self._flight.do(symbol, lambda: self._refresh(symbol)))
        except ProviderError as error:
            if saved is None:
                raise
            return Lookup(saved.value, problem=error)

    def _refresh(self, symbol: Symbol) -> T:
        # Another caller may have finished between our first look and now.
        saved = self._load(symbol)
        if saved and self._now() < saved.next_refresh:
            return saved.value
        value = self._fetch(symbol)
        self._save(value)
        return value
