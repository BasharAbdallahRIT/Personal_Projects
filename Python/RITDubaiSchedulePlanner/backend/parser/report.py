"""Render the parse log into data/parse_report.md."""
from __future__ import annotations

from collections import Counter, defaultdict

CATEGORY_TEXT = {
    "department_banner": "Department banner rows (text only in Course Name, no Class #). Used to set the `department` field of following sections; not treated as sections.",
    "blank_row": "Completely empty rows. Skipped.",
    "missing_class_no": "Rows with data but no Class #. Skipped and listed below.",
    "bad_class_no": "Class # that is not a number. Skipped and listed below.",
    "text_number": "Class # stored as text. Cast to integer.",
    "ditto_mark": "Cells containing a ditto mark (`\"`), meaning 'same as above'. Filled from the previous data row.",
    "days_whitespace": "Days values with stray whitespace (e.g. `'TR '`). Trimmed.",
    "days_unknown": "Unrecognised Days values. Treated as non-meeting.",
    "time_text": "Times stored as text (e.g. `9:00 AM` with a narrow no-break space). Parsed to HH:MM.",
    "time_unparseable": "Times that could not be parsed. Treated as no time.",
    "days_without_time": "Meeting days given but no usable start/end time. Treated as non-meeting.",
    "end_before_start": "End time not after start time. Treated as non-meeting.",
    "credits": "Credits that are ranges (`0-3`, `1-6 Cr`) or were auto-converted by Excel into a date (`1-6` became 2026-01-06). Stored as `credits_min`/`credits` (max).",
    "instructor_misplaced": "Instructor column containing a non-name value (`Online`). Instructor set to TBD.",
    "enrollment_cap": "Enr Cap that is not a number (`N/A`). Set to null.",
    "duplicate_class_no": "Class # appearing on more than one row.",
    "conflicting_values": "Rows of the same Class # disagreeing on a value.",
    "non_meeting": "Sections with no scheduled time (OL, N/A, TBD, Registration by approval). Kept with `meets: false`; they never create conflicts and are shown separately.",
    "partial_non_meeting": "Sections where some rows have a time and others do not (e.g. an online recitation row). Timed rows are meetings; untimed rows are noted.",
    "linked_components": "Courses whose sections split into separately enrolled components (lecture + lab/recitation/studio, each with its own Class #). The solver picks one section of each component.",
    "missing_sheet": "Expected term sheet missing.",
    "header": "Unexpected header row.",
}

ALWAYS_LIST = {"missing_class_no", "bad_class_no", "days_unknown", "time_unparseable",
               "end_before_start", "instructor_misplaced", "conflicting_values", "days_without_time"}


def build_report(sections: list[dict], attributes: list[dict], entries: list[dict], source_name: str) -> str:
    lines = ["# Parse report", "", f"Source: `data/raw/{source_name}`", ""]
    terms = sorted({s["term"] for s in sections}, key=lambda t: (t.split()[-1], t))
    lines += ["## Summary", "", "| Term | Sections | Courses | Meeting | Non-meeting | Multi-meeting | With reservation note |",
              "|---|---|---|---|---|---|---|"]
    for t in terms:
        ss = [s for s in sections if s["term"] == t]
        lines.append(f"| {t} | {len(ss)} | {len({s['course_key'] for s in ss})} | {sum(s['meets'] for s in ss)} | "
                     f"{sum(not s['meets'] for s in ss)} | {sum(len(s['meetings']) > 1 for s in ss)} | "
                     f"{sum(bool(s['reservation_note']) for s in ss)} |")
    lines += ["", f"Attribute codes parsed from KEY: {len(attributes)}. Full machine-readable log: `data/parse_log.json` ({len(entries)} entries).", ""]

    nm = Counter((s["term"], s["non_meeting_reason"]) for s in sections if not s["meets"])
    if nm:
        lines += ["### Non-meeting sections by reason", "", "| Term | Reason | Count |", "|---|---|---|"]
        for (t, r), c in sorted(nm.items()):
            lines.append(f"| {t} | {r} | {c} |")
        lines.append("")

    lines += ["## Duplicate Class # analysis", ""]
    dup = [e for e in entries if e["category"] == "duplicate_class_no"]
    for t in terms:
        dclass = {e["class_no"] for e in dup if e["term"] == t}
        multi = [e for e in dup if e["term"] == t and e["action"].startswith("modeled")]
        cross = {e["class_no"] for e in dup if e["term"] == t and e["action"].startswith("merged")}
        amb = [e for e in dup if e["term"] == t and e["action"].startswith("ambiguous")]
        lines.append(f"- **{t}**: {len(dclass)} Class # values repeat. {len(multi)} are extra meeting rows "
                     f"(labs, recitations, studios or a second day pattern) and are modeled as multiple meetings of one section. "
                     f"{len(cross)} are cross-listed copies of the same meeting under another department banner and were merged. "
                     f"{len(amb)} are ambiguous (different patterns under different departments, no lab/recitation label); all patterns were kept as meetings so the solver never under-reports a conflict.")
    lines.append("")

    by_cat = defaultdict(list)
    for e in entries:
        by_cat[e["category"]].append(e)
    lines += ["## Anomalies and handling", ""]
    for cat, es in sorted(by_cat.items(), key=lambda kv: -len(kv[1])):
        lines += [f"### {cat} ({len(es)})", "", CATEGORY_TEXT.get(cat, ""), ""]
        actions = Counter(e["action"] for e in es)
        lines.append("Handling: " + "; ".join(f"{a} ({n})" for a, n in actions.most_common()))
        lines.append("")
        show = es if (cat in ALWAYS_LIST or any(e["action"].startswith(("skipped", "ambiguous")) for e in es)) else es[:6]
        lines += ["| Term | Row | Class # | Action | Detail |", "|---|---|---|---|---|"]
        for e in show:
            detail = str(e["detail"]).replace("|", "/").replace("\n", " ")
            lines.append(f"| {e['term']} | {e['row'] or ''} | {e['class_no'] or ''} | {e['action']} | {detail} |")
        if len(show) < len(es):
            lines.append(f"| | | | | ... {len(es) - len(show)} more in parse_log.json |")
        lines.append("")
    return "\n".join(lines) + "\n"
