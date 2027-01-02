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
  var ROWS_MAX = 400, SUGG_MAX = 300;
  var LEVEL_NAME = {}; R.LEVELS.forEach(function (l) { LEVEL_NAME[l[0]] = l[1]; });
  var ROLE_NAME = {}; R.ROLES.forEach(function (r) { ROLE_NAME[r[0]] = r[1]; });
  var ROLE_CHIPS = [['CJP', 'Chair'], ['DD', 'DD'], ['E', 'E'], ['HD', 'HD'], ['ToF', 'ToF'], ['Other', 'Other']];

  var S = {
    editor: SI.load(KEY), data: null, idx: null, open: null, ticked: {}, sort: { col: 'events', dir: -1 }, q: '',
    f: Object.assign({ levels: [], apps: [], roles: [], states: [], from: '', to: '' }, ST.getJSON(FKEY, {})),
    imp: null
  };
  // A saved filter for a discipline no longer shown (SYN, now part of TRP) would hide everyone: drop it.
  S.f.apps = (S.f.apps || []).filter(function (a) { return R.APPS.indexOf(a) > -1; });
  S.f.roles = (S.f.roles || []).filter(function (r) { return r !== 'Res'; });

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
    S.data = null; S.idx = null; S.backups = null; $('backupCard').open = false; $('backupList').innerHTML = '';
    $('app').classList.add('hidden'); $('signinCard').classList.remove('hidden'); $('mergeBar').classList.add('hidden');
    $('headSub').textContent = 'Editors only';
    status('Signed out', 'wait');
  }
  function load() {
    if (!base) { status('No connection', 'err'); return; }
    if (!S.editor) { showSignedOut(); return; }
    status('Loading...', 'wait');
    post('/judges/get').then(setData, function (e) { if (e.status !== 401) status(e.message, 'err'); });
    // The AGC qualifying events (public: the Events page list).
    fetch(base + '/qualify/decisions', { cache: 'no-store' }).then(function (r) { return r.ok ? r.json() : null; }).then(function (d) {
      var L = (d && d.eventLibrary) || { events: [] };
      S.agc = (L.events || []).filter(function (e) { return e.uses && e.uses.agc === 'scores'; });
      renderAgc();
    }, function () { S.agc = null; renderAgc(); });
  }
  function change(body, okText, path) {
    status('Saving...', 'wait');
    return post(path || '/judges/change', body).then(function (d) { setData(d); status(okText || 'Saved', 'ok'); return d; },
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
    renderFilters(); renderAll(); renderSuggest(); renderAgc(); renderEvents(); renderLog(); renderKey();
    if ($('backupCard').open) loadBackups();
    $('who').innerHTML = 'Signed in' + (S.editor && S.editor.name ? ' as <strong>' + esc(S.editor.name) + '</strong>' : '') +
      ' · <button type="button" class="qa-link" id="btnSignOut">Sign out</button>' +
      ' · <button type="button" class="qa-link" id="btnTools" aria-expanded="' + !$('importTools').classList.contains('hidden') + '">Import tools</button>' +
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
  // A discipline column sorts three ways, in turn: most spots, most recent, longest since. Judges with none go last.
  var APP_MODES = ['n', 'recent', 'long'], APP_MODE_NAME = { n: 'most', recent: 'recent', long: 'longest since' };
  function sortRows(rows) {
    var c = S.sort.col, d = S.sort.dir, m = S.sort.mode;
    return rows.sort(function (a, b) {
      var x, y;
      if (c === 'name') { x = a.j.name.toLowerCase(); y = b.j.name.toLowerCase(); return x < y ? -d : x > y ? d : 0; }
      if (a.byApp[c]) {
        var p = a.byApp[c], q = b.byApp[c];
        if (!p.n !== !q.n) return p.n ? -1 : 1;
        if (m === 'n') { x = q.n; y = p.n; } else if (m === 'recent') { x = q.last; y = p.last; } else { x = p.last; y = q.last; }
        if (x !== y) return x < y ? -1 : 1;
      } else {
        x = a.s.events; y = b.s.events;
        if (x !== y) return x < y ? -d : d;
      }
      return a.j.name.localeCompare(b.j.name);
    });
  }
  function ageClass(m) { return m == null ? '' : m < 12 ? 'jh-age-1' : m < 24 ? 'jh-age-2' : 'jh-age-3'; }
  // One discipline cell: spots, then roles (C chair, D DD, E, H HD/ToF), then how long since.
  function appCell(b) {
    if (!b.n) return '<td class="jh-app jh-zero">-</td>';
    var roles = [['C', b.CJP], ['D', b.DD], ['E', b.E], ['H', b.HD]].filter(function (r) { return r[1]; }).map(function (r) { return r[0] + r[1]; }).join(' ');
    var m = R.monthsSince(b.last);
    return '<td class="jh-app"><strong>' + b.n + '</strong>' + (roles ? '<span class="jh-roles">' + esc(roles) + '</span>' : '') +
      (m != null ? '<span class="jh-age ' + ageClass(m) + '" title="Last ' + esc(dateText(b.last)) + '">' + esc(R.sinceText(m)) + '</span>' : '') + '</td>';
  }
  function renderList() {
    if (!S.idx) return;
    var rows = sortRows(R.table(S.idx, S.f, S.q));
    // Only the disciplines some panel has (e.g. no TUM column until a tumbling panel is imported).
    var have = {}; (S.data.events || []).forEach(function (e) { e.rows.forEach(function (r) { R.normApp(r[2]).split('/').forEach(function (a) { have[a] = 1; }); }); });
    var apps = R.APPS.filter(function (a) { return have[a]; });
    var nEv = (S.data.events || []).length;
    $('headSub').textContent = plural(S.idx.judges.length, 'judge') + ' · ' + plural(nEv, 'event');
    $('count').textContent = rows.length;
    Array.prototype.forEach.call(document.querySelectorAll('.jh-table th[data-sort]'), function (th) {
      var c = th.getAttribute('data-sort'), on = c === S.sort.col, app = R.APPS.indexOf(c) > -1;
      th.classList.toggle('on', on);
      th.setAttribute('aria-sort', on && !app ? (S.sort.dir > 0 ? 'ascending' : 'descending') : 'none');
      if (app) th.classList.toggle('hidden', !have[c]);
      var sub = th.querySelector('.jh-mode'); if (sub) sub.textContent = on && app ? APP_MODE_NAME[S.sort.mode] : '';
    });
    $('rows').innerHTML = rows.slice(0, ROWS_MAX).map(function (x) {
      var j = x.j, t = !!S.ticked[j.id];
      return '<tr' + (S.open === j.id ? ' class="jh-open"' : '') + '>' +
        '<td class="jh-tick"><input type="checkbox" data-tick="' + esc(j.id) + '"' + (t ? ' checked' : '') + ' aria-label="Tick ' + esc(j.name) + ' to merge"></td>' +
        '<td><button type="button" class="jh-name" data-open="' + esc(j.id) + '">' + esc(j.name) + '</button></td>' +
        '<td class="jh-n">' + x.s.events + '</td>' + apps.map(function (a) { return appCell(x.byApp[a]); }).join('') + '</tr>';
    }).join('') || '<tr><td colspan="' + (3 + apps.length) + '" class="ig-muted">' + (S.data.events.length ? 'No judges match.' : 'Nothing imported yet: tap Import tools at the bottom.') + '</td></tr>';
    $('more').textContent = rows.length > ROWS_MAX ? 'Showing the first ' + ROWS_MAX + '. Search or filter to see the rest.' : '';
  }

  /* ---------- suggested merges ---------- */
  function renderSuggest() {
    var list = R.suggestions(S.idx, S.data.notSame);
    S.sugg = list.slice(0, SUGG_MAX);
    S.sugTick = S.sugTick || {};
    $('sugCount').textContent = list.length || '';
    $('sugBar').classList.toggle('hidden', !list.length);
    $('sugList').innerHTML = S.sugg.map(function (x, i) {
      var who = function (j) { return '<button type="button" class="jh-name" data-open="' + esc(j.id) + '">' + esc(j.name) + '</button> <span class="ig-muted">' + plural(j.spots.length, 'spot') + '</span>'; };
      var on = !!S.sugTick[R.pairKey(x.a.id, x.b.id)];
      return '<li><input type="checkbox" class="jh-sug-tick" data-sugtick="' + i + '"' + (on ? ' checked' : '') + ' aria-label="Tick ' + esc(x.a.name) + ' and ' + esc(x.b.name) + '">' +
        '<div class="jh-sug-who">' + who(x.a) + ' <span class="ig-muted">and</span> ' + who(x.b) + '<br><span class="ig-muted">' + esc(x.why) + ' · keeps ' + esc(R.fullestName([x.a, x.b])) + '</span></div>' +
        '<div class="jh-sug-btns"><button type="button" class="ig-btn" data-notsame="' + i + '">Not the same</button><button type="button" class="ig-btn ig-primary" data-merge="' + i + '">Merge</button></div></li>';
    }).join('') || '<li class="ig-muted">No suggestions.</li>';
    renderSugBar();
  }
  function tickedSugg() { return (S.sugg || []).filter(function (x) { return S.sugTick[R.pairKey(x.a.id, x.b.id)]; }); }
  function renderSugBar() {
    var t = tickedSugg(), all = S.sugg || [];
    $('btnSugMerge').disabled = !t.length;
    $('btnSugMerge').textContent = t.length ? 'Merge selected (' + t.length + ')' : 'Merge selected';
    $('sugAll').checked = !!all.length && t.length === all.length;
    $('sugAll').indeterminate = !!t.length && t.length < all.length;
  }
  // Every ticked pair at once, in one save: pairs sharing a judge become one judge, keeping the full name.
  function mergeTicked() {
    var groups = R.mergeGroups(tickedSugg()); if (!groups.length) return;
    var text = groups.map(function (g) { return g.name + ' (' + g.judges.map(function (j) { return j.name; }).join(' + ') + ')'; });
    if (!confirm('Merge ' + plural(groups.length, 'judge') + '?\n\n' + text.slice(0, 25).join('\n') + (text.length > 25 ? '\n... and ' + (text.length - 25) + ' more' : ''))) return;
    S.sugTick = {};
    change({ op: 'mergeMany', merges: groups.map(function (g) { return { name: g.name, keys: g.keys }; }) }, 'Merged ' + plural(groups.length, 'judge'));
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
      }).join('') +
      '<tr class="jh-grid-last"><th>Last</th>' + apps.map(function (a) { return '<td class="jh-n jh-date">' + esc(dateText(s.lastApp[a] || '') || '-') + '</td>'; }).join('') + '<td class="jh-n jh-date">' + esc(dateText(s.last) || '-') + '</td></tr>' +
      '<tr><th>Since</th>' + apps.map(function (a) { var m = R.monthsSince(s.lastApp[a]); return '<td class="jh-n"><span class="jh-age ' + ageClass(m) + '">' + esc(R.sinceText(m) || '-') + '</span></td>'; }).join('') +
      '<td class="jh-n"><span class="jh-age ' + ageClass(R.monthsSince(s.last)) + '">' + esc(R.sinceText(R.monthsSince(s.last)) || '-') + '</span></td></tr>' +
      '</tbody></table></div>' : '';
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
      (p.ignored ? '<p class="ig-muted">' + plural(p.ignored, 'row') + ' left out: admin duties (VSA recording) or Video in a judge\u2019s slot.</p>' : '') +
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

  /* ---------- AGC qualifying events: panels here or not ---------- */
  function renderAgc() {
    var el = $('agcList');
    if (!S.data) return;
    if (!S.agc) { el.innerHTML = '<li class="ig-muted">' + (S.agc === null ? 'Could not load the Events page list.' : 'Loading...') + '</li>'; return; }
    var list = R.agcPanels(S.agc, S.data.events, S.data.agcLinks || {});
    $('agcCount').textContent = list.length ? list.filter(function (x) { return x.panel; }).length + ' of ' + list.length : '';
    el.innerHTML = list.map(function (x) {
      var ev = x.ev, p = x.panel;
      var head = '<span class="jh-agc-tick' + (p ? ' on' : '') + '" aria-label="' + (p ? 'Panels here' : 'No panels yet') + '">' +
        '<i class="' + (p ? 'fa-solid fa-circle-check' : 'fa-regular fa-circle') + '" aria-hidden="true"></i></span>' +
        '<div class="jh-agc-ev"><span class="jh-ev-name">' + esc(ev.name) + '</span><span class="ig-muted">' + esc([dateText(ev.begin), ev.host].filter(Boolean).join(' · ')) + '</span>';
      if (p) {
        return '<li>' + head + '<span class="jh-agc-panel">Panels: ' + esc(p.n) + ' <span class="ig-muted">(' + plural(p.rows.length, 'spot') + ')</span>' +
          (x.linked ? ' <button type="button" class="jh-x" data-agcunlink="' + esc(ev.id) + '" aria-label="Undo the link for ' + esc(ev.name) + '">×</button>' : '') + '</span></div></li>';
      }
      var c = R.agcCandidates(ev, S.data.events).slice(0, 15);
      return '<li>' + head + (c.length ? '<select class="ig-select jh-agc-link" data-agclink="' + esc(ev.id) + '" aria-label="Link panels for ' + esc(ev.name) + '"><option value="">Link panels...</option>' +
        c.map(function (pe) { return '<option value="' + esc(pe.k) + '">' + esc(dateText(pe.d) + ' · ' + pe.n) + '</option>'; }).join('') + '</select>' : '<span class="ig-muted">No panels from ' + esc(ev.host || 'there') + ' yet</span>') + emailLine(ev) + '</div></li>';
    }).join('') || '<li class="ig-muted">No events are ticked for AGC scores on the Events page.</li>';
  }
  // The envelope under each event still without panels: a ready-to-send email to that state's judging coordinator asking for the panels.
  function emailLine(ev) {
    var st = R.agcRegion(ev), who = st && (S.data.contacts || {})[st];
    if (!st) return '';
    if (!who) return '<span class="jh-agc-mail"><button type="button" class="jh-link" data-mailset="' + esc(ev.id) + '"><i class="fa-solid fa-envelope" aria-hidden="true"></i> Ask the ' + esc(st) + ' coordinator for panels</button></span>';
    return '<span class="jh-agc-mail"><a href="' + esc(R.panelEmail(ev, who, S.editor && S.editor.name).gmail) + '" target="_blank" rel="noopener"><i class="fa-solid fa-envelope" aria-hidden="true"></i> Email ' + esc(who.name) + '</a>' +
      ' <button type="button" class="jh-link ig-muted" data-mailset="' + esc(ev.id) + '" aria-label="Change the ' + esc(st) + ' coordinator">change</button></span>';
  }
  // Ask for (or change) a state's coordinator. Saved in the private Judge History data, then the draft opens.
  function contactDialog(ev) {
    var st = R.agcRegion(ev), dlg = $('contactDialog'), form = $('contactForm'), old = (S.data.contacts || {})[st] || {};
    $('contactTitle').textContent = st === 'AUS' ? 'National judging coordinator' : st + ' judging coordinator';
    $('contactName').value = old.name || ''; $('contactEmail').value = old.email || ''; $('contactError').textContent = '';
    function done() { form.removeEventListener('submit', submit); $('btnContactCancel').removeEventListener('click', done); dlg.close(); }
    function submit(e) {
      e.preventDefault();
      var name = $('contactName').value.trim(), email = $('contactEmail').value.trim();
      if (email && !name) { $('contactError').textContent = 'Type their name.'; return; }
      change({ op: 'contact', st: st, name: name, email: email }, email ? 'Saved' : 'Removed').then(function (d) {
        done(); var who = (d.contacts || {})[st];
        if (who) { var url = R.panelEmail(ev, who, S.editor && S.editor.name).gmail; if (!window.open(url, '_blank', 'noopener')) location.href = url; }
      }, function (err) { $('contactError').textContent = err.message || 'Not saved'; });
    }
    form.addEventListener('submit', submit); $('btnContactCancel').addEventListener('click', done);
    dlg.showModal(); $('contactName').focus();
  }
  function agcEvent(id) { return (S.agc || []).filter(function (e) { return e.id === id; })[0] || { id: id, name: id }; }

  /* ---------- Claude's import key ---------- */
  // Shown once, just after it is made: the proxy keeps only a scrambled copy (a hash).
  function renderKey() {
    var k = (S.data && S.data.importKey) || {};
    $('keyState').innerHTML = k.on ? '<span class="jh-key-on">On</span> <span class="ig-muted">since ' + esc(when(k.at)) + (k.by ? ' (' + esc(k.by) + ')' : '') + '</span>' : '<span class="ig-muted">Off</span>';
    $('btnKeyNew').textContent = k.on ? 'Make a new key' : 'Make a key';
    $('btnKeyOff').classList.toggle('hidden', !k.on);
    $('keyShow').classList.toggle('hidden', !S.newKey);
    $('keyValue').value = S.newKey || '';
    $('btnKeyCopy').textContent = 'Copy';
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

  /* ---------- backups (made by the proxy: monthly, and before the first change of a day) ---------- */
  var BACKUP_KIND = { month: 'Monthly', day: 'Before changes that day', restore: 'Before a restore' };
  function loadBackups() {
    post('/judges/backups', { op: 'list' }).then(renderBackups, function (e) {
      if (e.status !== 401) $('backupList').innerHTML = '<li class="qa-flag-text">Could not load the backups: ' + esc(e.message) + '</li>';
    });
  }
  function backupSize(b) { return plural(b.events, 'event') + ', ' + plural(b.spots, 'spot'); }
  function renderBackups(x) {
    S.backups = x;
    $('backupState').textContent = x.checked ? 'Last monthly check ' + when(x.checked) : 'Made automatically';
    $('backupList').innerHTML = x.list.map(function (b) {
      return '<li><div><span class="jh-ev-name">' + esc(when(b.at)) + '</span><span class="ig-muted">' + esc((BACKUP_KIND[b.kind] || 'Backup') + ' · ' + backupSize(b)) + '</span></div>' +
        '<button type="button" class="ig-btn" data-restore="' + esc(b.id) + '" aria-label="Restore the backup from ' + esc(when(b.at)) + '">Restore</button></li>';
    }).join('') || '<li class="ig-muted">None yet. The first is made within a day.</li>';
  }
  function restoreBackup(id) {
    var b = ((S.backups || {}).list || []).filter(function (x) { return x.id === id; })[0]; if (!b) return;
    if (!confirm('Put Judge History back to ' + when(b.at) + ' (' + backupSize(b) + ')?\n\nEvery change made since then is undone. What is here now is backed up first.')) return;
    change({ op: 'restore', id: id }, 'Restored', '/judges/backups').catch(function () {});
  }

  /* ---------- wiring ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    $('impLevel').innerHTML = R.LEVELS.map(function (l) { return '<option value="' + l[0] + '">' + esc(l[1]) + '</option>'; }).join('');
    $('btnSignIn').addEventListener('click', function () { signIn().then(load, function () {}); });
    $('who').addEventListener('click', function (e) {
      if (e.target.id === 'btnSignOut') { SI.clear(KEY); S.editor = null; showSignedOut(); }
      // Importing a sheet and the import key: tucked away (panels usually come in through Claude).
      if (e.target.id === 'btnTools') {
        var box = $('importTools'), show = box.classList.contains('hidden');
        box.classList.toggle('hidden', !show); e.target.setAttribute('aria-expanded', show);
        if (show) box.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
    });
    $('q').addEventListener('input', function () { S.q = this.value; renderList(); });
    $('filters').addEventListener('click', function (e) { var b = e.target.closest('[data-f][data-v]'); if (b) setFilter(b.getAttribute('data-f'), b.getAttribute('data-v')); });
    $('fFrom').addEventListener('change', function () { setFilter('from', this.value); });
    $('fTo').addEventListener('change', function () { setFilter('to', this.value); });
    function clear() { S.f = { levels: [], apps: [], roles: [], states: [], from: '', to: '' }; ST.setJSON(FKEY, S.f); renderFilters(); renderAll(); }
    $('btnClear').addEventListener('click', clear);
    document.querySelector('.jh-table thead').addEventListener('click', function (e) {
      var th = e.target.closest('[data-sort]'); if (!th) return;
      var c = th.getAttribute('data-sort');
      if (R.APPS.indexOf(c) > -1) S.sort = { col: c, dir: -1, mode: S.sort.col === c ? APP_MODES[(APP_MODES.indexOf(S.sort.mode) + 1) % APP_MODES.length] : 'n' };
      else S.sort = { col: c, dir: S.sort.col === c ? -S.sort.dir : (c === 'name' ? 1 : -1) };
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
      if (e.target.id === 'btnImpCancel') { S.imp = null; $('impFile').value = ''; renderImport(); }
    });
    $('agcList').addEventListener('change', function (e) {
      var id = e.target.getAttribute('data-agclink'); if (!id || !e.target.value) return;
      change({ op: 'agcLink', id: id, k: e.target.value, name: agcEvent(id).name }, 'Linked');
    });
    $('agcList').addEventListener('click', function (e) {
      var m = e.target.closest('[data-mailset]'); if (m) { contactDialog(agcEvent(m.getAttribute('data-mailset'))); return; }
      var b = e.target.closest('[data-agcunlink]'); if (!b) return;
      var id = b.getAttribute('data-agcunlink');
      change({ op: 'agcLink', id: id, k: '', name: agcEvent(id).name }, 'Unlinked');
    });
    $('keyCard').addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.id === 'btnKeyNew') {
        if (S.data.importKey && S.data.importKey.on && !confirm('Make a new key? The old one stops working.')) return;
        status('Saving...', 'wait');
        post('/judges/importkey', { op: 'new' }).then(function (d) { var k = d.newKey; delete d.newKey; setData(d); status('Saved', 'ok'); S.newKey = k; renderKey(); },
          function (er) { status('Not saved', 'err'); if (er.status !== 401) alert('Could not make a key: ' + er.message); });
      } else if (b.id === 'btnKeyOff') {
        if (!confirm('Turn off the import key? Claude can no longer import until you make a new one.')) return;
        S.newKey = null; change({ op: 'off' }, 'Turned off', '/judges/importkey');
      } else if (b.id === 'btnKeyCopy') {
        var inp = $('keyValue'); inp.select();
        (navigator.clipboard ? navigator.clipboard.writeText(inp.value) : Promise.reject()).then(function () { b.textContent = 'Copied'; }, function () { document.execCommand('copy'); b.textContent = 'Copied'; });
      } else if (b.id === 'btnKeyHide') { S.newKey = null; renderKey(); }
    });
    $('sugList').addEventListener('change', function (e) {
      var i = e.target.getAttribute('data-sugtick'), x = i != null && S.sugg[+i]; if (!x) return;
      var k = R.pairKey(x.a.id, x.b.id); if (e.target.checked) S.sugTick[k] = true; else delete S.sugTick[k];
      renderSugBar();
    });
    $('sugAll').addEventListener('change', function () {
      var on = this.checked; S.sugTick = {};
      if (on) S.sugg.forEach(function (x) { S.sugTick[R.pairKey(x.a.id, x.b.id)] = true; });
      Array.prototype.forEach.call(document.querySelectorAll('#sugList .jh-sug-tick'), function (c) { c.checked = on; });
      renderSugBar();
    });
    $('btnSugMerge').addEventListener('click', mergeTicked);
    $('sugList').addEventListener('click', function (e) {
      var o = e.target.closest('[data-open]'); if (o) { openJudge(o.getAttribute('data-open')); return; }
      var m = e.target.closest('[data-merge]'), n = e.target.closest('[data-notsame]'), x = S.sugg && S.sugg[+((m || n) && (m || n).getAttribute(m ? 'data-merge' : 'data-notsame'))];
      if (!x) return;
      if (m) mergeDialog([x.a, x.b]);
      else change({ op: 'notSame', a: x.a.keys[0], b: x.b.keys[0], text: x.a.name + ' and ' + x.b.name }, 'Saved');
    });
    $('backupCard').addEventListener('toggle', function () { if (this.open && S.data) loadBackups(); });
    $('backupList').addEventListener('click', function (e) { var b = e.target.closest('[data-restore]'); if (b) restoreBackup(b.getAttribute('data-restore')); });
    $('evFind').addEventListener('input', renderEvents);
    $('evList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-drop]'); if (!b) return;
      var k = b.getAttribute('data-drop'), ev = S.data.events.filter(function (x) { return x.k === k; })[0];
      if (ev && confirm('Delete ' + ev.n + ' (' + plural(ev.rows.length, 'panel spot') + ')? Import it again to put it back.')) change({ op: 'dropEvent', k: k }, 'Deleted');
    });
    load();
  });
})();
