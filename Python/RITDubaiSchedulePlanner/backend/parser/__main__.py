"""CLI: python -m backend.parser [--xlsx PATH | --csv PATH] [--out DIR]"""
from __future__ import annotations

import argparse
import json
from pathlib import Path

from .csv_io import export_csv, import_csv
from .report import build_report
from .xlsx_parser import parse_workbook

ROOT = Path(__file__).resolve().parents[2]
DATA = ROOT / "data"


def find_default_xlsx() -> Path:
    candidates = sorted((DATA / "raw").glob("2026-2027*Schedule*.xlsx"))
    if not candidates:
        raise SystemExit("No schedule workbook found in data/raw/ (expected 2026-2027 Schedule.xlsx)")
    return candidates[0]


def main(argv=None):
    ap = argparse.ArgumentParser(description="Parse the RIT Dubai schedule into data/sections.json")
    src = ap.add_mutually_exclusive_group()
    src.add_argument("--xlsx", type=Path, help="schedule workbook (default: data/raw/2026-2027*Schedule*.xlsx)")
    src.add_argument("--csv", type=Path, help="CSV in the sections schema (one row per meeting)")
    ap.add_argument("--out", type=Path, default=DATA)
    args = ap.parse_args(argv)
    args.out.mkdir(parents=True, exist_ok=True)

    if args.csv:
        attrs_path = args.out / "attributes.json"
        attributes = json.loads(attrs_path.read_text("utf-8")) if attrs_path.exists() else []
        sections, log = import_csv(args.csv, attributes)
        source_name = args.csv.name
    else:
        xlsx = args.xlsx or find_default_xlsx()
        sections, attributes, log = parse_workbook(xlsx)
        source_name = xlsx.name
        (args.out / "attributes.json").write_text(json.dumps(attributes, indent=2, ensure_ascii=False), "utf-8")
        export_csv(sections, args.out / "sections.csv")

    (args.out / "sections.json").write_text(json.dumps(sections, indent=1, ensure_ascii=False), "utf-8")
    (args.out / "parse_log.json").write_text(json.dumps(log.entries, indent=1, ensure_ascii=False), "utf-8")
    (args.out / "parse_report.md").write_text(build_report(sections, attributes, log.entries, source_name), "utf-8")
    print(f"{len(sections)} sections, {len(attributes)} attributes, {len(log.entries)} log entries -> {args.out}")


if __name__ == "__main__":
    main()
