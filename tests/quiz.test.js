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
