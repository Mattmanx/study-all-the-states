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
// Genuinely check that the input array is left alone: assert on the ORIGINAL
// after appending, not on the returned copy (which is 1 either way).
var original = [attempt('keep', 1)];
appendAttempt(original, attempt('added', 2));
check('does not mutate input', original.length, 1);
check('does not mutate input contents', original[0].date, 'keep');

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
