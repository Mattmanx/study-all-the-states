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
