"""Parse the official RIT Dubai schedule workbook into normalized sections.

Every row that is skipped, merged, or interpreted is recorded in a log so the
parse report can show exactly how the raw data was handled.
"""
from __future__ import annotations

import re
from collections import defaultdict
from dataclasses import dataclass, field
from pathlib import Path

import openpyxl

from . import normalize as N

TERM_SHEETS = ["Fall 2026", "Spring 2027"]
HEADER_ROW = 2
FIRST_DATA_ROW = 3

# Column positions (0-based) in the term sheets.
COL = {
    "attribute": 0, "class_no": 1, "subject": 2, "catalog": 3, "section": 4,
    "course_name": 5, "reservation": 6, "credits": 7, "hours": 8,
    "instructor": 9, "cap": 10, "days": 11, "start": 12, "end": 13,
    "room": 14, "zoom": 15,
}
# Columns where a ditto mark (") means "same as the row above".
DITTO_COLS = ["attribute", "subject", "catalog", "section", "course_name",
              "reservation", "credits", "hours", "instructor", "cap"]


@dataclass
class ParseLog:
    entries: list[dict] = field(default_factory=list)

    def add(self, term, row, category, action, detail, class_no=None):
        self.entries.append({"term": term, "row": row, "class_no": class_no,
                             "category": category, "action": action, "detail": detail})


# --------------------------------------------------------------------------- KEY tab

def parse_key_sheet(ws) -> list[dict]:
    """Read attribute codes from the KEY tab (three code/description column pairs)."""
    rows = list(ws.iter_rows(values_only=True))
    categories = {}
    attrs: list[dict] = []
    stopped = set()
    for r_idx, row in enumerate(rows):
        row = list(row) + [None] * (6 - len(row))
        if r_idx == 0:
            continue
        if r_idx == 1:  # category headers
            for c in (0, 2, 4):
                categories[c] = N.clean_text(row[c]) or ""
            continue
        for c in (0, 2, 4):
            if c in stopped:
                continue
            code, desc = N.clean_text(row[c]), N.clean_text(row[c + 1])
            if code and code.startswith("("):  # e.g. "(Column K)" starts the day legend
                stopped.add(c)
                continue
            if code and code.lower().startswith("notes"):
                stopped.update({0, 2, 4})
                break
            if code and desc:
                desc = desc.replace("�", "-")
                attrs.append({"code": code, "description": desc, "category": categories.get(c, "")})
    return attrs


_ALIASES = {"CRTWR": "CrtWrt", "SOC": "SOCI", "ETH": "Ethics", "ARB": "Arb"}


def extract_attribute_codes(raw: str | None, attributes: list[dict]) -> list[str]:
    """Map a free-text Course Attribute cell to known KEY codes.
    Immersion subjects are returned as 'Imm:<code>'."""
    if not raw:
        return []
    text = str(raw)
    found: list[str] = []
    imm_codes = [a["code"] for a in attributes if a["category"].upper().startswith("IMMERSION")]
    other_codes = [a["code"] for a in attributes if a["code"] not in imm_codes]
    for code in sorted(other_codes, key=len, reverse=True):
        base = code.rstrip("*")
        pat = r"(?<![A-Za-z])" + re.escape(base) + r"(?![a-z])"
        if code.endswith("*"):
            continue  # 'Imm*' is a marker, handled with Imm
        if re.search(pat, text, flags=re.I if " " in code else 0):
            if code not in found:
                found.append(code)
    m = re.search(r"Imm[^:]*:(.*)", text)
    if m:
        tail = m.group(1)
        for tok in re.split(r"[,;/()\s]+", tail):
            tok = tok.strip().rstrip("*")
            if not tok:
                continue
            key = tok.upper()
            match = next((c for c in imm_codes if c.upper() == key), None) or _ALIASES.get(key)
            if match and f"Imm:{match}" not in found:
                found.append(f"Imm:{match}")
            if "Imm" not in found:
                found.append("Imm")
    return found


# --------------------------------------------------------------------------- term sheets

def _read_rows(ws, term: str, log: ParseLog) -> list[dict]:
    """Normalize each spreadsheet row into a 'meeting row' dict."""
    header = [N.clean_text(v) for v in next(ws.iter_rows(min_row=HEADER_ROW, max_row=HEADER_ROW, values_only=True))]
    if not header or header[1] != "Class #":
        log.add(term, HEADER_ROW, "header", "warning", f"unexpected header {header}")

    out: list[dict] = []
    department = None
    prev_raw: dict | None = None
    for r_idx, values in enumerate(ws.iter_rows(min_row=FIRST_DATA_ROW, values_only=True), start=FIRST_DATA_ROW):
        values = list(values) + [None] * (16 - len(values))
        raw = {k: values[i] for k, i in COL.items()}

        if all(v is None or (isinstance(v, str) and not v.strip()) for v in values):
            log.add(term, r_idx, "blank_row", "skipped", "empty row")
            continue

        if raw["class_no"] is None:
            others = [k for k, v in raw.items() if k not in ("course_name", "reservation") and v not in (None, "")]
            name = N.clean_text(raw["course_name"])
            if name and not others:
                department = name
                log.add(term, r_idx, "department_banner", "used as department", name)
            else:
                log.add(term, r_idx, "missing_class_no", "skipped",
                        f"row has data but no Class # ({name or 'no name'})")
            continue

        # Resolve ditto marks against the previous data row.
        for k in DITTO_COLS:
            if N.is_ditto(raw[k]):
                if prev_raw is not None:
                    raw[k] = prev_raw[k]
                    log.add(term, r_idx, "ditto_mark", "filled from row above", k, N.to_int(raw["class_no"]))
                else:
                    raw[k] = None
        prev_raw = raw

        class_no = N.to_int(raw["class_no"])
        if class_no is None:
            log.add(term, r_idx, "bad_class_no", "skipped", f"Class # '{raw['class_no']}' is not a number")
            continue
        if isinstance(raw["class_no"], str):
            log.add(term, r_idx, "text_number", "cast to int", f"Class # stored as text '{raw['class_no']}'", class_no)

        days_raw = raw["days"]
        days, non_meeting, dwarn = N.parse_days(days_raw)
        if isinstance(days_raw, str) and days_raw != days_raw.strip():
            log.add(term, r_idx, "days_whitespace", "trimmed", f"Days '{days_raw}'", class_no)
        if dwarn:
            log.add(term, r_idx, "days_unknown", "treated as non-meeting", dwarn, class_no)

        start, swarn = N.parse_time(raw["start"])
        end, ewarn = N.parse_time(raw["end"])
        for w, col in ((swarn, "Time Start"), (ewarn, "Time End")):
            if w and w.startswith("unparseable"):
                log.add(term, r_idx, "time_unparseable", "treated as no time", f"{col}: {w}", class_no)
            elif w:
                log.add(term, r_idx, "time_text", "parsed", f"{col}: '{N.clean_text(raw['start' if col == 'Time Start' else 'end'])}'", class_no)

        timed = bool(days) and start is not None and end is not None
        if days and not timed:
            non_meeting = "no_time"
            log.add(term, r_idx, "days_without_time", "treated as non-meeting",
                    f"Days {''.join(days)} but start={raw['start']!r} end={raw['end']!r}", class_no)
            days = []
        if timed and N.to_minutes(end) <= N.to_minutes(start):
            log.add(term, r_idx, "end_before_start", "treated as non-meeting", f"{start}-{end}", class_no)
            timed, days, non_meeting = False, [], "bad_time"
        if not timed:
            start = end = None

        room, room_online = N.normalize_room(raw["room"])
        cred_lo, cred_hi, cnote = N.parse_credits(raw["credits"])
        if cnote:
            log.add(term, r_idx, "credits", "parsed", cnote, class_no)
        instr_raw = N.clean_text(raw["instructor"])
        instructor = N.normalize_instructor(raw["instructor"])
        if instr_raw and instr_raw.upper() == "ONLINE":
            log.add(term, r_idx, "instructor_misplaced", "instructor set to TBD",
                    "Instructor column contains 'Online'", class_no)
        reservation = N.clean_text(raw["reservation"])
        if reservation in ("-",):
            reservation = None
        cap = N.to_int(raw["cap"])
        if raw["cap"] is not None and cap is None:
            log.add(term, r_idx, "enrollment_cap", "set to null", f"Enr Cap '{raw['cap']}'", class_no)

        out.append({
            "row": r_idx,
            "department": department,
            "class_no": class_no,
            "subject": N.clean_text(raw["subject"]),
            "catalog_no": N.code_str(raw["catalog"]),
            "section": N.code_str(raw["section"]),
            "course_name": N.clean_text(raw["course_name"]),
            "attribute": N.code_str(raw["attribute"]),
            "reservation_note": reservation,
            "credits": cred_hi,
            "credits_min": cred_lo,
            "hours": N.to_number(raw["hours"]),
            "instructor": instructor,
            "enrollment_cap": cap,
            "days": days,
            "start": start,
            "end": end,
            "room": room,
            "online": room_online or non_meeting == "online_async",
            "zoom": N.clean_text(raw["zoom"]),
            "non_meeting": None if timed else (non_meeting or "no_days"),
        })
    return out


def _group_sections(term: str, rows: list[dict], attributes: list[dict], log: ParseLog) -> list[dict]:
    """Merge rows that share a Class # into one section with several meetings."""
    by_class: dict[int, list[dict]] = defaultdict(list)
    for r in rows:
        by_class[r["class_no"]].append(r)

    sections = []
    for class_no, group in by_class.items():
        first = group[0]
        meetings, seen = [], set()
        non_meeting_reasons = []
        for r in group:
            if r["non_meeting"]:
                non_meeting_reasons.append(r["non_meeting"])
                continue
            key = (tuple(r["days"]), r["start"], r["end"])
            if key in seen:
                if len(group) > 1:
                    log.add(term, r["row"], "duplicate_class_no", "merged (identical meeting, cross-listed row)",
                            f"{r['subject']} {r['catalog_no']} listed again under {r['department']}", class_no)
                continue
            seen.add(key)
            label = r["course_name"] or ""
            kind = "Lab" if re.search(r"\blab\b", label, re.I) else \
                   "Recitation" if re.search(r"recitation", label, re.I) else \
                   "Studio" if re.search(r"studio|workshop", label, re.I) else "Class"
            meetings.append({"days": r["days"], "start": r["start"], "end": r["end"],
                             "room": r["room"], "instructor": r["instructor"],
                             "online": r["online"], "kind": kind, "label": label})
        if len(group) > 1:
            distinct = {(tuple(r["days"]), r["start"], r["end"]) for r in group}
            if len(distinct) > 1:
                names = sorted({r["course_name"] or "" for r in group})
                depts = sorted({r["department"] or "" for r in group})
                ambiguous = len(depts) > 1 and all(m["kind"] == "Class" for m in meetings)
                log.add(term, first["row"], "duplicate_class_no",
                        "ambiguous: kept all patterns as meetings" if ambiguous else "modeled as multiple meetings",
                        f"{len(group)} rows ({', '.join(n for n in names if n)}); departments: {', '.join(depts)}",
                        class_no)
            for field_name in ("enrollment_cap",):
                vals = {r[field_name] for r in group}
                if len(vals) > 1:
                    log.add(term, first["row"], "conflicting_values", "used max",
                            f"{field_name} differs across rows: {sorted(v for v in vals if v is not None)}", class_no)

        instructors = []
        for r in group:
            if r["instructor"] and r["instructor"] not in instructors:
                instructors.append(r["instructor"])
        credits = max((r["credits"] for r in group if r["credits"] is not None), default=None)
        credits_min = min((r["credits_min"] for r in group if r["credits_min"] is not None), default=None)
        hours = sum(r["hours"] for r in group if r["hours"] is not None) if any(r["hours"] is not None for r in group) else None
        caps = [r["enrollment_cap"] for r in group if r["enrollment_cap"] is not None]
        attribute = next((r["attribute"] for r in group if r["attribute"]), None)
        reservation = next((r["reservation_note"] for r in group if r["reservation_note"]), None)
        zoom = next((r["zoom"] for r in group if r["zoom"]), None)
        meets = bool(meetings)
        rooms = [m["room"] for m in meetings if m["room"]]

        sec = {
            "id": f"{term}|{class_no}",
            "term": term,
            "department": first["department"],
            "class_no": class_no,
            "subject": first["subject"],
            "catalog_no": first["catalog_no"],
            "section": first["section"],
            "course_name": first["course_name"],
            "credits": credits,
            "credits_min": credits_min,
            "hours": hours,
            "instructor": instructors[0] if instructors else None,
            "instructors": instructors,
            "days": meetings[0]["days"] if meetings else [],
            "start": meetings[0]["start"] if meetings else None,
            "end": meetings[0]["end"] if meetings else None,
            "room": rooms[0] if rooms else (first["room"]),
            "enrollment_cap": max(caps) if caps else None,
            "attribute": attribute,
            "attribute_codes": extract_attribute_codes(attribute, attributes),
            "reservation_note": reservation,
            "zoom": zoom,
            "meets": meets,
            "meetings": meetings,
            "non_meeting_reason": None if meets else (non_meeting_reasons[0] if non_meeting_reasons else "no_days"),
            "source_rows": [r["row"] for r in group],
        }
        if meets and non_meeting_reasons:
            log.add(term, first["row"], "partial_non_meeting", "kept timed meetings, untimed rows ignored for conflicts",
                    f"{sec['subject']} {sec['catalog_no']}-{sec['section']}: extra rows {', '.join(non_meeting_reasons)}", class_no)
        if not meets:
            log.add(term, first["row"], "non_meeting", "kept, shown separately (never conflicts)",
                    f"{sec['subject']} {sec['catalog_no']}-{sec['section']}: {sec['non_meeting_reason']}", class_no)
        sections.append(sec)
    return sections


def link_components(sections: list[dict], log: ParseLog) -> None:
    """Assign course_key, component and link_to so lecture/lab/recitation sets
    can be combined correctly by the solver."""
    by_term_subject_cat = defaultdict(set)
    for s in sections:
        by_term_subject_cat[(s["term"], s["subject"])].add(s["catalog_no"])

    for s in sections:
        cat = s["catalog_no"] or ""
        base_cat = cat
        # MATH 181R recitations belong to MATH 181.
        if cat.upper().endswith("R") and cat[:-1] in by_term_subject_cat[(s["term"], s["subject"])]:
            base_cat = cat[:-1]
        s["course_key"] = f"{s['subject']} {base_cat}"
        s["component"] = N.section_component(s["section"], cat if base_cat != cat else "")

    by_course = defaultdict(list)
    for s in sections:
        by_course[(s["term"], s["course_key"])].append(s)

    for (term, key), group in by_course.items():
        lec_sections = {s["section"] for s in group if s["component"] == "LEC"}
        for s in group:
            s["link_to"] = None
            sec = s["section"] or ""
            m = re.fullmatch(r"(\d{3})[A-Z]", sec)
            if s["component"] != "LEC" and m and m.group(1) in lec_sections:
                s["link_to"] = m.group(1)
        comps = sorted({s["component"] for s in group})
        if len(comps) > 1:
            log.add(term, group[0]["source_rows"][0], "linked_components", "one section per component required",
                    f"{key}: {', '.join(comps)}" + (" (paired by section number)" if any(s["link_to"] for s in group) else " (any combination)"))


def parse_workbook(path: str | Path) -> tuple[list[dict], list[dict], ParseLog]:
    path = Path(path)
    wb = openpyxl.load_workbook(path, data_only=True, read_only=True)
    log = ParseLog()
    attributes = parse_key_sheet(wb["KEY"]) if "KEY" in wb.sheetnames else []
    sections: list[dict] = []
    for term in TERM_SHEETS:
        if term not in wb.sheetnames:
            log.add(term, None, "missing_sheet", "skipped", f"sheet '{term}' not found")
            continue
        rows = _read_rows(wb[term], term, log)
        sections.extend(_group_sections(term, rows, attributes, log))
    link_components(sections, log)
    sections.sort(key=lambda s: (TERM_SHEETS.index(s["term"]), s["subject"] or "", s["catalog_no"] or "", s["section"] or ""))
    wb.close()
    return sections, attributes, log
