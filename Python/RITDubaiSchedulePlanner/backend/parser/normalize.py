"""Value normalizers for the raw schedule spreadsheet cells."""
from __future__ import annotations

import datetime as dt
import re

DITTO = {'"', "''", "“", "”", "〃"}
NA_TOKENS = {"", "-", "N/A", "NA", "TBD", "TBA", "OL", "ONLINE", "NONE"}
WEEKDAYS = ["M", "T", "W", "R", "F", "S", "U"]

# Values in the Days column that mean "this section has no fixed meeting time".
NON_MEETING_DAYS = {
    "N/A": "arranged",
    "OL": "online_async",
    "ONLINE": "online_async",
    "TBD": "tbd",
    "TBA": "tbd",
    "REGISTRATION BY APPROVAL": "by_approval",
}


def clean_text(value) -> str | None:
    """Collapse whitespace (incl. newlines and NBSP variants); None for empty."""
    if value is None:
        return None
    s = str(value).replace(" ", " ").replace("\xa0", " ")
    s = re.sub(r"\s+", " ", s).strip()
    return s or None


def is_ditto(value) -> bool:
    return isinstance(value, str) and value.strip() in DITTO


def code_str(value) -> str | None:
    """Cat#/Sect#/Class# cells: floats like 600.0 become '600'; text is trimmed."""
    if value is None:
        return None
    if isinstance(value, float) and value.is_integer():
        return str(int(value))
    if isinstance(value, int):
        return str(value)
    return clean_text(value)


def to_int(value) -> int | None:
    s = code_str(value)
    if s is None:
        return None
    try:
        return int(float(s))
    except ValueError:
        return None


def to_number(value) -> float | None:
    if value is None or isinstance(value, (dt.date, dt.time)):
        return None
    if isinstance(value, (int, float)):
        return float(value)
    s = clean_text(value)
    if s is None:
        return None
    try:
        return float(s)
    except ValueError:
        return None


def parse_credits(value) -> tuple[float | None, float | None, str | None]:
    """Return (min, max, note). Handles '3', 3.0, '0-3', '1-6 Cr', and the
    Excel auto-conversion of '1-6' into a date (2026-01-06)."""
    if value is None:
        return None, None, None
    if isinstance(value, dt.datetime) or isinstance(value, dt.date):
        # Excel turned "M-D" into a date: month=min credits, day=max credits.
        lo, hi = float(value.month), float(value.day)
        return lo, hi, f"credit range {int(lo)}-{int(hi)} recovered from Excel date {value:%Y-%m-%d}"
    num = to_number(value)
    if num is not None:
        return num, num, None
    s = clean_text(value) or ""
    m = re.match(r"^(\d+(?:\.\d+)?)\s*-\s*(\d+(?:\.\d+)?)", s)
    if m:
        return float(m.group(1)), float(m.group(2)), f"variable credits '{s}'"
    return None, None, f"unparseable credits '{s}'"


def parse_days(value) -> tuple[list[str], str | None, str | None]:
    """Return (weekday codes, non_meeting_reason, warning)."""
    s = clean_text(value)
    if s is None:
        return [], "no_days", None
    upper = s.upper()
    if upper in NON_MEETING_DAYS:
        return [], NON_MEETING_DAYS[upper], None
    compact = upper.replace(" ", "").replace(",", "")
    if compact and all(c in WEEKDAYS for c in compact):
        days = [d for d in WEEKDAYS if d in compact]
        return days, None, None
    return [], "unknown", f"unrecognised Days value '{s}'"


_TIME_RE = re.compile(r"^(\d{1,2})(?::(\d{2}))?\s*([AP]\.?M\.?)?$", re.I)


def parse_time(value) -> tuple[str | None, str | None]:
    """Return ('HH:MM', warning). Accepts datetime.time, datetime, Excel day
    fractions, and strings like '9:00 AM' (with narrow NBSP) or '13:05'."""
    if value is None:
        return None, None
    if isinstance(value, dt.datetime):
        value = value.time()
    if isinstance(value, dt.time):
        return f"{value.hour:02d}:{value.minute:02d}", None
    if isinstance(value, (int, float)):
        if 0 <= value < 1:
            total = round(value * 24 * 60)
            return f"{total // 60:02d}:{total % 60:02d}", "time stored as Excel fraction"
        return None, f"numeric time out of range: {value}"
    s = clean_text(value)
    if s is None or s.upper() in NA_TOKENS:
        return None, None
    m = _TIME_RE.match(s.upper().replace(" ", ""))
    if not m:
        return None, f"unparseable time '{s}'"
    hour, minute, ampm = int(m.group(1)), int(m.group(2) or 0), m.group(3)
    if ampm:
        ampm = ampm.replace(".", "")
        if hour == 12:
            hour = 0
        if ampm == "PM":
            hour += 12
    if not (0 <= hour < 24 and 0 <= minute < 60):
        return None, f"time out of range '{s}'"
    return f"{hour:02d}:{minute:02d}", ("time parsed from text" if isinstance(value, str) else None)


def to_minutes(hhmm: str) -> int:
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


def normalize_room(value) -> tuple[str | None, bool]:
    """Return (room, is_online)."""
    s = clean_text(value)
    if s is None:
        return None, False
    up = s.upper()
    if up in {"ONLINE", "ON LINE", "ZOOM", "OL"}:
        return "Online", True
    if up in {"N/A", "NA", "-"}:
        return None, False
    if up in {"TBD", "TBA"}:
        return "TBD", False
    return s, False


def normalize_instructor(value) -> str | None:
    s = clean_text(value)
    if s is None or s.upper() in {"TBD", "TBA", "N/A", "STAFF", "ONLINE", "-"}:
        return None
    return s


def section_component(section: str | None, catalog: str | None) -> str:
    """Infer the component type from the section code (60L1 -> LAB, 600R -> REC)."""
    sec = (section or "").upper()
    cat = (catalog or "").upper()
    if re.fullmatch(r"\d+", sec):
        return "REC" if cat.endswith("R") else "LEC"
    m = re.fullmatch(r"\d{2}([A-Z])\d+", sec)
    letter = m.group(1) if m else (sec[-1:] if sec[-1:].isalpha() else "")
    return {"L": "LAB", "R": "REC", "S": "STU"}.get(letter, "OTH")
