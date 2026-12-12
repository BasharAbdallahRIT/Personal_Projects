from backend.solver.engine import Constraints, build_bundles, generate, overlaps, section_meetings


def sec(class_no, course, section, meetings, component="LEC", link_to=None, instructor="Prof A", reservation=None):
    ms = [{"days": list(d), "start": s, "end": e, "online": False} for d, s, e in meetings]
    return {
        "class_no": class_no, "course_key": course, "section": section, "component": component,
        "link_to": link_to, "instructor": instructor, "instructors": [instructor] if instructor else [],
        "meetings": ms, "meets": bool(ms), "non_meeting_reason": None if ms else "online_async",
        "reservation_note": reservation,
    }


# ---------------------------------------------------------------- overlap detection

def test_overlap_detected_same_day():
    a = section_meetings(sec(1, "A", "600", [("MW", "10:00", "11:20")]))
    b = section_meetings(sec(2, "B", "600", [("W", "11:00", "12:00")]))
    assert overlaps(a, b)


def test_no_overlap_on_different_days():
    a = section_meetings(sec(1, "A", "600", [("MW", "10:00", "11:20")]))
    b = section_meetings(sec(2, "B", "600", [("TR", "10:00", "11:20")]))
    assert not overlaps(a, b)


def test_overlapping_sections_are_never_combined():
    sections = [sec(1, "A", "600", [("MW", "10:00", "11:20")]),
                sec(2, "B", "600", [("MW", "11:00", "12:20")]),
                sec(3, "B", "601", [("TR", "11:00", "12:20")])]
    res = generate(sections, ["A", "B"], Constraints())
    assert len(res["schedules"]) == 1
    assert sorted(res["schedules"][0]["class_nos"]) == [1, 3]


# ---------------------------------------------------------------- back-to-back

def test_back_to_back_classes_do_not_conflict():
    sections = [sec(1, "A", "600", [("MW", "10:00", "11:20")]),
                sec(2, "B", "600", [("MW", "11:20", "12:40")])]
    res = generate(sections, ["A", "B"], Constraints())
    assert len(res["schedules"]) == 1
    assert "no gaps" in " ".join(res["schedules"][0]["reasons"])


def test_one_minute_overlap_conflicts():
    sections = [sec(1, "A", "600", [("MW", "10:00", "11:21")]),
                sec(2, "B", "600", [("MW", "11:20", "12:40")])]
    res = generate(sections, ["A", "B"], Constraints())
    assert res["schedules"] == []
    assert res["blockers"][0]["type"] == "pair"


# ---------------------------------------------------------------- no-solution cases

def test_days_off_blocker_is_named():
    sections = [sec(1, "A", "600", [("F", "09:00", "10:00")])]
    res = generate(sections, ["A"], Constraints(days_off=["F"]))
    assert res["schedules"] == []
    b = res["blockers"][0]
    assert b["course"] == "A" and "days_off" in b["constraints"] and b["relax_to_fix"] == ["days_off"]


def test_excluded_instructor_blocker_is_named():
    sections = [sec(1, "A", "600", [("M", "09:00", "10:00")], instructor="Dr X")]
    res = generate(sections, ["A"], Constraints(excluded_instructors={"A": ["dr  x"]}))
    assert res["schedules"] == []
    assert res["blockers"][0]["constraints"] == ["excluded_instructor"]


def test_max_gap_blocker_found_by_relaxation():
    sections = [sec(1, "A", "600", [("M", "09:00", "10:00")]),
                sec(2, "B", "600", [("M", "14:00", "15:00")])]
    res = generate(sections, ["A", "B"], Constraints(max_gap=60))
    assert res["schedules"] == []
    assert res["blockers"][0]["type"] == "constraint"
    assert res["blockers"][0]["relax_to_fix"] == ["max_gap"]


def test_unknown_course():
    res = generate([sec(1, "A", "600", [("M", "09:00", "10:00")])], ["ZZZ 999"], Constraints())
    assert res["blockers"][0]["type"] == "unknown_course"


def test_time_window_and_blocked_ranges():
    sections = [sec(1, "A", "600", [("M", "08:00", "09:00")]),
                sec(2, "A", "601", [("M", "12:00", "13:00")]),
                sec(3, "A", "602", [("T", "12:00", "13:00")])]
    c = Constraints(earliest_start="09:00", blocked=[{"day": "M", "start": "11:30", "end": "12:30"}])
    res = generate(sections, ["A"], c)
    assert [s["class_nos"] for s in res["schedules"]] == [[3]]


# ---------------------------------------------------------------- linked sections

def test_lab_and_lecture_both_required():
    sections = [sec(1, "A", "600", [("MW", "09:00", "10:00")]),
                sec(2, "A", "60L1", [("T", "09:00", "12:00")], component="LAB"),
                sec(3, "A", "60L2", [("R", "09:00", "12:00")], component="LAB")]
    bundles, _ = build_bundles("A", sections, Constraints())
    assert sorted(b.class_nos for b in bundles) == [[1, 2], [1, 3]]


def test_linked_recitation_must_match_lecture():
    sections = [sec(1, "A", "600", [("MW", "09:00", "10:00")]),
                sec(2, "A", "601", [("MW", "13:00", "14:00")]),
                sec(3, "A", "600R", [("F", "09:00", "10:00")], component="REC", link_to="600"),
                sec(4, "A", "601R", [("F", "13:00", "14:00")], component="REC", link_to="601")]
    bundles, _ = build_bundles("A", sections, Constraints())
    assert sorted(b.class_nos for b in bundles) == [[1, 3], [2, 4]]


def test_lab_conflicting_with_its_own_lecture_is_dropped():
    sections = [sec(1, "A", "600", [("M", "09:00", "10:00")]),
                sec(2, "A", "60L1", [("M", "09:30", "11:00")], component="LAB")]
    res = generate(sections, ["A"], Constraints())
    assert res["schedules"] == []
    assert "overlap each other" in res["blockers"][0]["message"]


def test_locked_section_is_respected():
    sections = [sec(1, "A", "600", [("M", "09:00", "10:00")]),
                sec(2, "A", "601", [("T", "09:00", "10:00")])]
    res = generate(sections, ["A"], Constraints(locked=[2]))
    assert [s["class_nos"] for s in res["schedules"]] == [[2]]


def test_multi_meeting_section_checks_every_meeting():
    # Section 1 has a lecture MW and a lab F; the lab collides with course B.
    sections = [sec(1, "A", "600", [("MW", "09:00", "10:00"), ("F", "09:00", "12:00")]),
                sec(2, "B", "600", [("F", "11:00", "12:00")])]
    res = generate(sections, ["A", "B"], Constraints())
    assert res["schedules"] == []


# ---------------------------------------------------------------- non-meeting sections

def test_online_section_never_conflicts_and_is_listed_separately():
    sections = [sec(1, "A", "600", [("MW", "09:00", "10:00")]),
                sec(2, "B", "600", [])]
    res = generate(sections, ["A", "B"], Constraints(days_off=["T", "R", "F"], earliest_start="08:00", latest_end="11:00"))
    assert len(res["schedules"]) == 1
    sch = res["schedules"][0]
    assert [u["class_no"] for u in sch["unscheduled"]] == [2]


def test_online_recitation_linked_to_lecture():
    sections = [sec(1, "A", "600", [("TR", "09:00", "10:50")]),
                sec(2, "A", "600R", [], component="REC", link_to="600")]
    res = generate(sections, ["A"], Constraints())
    assert res["schedules"][0]["class_nos"] == [1, 2]
    assert res["schedules"][0]["campus_days"] == ["T", "R"]


# ---------------------------------------------------------------- scoring

def test_fewer_campus_days_rank_higher():
    sections = [sec(1, "A", "600", [("MW", "09:00", "10:00")]),
                sec(2, "A", "601", [("T", "09:00", "10:00")]),
                sec(3, "B", "600", [("T", "10:00", "11:00")])]
    res = generate(sections, ["A", "B"], Constraints())
    assert res["schedules"][0]["class_nos"] == [2, 3]
    assert res["schedules"][0]["campus_days"] == ["T"]


def test_smaller_gaps_rank_higher_and_preference_bonus():
    sections = [sec(1, "A", "600", [("MW", "11:00", "12:00")], instructor="Dr P"),
                sec(2, "A", "601", [("MW", "13:00", "14:00")], instructor="Dr Q"),
                sec(3, "B", "600", [("M", "10:00", "11:00")])]
    res = generate(sections, ["A", "B"], Constraints())
    assert res["schedules"][0]["class_nos"] == [1, 3]
    res = generate(sections, ["A", "B"], Constraints(preferred_instructors={"A": ["Dr Q"]}))
    assert res["schedules"][0]["class_nos"] == [2, 3]
    assert any("preferred instructor" in r for r in res["schedules"][0]["reasons"])


def test_same_time_alternatives_are_grouped():
    sections = [sec(1, "A", "600", [("MW", "09:00", "10:00")], instructor="Dr P"),
                sec(2, "A", "601", [("MW", "09:00", "10:00")], instructor="Dr Q")]
    res = generate(sections, ["A"], Constraints())
    assert len(res["schedules"]) == 1
    assert len(res["schedules"][0]["alternatives"]) == 1
