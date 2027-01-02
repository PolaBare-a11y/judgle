/* JUDGE ASSESSMENT (assess.html) - a judge signs in with a course code, watches each routine and types their deductions
   (execution) or DD codes and values (DD), then submits. Marking happens on the server (tools/sporttech-proxy/worker.js):
   the page never has the panel's answers, except for practice sections and the admin's preview.
   Answers are kept on the phone as they are typed and saved to the server every few seconds. */
(function () {
  'use strict';
  var R = window.AssessRules, V = window.AssessVideo, ST = window.JudgleStorage, K = ST.KEYS;
  var esc = window.JudgleUtils.escapeHtml;
  function $(id) { return document.getElementById(id); }

  var S = {
    base: '', who: null, course: null, pack: null, answers: {}, submittedAt: null, result: null,
    flat: [], cur: -1, preview: false, saveTimer: null, shownAt: 0, dirty: false, checked: false,
    saving: Promise.resolve(), submitting: false      // saving: settles when every autosave sent so far has finished
  };
  var SAVE_WAIT_MS = 5000;                            // the longest a submission waits for an autosave still on its way

  /* ---------- Server ---------- */
  function api(path, body) {
    if (!S.base) return Promise.reject(new Error('No connection to the Judgle server is set up.'));
    return fetch(S.base + path, { method: 'POST', cache: 'no-store', keepalive: path === '/assess/save', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (d) {
          if (!r.ok) { var e = new Error(d.error || ('The server replied ' + r.status)); e.status = r.status; throw e; }
          return d;
        });
      });
  }

  /* ---------- Messages and save status ---------- */
  function message(text, kind) {
    var m = $('message');
    m.textContent = text || '';
    m.className = 'as-message' + (text ? '' : ' hidden') + (kind ? ' as-' + kind : '');
  }
  function status(kind, text) {
    $('saveDot').className = 'ig-dot' + (kind ? ' ' + kind : '');
    $('saveText').textContent = text || ''; $('saveDot').classList.toggle('hidden', !text);   // never a dot with no words
  }
  function show(view) {
    ['signIn', 'overview', 'routineView', 'resultView'].forEach(function (v) { $(v).classList.toggle('hidden', v !== view); });
    var inside = view === 'overview' || view === 'routineView';
    $('btnList').classList.toggle('hidden', view !== 'routineView');
    $('btnSignOut').classList.toggle('hidden', S.preview || view === 'signIn');
    if (!inside) status('', '');
    window.scrollTo(0, 0);
  }

  /* ---------- Answers on this phone ---------- */
  function draftKey() { return S.course.id + '|' + S.who.name.toLowerCase() + '|' + (S.who.gaNo || '').toLowerCase(); }
  function keepLocal() {
    if (S.preview) return;
    var all = ST.getJSON(K.assessDrafts, {});
    all[draftKey()] = { answers: S.answers, at: new Date().toISOString() };
    ST.setJSON(K.assessDrafts, all);
  }
  function dropLocal() {
    var all = ST.getJSON(K.assessDrafts, {});
    delete all[draftKey()];
    ST.setJSON(K.assessDrafts, all);
  }

  function saveSoon() {
    keepLocal();
    if (S.preview) return;
    S.dirty = true;
    status('wait', 'Saving...');
    clearTimeout(S.saveTimer);
    S.saveTimer = setTimeout(saveNow, 8000);       // a pause in typing (also saved when moving on): few writes to the server
  }
  function saveNow() {
    clearTimeout(S.saveTimer); S.saveTimer = null;
    if (S.preview || S.submitting || S.submittedAt || !S.dirty) return Promise.resolve();
    tallyTime();
    S.dirty = false;
    var sent = api('/assess/save', whoBody({ answers: S.answers })).then(function (d) {
      saveStatus('ok', 'Saved ' + new Date(d.savedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
    }).catch(function (e) {
      S.dirty = true;
      saveStatus('err', e.status ? e.message : 'Offline: kept on this phone');
    });
    S.saving = Promise.all([S.saving, sent]);
    return sent;
  }
  // A late autosave reply must not write over "Submitting..." or "Submitted".
  function saveStatus(kind, text) { if (!S.submitting && !S.submittedAt) status(kind, text); }
  function whoBody(extra) { return Object.assign({ code: S.who.code, name: S.who.name, gaNo: S.who.gaNo }, extra || {}); }

  /* ---------- Sign in ---------- */
  // who: { code, name, gaNo }, plus expires when it's a sign-in kept from before (js/judgle-signin.js: until the tab
  // closes, or 30 days with "Keep me signed in"; coming back doesn't make it last longer).
  function join(who, remember) {
    message('');
    $('btnJoin').disabled = true;
    return api('/assess/join', { code: who.code, name: who.name, gaNo: who.gaNo }).then(function (d) {
      S.who = { code: who.code, name: d.judge.name, gaNo: d.judge.gaNo };
      window.JudgleSignIn.save(K.assessJudge, Object.assign({ expires: who.expires }, S.who), remember);
      S.course = d.course; S.pack = d.pack;
      S.submittedAt = d.saved && d.saved.submittedAt; S.result = d.result;
      S.answers = (d.saved && d.saved.answers) || {};
      var local = ST.getJSON(K.assessDrafts, {})[draftKey()];
      if (!S.submittedAt && local && (!d.saved || local.at > d.saved.savedAt)) { S.answers = local.answers || {}; saveSoon(); }
      if (S.submittedAt) dropLocal();
      start();
    }).catch(function (e) {
      show('signIn');
      message(e.status ? e.message : 'Could not reach the Judgle server. Check your connection and try again.', 'err');
    }).then(function () { $('btnJoin').disabled = false; });
  }

  function start() {
    S.flat = [];
    S.pack.sections.forEach(function (s) { s.routines.forEach(function (r) { S.flat.push({ s: s, r: r }); }); });
    number();
    $('headSub').textContent = S.course.name + (S.preview ? '' : ' · ' + S.who.name);
    if (S.submittedAt) return showResult();
    renderOverview();
    show('overview');
  }

  /* ---------- Routine list ---------- */
  function filled(s, r) {
    var a = S.answers[r.id] || {}, n = 0, of = 0;
    if (s.type === 'E') {
      for (var i = 0; i < r.skills; i++) { of++; if (R.validSkill(nz(a.e, i))) n++; }
      if (R.hasLanding(s.disc, r.skills)) { of++; if (R.validLanding(a.land === undefined ? null : a.land)) n++; }
    } else {
      for (var j = 0; j < r.skills; j++) { of += 2; if ((a.codes || [])[j]) n++; if (nz(a.dd, j) !== null) n++; }
      of++; if (a.total !== null && a.total !== undefined) n++;
    }
    return { n: n, of: of };
  }
  function nz(arr, i) { return arr && arr[i] !== undefined ? arr[i] : null; }

  function renderOverview() {
    $('courseName').textContent = S.course.name;
    var bits = [S.pack.sections.filter(function (s) { return !s.practice; }).length + ' section(s)'];
    if (S.course.closes) bits.push('closes ' + S.course.closes);
    if (S.course.passMark !== null && S.course.passMark !== undefined) bits.push('pass mark ' + S.course.passMark + '%');
    $('courseMeta').textContent = S.preview ? 'Preview of ' + S.pack.name : bits.join(' · ');
    var html = '', idx = 0, blanks = 0;
    S.pack.sections.forEach(function (s) {
      html += '<div class="as-section"><h3>' + esc(s.label) + (s.practice ? ' <span class="as-tag">Not marked</span>' : '') +
        '</h3><p class="ig-muted">' + esc(sectionName(s)) + (s.practice ? ' · use Check to see the answers' : '') + '</p><ol class="as-routines">';
      s.routines.forEach(function (r) {
        var f = filled(s, r);
        if (!s.practice) blanks += f.of - f.n;
        var st = f.n === f.of ? '<span class="as-done">Done</span>' : f.n ? f.n + ' of ' + f.of : 'Not started';
        html += '<li><button type="button" class="as-routine" data-i="' + idx + '"><span>Routine ' + r.num + '</span><span class="ig-muted">' + st + '</span></button></li>';
        idx++;
      });
      html += '</ol></div>';
    });
    $('sectionList').innerHTML = html || '<p class="ig-muted">This exam pack has no routines yet.</p>';
    $('submitCard').classList.toggle('hidden', S.preview);
    $('submitNote').textContent = blanks ? blanks + ' box' + (blanks === 1 ? '' : 'es') + ' still empty. Empty boxes are marked wrong.' :
      'Every box is filled. Once you submit you can\'t change your answers.';
  }
  function sectionName(s) { return (R.DISC_NAMES[s.disc] || s.disc) + ' · ' + (s.type === 'DD' ? 'DD' : 'Execution'); }
  // Judges see sections by letter (practice sections aside) and routines by number, in the order they get them.
  function number() {
    var letter = 0;
    S.pack.sections.forEach(function (s) {
      s.label = s.practice ? 'Practice' : 'Section ' + String.fromCharCode(65 + letter++);
      s.routines.forEach(function (r, i) { r.num = i + 1; r.of = s.routines.length; });
    });
  }

  /* ---------- One routine ---------- */
  function tallyTime() {
    if (S.cur < 0 || !S.shownAt || S.preview) return;
    var r = S.flat[S.cur].r, secs = Math.round((Date.now() - S.shownAt) / 1000);
    S.shownAt = document.visibilityState === 'visible' ? Date.now() : 0;
    if (secs <= 0) return;
    var a = S.answers[r.id] = S.answers[r.id] || {};
    a.secs = Math.min(86400, (a.secs || 0) + secs);
  }

  function openRoutine(i) {
    tallyTime();
    S.cur = i; S.checked = false;
    var it = S.flat[i], s = it.s, r = it.r;
    S.shownAt = Date.now();
    $('rvSection').textContent = s.label + ' · ' + sectionName(s);
    $('rvTitle').textContent = 'Routine ' + r.num + ' of ' + r.of;
    $('rvVideo').innerHTML = V.embedHtml(r.video, s.label + ' routine ' + r.num);
    $('rvVideoNote').textContent = r.video && r.video.provider === 'drive' ? 'If the video doesn\'t play, tap it once, or turn the phone sideways for full screen.' : '';
    $('rvBoxes').innerHTML = s.type === 'E' ? execRows(s, r) : ddRows(s, r);
    $('rvCheck').classList.add('hidden'); $('rvCheck').innerHTML = '';
    $('btnCheck').classList.toggle('hidden', !(s.practice || S.preview) || !r.panel);
    $('btnPrev').disabled = i === 0;
    // Last routine: the word Finish (it leaves the routines); otherwise a chevron.
    var last = i === S.flat.length - 1, nx = $('btnNext');
    nx.innerHTML = last ? 'Finish' : '<i class="fa-solid fa-chevron-right" aria-hidden="true"></i>';
    nx.classList.toggle('as-nav-icon', !last);
    nx.title = last ? 'Finish: back to the list to submit' : 'Next routine';
    nx.setAttribute('aria-label', last ? 'Finish' : 'Next routine');
    updateScoreLine();
    show('routineView');
  }

  // Execution: one row per skill, then the landing. Panel and tick columns show only when answers are shown.
  function execRows(s, r) {
    var a = S.answers[r.id] || {}, h = '';
    if (r.skills < R.SKILLS[s.disc]) h += '<p class="as-hint">Interrupted routine: ' + r.skills + ' skill' + (r.skills === 1 ? '' : 's') + ', no landing.</p>';
    h += '<p class="as-hint">Type 2 or 0.2 for a 0.2 deduction. Landing: 0, 1, 2, 3, 5 or 10.</p><div class="as-rows" id="rows">' +
      '<div class="as-row as-row-head"><span>Skill</span><span>Deduction</span><span class="as-col-panel">Panel</span><span class="as-col-mark"></span></div>';
    for (var i = 0; i < r.skills; i++) h += execRow('e', i, 'Skill ' + (i + 1), nz(a.e, i));
    if (R.hasLanding(s.disc, r.skills)) h += execRow('land', 0, 'Landing', a.land === undefined ? null : a.land, true);
    return h + '</div><p class="as-score" id="scoreLine"></p>';
  }
  function execRow(k, i, label, v, landing) {
    return '<div class="as-row' + (landing ? ' as-landing' : '') + '" data-item="' + label + '"><label class="as-row-label" for="in-' + k + i + '">' + label + '</label>' +
      '<input id="in-' + k + i + '" type="text" inputmode="numeric" maxlength="3" autocomplete="off" data-k="' + k + '" data-i="' + i + '" value="' + (v === null ? '' : v) + '">' +
      '<span class="as-col-panel"></span><span class="as-col-mark"></span></div>';
  }
  // DD: one row per skill (code and DD), then the total. When answers are shown, each box is coloured and the panel's
  // answer is written under the row.
  function ddRows(s, r) {
    var a = S.answers[r.id] || {}, codes = a.codes || [];
    var h = '<p class="as-hint">For each skill, type its DD code (e.g. ' + (s.disc === 'TUM' ? '22/ or ^' : '42/ or 801&lt;') + ') and its DD (e.g. 0.6). Then the routine\'s total DD.</p>' +
      '<div class="as-rows as-dd-rows" id="rows"><div class="as-row as-row-head"><span>Skill</span><span>DD code</span><span>DD</span></div>';
    for (var i = 0; i < r.skills; i++) {
      var dd = nz(a.dd, i);
      h += '<div class="as-row" data-skill="' + i + '"><span class="as-row-label">' + (i + 1) + '</span>' +
        '<input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="20" data-k="code" data-i="' + i + '" value="' + esc(codes[i] || '') + '" aria-label="Skill ' + (i + 1) + ' DD code">' +
        '<input type="text" inputmode="decimal" maxlength="4" autocomplete="off" data-k="dd" data-i="' + i + '" value="' + (dd === null ? '' : R.fmt(dd)) + '" aria-label="Skill ' + (i + 1) + ' DD">' +
        '<span class="as-row-note"></span></div>';
    }
    h += '<div class="as-row as-total" data-skill="total"><span class="as-row-label">Total DD</span>' +
      '<input type="text" inputmode="decimal" maxlength="4" autocomplete="off" data-k="total" data-i="0" value="' + (a.total === null || a.total === undefined ? '' : R.fmt(a.total)) + '" aria-label="Total DD">' +
      '<span class="as-row-note"></span></div></div>';
    return h;
  }

  // One box changed: check it, keep it, move on when it's a finished skill deduction.
  function onInput(e) {
    var el = e.target;
    if (!el.matches || !el.matches('#rvBoxes input')) return;
    // Typing 0.2: the 0 was a finished deduction, so it has already moved on. The point says it wasn't: go back and carry on there.
    var j = S.jump; S.jump = null;
    if (j && j.to === el && j.from.value === '0' && /^[.,]$/.test(el.value)) {
      el.value = j.was; j.from.focus(); j.from.value = '0.';
      el = j.from;
    }
    var it = S.flat[S.cur], s = it.s, r = it.r, k = el.getAttribute('data-k'), i = +el.getAttribute('data-i');
    var a = S.answers[r.id] = S.answers[r.id] || {};
    var raw = el.value, v, ok = true;
    if (k === 'e') {
      v = R.parseTenths(raw); ok = raw.trim() === '' || R.validSkill(v);
      a.e = fill(a.e, r.skills); a.e[i] = ok ? v : null;
    } else if (k === 'land') {
      v = R.parseTenths(raw); ok = raw.trim() === '' || R.validLanding(v);
      a.land = ok ? v : null;
    } else if (k === 'code') {
      a.codes = fill(a.codes, r.skills, ''); a.canon = fill(a.canon, r.skills, '');
      a.codes[i] = raw.trim(); a.canon[i] = R.canonCode(s.disc, raw);
    } else if (k === 'dd') {
      v = R.parseDD(raw); ok = raw.trim() === '' || v !== null;
      a.dd = fill(a.dd, r.skills); a.dd[i] = ok ? v : null;
    } else if (k === 'total') {
      v = R.parseDD(raw); ok = raw.trim() === '' || v !== null;
      a.total = ok ? v : null;
    }
    if (k === 'e' && raw === '0.') ok = true;      // half typed, not wrong
    el.classList.toggle('as-bad', !ok);
    el.title = ok ? '' : k === 'e' ? 'Skill deductions are 0 to 5 tenths' : k === 'land' ? 'Landing is 0, 1, 2, 3, 5 or 10 tenths' : 'Type the DD like 1.6';
    updateScoreLine();
    if (S.checked) check();
    saveSoon();
    if (k === 'e' && ok && /^(\d|\d?[.,]\d)$/.test(raw.trim())) nextBox(el, true);
  }
  function fill(arr, n, blank) { var out = Array.isArray(arr) ? arr.slice(0, n) : []; while (out.length < n) out.push(blank === undefined ? null : blank); return out; }
  function nextBox(el, typed) {
    var all = [].slice.call(document.querySelectorAll('#rvBoxes input')), j = all.indexOf(el);
    if (j > -1 && all[j + 1]) { if (typed) S.jump = { from: el, to: all[j + 1], was: all[j + 1].value }; all[j + 1].focus(); all[j + 1].select(); }
  }
  function onKey(e) {
    if (e.key === 'Enter' && e.target.matches && e.target.matches('#rvBoxes input')) { e.preventDefault(); nextBox(e.target); }
  }

  // Execution: the judge's E-Score so far (to 1 decimal), as on a score sheet.
  function updateScoreLine() {
    var line = $('scoreLine'); if (!line || S.cur < 0) return;
    var it = S.flat[S.cur], s = it.s, r = it.r, a = S.answers[r.id] || {}, sum = 0, all = true;
    for (var i = 0; i < r.skills; i++) { var v = nz(a.e, i); if (v === null) all = false; else sum += v; }
    var land = R.hasLanding(s.disc, r.skills);
    if (land) { if (a.land === null || a.land === undefined) all = false; else sum += a.land; }
    var base = R.baseScore(s.disc, r.skills);
    line.textContent = 'Deductions ' + R.fmt(sum) + (all ? ' · your E-Score ' + R.fmt(Math.max(0, base - sum)) : ' · E-Score when every box is filled');
  }

  // Practice (and admin preview): mark on this phone and show the panel's answers on each row. Stays on while typing.
  function mark(x) { return x.hit ? '✓' : '✗' + (x.diff > 0 ? '<small title="Deducted too much">▲</small>' : x.diff < 0 ? '<small title="Deducted too little">▼</small>' : ''); }
  function panelText(x) { return esc(R.show(x.kind, x.panel)) + (x.tol ? '<small>±' + R.fmt(x.tol) + '</small>' : ''); }
  function check() {
    var it = S.flat[S.cur], s = it.s, m = R.markRoutine(s, it.r, S.answers[it.r.id]), by = {};
    m.items.forEach(function (x) { by[x.label] = x; });
    S.checked = true;
    $('rows').classList.add('as-checked');
    if (s.type === 'E') {
      [].forEach.call(document.querySelectorAll('#rows .as-row[data-item]'), function (row) {
        var x = by[row.getAttribute('data-item')];
        row.classList.toggle('as-hit', !!(x && x.hit)); row.classList.toggle('as-miss', !!(x && !x.hit));
        row.querySelector('.as-col-panel').innerHTML = x ? panelText(x) : '–';
        row.querySelector('.as-col-mark').innerHTML = x ? mark(x) : '';
      });
    } else {
      [].forEach.call(document.querySelectorAll('#rows .as-row[data-skill]'), function (row) {
        var k = row.getAttribute('data-skill'), xs = k === 'total' ? [['total', by['Total DD']]] :
          [['code', by['Skill ' + (+k + 1) + ' DD code']], ['dd', by['Skill ' + (+k + 1) + ' DD']]];
        var note = [], all = true;
        xs.forEach(function (p) {
          var input = row.querySelector('input[data-k="' + p[0] + '"]'), x = p[1];
          input.classList.toggle('as-in-hit', !!(x && x.hit)); input.classList.toggle('as-in-miss', !!(x && !x.hit));
          if (x) { note.push((p[0] === 'code' ? 'code ' : 'DD ') + esc(R.show(x.kind, x.panel)) + ' ' + (x.hit ? '✓' : '✗')); if (!x.hit) all = false; }
        });
        row.classList.toggle('as-hit', !!note.length && all); row.classList.toggle('as-miss', !!note.length && !all);
        row.querySelector('.as-row-note').innerHTML = note.length ? 'Panel: ' + note.join(' · ') : '';
      });
    }
    $('rvCheck').innerHTML = '<p class="as-check-sum">' + m.hits + ' of ' + m.count + ' right' +
      (m.ePanel !== undefined && m.ePanel !== null ? ' · panel E-Score ' + R.fmt(m.ePanel) + (m.eJudge !== null ? ', yours ' + R.fmt(m.eJudge) : '') : '') + '</p>';
    $('rvCheck').classList.remove('hidden');
  }
  // Marked answers, read only (full feedback after submitting): the same rows, panel and tick on each.
  function resultRows(items) {
    return '<div class="as-rows as-checked as-result-rows"><div class="as-row as-row-head"><span></span><span>Yours</span><span class="as-col-panel">Panel</span><span class="as-col-mark"></span></div>' +
      items.map(function (x) {
        return '<div class="as-row ' + (x.hit ? 'as-hit' : 'as-miss') + (x.kind === 'land' ? ' as-landing' : '') + '"><span class="as-row-label">' + esc(x.label.replace(/^Skill (\d+) /, '$1 ')) + '</span>' +
          '<span class="as-val">' + esc(R.show(x.kind, x.judge)) + '</span><span class="as-col-panel">' + panelText(x) + '</span><span class="as-col-mark">' + mark(x) + '</span></div>';
      }).join('') + '</div>';
  }

  function go(d) {
    var j = S.cur + d;
    if (j < 0) return;
    if (j >= S.flat.length) { tallyTime(); S.cur = -1; renderOverview(); show('overview'); saveNow(); return; }
    openRoutine(j);
    saveNow();
  }
  function toList() { tallyTime(); S.cur = -1; renderOverview(); show('overview'); if (!S.preview) saveNow(); }

  /* ---------- Submit ---------- */
  function askSubmit() {
    var blanks = 0;
    S.flat.forEach(function (x) { if (!x.s.practice) { var f = filled(x.s, x.r); blanks += f.of - f.n; } });
    $('confirmText').textContent = (blanks ? 'You have ' + blanks + ' empty box' + (blanks === 1 ? '' : 'es') + ', marked wrong. ' : '') + 'You can\'t change your answers after this.';
    $('confirmDialog').showModal();
  }
  // While submitting: no signing out, opening routines or submitting again.
  function lockForSubmit(on) {
    S.submitting = on;
    $('btnSubmit').disabled = on; $('btnSignOut').disabled = on;
    [].forEach.call(document.querySelectorAll('.as-routine'), function (b) { b.disabled = on; });
  }
  // Let an autosave already on its way finish first (but not for ever, on a bad signal), and start no new one.
  function submit() {
    if (S.submitting) return;
    tallyTime();
    clearTimeout(S.saveTimer); S.saveTimer = null;
    keepLocal();
    lockForSubmit(true);
    status('wait', 'Submitting...');
    Promise.race([S.saving, new Promise(function (done) { setTimeout(done, SAVE_WAIT_MS); })]).then(function () {
      return api('/assess/submit', whoBody({ answers: S.answers }));
    }).then(function (d) {
      S.submittedAt = d.submittedAt; S.result = d.result;
      dropLocal();
      showResult();
    }).catch(function (e) {
      status('err', 'Not submitted');
      message((e.status ? e.message : 'Could not reach the server. Your answers are kept on this phone; try again when you have signal.'), 'err');
      S.dirty = true;                                // back to autosaving
      S.saveTimer = setTimeout(saveNow, 8000);
    }).then(function () { lockForSubmit(false); });
  }

  // Sections and routines in the result are named as the judge saw them (Section A, Routine 2: their own order).
  function packSection(id) { return S.pack.sections.find(function (s) { return s.id === id; }); }
  function sectionLabel(rs) { var s = packSection(rs.id); return (s ? s.label : 'Section') + ' · ' + sectionName(rs); }
  function routineNum(s, id) { var r = s && s.routines.find(function (x) { return x.id === id; }); return r ? r.num : 0; }

  function showResult() {
    var r = S.result || { level: 'none' }, h = '<h2>Submitted</h2><p>Thanks, ' + esc(S.who.name) + '. Your answers for <strong>' + esc(S.course.name) + '</strong> were submitted' +
      (S.submittedAt ? ' on ' + esc(new Date(S.submittedAt).toLocaleString('en-AU', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })) : '') + '.</p>';
    if (r.level === 'none') h += '<p class="ig-muted">Your course leader will give you your results.</p>';
    else if (r.level === 'pending') {
      h += '<p class="ig-muted">Your results will be here once they are released' + (r.releaseOnClose && r.closes ? ', after the course closes on ' + esc(r.closes) : ' by your course leader') +
        '. Come back to this page and sign in with the same name and judge number (or email).</p>';
    }
    else {
      h += '<div class="as-big"><span>' + (r.pct === null ? '–' : r.pct + '%') + '</span><small>' + r.hits + ' of ' + r.count + ' right' +
        (r.pass === null || r.pass === undefined ? '' : ' · ' + (r.pass ? '<strong class="as-pass">Pass</strong>' : '<strong class="as-fail">Below the pass mark</strong>') + ' (' + r.passMark + '%)') + '</small></div>';
      h += '<div class="ig-table-wrap"><table class="as-items"><thead><tr><th>Section</th><th>Right</th><th>%</th></tr></thead><tbody>' +
        r.sections.map(function (s) { return '<tr><td>' + esc(sectionLabel(s)) + '</td><td>' + s.hits + ' of ' + s.count + '</td><td>' + (s.pct === null ? '–' : s.pct) + '</td></tr>'; }).join('') + '</tbody></table></div>';
      if (r.level === 'full') {
        if (r.bias !== null && r.bias !== undefined) h += '<p class="ig-muted">Execution: on average you deducted ' + Math.abs(r.bias).toFixed(2) + ' tenths ' + (r.bias > 0 ? 'more' : r.bias < 0 ? 'less' : 'the same') +
          ' than the panel, and were ' + r.mad.toFixed(2) + ' tenths away per box.</p>';
        r.sections.forEach(function (s) {
          var ps = packSection(s.id);
          h += '<h3 class="as-result-section">' + esc(sectionLabel(s)) + '</h3>';
          s.routines.slice().sort(function (a, b) { return routineNum(ps, a.id) - routineNum(ps, b.id); }).forEach(function (rt) {
            h += '<details class="as-detail"><summary>Routine ' + routineNum(ps, rt.id) + ' — ' + rt.hits + ' of ' + rt.count +
              (rt.ePanel !== undefined && rt.ePanel !== null ? ' · E-Score ' + (rt.eJudge === null ? '–' : R.fmt(rt.eJudge)) + ' (panel ' + R.fmt(rt.ePanel) + ')' : '') + '</summary>' + resultRows(rt.items) + '</details>';
          });
        });
      }
    }
    $('resultCard').innerHTML = h;
    status('ok', 'Submitted');
    show('resultView');
  }

  /* ---------- Start ---------- */
  function signOut() {
    tallyTime();
    saveNow();
    S.who = null; S.course = null; S.pack = null; S.answers = {}; S.cur = -1;
    window.JudgleSignIn.clear(K.assessJudge);
    $('judgeName').value = ''; $('gaNo').value = ''; $('code').value = ''; $('rememberMe').checked = false;
    $('headSub').textContent = 'Sign in with your course code';
    show('signIn');
  }

  function init() {
    S.base = window.JudgleSporttech.proxyBase();
    $('signInForm').addEventListener('submit', function (e) {
      e.preventDefault();
      join({ code: $('code').value.trim(), name: $('judgeName').value.trim(), gaNo: $('gaNo').value.trim() }, $('rememberMe').checked);
    });
    $('sectionList').addEventListener('click', function (e) {
      var b = e.target.closest('.as-routine'); if (b) openRoutine(+b.getAttribute('data-i'));
    });
    $('rvBoxes').addEventListener('input', onInput);
    $('rvBoxes').addEventListener('keydown', onKey);
    $('rvBoxes').addEventListener('focusin', function (e) { if (e.target.select) e.target.select(); });
    $('btnPrev').addEventListener('click', function () { go(-1); });
    $('btnNext').addEventListener('click', function () { go(1); });
    $('btnCheck').addEventListener('click', check);
    $('btnList').addEventListener('click', toList);
    $('btnSignOut').addEventListener('click', signOut);
    $('btnSubmit').addEventListener('click', askSubmit);
    $('confirmDialog').addEventListener('close', function () { if ($('confirmDialog').returnValue === 'ok') submit(); });
    document.addEventListener('visibilitychange', function () {
      if (document.visibilityState === 'hidden') { tallyTime(); saveNow(); }
      else if (S.cur > -1) S.shownAt = Date.now();
    });

    var q = new URLSearchParams(location.search);
    if (q.get('preview')) {
      var p = ST.getJSON(K.assessPreview, null);
      if (!p || !p.pack) { message('Nothing to preview. Open the preview from the GA admin page.', 'err'); return; }
      S.preview = true;
      $('previewBanner').classList.remove('hidden');
      S.who = { name: 'Preview', gaNo: '' };
      S.course = { id: 'preview', name: 'Preview: ' + p.pack.name, feedback: 'full', passMark: null };
      S.pack = p.pack; S.answers = {};
      start();
      var ri = S.flat.findIndex(function (x) { return x.r.id === p.routineId; });
      if (ri > -1) openRoutine(ri);
      return;
    }
    var who = window.JudgleSignIn.load(K.assessJudge), code = q.get('code');
    if (code) $('code').value = code;
    if (who && who.code && who.name && (!code || R.normCourseCode(code) === R.normCourseCode(who.code))) {
      $('code').value = who.code; $('judgeName').value = who.name; $('gaNo').value = who.gaNo || ''; $('rememberMe').checked = !!who.remember;
      join(who, !!who.remember);
    } else show('signIn');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
