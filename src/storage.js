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
