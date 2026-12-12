import json
import threading
from http.server import BaseHTTPRequestHandler, HTTPServer
from pathlib import Path

import pytest

from backend.seats.store import SeatStore, attach_seats, parse_payload, seat_status
from backend.solver.engine import Constraints, generate
from backend.tests.test_solver import sec

DATA = Path(__file__).resolve().parents[2] / "data" / "sections.json"


def with_seats(section, enrolled, capacity, term="Fall 2026"):
    return {**section, "term": term, "seats": seat_status(enrolled, capacity)}


def test_seat_status_levels():
    assert seat_status(10, 30)["status"] == "open"
    assert seat_status(28, 30)["status"] == "almost_full"
    assert seat_status(30, 30)["status"] == "full"
    assert seat_status(32, 30) == {"enrolled": 32, "capacity": 30, "available": 0, "waitlist": None, "status": "full"}
    assert seat_status(None, 30)["status"] == "unknown"


def test_payload_matches_by_class_no_or_section_code():
    snap = parse_payload({"as_of": "2026-11-14T10:00:00+04:00", "source": "test", "seats": [
        {"term": "Fall 2026", "class_no": "17030", "enrolled": 5, "capacity": 30},
        {"term": "Fall 2026", "course": "math-181-601", "enrolled": "30", "capacity": "30"},
    ]})
    a = {"term": "Fall 2026", "class_no": 17030, "subject": "MATH", "catalog_no": "181", "section": "600"}
    b = {"term": "Fall 2026", "class_no": 17031, "subject": "MATH", "catalog_no": "181", "section": "601"}
    c = {"term": "Spring 2027", "class_no": 17030, "subject": "MATH", "catalog_no": "181", "section": "600"}
    out = attach_seats([a, b, c], snap)
    assert out[0]["seats"]["status"] == "open"
    assert out[1]["seats"]["status"] == "full"
    assert out[2]["seats"] is None
    assert snap.meta()["connected"] and snap.meta()["records"] == 2


def test_invalid_payload_rejected():
    with pytest.raises(ValueError):
        parse_payload({"rows": []})


def test_file_store_reloads_and_survives_bad_file(tmp_path):
    f = tmp_path / "seats.json"
    store = SeatStore(file_path=f)
    assert not store.snapshot().meta()["connected"]  # missing file is fine
    f.write_text(json.dumps({"seats": [{"term": "T", "class_no": 1, "enrolled": 1, "capacity": 2}]}))
    assert store.snapshot().meta()["records"] == 1


def test_feed_store_caches_and_keeps_last_good_data():
    hits = []

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            hits.append(1)
            body = json.dumps({"as_of": "now", "source": "feed",
                               "seats": [{"term": "T", "class_no": 1, "enrolled": 2, "capacity": 2}]}).encode()
            self.send_response(200)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(body)

        def log_message(self, *a):
            pass

    server = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        store = SeatStore(feed_url=f"http://127.0.0.1:{server.server_port}/", ttl=60, timeout=0.5)
        assert store.snapshot().meta()["records"] == 1
        store.snapshot()
        assert len(hits) == 1, "second call within TTL must use the cache"
    finally:
        server.shutdown()
    store.ttl = 0
    snap = store.snapshot()  # server gone: keep old data, report error
    assert snap.meta()["records"] == 1 and "unavailable" in snap.meta()["error"]


def test_ignore_full_excludes_full_sections_and_names_blocker():
    sections = [with_seats(sec(1, "A", "600", [("M", "09:00", "10:00")]), 30, 30),
                with_seats(sec(2, "A", "601", [("T", "09:00", "10:00")]), 10, 30)]
    res = generate(sections, ["A"], Constraints(ignore_full=True))
    assert [s["class_nos"] for s in res["schedules"]] == [[2]]

    only_full = sections[:1]
    res = generate(only_full, ["A"], Constraints(ignore_full=True))
    assert res["blockers"][0]["constraints"] == ["full_section"]
    assert res["blockers"][0]["relax_to_fix"] == ["full_section"]


def test_full_sections_rank_last_when_not_hidden():
    sections = [with_seats(sec(1, "A", "600", [("M", "09:00", "10:00")]), 30, 30),
                with_seats(sec(2, "A", "601", [("M", "09:00", "10:00"), ("W", "09:00", "10:00")]), 10, 30)]
    res = generate(sections, ["A"], Constraints())
    assert res["schedules"][0]["class_nos"] == [2]
    assert any("full" in r for r in res["schedules"][1]["reasons"])
    assert res["schedules"][1]["seat_warnings"][0]["seats"]["status"] == "full"


def test_same_time_open_section_preferred_over_full_one():
    sections = [with_seats(sec(1, "A", "600", [("M", "09:00", "10:00")]), 30, 30),
                with_seats(sec(2, "A", "601", [("M", "09:00", "10:00")]), 10, 30)]
    res = generate(sections, ["A"], Constraints())
    assert res["schedules"][0]["class_nos"] == [2]
    assert res["schedules"][0]["alternatives"][0]["seat_status"] == ["full"]


@pytest.mark.skipif(not DATA.exists(), reason="run `python -m backend.parser` first")
def test_api_merges_seats(tmp_path, monkeypatch):
    from fastapi.testclient import TestClient
    import backend.api.main as main

    f = tmp_path / "seats.json"
    f.write_text(json.dumps({"as_of": "2026-11-14T10:00:00+04:00", "source": "test", "seats": [
        {"term": "Fall 2026", "class_no": 17030, "enrolled": 30, "capacity": 30},
        {"term": "Fall 2026", "class_no": 17031, "enrolled": 5, "capacity": 30},
    ]}))
    monkeypatch.setattr(main, "seat_store", SeatStore(file_path=f))
    client = TestClient(main.app)

    meta = client.get("/seats", params={"term": "Fall 2026"}).json()
    assert meta["meta"]["connected"] and meta["seats"]["17030"]["status"] == "full"

    secs = {s["class_no"]: s for s in client.get("/sections", params={"course": "MATH 181", "term": "Fall 2026"}).json()}
    assert secs[17030]["seats"]["status"] == "full" and secs[17032]["seats"] is None

    course = next(c for c in client.get("/courses", params={"term": "Fall 2026", "q": "MATH 181"}).json()
                  if c["course_key"] == "MATH 181")
    assert course["sections_with_seats"] == 2 and course["open_sections"] == 1

    body = {"term": "Fall 2026", "courses": ["MATH 181"], "constraints": {"ignore_full": True}, "top_n": 50}
    res = client.post("/generate", json=body).json()
    assert res["seats"]["source"] == "test"
    assert all(17030 not in s["class_nos"] for s in res["schedules"])
