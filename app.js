/* Environment Quiz — standalone static version. No server, no external calls. */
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
    if (sec < 60) return sec + ' sec';
    var m = Math.floor(sec / 60), s = sec % 60;
    return m + ' min ' + s + ' sec';
  }
  function gameLink() {
    return location.href.split('#')[0].split('?')[0];
  }

  /* ---------- screens ---------- */
  function show(id) {
    var screens = document.querySelectorAll('.screen');
    for (var i = 0; i < screens.length; i++) screens[i].classList.remove('active');
    $(id).classList.add('active');
    window.scrollTo(0, 0);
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

  /* ---------- draw questions ---------- */
  function drawQuestions(mode) {
    var perCat = mode === 20 ? 2 : 1;
    var usage = loadJSON(LS_USAGE, {});
    var picked = [];
    BANK.categories.forEach(function (cat) {
      var pool = BANK.questions.filter(function (q) { return q.category === cat; });
      pool.sort(function (a, b) { return (usage[a.id] || 0) - (usage[b.id] || 0); });
      // prefer least-used: choose from the least-used half of the pool
      var shortlist = pool.slice(0, Math.max(perCat * 2, Math.ceil(pool.length / 2)));
      var chosen = shuffle(shortlist).slice(0, perCat);
      chosen.forEach(function (q) { picked.push(q.id); });
    });
    return shuffle(picked);
  }

  /* ---------- game setup ---------- */
  var pendingMode = 10;

  function chooseMode(mode) {
    pendingMode = mode;
    $('mode-line').textContent = mode === 10
      ? 'You picked the quick game — 10 questions.'
      : 'You picked the full game — 20 questions.';
    var last = loadJSON(LS_LAST, {});
    if (last.name) $('nickname').value = last.name;
    if (last.code) $('event-code').value = last.code;
    show('screen-name');
    setTimeout(function () { $('nickname').focus(); }, 100);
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

  function renderQuestion() {
    var q = byId[game.qids[game.done.length]];
    var total = game.qids.length;
    $('q-progress').textContent = 'Question ' + (game.done.length + 1) + ' of ' + total;
    $('score-counter').textContent = 'Score: ' + game.done.filter(function (d) { return d.correct; }).length;
    $('progress-fill').style.width = Math.round((game.done.length / total) * 100) + '%';
    updateGrowth();
    setMascot('neutral');
    // replay the question entrance animation
    var gs = $('screen-game');
    gs.classList.remove('q-enter');
    void gs.offsetWidth;
    gs.classList.add('q-enter');
    $('q-text').textContent = q.question;
    $('feedback').hidden = true;
    $('bonus-box').hidden = true;
    $('bonus-feedback').hidden = true;
    $('bonus-next-btn').hidden = true;
    bonusState = null;

    var opts = shuffledOptions(q);
    var box = $('options');
    box.innerHTML = '';
    opts.forEach(function (opt, i) {
      var btn = document.createElement('button');
      btn.className = 'opt';
      btn.innerHTML = '<span class="badge ' + BADGE_CLASS[i] + '">' + LETTERS[i] + '</span><span>' + esc(opt.text) + '</span>';
      btn.addEventListener('click', function () { answerQuestion(q, opt, btn); });
      box.appendChild(btn);
    });
  }

  function answerQuestion(q, opt, btn) {
    var buttons = document.querySelectorAll('#options .opt');
    for (var i = 0; i < buttons.length; i++) buttons[i].disabled = true;
    var correct = !!opt.correct;
    btn.classList.add(correct ? 'correct' : 'wrong');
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
    setMascot(correct ? 'happy' : 'sad');
    if (correct && game.streak >= 3) burstConfetti(20 + game.streak * 6);
    // record usage so future games prefer least-used questions
    var usage = loadJSON(LS_USAGE, {});
    usage[q.id] = (usage[q.id] || 0) + 1;
    saveJSON(LS_USAGE, usage);
    saveProgress();

    $('score-counter').textContent = 'Score: ' + game.done.filter(function (d) { return d.correct; }).length;
    var verdict = correct ? 'Correct!' : 'Not quite.';
    if (correct && game.streak >= 3) verdict += ' That is ' + game.streak + ' in a row!';
    $('feedback-verdict').textContent = verdict;
    $('feedback-verdict').className = correct ? 'good' : 'bad';
    $('feedback-correct').textContent = 'Answer: ' + q.correctAnswer;
    $('feedback-why').textContent = q.explanation;
    var src = $('feedback-source');
    if (q.sourceUrl) {
      src.innerHTML = 'Source: <a href="' + esc(q.sourceUrl) + '" target="_blank" rel="noopener">' + esc(q.sourceName || q.sourceUrl) + '</a>';
    } else {
      src.textContent = 'Source: ' + (q.sourceName || '');
    }
    $('feedback').hidden = false;
    $('bonus-btn').style.display = q.bonus ? '' : 'none';
    $('next-btn').textContent = game.done.length >= game.qids.length ? 'See my result \u2192' : 'Next \u2192';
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
      btn.innerHTML = '<span class="badge ' + BADGE_CLASS[i] + '">' + LETTERS[i] + '</span><span>' + esc(opt.text) + '</span>';
      btn.addEventListener('click', function () { answerBonus(opt, btn); });
      box.appendChild(btn);
    });
    $('bonus-box').hidden = false;
    $('bonus-btn').style.display = 'none';
  }

  function answerBonus(opt, btn) {
    if (!bonusState || bonusState.answered) return;
    bonusState.answered = true;
    var buttons = document.querySelectorAll('#bonus-options .opt');
    for (var i = 0; i < buttons.length; i++) buttons[i].disabled = true;
    var q = byId[game.qids[game.done.length - 1]];
    btn.classList.add(opt.correct ? 'correct' : 'wrong');
    if (!opt.correct) {
      for (var j = 0; j < buttons.length; j++) {
        if (buttons[j].textContent.indexOf(q.bonus.correctAnswer) !== -1) buttons[j].classList.add('correct');
        else buttons[j].classList.add('dim');
      }
    }
    var fb = $('bonus-feedback');
    fb.textContent = opt.correct
      ? 'Bonus right! The answer is ' + q.bonus.correctAnswer + '.'
      : 'Bonus answer: ' + q.bonus.correctAnswer + '.';
    fb.hidden = false;
    $('bonus-next-btn').hidden = false;
  }

  function nextQuestion() {
    if (game.done.length >= game.qids.length) { finishGame(); return; }
    renderQuestion();
  }

  /* ---------- delightful touches: sprout, mascot, confetti ---------- */
  var MOUTHS = {
    neutral: 'M16 31 L32 31',
    happy: 'M15 29 Q24 38 33 29',
    sad: 'M15 34 Q24 27 33 34'
  };
  function setMascot(mood) {
    var m = $('mini-mascot');
    if (!m) return;
    m.classList.remove('happy', 'sad');
    if (mood === 'happy' || mood === 'sad') m.classList.add(mood);
    var mouth = $('mini-mouth');
    if (mouth) mouth.setAttribute('d', MOUTHS[mood] || MOUTHS.neutral);
  }
  function updateGrowth() {
    if (!game) return;
    var total = game.qids.length;
    var frac = total ? game.done.length / total : 0;
    var stem = $('growth-stem');
    if (stem) stem.style.height = (14 + frac * 44) + 'px';
    var l1 = $('growth-leaf1'), l2 = $('growth-leaf2'), bloom = $('growth-bloom');
    if (l1) l1.classList.toggle('on', true); // seedling leaves show from the start
    if (l2) l2.classList.toggle('on', frac >= 0.5);
    if (bloom) bloom.classList.toggle('on', frac >= 1);
    var label = $('growth-label');
    if (label) label.textContent = frac >= 1 ? 'Your sprout bloomed!' : 'Your sprout is growing';
  }
  var CONFETTI_COLORS = ['#FDB813', '#5AB01A', '#023021', '#35700F', '#F4F1E6'];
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
    if (pct >= 75) return 'Great going!';
    if (pct >= 60) return 'Good effort!';
    if (pct >= 40) return 'Keep growing!';
    return 'Curious Beginner';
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
    $('result-note').hidden = already ? false : true;

    $('result-title').textContent = scoreTitle(pct);
    $('result-title').classList.remove('pop');
    void $('result-title').offsetWidth;
    $('result-title').classList.add('pop');
    if (pct >= 60) burstConfetti(pct >= 90 ? 90 : 50);
    setMascot(pct >= 60 ? 'happy' : 'neutral');
    updateGrowth();
    $('ring-pct').textContent = pct + '%';
    $('result-score').textContent = 'You got ' + score + ' out of ' + total + ' right';
    $('result-meta').textContent = 'Time: ' + fmtTime(timeSec) + '  \u00b7  Rank #' + rank + ' on the ' + (key ? 'event board' : 'open board');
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

  /* ---------- score photo (canvas) ---------- */
  function drawScorePhoto() {
    var c = $('score-photo');
    var ctx = c.getContext('2d');
    var W = 1080, H = 1080;
    // background
    ctx.fillStyle = '#F4F1E6'; ctx.fillRect(0, 0, W, H);
    // dots
    ctx.fillStyle = 'rgba(2,48,33,0.08)';
    for (var x = 40; x < W; x += 60) for (var y = 40; y < H; y += 60) {
      ctx.beginPath(); ctx.arc(x, y, 4, 0, Math.PI * 2); ctx.fill();
    }
    // gold pill
    ctx.fillStyle = '#FDB813';
    roundRect(ctx, 290, 70, 500, 72, 36); ctx.fill();
    ctx.fillStyle = '#023021'; ctx.font = '800 34px sans-serif'; ctx.textAlign = 'center';
    ctx.fillText('THE ENVIRONMENT QUIZ', W / 2, 118);
    // sprout mascot
    ctx.fillStyle = '#5AB01A';
    ctx.beginPath(); ctx.arc(W / 2, 260, 74, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#023021'; ctx.lineWidth = 5; ctx.stroke();
    ctx.fillStyle = '#35700F';
    ctx.beginPath(); ctx.ellipse(W / 2 - 46, 196, 34, 14, -0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5AB01A';
    ctx.beginPath(); ctx.ellipse(W / 2 + 46, 196, 34, 14, 0.5, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#023021';
    roundRect(ctx, W / 2 - 56, 244, 42, 24, 12); ctx.fill();
    roundRect(ctx, W / 2 + 14, 244, 42, 24, 12); ctx.fill();
    ctx.beginPath(); ctx.arc(W / 2, 292, 22, 0.15 * Math.PI, 0.85 * Math.PI); ctx.stroke();
    // name + title
    ctx.fillStyle = '#023021'; ctx.font = '900 64px sans-serif';
    ctx.fillText(game.name, W / 2, 430);
    ctx.fillStyle = '#35700F'; ctx.font = '900 76px sans-serif';
    ctx.fillText(scoreTitle(game.pct), W / 2, 530);
    // ring
    var cx = W / 2, cy = 690, r = 130;
    ctx.lineWidth = 26; ctx.strokeStyle = '#E8F3E5';
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    ctx.strokeStyle = '#5AB01A'; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * game.pct / 100)); ctx.stroke();
    ctx.fillStyle = '#023021'; ctx.font = '900 84px sans-serif';
    ctx.fillText(game.pct + '%', cx, cy + 30);
    // details
    ctx.font = '700 40px sans-serif';
    ctx.fillText(game.score + ' out of ' + game.mode + ' right', W / 2, 900);
    ctx.font = '400 34px sans-serif'; ctx.fillStyle = '#1F2A24';
    ctx.fillText('Rank #' + game.rank + '  \u00b7  ' + fmtTime(game.timeSec), W / 2, 956);
    ctx.fillStyle = '#35700F'; ctx.font = '700 30px sans-serif';
    ctx.fillText(gameLink(), W / 2, 1020);
    // show it
    $('score-photo-img').src = c.toDataURL('image/png');
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function shareCaption() {
    return 'I scored ' + game.score + ' out of ' + game.mode + ' (' + game.pct + '%) on the Environment Quiz — ' + scoreTitle(game.pct) + ' Play it here: ' + gameLink();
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
        status.textContent = 'Photo saved. Caption copied — paste it with the photo in WhatsApp.';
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
      list.innerHTML = '<p class="board-empty">No scores yet. Be the first to play!</p>';
    }
    entries.forEach(function (e, i) {
      var row = document.createElement('div');
      row.className = 'board-row';
      row.innerHTML = '<span class="board-rank">#' + (i + 1) + '</span>' +
        '<span class="board-name">' + esc(e.name) + '<small>' + e.score + ' / ' + e.total + ' &middot; ' + fmtTime(e.time) + ' &middot; ' + new Date(e.date).toLocaleDateString() + '</small></span>' +
        '<span class="board-score">' + e.score + '</span>' +
        (organiserOpen ? '<button class="board-remove" data-id="' + e.id + '">Remove</button>' : '');
      list.appendChild(row);
    });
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
    downloadBlob(new Blob([csv], { type: 'text/csv' }), 'quiz-scores-' + (key || 'open') + '.csv');
  }

  /* ---------- wire up ---------- */
  function init() {
    loadBank().then(function () {
      var saved = loadJSON(LS_PROGRESS, null);
      if (saved && !saved.finished && saved.qids && saved.done.length < saved.qids.length) {
        $('resume-line').hidden = false;
      }
    });

    $('choose-10').addEventListener('click', function () { chooseMode(10); });
    $('choose-20').addEventListener('click', function () { chooseMode(20); });
    $('resume-btn').addEventListener('click', resumeGame);
    $('board-link').addEventListener('click', function () { boardTab = 'open'; renderBoard(); show('screen-board'); });

    var backs = document.querySelectorAll('[data-back]');
    for (var i = 0; i < backs.length; i++) {
      backs[i].addEventListener('click', function (ev) {
        if (ev.currentTarget.getAttribute('data-back') === 'welcome') show('screen-welcome');
      });
    }

    $('start-btn').addEventListener('click', function () {
      var name = $('nickname').value.trim();
      if (!name) { $('nickname').focus(); $('nickname').placeholder = 'Please enter your name'; return; }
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
      game = null; show('screen-welcome');
    });
    $('view-board-btn').addEventListener('click', function () {
      boardTab = game && game.code ? 'event' : 'open';
      renderBoard(); show('screen-board');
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
