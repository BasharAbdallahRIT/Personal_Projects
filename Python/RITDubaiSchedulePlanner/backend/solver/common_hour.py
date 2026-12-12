"""Detect each weekday's "common hour" from the published sections.

A common hour is a midday slot in which no section of the term meets on that
weekday, with classes ending right before it and starting right after it.
It is derived from the data, not from any official policy, so a schedule
change in the spreadsheet moves or removes the window automatically.
"""
from __future__ import annotations

from collections import defaultdict

LUNCH_RANGE = (11 * 60, 14 * 60)  # the window must sit entirely inside 11:00-14:00
MIN_LEN, MAX_LEN = 30, 90          # minutes
MIN_MEETINGS = 20                  # ignore sparse days, where free time says nothing
WEEKDAYS = ["M", "T", "W", "R", "F"]


def _to_min(hhmm: str | None) -> int | None:
    if not hhmm:
        return None
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


def _fmt(m: int) -> str:
    return f"{m // 60:02d}:{m % 60:02d}"


def detect_common_hours(sections: list[dict]) -> list[dict]:
    """Return [{day, start, end, minutes}] for one term's sections.

    Every timed meeting counts, including online ones and every meeting row of
    a section (not just the first). A free interval qualifies when it is
    bounded by meetings on both sides, lies inside LUNCH_RANGE and is
    MIN_LEN-MAX_LEN minutes long.
    """
    busy: dict[str, list[tuple[int, int]]] = defaultdict(list)
    for s in sections:
        for m in s.get("meetings") or []:
            a, b = _to_min(m.get("start")), _to_min(m.get("end"))
            if a is None or b is None or b <= a:
                continue
            for d in m.get("days") or []:
                busy[d].append((a, b))

    out = []
    for day in WEEKDAYS:
        ivs = sorted(busy.get(day, []))
        if len(ivs) < MIN_MEETINGS:
            continue
        merged: list[list[int]] = []
        for a, b in ivs:
            if merged and a <= merged[-1][1]:
                merged[-1][1] = max(merged[-1][1], b)
            else:
                merged.append([a, b])
        for (_, gap_start), (gap_end, _) in zip(merged, merged[1:]):
            length = gap_end - gap_start
            if LUNCH_RANGE[0] <= gap_start and gap_end <= LUNCH_RANGE[1] and MIN_LEN <= length <= MAX_LEN:
                out.append({"day": day, "start": _fmt(gap_start), "end": _fmt(gap_end), "minutes": length})
    return out
