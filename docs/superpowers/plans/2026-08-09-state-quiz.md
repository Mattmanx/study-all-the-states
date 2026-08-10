# US States Map Quiz Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build a single self-contained `index.html` that quizzes a 4th grader on naming all 50 US states from an unlabeled map, with spelling-aware scoring and saved attempt history.

**Architecture:** Small, focused source files in `src/` — three pure DOM-free logic modules (`matcher.js`, `quiz.js`, `storage.js`) and one DOM module (`views.js`) — assembled by `python3 tools/build.py` into a committed, dependency-free `index.html`. Map geometry is generated once from public-domain TopoJSON by `tools/build_map.py`.

**Tech Stack:** Vanilla HTML/CSS/JS, no runtime dependencies. Python 3 for build scripts. `jsc` (JavaScriptCore, ships with macOS) as the headless test runner.

## Global Constraints

- **JS test runner:** `/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc`. There is **no node, no npm, no deno, no bun** in this environment. Do not write tests that require them.
- **No ES modules.** `jsc` loads plain scripts via `load()`, and the built file is inlined into `<script>` tags. Every module attaches its exports to `globalThis` (e.g. `globalThis.matchAnswer = matchAnswer;`). Never use `import`/`export`.
- **No runtime dependencies.** No CDN links, no `fetch()` at runtime, no external fonts. `index.html` must work offline from `file://`.
- **50 states only.** No DC, no territories. DC is FIPS `11` and must be filtered out.
- **The answer input must carry** `spellcheck="false" autocomplete="off" autocorrect="off" autocapitalize="off"` — otherwise the browser reveals answers.
- **Every state gets an identical marker dot + leader line.** Never make the callout conditional on state size; that leaks the answer.
- **Points:** 2 per state, 100 max. Scoring table in Task 4 is authoritative.
- Python scripts are run as `python3`, from the repo root.
- Commit after each task.

---

### Task 1: Map data generator

**Files:**
- Create: `tools/build_map.py`
- Create (generated output): `src/map-data.js`
- Create (cached download): `tools/states-albers-10m.json`

**Interfaces:**
- Consumes: nothing.
- Produces: `src/map-data.js` defining a single global:
```js
globalThis.MAP_DATA = {
  viewBox: "x y w h",          // string, computed from actual geometry bounds
  states: [
    { name: "Alabama", abbr: "AL", d: "M...Z", dot: [x, y], line: [x, y] }
  ]                             // exactly 50 entries, sorted by name
};
```
`dot` is the marker point inside the state. `line` is the outer endpoint of the leader line at the map edge.

- [ ] **Step 1: Write the generator**

Create `tools/build_map.py`:

```python
"""Generate src/map-data.js from public-domain us-atlas TopoJSON.

Source: us-atlas@3 states-albers-10m.json (public domain, US Census derived).
Already projected to Albers USA in a ~975x610 pixel space, so coordinates go
straight into SVG path data with no projection math.
"""
import json
import os
import urllib.request

URL = "https://cdn.jsdelivr.net/npm/us-atlas@3/states-albers-10m.json"
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
CACHE = os.path.join(HERE, "states-albers-10m.json")
OUT = os.path.join(ROOT, "src", "map-data.js")
DC_FIPS = "11"
ROUND = 1

ABBR = {
    "Alabama": "AL", "Alaska": "AK", "Arizona": "AZ", "Arkansas": "AR",
    "California": "CA", "Colorado": "CO", "Connecticut": "CT",
    "Delaware": "DE", "Florida": "FL", "Georgia": "GA", "Hawaii": "HI",
    "Idaho": "ID", "Illinois": "IL", "Indiana": "IN", "Iowa": "IA",
    "Kansas": "KS", "Kentucky": "KY", "Louisiana": "LA", "Maine": "ME",
    "Maryland": "MD", "Massachusetts": "MA", "Michigan": "MI",
    "Minnesota": "MN", "Mississippi": "MS", "Missouri": "MO",
    "Montana": "MT", "Nebraska": "NE", "Nevada": "NV",
    "New Hampshire": "NH", "New Jersey": "NJ", "New Mexico": "NM",
    "New York": "NY", "North Carolina": "NC", "North Dakota": "ND",
    "Ohio": "OH", "Oklahoma": "OK", "Oregon": "OR", "Pennsylvania": "PA",
    "Rhode Island": "RI", "South Carolina": "SC", "South Dakota": "SD",
    "Tennessee": "TN", "Texas": "TX", "Utah": "UT", "Vermont": "VT",
    "Virginia": "VA", "Washington": "WA", "West Virginia": "WV",
    "Wisconsin": "WI", "Wyoming": "WY",
}

# Marker-dot overrides for states where the automatic point looks wrong.
# Empty until visual review says otherwise. Values are [x, y] in map units.
DOT_OVERRIDES = {}


def fetch():
    if not os.path.exists(CACHE):
        urllib.request.urlretrieve(URL, CACHE)
    with open(CACHE) as fh:
        return json.load(fh)


def decode_arcs(topo):
    sx, sy = topo["transform"]["scale"]
    tx, ty = topo["transform"]["translate"]
    out = []
    for arc in topo["arcs"]:
        x = y = 0
        pts = []
        for dx, dy in arc:
            x += dx
            y += dy
            pts.append((x * sx + tx, y * sy + ty))
        out.append(pts)
    return out


def ring_points(arcs, ids):
    pts = []
    for i in ids:
        seg = arcs[~i][::-1] if i < 0 else arcs[i]
        pts.extend(seg[1:] if pts else seg)
    return pts


def polygons(geom):
    return [geom["arcs"]] if geom["type"] == "Polygon" else geom["arcs"]


def path_d(arcs, geom):
    parts = []
    for poly in polygons(geom):
        for ring in poly:
            pts = ring_points(arcs, ring)
            body = "L".join(
                "%g,%g" % (round(x, ROUND), round(y, ROUND)) for x, y in pts)
            parts.append("M" + body + "Z")
    return "".join(parts)


def ring_area(pts):
    a = 0.0
    for i in range(len(pts)):
        x1, y1 = pts[i]
        x2, y2 = pts[(i + 1) % len(pts)]
        a += x1 * y2 - x2 * y1
    return abs(a) / 2.0


def point_in_ring(x, y, ring):
    inside = False
    n = len(ring)
    for i in range(n):
        x1, y1 = ring[i]
        x2, y2 = ring[(i + 1) % n]
        if (y1 > y) != (y2 > y):
            xin = (x2 - x1) * (y - y1) / (y2 - y1) + x1
            if x < xin:
                inside = not inside
    return inside


def dist_to_edges(x, y, ring):
    best = float("inf")
    n = len(ring)
    for i in range(n):
        x1, y1 = ring[i]
        x2, y2 = ring[(i + 1) % n]
        dx, dy = x2 - x1, y2 - y1
        seg = dx * dx + dy * dy
        t = 0.0 if seg == 0 else max(0.0, min(1.0, ((x - x1) * dx + (y - y1) * dy) / seg))
        px, py = x1 + t * dx, y1 + t * dy
        best = min(best, ((x - px) ** 2 + (y - py) ** 2) ** 0.5)
    return best


def pole_of_inaccessibility(ring):
    """Point furthest inside the ring, by coarse-to-fine grid search."""
    xs = [p[0] for p in ring]
    ys = [p[1] for p in ring]
    x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
    best, best_d = ((x0 + x1) / 2, (y0 + y1) / 2), -1.0
    for _ in range(4):
        step_x = (x1 - x0) / 16.0
        step_y = (y1 - y0) / 16.0
        for i in range(17):
            for j in range(17):
                x, y = x0 + i * step_x, y0 + j * step_y
                if not point_in_ring(x, y, ring):
                    continue
                d = dist_to_edges(x, y, ring)
                if d > best_d:
                    best, best_d = (x, y), d
        # zoom in around the current best
        x0, x1 = best[0] - step_x, best[0] + step_x
        y0, y1 = best[1] - step_y, best[1] + step_y
    return best, best_d


def main():
    topo = fetch()
    arcs = decode_arcs(topo)
    geoms = [g for g in topo["objects"]["states"]["geometries"]
             if g["id"] != DC_FIPS]
    assert len(geoms) == 50, "expected 50 states, got %d" % len(geoms)

    all_x, all_y = [], []
    rows = []
    for g in geoms:
        name = g["properties"]["name"]
        assert name in ABBR, "unknown state name: %s" % name
        rings = [ring_points(arcs, r) for poly in polygons(g) for r in poly]
        for r in rings:
            all_x.extend(p[0] for p in r)
            all_y.extend(p[1] for p in r)
        biggest = max(rings, key=ring_area)
        dot, _ = pole_of_inaccessibility(biggest)
        dot = DOT_OVERRIDES.get(name, [round(dot[0], 1), round(dot[1], 1)])
        # The dot must land inside the state, not in a lake, the ocean, or a
        # neighbor. This is what catches Michigan, Florida, Maryland, Hawaii.
        assert any(point_in_ring(dot[0], dot[1], r) for r in rings), \
            "marker dot fell outside %s -- add it to DOT_OVERRIDES" % name
        rows.append({
            "name": name, "abbr": ABBR[name], "d": path_d(arcs, g),
            "dot": list(dot),
        })

    pad = 12
    minx, maxx = min(all_x) - pad, max(all_x) + pad
    miny, maxy = min(all_y) - pad, max(all_y) + pad
    mid = (minx + maxx) / 2

    for row in rows:
        # Leader line runs horizontally to whichever side is nearer. Identical
        # treatment for every state -- never conditional on size, which would
        # leak that the answer is a small state.
        edge = minx if row["dot"][0] < mid else maxx
        row["line"] = [round(edge, 1), row["dot"][1]]

    rows.sort(key=lambda r: r["name"])
    data = {
        "viewBox": "%g %g %g %g" % (round(minx, 1), round(miny, 1),
                                    round(maxx - minx, 1), round(maxy - miny, 1)),
        "states": rows,
    }
    with open(OUT, "w") as fh:
        fh.write("// GENERATED by tools/build_map.py -- do not edit by hand.\n")
        fh.write("// Geometry: us-atlas@3 states-albers-10m (public domain).\n")
        fh.write("globalThis.MAP_DATA = ")
        json.dump(data, fh, separators=(",", ":"))
        fh.write(";\n")
    print("wrote %s (%.1f KB, %d states)"
          % (OUT, os.path.getsize(OUT) / 1024.0, len(rows)))


if __name__ == "__main__":
    main()
```

- [ ] **Step 2: Run it**

```bash
mkdir -p src && python3 tools/build_map.py
```

Expected: `wrote .../src/map-data.js (~105 KB, 50 states)`. If the assert on state count fires, the wrong source file was downloaded — confirm the URL says `states-albers-10m.json`, not `states-10m.json`.

- [ ] **Step 3: Verify the output structurally**

```bash
/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc \
  -e 'load("src/map-data.js");
      var s = MAP_DATA.states;
      if (s.length !== 50) throw new Error("count " + s.length);
      if (s.some(function(x){ return !x.d || !x.name || !x.abbr; })) throw new Error("missing field");
      if (s.some(function(x){ return x.dot.length !== 2 || x.line.length !== 2; })) throw new Error("bad point");
      if (new Set(s.map(function(x){return x.abbr;})).size !== 50) throw new Error("dup abbr");
      print("OK " + s.length + " states, viewBox " + MAP_DATA.viewBox);'
```

Expected: `OK 50 states, viewBox ...`

- [ ] **Step 4: Confirm every marker dot landed inside its state**

The `assert` in Step 1's main loop already enforces this, so a clean run in Step 2 means every dot is inside its own polygon. Confirm no assertion fired.

If one does fire — most likely Michigan, Hawaii, or Maryland — read the reported state, pick a point visibly inside it in map coordinates, add it to `DOT_OVERRIDES` (e.g. `"Michigan": [610, 220]`), and re-run. Do not weaken the assertion.

- [ ] **Step 5: Commit**

```bash
git add tools/build_map.py tools/states-albers-10m.json src/map-data.js
git commit -m "feat: generate US states map geometry from us-atlas TopoJSON"
```

---

### Task 2: Answer matcher

**Files:**
- Create: `src/matcher.js`
- Create: `tests/matcher.test.js`
- Create: `tests/helpers.js`
- Create: `tests/run.sh`

**Interfaces:**
- Consumes: nothing. Fully independent of Task 1 — do not load `map-data.js`.
- Produces:
```js
globalThis.normalizeAnswer = function (text) {}        // -> String
globalThis.matchAnswer = function (input, targetName) {}
// -> 'exact' | 'close' | 'abbreviation' | 'wrong'
globalThis.STATE_NAMES = [ /* 50 canonical names, for the other-state guard */ ];
```

- [ ] **Step 1: Write the test harness**

Create `tests/helpers.js`:

```js
globalThis.__results = { pass: 0, fail: 0 };

globalThis.check = function (label, actual, expected) {
  if (actual === expected) {
    __results.pass += 1;
  } else {
    __results.fail += 1;
    print("FAIL  " + label + "\n      expected " + expected + ", got " + actual);
  }
};

globalThis.done = function (suite) {
  print(suite + ": " + __results.pass + " passed, " + __results.fail + " failed");
  if (__results.fail > 0) throw new Error(suite + " had failures");
};
```

Create `tests/run.sh`:

```bash
#!/bin/sh
# Runs every *.test.js under tests/ with JavaScriptCore.
set -e
JSC=/System/Library/Frameworks/JavaScriptCore.framework/Versions/A/Helpers/jsc
cd "$(dirname "$0")/.."
status=0
for t in tests/*.test.js; do
  echo "--- $t"
  "$JSC" "$t" || status=1
done
exit $status
```

Then `chmod +x tests/run.sh`.

- [ ] **Step 2: Write the failing test**

Create `tests/matcher.test.js`:

```js
load('tests/helpers.js');
load('src/matcher.js');

// --- normalization
check('trim/case', normalizeAnswer('  OHIO '), 'ohio');
check('punctuation', normalizeAnswer('new-mexico.'), 'new mexico');
check('collapse spaces', normalizeAnswer('new    york'), 'new york');

// --- exact
check('exact', matchAnswer('Ohio', 'Ohio'), 'exact');
check('exact lower', matchAnswer('rhode island', 'Rhode Island'), 'exact');
check('exact messy', matchAnswer('  West   Virginia ', 'West Virginia'), 'exact');
check('alias', matchAnswer('Washington State', 'Washington'), 'exact');

// --- abbreviation (must not be scored wrong; it re-prompts)
check('abbr upper', matchAnswer('PA', 'Pennsylvania'), 'abbreviation');
check('abbr lower', matchAnswer('ca', 'California'), 'abbreviation');
check('abbr dotted', matchAnswer('N.Y.', 'New York'), 'abbreviation');

// --- close (real misspellings a 4th grader makes)
check('massachusetts', matchAnswer('Massachusets', 'Massachusetts'), 'close');
check('connecticut', matchAnswer('Conneticut', 'Connecticut'), 'close');
check('pennsylvania', matchAnswer('Pensylvania', 'Pennsylvania'), 'close');
check('mississippi', matchAnswer('Missisippi', 'Mississippi'), 'close');
check('california', matchAnswer('Callifornia', 'California'), 'close');
check('transposition', matchAnswer('Nebarska', 'Nebraska'), 'close');

// --- the other-state guard: these must NEVER be 'close'
check('VA not WV', matchAnswer('Virginia', 'West Virginia'), 'wrong');
check('WV not VA', matchAnswer('West Virginia', 'Virginia'), 'wrong');
check('ND not SD', matchAnswer('North Dakota', 'South Dakota'), 'wrong');
check('NC not SC', matchAnswer('North Carolina', 'South Carolina'), 'wrong');
check('Kansas not Arkansas', matchAnswer('Kansas', 'Arkansas'), 'wrong');
check('Iowa not Ohio', matchAnswer('Iowa', 'Ohio'), 'wrong');
check('Missouri not Mississippi', matchAnswer('Missouri', 'Mississippi'), 'wrong');
check('NH not NJ', matchAnswer('New Hampshire', 'New Jersey'), 'wrong');
check('NM not NY', matchAnswer('New Mexico', 'New York'), 'wrong');
check('Minnesota not Michigan', matchAnswer('Minnesota', 'Michigan'), 'wrong');

// --- plainly wrong
check('blank', matchAnswer('', 'Ohio'), 'wrong');
check('spaces only', matchAnswer('   ', 'Ohio'), 'wrong');
check('gibberish', matchAnswer('zzzzz', 'Ohio'), 'wrong');
check('not a state', matchAnswer('Toronto', 'Ohio'), 'wrong');

// --- every canonical name matches itself exactly
for (var i = 0; i < STATE_NAMES.length; i++) {
  check('self ' + STATE_NAMES[i],
        matchAnswer(STATE_NAMES[i], STATE_NAMES[i]), 'exact');
}

// --- no name is 'close' to any OTHER name
for (var a = 0; a < STATE_NAMES.length; a++) {
  for (var b = 0; b < STATE_NAMES.length; b++) {
    if (a === b) continue;
    var got = matchAnswer(STATE_NAMES[a], STATE_NAMES[b]);
    if (got !== 'wrong') {
      check('cross ' + STATE_NAMES[a] + ' vs ' + STATE_NAMES[b], got, 'wrong');
    }
  }
}

done('matcher');
```

- [ ] **Step 3: Run it to confirm it fails**

```bash
./tests/run.sh
```

Expected: FAIL — `Exception: ReferenceError: Can't find variable: normalizeAnswer` (the file `src/matcher.js` does not exist yet).

- [ ] **Step 4: Implement the matcher**

Create `src/matcher.js`:

```js
// Pure answer classification. No DOM, no state.
(function () {
  var STATE_NAMES = [
    'Alabama', 'Alaska', 'Arizona', 'Arkansas', 'California', 'Colorado',
    'Connecticut', 'Delaware', 'Florida', 'Georgia', 'Hawaii', 'Idaho',
    'Illinois', 'Indiana', 'Iowa', 'Kansas', 'Kentucky', 'Louisiana',
    'Maine', 'Maryland', 'Massachusetts', 'Michigan', 'Minnesota',
    'Mississippi', 'Missouri', 'Montana', 'Nebraska', 'Nevada',
    'New Hampshire', 'New Jersey', 'New Mexico', 'New York',
    'North Carolina', 'North Dakota', 'Ohio', 'Oklahoma', 'Oregon',
    'Pennsylvania', 'Rhode Island', 'South Carolina', 'South Dakota',
    'Tennessee', 'Texas', 'Utah', 'Vermont', 'Virginia', 'Washington',
    'West Virginia', 'Wisconsin', 'Wyoming'
  ];

  var ABBR = {
    AL: 'Alabama', AK: 'Alaska', AZ: 'Arizona', AR: 'Arkansas',
    CA: 'California', CO: 'Colorado', CT: 'Connecticut', DE: 'Delaware',
    FL: 'Florida', GA: 'Georgia', HI: 'Hawaii', ID: 'Idaho', IL: 'Illinois',
    IN: 'Indiana', IA: 'Iowa', KS: 'Kansas', KY: 'Kentucky', LA: 'Louisiana',
    ME: 'Maine', MD: 'Maryland', MA: 'Massachusetts', MI: 'Michigan',
    MN: 'Minnesota', MS: 'Mississippi', MO: 'Missouri', MT: 'Montana',
    NE: 'Nebraska', NV: 'Nevada', NH: 'New Hampshire', NJ: 'New Jersey',
    NM: 'New Mexico', NY: 'New York', NC: 'North Carolina',
    ND: 'North Dakota', OH: 'Ohio', OK: 'Oklahoma', OR: 'Oregon',
    PA: 'Pennsylvania', RI: 'Rhode Island', SC: 'South Carolina',
    SD: 'South Dakota', TN: 'Tennessee', TX: 'Texas', UT: 'Utah',
    VT: 'Vermont', VA: 'Virginia', WA: 'Washington', WV: 'West Virginia',
    WI: 'Wisconsin', WY: 'Wyoming'
  };

  // Legitimate alternate spellings that count as fully correct.
  var ALIASES = {
    'washington state': 'Washington',
    'n carolina': 'North Carolina',
    's carolina': 'South Carolina',
    'n dakota': 'North Dakota',
    's dakota': 'South Dakota',
    'w virginia': 'West Virginia'
  };

  function normalizeAnswer(text) {
    // State names are pure ASCII, so folding to [a-z ] handles accents,
    // punctuation, and stray digits in one pass.
    return String(text == null ? '' : text)
      .normalize('NFD')
      .toLowerCase()
      .replace(/[^a-z]+/g, ' ')
      .trim();
  }

  // Damerau-Levenshtein (optimal string alignment).
  function editDistance(a, b) {
    var m = a.length, n = b.length;
    if (m === 0) return n;
    if (n === 0) return m;
    var d = [];
    for (var i = 0; i <= m; i++) { d[i] = [i]; }
    for (var j = 0; j <= n; j++) { d[0][j] = j; }
    for (i = 1; i <= m; i++) {
      for (j = 1; j <= n; j++) {
        var cost = a.charAt(i - 1) === b.charAt(j - 1) ? 0 : 1;
        d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1,
                           d[i - 1][j - 1] + cost);
        if (i > 1 && j > 1 &&
            a.charAt(i - 1) === b.charAt(j - 2) &&
            a.charAt(i - 2) === b.charAt(j - 1)) {
          d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
        }
      }
    }
    return d[m][n];
  }

  function threshold(name) {
    var len = name.length;
    if (len <= 6) return 1;
    if (len <= 11) return 2;
    return 3;
  }

  function canonicalFor(norm) {
    for (var i = 0; i < STATE_NAMES.length; i++) {
      if (normalizeAnswer(STATE_NAMES[i]) === norm) return STATE_NAMES[i];
    }
    if (Object.prototype.hasOwnProperty.call(ALIASES, norm)) {
      return ALIASES[norm];
    }
    return null;
  }

  function abbrevFor(norm) {
    var key = norm.replace(/\s+/g, '').toUpperCase();
    return Object.prototype.hasOwnProperty.call(ABBR, key) ? ABBR[key] : null;
  }

  function matchAnswer(input, targetName) {
    var norm = normalizeAnswer(input);
    if (norm === '') return 'wrong';

    // 1. Exact (including legitimate aliases).
    var canonical = canonicalFor(norm);
    if (canonical !== null) {
      return canonical === targetName ? 'exact' : 'wrong';
    }

    // 2. Abbreviation -- only for the target; another state's code is wrong.
    var abbrState = abbrevFor(norm);
    if (abbrState !== null) {
      return abbrState === targetName ? 'abbreviation' : 'wrong';
    }

    // 3. Fuzzy, with a guard against other states.
    var target = normalizeAnswer(targetName);
    var dist = editDistance(norm, target);
    if (dist > threshold(target)) return 'wrong';
    for (var i = 0; i < STATE_NAMES.length; i++) {
      if (STATE_NAMES[i] === targetName) continue;
      if (editDistance(norm, normalizeAnswer(STATE_NAMES[i])) <= dist) {
        return 'wrong';   // at least as close to a different state
      }
    }
    return 'close';
  }

  globalThis.STATE_NAMES = STATE_NAMES;
  globalThis.normalizeAnswer = normalizeAnswer;
  globalThis.matchAnswer = matchAnswer;
})();
```

- [ ] **Step 5: Run the tests until green**

```bash
./tests/run.sh
```

Expected: `matcher: N passed, 0 failed`.

If a real-misspelling case fails as `wrong`, the guard is too strict for that pair — report which case rather than widening the threshold blindly, because widening it breaks the cross-state checks.

- [ ] **Step 6: Commit**

```bash
git add src/matcher.js tests/
git commit -m "feat: add spelling-aware answer matcher with tests"
```

---

### Task 3: History storage

**Files:**
- Create: `src/storage.js`
- Create: `tests/storage.test.js`

**Interfaces:**
- Consumes: nothing. Independent of Tasks 1 and 2.
- Produces:
```js
globalThis.STORAGE_KEY = 'margo-states-quiz-v1';
globalThis.parseHistory = function (raw) {}      // String|null -> Array of attempts
globalThis.appendAttempt = function (history, attempt) {}  // -> new Array, capped at 50
globalThis.troubleSpots = function (history, limit) {}
// -> [{ name, missed, attempts }] sorted by points missed, descending
globalThis.loadHistory = function () {}          // reads localStorage, never throws
globalThis.saveAttempt = function (attempt) {}   // -> true on success, false if unavailable
```
An attempt is `{ date: ISOString, score: Number, results: [{ state, points }] }`.

- [ ] **Step 1: Write the failing test**

Create `tests/storage.test.js`:

```js
load('tests/helpers.js');
load('src/storage.js');

function attempt(date, score, results) {
  return { date: date, score: score, results: results || [] };
}

// --- parseHistory is defensive: bad input yields empty history, never throws
check('null', parseHistory(null).length, 0);
check('empty string', parseHistory('').length, 0);
check('corrupt json', parseHistory('{not json').length, 0);
check('wrong shape', parseHistory('[1,2,3]').length, 0);
check('wrong version',
      parseHistory('{"version":99,"attempts":[{"date":"x","score":1}]}').length, 0);
check('good', parseHistory(
  '{"version":1,"attempts":[{"date":"x","score":50,"results":[]}]}').length, 1);

// --- appendAttempt caps at 50, keeping the most recent
var h = [];
for (var i = 0; i < 60; i++) { h = appendAttempt(h, attempt('d' + i, i)); }
check('capped', h.length, 50);
check('kept newest', h[h.length - 1].date, 'd59');
check('dropped oldest', h[0].date, 'd10');
check('does not mutate input', appendAttempt([], attempt('a', 1)).length, 1);

// --- troubleSpots aggregates missed points across attempts
var hist = [
  attempt('a', 96, [{ state: 'Iowa', points: 0 }, { state: 'Ohio', points: 1 }]),
  attempt('b', 98, [{ state: 'Iowa', points: 1 }, { state: 'Ohio', points: 2 }])
];
var spots = troubleSpots(hist, 5);
check('iowa first', spots[0].name, 'Iowa');
check('iowa missed 3', spots[0].missed, 3);   // (2-0) + (2-1)
check('ohio missed 1', spots[1].missed, 1);
check('iowa seen twice', spots[0].attempts, 2);
check('perfect states excluded',
      troubleSpots([attempt('a', 100, [{ state: 'Ohio', points: 2 }])], 5).length, 0);
check('limit respected', troubleSpots(hist, 1).length, 1);
check('empty history', troubleSpots([], 5).length, 0);

done('storage');
```

- [ ] **Step 2: Run it to confirm it fails**

```bash
./tests/run.sh
```

Expected: FAIL — `Can't find variable: parseHistory`.

- [ ] **Step 3: Implement storage**

Create `src/storage.js`:

```js
// History persistence. Pure helpers are separated from localStorage access
// so they can be tested headlessly.
(function () {
  var STORAGE_KEY = 'margo-states-quiz-v1';
  var VERSION = 1;
  var MAX_ATTEMPTS = 50;
  var POINTS_PER_STATE = 2;

  function parseHistory(raw) {
    if (!raw) return [];
    var data;
    try { data = JSON.parse(raw); } catch (e) { return []; }
    if (!data || typeof data !== 'object') return [];
    if (data.version !== VERSION) return [];
    if (!Array.isArray(data.attempts)) return [];
    return data.attempts.filter(function (a) {
      return a && typeof a.score === 'number' && Array.isArray(a.results);
    });
  }

  function appendAttempt(history, attempt) {
    return history.concat([attempt]).slice(-MAX_ATTEMPTS);
  }

  function troubleSpots(history, limit) {
    var totals = {};
    history.forEach(function (a) {
      a.results.forEach(function (r) {
        if (!totals[r.state]) totals[r.state] = { name: r.state, missed: 0, attempts: 0 };
        totals[r.state].missed += POINTS_PER_STATE - r.points;
        totals[r.state].attempts += 1;
      });
    });
    return Object.keys(totals)
      .map(function (k) { return totals[k]; })
      .filter(function (t) { return t.missed > 0; })
      .sort(function (x, y) {
        return y.missed - x.missed || x.name.localeCompare(y.name);
      })
      .slice(0, limit);
  }

  function loadHistory() {
    try {
      return parseHistory(globalThis.localStorage.getItem(STORAGE_KEY));
    } catch (e) {
      return [];
    }
  }

  function saveAttempt(attempt) {
    try {
      var next = appendAttempt(loadHistory(), attempt);
      globalThis.localStorage.setItem(
        STORAGE_KEY, JSON.stringify({ version: VERSION, attempts: next }));
      return true;
    } catch (e) {
      return false;   // private browsing, quota, or no localStorage at all
    }
  }

  globalThis.STORAGE_KEY = STORAGE_KEY;
  globalThis.parseHistory = parseHistory;
  globalThis.appendAttempt = appendAttempt;
  globalThis.troubleSpots = troubleSpots;
  globalThis.loadHistory = loadHistory;
  globalThis.saveAttempt = saveAttempt;
})();
```

- [ ] **Step 4: Run tests until green**

```bash
./tests/run.sh
```

Expected: `storage: N passed, 0 failed` and matcher still passing.

- [ ] **Step 5: Commit**

```bash
git add src/storage.js tests/storage.test.js
git commit -m "feat: add attempt history storage with trouble-spot aggregation"
```

---

### Task 4: Quiz engine

**Files:**
- Create: `src/quiz.js`
- Create: `tests/quiz.test.js`

**Interfaces:**
- Consumes: `matchAnswer(input, targetName)` from Task 2.
- Produces:
```js
globalThis.createQuiz = function (stateNames, options) {}
// options: { shuffle: Function|undefined } -- inject to make order deterministic in tests
// returns an engine object:
//   engine.current()   -> String state name, or null when finished
//   engine.index()     -> Number, 0-based position in the sequence
//   engine.total()     -> Number of states
//   engine.score()     -> Number, points so far
//   engine.results()   -> Array of { state, points }
//   engine.isDone()    -> Boolean
//   engine.submit(text) -> outcome object (below)
```
`submit` returns:
```js
{
  status: 'correct' | 'retry' | 'spelling-retry' | 'partial' | 'missed' | 'reprompt',
  points: Number,        // points awarded; 0 when the state is not yet resolved
  resolved: Boolean,     // true when the engine has advanced past this state
  answer: String,        // canonical name, present when resolved or coaching spelling
  message: String        // user-facing feedback text
}
```

Status meanings: `correct` (resolved, 2), `partial` (resolved, 1), `missed` (resolved, 0), `retry` (wrong, try again), `spelling-retry` (right state, wrong spelling, try again), `reprompt` (abbreviation — try not consumed).

- [ ] **Step 1: Write the failing test**

Create `tests/quiz.test.js`. This covers **every row of the scoring table**:

```js
load('tests/helpers.js');
load('src/matcher.js');
load('src/quiz.js');

// Deterministic order: no shuffle.
function quizOf(names) {
  return createQuiz(names, { shuffle: function (a) { return a.slice(); } });
}

// --- Row 1: exact on try 1 -> 2 points
var q = quizOf(['Ohio']);
check('starts at Ohio', q.current(), 'Ohio');
var r = q.submit('Ohio');
check('r1 status', r.status, 'correct');
check('r1 points', r.points, 2);
check('r1 resolved', r.resolved, true);
check('r1 score', q.score(), 2);
check('r1 done', q.isDone(), true);
check('r1 current null', q.current(), null);

// --- Row 2: misspelled then exact -> 1 point
q = quizOf(['Massachusetts']);
r = q.submit('Massachusets');
check('r2 coach', r.status, 'spelling-retry');
check('r2 not resolved', r.resolved, false);
check('r2 shows spelling', r.answer, 'Massachusetts');
r = q.submit('Massachusetts');
check('r2 partial', r.status, 'partial');
check('r2 points', r.points, 1);
check('r2 score', q.score(), 1);

// --- Row 3a: misspelled then misspelled -> 1 point
q = quizOf(['Massachusetts']);
q.submit('Massachusets');
r = q.submit('Massachusetes');
check('r3a partial', r.status, 'partial');
check('r3a points', r.points, 1);

// --- Row 3b: misspelled then a WRONG state -> still 1 (the floor rule)
q = quizOf(['Massachusetts']);
q.submit('Massachusets');
r = q.submit('Texas');
check('r3b floor', r.status, 'partial');
check('r3b points', r.points, 1);
check('r3b answer', r.answer, 'Massachusetts');

// --- Row 4: wrong then exact -> 2 points
q = quizOf(['Wisconsin']);
r = q.submit('Michigan');
check('r4 retry', r.status, 'retry');
check('r4 no reveal', r.answer, undefined);
check('r4 not resolved', r.resolved, false);
r = q.submit('Wisconsin');
check('r4 correct', r.status, 'correct');
check('r4 points', r.points, 2);

// --- Row 5: wrong then misspelled -> 1 point
q = quizOf(['Wisconsin']);
q.submit('Michigan');
r = q.submit('Wisconson');
check('r5 partial', r.status, 'partial');
check('r5 points', r.points, 1);
check('r5 answer', r.answer, 'Wisconsin');

// --- Row 6: wrong twice -> 0 points
q = quizOf(['Wisconsin']);
q.submit('Michigan');
r = q.submit('Ohio');
check('r6 missed', r.status, 'missed');
check('r6 points', r.points, 0);
check('r6 answer', r.answer, 'Wisconsin');
check('r6 score', q.score(), 0);

// --- blank counts as a wrong try
q = quizOf(['Ohio']);
check('blank try1', q.submit('').status, 'retry');
check('blank try2', q.submit('').status, 'missed');

// --- abbreviations never consume a try
q = quizOf(['Pennsylvania']);
r = q.submit('PA');
check('abbr reprompt', r.status, 'reprompt');
check('abbr unresolved', r.resolved, false);
r = q.submit('PA');
check('abbr again', r.status, 'reprompt');
r = q.submit('Pennsylvania');
check('abbr then exact still 2', r.points, 2);

// --- abbreviation after a wrong try leaves the retry intact
q = quizOf(['Pennsylvania']);
q.submit('Ohio');
check('abbr after wrong', q.submit('PA').status, 'reprompt');
check('still on try 2', q.submit('Pennsylvania').points, 2);

// --- sequencing and totals
q = quizOf(['Ohio', 'Iowa', 'Texas']);
check('total', q.total(), 3);
check('index 0', q.index(), 0);
q.submit('Ohio');
check('index 1', q.index(), 1);
check('current Iowa', q.current(), 'Iowa');
q.submit('Iowa');
q.submit('Texas');
check('done', q.isDone(), true);
check('perfect', q.score(), 6);
check('results length', q.results().length, 3);
check('results shape', q.results()[0].state, 'Ohio');
check('results points', q.results()[0].points, 2);

// --- submitting after completion is a no-op, not a crash
check('post-done safe', q.submit('Ohio').resolved, false);

// --- default shuffle keeps all states exactly once
var all = createQuiz(STATE_NAMES.slice(), {});
check('shuffled total', all.total(), 50);
var seen = {}, n = 0;
while (!all.isDone()) { seen[all.current()] = true; n += 1; all.submit('zzzz'); all.submit('zzzz'); }
check('visited all 50', n, 50);
check('unique 50', Object.keys(seen).length, 50);

done('quiz');
```

- [ ] **Step 2: Run it to confirm it fails**

```bash
./tests/run.sh
```

Expected: FAIL — `Can't find variable: createQuiz`.

- [ ] **Step 3: Implement the engine**

Create `src/quiz.js`:

```js
// Quiz sequencing and scoring. No DOM access -- fully unit testable.
(function () {
  function fisherYates(items) {
    var a = items.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }

  function createQuiz(stateNames, options) {
    var opts = options || {};
    var shuffle = opts.shuffle || fisherYates;
    var order = shuffle(stateNames);
    var pos = 0;
    var tries = 0;          // wrong/misspelled attempts used on the current state
    var knewState = false;  // misspelled the target at least once -> 1-point floor
    var score = 0;
    var results = [];

    function current() { return pos < order.length ? order[pos] : null; }

    function resolve(points, status, answer, message) {
      score += points;
      results.push({ state: order[pos], points: points });
      pos += 1;
      tries = 0;
      knewState = false;
      return { status: status, points: points, resolved: true,
               answer: answer, message: message };
    }

    function submit(text) {
      var target = current();
      if (target === null) {
        return { status: 'retry', points: 0, resolved: false, message: '' };
      }

      var kind = matchAnswer(text, target);

      if (kind === 'abbreviation') {
        return { status: 'reprompt', points: 0, resolved: false,
                 message: 'Write out the full state name.' };
      }

      if (kind === 'exact') {
        // 1 point if she had already shown she knew it but misspelled it.
        return knewState
          ? resolve(1, 'partial', target, 'Right! It is spelled ' + target + '. +1')
          : resolve(2, 'correct', target, 'Correct! +2');
      }

      if (kind === 'close') {
        if (tries === 0) {
          tries = 1;
          knewState = true;
          return { status: 'spelling-retry', points: 0, resolved: false,
                   answer: target,
                   message: 'Right state, but check the spelling. Try again.' };
        }
        return resolve(1, 'partial', target,
                       'Close! It is spelled ' + target + '. +1');
      }

      // kind === 'wrong'
      if (tries === 0) {
        tries = 1;
        return { status: 'retry', points: 0, resolved: false,
                 message: 'Not quite — one more try.' };
      }
      return knewState
        ? resolve(1, 'partial', target, 'It is spelled ' + target + '. +1')
        : resolve(0, 'missed', target, 'This one is ' + target + '.');
    }

    return {
      current: current,
      index: function () { return pos; },
      total: function () { return order.length; },
      score: function () { return score; },
      results: function () { return results.slice(); },
      isDone: function () { return pos >= order.length; },
      submit: submit
    };
  }

  globalThis.createQuiz = createQuiz;
})();
```

- [ ] **Step 4: Run tests until green**

```bash
./tests/run.sh
```

Expected: `quiz: N passed, 0 failed`, and matcher and storage still passing.

- [ ] **Step 5: Commit**

```bash
git add src/quiz.js tests/quiz.test.js
git commit -m "feat: add quiz engine implementing the scoring table"
```

---

### Task 5: Page shell, styles, and build script

**Files:**
- Create: `src/app.html`
- Create: `src/app.css`
- Create: `tools/build.py`
- Create (generated): `index.html`

**Interfaces:**
- Consumes: `src/map-data.js`, `src/matcher.js`, `src/storage.js`, `src/quiz.js` (all must exist).
- Produces: the element ids `views.js` binds to in Task 6 — `#map`, `#progress`, `#answer`, `#feedback`, `#score`, `#quiz-screen`, `#results-screen`, `#final-score`, `#review-list`, `#history-table`, `#trouble-list`, `#restart`.

- [ ] **Step 1: Write the page shell**

Create `src/app.html`. `{{CSS}}` and `{{JS}}` are replaced by the build script.

```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Name That State</title>
<style>{{CSS}}</style>
</head>
<body>
<main id="quiz-screen">
  <svg id="map" role="img" aria-label="Map of the United States"></svg>
  <p id="progress"></p>
  <form id="answer-form" autocomplete="off">
    <input id="answer" type="text" placeholder="Type the state name"
           spellcheck="false" autocomplete="off" autocorrect="off"
           autocapitalize="off" aria-label="State name">
    <button type="submit">Enter</button>
  </form>
  <p id="feedback" aria-live="polite"></p>
  <p id="score"></p>
</main>

<main id="results-screen" hidden>
  <h1>All done!</h1>
  <p id="final-score"></p>
  <section>
    <h2>States to review</h2>
    <ul id="review-list"></ul>
  </section>
  <section>
    <h2>Trouble spots</h2>
    <ul id="trouble-list"></ul>
  </section>
  <section>
    <h2>Your attempts</h2>
    <table id="history-table"></table>
  </section>
  <button id="restart" type="button">Try again</button>
</main>

<script>{{JS}}</script>
</body>
</html>
```

- [ ] **Step 2: Write the stylesheet**

Create `src/app.css`. Keep it simple and legible; the map must stay visible while typing.

```css
:root {
  --ink: #1c2536;
  --muted: #64748b;
  --line: #cbd5e1;
  --land: #e8edf4;
  --lit: #f5a524;
  --good: #16a34a;
  --bad: #dc2626;
  --bg: #fbfcfe;
}
* { box-sizing: border-box; }
body {
  margin: 0; padding: 1rem;
  font: 16px/1.5 system-ui, -apple-system, "Segoe UI", sans-serif;
  color: var(--ink); background: var(--bg);
  max-width: 960px; margin-inline: auto;
}
#map { width: 100%; height: auto; display: block; }
#map .state { fill: var(--land); stroke: #ffffff; stroke-width: 1; }
#map .state.lit { fill: var(--lit); }
#map .leader { stroke: var(--ink); stroke-width: 2; fill: none; }
#map .dot { fill: var(--ink); }
#progress { color: var(--muted); margin: .5rem 0 .25rem; }
#answer-form { display: flex; gap: .5rem; }
#answer {
  flex: 1; padding: .6rem .75rem; font-size: 1.25rem;
  border: 2px solid var(--line); border-radius: .5rem;
}
#answer:focus { outline: none; border-color: var(--lit); }
button {
  padding: .6rem 1.1rem; font-size: 1rem; cursor: pointer;
  border: none; border-radius: .5rem; background: var(--ink); color: #fff;
}
#feedback { min-height: 1.6em; font-weight: 600; margin: .5rem 0; }
#feedback.good { color: var(--good); }
#feedback.bad { color: var(--bad); }
#feedback.hint { color: var(--muted); }
#score { font-size: 1.1rem; font-weight: 700; border-top: 1px solid var(--line); padding-top: .5rem; }
#results-screen h2 { font-size: 1.1rem; margin-bottom: .25rem; }
#review-list, #trouble-list { margin: 0; padding-left: 1.2rem; }
#history-table { border-collapse: collapse; width: 100%; }
#history-table th, #history-table td {
  text-align: left; padding: .35rem .5rem; border-bottom: 1px solid var(--line);
}
```

`app.css` is a pure stylesheet — no `<style>` tags. The build script wraps it.

- [ ] **Step 3: Write the build script**

Create `tools/build.py`:

```python
"""Inline src/* into a single self-contained index.html."""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SRC = os.path.join(ROOT, "src")

# Order matters: data and pure logic before the views that consume them.
JS_FILES = ["map-data.js", "matcher.js", "storage.js", "quiz.js", "views.js"]


def read(name):
    with open(os.path.join(SRC, name)) as fh:
        return fh.read()


def main():
    js = "\n".join(read(name) for name in JS_FILES)
    css = read("app.css")
    html = read("app.html")
    for token, value in (("{{CSS}}", css), ("{{JS}}", js)):
        assert token in html, "missing %s in app.html" % token
        html = html.replace(token, value)
    assert "{{" not in html, "unreplaced template token remains"
    out = os.path.join(ROOT, "index.html")
    with open(out, "w") as fh:
        fh.write(html)
    print("wrote %s (%.1f KB)" % (out, os.path.getsize(out) / 1024.0))


if __name__ == "__main__":
    main()
```

- [ ] **Step 4: Create a placeholder views file so the build runs**

Create `src/views.js` with just a marker line; Task 6 fills it in:

```js
// Views are implemented in Task 6.
```

- [ ] **Step 5: Run the build**

```bash
python3 tools/build.py
```

Expected: `wrote .../index.html (~115 KB)`.

- [ ] **Step 6: Commit**

```bash
git add src/app.html src/app.css src/views.js tools/build.py index.html
git commit -m "feat: add page shell, styles, and single-file build script"
```

---

### Task 6: Map and results views, wired to the engine

**Files:**
- Modify: `src/views.js` (replace the placeholder entirely)
- Modify: `index.html` (regenerated by the build script)

**Interfaces:**
- Consumes: `MAP_DATA` (Task 1), `createQuiz` (Task 4), `loadHistory` / `saveAttempt` / `troubleSpots` (Task 3).
- Produces: the running application. No exports needed beyond `globalThis.__app` for debugging.

- [ ] **Step 1: Implement the views**

Replace the contents of `src/views.js`:

```js
// All DOM access lives here. Logic lives in quiz.js / matcher.js / storage.js.
(function () {
  var SVG_NS = 'http://www.w3.org/2000/svg';

  function el(id) { return document.getElementById(id); }

  function svgEl(name, attrs) {
    var node = document.createElementNS(SVG_NS, name);
    Object.keys(attrs).forEach(function (k) {
      node.setAttribute(k, attrs[k]);
    });
    return node;
  }

  function buildMap() {
    var svg = el('map');
    svg.setAttribute('viewBox', MAP_DATA.viewBox);
    var paths = {};
    MAP_DATA.states.forEach(function (s) {
      var p = svgEl('path', { d: s.d, class: 'state' });
      svg.appendChild(p);
      paths[s.name] = s;
      s._node = p;
    });
    // Callout layer is drawn last so it sits above every state.
    var leader = svgEl('line', { class: 'leader', x1: 0, y1: 0, x2: 0, y2: 0 });
    var dot = svgEl('circle', { class: 'dot', cx: 0, cy: 0, r: 4 });
    leader.setAttribute('visibility', 'hidden');
    dot.setAttribute('visibility', 'hidden');
    svg.appendChild(leader);
    svg.appendChild(dot);

    return {
      highlight: function (name) {
        MAP_DATA.states.forEach(function (s) {
          s._node.classList.toggle('lit', s.name === name);
        });
        var s = paths[name];
        if (!s) return;
        // Identical treatment for every state -- never conditional on size.
        leader.setAttribute('x1', s.dot[0]);
        leader.setAttribute('y1', s.dot[1]);
        leader.setAttribute('x2', s.line[0]);
        leader.setAttribute('y2', s.line[1]);
        dot.setAttribute('cx', s.dot[0]);
        dot.setAttribute('cy', s.dot[1]);
        leader.setAttribute('visibility', 'visible');
        dot.setAttribute('visibility', 'visible');
      },
      clear: function () {
        MAP_DATA.states.forEach(function (s) { s._node.classList.remove('lit'); });
        leader.setAttribute('visibility', 'hidden');
        dot.setAttribute('visibility', 'hidden');
      }
    };
  }

  function setFeedback(text, tone) {
    var node = el('feedback');
    node.textContent = text;
    node.className = tone || '';
  }

  function renderResults(quiz, saved) {
    var results = quiz.results();
    var score = quiz.score();
    var max = results.length * 2;
    el('final-score').textContent =
      score + ' out of ' + max + '  (' + Math.round(score / max * 100) + '%)' +
      (saved ? '' : '  — history could not be saved in this browser');

    var review = el('review-list');
    review.textContent = '';
    results.filter(function (r) { return r.points < 2; })
      .forEach(function (r) {
        var li = document.createElement('li');
        li.textContent = r.state + '  (' + r.points + '/2)';
        review.appendChild(li);
      });
    if (!review.childNodes.length) {
      var perfect = document.createElement('li');
      perfect.textContent = 'Nothing to review — every state correct!';
      review.appendChild(perfect);
    }

    var history = loadHistory();
    var trouble = el('trouble-list');
    trouble.textContent = '';
    troubleSpots(history, 5).forEach(function (t) {
      var li = document.createElement('li');
      li.textContent = t.name + ' — ' + t.missed +
        ' point' + (t.missed === 1 ? '' : 's') + ' missed over ' +
        t.attempts + ' attempt' + (t.attempts === 1 ? '' : 's');
      trouble.appendChild(li);
    });
    if (!trouble.childNodes.length) {
      var none = document.createElement('li');
      none.textContent = 'No repeat trouble spots yet.';
      trouble.appendChild(none);
    }

    var table = el('history-table');
    table.textContent = '';
    var head = table.insertRow();
    ['Date', 'Score', 'Percent'].forEach(function (h) {
      var th = document.createElement('th');
      th.textContent = h;
      head.appendChild(th);
    });
    history.slice().reverse().forEach(function (a) {
      var row = table.insertRow();
      var total = a.results.length * 2 || 100;
      [new Date(a.date).toLocaleDateString(),
       a.score + '/' + total,
       Math.round(a.score / total * 100) + '%'
      ].forEach(function (v) { row.insertCell().textContent = v; });
    });
  }

  function start() {
    var map = buildMap();
    var quiz = createQuiz(MAP_DATA.states.map(function (s) { return s.name; }), {});
    var busy = false;

    el('quiz-screen').hidden = false;
    el('results-screen').hidden = true;
    el('answer').value = '';
    setFeedback('', '');

    function showState() {
      el('progress').textContent =
        'State ' + (quiz.index() + 1) + ' of ' + quiz.total();
      el('score').textContent =
        quiz.score() + ' / ' + (quiz.index() * 2) + ' points';
      map.highlight(quiz.current());
      el('answer').focus();
    }

    function finish() {
      map.clear();
      var saved = saveAttempt({
        date: new Date().toISOString(),
        score: quiz.score(),
        results: quiz.results()
      });
      el('quiz-screen').hidden = true;
      el('results-screen').hidden = false;
      renderResults(quiz, saved);
    }

    el('answer-form').onsubmit = function (event) {
      event.preventDefault();
      if (busy || quiz.isDone()) return;    // one Enter resolves one try
      busy = true;

      var outcome = quiz.submit(el('answer').value);
      el('answer').value = '';

      var tone = outcome.status === 'correct' ? 'good'
        : outcome.status === 'missed' ? 'bad'
        : outcome.status === 'partial' ? 'good' : 'hint';
      setFeedback(outcome.message, tone);

      if (!outcome.resolved) {
        busy = false;
        el('answer').focus();
        return;
      }

      el('score').textContent =
        quiz.score() + ' / ' + ((quiz.index()) * 2) + ' points';

      // Pause so she can read the answer before the next state appears.
      setTimeout(function () {
        busy = false;
        if (quiz.isDone()) { finish(); return; }
        setFeedback('', '');
        showState();
      }, outcome.points === 2 ? 700 : 1600);
    };

    el('restart').onclick = start;
    showState();
    globalThis.__app = { quiz: quiz, map: map };
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', start);
  } else {
    start();
  }
})();
```

- [ ] **Step 2: Rebuild**

```bash
python3 tools/build.py && ./tests/run.sh
```

Expected: build prints the size; all three test suites still pass.

- [ ] **Step 3: Verify in a real browser**

Use the `claude-in-chrome` skill to open the built file and confirm behavior. Open `file://<repo>/index.html` and check, with a screenshot for each:

1. The map renders with all 50 states and visible borders.
2. Exactly one state is highlighted, with a marker dot on it and a leader line running to the map edge.
3. Typing the correct name scores +2 and advances to a different state.
4. Typing a misspelling shows the spelling coaching message and does not advance.
5. Typing a wrong state shows "Not quite — one more try" and does not advance.
6. The running score at the bottom updates.
7. The answer input shows **no red spell-check underline** when a misspelling is typed.

- [ ] **Step 4: Verify a full run and persistence**

In the browser console, drive a complete 50-state run. The engine advances on a timer (the `busy` flag blocks submits during the pause), so the driver must wait between answers rather than looping synchronously:

```js
// Answer every state correctly, respecting the between-question pause.
(async function () {
  var form = document.getElementById('answer-form');
  var box = document.getElementById('answer');
  var guard = 0;
  while (!__app.quiz.isDone() && guard++ < 200) {
    box.value = __app.quiz.current();
    form.dispatchEvent(new Event('submit', { cancelable: true }));
    await new Promise(function (r) { setTimeout(r, 800); });
  }
  console.log('done, score =', __app.quiz.score());
})();
```

Expected: `done, score = 100`.

Then confirm on the page: results screen reads `100 out of 100 (100%)`, "States to review" says nothing to review, and the attempts table has one row. In the console, `localStorage.getItem('margo-states-quiz-v1')` returns JSON containing one attempt.

Finally, reload the page, run the driver again, and confirm the attempts table now shows **two** rows — that proves persistence survives a reload, which is the whole point of the history feature.

- [ ] **Step 5: Commit**

```bash
git add src/views.js index.html
git commit -m "feat: render map, callouts, and results screen"
```

---

### Task 7: Documentation and final verification

**Files:**
- Create: `README.md`
- Modify: `index.html` (rebuild)

- [ ] **Step 1: Write the README**

Create `README.md`:

```markdown
# Name That State

A study tool that quizzes all 50 US states on an unlabeled map.

## Using it

Open `index.html` in any browser. Nothing to install; works offline.

Each state is worth 2 points, 100 total. A wrong answer gets one more try.
A misspelling is recognized as the right state and coached, and is worth
1 point. Scores are saved in the browser so past attempts and repeat
trouble spots show up on the results screen.

## Developing

Source lives in `src/`. `index.html` is generated -- edit the sources, not it.

    python3 tools/build.py     # rebuild index.html from src/
    ./tests/run.sh             # run unit tests (uses macOS JavaScriptCore)
    python3 tools/build_map.py # regenerate map geometry (rarely needed)

Map geometry comes from us-atlas `states-albers-10m.json`, public domain,
derived from US Census cartographic boundary files.
```

- [ ] **Step 2: Full verification**

```bash
python3 tools/build.py && ./tests/run.sh && echo "ALL GREEN"
```

Expected: build size line, three passing suites, then `ALL GREEN`.

- [ ] **Step 3: Confirm the built file is self-contained**

```bash
grep -c -E 'src=|href=|https?://' index.html
```

Expected: `0` matches outside of comments. Any hit means an external reference leaked in and must be inlined or removed.

- [ ] **Step 4: Commit**

```bash
git add README.md index.html
git commit -m "docs: add README with usage and build instructions"
```

---

## Self-Review Notes

Spec coverage check — every spec requirement maps to a task:

| Spec requirement | Task |
| --- | --- |
| Single self-contained `index.html`, offline | 5, 7 (step 3 verifies) |
| Source in `src/`, built by `tools/build.py` | 5 |
| No dependencies | 5, 7 |
| 50 states, DC excluded | 1 |
| Input suppresses spellcheck/autocomplete | 5, verified 6 |
| Scoring table, all six rows | 4 |
| 1-point floor rule | 4 |
| Abbreviation does not consume a try | 4 |
| Normalization, exact, alias, abbrev, other-state guard, fuzzy | 2 |
| Fisher–Yates random order | 4 |
| Highlight + marker dot + leader line, every state | 1 (geometry), 6 (render) |
| Pole of inaccessibility dots, override table | 1 |
| Progress, running score | 6 |
| Results: final score, review list, history table, trouble spots | 6 |
| localStorage schema, defensive reads, 50-attempt cap | 3 |
| localStorage unavailable degrades gracefully | 3, 6 |
| Empty answer counts as a wrong try | 4 |
| Double-submit guard | 6 |
| Tests: matcher cases, scoring rows, storage cases | 2, 3, 4 |
