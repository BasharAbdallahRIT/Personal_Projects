from pathlib import Path

import pytest
from fastapi.testclient import TestClient

DATA = Path(__file__).resolve().parents[2] / "data" / "sections.json"
pytestmark = pytest.mark.skipif(not DATA.exists(), reason="run `python -m backend.parser` first")


@pytest.fixture(scope="module")
def client():
    from backend.api.main import app
    return TestClient(app)


def test_terms(client):
    r = client.get("/terms")
    assert r.status_code == 200
    assert [t["term"] for t in r.json()] == ["Fall 2026", "Spring 2027"]


def test_courses_search_and_attribute(client):
    r = client.get("/courses", params={"term": "Fall 2026", "q": "math181"})
    assert any(c["course_key"] == "MATH 181" for c in r.json())
    ge = client.get("/courses", params={"term": "Fall 2026", "attribute": "GE"}).json()
    assert ge and all("GE" in c["attribute_codes"] for c in ge)


def test_unknown_term_404(client):
    assert client.get("/courses", params={"term": "Summer 1999"}).status_code == 404


def test_sections(client):
    r = client.get("/sections", params={"course": "MATH 181", "term": "Fall 2026"})
    assert r.status_code == 200
    assert {s["component"] for s in r.json()} == {"LEC", "REC"}


def test_generate_validation(client):
    bad = {"term": "Fall 2026", "courses": ["MATH 181"], "constraints": {"days_off": ["X"]}}
    assert client.post("/generate", json=bad).status_code == 422
    bad = {"term": "Fall 2026", "courses": []}
    assert client.post("/generate", json=bad).status_code == 422
    bad = {"term": "Fall 2026", "courses": ["MATH 181"], "constraints": {"earliest_start": "9am"}}
    assert client.post("/generate", json=bad).status_code == 422


def test_demo_scenario(client):
    body = {"term": "Fall 2026",
            "courses": ["MATH 181", "UWRT 150", "PSYC 101", "EEEE 281", "BIOG 140"],
            "constraints": {"days_off": ["F"], "excluded_instructors": {"*": ["Samar Emara"]}},
            "top_n": 10}
    r = client.post("/generate", json=body)
    assert r.status_code == 200
    res = r.json()
    assert res["schedules"]
    for sch in res["schedules"]:
        assert "F" not in sch["class_days"]
        for course in sch["courses"]:
            for s in course["sections"]:
                assert "Samar Emara" not in s["instructors"]
    scores = [s["score"] for s in res["schedules"]]
    assert scores == sorted(scores, reverse=True)


def test_common_hours_endpoint(client):
    r = client.get("/common-hours", params={"term": "Fall 2026"})
    assert r.status_code == 200
    days = [(w["day"], w["start"], w["end"]) for w in r.json()["terms"]["Fall 2026"]]
    assert days == [("M", "12:05", "13:05"), ("W", "12:05", "13:05")]
    assert client.get("/common-hours", params={"term": "Nope"}).status_code == 404


def test_generate_exclude_common_hour_flag(client):
    body = {"term": "Fall 2026", "courses": ["MATH 181", "UWRT 150", "PSYC 101", "EEEE 281", "BIOG 140"],
            "constraints": {"max_gap": 30}}
    on = client.post("/generate", json=body).json()
    body["constraints"]["exclude_common_hour"] = False
    off = client.post("/generate", json=body).json()
    assert on["exclude_common_hour"] is True and off["exclude_common_hour"] is False
    assert len(on["schedules"]) >= len(off["schedules"])


def test_course_timing_flags(client):
    items = {c["course_key"]: c for c in client.get("/courses", params={"term": "Spring 2027"}).json()}
    assert items["MATH 181"]["timing"] == "scheduled" and items["MATH 181"]["unscheduled_sections"] == 4
    tbd = [c for c in items.values() if c["timing"] == "tbd"]
    assert tbd and all(c["all_non_meeting"] for c in tbd)
    assert {c["timing"] for c in items.values()} <= {"scheduled", "online", "tbd"}


def test_generate_places_tbd_only_course_as_unscheduled(client):
    tbd = next(c["course_key"] for c in client.get("/courses", params={"term": "Spring 2027"}).json() if c["timing"] == "tbd")
    res = client.post("/generate", json={"term": "Spring 2027", "courses": ["UWRT 150", tbd]}).json()
    assert res["schedules"]
    assert all(u["course_key"] == tbd for u in res["schedules"][0]["unscheduled"])
