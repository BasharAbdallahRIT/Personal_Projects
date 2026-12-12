# Parse report

Source: `data/raw/2026-2027 Schedule.xlsx`

## Summary

| Term | Sections | Courses | Meeting | Non-meeting | Multi-meeting | With reservation note |
|---|---|---|---|---|---|---|
| Fall 2026 | 791 | 237 | 704 | 87 | 37 | 156 |
| Spring 2027 | 763 | 253 | 646 | 117 | 23 | 191 |

Attribute codes parsed from KEY: 36. Full machine-readable log: `data/parse_log.json` (598 entries).

### Non-meeting sections by reason

| Term | Reason | Count |
|---|---|---|
| Fall 2026 | arranged | 42 |
| Fall 2026 | by_approval | 23 |
| Fall 2026 | online_async | 22 |
| Spring 2027 | arranged | 54 |
| Spring 2027 | by_approval | 29 |
| Spring 2027 | online_async | 17 |
| Spring 2027 | tbd | 17 |

## Duplicate Class # analysis

- **Fall 2026**: 40 Class # values repeat. 38 are extra meeting rows (labs, recitations, studios or a second day pattern) and are modeled as multiple meetings of one section. 2 are cross-listed copies of the same meeting under another department banner and were merged. 0 are ambiguous (different patterns under different departments, no lab/recitation label); all patterns were kept as meetings so the solver never under-reports a conflict.
- **Spring 2027**: 28 Class # values repeat. 26 are extra meeting rows (labs, recitations, studios or a second day pattern) and are modeled as multiple meetings of one section. 1 are cross-listed copies of the same meeting under another department banner and were merged. 1 are ambiguous (different patterns under different departments, no lab/recitation label); all patterns were kept as meetings so the solver never under-reports a conflict.

## Anomalies and handling

### non_meeting (204)

Sections with no scheduled time (OL, N/A, TBD, Registration by approval). Kept with `meets: false`; they never create conflicts and are shown separately.

Handling: kept, shown separately (never conflicts) (204)

| Term | Row | Class # | Action | Detail |
|---|---|---|---|---|
| Fall 2026 | 29 | 17155 | kept, shown separately (never conflicts) | FINC 499-600: arranged |
| Fall 2026 | 30 | 17864 | kept, shown separately (never conflicts) | FINC 499-601: arranged |
| Fall 2026 | 31 | 17865 | kept, shown separately (never conflicts) | FINC 499-602: arranged |
| Fall 2026 | 32 | 17866 | kept, shown separately (never conflicts) | FINC 499-603: arranged |
| Fall 2026 | 39 | 17021 | kept, shown separately (never conflicts) | INTB 499-600: arranged |
| Fall 2026 | 66 | 17037 | kept, shown separately (never conflicts) | MGMT 499-600: arranged |
| | | | | ... 198 more in parse_log.json |

### duplicate_class_no (70)

Class # appearing on more than one row.

Handling: modeled as multiple meetings (64); merged (identical meeting, cross-listed row) (5); ambiguous: kept all patterns as meetings (1)

| Term | Row | Class # | Action | Detail |
|---|---|---|---|---|
| Fall 2026 | 95 | 17205 | modeled as multiple meetings | 2 rows (Computational Prob Slv for Engnr, Computational Prob Slv for Engnr Recitation); departments: ELECTRICAL ENGINEERING |
| Fall 2026 | 97 | 18400 | modeled as multiple meetings | 2 rows (Computational Prob Slv for Engnr, Computational Prob Slv for Engnr Recitation); departments: ELECTRICAL ENGINEERING |
| Fall 2026 | 107 | 17052 | modeled as multiple meetings | 2 rows (Circuits I Lab, Circuits I Recitation); departments: ELECTRICAL ENGINEERING |
| Fall 2026 | 109 | 17053 | modeled as multiple meetings | 2 rows (Circuits I Lab, Circuits I Recitation); departments: ELECTRICAL ENGINEERING |
| Fall 2026 | 112 | 17791 | modeled as multiple meetings | 2 rows (Circuits I Lab, Circuits I Recitation); departments: ELECTRICAL ENGINEERING |
| Fall 2026 | 114 | 17792 | modeled as multiple meetings | 2 rows (Circuits I Lab, Circuits I Recitation); departments: ELECTRICAL ENGINEERING |
| Fall 2026 | 117 | 18930 | modeled as multiple meetings | 2 rows (Circuits I Lab, Circuits I Recitation); departments: ELECTRICAL ENGINEERING |
| Fall 2026 | 119 | 18931 | modeled as multiple meetings | 2 rows (Circuits I Lab, Circuits I Recitation); departments: ELECTRICAL ENGINEERING |
| Fall 2026 | 136 | 17073 | modeled as multiple meetings | 2 rows (Analog Electronics); departments: ELECTRICAL ENGINEERING |
| Fall 2026 | 190 | 18680 | merged (identical meeting, cross-listed row) | EGEN 497 listed again under INDUSTRIAL ENGINEERING |
| Fall 2026 | 261 | 18680 | merged (identical meeting, cross-listed row) | EGEN 497 listed again under MECHANICAL ENGINEERING |
| Fall 2026 | 151 | 18980 | modeled as multiple meetings | 2 rows (Computer Science I, Computer Science I Lab); departments: BS COMPUTER ENGINEERING |
| Fall 2026 | 174 | 17367 | modeled as multiple meetings | 2 rows (Mat Proc Studio 1, Materials Processing); departments: INDUSTRIAL ENGINEERING |
| Fall 2026 | 177 | 17595 | modeled as multiple meetings | 2 rows (Mat Proc Studio 2, Materials Processing); departments: INDUSTRIAL ENGINEERING |
| Fall 2026 | 180 | 17806 | modeled as multiple meetings | 2 rows (Mat Proc Studio 3, Materials Processing); departments: INDUSTRIAL ENGINEERING |
| Fall 2026 | 183 | 18465 | modeled as multiple meetings | 2 rows (Mat Proc Studio 4, Materials Processing); departments: INDUSTRIAL ENGINEERING |
| Fall 2026 | 194 | 17091 | modeled as multiple meetings | 2 rows (Systems Simulation, Systems Simulation LAB); departments: INDUSTRIAL ENGINEERING |
| Fall 2026 | 209 | 17097 | modeled as multiple meetings | 2 rows (Statics); departments: MECHANICAL ENGINEERING |
| Fall 2026 | 218 | 17100 | modeled as multiple meetings | 2 rows (EDT Studio 1, EDT-Workshop 1); departments: MECHANICAL ENGINEERING |
| Fall 2026 | 220 | 17101 | modeled as multiple meetings | 2 rows (EDT Studio 2, EDT-Workshop 2); departments: MECHANICAL ENGINEERING |
| Fall 2026 | 222 | 17102 | modeled as multiple meetings | 2 rows (EDT Studio 3, EDT-Workshop 3); departments: MECHANICAL ENGINEERING |
| Fall 2026 | 224 | 17103 | modeled as multiple meetings | 2 rows (EDT Studio 4, EDT-Workshop 4); departments: MECHANICAL ENGINEERING |
| Fall 2026 | 226 | 17104 | modeled as multiple meetings | 2 rows (EDT Studio 5, EDT-Workshop 5); departments: MECHANICAL ENGINEERING |
| Fall 2026 | 232 | 17182 | modeled as multiple meetings | 2 rows (Introduction to Programming for Engnrs); departments: MECHANICAL ENGINEERING |
| Fall 2026 | 234 | 17461 | modeled as multiple meetings | 2 rows (Introduction to Programming for Engnrs); departments: MECHANICAL ENGINEERING |
| Fall 2026 | 256 | 17114 | modeled as multiple meetings | 2 rows (System Dynamics, System Dynamics Lab); departments: MECHANICAL ENGINEERING |
| Fall 2026 | 284 | 17615 | merged (identical meeting, cross-listed row) | CSEC 140 listed again under COMPUTING |
| Fall 2026 | 368 | 18623 | modeled as multiple meetings | 2 rows (Designing the User Experience); departments: BS CIT |
| Fall 2026 | 416 | 17663 | modeled as multiple meetings | 2 rows (Drawing I); departments: NEW MEDIA DESIGN |
| Fall 2026 | 418 | 17754 | modeled as multiple meetings | 2 rows (Drawing I); departments: NEW MEDIA DESIGN |
| Fall 2026 | 483 | 18958 | modeled as multiple meetings | 2 rows (Public Relations); departments: LIBERAL ARTS |
| Fall 2026 | 486 | 17172 | modeled as multiple meetings | 3 rows (Communication); departments: LIBERAL ARTS |
| Fall 2026 | 496 | 18620 | modeled as multiple meetings | 2 rows (Reporting and Writing for News Media); departments: LIBERAL ARTS |
| Fall 2026 | 517 | 17254 | modeled as multiple meetings | 2 rows (Introduction to Academic English); departments: LIBERAL ARTS |
| Fall 2026 | 527 | 17377 | modeled as multiple meetings | 2 rows (Global Literature: Reading Across Worlds); departments: LIBERAL ARTS |
| Fall 2026 | 562 | 18553 | modeled as multiple meetings | 2 rows (Politics of China); departments: LIBERAL ARTS |
| Fall 2026 | 711 | 17017 | modeled as multiple meetings | 2 rows (Algebra, Algebra Recitation); departments: MATH/SCIENCE |
| Fall 2026 | 713 | 17469 | modeled as multiple meetings | 2 rows (Algebra, Algebra Recitation); departments: MATH/SCIENCE |
| Fall 2026 | 715 | 17662 | modeled as multiple meetings | 2 rows (Algebra, Algebra Recitation); departments: MATH/SCIENCE |
| Fall 2026 | 717 | 17676 | modeled as multiple meetings | 2 rows (Algebra, Algebra Recitation); departments: MATH/SCIENCE |
| Fall 2026 | 775 | 17041 | modeled as multiple meetings | 2 rows (Discrete Math for Computing, Discrete Math for Computing Recitation); departments: MATH/SCIENCE |
| Spring 2027 | 108 | 57634 | ambiguous: kept all patterns as meetings | 2 rows (Leading Teams in Organizations); departments: ME ENGINEERING MNGMT, OLI |
| Spring 2027 | 119 | 57171 | modeled as multiple meetings | 2 rows (Digital Systems I, Digital Systems I Recitation); departments: BS ELECTRICAL ENGINEERING |
| Spring 2027 | 123 | 57448 | modeled as multiple meetings | 2 rows (Digital Systems I, Digital Systems I Recitation); departments: BS ELECTRICAL ENGINEERING |
| Spring 2027 | 134 | 57199 | modeled as multiple meetings | 2 rows (Circuits I, Circuits I Recitation); departments: BS ELECTRICAL ENGINEERING |
| Spring 2027 | 202 | 58433 | merged (identical meeting, cross-listed row) | EGEN 498 listed again under BS INDUSTRIAL ENGINEERING |
| Spring 2027 | 273 | 58433 | merged (identical meeting, cross-listed row) | EGEN 498 listed again under BS MECHANICAL ENGINEERING |
| Spring 2027 | 175 | 57267 | modeled as multiple meetings | 2 rows (Mat Proc Studio 1, Mat Proc Workshop 1); departments: BS INDUSTRIAL ENGINEERING |
| Spring 2027 | 196 | 57274 | modeled as multiple meetings | 2 rows (Ergonomics/Human Factors, Human Factors Lab); departments: BS INDUSTRIAL ENGINEERING |
| Spring 2027 | 198 | 58447 | modeled as multiple meetings | 2 rows (Ergonomics/Human Factors, Human Factors Lab); departments: BS INDUSTRIAL ENGINEERING |
| Spring 2027 | 222 | 57334 | modeled as multiple meetings | 3 rows (Engineering Mechanics Lab, Lab, Studio); departments: BS MECHANICAL ENGINEERING |
| Spring 2027 | 225 | 57335 | modeled as multiple meetings | 3 rows (Engineering Mechanics Lab, Lab, Studio); departments: BS MECHANICAL ENGINEERING |
| Spring 2027 | 228 | 57336 | modeled as multiple meetings | 3 rows (Engineering Mechanics Lab, Lab, Studio); departments: BS MECHANICAL ENGINEERING |
| Spring 2027 | 231 | 57403 | modeled as multiple meetings | 3 rows (Engineering Mechanics Lab, Lab, Studio); departments: BS MECHANICAL ENGINEERING |
| Spring 2027 | 234 | 57465 | modeled as multiple meetings | 3 rows (Engineering Mechanics Lab, Lab, Studio); departments: BS MECHANICAL ENGINEERING |
| Spring 2027 | 237 | 57466 | modeled as multiple meetings | 3 rows (Engineering Mechanics Lab, Lab, Studio); departments: BS MECHANICAL ENGINEERING |
| Spring 2027 | 241 | 58649 | modeled as multiple meetings | 2 rows (EDT-Studio, EDT-Workshop); departments: BS MECHANICAL ENGINEERING |
| Spring 2027 | 260 | 57239 | modeled as multiple meetings | 2 rows (Engnr Msrmt Lab L1, Engnr Msrmt Lab Lecture); departments: BS MECHANICAL ENGINEERING |
| Spring 2027 | 262 | 57240 | modeled as multiple meetings | 2 rows (Engnr Msrmt Lab L2, Engnr Msrmt Lab Lecture); departments: BS MECHANICAL ENGINEERING |
| Spring 2027 | 264 | 58444 | modeled as multiple meetings | 2 rows (Engnr Msrmt Lab L3, Engnr Msrmt Lab Lecture); departments: BS MECHANICAL ENGINEERING |
| Spring 2027 | 266 | 58445 | modeled as multiple meetings | 2 rows (Engnr Msrmt Lab L4, Engnr Msrmt Lab Lecture); departments: BS MECHANICAL ENGINEERING |
| Spring 2027 | 268 | 58446 | modeled as multiple meetings | 2 rows (Engnr Msrmt Lab L5, Engnr Msrmt Lab Lecture); departments: BS MECHANICAL ENGINEERING |
| Spring 2027 | 445 | 57941 | modeled as multiple meetings | 2 rows (Drawing II); departments: BS NEW MEDIA DESIGN |
| Spring 2027 | 447 | 57942 | modeled as multiple meetings | 2 rows (4D Design Lab, 4D Design Lecture); departments: BS NEW MEDIA DESIGN |
| Spring 2027 | 449 | 57943 | modeled as multiple meetings | 2 rows (4D Design Lab, 4D Design Lecture); departments: BS NEW MEDIA DESIGN |
| Spring 2027 | 703 | 58663 | modeled as multiple meetings | 2 rows (Computational Statistics and Data Science Methods for Biology); departments: MATH/SCIENCE |
| Spring 2027 | 717 | 57174 | modeled as multiple meetings | 2 rows (Algebra, Algebra Recitation); departments: MATH/SCIENCE |
| Spring 2027 | 719 | 57591 | modeled as multiple meetings | 2 rows (Algebra, Algebra Recitation); departments: MATH/SCIENCE |
| Spring 2027 | 762 | 57587 | modeled as multiple meetings | 2 rows (Discrete Mathematics for Computing, Recitation); departments: MATH/SCIENCE |
| Spring 2027 | 764 | 57631 | modeled as multiple meetings | 2 rows (Discrete Mathematics for Computing, Recitation); departments: MATH/SCIENCE |

### linked_components (66)

Courses whose sections split into separately enrolled components (lecture + lab/recitation/studio, each with its own Class #). The solver picks one section of each component.

Handling: one section per component required (66)

| Term | Row | Class # | Action | Detail |
|---|---|---|---|---|
| Fall 2026 | 99 |  | one section per component required | EEEE 105: LAB, LEC (any combination) |
| Fall 2026 | 106 |  | one section per component required | EEEE 281: LAB, LEC (any combination) |
| Fall 2026 | 123 |  | one section per component required | EEEE 374: LAB, LEC (any combination) |
| Fall 2026 | 126 |  | one section per component required | EEEE 380: LAB, LEC (any combination) |
| Fall 2026 | 128 |  | one section per component required | EEEE 414: LAB, LEC (any combination) |
| Fall 2026 | 131 |  | one section per component required | EEEE 420: LAB, LEC (any combination) |
| | | | | ... 60 more in parse_log.json |

### ditto_mark (59)

Cells containing a ditto mark (`"`), meaning 'same as above'. Filled from the previous data row.

Handling: filled from row above (59)

| Term | Row | Class # | Action | Detail |
|---|---|---|---|---|
| Fall 2026 | 96 | 17205 | filled from row above | catalog |
| Fall 2026 | 96 | 17205 | filled from row above | section |
| Fall 2026 | 98 | 18400 | filled from row above | catalog |
| Fall 2026 | 98 | 18400 | filled from row above | section |
| Fall 2026 | 210 | 17097 | filled from row above | section |
| Fall 2026 | 233 | 17182 | filled from row above | section |
| | | | | ... 53 more in parse_log.json |

### credits (52)

Credits that are ranges (`0-3`, `1-6 Cr`) or were auto-converted by Excel into a date (`1-6` became 2026-01-06). Stored as `credits_min`/`credits` (max).

Handling: parsed (52)

| Term | Row | Class # | Action | Detail |
|---|---|---|---|---|
| Fall 2026 | 156 | 17081 | parsed | variable credits '0-6' |
| Fall 2026 | 157 | 17082 | parsed | variable credits '0-6' |
| Fall 2026 | 158 | 17083 | parsed | variable credits '0-6' |
| Fall 2026 | 161 | 17084 | parsed | variable credits '0-3' |
| Fall 2026 | 162 | 17085 | parsed | variable credits '0-3' |
| Fall 2026 | 163 | 17086 | parsed | variable credits '0-3' |
| | | | | ... 46 more in parse_log.json |

### enrollment_cap (49)

Enr Cap that is not a number (`N/A`). Set to null.

Handling: set to null (49)

| Term | Row | Class # | Action | Detail |
|---|---|---|---|---|
| Fall 2026 | 262 | 17119 | set to null | Enr Cap 'N/A' |
| Fall 2026 | 263 | 17120 | set to null | Enr Cap 'N/A' |
| Fall 2026 | 264 | 17121 | set to null | Enr Cap 'N/A' |
| Fall 2026 | 265 | 17122 | set to null | Enr Cap 'N/A' |
| Fall 2026 | 277 | 17349 | set to null | Enr Cap 'N/A' |
| Spring 2027 | 28 | 57991 | set to null | Enr Cap 'N/A' |
| | | | | ... 43 more in parse_log.json |

### department_banner (37)

Department banner rows (text only in Course Name, no Class #). Used to set the `department` field of following sections; not treated as sections.

Handling: used as department (37)

| Term | Row | Class # | Action | Detail |
|---|---|---|---|---|
| Fall 2026 | 3 |  | used as department | BUSINESS |
| Fall 2026 | 86 |  | used as department | OLI |
| Fall 2026 | 90 |  | used as department | ENGINEERING |
| Fall 2026 | 94 |  | used as department | ELECTRICAL ENGINEERING |
| Fall 2026 | 147 |  | used as department | BS COMPUTER ENGINEERING |
| Fall 2026 | 153 |  | used as department | MS ELECTRICAL ENGINEERING |
| | | | | ... 31 more in parse_log.json |

### time_text (32)

Times stored as text (e.g. `9:00 AM` with a narrow no-break space). Parsed to HH:MM.

Handling: parsed (32)

| Term | Row | Class # | Action | Detail |
|---|---|---|---|---|
| Spring 2027 | 70 | 58439 | parsed | Time Start: '9:00 AM' |
| Spring 2027 | 70 | 58439 | parsed | Time End: '10:20 AM' |
| Spring 2027 | 77 | 57584 | parsed | Time Start: '4:05 PM' |
| Spring 2027 | 77 | 57584 | parsed | Time End: '5:25 PM' |
| Spring 2027 | 78 | 57477 | parsed | Time Start: '2:35 PM' |
| Spring 2027 | 78 | 57477 | parsed | Time End: '3:55 PM' |
| | | | | ... 26 more in parse_log.json |

### text_number (16)

Class # stored as text. Cast to integer.

Handling: cast to int (16)

| Term | Row | Class # | Action | Detail |
|---|---|---|---|---|
| Spring 2027 | 539 | 58637 | cast to int | Class # stored as text '58637' |
| Spring 2027 | 703 | 58663 | cast to int | Class # stored as text '58663' |
| Spring 2027 | 704 | 58663 | cast to int | Class # stored as text '58663' |
| Spring 2027 | 770 | 57776 | cast to int | Class # stored as text '57776' |
| Spring 2027 | 771 | 57183 | cast to int | Class # stored as text '57183' |
| Spring 2027 | 772 | 57662 | cast to int | Class # stored as text '57662' |
| | | | | ... 10 more in parse_log.json |

### partial_non_meeting (5)

Sections where some rows have a time and others do not (e.g. an online recitation row). Timed rows are meetings; untimed rows are noted.

Handling: kept timed meetings, untimed rows ignored for conflicts (5)

| Term | Row | Class # | Action | Detail |
|---|---|---|---|---|
| Fall 2026 | 775 | 17041 | kept timed meetings, untimed rows ignored for conflicts | MATH 190-600: extra rows online_async |
| Spring 2027 | 717 | 57174 | kept timed meetings, untimed rows ignored for conflicts | MATH 90-600: extra rows online_async |
| Spring 2027 | 719 | 57591 | kept timed meetings, untimed rows ignored for conflicts | MATH 90-601: extra rows online_async |
| Spring 2027 | 762 | 57587 | kept timed meetings, untimed rows ignored for conflicts | MATH 190-600: extra rows online_async |
| Spring 2027 | 764 | 57631 | kept timed meetings, untimed rows ignored for conflicts | MATH 190-601: extra rows online_async |

### instructor_misplaced (5)

Instructor column containing a non-name value (`Online`). Instructor set to TBD.

Handling: instructor set to TBD (5)

| Term | Row | Class # | Action | Detail |
|---|---|---|---|---|
| Spring 2027 | 763 | 57587 | instructor set to TBD | Instructor column contains 'Online' |
| Spring 2027 | 765 | 57631 | instructor set to TBD | Instructor column contains 'Online' |
| Spring 2027 | 772 | 57662 | instructor set to TBD | Instructor column contains 'Online' |
| Spring 2027 | 774 | 57663 | instructor set to TBD | Instructor column contains 'Online' |
| Spring 2027 | 776 | 58647 | instructor set to TBD | Instructor column contains 'Online' |

### days_whitespace (1)

Days values with stray whitespace (e.g. `'TR '`). Trimmed.

Handling: trimmed (1)

| Term | Row | Class # | Action | Detail |
|---|---|---|---|---|
| Fall 2026 | 337 | 18621 | trimmed | Days 'TR ' |

### conflicting_values (1)

Rows of the same Class # disagreeing on a value.

Handling: used max (1)

| Term | Row | Class # | Action | Detail |
|---|---|---|---|---|
| Fall 2026 | 142 | 18680 | used max | enrollment_cap differs across rows: [15, 30] |

### missing_class_no (1)

Rows with data but no Class #. Skipped and listed below.

Handling: skipped (1)

| Term | Row | Class # | Action | Detail |
|---|---|---|---|---|
| Spring 2027 | 243 |  | skipped | row has data but no Class # (Thermodynamics I) |

