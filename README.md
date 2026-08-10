# Name That State

A study tool that quizzes all 50 US states on an unlabeled map.

## Using it

Open `index.html` in any browser — double-click it, or `open index.html`.
Nothing to install, no internet needed. It works offline forever.

The map shows one state at a time, lit up with a ring and a line pointing
to it. Type the state's name and press Enter.

**Scoring — 2 points per state, 100 total:**

| First try | Second try | Points |
| --- | --- | --- |
| Correct | — | **2** |
| Misspelled | Correct spelling | **1** |
| Misspelled | Still off, or wrong | **1** |
| Wrong or blank | Correct | **2** |
| Wrong or blank | Misspelled | **1** |
| Wrong or blank | Wrong or blank | **0** |

Two rules worth knowing:

- **A misspelling is recognized, not just marked wrong.** Type "Massachusets"
  and it says *"Right state, but check the spelling"* and gives you another
  try. Once you've shown you know the state, that state is worth at least
  1 point no matter what happens next.
- **Typing an abbreviation doesn't cost a try.** "PA" — or a written short
  form like "Penn." or "Mass." — gets you *"Write out the full state name"*
  and you still have both attempts. Ambiguous ones are deliberately left
  out: "Miss." could be Mississippi or Missouri, and guessing wrong would
  be worse than not recognizing it.

The order is random every time. At the end you get your score, the states
to review with their correct spellings, your past attempts, and the states
you miss most often across all attempts. History is saved in the browser,
so it survives closing the tab. Using a different browser or profile means
a separate history.

## How it's built

Source lives in `src/`. **`index.html` is generated — edit the sources, not it.**

    python3 tools/build.py       # rebuild index.html from src/
    ./tests/run.sh               # run the unit tests
    python3 tools/build_map.py   # regenerate map geometry (rarely needed)

| File | Responsibility |
| --- | --- |
| `src/map-data.js` | Generated map geometry: 50 paths, marker points, leader lines |
| `src/matcher.js` | Decides if an answer is exact, a misspelling, an abbreviation, or wrong |
| `src/quiz.js` | Sequence, try counting, scoring. No DOM access. |
| `src/storage.js` | localStorage history and trouble-spot aggregation |
| `src/views.js` | All DOM: map rendering, highlight, results screen |
| `src/app.html`, `src/app.css` | Page shell and styles |

`matcher.js`, `quiz.js`, and `storage.js` are pure and DOM-free, which is
what makes them testable without a browser.

### Tests

There is no Node on the target machine, so the tests run under `jsc`
(JavaScriptCore), which ships with macOS at
`/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc`.
`./tests/run.sh` runs every `tests/*.test.js`.

The suite covers every row of the scoring table, both edge rules, the
storage schema and its failure modes, and — most importantly — the
cross-state guard that keeps "Virginia" from being credited as a
near-miss for West Virginia.

## Notes for whoever changes this next

- **The callout is uniform on purpose.** Every state gets the same ring and
  leader line, large or small. Showing a line only for tiny states would
  tell the child the answer is one of a handful of small eastern states
  before she thinks. Don't make it conditional.
- **The answer input must keep `spellcheck="false"`, `autocomplete="off"`,
  `autocorrect="off"`, and `autocapitalize="off"`.** Without them the browser
  underlines or autocorrects her misspellings and hands her the answer,
  which defeats the whole point of the spelling mechanic.
- **The marker is a hollow ring, not a filled dot.** A filled dot is larger
  than Rhode Island and covers the state she is being asked to name.
- **Don't make the map a flex child to fill space.** An SVG uses its
  intrinsic height as its flex basis, so it pushes the score below the fold
  instead of shrinking. The height cap in `app.css` is deliberate.

Map geometry comes from us-atlas `states-albers-10m.json` — public domain,
derived from US Census cartographic boundary files. It is the Albers-
*projected* variant, already in pixel space; the unprojected `states-10m.json`
is raw longitude/latitude and would render as a smear across the Pacific.
