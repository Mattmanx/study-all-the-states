# US States Map Quiz — Design

**Date:** 2026-08-09
**Purpose:** A study tool that quizzes Margo on naming all 50 US states from an unlabeled map, ahead of a social studies test this week.

## Goal

Show an unlabeled US map. Highlight one state at a time in random order. She types the state's name. Score 2 points per state, 100 total. Give a second chance on a miss, and coach spelling rather than silently failing it. Save results so she can see progress and which states keep tripping her up.

## Constraints

- **Single self-contained `index.html`.** Embedded SVG, CSS, and JS. No build step, no server, no network. Double-click to open; works offline.
- **No dependencies.** Nothing from a CDN, so the file cannot rot.
- **The browser must not leak answers.** The answer input sets `spellcheck="false"`, `autocomplete="off"`, `autocorrect="off"`, `autocapitalize="off"`. Without this the browser red-underlines her misspellings or autocorrects them, which defeats the entire spelling mechanic.
- 50 states only. No DC, no territories.

## Architecture

One HTML file, organized into independent units with narrow interfaces so each can be understood and changed alone.

| Unit | Responsibility | Interface |
| --- | --- | --- |
| `STATES` | Static data: the 50 states, each with `name`, SVG path `id`, and `callout` anchor point | Read-only array |
| `matchAnswer(input, targetState)` | Pure classification of typed text | Returns `'exact' \| 'close' \| 'abbreviation' \| 'wrong'` |
| `MapView` | Renders the map, highlights one state, draws the leader line | `highlight(stateId)`, `clear()` |
| `QuizEngine` | Sequence, try counting, scoring | `start()`, `submit(text)`, emits per-question results |
| `History` | localStorage read/write | `load()`, `save(attempt)` |
| `ResultsView` | Renders final score, review list, attempts table, trouble spots | `render(attempt, history)` |

`matchAnswer` is a pure function with no DOM or state access. It is the piece most likely to need tuning, and it is testable in isolation.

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
- A leader line runs from the highlighted state to a marker in open space outside the map, so tiny states (RI, DE, CT, NJ, MD) are unmistakable. Each state's `callout` anchor and label side are part of the static `STATES` data, not computed at runtime.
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

`matchAnswer` carries the real risk, so it gets a test table run in-page from a `?test=1` query flag, printing pass/fail to the console. Cases must include:

- Exact matches for all 50 names, case and whitespace variations.
- Misspellings that must classify as `close`: `Massachusets`, `Conneticut`, `Pensylvania`, `Missisippi`, `Callifornia`.
- Pairs that must classify as `wrong`, never `close`: Virginia/West Virginia, Kansas/Arkansas, the Dakotas, the Carolinas, Iowa/Ohio, Missouri/Mississippi, New Hampshire/New Jersey/New Mexico/New York.
- Abbreviations: `PA`, `ca`, `N.Y.`.
- Blank and whitespace-only input.

Manual verification: all 50 states highlight correctly with a legible callout, a full 50-state run completes, history persists across a reload, and the browser never underlines or autocorrects the answer input.

## Out of scope

Anything not required for this week's test: capitals, state shapes-only mode, timers, sound, accounts, multiplayer, printing.
