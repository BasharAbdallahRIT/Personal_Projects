"""Common-hour detection and the gap rule that excludes it."""
import json
from pathlib import Path

import pytest

from backend.solver.common_hour import detect_common_hours
from backend.solver.engine import Constraints, effective_gap, generate

ROOT = Path(__file__).resolve().parents[2]
MW = {"M": ("12:05", "13:05"), "W": ("12:05", "13:05")}
WIN = {0: (12 * 60 + 5, 13 * 60 + 5)}  # Monday window, in minutes


def sec(class_no, course, meetings, online=False):
    ms = [{"days": list(d), "start": s, "end": e, "online": online} for d, s, e in meetings]
    return {"class_no": class_no, "course_key": course, "section": "600", "component": "LEC", "link_to": None,
            "instructor": "Prof", "instructors": ["Prof"], "meetings": ms, "meets": bool(ms),
            "non_meeting_reason": None if ms else "online_async", "reservation_note": None}


def run(sections, max_gap, exclude, windows=MW):
    c = Constraints(max_gap=max_gap, common_hours=windows, exclude_common_hour=exclude)
    return generate(sections, sorted({s["course_key"] for s in sections}), c)


def t(h, m=0):
    return h * 60 + m


# ---------------------------------------------------------------- the gap rule

def test_ending_at_window_start_and_starting_at_window_end_is_zero():
    assert effective_gap(0, t(12, 5), t(13, 5), WIN) == (0, 60)


def test_example_1155_to_1305():
    assert effective_gap(0, t(11, 55), t(13, 5), WIN) == (10, 60)
    assert effective_gap(0, t(11, 55), t(13, 5), {}) == (70, 0)  # toggle off: raw


def test_partial_overlap_only_subtracts_the_overlap():
    # 12:30 -> 14:00 overlaps 12:30-13:05 (35 min) of the window
    assert effective_gap(0, t(12, 30), t(14, 0), WIN) == (55, 35)


def test_gap_entirely_inside_window():
    assert effective_gap(0, t(12, 15), t(12, 45), WIN) == (0, 30)


def test_back_to_back_and_gap_outside_window():
    assert effective_gap(0, t(10, 0), t(10, 0), WIN) == (0, 0)
    assert effective_gap(0, t(14, 0), t(15, 0), WIN) == (60, 0)


def test_no_window_on_other_days():
    assert effective_gap(1, t(11, 55), t(13, 5), WIN) == (70, 0)


# ---------------------------------------------------------------- solver: regression for the reported bug

MON_WED = [sec(1, "A", [("MW", "10:45", "12:05")]), sec(2, "B", [("MW", "13:05", "14:25")])]


def test_regression_common_hour_passes_30_min_max_gap_when_excluded():
    res = run(MON_WED, 30, exclude=True)
    assert len(res["schedules"]) == 1
    s = res["schedules"][0]
    assert s["total_gap_minutes"] == 0 and s["common_hour_excluded_minutes"] == 120
    assert any("excluding common hour" in r for r in s["reasons"])


def test_regression_same_schedule_fails_when_toggle_off():
    res = run(MON_WED, 30, exclude=False)
    assert res["schedules"] == []
    assert "max_gap" in res["blockers"][0]["relax_to_fix"]


def test_1155_example_in_both_modes():
    sections = [sec(1, "A", [("MW", "10:35", "11:55")]), sec(2, "B", [("MW", "13:05", "14:25")])]
    assert len(run(sections, 30, exclude=True)["schedules"]) == 1    # 10 min effective
    assert run(sections, 30, exclude=False)["schedules"] == []       # 70 min raw
    assert len(run(sections, 70, exclude=False)["schedules"]) == 1


def test_partial_overlap_still_enforced():
    sections = [sec(1, "A", [("M", "11:00", "12:30")]), sec(2, "B", [("M", "14:00", "15:00")])]
    assert run(sections, 30, exclude=True)["schedules"] == []        # 55 min effective
    assert len(run(sections, 60, exclude=True)["schedules"]) == 1


def test_back_to_back_unaffected():
    sections = [sec(1, "A", [("MW", "10:00", "11:20")]), sec(2, "B", [("MW", "11:20", "12:05")])]
    for exclude in (True, False):
        res = run(sections, 0, exclude=exclude)
        assert len(res["schedules"]) == 1
        assert "excluding" not in " ".join(res["schedules"][0]["reasons"])


@pytest.mark.parametrize("exclude", [True, False])
def test_tue_thu_unchanged(exclude):
    sections = [sec(1, "A", [("TR", "10:30", "11:50")]), sec(2, "B", [("TR", "13:00", "14:20")])]
    assert run(sections, 30, exclude=exclude)["schedules"] == []     # 70 min, no window on Tue/Thu
    res = run(sections, 90, exclude=exclude)
    assert res["schedules"][0]["total_gap_minutes"] == 140  # 70 min on Tue and on Thu


def test_tba_sections_do_not_affect_gaps():
    sections = MON_WED + [sec(3, "C", [])]
    res = run(sections, 30, exclude=True)
    assert len(res["schedules"]) == 1
    assert res["schedules"][0]["unscheduled"][0]["class_no"] == 3


def test_scoring_uses_effective_gap():
    on = run(MON_WED, None, exclude=True)["schedules"][0]
    off = run(MON_WED, None, exclude=False)["schedules"][0]
    assert on["score"] > off["score"]
    assert off["total_gap_minutes"] == 120 and "excluding" not in " ".join(off["reasons"])


# ---------------------------------------------------------------- detection

def test_detection_bounded_window_only():
    secs = [sec(i, "X", [("MW", "10:45", "12:05")]) for i in range(10)]
    secs += [sec(100 + i, "Y", [("MW", "13:05", "14:25")]) for i in range(10)]
    secs += [sec(200 + i, "Z", [("TR", "12:00", "13:20")]) for i in range(20)]
    secs += [sec(300 + i, "F", [("F", "10:00", "12:05")]) for i in range(20)]  # nothing after: not a window
    found = detect_common_hours(secs)
    assert found == [{"day": "M", "start": "12:05", "end": "13:05", "minutes": 60},
                     {"day": "W", "start": "12:05", "end": "13:05", "minutes": 60}]


def test_detection_counts_every_meeting_row_and_online():
    secs = [sec(i, "X", [("M", "10:45", "12:05")]) for i in range(10)]
    secs += [sec(100 + i, "Y", [("M", "13:05", "14:25")]) for i in range(10)]
    extra = sec(500, "Q", [("T", "09:00", "10:00")])
    extra["meetings"].append({"days": ["M"], "start": "12:15", "end": "12:45", "online": True})
    assert detect_common_hours(secs + [extra]) == []  # the second (online) row fills the window


@pytest.mark.skipif(not (ROOT / "data" / "sections.json").exists(), reason="no parsed data")
def test_real_data_mon_wed_window():
    data = json.loads((ROOT / "data" / "sections.json").read_text("utf-8"))
    for term in ("Fall 2026", "Spring 2027"):
        found = detect_common_hours([s for s in data if s["term"] == term])
        assert [(w["day"], w["start"], w["end"]) for w in found] == [("M", "12:05", "13:05"), ("W", "12:05", "13:05")]
