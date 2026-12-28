/* ==========================================================================
   DD PAD (ddpad.html) - a test of live DD input: the judge watches a routine and writes each DD code with a finger or pen,
   without looking down. Reading the ink is in js/ddpad-rules.js; the 3D routine is the Difficulty Trainer's (js/dd-viewer.js).
   ========================================================================== */
(function () {
  'use strict';
  var D = window.DDRules, R = window.DDPadRules, S = window.JudgleStorage, K = S.KEYS, esc = window.JudgleUtils.escapeHtml;
  var $ = function (id) { return document.getElementById(id); };
  var KEEP = 20;                    // routines kept on this device, with their ink
  var END_MS = 1500;                // the last skill is written: finish this long after the finger lifts
  var END_WAIT_MS = 2500;           // it isn't written yet: finish this long after it lands
  var TEACH_EACH = 2, TEACH_PAUSE_MS = 700;
  var SAY = { '-': ['A dash', 'no twist'], '1': ['1', 'half twist'], '2': ['2', ''], '3': ['3', ''], '4': ['4', ''], '5': ['5', ''], 'o': ['Tuck', 'your circle'], '<': ['Pike', 'however you write it'], '/': ['Straight', 'your stroke'] };

  var prefs = S.getJSON(K.ddPadPrefs, null) || {}, marks = list(K.ddPadMarks), tries = list(K.ddPadTries);
  var reader = null, viewer = null;
  var run = null;                   // while writing: { mode: 'routine' | 'teach', entries, strokes, ... }
  var done = null;                  // the routine being reviewed
  function list(key) { var v = S.getJSON(key, []); return Array.isArray(v) ? v : []; }

  // The reader knows the standard marks, the ones taught, and the ones in the routines already written and checked.
  function ready() { var own = R.learn(tries, marks); reader = R.reader(marks.concat(own)); return own.length; }

  /* ---------- Setup ---------- */
  $('source').value = prefs.source || 'elite'; $('speed').value = prefs.speed || '1'; $('pause').value = prefs.pause || '400'; $('athlete').value = prefs.athlete || 'female';
  ['source', 'speed', 'pause', 'athlete'].forEach(function (id) {
    $(id).addEventListener('change', function () { prefs[id] = $(id).value; S.setJSON(K.ddPadPrefs, prefs); sync(); });
  });
  function sync() {
    var n = ready();
    $('speedField').classList.toggle('hidden', $('source').value === 'none');
    $('athleteField').classList.toggle('hidden', $('source').value !== 'none');        // a routine from Judgle follows the athlete shown
    $('marksState').textContent = marks.length ? 'Judgle is using your own marks.' + (n ? ' It has also learned from your routines.' : '') : n ? 'Judgle has learned from your routines.' : 'Judgle is using its standard marks.';
    $('btnForget').classList.toggle('hidden', !marks.length);
    showHistory();
  }

  /* ---------- The routine ---------- */
  function pick(level) {
    var pool = R.pool(level), i;
    do { i = pool[Math.floor(Math.random() * pool.length)]; } while (pool.length > 1 && done && done.level === level && done.index === i);
    var els = level === 'club' ? D.realClub(i) : D.realRoutine(i), sex = level === 'elite' && D.realMale(i) || Math.random() < 0.5 ? 'male' : 'female';
    els.forEach(function (el) { el.dd = D.dd('TRA', el); });
    return { index: i, els: els, sex: sex };
  }
  function playRoutine(p, speed) {
    if (!viewer) {
      viewer = window.DDViewer && window.DDViewer.create($('viewerMount'), { fixedView: true });
      if (!viewer) return false;
      window.__ddViewer = viewer;
    }
    var air = D.airTime(D.score('TRA', p.els, { athlete: p.sex }).total, p.sex), look = viewer.randomLook(1 + Math.floor(Math.random() * 999999), p.sex);
    look.easy = true;                                                    // light chest, dark back: the test is the writing
    viewer.load(p.els.map(function (el) { var c = { air: air }; for (var k in el) c[k] = el[k]; return c; }), look, { disc: 'TRA', bounces: true });
    viewer.setSpeed(speed); viewer.resize(); viewer.playAll();
    return true;
  }

  function start() {
    var level = $('source').value, speed = Number($('speed').value);
    $('error').classList.add('hidden');
    sync();                                                               // the routine just checked is learned from
    open({ mode: 'routine', level: level, speed: speed, pause: Number($('pause').value), entries: [], index: null, els: null, athlete: $('athlete').value });
    if (level !== 'none') {
      var p = pick(level); run.index = p.index; run.els = p.els; run.athlete = p.sex;
      if (!playRoutine(p, speed)) {
        close(); $('error').textContent = 'This device can\'t show the 3D routine. Choose Another screen (pad only) instead.'; $('error').classList.remove('hidden');
        return;
      }
    }
  }

  function open(r) {
    run = r; run.strokes = []; run.pen = false; run.down = null; run.lastUp = 0;
    document.body.classList.add('dp-writing');
    $('live').classList.remove('hidden');
    $('viewerMount').classList.toggle('hidden', run.mode === 'teach' || run.level === 'none');
    $('prompt').classList.toggle('hidden', run.mode !== 'teach');
    $('count').textContent = '';
    sizePad();
    run.timer = setInterval(tick, 30);
  }
  function close() {
    clearInterval(run && run.timer); run = null;
    if (viewer) viewer.pause();
    document.body.classList.remove('dp-writing'); $('live').classList.add('hidden');
  }

  /* ---------- The pad ---------- */
  var pad = $('pad'), ctx = pad.getContext('2d'), ink = '#fff';
  function sizePad() {
    var b = $('padBox').getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
    if (!b.width) return;
    pad.width = Math.round(b.width * dpr); pad.height = Math.round(b.height * dpr); ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ink = getComputedStyle(document.documentElement).getPropertyValue('--text-main').trim() || ink;
    redraw();
  }
  function redraw() {
    ctx.clearRect(0, 0, pad.width, pad.height);
    if (run) drawInk(ctx, run.strokes.concat(run.down ? [run.down] : []), 6);
  }
  function drawInk(c, strokes, width) {
    c.strokeStyle = ink; c.lineWidth = width; c.lineCap = c.lineJoin = 'round';
    strokes.forEach(function (s) {
      c.beginPath(); s.pts.forEach(function (p, i) { if (i) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); }); c.stroke();
    });
  }
  function at(e) { var b = pad.getBoundingClientRect(); return [Math.round((e.clientX - b.left) * 10) / 10, Math.round((e.clientY - b.top) * 10) / 10]; }
  pad.addEventListener('pointerdown', function (e) {
    e.preventDefault();
    if (!run) return;
    if (e.pointerType === 'pen' && !run.pen) { run.pen = true; run.down = null; }      // a pen is in use: from here on touches are the hand resting
    if (run.down || run.pen && e.pointerType === 'touch') return;                       // one finger writes; a second touch is a palm
    try { pad.setPointerCapture(e.pointerId); } catch (x) {}
    run.down = { id: e.pointerId, pts: [at(e)], t0: performance.now() };
  });
  pad.addEventListener('pointermove', function (e) {
    if (!run || !run.down || run.down.id !== e.pointerId) return;
    e.preventDefault();
    var pts = run.down.pts, evs = e.getCoalescedEvents ? e.getCoalescedEvents() : [];
    (evs.length ? evs : [e]).forEach(function (v) {
      var p = at(v), q = pts[pts.length - 1];
      if (Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]) >= 2) pts.push(p);
    });
    redraw();
  });
  function up(e) {
    if (!run || !run.down || run.down.id !== e.pointerId) return;
    var s = { pts: run.down.pts, t0: Math.round(run.down.t0), t1: Math.round(performance.now()) };
    run.down = null;
    if (R.isMark(s)) {
      run.strokes.push(s); run.lastUp = performance.now(); run.vt = viewer && run.els ? viewer.time : null;
      run.reading = run.mode === 'routine' ? reader.read(run.strokes) : null;
    }
    redraw();
  }
  pad.addEventListener('pointerup', up); pad.addEventListener('pointercancel', up);
  pad.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  window.addEventListener('resize', sizePad);
  if (window.ResizeObserver) new ResizeObserver(sizePad).observe($('padBox'));
  function buzz(p) { try { if (navigator.vibrate) navigator.vibrate(p); } catch (e) {} }        // no sounds: other judges are working

  // Runs all the time while writing: has the judge paused long enough to end the skill?
  function tick() {
    if (!run) return;
    var quiet = performance.now() - run.lastUp;
    if (run.mode === 'teach') { if (run.strokes.length && !run.down && quiet > TEACH_PAUSE_MS) taught(); return; }
    if (run.strokes.length && !run.down && R.finished(run.reading, quiet, run.pause)) endSkill();
    if (run && run.els && !run.strokes.length && !run.down && viewer.time >= lastLanding()) {
      run.overAt = run.overAt || performance.now();
      var e = run.entries, written = e.length >= run.els.length || e.length && e[e.length - 1].vt > lastLanding() - 0.5;
      if (performance.now() - Math.max(run.overAt, run.lastUp) > (written ? END_MS : END_WAIT_MS)) finish();
    }
  }
  function fmt(tenths) { return (tenths / 10).toFixed(1); }
  function lastLanding() { return viewer.skills[viewer.skills.length - 1].end; }
  function endSkill() {
    var r = run.reading, code = R.codeFor(r);              // blank when it can't be read: the ink is kept to look at afterwards
    run.entries.push({ strokes: run.strokes, code: code, first: code, sure: !!r && r.sure, vt: run.vt });
    buzz(r && r.sure ? 30 : [40, 70, 40]);
    var t = R.totals(run.entries.map(function (x) { return x.code; }), run.athlete), d = t[t.length - 1];
    $('count').textContent = run.entries.length + '  ' + code + (code && !r.sure ? ' ?' : '') + (d.repeatOf >= 0 ? '  repeat' : '') + '  DD ' + fmt(d.sum);
    run.strokes = []; run.reading = null; redraw();
  }

  function finish() {
    if (run.mode === 'teach') { close(); sync(); return; }
    if (run.strokes.length) endSkill();
    var r = run, ends = r.els ? viewer.skills.map(function (s) { return s.end; }) : null;
    close();
    if (!r.entries.length) { $('error').textContent = 'Nothing was written. Tap Start to try again.'; $('error').classList.remove('hidden'); return; }
    done = { id: Date.now(), level: r.level, index: r.index, els: r.els, athlete: r.athlete, speed: r.speed, pause: r.pause, ends: ends, entries: R.rejoin(r.entries, reader) };
    done.count = done.entries.length;
    $('review').classList.remove('hidden');
    render();
    $('review').scrollIntoView({ block: 'start' });
  }

  /* ---------- Review ---------- */
  var asking = -1;                  // the ticked row whose tick was tapped: did the judge write something else?
  function render() {
    var e = done.entries, rows = done.els ? R.lineUp(e.map(function (x) { return x.code; }), done.els, function (i, j) { return e[i].vt - done.ends[j]; })
      : e.map(function (x, i) { return { got: i, want: -1, ok: null }; });
    var html = '<div class="dp-row dp-head"><span></span><span>Your ink</span><span>Read as</span><span>' + (done.els ? 'Answer' : '') + '</span><span class="dp-dd">DD</span><span></span></div>', lags = [], right = 0;
    var dd = R.totals(e.map(function (x) { return x.code; }), done.athlete), nums = {};
    rows.forEach(function (r, n) {
      var num = done.els ? (r.want >= 0 ? r.want + 1 : '+') : n + 1, d = r.got >= 0 ? dd[r.got] : null;
      if (d) nums[r.got] = num;
      var x = r.got >= 0 ? e[r.got] : null, want = r.want >= 0 ? R.short(done.els[r.want]) : '';
      if (r.ok) right++;
      if (x && r.want >= 0 && x.vt !== null) lags.push(Math.max(0, x.vt - done.ends[r.want]) / done.speed);
      var acts = '';
      if (x) {
        if (d.repeatOf >= 0) acts += '<span class="dp-repeat">Repeat of ' + (nums[d.repeatOf] === '+' ? 'an earlier skill' : 'skill ' + nums[d.repeatOf]) + ': ' + fmt(d.full) + ' not counted</span>';
        if (want && !r.ok && x.mine) acts += '<span class="dp-mine">Your mistake: you wrote ' + esc(x.code) + ', it was ' + esc(want) + '</span><button type="button" class="ig-btn" data-act="undo" data-i="' + r.got + '">Undo</button>';
        else if (want && !r.ok) acts += '<button type="button" class="ig-btn" data-act="misread" data-i="' + r.got + '" data-code="' + esc(want) + '">Misread: I wrote ' + esc(want) + '</button>' +
          (x.code ? '<button type="button" class="ig-btn" data-act="mine" data-i="' + r.got + '">My mistake: I wrote ' + esc(x.code) + '</button>' : '');
        if (r.ok && asking === r.got) acts += '<span class="dp-note">Wrote something else? Type what you wrote in the box</span>';
        if (done.els && r.want < 0) acts += (r.got < e.length - 1 ? '<button type="button" class="ig-btn" data-act="join" data-i="' + r.got + '">Join to next</button>' : '') +
          '<button type="button" class="ig-btn" data-act="remove" data-i="' + r.got + '">Remove</button>';
        if (x.code !== x.first) acts += '<span class="dp-note">Judgle first read ' + (x.first ? esc(x.first) : 'nothing') + '</span>';
      } else acts = '<span class="dp-note">Not written</span>';
      html += '<div class="dp-row ' + (r.ok === null ? '' : r.ok ? 'ok' : 'bad') + (x && !x.sure && x.code === x.first ? ' unsure' : '') + (d && d.repeatOf >= 0 ? ' repeat' : '') + '">' +
        '<span class="dp-num">' + num + '</span>' +
        (x ? '<canvas class="dp-ink" data-ink="' + r.got + '" role="img" aria-label="Your writing"></canvas>' +
          '<input type="text" value="' + esc(x.code) + '" data-i="' + r.got + '" autocomplete="off" autocapitalize="off" spellcheck="false" aria-label="Read as">' : '<span></span><span></span>') +
        '<span class="dp-want">' + esc(want) + '</span>' +
        '<span class="dp-dd">' + (!d ? '' : (d.dd === null ? '?' : fmt(d.dd)) + (d.bonus ? '<small class="dp-bonus">+' + fmt(d.bonus) + '</small>' : '') + '<small class="dp-sum">' + fmt(d.sum) + '</small>') + '</span>' +
        '<span class="dp-mark">' + (r.ok === null ? '' : r.ok ? '<button type="button" class="dp-tick" data-act="ask" data-i="' + r.got + '" aria-label="Right. Tap if you wrote something else"><i class="fas fa-check" aria-hidden="true"></i></button>' : '<i class="fas fa-xmark" aria-label="Not the answer"></i>') + '</span>' +
        (acts ? '<div class="dp-acts">' + acts + '</div>' : '') + '</div>';
    });
    $('rows').innerHTML = html;
    $('rows').querySelectorAll('[data-ink]').forEach(function (c) { thumb(c, e[+c.getAttribute('data-ink')].strokes); });

    var kept = e.filter(function (x) { return x.code && x.code === x.first; }).length;
    done.read = kept; done.right = done.els ? right : null; done.written = e.length;
    done.lag = lags.length ? lags.reduce(function (a, b) { return a + b; }, 0) / lags.length : null;
    var bonus = dd.reduce(function (a, d) { return a + d.bonus; }, 0);
    $('scores').innerHTML = score(fmt(dd.length ? dd[dd.length - 1].sum : 0), 'your DD' + (bonus ? ', with ' + fmt(bonus) + ' triple bonus' : '') + (done.els ? ' (answer ' + fmt(D.score('TRA', done.els, { athlete: done.athlete }).total) + ')' : '')) + score(kept + ' of ' + e.length, 'read as you wrote them') + (done.els ? score(right + ' of ' + done.els.length, 'codes right') : '') +
      (done.lag !== null ? score(done.lag.toFixed(1) + ' s', 'behind, on average') : '');
    keep();
  }
  function score(big, small) { return '<div class="dp-score"><b>' + big + '</b>' + small + '</div>'; }
  function thumb(c, strokes) {
    var w = 76, h = 48, dpr = window.devicePixelRatio || 1, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    c.width = w * dpr; c.height = h * dpr;
    var g = c.getContext('2d'); g.scale(dpr, dpr);
    // marks written on top of each other are spread out, one stroke after another, so they can be read back
    var at = 0, laid = strokes.map(function (s) {
      var xs = s.pts.map(function (p) { return p[0]; }), lo = Math.min.apply(null, xs), hi = Math.max.apply(null, xs), dx = at - lo; at += hi - lo + 22;
      return { pts: s.pts.map(function (p) { return [p[0] + dx, p[1]]; }) };
    });
    laid.forEach(function (s) { s.pts.forEach(function (p) { x0 = Math.min(x0, p[0]); x1 = Math.max(x1, p[0]); y0 = Math.min(y0, p[1]); y1 = Math.max(y1, p[1]); }); });
    var k = Math.min((w - 12) / Math.max(1, x1 - x0), (h - 12) / Math.max(1, y1 - y0), 1);
    g.translate((w - (x1 - x0) * k) / 2, (h - (y1 - y0) * k) / 2); g.scale(k, k); g.translate(-x0, -y0);
    drawInk(g, laid, 2.2 / k);
  }
  $('rows').addEventListener('click', function (ev) {
    var b = ev.target.closest('[data-act]'); if (!b) return;
    var i = +b.getAttribute('data-i'), e = done.entries, act = b.getAttribute('data-act');
    asking = act === 'ask' ? i : -1;
    if (act === 'misread') { e[i].code = b.getAttribute('data-code'); e[i].mine = false; }
    if (act === 'mine') e[i].mine = true;                       // Judgle read it right and the judge wrote the wrong code
    if (act === 'undo') { e[i].mine = false; e[i].code = e[i].first; }
    if (act === 'remove') e.splice(i, 1);
    if (act === 'join') e.splice(i, 2, R.joined(e[i], e[i + 1], reader.read(e[i].strokes.concat(e[i + 1].strokes))));
    if (act === 'ask') { render(); var box = $('rows').querySelector('input[data-i="' + i + '"]'); box.focus(); box.select(); return; }
    if (e.length) render(); else { $('review').classList.add('hidden'); drop(); }
  });
  $('rows').addEventListener('change', function (ev) {
    var i = ev.target.getAttribute('data-i'); if (i === null) return;
    var full = R.fullCode(ev.target.value);                       // 12001< and --1< are kept as 001<
    asking = -1;
    done.entries[+i].code = full ? full.replace(/^(12(?=\d{3})|8(?=\d\d)|4(?=\d))/, '') : ev.target.value.trim();
    done.entries[+i].mine = !!full;                             // they typed what they wrote: if it isn't the answer, the mistake was theirs
    render();
  });

  /* ---------- So far ---------- */
  function keep() {
    var t = { id: done.id, level: done.level, speed: done.speed, pause: done.pause, read: done.read, written: done.written, right: done.right, lag: done.lag,
      answer: done.els ? done.els.map(R.short) : null, entries: done.entries.map(function (x) { return { code: x.code, first: x.first, sure: x.sure, mine: !!x.mine, joined: !!x.joined, strokes: x.strokes }; }) };
    tries = tries.filter(function (x) { return x.id !== t.id; }).concat([t]).slice(-KEEP);
    if (!S.setJSON(K.ddPadTries, tries)) { tries = tries.slice(-5); S.setJSON(K.ddPadTries, tries); }        // the device's storage is full: keep fewer
    showHistory();
  }
  function drop() { tries = tries.filter(function (x) { return x.id !== done.id; }); S.setJSON(K.ddPadTries, tries); showHistory(); }
  function showHistory() {
    $('history').classList.toggle('hidden', !tries.length);
    if (!tries.length) return;
    var read = 0, n = 0, right = 0, asked = 0, mix = {};
    tries.forEach(function (t) {
      read += t.read; n += t.written;
      if (t.answer) { right += t.right; asked += t.answer.length; }
      t.entries.forEach(function (x) { if (x.code !== x.first) { var k = x.code + ' read as ' + (x.first || 'nothing'); mix[k] = (mix[k] || 0) + 1; } });
    });
    var worst = Object.keys(mix).sort(function (a, b) { return mix[b] - mix[a]; }).slice(0, 3);
    $('historyText').innerHTML = '<b>' + tries.length + '</b> routine' + (tries.length === 1 ? '' : 's') + '. Judgle read <b>' + Math.round(100 * read / Math.max(1, n)) + '%</b> of your skills as you wrote them' +
      (asked ? ', and <b>' + Math.round(100 * right / asked) + '%</b> of your codes were right' : '') + '.' + (worst.length ? '<br>Misread: ' + worst.map(esc).join(', ') + '.' : '');
  }
  $('btnSave').addEventListener('click', function () {
    var a = document.createElement('a'), url = URL.createObjectURL(new Blob([JSON.stringify({ dd_pad: 1, marks: marks, tries: tries })], { type: 'application/json' }));
    a.href = url; a.download = 'dd-pad-writing.json'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 5000);
  });
  $('btnClear').addEventListener('click', function () {
    if (!confirm('Clear the routines and writing saved on this device? Your taught marks are kept.')) return;
    tries = []; S.remove(K.ddPadTries); done = null; $('review').classList.add('hidden'); sync();
  });

  /* ---------- Teaching ---------- */
  function teach() { open({ mode: 'teach', step: 0, samples: [] }); prompt(); }
  function prompt() {
    var name = R.TEACH[Math.floor(run.step / TEACH_EACH)], say = SAY[name];
    $('prompt').innerHTML = 'Write: ' + esc(say[0]) + (say[1] ? ' (' + esc(say[1]) + ')' : '') + '<small>' + (run.step % TEACH_EACH + 1) + ' of ' + TEACH_EACH + '. Mark ' + (Math.floor(run.step / TEACH_EACH) + 1) + ' of ' + R.TEACH.length + '</small>';
  }
  function taught() {
    if (run.strokes.length > 2) { buzz([40, 70, 40]); run.strokes = []; redraw(); $('prompt').querySelector('small').textContent = 'One mark at a time, in one or two strokes. Try again.'; return; }
    run.samples.push({ name: R.TEACH[Math.floor(run.step / TEACH_EACH)], strokes: run.strokes.map(function (s) { return s.pts; }) });
    run.strokes = []; run.step++; buzz(30); redraw();
    if (run.step < R.TEACH.length * TEACH_EACH) { prompt(); return; }
    marks = run.samples; S.setJSON(K.ddPadMarks, marks);
    close(); sync();
  }
  $('btnTeach').addEventListener('click', teach);
  $('btnForget').addEventListener('click', function () { marks = []; S.remove(K.ddPadMarks); sync(); });

  $('btnStart').addEventListener('click', start); $('btnAgain').addEventListener('click', start);
  $('btnStop').addEventListener('click', finish);
  sync();
})();
