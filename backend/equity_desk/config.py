"""Settings read from the environment."""

from collections.abc import Mapping
from dataclasses import dataclass, field
from enum import StrEnum
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parents[2] / "data"


class Mode(StrEnum):
    DEMO = "demo"
    LIVE = "live"


@dataclass(frozen=True)
class Settings:
    mode: Mode
    data_dir: Path = DATA_DIR
    # repr=False keeps these out of logs and error messages.
    massive_api_key: str = field(default="", repr=False)
    sec_contact: str = field(default="", repr=False)

    @property
    def database_path(self) -> Path:
        """Demo and live never share a file."""
        return self.data_dir / f"{self.mode}.sqlite3"


def load_settings(env: Mapping[str, str]) -> Settings:
    """Build settings, treating an unset or empty mode as demo."""
    raw = env.get("EQUITY_DESK_MODE", "").strip().lower() or Mode.DEMO
    try:
        mode = Mode(raw)
    except ValueError:
        raise ValueError("EQUITY_DESK_MODE must be 'demo' or 'live'") from None
    return Settings(
        mode=mode,
        data_dir=Path(env.get("EQUITY_DESK_DATA_DIR") or DATA_DIR),
        massive_api_key=env.get("MASSIVE_API_KEY", "").strip(),
        sec_contact=env.get("SEC_CONTACT", "").strip(),
    )
