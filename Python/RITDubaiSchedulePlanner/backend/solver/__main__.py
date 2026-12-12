"""Terminal check for the solver.

python -m backend.solver --term "Fall 2026" --courses "MATH 181" "PHYS 211" --days-off F --exclude "Samar Emara"
"""
from __future__ import annotations

import argparse
import json
import time
from pathlib import Path

from .engine import Constraints, generate

DATA = Path(__file__).resolve().parents[2] / "data" / "sections.json"


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--term", required=True)
    ap.add_argument("--courses", nargs="+", required=True)
    ap.add_argument("--days-off", default="")
    ap.add_argument("--exclude", nargs="*", default=[], help="instructors excluded for every course")
    ap.add_argument("--earliest")
    ap.add_argument("--latest")
    ap.add_argument("--max-gap", type=int)
    ap.add_argument("--top", type=int, default=3)
    args = ap.parse_args(argv)

    sections = [s for s in json.loads(DATA.read_text("utf-8")) if s["term"] == args.term]
    c = Constraints(days_off=list(args.days_off), excluded_instructors={"*": args.exclude},
                    earliest_start=args.earliest, latest_end=args.latest, max_gap=args.max_gap)
    t0 = time.perf_counter()
    res = generate(sections, args.courses, c, top_n=args.top)
    print(f"{(time.perf_counter() - t0) * 1000:.0f} ms, stats={res['stats']}")
    for b in res["blockers"]:
        print("BLOCKER:", b["message"], "| relax:", b["relax_to_fix"])
    for s in res["schedules"]:
        print(f"\n#{s['rank']} score {s['score']}: " + "; ".join(s["reasons"]))
        for course in s["courses"]:
            for sec in course["sections"]:
                when = ", ".join(f"{''.join(m['days'])} {m['start']}-{m['end']}" for m in sec["meetings"]) or sec["non_meeting_reason"]
                print(f"   {course['course_key']:<10} {sec['section']:<5} #{sec['class_no']} {sec['instructor'] or 'TBD':<28} {when}")


if __name__ == "__main__":
    main()
