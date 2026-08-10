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

// --- exact-match phase: a canonical name that is exact for some OTHER
// state must be rejected outright, not credited to the target. (These
// inputs are exact state names, so they resolve in phase 1 of matchAnswer,
// before the fuzzy guard is ever reached -- see the "fuzzy guard" block
// below for tests that actually exercise the guard.)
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

// --- fuzzy guard: a MISSPELLING (not any exact state name) that lands at
// least as close to some other state as it is to the target must be
// rejected, not credited as 'close'. These inputs reach the fuzzy branch
// of matchAnswer (phase 3) because they are not exact names or aliases,
// so disabling the guard turns each of these into a false 'close'.
//
// Only four families are actually reachable within the guard's edit-
// distance threshold: Kansas/Arkansas, North/South Dakota, North/South
// Carolina, and Virginia/West Virginia. The other commonly-confused pairs
// (Missouri/Mississippi, Minnesota/Michigan, Iowa/Ohio, the New
// Hampshire/Jersey/Mexico/York cluster) are far enough apart in edit
// distance that no input within the per-target threshold can reach the
// other name, so the guard cannot be exercised for them.
check('guard: Akansas near Kansas and Arkansas',
      matchAnswer('Akansas', 'Kansas'), 'wrong');
check('guard: Rkansas near Arkansas and Kansas',
      matchAnswer('Rkansas', 'Arkansas'), 'wrong');
check('guard: Nouth Dakota near North and South Dakota',
      matchAnswer('Nouth Dakota', 'North Dakota'), 'wrong');
check('guard: Sorth Dakota near South and North Dakota',
      matchAnswer('Sorth Dakota', 'South Dakota'), 'wrong');
check('guard: Nouth Carolina near North and South Carolina',
      matchAnswer('Nouth Carolina', 'North Carolina'), 'wrong');
check('guard: Sorth Carolina near South and North Carolina',
      matchAnswer('Sorth Carolina', 'South Carolina'), 'wrong');
check('guard: S Virginia near West Virginia and Virginia',
      matchAnswer('S Virginia', 'West Virginia'), 'wrong');

// --- fuzzy guard must NOT over-trigger: a misspelling that is genuinely
// closer to its own target than to any confusable neighbor should still
// be credited 'close'.
check('guard sanity: Kansis is close to Kansas, not rejected',
      matchAnswer('Kansis', 'Kansas'), 'close');
check('guard sanity: Nortth Dakota is close to North Dakota, not rejected',
      matchAnswer('Nortth Dakota', 'North Dakota'), 'close');
check('guard sanity: West Virginya is close to West Virginia, not rejected',
      matchAnswer('West Virginya', 'West Virginia'), 'close');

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

// --- exact-match phase: no canonical state NAME is 'close' to any OTHER
// name. Every input here is itself an exact canonical name, so (like the
// block above) this exercises phase-1 rejection, not the fuzzy guard.
for (var a = 0; a < STATE_NAMES.length; a++) {
  for (var b = 0; b < STATE_NAMES.length; b++) {
    if (a === b) continue;
    check('cross ' + STATE_NAMES[a] + ' vs ' + STATE_NAMES[b],
          matchAnswer(STATE_NAMES[a], STATE_NAMES[b]), 'wrong');
  }
}

// --- another state's postal code is wrong, not a re-prompt.
// Only the TARGET's abbreviation earns a free re-prompt; a different
// state's code is a real wrong answer and must consume a try.
check('other postal code', matchAnswer('PA', 'Ohio'), 'wrong');
check('other postal code 2', matchAnswer('tx', 'Maine'), 'wrong');

// --- written short forms re-prompt like postal codes (spec: "Penn.")
check('short form penn', matchAnswer('Penn.', 'Pennsylvania'), 'abbreviation');
check('short form mass', matchAnswer('Mass', 'Massachusetts'), 'abbreviation');
check('short form calif', matchAnswer('Calif.', 'California'), 'abbreviation');
check('short form wash', matchAnswer('Wash.', 'Washington'), 'abbreviation');
check('other short form', matchAnswer('Penn.', 'Ohio'), 'wrong');
// Ambiguous short forms stay unrecognized rather than guess a state.
check('ambiguous miss', matchAnswer('Miss.', 'Mississippi'), 'wrong');

done('matcher');
