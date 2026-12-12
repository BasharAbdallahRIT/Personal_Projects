"""Seat availability, kept separate from the static schedule data.

Seat counts change by the minute while the schedule itself changes once a
term, so they come from their own source and are merged in at request time.

Sources (first one configured wins):
  SEATS_FEED_URL  JSON feed polled over HTTP, cached for SEATS_TTL seconds
  SEATS_FILE      JSON file on disk (default data/seats.json), re-read when it changes

Feed / file format:
  {
    "as_of": "2026-11-14T10:00:00+04:00",   # when the counts were taken
    "source": "RIT Dubai Registrar",         # shown to students
    "seats": [
      {"term": "Fall 2026", "class_no": 17030, "enrolled": 28, "capacity": 30, "waitlist": 0},
      {"term": "Fall 2026", "course": "MATH-181-601", "enrolled": 30, "capacity": 30}
    ]
  }
Each record is matched by class_no, or by "SUBJ-CAT-SECT" when class_no is
missing. If no source is configured the planner works without seat data.
"""
from __future__ import annotations

import json
import os
import threading
import time
import urllib.request
from dataclasses import dataclass, field
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
DEFAULT_FILE = ROOT / "data" / "seats.json"
ALMOST_FULL = 3  # seats left at or below this count as "almost full"


def seat_status(enrolled: int | None, capacity: int | None, waitlist: int | None = None) -> dict:
    if enrolled is None or capacity is None:
        return {"enrolled": enrolled, "capacity": capacity, "available": None,
                "waitlist": waitlist, "status": "unknown"}
    available = capacity - enrolled
    if available <= 0:
        status = "full"
    elif available <= ALMOST_FULL:
        status = "almost_full"
    else:
        status = "open"
    return {"enrolled": enrolled, "capacity": capacity, "available": max(available, 0),
            "waitlist": waitlist, "status": status}


def _int(v):
    try:
        return int(float(v)) if v not in (None, "") else None
    except (TypeError, ValueError):
        return None


def section_code_key(term: str, subject: str | None, catalog: str | None, section: str | None) -> tuple:
    return (term, f"{(subject or '').strip().upper()}-{(catalog or '').strip().upper()}-{(section or '').strip().upper()}")


@dataclass
class SeatSnapshot:
    by_class: dict[tuple, dict] = field(default_factory=dict)
    by_code: dict[tuple, dict] = field(default_factory=dict)
    as_of: str | None = None
    source: str | None = None
    loaded_at: float | None = None
    error: str | None = None
    kind: str = "none"  # none | file | feed

    def lookup(self, section: dict) -> dict | None:
        rec = self.by_class.get((section["term"], section["class_no"]))
        if rec is None:
            rec = self.by_code.get(section_code_key(section["term"], section.get("subject"),
                                                    section.get("catalog_no"), section.get("section")))
        return rec

    def meta(self) -> dict:
        return {"connected": bool(self.by_class or self.by_code), "kind": self.kind, "as_of": self.as_of,
                "source": self.source, "records": len(self.by_class) + len(self.by_code),
                "error": self.error}


def parse_payload(payload: dict) -> SeatSnapshot:
    if not isinstance(payload, dict) or not isinstance(payload.get("seats"), list):
        raise ValueError("seat data must be an object with a 'seats' list")
    snap = SeatSnapshot(as_of=payload.get("as_of"), source=payload.get("source"))
    for rec in payload["seats"]:
        if not isinstance(rec, dict) or not rec.get("term"):
            continue
        status = seat_status(_int(rec.get("enrolled")), _int(rec.get("capacity")), _int(rec.get("waitlist")))
        class_no = _int(rec.get("class_no"))
        if class_no is not None:
            snap.by_class[(rec["term"], class_no)] = status
        elif rec.get("course"):
            snap.by_code[(rec["term"], str(rec["course"]).strip().upper())] = status
    return snap


class SeatStore:
    """Thread-safe cache around the configured seat source."""

    def __init__(self, feed_url: str | None = None, file_path: Path | None = None, ttl: float = 300,
                 timeout: float = 8, rit_api=None):
        self.feed_url = feed_url
        self.file_path = file_path
        self.ttl = ttl
        self.timeout = timeout
        self.rit_api = rit_api  # RitApiSource, used instead of feed/file when configured
        self._snap = SeatSnapshot()
        self._mtime: float | None = None
        self._lock = threading.Lock()

    @classmethod
    def from_env(cls) -> "SeatStore":
        load_env_file(ROOT / ".env")
        rit = None
        if os.environ.get("RIT_API_KEY") and not os.environ.get("SEATS_FEED_URL"):
            from .rit_api import DEFAULT_BASE, RitApiSource
            rit = RitApiSource(os.environ["RIT_API_KEY"], base_url=os.environ.get("RIT_API_BASE", DEFAULT_BASE),
                               ttl=float(os.environ.get("SEATS_TTL", "900")))
        return cls(feed_url=os.environ.get("SEATS_FEED_URL") or None,
                   file_path=Path(os.environ.get("SEATS_FILE", DEFAULT_FILE)),
                   ttl=float(os.environ.get("SEATS_TTL", "300")), rit_api=rit)

    def seats_for(self, sections: list[dict], fetch: bool = True) -> tuple[list[dict], dict]:
        """Sections with a 'seats' field, plus source metadata. With the RIT API
        source, fetch=False only uses counts that are already cached."""
        if self.rit_api is not None:
            return self.rit_api.attach(sections, fetch=fetch), self.rit_api.meta()
        snap = self.snapshot()
        return attach_seats(sections, snap), snap.meta()

    def meta(self) -> dict:
        return self.rit_api.meta() if self.rit_api is not None else self.snapshot().meta()

    def snapshot(self) -> SeatSnapshot:
        with self._lock:
            if self.feed_url:
                self._refresh_feed()
            elif self.file_path:
                self._refresh_file()
            return self._snap

    def _refresh_feed(self):
        if self._snap.loaded_at and time.time() - self._snap.loaded_at < self.ttl:
            return
        try:
            req = urllib.request.Request(self.feed_url, headers={"Accept": "application/json",
                                                                 "User-Agent": "rit-dubai-schedule-planner"})
            with urllib.request.urlopen(req, timeout=self.timeout) as resp:
                snap = parse_payload(json.loads(resp.read().decode("utf-8")))
            snap.kind, snap.loaded_at = "feed", time.time()
            self._snap = snap
        except Exception as exc:  # keep the last good data, report the failure
            self._snap.error = f"seat feed unavailable: {exc}"
            self._snap.kind = "feed"
            self._snap.loaded_at = time.time()  # back off for one TTL before retrying

    def _refresh_file(self):
        try:
            mtime = self.file_path.stat().st_mtime
        except FileNotFoundError:
            self._snap, self._mtime = SeatSnapshot(), None
            return
        if mtime == self._mtime:
            return
        try:
            snap = parse_payload(json.loads(self.file_path.read_text("utf-8")))
            snap.kind, snap.loaded_at = "file", time.time()
            self._snap, self._mtime = snap, mtime
        except Exception as exc:
            self._snap.error = f"seat file unreadable: {exc}"
            self._mtime = mtime


def load_env_file(path: Path) -> None:
    """Minimal .env support (KEY=VALUE lines); real environment variables win."""
    try:
        lines = path.read_text("utf-8").splitlines()
    except FileNotFoundError:
        return
    for line in lines:
        line = line.strip()
        if not line or line.startswith("#") or "=" not in line:
            continue
        key, value = line.split("=", 1)
        os.environ.setdefault(key.strip(), value.strip().strip('"').strip("'"))


def attach_seats(sections: list[dict], snap: SeatSnapshot) -> list[dict]:
    """Return copies of the sections with a 'seats' field (None when unknown)."""
    if not (snap.by_class or snap.by_code):
        return [{**s, "seats": None} for s in sections]
    return [{**s, "seats": snap.lookup(s)} for s in sections]
