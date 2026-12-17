/* ==========================================================================
   JUDGE HISTORY (judge-history.html)
   Who has sat on which state sanction, national and national clubs panels: roles, apparatus, states, events and dates
   for each judge, with filters, merging of names that are the same person, and an importer for panel sheets.

   Private: the panels are kept by the proxy (worker /judges/..., KV 'judges:data'), only sent to a signed-in editor
   (the editor password, shared with AGC Qualification and Events), and never kept on the device.
   Rules (reading sheets, matching names, counting) are in js/judge-history-rules.js.
   ========================================================================== */
(function () {
  'use strict';
  var R = window.JudgeHistoryRules, SI = window.JudgleSignIn, ST = window.JudgleStorage;
  var $ = function (id) { return document.getElementById(id); };
  var esc = JudgleUtils.escapeHtml;
  var base = JudgleSporttech.proxyBase();
  var KEY = ST.KEYS.editorSignin, FKEY = ST.KEYS.judgeHistoryFilters;
  var ROWS_MAX = 400;
  var LEVEL_NAME = {}; R.LEVELS.forEach(function (l) { LEVEL_NAME[l[0]] = l[1]; });
  var ROLE_NAME = {}; R.ROLES.forEach(function (r) { ROLE_NAME[r[0]] = r[1]; });
  var ROLE_CHIPS = [['CJP', 'Chair'], ['DD', 'DD'], ['E', 'E'], ['HD', 'HD'], ['ToF', 'ToF'], ['Res', 'Reserve'], ['Other', 'Other']];

  var S = {
    editor: SI.load(KEY), data: null, idx: null, open: null, ticked: {}, sort: { col: 'events', dir: -1 }, q: '',
    f: Object.assign({ levels: [], apps: [], roles: [], states: [], from: '', to: '' }, ST.getJSON(FKEY, {})),
    imp: null
  };

  function status(t, cls) { $('statusText').textContent = t; $('liveDot').className = 'ig-dot' + (cls ? ' ' + cls : ''); }
  function dateText(d) {
    if (!d) return '';
    if (/^\d{4}$/.test(d)) return d;
    var x = new Date(d + 'T00:00:00Z');
    return isNaN(x) ? d : x.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  }
  function when(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString([], { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  function plural(n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); }
  function filtered() { var f = S.f; return f.levels.length || f.apps.length || f.roles.length || f.states.length || f.from || f.to; }

  /* ---------- talking to the proxy ---------- */
  function post(path, body, password) {
    var headers = { 'Content-Type': 'application/json' };
    if (password) headers['X-Editor-Password'] = password; else if (S.editor) headers['X-Editor-Session'] = S.editor.token;
    return fetch(base + path, { method: 'POST', headers: headers, body: JSON.stringify(body || {}), cache: 'no-store' }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401 && !password) { S.editor = null; SI.clear(KEY); showSignedOut(); }
        if (!r.ok) { var e = new Error(j.error || 'The proxy replied ' + r.status); e.status = r.status; throw e; }
        return j;
      });
    });
  }
  function signIn() {
    return new Promise(function (resolve, reject) {
      var dlg = $('editorDialog'), form = $('editorForm');
      $('editorError').textContent = ''; $('editorName').value = ST.getJSON(KEY + '_name', '') || ''; $('rememberMe').checked = false;
      function done(ok) { form.removeEventListener('submit', submit); $('btnEditorCancel').removeEventListener('click', cancel); dlg.close(); if (ok) resolve(); else reject({ cancelled: true }); }
      function submit(ev) {
        ev.preventDefault();
        var name = $('editorName').value.trim().slice(0, 40), remember = $('rememberMe').checked;
        post('/qualify/editor', { name: name, remember: remember }, $('editorPassword').value).then(function (d) {
          S.editor = SI.save(KEY, { token: d.token, name: d.name, expires: d.expires }, remember);
          ST.setJSON(KEY + '_name', name); $('editorPassword').value = ''; done(true);
        }, function (e) { $('editorError').textContent = e.status === 401 ? 'That password is not right.' : e.status === 429 ? e.message : 'Could not check the password: ' + e.message; });
      }
      function cancel() { done(false); }
      form.addEventListener('submit', submit); $('btnEditorCancel').addEventListener('click', cancel);
      dlg.showModal(); $('editorPassword').focus();
    });
  }
  function showSignedOut() {
    S.data = null; S.idx = null;
    $('app').classList.add('hidden'); $('signinCard').classList.remove('hidden'); $('mergeBar').classList.add('hidden');
    $('headSub').textContent = 'Editors only';
    status('Signed out', 'wait');
  }
  function load() {
    if (!base) { status('No connection', 'err'); return; }
    if (!S.editor) { showSignedOut(); return; }
    status('Loading...', 'wait');
    post('/judges/get').then(setData, function (e) { if (e.status !== 401) status(e.message, 'err'); });
  }
  function change(body, okText) {
    status('Saving...', 'wait');
    return post('/judges/change', body).then(function (d) { setData(d); status(okText || 'Saved', 'ok'); return d; },
      function (e) { status('Not saved', 'err'); if (e.status !== 401) alert('Could not save: ' + e.message); throw e; });
  }
  function setData(d) {
    S.data = d; S.idx = R.build(d);
    if (S.open && !S.idx.judges.some(function (j) { return j.id === S.open; })) {
      // After a merge the judge has a new id: follow one of their names.
      var k = S.openKeys && S.openKeys.filter(function (x) { return S.idx.byKey[x]; })[0];
      S.open = k ? S.idx.byKey[k].id : null;
    }
    S.ticked = {};
    $('signinCard').classList.add('hidden'); $('app').classList.remove('hidden');
    status('Ready', 'ok');
    renderFilters(); renderAll(); renderEvents(); renderLog();
    $('who').innerHTML = 'Signed in' + (S.editor && S.editor.name ? ' as <strong>' + esc(S.editor.name) + '</strong>' : '') +
      ' · <button type="button" class="qa-link" id="btnSignOut">Sign out</button>' +
      (d.at ? '<br>Last change ' + esc(when(d.at)) + (d.by ? ' by ' + esc(d.by) : '') : '');
  }

  /* ---------- filters ---------- */
  function chip(f, v, label) {
    var on = S.f[f].indexOf(v) > -1;
    return '<button type="button" class="jh-chip' + (on ? ' on' : '') + '" data-f="' + f + '" data-v="' + esc(v) + '" aria-pressed="' + on + '">' + esc(label) + '</button>';
  }
  function renderFilters() {
    var p = R.present(S.data);
    var groups = {
      levels: R.LEVELS.map(function (l) { return chip('levels', l[0], l[1]); }),
      apps: R.APPS.map(function (a) { return chip('apps', a, a); }),
      roles: ROLE_CHIPS.map(function (r) { return chip('roles', r[0], r[1]); }),
      states: p.states.map(function (s) { return chip('states', s, s); })
    };
    Array.prototype.forEach.call(document.querySelectorAll('#filters .jh-chips'), function (el) { el.innerHTML = groups[el.getAttribute('data-f')].join(''); });
    var opts = function (cur, any) { return '<option value="">' + any + '</option>' + p.years.map(function (y) { return '<option' + (y === cur ? ' selected' : '') + '>' + y + '</option>'; }).join(''); };
    $('fFrom').innerHTML = opts(S.f.from, 'Any'); $('fTo').innerHTML = opts(S.f.to, 'Any');
    $('btnClear').classList.toggle('hidden', !filtered());
    var st = $('impState').value;
    $('impState').innerHTML = '<option value="">None</option>' + R.STATES.map(function (s) { return '<option' + (s === st ? ' selected' : '') + '>' + s + '</option>'; }).join('');
  }
  function setFilter(f, v) {
    if (f === 'from' || f === 'to') S.f[f] = v;
    else { var a = S.f[f], i = a.indexOf(v); if (i > -1) a.splice(i, 1); else a.push(v); }
    ST.setJSON(FKEY, S.f);
    renderFilters(); renderAll();
  }

  /* ---------- the list ---------- */
  function renderAll() { renderList(); renderJudge(); renderMergeBar(); }
  function sortRows(rows) {
    var c = S.sort.col, d = S.sort.dir;
    return rows.sort(function (a, b) {
      var x, y;
      if (c === 'name') { x = a.j.name.toLowerCase(); y = b.j.name.toLowerCase(); return x < y ? -d : x > y ? d : 0; }
      if (c === 'last') { x = a.s.last; y = b.s.last; } else if (c === 'events') { x = a.s.events; y = b.s.events; } else { x = a[c]; y = b[c]; }
      if (x !== y) return x < y ? -d : d;
      return a.j.name.localeCompare(b.j.name);
    });
  }
  function renderList() {
    if (!S.idx) return;
    var rows = sortRows(R.table(S.idx, S.f, S.q));
    var nEv = (S.data.events || []).length;
    $('headSub').textContent = plural(S.idx.judges.length, 'judge') + ' · ' + plural(nEv, 'event');
    $('count').textContent = rows.length;
    Array.prototype.forEach.call(document.querySelectorAll('.jh-table th[data-sort]'), function (th) {
      var on = th.getAttribute('data-sort') === S.sort.col;
      th.classList.toggle('on', on);
      th.setAttribute('aria-sort', on ? (S.sort.dir > 0 ? 'ascending' : 'descending') : 'none');
    });
    $('rows').innerHTML = rows.slice(0, ROWS_MAX).map(function (x) {
      var j = x.j, t = !!S.ticked[j.id];
      var n = function (v) { return '<td class="jh-n' + (v ? '' : ' jh-zero') + '">' + v + '</td>'; };
      return '<tr' + (S.open === j.id ? ' class="jh-open"' : '') + '>' +
        '<td class="jh-tick"><input type="checkbox" data-tick="' + esc(j.id) + '"' + (t ? ' checked' : '') + ' aria-label="Tick ' + esc(j.name) + ' to merge"></td>' +
        '<td><button type="button" class="jh-name" data-open="' + esc(j.id) + '">' + esc(j.name) + '</button>' + (j.merged ? ' <i class="fa-solid fa-link jh-linked" title="Merged" aria-label="Merged"></i>' : '') + '</td>' +
        n(x.s.events) + n(x.CJP) + n(x.DD) + n(x.E) + n(x.HD) + '<td class="jh-n jh-date">' + esc(x.s.last.slice(0, 7)) + '</td></tr>';
    }).join('') || '<tr><td colspan="8" class="ig-muted">' + (S.data.events.length ? 'No judges match.' : 'Nothing imported yet: open Import panels below.') + '</td></tr>';
    $('more').textContent = rows.length > ROWS_MAX ? 'Showing the first ' + ROWS_MAX + '. Search or filter to see the rest.' : '';
  }

  /* ---------- one judge ---------- */
  function judgeById(id) { return S.idx && S.idx.judges.filter(function (j) { return j.id === id; })[0]; }
  function openJudge(id) {
    S.open = id; var j = judgeById(id); S.openKeys = j ? j.keys.slice() : null;
    renderAll();
    $('judgeCard').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function counts(obj, names) {
    return Object.keys(obj).sort(function (a, b) { return obj[b] - obj[a]; }).map(function (k) { return esc((names && names[k]) || k) + ' ' + obj[k]; }).join(' · ');
  }
  function renderJudge() {
    var card = $('judgeCard'), j = S.open && judgeById(S.open);
    if (!j) { card.classList.add('hidden'); card.innerHTML = ''; return; }
    var s = R.stats(j, S.f), all = filtered() ? R.stats(j, null) : null;
    var apps = R.APPS.filter(function (a) { return Object.keys(s.grid).some(function (r) { return s.grid[r][a]; }); });
    if (Object.keys(s.grid).some(function (r) { return s.grid[r]['?']; })) apps.push('?');
    var roles = R.ROLES.map(function (r) { return r[0]; }).filter(function (r) { return s.grid[r]; });
    var grid = roles.length ? '<div class="ig-table-wrap"><table class="jh-grid"><thead><tr><th>Role</th>' + apps.map(function (a) { return '<th class="jh-n">' + esc(a) + '</th>'; }).join('') + '<th class="jh-n">All</th></tr></thead><tbody>' +
      roles.map(function (r) {
        return '<tr><th>' + esc(ROLE_NAME[r] || r) + '</th>' + apps.map(function (a) { var v = s.grid[r][a] || 0; return '<td class="jh-n' + (v ? '' : ' jh-zero') + '">' + v + '</td>'; }).join('') + '<td class="jh-n"><strong>' + (s.roles[r] || 0) + '</strong></td></tr>';
      }).join('') + '</tbody></table></div>' : '';
    var written = Object.keys(j.written).filter(function (w) { return w !== j.name; });
    var maybe = R.maybeSame(S.idx, j);
    var evs = s.list.map(function (x) {
      var e = x.e, roleText = Object.keys(x.roles).map(function (k) { return esc(k) + (x.roles[k] > 1 ? ' ×' + x.roles[k] : ''); }).join(', ');
      return '<li><span class="jh-ev-date">' + esc(dateText(x.d)) + '</span><span class="jh-ev-name">' + esc(e.n) + '</span>' +
        '<span class="ig-muted">' + esc([e.st, LEVEL_NAME[e.lv]].filter(Boolean).join(' · ')) + '</span><span class="jh-ev-roles">' + roleText + '</span></li>';
    }).join('');
    card.innerHTML =
      '<div class="jh-jhead"><h2>' + esc(j.name) + '</h2><button type="button" class="ig-btn ig-ibtn" id="btnCloseJudge" aria-label="Close"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></div>' +
      (j.merged ? '<p class="ig-muted">Merged from ' + j.keys.map(function (k) { return esc(R.keyLabel(k)); }).join(', ') + '</p>' : '') +
      (written.length ? '<p class="ig-muted">Written as ' + written.map(esc).join(', ') + '</p>' : '') +
      (filtered() ? '<p class="jh-filtered">Filtered: ' + s.events + ' of ' + all.events + ' events. <button type="button" class="qa-link" id="btnClear2">Clear filters</button></p>' : '') +
      '<div class="ig-tiles"><div class="ig-tile"><span>' + s.events + '</span><small>Events</small></div><div class="ig-tile"><span>' + s.spots + '</span><small>Panel spots</small></div>' +
      '<div class="ig-tile"><span class="jh-tile-date">' + esc(dateText(s.first) || '-') + '</span><small>First</small></div><div class="ig-tile"><span class="jh-tile-date">' + esc(dateText(s.last) || '-') + '</span><small>Last</small></div></div>' +
      '<p class="jh-facts">' + (Object.keys(s.states).length ? '<strong>States</strong> ' + counts(s.states) + '<br>' : '') +
      '<strong>Panels</strong> ' + counts(s.levels, LEVEL_NAME) + '<br><strong>Apparatus</strong> ' + counts(s.apps) + '</p>' +
      grid +
      (maybe.length ? '<div class="jh-maybe"><span class="ig-muted">Could be the same as</span> ' + maybe.map(function (o) {
        return '<button type="button" class="jh-chip" data-same="' + esc(o.id) + '">' + esc(o.name) + '</button>';
      }).join(' ') + '</div>' : '') +
      '<div class="jh-actions">' +
        '<button type="button" class="ig-btn" id="btnName">' + (j.merged ? 'Rename' : 'Give full name') + '</button>' +
        (j.merged ? '<button type="button" class="ig-btn" id="btnSplit">Split back</button>' : '') +
      '</div>' +
      '<h3 class="jh-sub">Events <span class="ig-muted">' + s.events + '</span></h3><ul class="jh-evs">' + (evs || '<li class="ig-muted">None under these filters.</li>') + '</ul>';
    card.classList.remove('hidden');
  }

  /* ---------- merging ---------- */
  function tickedJudges() { return Object.keys(S.ticked).map(judgeById).filter(Boolean); }
  function renderMergeBar() {
    var t = tickedJudges();
    $('mergeBar').classList.toggle('hidden', !t.length);
    $('mergeText').textContent = plural(t.length, 'name') + ' ticked';
    $('btnMerge').textContent = t.length > 1 ? 'Merge' : 'Name';
  }
  // list: judges to join into one. renameId: rename that merged judge only.
  function mergeDialog(list, renameId) {
    var dlg = $('mergeDialog'), form = $('mergeForm');
    var fullest = list.map(function (j) { return j.name; }).filter(function (n) { return n.indexOf('(') < 0; }).sort(function (a, b) { return b.length - a.length; })[0] || '';
    $('mergeTitle').textContent = renameId ? 'Rename' : list.length > 1 ? 'Merge into one judge' : 'Full name';
    $('mergeList').textContent = renameId ? '' : list.map(function (j) { return j.name; }).join(' + ');
    $('mergeName').value = renameId ? list[0].name : fullest;
    $('mergeError').textContent = '';
    function done() { form.removeEventListener('submit', submit); $('btnMergeCancel').removeEventListener('click', cancel); dlg.close(); }
    function submit(ev) {
      ev.preventDefault();
      var name = $('mergeName').value.trim();
      if (!name) { $('mergeError').textContent = 'Type the judge\u2019s name.'; return; }
      var body = renameId ? { op: 'rename', id: renameId, name: name }
        : { op: 'merge', name: name, ids: list.filter(function (j) { return j.merged; }).map(function (j) { return j.id; }),
            keys: [].concat.apply([], list.map(function (j) { return j.keys; })) };
      S.openKeys = body.keys || S.openKeys;
      if (!renameId && list.some(function (j) { return j.id === S.open; })) S.open = '-';
      done();
      change(body, renameId ? 'Renamed' : 'Merged');
    }
    function cancel() { done(); }
    form.addEventListener('submit', submit); $('btnMergeCancel').addEventListener('click', cancel);
    dlg.showModal(); $('mergeName').focus(); $('mergeName').select();
  }

  /* ---------- importing ---------- */
  function impOpts(file) { return { level: $('impLevel').value, state: $('impState').value, event: $('impEvent').value.trim(), date: $('impDate').value, file: file }; }
  function readRows(rows, file) {
    var parsed = R.readSheet(rows, impOpts(file));
    S.imp = { rows: rows, file: file, parsed: parsed };
    renderImport();
    return parsed;
  }
  function renderImport() {
    var el = $('impPreview');
    if (!S.imp) { el.innerHTML = ''; return; }
    var p = S.imp.parsed;
    if (!p.events.length) {
      el.innerHTML = '<p class="qa-flag-text">Nothing to import from ' + esc(S.imp.file) + '. It needs ' + p.missing.map(esc).join(', ') + '.</p>';
      return;
    }
    var sum = R.importSummary(p, S.data);
    var lv = {}; p.events.forEach(function (e) { lv[e.lv] = (lv[e.lv] || 0) + 1; });
    var noApp = 0, other = 0; p.events.forEach(function (e) { e.rows.forEach(function (r) { if (!r[2]) noApp++; if (r[3] === 'Other') other++; }); });
    el.innerHTML = '<div class="jh-imp-sum"><p><strong>' + esc(S.imp.file) + '</strong>' + (S.imp.rows.sheet ? ' · tab ' + esc(S.imp.rows.sheet) : '') + '</p>' +
      '<p>' + plural(sum.spots, 'panel spot') + ' in ' + plural(sum.events, 'event') + ' (' + sum.added + ' new, ' + sum.replaced + ' replace ones already here). ' +
      counts(lv, LEVEL_NAME) + '.</p>' +
      (sum.skipped ? '<p class="ig-muted">' + plural(sum.skipped, 'row') + ' without a name or event skipped.</p>' : '') +
      (noApp ? '<p class="qa-flag-text">' + plural(noApp, 'spot') + ' with no apparatus.</p>' : '') +
      (other ? '<p class="ig-muted">' + plural(other, 'spot') + ' with a role read as Other.</p>' : '') +
      (p.missing.length ? '<p class="qa-flag-text">Not found: ' + p.missing.map(esc).join(', ') + '.</p>' : '') +
      '<div class="qa-run"><button type="button" class="ig-btn" id="btnImpCancel">Cancel</button><button type="button" class="ig-btn ig-primary" id="btnImport">Import</button></div></div>';
  }
  // A workbook: the tab chosen under Tab, else the first tab with every column needed (else the first tab).
  function showTabs(rows) {
    var tabs = rows.sheets || [];
    $('impSheet').innerHTML = tabs.map(function (t) { return '<option' + (t === rows.sheet ? ' selected' : '') + '>' + esc(t) + '</option>'; }).join('');
    $('impSheetWrap').classList.toggle('hidden', tabs.length < 2);
  }
  // A workbook: the tab chosen under Tab, else the tab that reads best (apparatus and role found for most rows).
  function readWorkbook(buf, name, tab) {
    return XlsxLite.read(buf, tab ? { sheet: tab } : null).then(function (first) {
      var score = function (rows) { var p = R.readSheet(rows, impOpts(name)); return p.missing.length ? 0 : R.quality(p) + (p.spots ? 0.001 : 0); };
      var best = first, bestScore = score(first);
      if (tab || bestScore >= 0.9) { showTabs(first); readRows(first, name); return; }
      var rest = (first.sheets || []).slice(1);
      return (function next() {
        var t = rest.shift();
        if (!t) { showTabs(best); readRows(best, name); return; }
        return XlsxLite.read(buf, { sheet: t }).then(function (rows) {
          var sc = score(rows);
          if (sc > bestScore) { best = rows; bestScore = sc; }
          if (sc >= 0.9) rest = [];
          return next();
        });
      })();
    });
  }
  function onFile() {
    var f = $('impFile').files[0]; if (!f) return;
    S.imp = null; $('impPreview').innerHTML = '<p class="ig-muted">Reading...</p>';
    var fail = function (e) { $('impPreview').innerHTML = '<p class="qa-flag-text">' + esc((e && e.message) || "That file couldn't be read.") + '</p>'; };
    if (/\.(csv|tsv|txt)$/i.test(f.name)) { $('impSheetWrap').classList.add('hidden'); f.text().then(function (t) { readRows(R.parseCSV(t), f.name); }, fail); return; }
    S.tab = '';
    f.arrayBuffer().then(function (buf) { S.buf = buf; return readWorkbook(buf, f.name); }).catch(fail);
  }
  function doImport() {
    if (!S.imp || !S.imp.parsed.events.length) return;
    var p = S.imp.parsed, btn = $('btnImport'); btn.disabled = true; btn.textContent = 'Importing...';
    change({ op: 'import', file: S.imp.file, events: p.events }, 'Imported').then(function () {
      S.imp = null; S.buf = null; S.tab = ''; $('impFile').value = ''; $('impPaste').value = ''; $('impSheetWrap').classList.add('hidden');
      $('impPreview').innerHTML = '<p class="ig-muted">Imported ' + plural(p.spots, 'panel spot') + ' in ' + plural(p.events.length, 'event') + '.</p>';
    }, function () { btn.disabled = false; btn.textContent = 'Import'; });
  }

  /* ---------- events kept, change log ---------- */
  function renderEvents() {
    var q = $('evFind').value.trim().toLowerCase(), evs = (S.data.events || []).slice().sort(function (a, b) { return (b.d || '').localeCompare(a.d || ''); });
    $('evCount').textContent = evs.length;
    $('evList').innerHTML = evs.filter(function (e) { return !q || (e.n + ' ' + e.st).toLowerCase().indexOf(q) > -1; }).slice(0, 300).map(function (e) {
      return '<li><div><span class="jh-ev-name">' + esc(e.n) + '</span><span class="ig-muted">' + esc([dateText(e.d), e.st, LEVEL_NAME[e.lv], plural(e.rows.length, 'spot')].filter(Boolean).join(' · ')) + '</span></div>' +
        '<button type="button" class="ev-x jh-x" data-drop="' + esc(e.k) + '" aria-label="Delete ' + esc(e.n) + '"><i class="fa-solid fa-trash-can" aria-hidden="true"></i></button></li>';
    }).join('') || '<li class="ig-muted">None yet.</li>';
  }
  function renderLog() {
    $('logList').innerHTML = (S.data.log || []).slice(0, 80).map(function (l) {
      return '<li><span class="ig-muted">' + esc(when(l.at)) + (l.by ? ' · ' + esc(l.by) : '') + '</span><br>' + esc(l.text) + '</li>';
    }).join('') || '<li class="ig-muted">No changes yet.</li>';
  }

  /* ---------- wiring ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    $('impLevel').innerHTML = R.LEVELS.map(function (l) { return '<option value="' + l[0] + '">' + esc(l[1]) + '</option>'; }).join('');
    $('btnSignIn').addEventListener('click', function () { signIn().then(load, function () {}); });
    $('who').addEventListener('click', function (e) { if (e.target.id === 'btnSignOut') { SI.clear(KEY); S.editor = null; showSignedOut(); } });
    $('q').addEventListener('input', function () { S.q = this.value; renderList(); });
    $('filters').addEventListener('click', function (e) { var b = e.target.closest('[data-f][data-v]'); if (b) setFilter(b.getAttribute('data-f'), b.getAttribute('data-v')); });
    $('fFrom').addEventListener('change', function () { setFilter('from', this.value); });
    $('fTo').addEventListener('change', function () { setFilter('to', this.value); });
    function clear() { S.f = { levels: [], apps: [], roles: [], states: [], from: '', to: '' }; ST.setJSON(FKEY, S.f); renderFilters(); renderAll(); }
    $('btnClear').addEventListener('click', clear);
    document.querySelector('.jh-table thead').addEventListener('click', function (e) {
      var th = e.target.closest('[data-sort]'); if (!th) return;
      var c = th.getAttribute('data-sort');
      S.sort = { col: c, dir: S.sort.col === c ? -S.sort.dir : (c === 'name' ? 1 : -1) };
      renderList();
    });
    $('rows').addEventListener('click', function (e) {
      var b = e.target.closest('[data-open]'); if (b) { openJudge(b.getAttribute('data-open')); return; }
      var t = e.target.closest('[data-tick]'); if (t) { var id = t.getAttribute('data-tick'); if (t.checked) S.ticked[id] = true; else delete S.ticked[id]; renderMergeBar(); }
    });
    $('judgeCard').addEventListener('click', function (e) {
      var j = judgeById(S.open); if (!j) return;
      var t = e.target.closest('button'); if (!t) return;
      if (t.id === 'btnCloseJudge') { S.open = null; renderAll(); }
      else if (t.id === 'btnClear2') clear();
      else if (t.id === 'btnName') mergeDialog([j], j.merged ? j.id : null);
      else if (t.id === 'btnSplit') { if (confirm('Split ' + j.name + ' back into ' + j.keys.map(function (k) { return R.keyLabel(k); }).join(', ') + '?')) { S.openKeys = j.keys.slice(); S.open = '-'; change({ op: 'split', id: j.id }, 'Split'); } }
      else if (t.hasAttribute('data-same')) { var o = judgeById(t.getAttribute('data-same')); if (o) mergeDialog([o, j]); }
    });
    $('btnUntick').addEventListener('click', function () { S.ticked = {}; renderList(); renderMergeBar(); });
    $('btnMerge').addEventListener('click', function () { var t = tickedJudges(); if (t.length) mergeDialog(t); });
    $('impFile').addEventListener('change', onFile);
    $('impSheet').addEventListener('change', function () { S.tab = this.value; if (S.buf) readWorkbook(S.buf, S.imp ? S.imp.file : 'file', S.tab).catch(function () {}); });
    // A changed setting reads the sheet again (a workbook with no tab chosen looks again for the tab to use).
    ['impLevel', 'impState', 'impEvent', 'impDate'].forEach(function (id) {
      $(id).addEventListener('change', function () {
        if (!S.imp) return;
        if (S.buf && !S.tab && S.imp.parsed.missing.length) readWorkbook(S.buf, S.imp.file).catch(function () {});
        else readRows(S.imp.rows, S.imp.file);
      });
    });
    $('btnPaste').addEventListener('click', function () { $('impSheetWrap').classList.add('hidden'); S.buf = null; readRows(R.parseCSV($('impPaste').value), 'Pasted rows'); });
    $('impPreview').addEventListener('click', function (e) {
      if (e.target.id === 'btnImport') doImport();
      if (e.target.id === 'btnImpCancel') { S.imp = null; renderImport(); }
    });
    $('evFind').addEventListener('input', renderEvents);
    $('evList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-drop]'); if (!b) return;
      var k = b.getAttribute('data-drop'), ev = S.data.events.filter(function (x) { return x.k === k; })[0];
      if (ev && confirm('Delete ' + ev.n + ' (' + plural(ev.rows.length, 'panel spot') + ')? Import it again to put it back.')) change({ op: 'dropEvent', k: k }, 'Deleted');
    });
    load();
  });
})();
