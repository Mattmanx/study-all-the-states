# US States Map Quiz — Design

**Date:** 2026-08-09
**Purpose:** A study tool that quizzes Margo on naming all 50 US states from an unlabeled map, ahead of a social studies test this week.

## Goal

Show an unlabeled US map. Highlight one state at a time in random order. She types the state's name. Score 2 points per state, 100 total. Give a second chance on a miss, and coach spelling rather than silently failing it. Save results so she can see progress and which states keep tripping her up.

## Constraints

- **Single self-contained `index.html` as the deliverable.** Embedded SVG, CSS, and JS. No server, no network at runtime. Double-click to open; works offline.
- **Source lives in `src/`, assembled by `python3 tools/build.py`.** The map geometry is ~105 KB, so hand-editing one large file is fragile. Source files stay small and focused; the built `index.html` is committed alongside them, so the tool runs whether or not Python is present. No build step is needed to *use* it.
- **No dependencies.** Nothing from a CDN, so the file cannot rot.
- **The browser must not leak answers.** The answer input sets `spellcheck="false"`, `autocomplete="off"`, `autocorrect="off"`, `autocapitalize="off"`. Without this the browser red-underlines her misspellings or autocorrects them, which defeats the entire spelling mechanic.
- 50 states only. No DC, no territories.

## Architecture

One HTML file, organized into independent units with narrow interfaces so each can be understood and changed alone.

| File | Responsibility | Interface |
| --- | --- | --- |
| `src/map-data.js` | **Generated.** The 50 states: `name`, `abbr`, SVG path `d`, marker dot, leader-line endpoint, plus the map `viewBox` | Read-only `MAP_DATA` |
| `src/matcher.js` | Pure classification of typed text | `matchAnswer(input, targetName)` → `'exact' \| 'close' \| 'abbreviation' \| 'wrong'` |
| `src/quiz.js` | Sequence, try counting, scoring | `QuizEngine.submit(text)` → outcome object. No DOM access. |
| `src/storage.js` | localStorage read/write, trouble-spot aggregation | `loadHistory()`, `saveAttempt()`, `troubleSpots()` |
| `src/views.js` | All DOM: map rendering, highlight, leader line, results screen | `MapView`, `ResultsView` |
| `tools/build_map.py` | TopoJSON → `src/map-data.js` | Run once; re-run only to change geometry |
| `tools/build.py` | `src/*` → `index.html` | Run after any source change |

`matcher.js`, `quiz.js`, and `storage.js` are pure and DOM-free, which is what makes them unit-testable headlessly (see Testing). `views.js` is the only file that touches the DOM. The two riskiest pieces — fuzzy matching and the scoring table — are therefore fully covered by tests.

**Map geometry source:** `us-atlas@3/states-albers-10m.json`, public domain, derived from US Census cartographic boundaries. This is the *Albers-projected* variant, already in a ~975×610 pixel space, so no projection math is needed — coordinates go straight into `d` attributes. It contains 51 geometries; DC (FIPS `11`) is filtered out to leave exactly 50. Fetched once at build time and cached in `tools/`.

## Data flow

1. `QuizEngine.start()` shuffles the 50 states (Fisher–Yates) into a question order.
2. For each question: engine asks `MapView.highlight(state.id)`, resets try count to 1, focuses the input.
3. On submit, engine calls `matchAnswer(text, state)` and applies the scoring table below.
4. When a state resolves, the engine records `{ state, points, triesUsed, finalOutcome }` and advances.
5. After the 50th state, the engine builds an attempt record, `History.save()`s it, and `ResultsView.render()`s.

## Scoring rules

Each state is worth 2 points. Maximum score is 100.

| Try 1 | Try 2 | Points | Feedback |
| --- | --- | --- | --- |
| Exact | — | **2** | "Correct!" |
| Misspelled | Exact | **1** | "Right state — check the spelling", then "+1" |
| Misspelled | Misspelled or wrong | **1** | Reveals the correct spelling |
| Wrong or blank | Exact | **2** | "Not quite — one more try" |
| Wrong or blank | Misspelled | **1** | Reveals the correct spelling |
| Wrong or blank | Wrong or blank | **0** | Reveals the answer |

Two derived rules:

- **One point is the floor once she has shown she knows the state.** A misspelling on try 1 can never end at 0, even if try 2 is a different state entirely.
- **An abbreviation does not consume a try.** Typing `PA` or `Penn.` replies "Write out the full state name" and re-prompts the same try. It is a wrong format, not a wrong answer.

## Answer matching

`matchAnswer(input, target)` classifies in this order:

1. **Normalize:** lowercase, trim, collapse internal whitespace, strip periods/commas/hyphens, fold accents. `"  new-MEXICO. "` → `"new mexico"`.
2. **Exact:** normalized input equals the normalized target name → `exact`. A small alias table also counts as exact where the alias is a legitimate way to write the name (for example `"washington state"` for Washington).
3. **Abbreviation:** input matches the target's 2-letter postal code or a common short form → `abbreviation`.
4. **Other-state guard:** if the input is an exact or abbreviation match for a *different* state → `wrong`, immediately. This is what makes `"Virginia"` wrong when the target is West Virginia, and `"Kansas"` wrong when the target is Arkansas.
5. **Close:** Damerau–Levenshtein distance between input and target, with a threshold scaled to target length — 1 for names up to 6 characters, 2 for 7–11, 3 for 12 or more. A second guard rejects the match if the input is at least as close to some other state's name as it is to the target.
6. Otherwise → `wrong`.

Blank input is always `wrong`.

## Screens

### Quiz screen

- Map fills the upper area. The target state is filled with the highlight color; every other state stays neutral with visible borders.
- A leader line runs from a marker dot on the highlighted state out to the map's edge, so tiny states (RI, DE, CT, NJ, MD) are unmistakable. **Every state gets this same treatment, large or small.** Only one state is lit at a time, so exactly one leader line is ever on screen — and because the treatment is uniform, the presence of a line reveals nothing about the answer. Restricting lines to small states would narrow the answer to "one of eight small eastern states" before she thinks.
- Marker dots are computed by `tools/build_map.py` as a pole of inaccessibility — the point furthest inside the state's largest polygon — so the dot lands inside Michigan's mitten, inside Florida's peninsula, and inside Maryland rather than in the ocean or a neighboring state. A small override table in the build script handles any state whose computed dot looks wrong.
- Below the map: progress (`State 7 of 50`), the answer input, and a feedback line that shows the coaching message for the current state.
- Bottom: running score, `12 / 14 points`.
- Enter submits. Focus returns to the input after every submission.

### Results screen

- Final score and percentage.
- **States to review** — every state that scored 1 or 0, with its correct spelling. This is the study takeaway.
- **Your attempts** — a table of all past attempts from localStorage: date, score out of 100, percentage.
- **Trouble spots** — states with the most missed points aggregated across all saved attempts, so repeated problem states surface.
- A "Try again" button that reshuffles and restarts.

## Storage

localStorage key `margo-states-quiz-v1`, holding a JSON object:

```json
{
  "version": 1,
  "attempts": [
    {
      "date": "2026-08-09T18:22:11.000Z",
      "score": 86,
      "results": [{ "state": "Wisconsin", "points": 1 }]
    }
  ]
}
```

Per-state results are stored on every attempt because "trouble spots" is computed from them. Reads are defensive: unparseable or wrong-version data is treated as empty history rather than crashing the results screen. Attempts are capped at the most recent 50 to keep the payload small.

## Error handling

- localStorage unavailable or full (private browsing): the quiz still runs; the results screen shows the current attempt and a quiet note that history could not be saved.
- Submitting an empty answer counts as a wrong try, matching the scoring table.
- Rapid double-submit is guarded so one Enter press resolves exactly one try.

## Testing

`matchAnswer` and the scoring table carry the real risk, so both are pure, DOM-free modules with headless unit tests.

**Test runner:** `jsc` (JavaScriptCore), which ships with macOS at
`/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc`.
It runs modern JS, provides `load()`, and exits non-zero on an uncaught throw — a real red/green cycle with no node and no install. `tests/run.sh` runs every test file.

`matchAnswer` cases must include:

- Exact matches for all 50 names, case and whitespace variations.
- Misspellings that must classify as `close`: `Massachusets`, `Conneticut`, `Pensylvania`, `Missisippi`, `Callifornia`.
- Pairs that must classify as `wrong`, never `close`: Virginia/West Virginia, Kansas/Arkansas, the Dakotas, the Carolinas, Iowa/Ohio, Missouri/Mississippi, New Hampshire/New Jersey/New Mexico/New York.
- Abbreviations: `PA`, `ca`, `N.Y.`.
- Blank and whitespace-only input.

`QuizEngine` cases must cover **every row of the scoring table** plus the two derived rules: the 1-point floor after a try-1 misspelling, and an abbreviation not consuming a try.

`storage.js` cases must cover: empty/absent storage, corrupt JSON, wrong version, the 50-attempt cap, and trouble-spot aggregation across multiple attempts.

Manual verification: all 50 states highlight correctly with a legible callout, a full 50-state run completes, history persists across a reload, and the browser never underlines or autocorrects the answer input.

## Out of scope

Anything not required for this week's test: capitals, state shapes-only mode, timers, sound, accounts, multiplayer, printing.
