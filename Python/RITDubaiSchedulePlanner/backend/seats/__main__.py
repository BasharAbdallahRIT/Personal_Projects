"""Convert a seat-count CSV into data/seats.json.

python -m backend.seats import seats.csv [--source "RIT Dubai Registrar"] [--as-of 2026-11-14T10:00:00+04:00]

CSV columns: term, class_no (or course as SUBJ-CAT-SECT), enrolled, capacity[, waitlist]
"""
from __future__ import annotations

import argparse
import csv
import datetime as dt
import json
from pathlib import Path

from .store import DEFAULT_FILE, parse_payload


def main(argv=None):
    ap = argparse.ArgumentParser()
    sub = ap.add_subparsers(dest="cmd", required=True)
    imp = sub.add_parser("import", help="import a seat-count CSV")
    imp.add_argument("csv", type=Path)
    imp.add_argument("--out", type=Path, default=DEFAULT_FILE)
    imp.add_argument("--source", default="Imported CSV")
    imp.add_argument("--as-of", default=None, help="ISO timestamp the counts were taken (default: now)")
    args = ap.parse_args(argv)

    with open(args.csv, newline="", encoding="utf-8-sig") as fh:
        rows = [{k: (v or "").strip() for k, v in r.items()} for r in csv.DictReader(fh)]
    payload = {
        "as_of": args.as_of or dt.datetime.now(dt.timezone.utc).astimezone().isoformat(timespec="seconds"),
        "source": args.source,
        "seats": [{"term": r.get("term"), "class_no": r.get("class_no") or None, "course": r.get("course") or None,
                   "enrolled": r.get("enrolled"), "capacity": r.get("capacity"), "waitlist": r.get("waitlist") or None}
                  for r in rows],
    }
    snap = parse_payload(payload)  # validates before writing
    args.out.write_text(json.dumps(payload, indent=1), "utf-8")
    print(f"{len(snap.by_class) + len(snap.by_code)} seat records -> {args.out}")


if __name__ == "__main__":
    main()
