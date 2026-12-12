"""Seat counts from RIT's official API (https://api.rit.edu).

The API is used with each user's own key (Authorization: Bearer <key>), which
anyone with an RIT login can create. It returns enrolled-student counts per
section but not capacity, so capacity comes from the published schedule's
"Enr Cap" column.

Constraints that shape this module:
- There is no way to list one term's sections, so sections are looked up one
  at a time (GET /api/courses/MATH-181-600?term=2261).
- The API allows 60 requests per minute per key (HTTP 429 + Retry-After).

So requests never wait on the API. Each call returns whatever is cached and
queues missing or stale sections; a single background worker fetches the
queue at a safe rate, newest requests first, and backs off on 429.
"""
from __future__ import annotations

import json
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import OrderedDict

from .store import seat_status

DEFAULT_BASE = "https://api.rit.edu/api"
NOT_FOUND = object()


def term_code(term_name: str) -> str | None:
    """RIT term codes: '2' + academic-year start (2 digits) + 1 fall / 5 spring / 8 summer.
    Fall 2026 -> 2261, Spring 2027 -> 2265, Summer 2027 -> 2268."""
    m = re.fullmatch(r"\s*(Fall|Spring|Summer)\s+(\d{4})\s*", term_name or "", re.I)
    if not m:
        return None
    season, year = m.group(1).lower(), int(m.group(2))
    start = year if season == "fall" else year - 1
    return f"2{start % 100:02d}{ {'fall': 1, 'spring': 5, 'summer': 8}[season] }"


class RateLimited(Exception):
    def __init__(self, retry_after: float):
        self.retry_after = retry_after


class RitApiSource:
    def __init__(self, key: str, base_url: str = DEFAULT_BASE, ttl: float = 900, timeout: float = 8,
                 per_minute: int = 55, not_found_ttl: float = 6 * 3600, start_worker: bool = True):
        self.key = key
        self.base = base_url.rstrip("/")
        self.ttl = ttl
        self.not_found_ttl = not_found_ttl
        self.timeout = timeout
        self.interval = 60.0 / max(per_minute, 1)
        self._cache: dict[tuple, tuple[float, object]] = {}   # (term_code, code) -> (fetched_at, students|NOT_FOUND)
        self._queue: "OrderedDict[tuple, None]" = OrderedDict()
        self._cond = threading.Condition()
        self._paused_until = 0.0
        self.last_error: str | None = None
        self.last_fetch: float | None = None
        self._worker: threading.Thread | None = None
        self._start_worker = start_worker

    # ------------------------------------------------------------------ HTTP
    def _get(self, path: str):
        req = urllib.request.Request(f"{self.base}/{path}", headers={
            "Authorization": f"Bearer {self.key}", "Accept": "application/json",
            "User-Agent": "rit-dubai-schedule-planner"})
        try:
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as exc:
            if exc.code == 404:
                return NOT_FOUND
            if exc.code == 429:
                raise RateLimited(float(exc.headers.get("Retry-After") or 60)) from exc
            if exc.code == 401:
                raise PermissionError("RIT API rejected the key (expired or invalid)") from exc
            raise

    def fetch_one(self, key: tuple) -> None:
        tc, code = key
        data = self._get(f"courses/{urllib.parse.quote(code)}?term={tc}")
        students = data["students"] if isinstance(data, dict) and isinstance(data.get("students"), int) else NOT_FOUND
        with self._cond:
            self._cache[key] = (time.time(), students)
        self.last_fetch = time.time()

    # ------------------------------------------------------------------ worker
    def _ensure_worker(self):
        if self._start_worker and (self._worker is None or not self._worker.is_alive()):
            self._worker = threading.Thread(target=self._run, name="rit-seat-worker", daemon=True)
            self._worker.start()

    def _run(self):
        while True:
            wait = self._paused_until - time.time()
            if wait > 0:  # rate-limited: leave items queued (and visible as pending) until it lifts
                time.sleep(wait)
            with self._cond:
                while not self._queue:
                    self._cond.wait()
                key, _ = self._queue.popitem(last=False)
            started = time.time()
            try:
                self.fetch_one(key)
                self.last_error = None
            except RateLimited as rl:
                self._paused_until = time.time() + rl.retry_after + 1
                self.last_error = f"RIT API rate limit reached; resuming in {int(rl.retry_after)}s"
                self._requeue(key)
                continue
            except PermissionError as exc:
                self.last_error = str(exc)
                with self._cond:
                    self._queue.clear()
                continue
            except Exception as exc:
                self.last_error = f"RIT API unavailable: {exc}"
                self._paused_until = time.time() + 30
                self._requeue(key)
                continue
            time.sleep(max(0.0, self.interval - (time.time() - started)))  # stay under the per-minute cap

    def _requeue(self, key):
        with self._cond:
            self._queue[key] = None
            self._queue.move_to_end(key, last=False)

    def run_queue_now(self, limit: int | None = None) -> int:
        """Synchronously drain the queue (used by tests and the warm-up CLI)."""
        done = 0
        while self._queue and (limit is None or done < limit):
            with self._cond:
                key, _ = self._queue.popitem(last=False)
            self.fetch_one(key)
            done += 1
        return done

    # ------------------------------------------------------------------ public
    @staticmethod
    def section_code(sec: dict) -> str:
        return f"{sec['subject']}-{sec['catalog_no']}-{sec['section']}".upper()

    def _fresh(self, key, now) -> bool:
        hit = self._cache.get(key)
        if not hit:
            return False
        ttl = self.not_found_ttl if hit[1] is NOT_FOUND else self.ttl
        return now - hit[0] < ttl

    def attach(self, sections: list[dict], fetch: bool = True) -> list[dict]:
        """Return copies of sections with a 'seats' field from the cache. When
        fetch is True, missing or stale sections are queued for the worker
        (ahead of older requests); the call itself never waits on the API."""
        now = time.time()
        out, missing = [], []
        for s in sections:
            tc = term_code(s["term"])
            key = (tc, self.section_code(s)) if tc else None
            hit = self._cache.get(key) if key else None
            seats = None
            if hit and hit[1] is not NOT_FOUND:
                seats = {**seat_status(hit[1], s.get("enrollment_cap")), "fetched_at": hit[0]}
            if key and not self._fresh(key, now):
                missing.append(key)
            out.append({**s, "seats": seats})
        if fetch and missing:
            with self._cond:
                for key in reversed(missing):
                    self._queue[key] = None
                    self._queue.move_to_end(key, last=False)
                self._cond.notify()
            self._ensure_worker()
        return out

    def meta(self) -> dict:
        found = sum(1 for _, v in self._cache.values() if v is not NOT_FOUND)
        as_of = None
        if self.last_fetch:
            as_of = time.strftime("%Y-%m-%dT%H:%M:%S%z", time.localtime(self.last_fetch))
            as_of = as_of[:-2] + ":" + as_of[-2:]
        return {"connected": True, "kind": "rit_api", "as_of": as_of,
                "source": "RIT API (enrolled) + published Enr Cap",
                "records": found, "pending": len(self._queue), "error": self.last_error,
                "ttl_seconds": self.ttl, "per_minute": round(60 / self.interval)}
