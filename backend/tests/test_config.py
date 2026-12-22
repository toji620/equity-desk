import pytest

from equity_desk.config import Mode, load_settings


@pytest.mark.parametrize(
    ("env", "expected"),
    [
        ({}, Mode.DEMO),
        ({"EQUITY_DESK_MODE": ""}, Mode.DEMO),
        ({"EQUITY_DESK_MODE": " Live "}, Mode.LIVE),
    ],
)
def test_mode(env: dict[str, str], expected: Mode) -> None:
    assert load_settings(env).mode is expected


def test_a_misspelt_mode_is_an_error_not_demo() -> None:
    with pytest.raises(ValueError, match="must be 'demo' or 'live'"):
        load_settings({"EQUITY_DESK_MODE": "liev"})
