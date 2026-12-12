"""CSV import/export in the same schema as sections.json (one row per meeting).

Rows sharing (term, class_no) are merged into one section with several
meetings, exactly like duplicate Class # rows in the workbook.
"""
from __future__ import annotations

import csv
from pathlib import Path

from . import normalize as N
from .xlsx_parser import ParseLog, _group_sections, link_components

CSV_FIELDS = ["term", "department", "class_no", "subject", "catalog_no", "section", "course_name",
              "credits", "hours", "instructor", "days", "start", "end", "room", "enrollment_cap",
              "attribute", "reservation_note", "zoom"]


def import_csv(path: str | Path, attributes: list[dict] | None = None) -> tuple[list[dict], ParseLog]:
    log = ParseLog()
    by_term: dict[str, list[dict]] = {}
    with open(path, newline="", encoding="utf-8-sig") as fh:
        reader = csv.DictReader(fh)
        missing = [f for f in ("term", "class_no", "subject", "catalog_no", "section") if f not in (reader.fieldnames or [])]
        if missing:
            raise ValueError(f"CSV is missing required columns: {', '.join(missing)}")
        for i, rec in enumerate(reader, start=2):
            term = N.clean_text(rec.get("term"))
            class_no = N.to_int(rec.get("class_no"))
            if not term or class_no is None:
                log.add(term, i, "csv_bad_row", "skipped", "missing term or class_no")
                continue
            days, non_meeting, warn = N.parse_days(rec.get("days"))
            if warn:
                log.add(term, i, "days_unknown", "treated as non-meeting", warn, class_no)
            start, _ = N.parse_time(rec.get("start"))
            end, _ = N.parse_time(rec.get("end"))
            timed = bool(days) and start and end and N.to_minutes(end) > N.to_minutes(start)
            if days and not timed:
                non_meeting = "no_time"
            room, online = N.normalize_room(rec.get("room"))
            lo, hi, _ = N.parse_credits(rec.get("credits"))
            by_term.setdefault(term, []).append({
                "row": i, "department": N.clean_text(rec.get("department")), "class_no": class_no,
                "subject": N.clean_text(rec.get("subject")), "catalog_no": N.code_str(rec.get("catalog_no")),
                "section": N.code_str(rec.get("section")), "course_name": N.clean_text(rec.get("course_name")),
                "attribute": N.clean_text(rec.get("attribute")),
                "reservation_note": N.clean_text(rec.get("reservation_note")),
                "credits": hi, "credits_min": lo, "hours": N.to_number(rec.get("hours")),
                "instructor": N.normalize_instructor(rec.get("instructor")),
                "enrollment_cap": N.to_int(rec.get("enrollment_cap")),
                "days": days if timed else [], "start": start if timed else None, "end": end if timed else None,
                "room": room, "online": online or non_meeting == "online_async",
                "zoom": N.clean_text(rec.get("zoom")),
                "non_meeting": None if timed else (non_meeting or "no_days"),
            })
    sections: list[dict] = []
    for term, rows in by_term.items():
        sections.extend(_group_sections(term, rows, attributes or [], log))
    link_components(sections, log)
    return sections, log


def export_csv(sections: list[dict], path: str | Path) -> None:
    with open(path, "w", newline="", encoding="utf-8") as fh:
        w = csv.DictWriter(fh, fieldnames=CSV_FIELDS)
        w.writeheader()
        for s in sections:
            base = {k: s.get(k) for k in CSV_FIELDS}
            if not s["meetings"]:
                base.update(days={"online_async": "OL", "by_approval": "Registration by approval",
                                  "tbd": "TBD"}.get(s["non_meeting_reason"], "N/A"),
                            start="", end="")
                w.writerow(base)
                continue
            for m in s["meetings"]:
                row = dict(base)
                row.update(days="".join(m["days"]), start=m["start"], end=m["end"],
                           room=m["room"] or "", instructor=m["instructor"] or "",
                           course_name=m["label"] or s["course_name"])
                w.writerow(row)
