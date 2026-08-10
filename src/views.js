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
    // "Try again" calls start() again, so clear first -- otherwise each
    // restart stacks another 50 paths on top of the previous set.
    svg.textContent = '';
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
    var dot = svgEl('circle', { class: 'dot', cx: 0, cy: 0, r: 9 });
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
