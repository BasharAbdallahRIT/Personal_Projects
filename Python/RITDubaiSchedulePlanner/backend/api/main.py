"""FastAPI app: serves parsed section data and generates schedules."""
from __future__ import annotations

import json
import os
import re
from collections import defaultdict
from functools import lru_cache
from pathlib import Path
from typing import Annotated

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from pydantic import BaseModel, Field, field_validator

from backend.seats.store import SeatStore
from backend.solver.common_hour import LUNCH_RANGE, MAX_LEN, MIN_LEN, detect_common_hours
from backend.solver.engine import Constraints, generate

ROOT = Path(__file__).resolve().parents[2]
SECTIONS_PATH = Path(os.environ.get("SECTIONS_PATH", ROOT / "data" / "sections.json"))
ATTRIBUTES_PATH = Path(os.environ.get("ATTRIBUTES_PATH", ROOT / "data" / "attributes.json"))
TERM_ORDER = ["Fall 2026", "Spring 2027"]

seat_store = SeatStore.from_env()

app = FastAPI(title="RIT Dubai Schedule Planner API", version="1.0.0")
origins = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "*").split(",") if o.strip()]
app.add_middleware(CORSMiddleware, allow_origins=origins, allow_methods=["GET", "POST"], allow_headers=["*"])
app.add_middleware(GZipMiddleware, minimum_size=1000)  # the course list is ~150 KB of JSON


# --------------------------------------------------------------------------- data

@lru_cache(maxsize=1)
def store() -> dict:
    sections = json.loads(SECTIONS_PATH.read_text("utf-8"))
    attributes = json.loads(ATTRIBUTES_PATH.read_text("utf-8")) if ATTRIBUTES_PATH.exists() else []
    by_term: dict[str, list[dict]] = defaultdict(list)
    for s in sections:
        by_term[s["term"]].append(s)
    courses: dict[str, list[dict]] = {}
    for term, secs in by_term.items():
        grouped: dict[str, list[dict]] = defaultdict(list)
        for s in secs:
            grouped[s["course_key"]].append(s)
        courses[term] = [_course_summary(k, v) for k, v in sorted(grouped.items())]
    common = {term: detect_common_hours(secs) for term, secs in by_term.items()}
    return {"by_term": by_term, "courses": courses, "attributes": attributes, "common_hours": common}


def _course_summary(key: str, secs: list[dict]) -> dict:
    lec = [s for s in secs if s["component"] == "LEC"] or secs
    title = max((s["course_name"] for s in lec if s["course_name"]), key=lambda n: lec.count(n), default=key)
    title = re.sub(r"\s+(Lab|Recitation|Studio.*)$", "", title, flags=re.I)
    codes, instructors = [], []
    for s in secs:
        for c in s["attribute_codes"]:
            if c not in codes:
                codes.append(c)
        for i in s["instructors"]:
            if i not in instructors:
                instructors.append(i)
    credits = [s["credits"] for s in lec if s["credits"]]
    return {
        "course_key": key, "subject": secs[0]["subject"], "catalog_no": key.split(" ", 1)[-1],
        "title": title, "department": secs[0]["department"],
        "credits": max(credits) if credits else None,
        "components": sorted({s["component"] for s in secs}),
        "section_count": len(lec), "attribute_codes": codes, "attribute_text": next((s["attribute"] for s in secs if s["attribute"]), None),
        "instructors": sorted(instructors),
        "has_reservations": any(s["reservation_note"] for s in secs),
        "all_non_meeting": not any(s["meets"] for s in secs),
        "timing": _timing(secs),
        "unscheduled_sections": sum(1 for s in secs if not s["meets"]),
    }


def _timing(secs: list[dict]) -> str:
    """'scheduled', 'online' (online only: no set time, or every timed meeting online) or 'tbd' (no time yet)."""
    if not any(s["meets"] for s in secs):
        return "online" if all(s["non_meeting_reason"] == "online_async" for s in secs) else "tbd"
    meetings = [m for s in secs if s["meets"] for m in s["meetings"]]
    return "online" if meetings and all(m.get("online") for m in meetings) else "scheduled"


def _with_seats(sections: list[dict], fetch: bool = True) -> tuple[list[dict], dict]:
    return seat_store.seats_for(sections, fetch=fetch)


def _term_or_404(term: str) -> list[dict]:
    secs = store()["by_term"].get(term)
    if secs is None:
        raise HTTPException(404, f"Unknown term '{term}'. Valid terms: {', '.join(store()['by_term'])}")
    return secs


# --------------------------------------------------------------------------- models

DAY_CODES = {"M", "T", "W", "R", "F", "S", "U"}
HHMM = r"^([01]\d|2[0-3]):[0-5]\d$"


class BlockedRange(BaseModel):
    day: str | None = Field(None, description="weekday code (M T W R F); omit for every day")
    start: str = Field(pattern=HHMM)
    end: str = Field(pattern=HHMM)

    @field_validator("day")
    @classmethod
    def _day(cls, v):
        if v is not None and v not in DAY_CODES:
            raise ValueError(f"day must be one of {sorted(DAY_CODES)}")
        return v

    @field_validator("end")
    @classmethod
    def _order(cls, v, info):
        if "start" in info.data and v <= info.data["start"]:
            raise ValueError("end must be after start")
        return v


class ConstraintsIn(BaseModel):
    preferred_instructors: dict[str, list[str]] = Field(default_factory=dict)
    excluded_instructors: dict[str, list[str]] = Field(default_factory=dict, description="course key or '*' for all courses")
    days_off: list[str] = Field(default_factory=list)
    earliest_start: str | None = Field(None, pattern=HHMM)
    latest_end: str | None = Field(None, pattern=HHMM)
    max_gap: int | None = Field(None, ge=0, le=720, description="minutes")
    blocked: list[BlockedRange] = Field(default_factory=list, max_length=30)
    locked: list[int] = Field(default_factory=list, max_length=20)
    ignore_full: bool = Field(False, description="exclude sections that are full according to live seat counts")
    exclude_common_hour: bool = Field(True, description="do not count the detected common-hour window as gap time")

    @field_validator("days_off")
    @classmethod
    def _days(cls, v):
        bad = [d for d in v if d not in DAY_CODES]
        if bad:
            raise ValueError(f"invalid day codes {bad}; use M T W R F")
        return sorted(set(v), key="MTWRFSU".index)


class GenerateIn(BaseModel):
    term: str
    courses: list[str] = Field(min_length=1, max_length=10)
    constraints: ConstraintsIn = Field(default_factory=ConstraintsIn)
    top_n: int = Field(20, ge=1, le=50)

    @field_validator("courses")
    @classmethod
    def _unique(cls, v):
        v = [" ".join(c.split()) for c in v]
        if len(set(v)) != len(v):
            raise ValueError("courses must be unique")
        return v


# --------------------------------------------------------------------------- routes

@app.get("/health")
def health():
    return {"ok": True, "sections": sum(len(v) for v in store()["by_term"].values())}


@app.get("/terms")
def terms():
    s = store()
    order = sorted(s["by_term"], key=lambda t: TERM_ORDER.index(t) if t in TERM_ORDER else 99)
    return [{"term": t, "sections": len(s["by_term"][t]), "courses": len(s["courses"][t])} for t in order]


@app.get("/common-hours")
def common_hours(term: Annotated[str | None, Query()] = None):
    """Midday windows with no class on that weekday, detected from the published sections."""
    terms_ = [term] if term else list(store()["by_term"])
    for t in terms_:
        _term_or_404(t)
    return {
        "source": "detected from the published schedule; not an official university policy",
        "rule": {"range": [f"{LUNCH_RANGE[0] // 60:02d}:00", f"{LUNCH_RANGE[1] // 60:02d}:00"],
                 "min_minutes": MIN_LEN, "max_minutes": MAX_LEN},
        "terms": {t: store()["common_hours"][t] for t in terms_},
    }


@app.get("/seats")
def seats(term: Annotated[str | None, Query()] = None):
    """Seat-source status, plus per-section counts when a term is given."""
    if not term:
        return {"meta": seat_store.meta()}
    secs, meta = _with_seats(_term_or_404(term), fetch=False)  # never bulk-fetch a whole term
    return {"meta": meta, "seats": {str(s["class_no"]): s["seats"] for s in secs if s["seats"]}}


@app.get("/attributes")
def attributes():
    return store()["attributes"]


@app.get("/courses")
def courses(term: Annotated[str, Query(min_length=1)],
            q: Annotated[str | None, Query(max_length=100)] = None,
            attribute: Annotated[str | None, Query(max_length=40)] = None):
    _term_or_404(term)
    items = store()["courses"][term]
    if q:
        needle = " ".join(q.lower().split())
        compact = needle.replace(" ", "")
        items = [c for c in items if needle in c["title"].lower() or compact in c["course_key"].lower().replace(" ", "")
                 or needle == c["subject"].lower() or any(needle in i.lower() for i in c["instructors"])]
    if attribute:
        a = attribute.lower()
        items = [c for c in items if any(code.lower() == a or code.lower() == f"imm:{a}" for code in c["attribute_codes"])]
    if seat_store.meta()["connected"]:
        keys = {c["course_key"] for c in items}
        open_count: dict[str, list[int]] = {k: [0, 0] for k in keys}
        lec = [s for s in _term_or_404(term) if s["course_key"] in keys and s["component"] == "LEC"]
        for s in _with_seats(lec, fetch=False)[0]:  # cached counts only; search stays fast
            if s["seats"]:
                open_count[s["course_key"]][1] += 1
                if s["seats"]["status"] != "full":
                    open_count[s["course_key"]][0] += 1
        items = [{**c, "open_sections": open_count[c["course_key"]][0], "sections_with_seats": open_count[c["course_key"]][1]}
                 for c in items]
    return items


@app.get("/sections")
def sections(course: Annotated[str, Query(min_length=1)], term: Annotated[str | None, Query()] = None):
    key = " ".join(course.split())
    terms_ = [term] if term else list(store()["by_term"])
    out = []
    for t in terms_:
        out.extend(s for s in _term_or_404(t) if s["course_key"].lower() == key.lower())
    if not out:
        raise HTTPException(404, f"No sections found for '{key}'" + (f" in {term}" if term else ""))
    return _with_seats(out)[0]


@app.post("/generate")
def generate_route(body: GenerateIn):
    wanted = {c.lower() for c in body.courses}
    secs, seat_meta = _with_seats([s for s in _term_or_404(body.term) if s["course_key"].lower() in wanted])
    c = body.constraints
    constraints = Constraints(
        preferred_instructors=c.preferred_instructors,
        excluded_instructors=c.excluded_instructors,
        days_off=c.days_off,
        earliest_start=c.earliest_start,
        latest_end=c.latest_end,
        max_gap=c.max_gap,
        blocked=[b.model_dump() for b in c.blocked],
        locked=c.locked,
        ignore_full=c.ignore_full,
        common_hours={w["day"]: (w["start"], w["end"]) for w in store()["common_hours"][body.term]},
        exclude_common_hour=c.exclude_common_hour,
    )
    if c.earliest_start and c.latest_end and c.latest_end <= c.earliest_start:
        raise HTTPException(422, "latest_end must be after earliest_start")
    result = generate(secs, body.courses, constraints, top_n=body.top_n)
    result["term"] = body.term
    result["courses"] = body.courses
    result["seats"] = seat_meta
    result["common_hours"] = store()["common_hours"][body.term]
    result["exclude_common_hour"] = c.exclude_common_hour
    return result
