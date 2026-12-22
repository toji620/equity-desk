"""Settings read from the environment."""

from collections.abc import Mapping
from dataclasses import dataclass
from enum import StrEnum


class Mode(StrEnum):
    DEMO = "demo"
    LIVE = "live"


@dataclass(frozen=True)
class Settings:
    mode: Mode


def load_settings(env: Mapping[str, str]) -> Settings:
    """Build settings, treating an unset or empty mode as demo."""
    raw = env.get("EQUITY_DESK_MODE", "").strip().lower() or Mode.DEMO
    try:
        return Settings(mode=Mode(raw))
    except ValueError:
        raise ValueError("EQUITY_DESK_MODE must be 'demo' or 'live'") from None
