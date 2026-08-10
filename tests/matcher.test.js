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
