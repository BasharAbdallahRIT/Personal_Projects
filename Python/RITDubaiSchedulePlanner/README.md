# RIT Dubai Schedule Planner

**Live:** https://rit-dubai-schedule-planner.vercel.app (the free backend sleeps when idle, so the first request after a quiet spell can take 30–60 seconds)

This folder is a copy of the planner's source for my portfolio. Run every command below from inside this folder.

A standalone planner that turns the published RIT Dubai class schedule into ranked, conflict-free weekly schedules. The app currently offers **Spring 2027** only (see [Terms](#terms)); the Fall 2026 data stays in the repo and the API. Students pick courses and preferences (instructors, days off, time window, gaps, blocked times, locked sections). The app shows a weekly calendar for each option, a score and explanation, and seat-reservation warnings. It exports to `.ics` and PNG.

When a seat source is connected it also shows live seat counts, can hide full sections, and ranks nearly-full sections lower.

It is a planning tool only. Students still enroll in SIS. The app never logs into or scrapes SIS. All data comes from the published spreadsheet.

```
backend/
  parser/   spreadsheet + CSV parsing, normalization, parse report
  solver/   backtracking schedule generator and scoring
  api/      FastAPI app
  seats/    live seat-count source (file or feed) and CSV import
  tests/    pytest suite (parser, solver, API)
frontend/
  src/
    styles/       design tokens (tokens.css), base, fonts, print stylesheet
    components/
      ui/         primitives: Button, Tooltip, Popover, Dialog, SegmentedControl, Toast, Icon…
      layout/     top bar
      search/     command-palette course search, attribute multi-select, virtual list
      courses/    selected-course cards with per-course options
      prefs/      preferences and the blocked-time dialog
      results/    results header, weekly calendar, states, saved-schedules drawer
    hooks/        theme, media query, debounce, clock
    config.js     enabled terms, default term, feedback link
    lib/          API client, fuzzy search, colors, preferences mapping, exports, storage,
                  plan migration, demo snapshot, share links, TBD handling (unit tests in lib/__tests__)
  public/         self-hosted Inter, favicon and touch icons, og.png, site.webmanifest, 404.html
  scripts/        Playwright visual/accessibility and interaction checks, share-image generator
data/
  raw/2026-2027 Schedule.xlsx   source workbook (unchanged)
  sections.json                 parsed sections (served by the API)
  sections.csv                  same data, one row per meeting (CSV import template)
  attributes.json               Course Attribute codes from the KEY tab
  parse_report.md               anomalies found and how each was handled
  parse_log.json                every skipped / merged / interpreted row
```

## Setup

Requirements: Python 3.10+ and Node 18+.

```bash
python -m venv .venv
```

```bash
.venv/Scripts/pip install -r backend/requirements.txt    # Windows
```

```bash
.venv/bin/pip install -r backend/requirements.txt        # macOS / Linux
```

```bash
npm --prefix frontend install
```

## Run locally

Re-parse the workbook (only needed when the spreadsheet changes; the output is committed):

```bash
.venv/Scripts/python -m backend.parser
```

Start the API on port 8000:

```bash
.venv/Scripts/python -m uvicorn backend.api.main:app --reload --port 8000
```

Start the frontend on port 5173 (in a second terminal):

```bash
npm --prefix frontend run dev
```

Open http://localhost:5173 and press **Try demo** to load the reference scenario: 5 Spring 2027 courses (MATH 181, UWRT 150, PSYC 101, EEEE 281, BIOG 140) with Fridays off, which gives 25 ranked schedules. The demo runs in its own state (see [Demo mode](#demo-mode)). The frontend reads the API address from `VITE_API_URL` (default `http://localhost:8000`; see `frontend/.env.example`).

Try the solver from the terminal without the API:

```bash
.venv/Scripts/python -m backend.solver --term "Spring 2027" --courses "MATH 181" "UWRT 150" "PSYC 101" "EEEE 281" "BIOG 140" --days-off F
```

Run the tests:

```bash
.venv/Scripts/python -m pytest
```

Frontend unit tests:

```bash
npm --prefix frontend test
```

UI checks (need the API and `npm --prefix frontend run dev` running; first time: `npx --prefix frontend playwright install chromium`):

```bash
npm --prefix frontend run check:e2e
```

```bash
npm --prefix frontend run check:visual
```

`npm --prefix frontend test` runs the unit tests (Vitest): the term config, the localStorage migration, demo isolation and restore, TBD/online handling, the relax-action labels, and share-link encoding and decoding.

`check:e2e` runs 28 browser checks: keyboard search, filters, dialogs, sorting, paging, save, copy, `.ics`/PNG export, print, theme, the common-hour switch, out-of-date results and Regenerate, the Tue/Thu lunch presets, no term selector, demo isolation and Exit, the TBD note, a share link opened in a fresh browser (with Undo), and old Fall 2026 storage loading without errors.

`check:visual` screenshots the empty, demo, courses, results, details popover (bottom sheet on phones), no-solution and TBD states at 360, 390, 768, 1280×720 and 1440 px in light and dark mode into `frontend/screenshots/`. It flags horizontal overflow, cut-off calendar text, tap targets under 44 px below 1024 px, and axe-core (WCAG 2.2 AA) violations at 390 and 1440 px.

`npm --prefix frontend run og-image` regenerates the share preview (`public/og.png`, 1200×630) and the touch icons.

### CSV import

If the workbook format changes, any CSV in the `data/sections.csv` schema (one row per meeting; rows sharing `term` + `class_no` become one section) can be imported instead:

```bash
.venv/Scripts/python -m backend.parser --csv path/to/sections.csv
```

Columns: `term, department, class_no, subject, catalog_no, section, course_name, credits, hours, instructor, days, start, end, room, enrollment_cap, attribute, reservation_note, zoom`. `days` uses the same codes as the workbook (`MWF`, `TR`, `OL`, `N/A`…). Times can be `HH:MM` or `9:00 AM`.

## Live seat counts

Seat counts change constantly, so they are kept apart from the parsed schedule and merged in on every request. Without a seat source the planner works as before and simply shows no seat data.

The project never scrapes SIS or any other site. Three sources are supported (the first one configured wins):

1. **RIT's official API** (recommended): anyone with an RIT login can create a key at [api.rit.edu](https://api.rit.edu). Put it in a `.env` file in the project root (git-ignored):

   ```
   RIT_API_KEY=your-key-here
   ```

   How it behaves:
   - The API returns the enrolled-student count per section (`GET /api/courses/MATH-181-600?term=2261`, `Authorization: Bearer <key>`). It has no capacity field, so capacity comes from the schedule's Enr Cap column.
   - It allows **60 requests per minute** per key and cannot list a whole term, so the planner never waits on it. Requests are answered from a cache. Sections that are missing or stale are queued, and a background worker fetches them at up to 55 per minute, newest requests first, pausing for `Retry-After` on HTTP 429. The UI shows "Loading live seat counts for N sections…" and offers "Update schedules with new counts" when they arrive.
   - Counts are cached for 15 minutes (`SEATS_TTL`). Sections the API doesn't know are remembered for 6 hours so they don't use up the quota.
   - Term codes are derived from the term name (Fall 2026 → 2261, Spring 2027 → 2265).
   - **Coverage is partial.** On 14 Nov 2026 the API returned counts for 55 of the 87 sections in the demo scenario. Some Dubai lectures (e.g. MATH-181-601) and most labs and recitations return "not found", and Dubai's Spring 2027 sections were not loaded yet. Sections without data show no badge and are treated as unknown, never as full.
   - The key belongs to your RIT account. Check the API's terms of use before showing its data to other people on a public deployment.

2. **A feed URL** (preferred for production): set `SEATS_FEED_URL` to a JSON endpoint, for example an export provided by the RIT Dubai Registrar. It is polled at most every `SEATS_TTL` seconds (default 300). If the feed fails, the last good counts stay in use and the UI says they may be stale.
3. **A file**: put a JSON file at `data/seats.json` (or set `SEATS_FILE`). It is re-read automatically when it changes. `data/seats.json` is git-ignored. To build it from a spreadsheet export:

```bash
.venv/Scripts/python -m backend.seats import seats.csv --source "RIT Dubai Registrar" --as-of 2026-11-14T10:00:00+04:00
```

CSV columns: `term, class_no, enrolled, capacity, waitlist` (`waitlist` optional). Rows can use `course` (`MATH-181-600`) instead of `class_no`.

JSON format (file and feed):

```json
{
  "as_of": "2026-11-14T10:00:00+04:00",
  "source": "RIT Dubai Registrar",
  "seats": [
    {"term": "Fall 2026", "class_no": 17030, "enrolled": 28, "capacity": 30, "waitlist": 0},
    {"term": "Fall 2026", "course": "MATH-181-601", "enrolled": 30, "capacity": 30}
  ]
}
```

What the planner does with seat data:

- Shows a badge on every section (`8 open / 30`, `2 left`, `Full`), open/total counts in course search, a FULL tag on the calendar, a Seats column in the enrollment table, and a "Seats as of …" line with the source.
- **Hide full sections** removes full sections as a hard constraint. If that leaves no schedule, the blocker message says so and offers "Show full sections".
- With the option off, full sections stay available but rank last (−15 each, "waitlist only"), and sections with 3 or fewer seats left get −2. A same-time open section is always chosen over a full one, and the full one is listed as an alternative.
- `GET /seats` returns the source status; `GET /seats?term=Fall 2026` also returns counts by Class #.

## API

| Method | Path | Purpose |
|---|---|---|
| GET | `/terms` | Terms with section and course counts |
| GET | `/attributes` | Attribute codes from the KEY tab |
| GET | `/courses?term=&q=&attribute=` | Course search by subject, number, name or instructor, and by attribute (`GE`, `WI`, `Imm:Psyc`…) |
| GET | `/sections?course=&term=` | All sections of a course (`course=MATH 181`), with seat counts when connected |
| GET | `/seats?term=` | Seat source status (`as_of`, `source`, errors) and per-section counts |
| GET | `/common-hours?term=` | Midday windows with no class, detected per term and weekday (see [Common hour](#common-hour)) |
| POST | `/generate` | Ranked schedules, or blockers when none exist |
| GET | `/health` | Liveness check |

Example `/generate` body:

```json
{
  "term": "Fall 2026",
  "courses": ["MATH 181", "UWRT 150", "PSYC 101", "EEEE 281", "BIOG 140"],
  "constraints": {
    "days_off": ["F"],
    "excluded_instructors": {"MATH 181": ["Samar Emara"]},
    "preferred_instructors": {"PSYC 101": ["Ghinwa El Ariss"]},
    "earliest_start": "09:00",
    "latest_end": "18:00",
    "max_gap": 90,
    "blocked": [{"day": "W", "start": "12:00", "end": "13:00"}],
    "locked": [17790],
    "ignore_full": true,
    "exclude_common_hour": true
  },
  "top_n": 20
}
```

Inputs are validated with Pydantic (day codes, `HH:MM` times, 1–10 unique courses, ranges); bad input returns 422 and unknown terms return 404. CORS origins come from `ALLOWED_ORIGINS` (comma separated, default `*`).

## Common hour

On Monday and Wednesday no class meets from 12:05 to 1:05 pm in either term: morning classes end by 12:05 and afternoon ones start at 1:05. This is the "common hour". It is **derived from the published schedule, not an officially confirmed university policy**, and the UI never presents it as official.

**Detection.** `backend/solver/common_hour.py` scans every timed meeting of every section in a term (all meeting rows, not just the first, online ones included). A window counts when, on that weekday, no meeting overlaps it, it is bounded by classes on both sides, it sits inside 11:00–14:00, and it lasts 30–90 minutes. Days with fewer than 20 meetings are skipped. The result matches the data in both terms: Mon and Wed 12:05–13:05. Tue and Thu have no window, because many sections run 12:00–1:20. Friday is free after 12:05, but nothing meets after it, so it is not a gap between classes. The windows are computed once at startup and served by `GET /common-hours`, and `/generate` uses the same values, so the frontend and the solver share one source of truth. If the spreadsheet changes, the windows follow it.

**Gap rule.** `POST /generate` takes `constraints.exclude_common_hour` (default `true`).
- **On:** effective gap = raw gap minus the part of it that overlaps that day's window. A class ending 11:55 followed by one starting 1:05 pm is a 70-minute raw gap, 60 of which fall in 12:05–1:05, so the effective gap is 10 minutes. Ending at 12:05 and restarting at 1:05 is an effective gap of 0.
- **Off:** gaps are raw, exactly the old behavior.
- **Days with no window** (Tue/Thu, Fri) are unchanged in both modes.
- The same effective gap is used for the hard **Max gap** constraint, the gap part of the score, and the explanation. When minutes were actually excluded, the reason reads "…, excluding common hour". Gaps are checked on complete schedules, not mid-search, because a course placed later can fill a gap that looks too long part-way through.
- Sections with no fixed time never take part in gaps. Online meetings with a fixed time still count as busy time (see Solver below).

**Effect on real data.** MATH 181, UWRT 150, PSYC 101, EEEE 281 and BIOG 140, Max gap = 30 min. Counts are distinct time patterns, over a full search. In Spring 2027 (288 combinations) the count goes from **2 with the toggle off to 8 with it on**. The Fall 2026 numbers (5,975 combinations) were:

| Mode | Valid schedules |
|---|---|
| Toggle off (old behavior) | 3 |
| Toggle on | 94 |

With no max gap, both modes allow all 5,975. A second set (Spring 2027: MATH 182, PHYS 212, CSCI 142, MATH 190, UWRT 150) goes from 6 to 7, because few of its options straddle the Mon/Wed window.

**UI.**
- **Switch.** "Exclude common hour" sits under Max gap. It is a native checkbox with `role="switch"`, and its note updates with its state. The note's times come from the API, and the switch is hidden when a term has no detected window. The info button's tooltip opens on hover, keyboard focus or tap.
- **Out-of-date results.** Changing the switch, or anything else in the plan, after generating marks the results as out of date, with a Regenerate button. They are never silently stale.
- **Calendar band.** The calendar draws a dashed, faintly striped "Common hour" band in each window, so it is not color-only. It has no motion and a screen-reader text with the times. A band is drawn on a day only when it sits between that day's classes (some class starts before it and some ends after it); before the first class it carries no information, so it is hidden. The visible hour range grows to fit every shown band, so a band is never cut off at the top or bottom edge. Bands are clipped to the range as a safeguard, and a band shorter than 24 px gets no visible label, only an accessible name, so a label is never drawn cut in half. The rules live in `frontend/src/lib/calendarLayout.js`, with unit tests. No other overlay can be clipped: blocked times are not drawn on the grid, day-off hatching fills the whole column, and the "now" line only shows inside the range.
- **Lunch and prayer presets.** Tue/Thu have no common hour, so "Keep lunch free (Tue/Thu)" offers 12–1 pm, 12:30–1:30 pm or a custom time. It uses the existing blocked-time mechanism, one lunch block at a time. The blocked-time dialog also has a "Friday prayer" preset, Fri 12:00–2:00 pm, editable before adding.

## Terms

The UI offers only the terms in `ENABLED_TERMS` (`frontend/src/config.js`). Today that is `['Spring 2027']`, because Fall 2026 is nearly over. With a single term the term selector is hidden and the header shows "Spring 2027". The API, the parser and the data keep every term, so Fall 2026 still works through the API.

To re-enable a term (or add the next one once its data is parsed), change the constant, for example `['Spring 2027', 'Fall 2027']`. Or set `VITE_ENABLED_TERMS="Spring 2027,Fall 2027"` in the Vercel project, with no code change. The first entry is the default term. With two or more terms the selector comes back.

## Demo mode

**Try demo** snapshots your own plan (term, courses, preferences and results), then loads the demo courses with Fridays off. A banner shows "Demo mode" with **Exit demo**, which restores the snapshot in one click, and **Keep as my plan**. Nothing is written to `localStorage` while the demo runs, so even a reload brings your own plan back. Before this change the demo overwrote your saved preferences; for example, Friday stayed marked as a day off after the demo.

## Sharing a setup

**Share** (top bar, shown once you have courses) copies a link like `https://rit-dubai-schedule-planner.vercel.app/#plan=eyJ2IjoxLCJ0Ijoi…`. The token is base64url-encoded JSON with short keys, and defaults are omitted, so a five-course setup is about 130 characters:

| Key | Meaning | Example |
|---|---|---|
| `v` | format version | `1` |
| `t` | term | `"Spring 2027"` |
| `c` | course keys | `["MATH 181","UWRT 150"]` |
| `d` | days off | `"F"` |
| `e`, `l` | earliest start, latest end | `"0900"`, `"1800"` |
| `g` | max gap (minutes) | `30` |
| `x` | exclude common hour (only `0`, meaning off) | `0` |
| `f` | hide full sections | `1` |
| `k` | locked class numbers | `[58654]` |
| `b` | blocked times `[label, days, start, end]` | `[["Work","MW","1700","2100"]]` |
| `i` | instructors, `1` prefer / `0` avoid | `{"MATH 181":{"Ann Lee":0}}` |

The setup lives in the hash, so it never reaches a server. Opening a link replaces the current courses and preferences once the catalog loads, removes the hash from the address bar, and shows a notice with **Undo**. Links that are malformed or for a disabled term are rejected with a message, and courses no longer offered are skipped and counted in the notice.

## Spring data: TBD and online sections

Spring 2027 has 32 sections with TBD times, 54 "arranged", 29 "by approval" and 17 online with no set time. `/courses` now returns `timing` (`scheduled`, `online` or `tbd`) and `unscheduled_sections` per course. Search results and course cards show a **Time TBD** or **Online** badge. A course with no scheduled section gets a plain note on its card: "No scheduled times yet, can't be placed on the calendar." Such a course never blocks generation: it is placed in the "Unscheduled / online" strip, and a "Not on the calendar" callout names it in the results. It no longer just disappears.

## Decisions

**Data and parsing**

- **File name.** The file on disk is `2026-2027 Schedule.xlsx` (with a space), not `2026-2027_Schedule.xlsx`. It was copied into `data/raw/` with its exact name. The parser looks for `data/raw/2026-2027*Schedule*.xlsx`, so either spelling works.
- **One section = one Class #.** Rows sharing a Class # are extra meetings of the same section (lecture + recitation, lab + recitation, lecture + studio, a second day pattern). They are merged into a `meetings` list. The top-level `days/start/end/room` fields come from the first meeting so the requested flat schema is still there. Fall 2026 has 40 repeated Class # values and Spring 2027 has 28 (after casting text Class # values). The report breaks these down.
- **Cross-listed copies.** Some courses (for example EGEN 497/498) appear under several department banners with the same Class # and the same time. Identical meetings are merged; differing enrollment caps keep the maximum and are logged.
- **Ambiguous duplicate.** MGMT 740 in Spring 2027 appears under two departments with the same Class # but different days (Mon 18:00–21:00 and Tue 18:00–20:50). Both patterns are kept as meetings, so the solver never misses a conflict. It is flagged in the report.
- **Ditto marks.** A `"` in Cat#, Sect#, Crdt, Hrs and similar cells means "same as the row above". It is filled from the previous data row.
- **Text numbers.** Cat# and Sect# can contain letters (`181R`, `201A`, `60L1`), so they are normalized strings (`600.0` becomes `"600"`), not integers. Class #, Enr Cap are integers; Crdt and Hrs are numbers.
- **Variable credits.** `0-3` and `1-6 Cr` are stored as `credits_min` / `credits` (max). Excel had turned some `1-6` values into the date 2026-01-06; these are recovered as 1–6.
- **Non-meeting sections.** Days `N/A`, `OL`, `TBD` and `Registration by approval` (and rows with days but no usable time) get `meets: false` plus a `non_meeting_reason`. They never create conflicts. In results they are listed under "No fixed meeting time" instead of on the grid.
- **Linked components.** A course's sections are split into components by section code: numeric = lecture, `60Lx` = lab, `60Rx` / `nnnR` = recitation, `60Sx` = studio. A schedule takes exactly one section of each component the course offers. Recitation catalog numbers such as `MATH 181R` are attached to `MATH 181`. When a recitation code matches a lecture (`600R` ↔ `600`), they must be taken together. Otherwise (`60L1`, `60R2`) any combination is allowed, as the spreadsheet gives no pairing. Combinations where a lab overlaps its own lecture are discarded.
- **Instructors.** Names are whitespace-normalized. `TBD` and the misplaced value `Online` in the Instructor column become "no instructor". A section can have several instructors (one per meeting); avoiding any of them excludes the section.
- **Rooms.** `Online`/`ONLINE` become `Online`; `N/A` becomes null; `TBD` is kept.
- **Attributes.** The free-text Course Attribute cell is kept as `attribute`. Known KEY codes found in it are extracted into `attribute_codes` (immersions as `Imm:<code>`, for example `Imm:Psyc`) for search. Bare numbers in that column (`1`, `2`, `3/4`) are not in the KEY and are kept only in the raw text.
- **Reservations.** The "Seats Reservation & release date" text is kept verbatim as `reservation_note` and shown as a warning. A `-` means no note.

**Solver**

- **Hard constraints** (excluded instructors, days off, earliest start/latest end, blocked ranges, locked sections) filter sections before the search. **Max gap** is checked on complete schedules.
- **Search.** For each course, all valid component combinations ("bundles") are built. Bundles with identical meeting times are grouped, and the backtracking search runs over one representative per time pattern (fewest options first, pruning as soon as anything overlaps). Same-time options (a different instructor at the same time) are returned as "alternatives" instead of near-duplicate schedules. The demo scenario solves in about 0.1 s. There is a safety cap of 400,000 complete schedules and 3 seconds.
- **Back-to-back** classes (one ends at 11:20, the next starts at 11:20) are allowed. Gaps of 15 minutes or less are not counted as gaps. By default the common hour is excluded from gaps (see [Common hour](#common-hour)).
- **Online meetings with a fixed time** (for example a Friday 9:00 online recitation) still block that time slot, because a student can't attend two live sessions at once. However, they don't count as a campus day. Days off are strict: they exclude any timed meeting, online or not.
- **Scoring** starts at 100: −8 per campus day, −4 per hour of gaps, +10 per course taught by a preferred instructor, −1 per class before 9:00 or ending after 18:00, −3 per section with a seat-reservation note (it may not be open to the student), and, with seat data, −15 per full section and −2 per almost-full section. Each schedule lists these reasons.
- **No-solution diagnosis.** If a course has no usable section, the response says which constraints removed its sections and which single relaxation would fix it. If every course is possible on its own, it reports pairs of courses that always clash, then retries with each constraint relaxed and names the ones that would allow a schedule. The UI turns these into one-click "relax" buttons.

**Frontend**

- **Exports.** The `.ics` export creates weekly repeating events in `Asia/Dubai` time. Term dates are an assumption: the workbook only gives a start date for Fall (Monday 31 August 2026). The app uses Fall 31 Aug – 11 Dec 2026 and Spring 18 Jan – 7 May 2027; adjust `TERM_DATES` in `frontend/src/lib/exporters.js` if the academic calendar differs. The PNG export captures the calendar with `html-to-image`.
- **Saved state.** The selected term, courses and preferences are saved in `localStorage`, so a refresh keeps the plan. Stored data is validated on load (`src/lib/planState.js`): plans from older versions are migrated, malformed values are dropped instead of crashing, and a plan for a term that is no longer enabled (a Fall 2026 plan) is discarded, so the app opens clean on Spring 2027. Saved schedules from disabled terms stay in storage but are hidden, and come back if the term is re-enabled.

### Design decisions (UI)

- **Direction.** Calm and dense, in the spirit of Linear and Notion Calendar: neutral surfaces, one accent color, thin borders, restrained shadows and motion. Dark with the orange accent stays the identity; a light theme sits beside it. The theme follows the system until the user picks one, which is then remembered. An inline script in `index.html` applies it before first paint, so there is no flash.
- **Tokens.** Every color, spacing step, radius, shadow, type size, layer and duration is a CSS variable in `src/styles/tokens.css`; dark mode overrides colors only. Components use CSS Modules (no UI framework, no Tailwind) and reference tokens instead of raw values.
- **Accent contrast.** The bright brand orange (`#F76902`) fails text contrast on white, so light mode uses a deeper orange (`#C2410C`, 5.2:1 with white text) for buttons and text, and keeps the bright orange for the logo mark only. Dark mode uses a lighter orange with near-black text on buttons.
- **Course colors.** Eight hues tuned separately for each theme. A course's color comes from a hash of its code; collisions take the next free color in selection order. So the same courses always get the same colors, in the course list, calendar, legend, table and saved schedules.
- **Typography.** Inter (variable) is self-hosted from `public/fonts`, Latin subset preloaded. A metric-matched fallback (Arial adjusted to Inter's proportions) keeps the font swap from shifting the layout. Times, scores and class numbers use tabular figures.
- **Layout.** At 1024 px and above the app is a two-pane shell: a 380 px scrollable sidebar with Generate pinned at its bottom, and a main area whose results header stays sticky above a large calendar. Below 1024 px it becomes one column with a sticky bottom action bar, and results scroll into view after generating. Everything works at 360 px with no horizontal scroll; with one enabled term the selector is replaced by a plain "Spring 2027" tag.
- **Course search.** It became a command palette: the term's course list is fetched once, then a client-side fuzzy matcher (debounced) scores subject, number, title, instructor and department and highlights the matches. The result list is virtualized and follows the ARIA combobox pattern (arrow keys, Home/End, Enter adds, Escape clears). The attribute filter is a searchable multi-select with removable chips. A course matches if it has **any** selected attribute.
- **Blocked times** now carry a label and several days. They are sent to the API as one blocked range per day, so the API contract is unchanged. Presets (Prayer, Lunch, Commute, Work) are starting points that can be edited before adding.
- **Calendar.** Blocks use container queries, so the content adapts to the block's own size: tall blocks show code, type chip, time, room and instructor; short or narrow ones degrade to the code, with full details in a popover on hover or focus. Click pins the popover; Escape or an outside click closes it. Each block is a button with a full spoken label (course, type, day, time, room, instructor, reservation warning). The calendar shows half-hour gridlines, a "now" line when today is visible, hatched and labelled days off, and weekend columns only if a class meets then. Online meetings are dashed and hatched, so color is never the only signal. Untimed and online-only sections sit in a strip under the grid. Switching schedules plays a 240 ms fade (none with reduced motion).
- **Results.** Sorting (best score, fewest days, fewest gaps, latest start) happens client-side on the ranked list the API returns. Score reasons are parsed into +/− pills. The score shows as a ring with an explanatory tooltip.
- **Actions.** Copy puts one class number per line (with course and section) on the clipboard, ready for SIS. PNG export loads `html-to-image` only when used, as a separate chunk (5 KB gzipped). Print uses a dedicated stylesheet: calendar and section table only, black on white. Saved schedules live in `localStorage` (up to 30) and open from a drawer.
- **Accessibility.** Native `<dialog>` for modals (focus trap and inert background from the browser, focus restored to the opener), visible focus rings, a skip link, toasts in a polite live region, `aria-pressed` toggles, and radio-group segmented controls with arrow keys. axe-core reports no WCAG 2.2 AA violations in any audited state.
- **Results header.** The campus days, total gaps and first–last class time are a subtitle under "Schedule 1 of 25", not under the score. The score ring is a button labelled "out of 100". It opens a popover that explains the scale: start at 100, minus points per campus day, gap hour, early or late class and restricted or full seat, plus 10 per preferred instructor, so it can exceed 100. The popover also lists this schedule's own points.
- **Toolbar.** On desktop, Save, Copy class #s, .ics, PNG and Print sit in the sticky results header, so they stay visible at 1280×720 without scrolling and the calendar keeps the rest of the height. On phones and tablets they sit under the calendar.
- **Phone calendar.** The time axis narrows to 32 px and all five day columns stay visible. Block content follows the block's own width and height through container queries: full times ("10:05am–11:55am") when wide, "10:05–11:55" when narrower, and start over end on two lines in phone columns. Room and instructor appear only where they fit. Times are never cut off. On phones a tap opens a bottom sheet with the course title, section, class #, all meeting times, instructor, room, Zoom link and reservation note. On larger screens it is a popover.
- **Tap targets.** Below 1024 px (and on any coarse pointer) controls are at least 44 px. Small icons such as the info button and the switch get an invisible 44 px hit area, so the layout stays compact. The fixed bottom bar reserves its own height, so the footer is fully reachable above it.
- **Empty state.** The results pane shows a three-step guide (add courses, set preferences, generate) and a Try the demo button. The footer is anchored to the bottom of the pane.
- **Keyboard.** ← and → move between schedules. A one-time tip says so on devices with a keyboard; it disappears after the first arrow press or when dismissed.
- **No-solution actions** name the fix: "Allow Fridays", "Remove max gap", "Turn off avoided instructors".
- **Meta.** Title, description, theme colors, Open Graph and Twitter card tags, a 1200×630 preview image, an apple-touch icon, a web manifest, a static `404.html` and a `<noscript>` message.
- **Feedback link.** The footer links to the GitHub issue form by default. The repository is private, so friends without access can't open it; set `VITE_FEEDBACK_URL` (a `mailto:` or a form link) in Vercel to point it elsewhere.
- **Measured.** Lighthouse on the production build, served with compression as Vercel does: desktop 100 / 100 / 100, mobile 96 / 100 / 100 (Performance / Accessibility / Best Practices), layout shift 0.04 or lower. The API now gzips responses, and the page preconnects to the API origin.

## Deploy (free tiers)

### Backend on Render

1. Push this repository to GitHub.
2. In Render, choose **New > Blueprint** and select the repo. `render.yaml` defines a free Python web service:
   - Build: `pip install -r backend/requirements.txt`
   - Start: `uvicorn backend.api.main:app --host 0.0.0.0 --port $PORT`
   - Health check: `/health`
3. Optional: add `RIT_API_KEY` as an environment variable (or `SEATS_FEED_URL` for another feed). See "Live seat counts", including the note on terms of use.
4. After the frontend is deployed, set `ALLOWED_ORIGINS` to its URL (for example `https://rit-dubai-planner.vercel.app`) for tighter CORS.

`data/sections.json` is committed, so the service does not need to parse the workbook at startup. Free Render instances sleep when idle, and the first request after a sleep takes about 30–60 seconds. Open `/health` before a live demo to wake it up.

### Frontend on Vercel

1. **New Project**, import the repo, set **Root Directory** to `frontend`. The framework preset is Vite (build `npm run build`, output `dist`).
2. Add the environment variable `VITE_API_URL` = your Render URL (for example `https://rit-dubai-schedule-api.onrender.com`).
3. Deploy.

### Frontend on Netlify (alternative)

Use base directory `frontend`, build command `npm run build`, publish directory `frontend/dist`, and the same `VITE_API_URL` variable.

## Updating the data

Replace the workbook in `data/raw/`, run `python -m backend.parser`, review `data/parse_report.md`, and commit the regenerated files in `data/`.
