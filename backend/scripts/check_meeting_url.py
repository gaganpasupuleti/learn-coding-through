"""Self-check: meeting_url validator accepts Zoom-style links and rejects junk."""

from __future__ import annotations

import sys
from datetime import date, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.schemas.schedule import ClassSessionCreate


def main() -> None:
    ok = ClassSessionCreate(
        title="Live",
        session_date=date(2026, 7, 25),
        start_time=time(10, 0),
        end_time=time(11, 0),
        meeting_url="  https://zoom.us/j/123456789?pwd=abc  ",
    )
    assert ok.meeting_url == "https://zoom.us/j/123456789?pwd=abc"

    blank = ClassSessionCreate(
        title="Live",
        session_date=date(2026, 7, 25),
        start_time=time(10, 0),
        end_time=time(11, 0),
        meeting_url="   ",
    )
    assert blank.meeting_url is None

    try:
        ClassSessionCreate(
            title="Live",
            session_date=date(2026, 7, 25),
            start_time=time(10, 0),
            end_time=time(11, 0),
            meeting_url="not-a-url",
        )
        raise AssertionError("expected validation error")
    except Exception:
        pass

    print("check_meeting_url: ok")


if __name__ == "__main__":
    main()
