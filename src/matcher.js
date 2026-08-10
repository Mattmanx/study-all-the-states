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

  // Traditional written short forms ("Penn.", "Mass."). Like postal codes,
  // these are a wrong FORMAT rather than a wrong answer, so they re-prompt
  // without costing a try. Deliberately excludes ambiguous ones: "Miss."
  // could be Mississippi or Missouri, "Ala."/"Alas." are too close to call,
  // and crediting the wrong state would be worse than not recognizing it.
  var SHORT_FORMS = {
    penn: 'Pennsylvania', penna: 'Pennsylvania',
    mass: 'Massachusetts', conn: 'Connecticut', wash: 'Washington',
    cal: 'California', calif: 'California', fla: 'Florida',
    tenn: 'Tennessee', mich: 'Michigan', minn: 'Minnesota',
    wis: 'Wisconsin', wisc: 'Wisconsin', ariz: 'Arizona',
    colo: 'Colorado', okla: 'Oklahoma', oreg: 'Oregon',
    nebr: 'Nebraska', mont: 'Montana', wyo: 'Wyoming',
    kans: 'Kansas', nev: 'Nevada'
  };

  function abbrevFor(norm) {
    var key = norm.replace(/\s+/g, '').toUpperCase();
    if (Object.prototype.hasOwnProperty.call(ABBR, key)) return ABBR[key];
    var short = norm.replace(/\s+/g, '');
    return Object.prototype.hasOwnProperty.call(SHORT_FORMS, short)
      ? SHORT_FORMS[short] : null;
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
