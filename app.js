/* Environment Quiz — standalone static version. Sprout guide redesign (28 Dec 2026).
   No server, no external calls. Bank: 1,085 verified questions (408 easy / 328 medium / 349 hard). */
(function () {
  'use strict';

  var LS_PROGRESS = 'eq_progress';
  var LS_BOARD = 'eq_board';
  var LS_USAGE = 'eq_usage';
  var LS_LAST = 'eq_last';

  var BANK = null;       // {categories, questions, totalQuestions}
  var byId = {};
  var game = null;       // active game state
  var bonusState = null; // current bonus question state
  var tipTimer = null;   // pending takeaway auto-scroll timer (cleared if the player taps Next first)
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function $(id) { return document.getElementById(id); }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (i + 1));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function loadJSON(key, fallback) {
    try { var v = localStorage.getItem(key); return v ? JSON.parse(v) : fallback; }
    catch (e) { return fallback; }
  }
  function saveJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (e) {}
  }
  function esc(s) {
    return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fmtTime(sec) {
    sec = Math.round(sec);
    if (sec < 60) return sec + 's';
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + 'm ' + s + 's';
  }
  function gameLink() {
    return location.href.split('#')[0].split('?')[0];
  }

  /* ---------- Sprout the guide (inline SVG, six moods) ---------- */
  var STAR = 'M0 -13 L3.2 -3.2 L13 0 L3.2 3.2 L0 13 L-3.2 3.2 L-13 0 L-3.2 -3.2 Z';
  function sproutSVG(mood) {
    var face = '', mouth = '', stars = '';
    if (mood === 'wave' || mood === 'proud' || mood === 'fly') {
      face = '<rect x="62" y="104" width="46" height="30" rx="15" fill="#06351f"/>' +
        '<rect x="112" y="104" width="46" height="30" rx="15" fill="#06351f"/>' +
        '<line x1="108" y1="118" x2="112" y2="118" stroke="#06351f" stroke-width="4"/>' +
        '<rect x="70" y="110" width="12" height="7" rx="3.5" fill="#fff" opacity="0.85" transform="rotate(-18 76 113)"/>' +
        '<rect x="120" y="110" width="12" height="7" rx="3.5" fill="#fff" opacity="0.85" transform="rotate(-18 126 113)"/>';
    } else if (mood === 'cheer') {
      face = '<path d="M74 120 Q88 104 102 120" stroke="#06351f" stroke-width="5" fill="none" stroke-linecap="round"/>' +
        '<path d="M118 120 Q132 104 146 120" stroke="#06351f" stroke-width="5" fill="none" stroke-linecap="round"/>';
    } else if (mood === 'oops') {
      face = '<path d="M80 110 L96 126 M96 110 L80 126" stroke="#06351f" stroke-width="5" stroke-linecap="round"/>' +
        '<path d="M124 110 L140 126 M140 110 L124 126" stroke="#06351f" stroke-width="5" stroke-linecap="round"/>';
    } else { /* think / default */
      face = '<circle cx="88" cy="118" r="8" fill="#06351f"/><circle cx="132" cy="118" r="8" fill="#06351f"/>' +
        '<circle cx="91" cy="115" r="2.5" fill="#fff"/><circle cx="135" cy="115" r="2.5" fill="#fff"/>' +
        '<line x1="76" y1="100" x2="100" y2="95" stroke="#06351f" stroke-width="4" stroke-linecap="round"/>' +
        '<line x1="120" y1="95" x2="144" y2="100" stroke="#06351f" stroke-width="4" stroke-linecap="round"/>';
    }
    if (mood === 'cheer' || mood === 'fly') {
      mouth = '<path d="M86 142 Q110 137 134 142 Q134 168 110 168 Q86 168 86 142 Z" fill="#6b1f2a"/>' +
        '<ellipse cx="110" cy="160" rx="14" ry="7" fill="#f2a7bb"/>';
    } else if (mood === 'think') {
      mouth = '<path d="M96 152 Q110 156 124 152" stroke="#06351f" stroke-width="4" fill="none" stroke-linecap="round"/>';
    } else if (mood === 'oops') {
      mouth = '<path d="M88 152 Q98 146 110 152 Q122 158 132 152" stroke="#06351f" stroke-width="4" fill="none" stroke-linecap="round"/>';
    } else {
      mouth = '<path d="M88 146 Q110 160 132 146" stroke="#06351f" stroke-width="4" fill="none" stroke-linecap="round"/>';
    }
    if (mood === 'cheer' || mood === 'proud') {
      stars = '<path d="' + STAR + '" transform="translate(34 44)" fill="#ffb800"/>' +
        '<path d="' + STAR + '" transform="translate(188 30)" fill="#ffb800"/>';
    }
    var armR = mood === 'wave'
      ? '<path d="M158 138 C176 122 186 102 184 84" stroke="#2e7d32" stroke-width="13" fill="none" stroke-linecap="round"/>' +
        '<circle cx="184" cy="78" r="11" fill="#63c20e" stroke="#06351f" stroke-width="3"/>'
      : '<path d="M158 138 C170 150 174 162 172 172" stroke="#2e7d32" stroke-width="13" fill="none" stroke-linecap="round"/>' +
        '<circle cx="172" cy="176" r="10" fill="#63c20e" stroke="#06351f" stroke-width="3"/>';
    return '<svg viewBox="0 0 220 220" width="100%" height="100%" role="img" aria-label="Sprout, your quiz guide">' +
      stars +
      '<ellipse cx="78" cy="196" rx="17" ry="9" fill="#ffb800" stroke="#06351f" stroke-width="4"/>' +
      '<ellipse cx="142" cy="196" rx="17" ry="9" fill="#ffb800" stroke="#06351f" stroke-width="4"/>' +
      '<path class="wing-l" d="M54 108 C28 88 6 104 16 128 C24 146 48 142 58 126 Z" fill="#8fd14f" stroke="#06351f" stroke-width="4"/>' +
      '<path class="wing-r" d="M166 108 C192 88 214 104 204 128 C196 146 172 142 162 126 Z" fill="#8fd14f" stroke="#06351f" stroke-width="4"/>' +
      '<path d="M62 138 C50 150 46 162 48 174" stroke="#2e7d32" stroke-width="13" fill="none" stroke-linecap="round"/>' +
      '<circle cx="48" cy="178" r="10" fill="#63c20e" stroke="#06351f" stroke-width="3"/>' +
      armR +
      '<circle cx="110" cy="124" r="66" fill="#63c20e" stroke="#06351f" stroke-width="5"/>' +
      '<ellipse cx="110" cy="160" rx="34" ry="24" fill="#dff2c2" opacity="0.95"/>' +
      '<g class="sprout-top">' +
      '<line x1="110" y1="62" x2="110" y2="34" stroke="#2e7d32" stroke-width="6" stroke-linecap="round"/>' +
      '<ellipse cx="84" cy="36" rx="26" ry="12" fill="#2e7d32" stroke="#06351f" stroke-width="4" transform="rotate(-28 84 36)"/>' +
      '<ellipse cx="136" cy="36" rx="26" ry="12" fill="#8fd14f" stroke="#06351f" stroke-width="4" transform="rotate(28 136 36)"/>' +
      '</g>' +
      '<circle cx="66" cy="144" r="9" fill="#f2a7bb"/><circle cx="154" cy="144" r="9" fill="#f2a7bb"/>' +
      face + mouth +
      '</svg>';
  }

  /* ---------- living background ---------- */
  function buildSky() {
    var sky = $('sky');
    if (!sky) return;
    var h = '';
    h += '<div class="sky-glow"></div>';
    h += '<div class="sun"><div class="sun-rays"></div>' +
      '<svg class="sun-face" viewBox="0 0 208 208" width="100%" height="100%">' +
      '<circle cx="104" cy="104" r="46" fill="#ffd34d" stroke="#06351f" stroke-width="3" opacity="0.9"/>' +
      '<circle cx="88" cy="96" r="5" fill="#06351f" opacity="0.65"/><circle cx="120" cy="96" r="5" fill="#06351f" opacity="0.65"/>' +
      '<path d="M88 112 Q104 124 120 112" stroke="#06351f" stroke-width="3" fill="none" stroke-linecap="round"/></svg></div>';
    var cloudPath = 'M20 56 Q8 56 10 44 Q10 30 26 32 Q30 16 48 20 Q56 6 72 14 Q86 8 92 22 Q102 28 96 40 Q102 50 90 56 Z';
    h += '<svg class="cloud c1" viewBox="0 0 110 66"><path d="' + cloudPath + '" fill="#fff"/></svg>';
    h += '<svg class="cloud c2" viewBox="0 0 110 66"><path d="' + cloudPath + '" fill="#fff"/></svg>';
    h += '<svg class="cloud c3" viewBox="0 0 110 66"><path d="' + cloudPath + '" fill="#fff"/></svg>';
    h += '<div class="birds">' +
      '<svg viewBox="0 0 28 12" width="28" height="12"><path d="M1 8 Q7 1 14 8 Q21 1 27 8" stroke="#06351f" stroke-width="3.4" fill="none" stroke-linecap="round" opacity="0.55"/></svg>' +
      '<svg viewBox="0 0 28 12" width="28" height="12"><path d="M1 8 Q7 1 14 8 Q21 1 27 8" stroke="#06351f" stroke-width="3.4" fill="none" stroke-linecap="round" opacity="0.55"/></svg>' +
      '<svg viewBox="0 0 28 12" width="28" height="12"><path d="M1 8 Q7 1 14 8 Q21 1 27 8" stroke="#06351f" stroke-width="3.4" fill="none" stroke-linecap="round" opacity="0.55"/></svg>' +
      '</div>';
    var pollen = [[12, 22, 7], [26, 64, 5], [68, 18, 6], [82, 52, 5], [46, 82, 6], [92, 78, 7], [6, 46, 5], [58, 38, 4]];
    pollen.forEach(function (p, i) {
      h += '<span class="pollen-dot" style="left:' + p[0] + '%;top:' + p[1] + '%;width:' + p[2] + 'px;height:' + p[2] + 'px;animation-duration:' + (7 + (i % 4)) + 's;animation-delay:' + (i * 0.7) + 's"></span>';
    });
    var leaves = [[6, 22, 17, -3, '#58b30d'], [16, 15, 22, -11, '#8fd14f'], [84, 26, 19, -6, '#2e7d32'], [93, 16, 24, -15, '#8fd14f'], [72, 13, 21, -9, '#58b30d'], [28, 12, 26, -19, '#a9c98a']];
    var leafPath = 'M2 22 C10 4 30 2 38 6 C34 20 16 24 2 22 Z';
    leaves.forEach(function (l) {
      h += '<span class="falling-leaf" style="left:' + l[0] + '%;animation-duration:' + l[2] + 's;animation-delay:' + l[3] + 's">' +
        '<svg viewBox="0 0 40 24" width="' + l[1] + '" height="' + Math.round(l[1] * 0.6) + '"><path d="' + leafPath + '" fill="' + l[4] + '"/></svg></span>';
    });
    var trees = [120, 330, 620, 905, 1150, 1330];
    var treesSvg = trees.map(function (x, i) {
      var c = i % 2 ? '#58b30d' : '#2e7d32';
      return '<rect x="' + (x - 3) + '" y="152" width="6" height="28" fill="#06351f" opacity="0.8"/>' +
        '<circle cx="' + x + '" cy="142" r="17" fill="' + c + '" opacity="0.8"/>';
    }).join('');
    h += '<svg class="hills" viewBox="0 0 1440 220" preserveAspectRatio="none" aria-hidden="true">' +
      '<path d="M0 120 Q360 40 720 110 T1440 90 V220 H0 Z" fill="#9ed67e" opacity="0.85"/>' +
      '<path d="M0 160 Q400 90 760 150 T1440 130 V220 H0 Z" fill="#58b30d" opacity="0.6"/>' +
      treesSvg + '</svg>';
    h += '<span aria-hidden="true" style="position:absolute;right:-30px;top:200px;width:150px;opacity:0.16;transform:rotate(24deg);pointer-events:none"><svg viewBox="0 0 40 24" width="150" height="90"><path d="' + leafPath + '" fill="#2e7d32"/></svg></span>';
    sky.innerHTML = h;
  }

  /* ---------- topic ticker ---------- */
  var TOPICS = ['Water', 'Waste', 'Electricity', 'Plastic', 'Transport', 'Food', 'Air', 'Climate', 'Nature', 'Daily life'];
  function buildTicker(el) {
    if (!el) return;
    var once = TOPICS.map(function (t) {
      return '<span>' + t + ' <span class="tick-leaf">🍃</span></span>';
    }).join('');
    el.innerHTML = once + once;
  }

  /* ---------- screens ---------- */
  var firstShowDone = false;
  function show(id) {
    var screens = document.querySelectorAll('.screen');
    for (var i = 0; i < screens.length; i++) screens[i].classList.remove('active');
    $(id).classList.add('active');
    // falling leaves rest while a game is in progress, so the question stays the focus
    document.body.classList.toggle('playing', id === 'screen-game');
    window.scrollTo(0, 0);
    if (firstShowDone && !reduceMotion) flyAcross();
    firstShowDone = true;
  }
  function flyAcross() {
    var ov = $('fly-overlay');
    if (!ov) return;
    var d = document.createElement('div');
    d.className = 'fly-sprout';
    d.style.width = '7rem';
    d.style.height = '7rem';
    d.innerHTML = sproutSVG('fly');
    ov.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, 1150);
  }

  /* ---------- bank ---------- */
  function loadBank() {
    return fetch('question-bank.json')
      .then(function (r) { if (!r.ok) throw new Error('bank load failed'); return r.json(); })
      .then(function (data) {
        BANK = data;
        BANK.questions.forEach(function (q) { byId[q.id] = q; });
      })
      .catch(function () { $('load-error').hidden = false; });
  }

  /* ---------- welcome teaser: Sprout's six sample questions, rotating ---------- */
  var TEASERS = [
    'Why is repairing a broken zipper on a jacket or bag a sustainable choice?',
    'Why are frogs and other amphibians often called bioindicators of a healthy environment?',
    'How much water does one leaking tap waste in a single day?',
    'Which uses more electricity in an hour: a ceiling fan or an air conditioner?',
    'How long does a plastic bottle take to break down in a landfill?',
    'Why does segregating wet and dry waste at home matter so much?'
  ];
  var teaserIdx = 0;
  var teaserTimer = null;
  function showTeaser() {
    var b = $('teaser-bubble');
    if (!b) return;
    b.classList.remove('teaser-in');
    void b.offsetWidth;
    $('teaser-text').textContent = TEASERS[teaserIdx];
    b.classList.add('teaser-in');
  }
  function advanceTeaser() {
    teaserIdx = (teaserIdx + 1) % TEASERS.length;
    showTeaser();
  }
  function startTeaser() {
    showTeaser();
    if (reduceMotion || teaserTimer) return;
    teaserTimer = setInterval(function () {
      if (!$('screen-welcome').classList.contains('active') || document.hidden) return;
      advanceTeaser();
    }, 4200);
  }

  /* ---------- Sprout's lines ---------- */
  var THINKING = [
    'Trust your first instinct.',
    'Picture your own home and guess from there.',
    'No pressure. The fact after is the fun part.',
    'Most people get this one wrong, so go with your gut.',
    'Think of your street, your office, your kitchen.',
    'A good guess beats a blank. Pick one.'
  ];
  var CHEERS = [
    'Yes! You got it.',
    'Spot on. Sprout is impressed.',
    'That is exactly right.',
    'Brilliant. Keep flying.',
    'You knew that one. Nice.'
  ];
  var COMFORTS = [
    'Good guess. This one surprises most people.',
    'Close. Here is the story behind it.',
    'Not this time, but now you know it.',
    'That fact catches almost everyone.',
    'Shake it off. The next one is yours.'
  ];
  function setGameGuide(mood, animClass) {
    var w = $('game-sprout');
    if (!w) return;
    w.innerHTML = sproutSVG(mood);
    w.className = 'game-sprout' + (animClass ? ' ' + animClass : '');
  }
  function setGameBubble(text) {
    var b = $('game-bubble');
    if (!b) return;
    b.classList.remove('bubble-in');
    void b.offsetWidth;
    $('game-bubble-text').textContent = text;
    b.classList.add('bubble-in');
  }

  /* ---------- draw questions ---------- */
  /* Every game covers all 10 topics evenly (owner's call, 29 Dec 2026):
     20-question game: exactly 2 questions from each topic
     10-question game: exactly 1 question from each topic
     Mostly easy and medium, only one or two hard ones in a game
     (owner's call, 26 Dec 2026: the games felt too difficult):
     20-question game: at most 2 hard; 10-question game: at most 1 hard.
     Least-used questions are preferred inside each topic.
     If a topic runs short, the gap is filled from the other topics. */
  function drawQuestions(mode) {
    var perCat = mode === 20 ? 2 : 1;
    var hardCap = mode === 20 ? 2 : 1;
    var usage = loadJSON(LS_USAGE, {});
    var picked = [];
    var hardCount = 0;
    var byCat = {};
    BANK.questions.forEach(function (q) {
      var c = q.category || 'General';
      if (!byCat[c]) byCat[c] = [];
      byCat[c].push(q);
    });
    var cats = shuffle(Object.keys(byCat));
    function takeFromCat(pool, n) {
      if (n <= 0 || pool.length === 0) return [];
      var sorted = pool.slice().sort(function (a, b) { return (usage[a.id] || 0) - (usage[b.id] || 0); });
      var shortlist = sorted.slice(0, Math.max(n * 2, Math.ceil(sorted.length / 2)));
      var order = shuffle(shortlist);
      var chosen = [];
      for (var i = 0; i < order.length && chosen.length < n; i++) {
        var q = order[i];
        if ((q.difficulty || 'medium') === 'hard' && hardCount >= hardCap) continue;
        chosen.push(q);
        if ((q.difficulty || 'medium') === 'hard') hardCount++;
      }
      for (var j = 0; j < order.length && chosen.length < n; j++) {
        if (chosen.indexOf(order[j]) === -1) chosen.push(order[j]);
      }
      return chosen;
    }
    cats.forEach(function (c) {
      takeFromCat(byCat[c], perCat).forEach(function (q) { picked.push(q.id); });
    });
    var total = mode === 20 ? 20 : 10;
    if (picked.length < total) {
      var rest = [];
      BANK.questions.forEach(function (q) { if (picked.indexOf(q.id) === -1) rest.push(q); });
      takeFromCat(rest, total - picked.length).forEach(function (q) { picked.push(q.id); });
    }
    return shuffle(picked);
  }

  /* ---------- game setup ---------- */
  var pendingMode = 10;

  function setModeButtons() {
    $('mode-10').classList.toggle('selected', pendingMode === 10);
    $('mode-20').classList.toggle('selected', pendingMode === 20);
    $('start-btn').textContent = '▶ Start the ' + pendingMode + '-question quiz';
  }
  function chooseMode(mode) {
    pendingMode = mode;
    setModeButtons();
    var last = loadJSON(LS_LAST, {});
    if (last.name) $('nickname').value = last.name;
    if (last.code) $('event-code').value = last.code;
    updateNameSprout();
    show('screen-name');
    setTimeout(function () { $('nickname').focus(); }, 100);
  }
  function updateNameSprout() {
    var name = $('nickname').value.trim();
    var w = $('name-sprout');
    if (!w) return;
    w.innerHTML = sproutSVG(name ? 'wave' : 'think');
    $('name-bubble-text').textContent = name
      ? 'Nice to meet you, ' + name + '! Hit start and I will fly you to your first question.'
      : 'Tell me your name and I will fly you straight to your first question.';
  }

  function startGame(mode, name, code) {
    var qids = drawQuestions(mode);
    game = {
      mode: mode, name: name, code: code, qids: qids,
      done: [], startedAt: Date.now(), finished: false
    };
    saveProgress();
    bonusState = null;
    renderQuestion();
    show('screen-game');
  }

  function saveProgress() {
    if (game) saveJSON(LS_PROGRESS, game);
  }

  function resumeGame() {
    var saved = loadJSON(LS_PROGRESS, null);
    if (!saved || saved.finished || !saved.qids || saved.done.length >= saved.qids.length) return;
    game = saved;
    bonusState = null;
    renderQuestion();
    show('screen-game');
  }

  /* ---------- gameplay ---------- */
  var LETTERS = ['A', 'B', 'C', 'D'];
  var BADGE_CLASS = ['badge-a', 'badge-b', 'badge-c', 'badge-d'];

  function shuffledOptions(q) {
    // bank stores the correct option first (correctIndex 0); shuffle at play time
    var opts = q.options.map(function (text, i) { return { text: text, correct: i === q.correctIndex }; });
    return shuffle(opts);
  }

  function renderSegments() {
    var total = game.qids.length;
    var done = game.done.length;
    var bar = $('seg-bar');
    bar.innerHTML = '';
    for (var i = 0; i < total; i++) {
      var s = document.createElement('span');
      s.className = 'seg' + (i < done ? ' done' : (i === done ? ' now' : ''));
      bar.appendChild(s);
    }
    var frac = total ? done / total : 0;
    $('seg-leaf').style.left = 'calc(14px + (100% - 28px) * ' + frac + ')';
  }

  function renderQuestion() {
    var q = byId[game.qids[game.done.length]];
    var total = game.qids.length;
    var idx = game.done.length;
    $('q-progress').innerHTML = '<b>' + esc(game.name) + ' · Q' + (idx + 1) + '</b> <span>of ' + total + '</span>';
    updateScoreCounter();
    renderSegments();
    // Sprout hops in, then thinks along with the player
    setGameGuide('think', 'guide-hop');
    setTimeout(function () {
      if (game && game.done.length === idx && !$('feedback') || false) return;
      if (game && game.done.length === idx) setGameGuide('think', 'guide-think');
    }, 560);
    setGameBubble((q.category || q.topic || 'Time') + ' time. ' + THINKING[idx % THINKING.length]);
    $('game-hint').textContent = 'Sprout is thinking with you, ' + game.name + '. Tap one answer.';
    $('game-hint').hidden = false;
    $('next-btn').hidden = true;
    // replay the question entrance animation
    var card = $('q-card');
    card.classList.remove('pop-in');
    void card.offsetWidth;
    card.classList.add('pop-in');
    $('q-cat-text').textContent = q.category || q.topic || 'General';
    $('q-text').textContent = q.question;
    $('feedback').hidden = true;
    clearTipTimer();
    $('feedback-takeaway').classList.remove('tip-live');
    $('bonus-box').hidden = true;
    $('bonus-feedback').hidden = true;
    $('bonus-next-btn').hidden = true;
    $('bonus-divider').hidden = true;
    bonusState = null;

    var opts = shuffledOptions(q);
    var box = $('options');
    box.innerHTML = '';
    opts.forEach(function (opt, i) {
      var btn = document.createElement('button');
      btn.className = 'opt';
      btn.style.animationDelay = (i * 0.07) + 's';
      btn.innerHTML = '<span class="badge ' + BADGE_CLASS[i] + '">' + LETTERS[i] + '</span><span>' + esc(opt.text) + '</span>';
      btn.addEventListener('click', function () { answerQuestion(q, opt, btn); });
      box.appendChild(btn);
    });
  }

  function updateScoreCounter() {
    var n = game ? game.done.filter(function (d) { return d.correct; }).length : 0;
    var el = $('score-counter');
    el.textContent = n;
    el.classList.remove('score-pop');
    void el.offsetWidth;
    el.classList.add('score-pop');
  }

  function answerQuestion(q, opt, btn) {
    var buttons = document.querySelectorAll('#options .opt');
    for (var i = 0; i < buttons.length; i++) buttons[i].disabled = true;
    var correct = !!opt.correct;
    btn.classList.add(correct ? 'correct' : 'wrong');
    btn.classList.add(correct ? 'opt-pop' : 'opt-shake');
    // reveal the correct option if the player got it wrong
    if (!correct) {
      for (var j = 0; j < buttons.length; j++) {
        if (buttons[j].textContent.indexOf(q.correctAnswer) !== -1) buttons[j].classList.add('correct');
        else buttons[j].classList.add('dim');
      }
    } else {
      for (var k = 0; k < buttons.length; k++) {
        if (buttons[k] !== btn) buttons[k].classList.add('dim');
      }
    }
    game.done.push({ qid: q.id, correct: correct });
    game.streak = correct ? (game.streak || 0) + 1 : 0;
    var n = game.done.length;
    if (correct) {
      setGameGuide('cheer', 'guide-celebrate');
      setGameBubble(CHEERS[(n - 1) % CHEERS.length]);
    } else {
      setGameGuide('oops', 'guide-wobble');
      setGameBubble(COMFORTS[(n - 1) % COMFORTS.length]);
    }
    if (correct && game.streak >= 3) burstConfetti(20 + game.streak * 6);
    // record usage so future games prefer least-used questions
    var usage = loadJSON(LS_USAGE, {});
    usage[q.id] = (usage[q.id] || 0) + 1;
    saveJSON(LS_USAGE, usage);
    saveProgress();

    updateScoreCounter();
    var icon = $('feedback-icon');
    icon.textContent = correct ? '✓' : '💡';
    icon.className = 'feedback-icon ' + (correct ? 'good' : 'bad');
    $('feedback-verdict').textContent = correct ? 'Correct! Well done.' : 'Not quite. Here is why.';
    $('feedback-correct').textContent = 'Answer: ' + q.correctAnswer;
    $('feedback-why').textContent = q.explanation;
    // Sprout's tip: filled now, but kept hidden until the auto-scroll lands on it
    var tk = $('feedback-takeaway');
    tk.classList.remove('tip-live');
    if (q.takeaway) {
      $('feedback-takeaway-label').textContent = isActionTakeaway(q.takeaway) ? 'DO THIS' : 'SPROUT\u2019S TIP';
      $('feedback-takeaway-text').textContent = q.takeaway;
      $('feedback-takeaway-sprout').innerHTML = sproutSVG(correct ? 'cheer' : 'oops');
      tk.hidden = false;
      scheduleTipReveal();
    } else {
      tk.hidden = true;
    }
    var src = $('feedback-source');
    if (q.sourceUrl) {
      src.innerHTML = 'Source: <a href="' + esc(q.sourceUrl) + '" target="_blank" rel="noopener">' + esc(q.sourceName || q.sourceUrl) + '</a>';
    } else {
      src.textContent = 'Source: ' + (q.sourceName || '');
    }
    $('feedback').hidden = false;
    $('bonus-divider').hidden = !q.bonus;
    $('game-hint').hidden = true;
    var nextBtn = $('next-btn');
    nextBtn.textContent = game.done.length >= game.qids.length ? 'See my result 🏆' : 'Next question →';
    nextBtn.hidden = false;
  }

  function showBonus() {
    var q = byId[game.qids[game.done.length - 1]];
    if (!q || !q.bonus) return;
    var b = q.bonus;
    var opts = b.options.map(function (text, i) { return { text: text, correct: i === b.correctIndex }; });
    bonusState = { options: shuffle(opts), answered: false };
    $('bonus-text').textContent = b.question;
    $('bonus-feedback').hidden = true;
    $('bonus-next-btn').hidden = true;
    var box = $('bonus-options');
    box.innerHTML = '';
    bonusState.options.forEach(function (opt, i) {
      var btn = document.createElement('button');
      btn.className = 'opt';
      btn.style.animationDelay = (i * 0.07) + 's';
      btn.innerHTML = '<span class="badge ' + BADGE_CLASS[i] + '">' + LETTERS[i] + '</span><span>' + esc(opt.text) + '</span>';
      btn.addEventListener('click', function () { answerBonus(opt, btn); });
      box.appendChild(btn);
    });
    $('bonus-box').hidden = false;
    $('bonus-divider').hidden = true;
  }

  function answerBonus(opt, btn) {
    if (!bonusState || bonusState.answered) return;
    bonusState.answered = true;
    var buttons = document.querySelectorAll('#bonus-options .opt');
    for (var i = 0; i < buttons.length; i++) buttons[i].disabled = true;
    var q = byId[game.qids[game.done.length - 1]];
    btn.classList.add(opt.correct ? 'correct' : 'wrong');
    btn.classList.add(opt.correct ? 'opt-pop' : 'opt-shake');
    if (!opt.correct) {
      for (var j = 0; j < buttons.length; j++) {
        if (buttons[j].textContent.indexOf(q.bonus.correctAnswer) !== -1) buttons[j].classList.add('correct');
        else buttons[j].classList.add('dim');
      }
    }
    var fb = $('bonus-feedback');
    fb.textContent = opt.correct
      ? 'Correct! Sprout is impressed.'
      : 'Not quite. The answer is: ' + q.bonus.correctAnswer + '.';
    fb.hidden = false;
    $('bonus-next-btn').hidden = false;
  }

  /* ---------- Sprout's tip auto-scroll (30 Dec 2026) ----------
     After an answer, right/wrong stay on screen for about 1.5 seconds so the
     player sees the result, then the page scrolls down to the tip by itself
     and Sprout flies in to tell it. If the player taps Next first, the
     pending scroll is cancelled so it never fires on the new question. */
  var ACTION_WORDS = ['use', 'carry', 'fix', 'close', 'support', 'protect', 'choose', 'switch', 'save', 'reduce', 'reuse', 'recycle', 'plant', 'avoid', 'turn', 'check', 'keep', 'take', 'bring', 'install', 'replace', 'share'];
  function isActionTakeaway(text) {
    if (!text) return false;
    var words = text.trim().split(/\s+/);
    var first = words[0].replace(/[^A-Za-z]/g, '').toLowerCase();
    if (ACTION_WORDS.indexOf(first) !== -1) return true;
    // "Always use ..." / "Never burn ..." read as instructions too
    if ((first === 'always' || first === 'never') && words.length > 1) {
      var second = words[1].replace(/[^A-Za-z]/g, '').toLowerCase();
      return ACTION_WORDS.indexOf(second) !== -1;
    }
    return false;
  }
  function clearTipTimer() {
    if (tipTimer) { clearTimeout(tipTimer); tipTimer = null; }
  }
  function scheduleTipReveal() {
    clearTipTimer();
    tipTimer = setTimeout(function () {
      tipTimer = null;
      var tk = $('feedback-takeaway');
      if (!tk || tk.hidden || !$('screen-game').classList.contains('active')) return;
      tk.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'center' });
      if (reduceMotion) { tk.classList.add('tip-live'); return; }
      tipTimer = setTimeout(function () {
        tipTimer = null;
        if (tk && !tk.hidden) tk.classList.add('tip-live');
      }, 400);
    }, 1500);
  }

  function nextQuestion() {
    clearTipTimer();
    if (game.done.length >= game.qids.length) { finishGame(); return; }
    renderQuestion();
  }

  /* ---------- confetti ---------- */
  var CONFETTI_COLORS = ['#ffb800', '#63c20e', '#d9a441', '#8fd14f', '#2e7d32'];
  function burstConfetti(n) {
    var box = $('confetti');
    if (!box) return;
    for (var i = 0; i < n; i++) {
      var p = document.createElement('span');
      p.className = 'confetti-piece';
      var size = 6 + Math.random() * 7;
      p.style.left = Math.random() * 100 + 'vw';
      p.style.width = size + 'px';
      p.style.height = (size * 1.5) + 'px';
      p.style.background = CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)];
      p.style.animationDuration = (1.6 + Math.random() * 1.4) + 's';
      p.style.animationDelay = (Math.random() * 0.35) + 's';
      p.style.transform = 'rotate(' + Math.floor(Math.random() * 360) + 'deg)';
      box.appendChild(p);
      (function (el) {
        setTimeout(function () { if (el.parentNode) el.parentNode.removeChild(el); }, 3600);
      })(p);
    }
  }

  /* ---------- finish & result ---------- */
  function scoreTitle(pct) {
    if (pct >= 90) return 'Brilliant!';
    if (pct >= 75) return 'Excellent!';
    if (pct >= 60) return 'Very Good!';
    if (pct >= 45) return 'Eco Explorer!';
    if (pct >= 30) return 'Getting Greener!';
    return 'Curious Beginner!';
  }
  function scoreMessage(pct) {
    if (pct >= 90) return 'Outstanding. You know the hidden numbers behind everyday life better than almost anyone.';
    if (pct >= 75) return 'Really strong. You know more about everyday life than most people.';
    if (pct >= 60) return 'Good going. You are picking up the hidden numbers fast.';
    if (pct >= 45) return 'You are on your way. Every fact you learned today stays with you.';
    if (pct >= 30) return 'A good start. Play again and watch your sprout grow.';
    return 'Every expert starts curious. The facts you learned today are yours now.';
  }

  function boardKey(code) { return (code || '').trim().toUpperCase(); }
  function loadBoard(key) { return loadJSON(LS_BOARD, {})[key] || []; }
  function saveBoard(key, entries) {
    var all = loadJSON(LS_BOARD, {});
    all[key] = entries;
    saveJSON(LS_BOARD, all);
  }
  function sortBoard(entries) {
    return entries.slice().sort(function (a, b) {
      if (b.score !== a.score) return b.score - a.score;
      return a.time - b.time;
    });
  }

  function finishGame() {
    var total = game.qids.length;
    var score = game.done.filter(function (d) { return d.correct; }).length;
    var pct = Math.round((score / total) * 100);
    var timeSec = (Date.now() - game.startedAt) / 1000;
    game.finished = true;
    game.score = score; game.pct = pct; game.timeSec = timeSec;
    saveProgress();

    var key = boardKey(game.code);
    var entries = loadBoard(key);
    var already = entries.some(function (e) { return e.name.toLowerCase() === game.name.toLowerCase(); });
    var rank = null;
    if (!already) {
      entries.push({ name: game.name, score: score, total: total, time: timeSec, date: new Date().toISOString(), id: 'e' + Date.now() });
      saveBoard(key, entries);
      var sorted = sortBoard(entries);
      for (var i = 0; i < sorted.length; i++) {
        if (sorted[i].name.toLowerCase() === game.name.toLowerCase() && sorted[i].score === score) { rank = i + 1; break; }
      }
    } else {
      var s2 = sortBoard(entries);
      for (var j = 0; j < s2.length; j++) {
        if (s2[j].name.toLowerCase() === game.name.toLowerCase()) { rank = j + 1; break; }
      }
    }
    game.rank = rank;
    game.counted = !already;
    game.totalPlayers = sortBoard(entries).length;
    $('result-note').hidden = already ? false : true;

    $('result-sprout').innerHTML = sproutSVG('cheer');
    $('result-sprout').className = 'result-sprout guide-celebrate';
    $('result-bubble-text').textContent = '🏆 We made it, ' + game.name + '!';
    $('result-congrats').textContent = 'Congratulations, ' + game.name + '!';
    $('result-title').textContent = scoreTitle(pct);
    $('result-title').classList.remove('pop');
    void $('result-title').offsetWidth;
    $('result-title').classList.add('pop');
    $('result-message').textContent = scoreMessage(pct);
    if (pct >= 60) burstConfetti(pct >= 90 ? 90 : 50);
    $('ring-pct').textContent = pct + '%';
    $('ring-sub').textContent = score + ' out of ' + total;
    $('result-score').textContent = 'You got ' + score + ' out of ' + total + ' right';
    $('result-meta').textContent = 'Rank #' + rank + ' of ' + game.totalPlayers + '  ●  ⏱ ' + fmtTime(timeSec);
    $('result-prize').textContent = (key ? 'Event leaderboard: ' + key + '. ' : 'Open leaderboard. ') +
      (game.counted
        ? 'This was your first completed attempt, so it counts for prizes.'
        : 'You have played before, so your first completed attempt is the one that counts for prizes. This score is just for fun.');
    $('result-top').hidden = rank !== 1;
    // what the player learned: one takeaway per question just played
    var learnedList = $('learned-list');
    learnedList.innerHTML = '';
    game.qids.forEach(function (qid) {
      var qq = byId[qid];
      if (qq && qq.takeaway) {
        var li = document.createElement('li');
        li.textContent = qq.takeaway;
        learnedList.appendChild(li);
      }
    });
    $('learned').hidden = learnedList.children.length === 0;
    renderMiniBoard($('result-board-list'), $('result-board-count'), key, game.name, 5);
    $('result-board-event').hidden = !key;
    if (key) $('result-board-event').textContent = 'Event: ' + key;
    show('screen-result');
    // animate the ring
    var C = 414.7;
    var fill = $('ring-fill');
    fill.style.strokeDashoffset = C;
    requestAnimationFrame(function () {
      requestAnimationFrame(function () { fill.style.strokeDashoffset = C * (1 - pct / 100); });
    });
    drawScorePhoto();
  }

  /* ---------- score photo (canvas, 1080x1350) ---------- */
  function roundRectPath(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  function drawSproutCanvas(ctx, cx, cy, s) {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);
    ctx.translate(-110, -110);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    // feet
    ctx.fillStyle = '#ffb800'; ctx.strokeStyle = '#06351f'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(78, 196, 17, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(142, 196, 17, 9, 0, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // wings
    ctx.fillStyle = '#8fd14f';
    ctx.beginPath(); ctx.moveTo(54, 108); ctx.bezierCurveTo(28, 88, 6, 104, 16, 128); ctx.bezierCurveTo(24, 146, 48, 142, 58, 126); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(166, 108); ctx.bezierCurveTo(192, 88, 214, 104, 204, 128); ctx.bezierCurveTo(196, 146, 172, 142, 162, 126); ctx.closePath(); ctx.fill(); ctx.stroke();
    // arms (right raised, waving)
    ctx.strokeStyle = '#2e7d32'; ctx.lineWidth = 13;
    ctx.beginPath(); ctx.moveTo(62, 138); ctx.bezierCurveTo(50, 150, 46, 162, 48, 174); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(158, 138); ctx.bezierCurveTo(176, 122, 186, 102, 184, 84); ctx.stroke();
    ctx.fillStyle = '#63c20e'; ctx.strokeStyle = '#06351f'; ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(48, 178, 10, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.arc(184, 78, 11, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // body + belly
    ctx.fillStyle = '#63c20e'; ctx.strokeStyle = '#06351f'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(110, 124, 66, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#dff2c2';
    ctx.beginPath(); ctx.ellipse(110, 160, 34, 24, 0, 0, Math.PI * 2); ctx.fill();
    // sprout leaves on top
    ctx.strokeStyle = '#2e7d32'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(110, 62); ctx.lineTo(110, 34); ctx.stroke();
    ctx.fillStyle = '#2e7d32'; ctx.strokeStyle = '#06351f'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.ellipse(84, 36, 26, 12, -0.49, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.fillStyle = '#8fd14f';
    ctx.beginPath(); ctx.ellipse(136, 36, 26, 12, 0.49, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    // cheeks (canvas version: #e8a87c)
    ctx.fillStyle = '#e8a87c';
    ctx.beginPath(); ctx.arc(66, 144, 9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(154, 144, 9, 0, Math.PI * 2); ctx.fill();
    // sunglasses
    ctx.fillStyle = '#06351f';
    roundRectPath(ctx, 62, 104, 46, 30, 15); ctx.fill();
    roundRectPath(ctx, 112, 104, 46, 30, 15); ctx.fill();
    ctx.strokeStyle = '#06351f'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(108, 118); ctx.lineTo(112, 118); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(70, 110, 12, 7);
    ctx.fillRect(120, 110, 12, 7);
    // smile
    ctx.strokeStyle = '#06351f'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.moveTo(88, 146); ctx.quadraticCurveTo(110, 160, 132, 146); ctx.stroke();
    ctx.restore();
  }
  function drawStar(ctx, cx, cy, r) {
    ctx.beginPath();
    for (var i = 0; i < 8; i++) {
      var ang = (i * Math.PI) / 4 - Math.PI / 2;
      var rad = i % 2 === 0 ? r : r * 0.28;
      var x = cx + Math.cos(ang) * rad, y = cy + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.fillStyle = '#ffb800';
    ctx.fill();
    ctx.strokeStyle = '#06351f'; ctx.lineWidth = 3; ctx.stroke();
  }
  function wrapText(ctx, text, maxWidth) {
    var words = String(text).split(' ');
    var lines = [], line = '';
    words.forEach(function (w) {
      var test = line ? line + ' ' + w : w;
      if (ctx.measureText(test).width > maxWidth && line) { lines.push(line); line = w; }
      else { line = test; }
    });
    if (line) lines.push(line);
    return lines;
  }
  function strongestTopic() {
    var counts = {};
    game.done.forEach(function (d) {
      if (!d.correct) return;
      var q = byId[d.qid];
      var c = q ? (q.category || q.topic || '') : '';
      if (c) counts[c] = (counts[c] || 0) + 1;
    });
    var best = '', bestN = 0;
    Object.keys(counts).forEach(function (c) { if (counts[c] > bestN) { bestN = counts[c]; best = c; } });
    return best ? 'Strongest topic: ' + best + '.' : 'Every small choice adds up.';
  }
  function drawScorePhoto() {
    var c = $('score-photo');
    var ctx = c.getContext('2d');
    var W = 1080, H = 1350;
    var status = $('photo-status');
    // background + halftone dots
    ctx.fillStyle = '#f1eedb'; ctx.fillRect(0, 0, W, H);
    ctx.fillStyle = 'rgba(18,53,40,0.08)';
    for (var x = 22; x < W; x += 44) for (var y = 22; y < H; y += 44) {
      ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
    }
    // confetti
    var confCols = ['#d9a441', '#8fb996', '#ffb800', '#63c20e'];
    for (var ci = 0; ci < 28; ci++) {
      ctx.fillStyle = confCols[ci % confCols.length];
      ctx.save();
      ctx.translate(Math.random() * W, Math.random() * 420);
      ctx.rotate(Math.random() * Math.PI);
      ctx.fillRect(-6, -3, 12, 6);
      ctx.restore();
    }
    // white card with hard shadow
    ctx.fillStyle = '#06351f';
    roundRectPath(ctx, 72, 58, 968, 1252, 52); ctx.fill();
    ctx.fillStyle = '#ffffff';
    roundRectPath(ctx, 56, 40, 968, 1252, 52); ctx.fill();
    ctx.strokeStyle = '#06351f'; ctx.lineWidth = 9;
    roundRectPath(ctx, 56, 40, 968, 1252, 52); ctx.stroke();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'alphabetic';
    // amber pill
    ctx.font = '800 32px "Avenir Next", "Helvetica Neue", "Segoe UI", system-ui, sans-serif';
    var pillText = 'THE ENVIRONMENT QUIZ';
    var pillW = ctx.measureText(pillText).width + 64;
    ctx.fillStyle = '#ffb800';
    roundRectPath(ctx, 540 - pillW / 2, 88, pillW, 64, 32); ctx.fill();
    ctx.fillStyle = '#06351f';
    ctx.fillText(pillText, 540, 130);
    // congratulations + name + title
    ctx.fillStyle = '#5c6b5a'; ctx.font = '400 44px "Avenir Next", "Helvetica Neue", "Segoe UI", system-ui, sans-serif';
    ctx.fillText('Congratulations,', 540, 215);
    var nameSize = 78;
    ctx.font = '900 ' + nameSize + 'px "Avenir Next", "Helvetica Neue", "Segoe UI", system-ui, sans-serif';
    while (ctx.measureText(game.name).width > 880 && nameSize > 40) {
      nameSize -= 4;
      ctx.font = '900 ' + nameSize + 'px "Avenir Next", "Helvetica Neue", "Segoe UI", system-ui, sans-serif';
    }
    ctx.fillStyle = '#06351f';
    ctx.fillText(game.name, 540, 305);
    var title = scoreTitle(game.pct).toUpperCase();
    var titleSize = 104;
    ctx.font = '900 ' + titleSize + 'px "Avenir Next", "Helvetica Neue", "Segoe UI", system-ui, sans-serif';
    while (ctx.measureText(title).width > 880 && titleSize > 56) {
      titleSize -= 4;
      ctx.font = '900 ' + titleSize + 'px "Avenir Next", "Helvetica Neue", "Segoe UI", system-ui, sans-serif';
    }
    ctx.lineWidth = 14; ctx.strokeStyle = '#06351f'; ctx.lineJoin = 'round';
    ctx.strokeText(title, 540, 420);
    ctx.fillStyle = '#4da50c';
    ctx.fillText(title, 540, 420);
    // Sprout + star badge flanking the ring
    drawSproutCanvas(ctx, 196, 648, 0.92);
    drawStar(ctx, 884, 648, 38);
    // central score ring
    var cx = 540, cy = 700, r = 196;
    ctx.lineWidth = 44; ctx.strokeStyle = '#e3f0d2';
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#ffb800'; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * game.pct / 100)); ctx.stroke();
    ctx.fillStyle = '#06351f'; ctx.font = '900 118px "Avenir Next", "Helvetica Neue", "Segoe UI", system-ui, sans-serif';
    ctx.fillText(game.pct + '%', cx, cy + 42);
    ctx.fillStyle = '#5c6b5a'; ctx.font = '700 42px "Avenir Next", "Helvetica Neue", "Segoe UI", system-ui, sans-serif';
    ctx.fillText(game.score + ' out of ' + game.mode, cx, cy + 112);
    // rank / time pill
    var rankText = 'Rank #' + game.rank + ' of ' + game.totalPlayers + '   •   ' + fmtTime(game.timeSec);
    ctx.font = '700 38px "Avenir Next", "Helvetica Neue", "Segoe UI", system-ui, sans-serif';
    var rankW = ctx.measureText(rankText).width + 72;
    ctx.fillStyle = '#e3f0d2';
    roundRectPath(ctx, 540 - rankW / 2, 926, rankW, 68, 34); ctx.fill();
    ctx.fillStyle = '#06351f';
    ctx.fillText(rankText, 540, 972);
    // category message (max 3 lines)
    ctx.fillStyle = '#2c4a3a'; ctx.font = '400 37px "Avenir Next", "Helvetica Neue", "Segoe UI", system-ui, sans-serif';
    var msgLines = wrapText(ctx, strongestTopic(), 880).slice(0, 3);
    msgLines.forEach(function (ln, i) { ctx.fillText(ln, 540, 1045 + i * 48); });
    // bottom dark band (clipped to the card)
    ctx.save();
    roundRectPath(ctx, 56, 40, 968, 1252, 52); ctx.clip();
    ctx.fillStyle = '#06351f';
    ctx.fillRect(56, 1150, 968, 142);
    ctx.fillStyle = '#ffffff'; ctx.font = '700 42px "Avenir Next", "Helvetica Neue", "Segoe UI", system-ui, sans-serif';
    ctx.fillText('How green is your brain?', 540, 1208);
    ctx.fillStyle = '#ffb800'; ctx.font = '400 30px "Avenir Next", "Helvetica Neue", "Segoe UI", system-ui, sans-serif';
    var link = gameLink();
    while (ctx.measureText(link).width > 840) link = link.slice(0, -4);
    ctx.fillText(link, 540, 1258);
    ctx.restore();
    // show it
    $('score-photo-img').src = c.toDataURL('image/png');
    if (status) status.textContent = '';
  }

  function shareCaption() {
    return 'I scored ' + game.score + ' out of ' + game.mode + ' in the Environment Quiz and earned the title "' + scoreTitle(game.pct) + '"! How green is your brain? Play here: ' + gameLink();
  }

  function photoBlob(cb) {
    $('score-photo').toBlob(function (b) { cb(b); }, 'image/png');
  }

  function sharePhotoWhatsApp() {
    var status = $('share-status');
    photoBlob(function (blob) {
      if (!blob) { status.textContent = 'Could not make the photo. Try saving it instead.'; return; }
      var file = new File([blob], 'environment-quiz-score.png', { type: 'image/png' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        navigator.share({ files: [file], text: shareCaption() })
          .then(function () { status.textContent = 'Shared!'; })
          .catch(function () { status.textContent = ''; });
      } else {
        // fallback: download the photo and copy the caption
        downloadBlob(blob, 'environment-quiz-score.png');
        copyText(shareCaption());
        status.textContent = 'Your score photo is saved and the caption with the game link is copied. Open WhatsApp, attach the photo, and paste the caption.';
      }
    });
  }
  function downloadBlob(blob, name) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = name;
    document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function copyText(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(function () {});
    } else {
      var ta = document.createElement('textarea');
      ta.value = text; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e) {}
      ta.remove();
    }
  }
  function shareMessageWhatsApp() {
    var url = 'https://wa.me/?text=' + encodeURIComponent(shareCaption());
    window.open(url, '_blank');
  }

  /* ---------- leaderboard ---------- */
  var boardTab = 'open'; // 'open' | 'event'
  var organiserOpen = false;

  function currentBoardKey() {
    if (boardTab === 'event') {
      var last = loadJSON(LS_LAST, {});
      return boardKey(last.code || (game ? game.code : ''));
    }
    return '';
  }

  function boardRowHTML(e, i, highlightName) {
    var hl = highlightName && e.name.toLowerCase() === highlightName.toLowerCase();
    var rankCls = i === 0 ? ' r1' : (i === 1 ? ' r2' : (i === 2 ? ' r3' : ''));
    return '<div class="board-row' + (hl ? ' highlight' : '') + '">' +
      '<span class="board-rank' + rankCls + '">#' + (i + 1) + '</span>' +
      '<span class="board-name">' + esc(e.name) + '<small>' + esc(new Date(e.date).toLocaleDateString()) + ' · ' + fmtTime(e.time) + '</small></span>' +
      '<span class="board-score">' + e.score + '<small>/' + e.total + '</small></span>' +
      (organiserOpen ? '<button class="board-remove" data-id="' + e.id + '">Remove</button>' : '') +
      '</div>';
  }

  function renderMiniBoard(listEl, countEl, key, highlightName, limit) {
    var entries = sortBoard(loadBoard(key));
    var shown = entries.slice(0, limit || 5);
    listEl.innerHTML = '';
    if (!entries.length) {
      listEl.innerHTML = '<p class="board-empty">🏆 No scores yet. Be the first name on the board.</p>';
    } else {
      shown.forEach(function (e, i) {
        listEl.innerHTML += boardRowHTML(e, i, highlightName);
      });
    }
    var n = entries.length;
    countEl.textContent = n === 0 ? '' : '👥 ' + n + (n === 1 ? ' person has' : ' people have') + ' played so far';
  }

  function renderBoard() {
    var key = currentBoardKey();
    $('tab-open').classList.toggle('active', boardTab === 'open');
    $('tab-event').classList.toggle('active', boardTab === 'event');
    $('board-code-line').hidden = boardTab !== 'event';
    if (boardTab === 'event') $('board-code').textContent = key || '(no event code yet — play with a code to start one)';
    var entries = sortBoard(loadBoard(key));
    var list = $('board-list');
    list.innerHTML = '';
    if (!entries.length) {
      list.innerHTML = '<p class="board-empty">🏆 No scores yet. Be the first name on the board.</p>';
    }
    entries.forEach(function (e, i) {
      list.innerHTML += boardRowHTML(e, i, null);
    });
    var n = entries.length;
    $('board-count').textContent = n === 0 ? '' : '👥 ' + n + (n === 1 ? ' person has' : ' people have') + ' played so far';
    if (organiserOpen) {
      var btns = list.querySelectorAll('.board-remove');
      for (var b = 0; b < btns.length; b++) {
        btns[b].addEventListener('click', function (ev) {
          var id = ev.currentTarget.getAttribute('data-id');
          var es = loadBoard(key).filter(function (e) { return e.id !== id; });
          saveBoard(key, es);
          renderBoard();
        });
      }
    }
    renderOrganiserStats(key, entries);
  }

  function renderOrganiserStats(key, entries) {
    var el = $('organiser-stats');
    if (!entries.length) { el.innerHTML = '<p>No scores on this board yet.</p>'; return; }
    var total = entries.length;
    var avg = (entries.reduce(function (s, e) { return s + e.score; }, 0) / total).toFixed(1);
    var best = sortBoard(entries)[0];
    el.innerHTML = '<p><b>Participants:</b> ' + total + '</p>' +
      '<p><b>Completions:</b> ' + total + '</p>' +
      '<p><b>Average score:</b> ' + avg + ' out of ' + entries[0].total + '</p>' +
      '<p><b>Top scorer:</b> ' + esc(best.name) + ' — ' + best.score + ' / ' + best.total + '</p>';
  }

  function downloadCSV() {
    var key = currentBoardKey();
    var entries = sortBoard(loadBoard(key));
    if (!entries.length) return;
    var rows = [['Rank', 'Name', 'Score', 'Total', 'Time (sec)', 'Date']];
    entries.forEach(function (e, i) {
      rows.push([i + 1, e.name, e.score, e.total, Math.round(e.time), e.date]);
    });
    var csv = rows.map(function (r) {
      return r.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(',');
    }).join('\n');
    downloadBlob(new Blob([csv], { type: 'text/csv' }), 'environment-quiz-' + (key || 'open') + '-results.csv');
  }

  /* ---------- wire up ---------- */
  function init() {
    buildSky();
    buildTicker($('ticker-track-1'));
    buildTicker($('ticker-track-2'));
    $('welcome-sprout').innerHTML = sproutSVG('wave');
    $('welcome-sprout').classList.add('guide-arrive');
    setTimeout(function () {
      var w = $('welcome-sprout');
      if (w) { w.classList.remove('guide-arrive'); w.classList.add('guide-hover'); }
    }, 1200);
    $('how-sprout').innerHTML = sproutSVG('think');
    $('foot-sprout').innerHTML = sproutSVG('proud');
    $('name-sprout').innerHTML = sproutSVG('think');
    renderMiniBoard($('welcome-board-list'), $('welcome-board-count'), '', null, 5);

    loadBank().then(function () {
      var saved = loadJSON(LS_PROGRESS, null);
      if (saved && !saved.finished && saved.qids && saved.done.length < saved.qids.length) {
        var rl = document.querySelector('#screen-welcome .fine #resume-btn');
        if (rl) rl.parentElement.hidden = false;
      }
      startTeaser();
    });

    $('choose-10').addEventListener('click', function () { chooseMode(10); });
    $('choose-20').addEventListener('click', function () { chooseMode(20); });
    $('welcome-sprout').addEventListener('click', function () { advanceTeaser(); });
    $('welcome-sprout').addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); advanceTeaser(); }
    });
    var resumeBtn = document.querySelector('#resume-btn');
    if (resumeBtn) resumeBtn.addEventListener('click', resumeGame);
    $('board-link').addEventListener('click', function () { boardTab = 'open'; renderBoard(); show('screen-board'); });

    var backs = document.querySelectorAll('[data-back]');
    for (var i = 0; i < backs.length; i++) {
      backs[i].addEventListener('click', function (ev) {
        if (ev.currentTarget.getAttribute('data-back') === 'welcome') {
          renderMiniBoard($('welcome-board-list'), $('welcome-board-count'), '', null, 5);
          show('screen-welcome');
        }
      });
    }

    $('nickname').addEventListener('input', updateNameSprout);
    $('mode-10').addEventListener('click', function () { pendingMode = 10; setModeButtons(); });
    $('mode-20').addEventListener('click', function () { pendingMode = 20; setModeButtons(); });
    setModeButtons();

    $('start-btn').addEventListener('click', function () {
      var name = $('nickname').value.trim();
      if (!name) { $('name-error').hidden = false; $('nickname').focus(); return; }
      $('name-error').hidden = true;
      var code = $('event-code').value.trim().toUpperCase();
      saveJSON(LS_LAST, { name: name, code: code });
      startGame(pendingMode, name, code);
    });

    $('bonus-btn').addEventListener('click', showBonus);
    $('next-btn').addEventListener('click', nextQuestion);
    $('bonus-next-btn').addEventListener('click', nextQuestion);

    $('share-wa-btn').addEventListener('click', sharePhotoWhatsApp);
    $('save-photo-btn').addEventListener('click', function () {
      photoBlob(function (blob) {
        if (blob) { downloadBlob(blob, 'environment-quiz-score.png'); $('share-status').textContent = 'Photo saved.'; }
      });
    });
    $('share-msg-btn').addEventListener('click', shareMessageWhatsApp);
    $('play-again-btn').addEventListener('click', function () {
      try { localStorage.removeItem(LS_PROGRESS); } catch (e) {}
      game = null;
      renderMiniBoard($('welcome-board-list'), $('welcome-board-count'), '', null, 5);
      show('screen-welcome');
    });
    $('view-board-btn').addEventListener('click', function () {
      renderMiniBoard($('welcome-board-list'), $('welcome-board-count'), '', null, 5);
      show('screen-welcome');
    });

    $('tab-open').addEventListener('click', function () { boardTab = 'open'; renderBoard(); });
    $('tab-event').addEventListener('click', function () { boardTab = 'event'; renderBoard(); });
    $('organiser').addEventListener('toggle', function (ev) {
      organiserOpen = ev.target.open;
      renderBoard();
    });
    $('csv-btn').addEventListener('click', downloadCSV);
    $('clear-btn').addEventListener('click', function () {
      if (confirm('Clear all scores on this board? This cannot be undone.')) {
        saveBoard(currentBoardKey(), []);
        renderBoard();
      }
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
