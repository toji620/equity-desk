"""A limit on outgoing requests in any rolling minute."""

import math
import threading
import time
from collections import deque
from collections.abc import Callable

from equity_desk.providers.base import ProviderError


class RequestBudget:
    """Refuses a request instead of waiting, so the screen can show a countdown.

    The count is kept in memory. After a restart it starts again, and the
    source's own refusal (`pause`) is what protects the quota.
    """

    def __init__(
        self,
        limit: int = 5,
        window: float = 60,
        clock: Callable[[], float] = time.monotonic,
    ) -> None:
        self._limit = limit
        self._window = window
        self._clock = clock
        self._sent: deque[float] = deque()
        self._paused_until = -math.inf
        self._lock = threading.Lock()

    def spend(self) -> None:
        """Record one request, or raise if it would exceed the limit."""
        with self._lock:
            now = self._clock()
            while self._sent and self._sent[0] <= now - self._window:
                self._sent.popleft()
            allowed_at = self._paused_until
            if len(self._sent) >= self._limit:
                allowed_at = max(allowed_at, self._sent[0] + self._window)
            if allowed_at > now:
                raise quota_error(allowed_at - now)
            self._sent.append(now)

    def pause(self, seconds: float) -> None:
        """Obey the source when it says to wait."""
        with self._lock:
            self._paused_until = max(self._paused_until, self._clock() + seconds)


def quota_error(seconds: float) -> ProviderError:
    return ProviderError(
        "quota",
        "The price source allows five requests a minute.",
        retry_after=max(1, math.ceil(seconds)),
    )
