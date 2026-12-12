import json
import threading
import time
from http.server import BaseHTTPRequestHandler, HTTPServer
from urllib.parse import parse_qs, urlparse

import pytest

from backend.seats.rit_api import RateLimited, RitApiSource, term_code
from backend.seats.store import SeatStore

ENROLLED = {("2261", "MATH-181-600"): 32, ("2261", "MATH-181-601"): 12}


@pytest.fixture()
def fake_api():
    state = {"calls": [], "limit_after": None}

    class Handler(BaseHTTPRequestHandler):
        def do_GET(self):
            url = urlparse(self.path)
            state["calls"].append(url.path)
            if state["limit_after"] is not None and len(state["calls"]) > state["limit_after"]:
                self.send_response(429)
                self.send_header("Retry-After", "37")
                self.end_headers()
                return
            if self.headers.get("Authorization") != "Bearer good-key":
                return self._send(401, {"message": "Incorrect or missing authorization."})
            if url.path.startswith("/api/courses/"):
                code = url.path.rsplit("/", 1)[1]
                term = parse_qs(url.query).get("term", [""])[0]
                if (term, code) in ENROLLED:
                    return self._send(200, {"course_code": code, "students": ENROLLED[(term, code)]})
                return self._send(404, "Course section not found.")
            return self._send(404, {"message": "API endpoint not found."})

        def _send(self, code, body):
            data = (json.dumps(body) if not isinstance(body, str) else body).encode()
            self.send_response(code)
            self.send_header("Content-Type", "application/json")
            self.end_headers()
            self.wfile.write(data)

        def log_message(self, *a):
            pass

    server = HTTPServer(("127.0.0.1", 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield f"http://127.0.0.1:{server.server_port}/api", state
    server.shutdown()


def sec(class_no, section, cap=30, catalog="181", term="Fall 2026"):
    return {"term": term, "class_no": class_no, "subject": "MATH", "catalog_no": catalog,
            "section": section, "enrollment_cap": cap}


def source(base, key="good-key", **kw):
    return RitApiSource(key, base_url=base, start_worker=False, **kw)


def test_term_codes():
    assert term_code("Fall 2026") == "2261"
    assert term_code("Spring 2027") == "2265"
    assert term_code("Summer 2027") == "2268"
    assert term_code("Spring 2024") == "2235"
    assert term_code("Winter 2003") is None


def test_attach_never_waits_and_queues_missing(fake_api):
    base, state = fake_api
    src = source(base)
    out = src.attach([sec(1, "600"), sec(2, "601")])
    assert [s["seats"] for s in out] == [None, None]
    assert state["calls"] == [] and src.meta()["pending"] == 2


def test_counts_merged_with_published_capacity(fake_api):
    base, _ = fake_api
    src = source(base)
    sections = [sec(1, "600"), sec(2, "601"), sec(3, "60L1")]
    src.attach(sections)
    assert src.run_queue_now() == 3
    out = {s["class_no"]: s["seats"] for s in src.attach(sections)}
    assert out[1]["status"] == "full" and out[1]["enrolled"] == 32 and out[1]["capacity"] == 30
    assert out[2]["status"] == "open" and out[2]["available"] == 18
    assert out[3] is None  # not in the API: no seat data, not an error
    assert src.meta()["pending"] == 0 and src.meta()["records"] == 2


def test_fresh_results_and_misses_are_not_refetched(fake_api):
    base, state = fake_api
    src = source(base)
    sections = [sec(1, "600"), sec(3, "60L1")]
    src.attach(sections)
    src.run_queue_now()
    n = len(state["calls"])
    src.attach(sections)
    assert src.meta()["pending"] == 0 and len(state["calls"]) == n


def test_newest_request_is_fetched_first(fake_api):
    base, _ = fake_api
    src = source(base)
    src.attach([sec(1, "600")])
    src.attach([sec(2, "601")])
    assert list(src._queue)[0][1] == "MATH-181-601"


def test_fetch_false_only_reads_cache(fake_api):
    base, state = fake_api
    src = source(base)
    assert src.attach([sec(1, "600")], fetch=False)[0]["seats"] is None
    assert src.meta()["pending"] == 0 and state["calls"] == []


def test_rate_limit_raises_with_retry_after(fake_api):
    base, state = fake_api
    state["limit_after"] = 0
    src = source(base)
    with pytest.raises(RateLimited) as exc:
        src.fetch_one(("2261", "MATH-181-600"))
    assert exc.value.retry_after == 37


def test_worker_pauses_on_rate_limit_and_keeps_item(fake_api):
    base, state = fake_api
    state["limit_after"] = 1
    src = RitApiSource("good-key", base_url=base, per_minute=6000)
    src.attach([sec(1, "600"), sec(2, "601")])
    deadline = time.time() + 5
    while "rate limit" not in (src.meta()["error"] or "") and time.time() < deadline:
        time.sleep(0.05)
    meta = src.meta()
    assert "rate limit" in meta["error"]
    assert meta["records"] == 1 and meta["pending"] == 1  # second item waits for Retry-After


def test_bad_key_is_reported(fake_api):
    base, _ = fake_api
    src = source(base, key="wrong-key")
    with pytest.raises(PermissionError):
        src.fetch_one(("2261", "MATH-181-600"))


def test_store_prefers_rit_api_when_configured(fake_api):
    base, _ = fake_api
    src = source(base)
    store = SeatStore(rit_api=src)
    store.seats_for([sec(1, "600")])
    src.run_queue_now()
    secs, meta = store.seats_for([sec(1, "600")])
    assert meta["kind"] == "rit_api" and secs[0]["seats"]["status"] == "full"
