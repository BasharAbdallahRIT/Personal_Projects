import datetime as dt
from pathlib import Path

import pytest

from backend.parser import normalize as N
from backend.parser.csv_io import export_csv, import_csv

RAW = sorted((Path(__file__).resolve().parents[2] / "data" / "raw").glob("2026-2027*Schedule*.xlsx"))


@pytest.mark.parametrize("raw,days,reason", [
    ("MWF", ["M", "W", "F"], None), ("TR ", ["T", "R"], None), ("WF", ["W", "F"], None),
    ("R", ["R"], None), ("N/A", [], "arranged"), ("OL", [], "online_async"),
    ("Registration by approval", [], "by_approval"), ("TBD", [], "tbd"), (None, [], "no_days"),
])
def test_parse_days(raw, days, reason):
    d, r, _ = N.parse_days(raw)
    assert d == days and r == reason


@pytest.mark.parametrize("raw,expected", [
    (dt.time(9, 0), "09:00"), ("9:00 AM", "09:00"), ("4:05 PM", "16:05"),
    ("12:00 PM", "12:00"), ("13:05", "13:05"), ("N/A", None), ("TBD", None), (None, None), (0.5, "12:00"),
])
def test_parse_time(raw, expected):
    assert N.parse_time(raw)[0] == expected


def test_parse_credits_variants():
    assert N.parse_credits("3")[:2] == (3.0, 3.0)
    assert N.parse_credits("1-6 Cr")[:2] == (1.0, 6.0)
    assert N.parse_credits(dt.datetime(2026, 1, 6))[:2] == (1.0, 6.0)


def test_component_inference():
    assert N.section_component("600", "181") == "LEC"
    assert N.section_component("60L1", "281") == "LAB"
    assert N.section_component("600R", "90") == "REC"
    assert N.section_component("600R", "181R") == "REC"
    assert N.section_component("60S1", "331") == "STU"


def test_csv_round_trip(tmp_path):
    sections = [{
        "term": "Fall 2026", "department": "X", "class_no": 1, "subject": "MATH", "catalog_no": "181",
        "section": "600", "course_name": "Calc", "credits": 4.0, "hours": 5.0, "instructor": "A",
        "enrollment_cap": 30, "attribute": None, "reservation_note": None, "zoom": None,
        "meetings": [{"days": ["M", "W"], "start": "09:00", "end": "10:50", "room": "B1", "instructor": "A", "label": "Calc"},
                     {"days": ["F"], "start": "09:00", "end": "09:55", "room": "B1", "instructor": "A", "label": "Calc Recitation"}],
        "non_meeting_reason": None,
    }]
    path = tmp_path / "s.csv"
    export_csv(sections, path)
    parsed, _ = import_csv(path)
    assert len(parsed) == 1
    assert len(parsed[0]["meetings"]) == 2
    assert parsed[0]["course_key"] == "MATH 181"


@pytest.mark.skipif(not RAW, reason="schedule workbook not present")
def test_workbook_parse_invariants():
    from backend.parser.xlsx_parser import parse_workbook
    sections, attributes, log = parse_workbook(RAW[0])
    assert {s["term"] for s in sections} == {"Fall 2026", "Spring 2027"}
    assert any(a["code"] == "GE" for a in attributes)
    ids = [s["id"] for s in sections]
    assert len(ids) == len(set(ids)), "class numbers must be unique per term after merging"
    for s in sections:
        assert s["department"], s
        assert s["meets"] == bool(s["meetings"])
        for m in s["meetings"]:
            assert m["start"] < m["end"]
    # banner rows are never sections
    assert not any(s["course_name"] in {"BUSINESS", "ENGINEERING", "COMPUTING"} for s in sections)
    # MATH 181R recitations attach to MATH 181 and link to their lecture
    rec = [s for s in sections if s["term"] == "Fall 2026" and s["catalog_no"] == "181R"]
    assert rec and all(s["course_key"] == "MATH 181" and s["link_to"] for s in rec)
    assert any(e["category"] == "duplicate_class_no" for e in log.entries)
