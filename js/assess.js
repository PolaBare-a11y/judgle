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
    flat: [], cur: -1, preview: false, saveTimer: null, shownAt: 0, dirty: false
  };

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
    $('saveText').textContent = text || '';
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
    if (S.preview || S.submittedAt || !S.dirty) return Promise.resolve();
    tallyTime();
    S.dirty = false;
    return api('/assess/save', whoBody({ answers: S.answers })).then(function (d) {
      status('ok', 'Saved ' + new Date(d.savedAt).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }));
    }).catch(function (e) {
      S.dirty = true;
      status('err', e.status ? e.message : 'Offline: kept on this phone');
    });
  }
  function whoBody(extra) { return Object.assign({ code: S.who.code, name: S.who.name, gaNo: S.who.gaNo }, extra || {}); }

  /* ---------- Sign in ---------- */
  function join(who) {
    message('');
    $('btnJoin').disabled = true;
    return api('/assess/join', who).then(function (d) {
      S.who = { code: who.code, name: d.judge.name, gaNo: d.judge.gaNo };
      ST.setJSON(K.assessJudge, S.who);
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
      html += '<div class="as-section"><h3>' + esc(s.title || sectionName(s)) + (s.practice ? ' <span class="as-tag">Practice</span>' : '') +
        '</h3><p class="ig-muted">' + esc(sectionName(s)) + (s.practice ? ' · not marked: use Check to see the answers' : '') + '</p><ol class="as-routines">';
      s.routines.forEach(function (r) {
        var f = filled(s, r);
        if (!s.practice) blanks += f.of - f.n;
        var st = f.n === f.of ? '<span class="as-done">Done</span>' : f.n ? f.n + ' of ' + f.of : 'Not started';
        html += '<li><button type="button" class="as-routine" data-i="' + idx + '"><span>' + esc(r.title || 'Routine') + '</span><span class="ig-muted">' + st + '</span></button></li>';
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
    S.cur = i;
    var it = S.flat[i], s = it.s, r = it.r;
    S.shownAt = Date.now();
    $('rvSection').textContent = (s.title || sectionName(s)) + ' · ' + sectionName(s);
    $('rvTitle').textContent = (r.title || 'Routine') + ' (' + (i + 1) + ' of ' + S.flat.length + ')';
    $('rvVideo').innerHTML = V.embedHtml(r.video, r.title);
    $('rvVideoNote').textContent = r.video && r.video.provider === 'drive' ? 'If the video doesn\'t play, tap it once, or turn the phone sideways for full screen.' : '';
    $('rvBoxes').innerHTML = s.type === 'E' ? execBoxes(s, r) : ddBoxes(s, r);
    $('rvCheck').classList.add('hidden'); $('rvCheck').innerHTML = '';
    $('btnCheck').classList.toggle('hidden', !(s.practice || S.preview) || !r.panel);
    $('btnPrev').disabled = i === 0;
    $('btnNext').textContent = i === S.flat.length - 1 ? 'Finish' : 'Next';
    updateScoreLine();
    show('routineView');
  }

  function execBoxes(s, r) {
    var a = S.answers[r.id] || {}, h = '<p class="as-hint">Type each deduction in tenths: 2 is 0.2. Landing: 0, 1, 2, 3, 5 or 10.</p><div class="as-boxes">';
    for (var i = 0; i < r.skills; i++) h += box('e', i, 'Skill ' + (i + 1), nz(a.e, i));
    if (R.hasLanding(s.disc, r.skills)) h += box('land', 0, 'Landing', a.land === undefined ? null : a.land, true);
    h += '</div><p class="as-score" id="scoreLine"></p>';
    if (r.skills < R.SKILLS[s.disc]) h = '<p class="as-hint">Interrupted routine: ' + r.skills + ' skill' + (r.skills === 1 ? '' : 's') + ', no landing.</p>' + h;
    return h;
  }
  function box(k, i, label, v, landing) {
    return '<label class="as-box' + (landing ? ' as-landing' : '') + '"><span>' + esc(label) + '</span><input type="text" inputmode="numeric" maxlength="3" autocomplete="off"' +
      ' data-k="' + k + '" data-i="' + i + '" value="' + (v === null ? '' : v) + '" aria-label="' + esc(label) + ' deduction in tenths"></label>';
  }
  function ddBoxes(s, r) {
    var a = S.answers[r.id] || {}, codes = a.codes || [];
    var h = '<p class="as-hint">For each skill, type its DD code (e.g. ' + (s.disc === 'TUM' ? '22/ or ^' : '42/ or 801&lt;') + ') and its DD (e.g. 0.6). Then the routine\'s total DD.</p>' +
      '<table class="as-dd"><thead><tr><th>Skill</th><th>DD code</th><th>DD</th></tr></thead><tbody>';
    for (var i = 0; i < r.skills; i++) {
      var dd = nz(a.dd, i);
      h += '<tr><td>' + (i + 1) + '</td><td><input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" maxlength="20" data-k="code" data-i="' + i + '" value="' + esc(codes[i] || '') + '" aria-label="Skill ' + (i + 1) + ' DD code"></td>' +
        '<td><input type="text" inputmode="decimal" maxlength="4" autocomplete="off" data-k="dd" data-i="' + i + '" value="' + (dd === null ? '' : R.fmt(dd)) + '" aria-label="Skill ' + (i + 1) + ' DD"></td></tr>';
    }
    h += '<tr class="as-total"><td colspan="2">Total DD</td><td><input type="text" inputmode="decimal" maxlength="4" autocomplete="off" data-k="total" data-i="0" value="' +
      (a.total === null || a.total === undefined ? '' : R.fmt(a.total)) + '" aria-label="Total DD"></td></tr></tbody></table>';
    return h;
  }

  // One box changed: check it, keep it, move on when it's a finished skill deduction.
  function onInput(e) {
    var el = e.target;
    if (!el.matches || !el.matches('#rvBoxes input')) return;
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
    el.classList.toggle('as-bad', !ok);
    el.title = ok ? '' : k === 'e' ? 'Skill deductions are 0 to 5 tenths' : k === 'land' ? 'Landing is 0, 1, 2, 3, 5 or 10 tenths' : 'Type the DD like 1.6';
    updateScoreLine();
    saveSoon();
    if (k === 'e' && ok && /^\d$/.test(raw.trim())) nextBox(el);
  }
  function fill(arr, n, blank) { var out = Array.isArray(arr) ? arr.slice(0, n) : []; while (out.length < n) out.push(blank === undefined ? null : blank); return out; }
  function nextBox(el) {
    var all = [].slice.call(document.querySelectorAll('#rvBoxes input')), j = all.indexOf(el);
    if (j > -1 && all[j + 1]) { all[j + 1].focus(); all[j + 1].select(); }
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

  // Practice (and admin preview): mark on this phone and show the panel's answers.
  function check() {
    var it = S.flat[S.cur], m = R.markRoutine(it.s, it.r, S.answers[it.r.id]);
    $('rvCheck').innerHTML = '<p class="as-check-sum">' + m.hits + ' of ' + m.count + ' right' +
      (m.ePanel !== undefined && m.ePanel !== null ? ' · panel E-Score ' + R.fmt(m.ePanel) + (m.eJudge !== null ? ', yours ' + R.fmt(m.eJudge) : '') : '') + '</p>' + itemsTable(m.items);
    $('rvCheck').classList.remove('hidden');
  }
  function itemsTable(items) {
    return '<div class="ig-table-wrap"><table class="as-items"><thead><tr><th></th><th>Yours</th><th>Panel</th><th></th></tr></thead><tbody>' +
      items.map(function (x) {
        var tol = x.tol ? ' <span class="ig-muted">±' + R.fmt(x.tol) + '</span>' : '';
        var dir = x.diff ? (x.diff > 0 ? ' <span class="as-over">too much</span>' : ' <span class="as-under">too little</span>') : '';
        return '<tr class="' + (x.hit ? 'as-hit' : 'as-miss') + '"><td>' + esc(x.label) + '</td><td>' + esc(R.show(x.kind, x.judge)) + '</td><td>' + esc(R.show(x.kind, x.panel)) + tol + '</td><td>' +
          (x.hit ? '✓' : '✗' + dir) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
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
  function submit() {
    tallyTime();
    clearTimeout(S.saveTimer);
    $('btnSubmit').disabled = true;
    status('wait', 'Submitting...');
    api('/assess/submit', whoBody({ answers: S.answers })).then(function (d) {
      S.submittedAt = d.submittedAt; S.result = d.result;
      dropLocal();
      showResult();
    }).catch(function (e) {
      status('err', 'Not submitted');
      message((e.status ? e.message : 'Could not reach the server. Your answers are kept on this phone; try again when you have signal.'), 'err');
    }).then(function () { $('btnSubmit').disabled = false; });
  }

  function showResult() {
    var r = S.result || { level: 'none' }, h = '<h2>Submitted</h2><p>Thanks, ' + esc(S.who.name) + '. Your answers for <strong>' + esc(S.course.name) + '</strong> were submitted' +
      (S.submittedAt ? ' on ' + esc(new Date(S.submittedAt).toLocaleString()) : '') + '.</p>';
    if (r.level === 'none') h += '<p class="ig-muted">Your course leader will give you your results.</p>';
    else {
      h += '<div class="as-big"><span>' + (r.pct === null ? '–' : r.pct + '%') + '</span><small>' + r.hits + ' of ' + r.count + ' right' +
        (r.pass === null || r.pass === undefined ? '' : ' · ' + (r.pass ? '<strong class="as-pass">Pass</strong>' : '<strong class="as-fail">Below the pass mark</strong>') + ' (' + r.passMark + '%)') + '</small></div>';
      h += '<div class="ig-table-wrap"><table class="as-items"><thead><tr><th>Section</th><th>Right</th><th>%</th></tr></thead><tbody>' +
        r.sections.map(function (s) { return '<tr><td>' + esc(s.title || sectionName(s)) + '</td><td>' + s.hits + ' of ' + s.count + '</td><td>' + (s.pct === null ? '–' : s.pct) + '</td></tr>'; }).join('') + '</tbody></table></div>';
      if (r.level === 'full') {
        if (r.bias !== null && r.bias !== undefined) h += '<p class="ig-muted">Execution: on average you deducted ' + Math.abs(r.bias).toFixed(2) + ' tenths ' + (r.bias > 0 ? 'more' : r.bias < 0 ? 'less' : 'the same') +
          ' than the panel, and were ' + r.mad.toFixed(2) + ' tenths away per box.</p>';
        r.sections.forEach(function (s) {
          s.routines.forEach(function (rt) {
            h += '<details class="as-detail"><summary>' + esc((s.title || sectionName(s)) + ' · ' + (rt.title || 'Routine')) + ' — ' + rt.hits + ' of ' + rt.count +
              (rt.ePanel !== undefined && rt.ePanel !== null ? ' · E-Score ' + (rt.eJudge === null ? '–' : R.fmt(rt.eJudge)) + ' (panel ' + R.fmt(rt.ePanel) + ')' : '') + '</summary>' + itemsTable(rt.items) + '</details>';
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
    ST.remove(K.assessJudge);
    $('judgeName').value = ''; $('gaNo').value = ''; $('code').value = '';
    $('headSub').textContent = 'Sign in with your course code';
    show('signIn');
  }

  function init() {
    S.base = window.JudgleSporttech.proxyBase();
    $('signInForm').addEventListener('submit', function (e) {
      e.preventDefault();
      join({ code: $('code').value.trim(), name: $('judgeName').value.trim(), gaNo: $('gaNo').value.trim() });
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
    var who = ST.getJSON(K.assessJudge, null), code = q.get('code');
    if (code) $('code').value = code;
    if (who && who.code && who.name && (!code || R.normCourseCode(code) === R.normCourseCode(who.code))) {
      $('code').value = who.code; $('judgeName').value = who.name; $('gaNo').value = who.gaNo || '';
      join(who);
    } else show('signIn');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
