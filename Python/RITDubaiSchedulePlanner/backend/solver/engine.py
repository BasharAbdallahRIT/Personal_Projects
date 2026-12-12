"""Conflict-free schedule generation.

A *bundle* is one valid way to take a course: one section of each component
(lecture, lab, recitation, studio), respecting section links such as
600 <-> 600R and with no internal overlap. The solver picks one bundle per
course by backtracking (fewest options first), pruning on any time overlap,
then scores complete schedules and keeps the top N.
"""
from __future__ import annotations

import heapq
import re
import itertools
import time
from collections import defaultdict
from dataclasses import dataclass, field

DAY_ORDER = ["M", "T", "W", "R", "F", "S", "U"]
DAY_NAMES = {"M": "Mon", "T": "Tue", "W": "Wed", "R": "Thu", "F": "Fri", "S": "Sat", "U": "Sun"}
GAP_TOLERANCE = 15  # minutes between classes that do not count as a gap


def to_min(hhmm: str | None) -> int | None:
    if not hhmm:
        return None
    h, m = hhmm.split(":")
    return int(h) * 60 + int(m)


def fmt_min(m: int) -> str:
    return f"{m // 60:02d}:{m % 60:02d}"


def fmt_dur(m: int) -> str:
    h, mm = divmod(int(m), 60)
    return f"{h}h{mm:02d}m" if h else f"{mm}m"


def norm_name(name: str | None) -> str:
    return " ".join((name or "").lower().split())


@dataclass
class Constraints:
    preferred_instructors: dict[str, list[str]] = field(default_factory=dict)  # course_key -> names
    excluded_instructors: dict[str, list[str]] = field(default_factory=dict)   # course_key or "*" -> names
    days_off: list[str] = field(default_factory=list)
    earliest_start: str | None = None
    latest_end: str | None = None
    max_gap: int | None = None  # minutes
    blocked: list[dict] = field(default_factory=list)  # {day, start, end}
    locked: list[int] = field(default_factory=list)    # class numbers
    ignore_full: bool = False  # drop sections whose live seat count says full
    # Detected free windows per weekday code, e.g. {"M": ("12:05", "13:05")}.
    common_hours: dict[str, tuple[str, str]] = field(default_factory=dict)
    exclude_common_hour: bool = True  # do not count common-hour minutes as gap time

    def gap_windows(self) -> dict[int, tuple[int, int]]:
        """Day index -> (start, end) minutes of the windows to subtract from gaps."""
        if not self.exclude_common_hour:
            return {}
        out = {}
        for d, (a, b) in self.common_hours.items():
            if d in DAY_ORDER and to_min(a) is not None and to_min(b) is not None:
                out[DAY_ORDER.index(d)] = (to_min(a), to_min(b))
        return out

    def excluded_for(self, course: str) -> set[str]:
        return {norm_name(n) for n in self.excluded_instructors.get(course, []) + self.excluded_instructors.get("*", [])}

    def preferred_for(self, course: str) -> set[str]:
        return {norm_name(n) for n in self.preferred_instructors.get(course, [])}


@dataclass
class Bundle:
    course: str
    sections: list[dict]
    meetings: list[tuple[int, int, int, bool]]  # (day index, start, end, online)
    instructors: set[str]

    @property
    def class_nos(self) -> list[int]:
        return [s["class_no"] for s in self.sections]


# --------------------------------------------------------------------------- section filters

def seat_state(sec: dict) -> str:
    seats = sec.get("seats")
    return seats["status"] if seats else "unknown"


def section_meetings(sec: dict) -> list[tuple[int, int, int, bool]]:
    out = []
    for m in sec.get("meetings") or []:
        s, e = to_min(m.get("start")), to_min(m.get("end"))
        if s is None or e is None:
            continue
        for d in m.get("days") or []:
            if d in DAY_ORDER:
                out.append((DAY_ORDER.index(d), s, e, bool(m.get("online"))))
    return out


def section_violation(sec: dict, c: Constraints) -> str | None:
    """Return the name of the first hard constraint this section breaks."""
    if c.ignore_full and seat_state(sec) == "full":
        return "full_section"
    excluded = c.excluded_for(sec["course_key"])
    if excluded and any(norm_name(i) in excluded for i in sec.get("instructors") or []):
        return "excluded_instructor"
    meetings = section_meetings(sec)
    off = {DAY_ORDER.index(d) for d in c.days_off if d in DAY_ORDER}
    if any(d in off for d, *_ in meetings):
        return "days_off"
    lo, hi = to_min(c.earliest_start), to_min(c.latest_end)
    if any((lo is not None and s < lo) or (hi is not None and e > hi) for _, s, e, _ in meetings):
        return "time_window"
    for b in c.blocked:
        bd = b.get("day")
        bs, be = to_min(b.get("start")), to_min(b.get("end"))
        if bs is None or be is None:
            continue
        days = [DAY_ORDER.index(x) for x in (bd if isinstance(bd, list) else [bd]) if x in DAY_ORDER] if bd else list(range(7))
        if any(d in days and s < be and bs < e for d, s, e, _ in meetings):
            return "blocked_time"
    return None


def overlaps(a: list[tuple], b: list[tuple]) -> bool:
    for d1, s1, e1, _ in a:
        for d2, s2, e2, _ in b:
            if d1 == d2 and s1 < e2 and s2 < e1:
                return True
    return False


def build_bundles(course: str, sections: list[dict], c: Constraints, apply_filters: bool = True):
    """Return (bundles, diagnostics) for one course."""
    by_comp: dict[str, list[dict]] = defaultdict(list)
    for s in sections:
        by_comp[s.get("component") or "LEC"].append(s)
    locked = set(c.locked)
    diag = {"total_sections": len(sections), "eliminated": defaultdict(int), "locked": False}

    allowed: dict[str, list[dict]] = {}
    for comp, secs in by_comp.items():
        keep = secs
        if locked & {s["class_no"] for s in secs}:
            keep = [s for s in secs if s["class_no"] in locked]
            diag["locked"] = True
            diag["eliminated"]["locked_section"] += len(secs) - len(keep)
        if apply_filters:
            filtered = []
            for s in keep:
                v = section_violation(s, c)
                if v:
                    diag["eliminated"][v] += 1
                else:
                    filtered.append(s)
            keep = filtered
        allowed[comp] = keep

    comps = sorted(allowed, key=lambda k: (k != "LEC", k))
    bundles: list[Bundle] = []
    internal_conflicts = 0
    link_mismatch = 0
    for combo in itertools.product(*(allowed[k] for k in comps)):
        lec = next((s for s in combo if s.get("component") == "LEC"), None)
        if lec is not None and any(s.get("link_to") and s["link_to"] != lec["section"] for s in combo):
            link_mismatch += 1
            continue
        meetings: list[tuple] = []
        ok = True
        for s in combo:
            ms = section_meetings(s)
            if overlaps(meetings, ms):
                ok = False
                break
            meetings.extend(ms)
        if not ok:
            internal_conflicts += 1
            continue
        instructors = {norm_name(i) for s in combo for i in (s.get("instructors") or [])}
        bundles.append(Bundle(course, list(combo), meetings, instructors))
    diag["internal_conflicts"] = internal_conflicts
    diag["link_mismatch"] = link_mismatch
    diag["eliminated"] = dict(diag["eliminated"])
    return bundles, diag


# --------------------------------------------------------------------------- gaps

def effective_gap(day: int, end: int, start: int, windows: dict[int, tuple[int, int]]) -> tuple[int, int]:
    """(effective gap, minutes excluded) between a class ending at `end` and the next starting at `start`.

    The effective gap is the raw gap minus its overlap with that day's
    common-hour window; with no window (or the toggle off) it is the raw gap.
    """
    raw = start - end
    if raw <= 0:
        return max(raw, 0), 0
    w = windows.get(day)
    if not w:
        return raw, 0
    overlap = max(0, min(start, w[1]) - max(end, w[0]))
    return raw - overlap, overlap


def day_gaps(per_day: dict[int, list[tuple[int, int]]], windows: dict[int, tuple[int, int]]):
    """Yield (day, effective gap, excluded minutes) for consecutive timed meetings on each day."""
    for d, ivs in per_day.items():
        srt = sorted(ivs)
        for (_, e1), (s2, _) in zip(srt, srt[1:]):
            g, ex = effective_gap(d, e1, s2, windows)
            yield d, g, ex


# --------------------------------------------------------------------------- scoring

def schedule_stats(bundles: list[Bundle], windows: dict[int, tuple[int, int]] | None = None) -> dict:
    windows = windows or {}
    per_day: dict[int, list[tuple[int, int, bool]]] = defaultdict(list)
    for b in bundles:
        for d, s, e, online in b.meetings:
            per_day[d].append((s, e, online))
    campus_days, gaps, raw_gaps, max_gap, excluded = [], 0, 0, 0, 0
    earliest, latest = None, None
    for d, ms in per_day.items():
        ms.sort()
        if any(not o for *_, o in ms):
            campus_days.append(d)
        for (s1, e1, _), (s2, e2, _) in zip(ms, ms[1:]):
            g, ex = effective_gap(d, e1, s2, windows)
            if g > GAP_TOLERANCE:
                gaps += g
            if s2 - e1 > GAP_TOLERANCE:
                raw_gaps += s2 - e1
            excluded += ex
            max_gap = max(max_gap, g)
        earliest = ms[0][0] if earliest is None else min(earliest, ms[0][0])
        latest = max(e for _, e, _ in ms) if latest is None else max(latest, max(e for _, e, _ in ms))
    return {"class_days": sorted(per_day), "campus_days": sorted(campus_days), "total_gap": gaps,
            "raw_gap": raw_gaps, "common_hour_excluded": excluded, "max_gap": max_gap, "earliest": earliest, "latest": latest}


def score_schedule(bundles: list[Bundle], c: Constraints) -> tuple[float, list[str], dict]:
    st = schedule_stats(bundles, c.gap_windows())
    score = 100.0
    reasons = []
    n_days = len(st["campus_days"])
    score -= 8 * n_days
    reasons.append(f"{n_days} campus day{'s' if n_days != 1 else ''}"
                   + (f" ({' '.join(DAY_NAMES[DAY_ORDER[d]] for d in st['campus_days'])})" if n_days else "")
                   + f" (-{8 * n_days})")
    online_only = [d for d in st["class_days"] if d not in st["campus_days"]]
    if online_only:
        reasons.append(f"online-only on {' '.join(DAY_NAMES[DAY_ORDER[d]] for d in online_only)}")
    gap_pen = round(st["total_gap"] / 60 * 4, 1)
    score -= gap_pen
    note = ", excluding common hour" if st["common_hour_excluded"] else ""
    reasons.append(f"{fmt_dur(st['total_gap'])} of gaps between classes{note} (-{gap_pen})" if gap_pen
                   else f"no gaps between classes{note}")

    pref_hits = []
    for b in bundles:
        pref = c.preferred_for(b.course)
        if pref and b.instructors & pref:
            pref_hits.append(b.course)
    if pref_hits:
        score += 10 * len(pref_hits)
        reasons.append(f"preferred instructor for {', '.join(pref_hits)} (+{10 * len(pref_hits)})")
    missed = [b.course for b in bundles if c.preferred_for(b.course) and not (b.instructors & c.preferred_for(b.course))]
    if missed:
        reasons.append(f"preferred instructor not available for {', '.join(missed)}")

    early = sum(1 for b in bundles for _, s, _, _ in b.meetings if s < 9 * 60)
    late = sum(1 for b in bundles for _, _, e, _ in b.meetings if e > 18 * 60)
    if early or late:
        score -= early + late
        parts = []
        if early:
            parts.append(f"{early} class{'es' if early > 1 else ''} before 9:00")
        if late:
            parts.append(f"{late} ending after 18:00")
        reasons.append(", ".join(parts) + f" (-{early + late})")

    full = [s for b in bundles for s in b.sections if seat_state(s) == "full"]
    if full:
        score -= 15 * len(full)
        reasons.append(f"{len(full)} section{'s are' if len(full) > 1 else ' is'} full, waitlist only (-{15 * len(full)})")
    tight = [s for b in bundles for s in b.sections if seat_state(s) == "almost_full"]
    if tight:
        score -= 2 * len(tight)
        reasons.append(f"{len(tight)} section{'s' if len(tight) > 1 else ''} almost full (-{2 * len(tight)})")

    reserved = [s for b in bundles for s in b.sections if s.get("reservation_note")]
    if reserved:
        score -= 3 * len(reserved)
        reasons.append(f"{len(reserved)} section{'s have' if len(reserved) > 1 else ' has'} seat reservations (-{3 * len(reserved)})")
    return round(score, 1), reasons, st


# --------------------------------------------------------------------------- search

@dataclass
class SearchResult:
    schedules: list[dict]
    explored: int
    truncated: bool
    elapsed_ms: int


def _search(course_bundles: list[list[Bundle]], c: Constraints, top_n: int, max_leaves: int,
            time_limit: float, find_any: bool = False):
    order = sorted(range(len(course_bundles)), key=lambda i: len(course_bundles[i]))
    lists = [course_bundles[i] for i in order]
    heap: list = []
    groups: dict = {}
    counter = itertools.count()
    explored = 0
    truncated = False
    t0 = time.perf_counter()
    occupied: dict[int, list[tuple[int, int]]] = defaultdict(list)
    chosen: list[Bundle] = []
    max_gap = c.max_gap
    windows = c.gap_windows()

    def fits(b: Bundle) -> bool:
        for d, s, e, _ in b.meetings:
            for s2, e2 in occupied[d]:
                if s < e2 and s2 < e:
                    return False
        return True

    def place(b: Bundle, add: bool):
        for d, s, e, _ in b.meetings:
            if add:
                occupied[d].append((s, e))
            else:
                occupied[d].remove((s, e))

    def leaf():
        nonlocal explored
        explored += 1
        # Gaps are checked on complete schedules only: a course placed later
        # can still fill a gap that looks too long part-way through the search.
        if max_gap is not None and any(g > max_gap for _, g, _ in day_gaps(occupied, windows)):
            return
        if find_any:
            heap.append((0, 0, list(chosen)))
            return
        score, reasons, st = score_schedule(chosen, c)
        sig = tuple(sorted((b.course, tuple(sorted(b.meetings))) for b in chosen))
        current = groups.get(sig)
        if current is None:
            groups[sig] = [score, -next(counter), list(chosen), reasons, st, []]
        elif score > current[0]:
            current[5].append(current[2])
            current[0], current[2], current[3], current[4] = score, list(chosen), reasons, st
        elif len(current[5]) < 25:
            current[5].append(list(chosen))

    nodes = 0

    def rec(i: int) -> bool:
        nonlocal truncated, nodes
        nodes += 1
        if nodes % 4096 == 0 and time.perf_counter() - t0 > time_limit:
            truncated = True
            return True
        if i == len(lists):
            leaf()
            if find_any and heap:
                return True
            if explored >= max_leaves or (explored % 512 == 0 and time.perf_counter() - t0 > time_limit):
                truncated = True
                return True
            return False
        for b in lists[i]:
            if not fits(b):
                continue
            place(b, True)
            chosen.append(b)
            stop = rec(i + 1)
            chosen.pop()
            place(b, False)
            if stop:
                return True
        return False

    rec(0)
    if not find_any:
        heap = heapq.nlargest(top_n, groups.values(), key=lambda g: (g[0], g[1]))
    elapsed = int((time.perf_counter() - t0) * 1000)
    return heap, explored, truncated, elapsed


def _alternatives(best: list[Bundle], others: list[Bundle]) -> list[dict]:
    """Sections with identical meeting times that can be swapped in."""
    out: dict[tuple, dict] = {}
    chosen = {b.course: b for b in best}
    for b in others:
        if b.class_nos == chosen[b.course].class_nos:
            continue
        key = (b.course, tuple(b.class_nos))
        out.setdefault(key, {"course_key": b.course, "class_nos": b.class_nos,
                             "sections": [s["section"] for s in b.sections],
                             "instructors": sorted({i for s in b.sections for i in (s.get("instructors") or [])}),
                             "reservation_notes": [s["reservation_note"] for s in b.sections if s.get("reservation_note")],
                             "seat_status": [seat_state(s) for s in b.sections]})
    return list(out.values())


def _serialize(bundles: list[Bundle], score, reasons, st, rank: int, others=()) -> dict:
    courses = []
    unscheduled = []
    warnings = []
    seat_warnings = []
    for b in sorted(bundles, key=lambda x: x.course):
        courses.append({"course_key": b.course, "class_nos": b.class_nos, "sections": b.sections})
        for s in b.sections:
            if not s.get("meets"):
                unscheduled.append({"course_key": b.course, "class_no": s["class_no"], "section": s["section"],
                                    "reason": s.get("non_meeting_reason")})
            if seat_state(s) in ("full", "almost_full"):
                seat_warnings.append({"course_key": b.course, "class_no": s["class_no"], "section": s["section"],
                                      "seats": s["seats"]})
            if s.get("reservation_note"):
                warnings.append({"course_key": b.course, "class_no": s["class_no"], "section": s["section"],
                                 "note": s["reservation_note"]})
    return {
        "rank": rank, "score": score, "reasons": reasons,
        "summary": "; ".join(re.sub(r" \([+-][\d.]+\)$", "", r) for r in reasons[:2]),
        "campus_days": [DAY_ORDER[d] for d in st["campus_days"]],
        "class_days": [DAY_ORDER[d] for d in st["class_days"]],
        "total_gap_minutes": st["total_gap"],
        "raw_gap_minutes": st["raw_gap"],
        "common_hour_excluded_minutes": st["common_hour_excluded"],
        "earliest": fmt_min(st["earliest"]) if st["earliest"] is not None else None,
        "latest": fmt_min(st["latest"]) if st["latest"] is not None else None,
        "class_nos": [n for b in sorted(bundles, key=lambda x: x.course) for n in b.class_nos],
        "courses": courses, "unscheduled": unscheduled, "warnings": warnings, "seat_warnings": seat_warnings,
        "alternatives": _alternatives(bundles, list(others)),
    }


CONSTRAINT_LABELS = {
    "excluded_instructor": "excluded instructor",
    "days_off": "days off",
    "time_window": "earliest start / latest end",
    "blocked_time": "blocked time ranges",
    "locked_section": "locked sections",
    "max_gap": "maximum gap between classes",
    "full_section": "full sections (Hide full sections is on)",
}


def _relaxed(c: Constraints, name: str) -> Constraints:
    d = Constraints(**{k: getattr(c, k) for k in c.__dataclass_fields__})
    if name == "excluded_instructor":
        d.excluded_instructors = {}
    elif name == "days_off":
        d.days_off = []
    elif name == "time_window":
        d.earliest_start = d.latest_end = None
    elif name == "blocked_time":
        d.blocked = []
    elif name == "locked_section":
        d.locked = []
    elif name == "max_gap":
        d.max_gap = None
    elif name == "full_section":
        d.ignore_full = False
    return d


def _active(c: Constraints) -> list[str]:
    out = []
    if any(c.excluded_instructors.values()):
        out.append("excluded_instructor")
    if c.days_off:
        out.append("days_off")
    if c.earliest_start or c.latest_end:
        out.append("time_window")
    if c.blocked:
        out.append("blocked_time")
    if c.locked:
        out.append("locked_section")
    if c.max_gap is not None:
        out.append("max_gap")
    if c.ignore_full:
        out.append("full_section")
    return out


def diagnose(by_course: dict[str, list[dict]], c: Constraints, course_bundles, diags) -> list[dict]:
    """Explain why no schedule exists, naming the blocking constraint(s)."""
    blockers = []
    # 1. Courses with no usable section at all.
    for course, bundles in zip(by_course, course_bundles):
        if bundles:
            continue
        d = diags[course]
        elim = {k: v for k, v in d["eliminated"].items() if v}
        if elim:
            parts = ", ".join(f"{CONSTRAINT_LABELS.get(k, k)} ({v} section{'s' if v > 1 else ''})" for k, v in
                              sorted(elim.items(), key=lambda kv: -kv[1]))
            msg = f"{course}: no section survives your constraints. Removed by {parts}."
        elif d["internal_conflicts"] or d["link_mismatch"]:
            msg = f"{course}: its lecture/lab combinations all overlap each other."
        else:
            msg = f"{course}: no sections are offered this term."
        fixes = []
        for name in _active(c):
            rb, _ = build_bundles(course, by_course[course], _relaxed(c, name))
            if rb:
                fixes.append(name)
        blockers.append({"type": "course", "course": course, "message": msg,
                         "constraints": list(elim), "relax_to_fix": fixes})
    if blockers:
        return blockers

    # 2. Pairs of courses that can never be taken together.
    keys = list(by_course)
    for i, j in itertools.combinations(range(len(keys)), 2):
        if not any(not overlaps(a.meetings, b.meetings) for a in course_bundles[i] for b in course_bundles[j]):
            blockers.append({"type": "pair", "courses": [keys[i], keys[j]],
                             "message": f"{keys[i]} and {keys[j]} overlap in every allowed combination of sections.",
                             "constraints": [], "relax_to_fix": []})

    # 3. Which single constraint, if relaxed, would yield a schedule.
    fixes = []
    for name in _active(c):
        rc = _relaxed(c, name)
        rb = [build_bundles(k, by_course[k], rc)[0] for k in keys]
        if all(rb):
            heap, *_ = _search(rb, rc, 1, 200_000, 1.0, find_any=True)
            if heap:
                fixes.append(name)
    if blockers:
        for b in blockers:
            b["relax_to_fix"] = fixes
        return blockers
    if fixes:
        labels = " or ".join(CONSTRAINT_LABELS[f] for f in fixes)
        blockers.append({"type": "constraint", "message": f"Every course fits on its own, but no combination works. Relaxing {labels} would allow a schedule.",
                         "constraints": fixes, "relax_to_fix": fixes})
    else:
        blockers.append({"type": "combination",
                         "message": "No conflict-free combination exists even after relaxing any single constraint; the selected courses clash with each other or several constraints together block every option.",
                         "constraints": _active(c), "relax_to_fix": []})
    return blockers


def _bundle_value(b: Bundle, c: Constraints) -> int:
    pref = c.preferred_for(b.course)
    value = 10 if pref and b.instructors & pref else 0
    value -= 3 * sum(1 for s in b.sections if s.get("reservation_note"))
    value -= sum(15 if seat_state(s) == "full" else 2 if seat_state(s) == "almost_full" else 0 for s in b.sections)
    return value


def generate(sections: list[dict], courses: list[str], c: Constraints, top_n: int = 20,
             max_leaves: int = 400_000, time_limit: float = 3.0) -> dict:
    by_course: dict[str, list[dict]] = {}
    unknown = []
    for key in courses:
        secs = [s for s in sections if s.get("course_key") == key]
        if secs:
            by_course[key] = secs
        else:
            unknown.append(key)
    if unknown:
        return {"schedules": [], "blockers": [{"type": "unknown_course", "message": f"Course not offered this term: {', '.join(unknown)}",
                                               "constraints": [], "relax_to_fix": []}],
                "stats": {}}

    course_bundles, diags = [], {}
    for key, secs in by_course.items():
        bundles, d = build_bundles(key, secs, c)
        course_bundles.append(bundles)
        d["bundles"] = len(bundles)
        diags[key] = d

    stats = {"options_per_course": {k: diags[k]["bundles"] for k in by_course}}
    if not all(course_bundles):
        return {"schedules": [], "blockers": diagnose(by_course, c, course_bundles, diags), "stats": stats}

    # Bundles with identical meeting times are interchangeable for conflicts and
    # for every time-based score term, so search one representative per time
    # pattern (the one with the best instructor/reservation value) and offer the
    # rest as same-time alternatives.
    reps: list[list[Bundle]] = []
    same_time: dict[int, list[Bundle]] = {}
    for bundles in course_bundles:
        groups: dict[tuple, list[Bundle]] = defaultdict(list)
        for b in bundles:
            groups[tuple(sorted(b.meetings))].append(b)
        row = []
        for members in groups.values():
            members.sort(key=lambda b: -_bundle_value(b, c))
            row.append(members[0])
            same_time[id(members[0])] = members[1:]
        reps.append(row)
    stats["time_patterns_per_course"] = {k: len(r) for k, r in zip(by_course, reps)}

    heap, explored, truncated, elapsed = _search(reps, c, top_n, max_leaves, time_limit)
    stats.update(explored=explored, truncated=truncated, elapsed_ms=elapsed)
    if not heap:
        return {"schedules": [], "blockers": diagnose(by_course, c, course_bundles, diags), "stats": stats}
    schedules = [_serialize(bundles, score, reasons, st, i + 1,
                            [a for b in bundles for a in same_time.get(id(b), [])])
                 for i, (score, _, bundles, reasons, st, _others) in enumerate(heap)]
    return {"schedules": schedules, "blockers": [], "stats": stats}
