/* JUDGE ASSESSMENT ADMIN (assess-admin.html) - for GA Education: courses and their codes, exam packs (sections,
   routines, videos and the panel's answers), results with CSV, and the change log.
   Everything is stored by the Worker (tools/sporttech-proxy/worker.js, /assess/admin/...) behind the admin password.
   The password is sent once, to /assess/admin/check, which returns a signed sign-in (12 hours, or 30 days with "Keep me
   signed in"), kept by js/judgle-signin.js under K.assessAdmin. The password is never kept.
   Deductions and tolerances are typed in tenths (2 = 0.2), as judges type them; DD in points (1.6). */
(function () {
  'use strict';
  var R = window.AssessRules, V = window.AssessVideo, ST = window.JudgleStorage, K = ST.KEYS, SI = window.JudgleSignIn;
  var esc = window.JudgleUtils.escapeHtml;
  function $(id) { return document.getElementById(id); }

  var S = { base: '', admin: null, cfg: null, tab: 'packs', ed: null, open: {}, dirty: false, editingCourse: null, results: null, resultsCourse: null };

  /* ---------- Server ---------- */
  // password: only when signing in; every other request carries the sign-in from S.admin.
  function post(path, body, password) {
    if (!S.base) return Promise.reject(new Error('No connection to the Judgle server is set up.'));
    var headers = { 'Content-Type': 'application/json' };
    if (password) headers['X-Admin-Password'] = password;
    else if (S.admin && S.admin.token) headers['X-Admin-Session'] = S.admin.token;
    return fetch(S.base + path, { method: 'POST', cache: 'no-store', headers: headers,
      body: JSON.stringify(body || {}) }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (d) {
        if (r.status === 401) { S.admin = null; SI.clear(K.assessAdmin); }
        if (!r.ok) { var e = new Error(d.error || ('The server replied ' + r.status)); e.status = r.status; throw e; }
        return d;
      });
    });
  }
  function change(op, extra) {
    status('wait', 'Saving...');
    return post('/assess/admin/change', Object.assign({ op: op, by: S.admin.name || '' }, extra || {})).then(function (cfg) {
      S.cfg = cfg; status('ok', 'Saved'); return cfg;
    }).catch(fail);
  }
  function fail(e) {
    status('err', 'Not saved');
    if (e.status === 401) { signedOut(); message('Your sign-in has ended (it ran out, or the admin password was changed). Sign in again.', 'err'); }
    else message(e.status ? e.message : 'Could not reach the Judgle server.', 'err');
    throw e;
  }
  function message(text, kind) {
    var m = $('message');
    m.textContent = text || '';
    m.className = 'as-message' + (text ? '' : ' hidden') + (kind ? ' as-' + kind : '');
    if (text) m.scrollIntoView({ block: 'nearest' });
  }
  function status(kind, text) { $('liveDot').className = 'ig-dot' + (kind ? ' ' + kind : ''); $('statusText').textContent = text || ''; }

  /* ---------- Sign in ---------- */
  function signIn(pw, name, remember) {
    $('btnSignIn').disabled = true;
    return post('/assess/admin/check', { name: name, remember: remember }, pw).then(function (d) {
      S.admin = SI.save(K.assessAdmin, { token: d.token, name: d.name, expires: d.expires }, remember);
      return opened();
    }).catch(function (e) {
      S.admin = null;
      signedOut();
      message(e.status === 401 ? 'That password is not right.' : e.status ? e.message : 'Could not reach the Judgle server.', 'err');
    }).then(function () { $('btnSignIn').disabled = false; });
  }
  // Signed in (just now, or a sign-in kept on this device): load everything.
  function opened() {
    return post('/assess/admin/state').then(function (cfg) {
      S.cfg = cfg;
      $('adminPassword').value = '';
      $('signIn').classList.add('hidden'); $('app').classList.remove('hidden'); $('btnSignOut').classList.remove('hidden');
      message(''); status('ok', S.admin.name ? 'Signed in as ' + S.admin.name : 'Signed in');
      renderAll();
    });
  }
  function signedOut() {
    S.admin = null; SI.clear(K.assessAdmin);
    $('signIn').classList.remove('hidden'); $('app').classList.add('hidden'); $('btnSignOut').classList.add('hidden');
    status('', 'Signed out');
  }

  function renderAll() { renderCourses(); renderPacks(); renderResultsPicker(); renderLog(); }
  function setTab(t) {
    if (S.tab === 'packs' && t !== 'packs' && S.dirty && !confirm('Leave without saving the exam pack?')) return;
    if (t !== 'packs') closeEditor(true);
    S.tab = t;
    document.querySelectorAll('.aa-tabs button').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-tab') === t); });
    ['packs', 'courses', 'results', 'log'].forEach(function (x) { $('tab-' + x).classList.toggle('hidden', x !== t); });
    message('');
    if (window.JudgleHelp) window.JudgleHelp.closeInfo();
    // Results load as soon as the tab opens (and whenever another course is picked).
    if (t === 'results' && $('rCourse').value && (!S.results || S.results.course.id !== $('rCourse').value)) loadResults();
  }

  /* ---------- Courses ---------- */
  function fmtCode(c) { return c ? c.slice(0, 4) + '-' + c.slice(4) : ''; }
  function packName(id) { var p = S.cfg.packs.find(function (x) { return x.id === id; }); return p ? p.name : '(missing exam pack)'; }
  function today() { return new Date().toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }); }
  function courseState(c) {
    var t = today();
    if (c.closed) return 'Closed';
    if (c.opens && t < c.opens) return 'Opens ' + c.opens;
    if (c.closes && t > c.closes) return 'Closed ' + c.closes;
    return 'Open' + (c.closes ? ' until ' + c.closes : '');
  }
  // Results reach judges only once released (by hand, or automatically when the course closes).
  function isReleased(c) {
    return !!c.released || (!!c.releaseOnClose && (!!c.closed || (!!c.closes && today() > c.closes)));
  }
  function releaseText(c) {
    if (c.feedback === 'none') return 'judges see no results';
    if (c.released) return 'results released';
    if (isReleased(c)) return 'results released (course closed)';
    return 'results not released' + (c.releaseOnClose ? ' (released when the course closes)' : '');
  }
  function judgeLink(c) { return new URL('assess.html?code=' + fmtCode(c.code), location.href).href; }

  // Small icon buttons (Font Awesome). The label is read out by screen readers and shown on hover.
  function icon(kind, act, id, fa, label) {
    return '<button class="ig-btn aa-icon" type="button" data-' + kind + '="' + act + '" data-id="' + id + '" title="' + label + '" aria-label="' + label + '"><i class="fa-solid ' + fa + '" aria-hidden="true"></i></button>';
  }
  function deleteX(kind, id, label) {
    return '<button class="aa-x" type="button" data-' + kind + '="delete" data-id="' + id + '" title="' + label + '" aria-label="' + label + '"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>';
  }

  function renderCourses() {
    var cs = S.cfg.courses;
    $('courseList').innerHTML = cs.length ? cs.map(function (c) {
      return '<li class="aa-item aa-has-x">' + deleteX('course', c.id, 'Delete course') + '<div class="aa-item-main"><div class="aa-item-name">' + esc(c.name) + '</div>' +
        '<div class="ig-muted">' + esc(packName(c.packId)) + ' · ' + esc(courseState(c)) + (c.passMark !== null ? ' · pass ' + c.passMark + '%' : '') + '</div>' +
        '<div class="ig-muted">' + (c.restrict ? (c.roster || []).length + ' judge' + ((c.roster || []).length === 1 ? '' : 's') + ' on the list' : 'Anyone with the code') + '</div>' +
        '<div class="ig-muted aa-release' + (isReleased(c) && c.feedback !== 'none' ? ' on' : '') + '">' + esc(releaseText(c)) + '</div>' +
        '<div class="aa-code">' + esc(fmtCode(c.code)) + '</div></div><div class="aa-item-actions">' +
        icon('course', 'edit', c.id, 'fa-pen', 'Edit course') +
        icon('course', 'copy', c.id, 'fa-copy', 'Copy as a new course') +
        icon('course', 'link', c.id, 'fa-link', 'Copy the judges\' link') +
        icon('course', 'results', c.id, 'fa-chart-column', 'Results') +
        icon('course', 'code', c.id, 'fa-rotate', 'New code (the old one stops working)') +
        (c.feedback === 'none' ? '' : c.released ? '<button class="ig-btn aa-text" type="button" data-course="withdraw" data-id="' + c.id + '">Withdraw results</button>' :
          '<button class="ig-btn ig-primary" type="button" data-course="release" data-id="' + c.id + '">Release results</button>') + '</div></li>';
    }).join('') : '<li class="ig-muted">No courses yet.' + (S.cfg.packs.length ? '' : ' Make an exam pack first.') + '</li>';
    $('cPack').innerHTML = S.cfg.packs.map(function (p) { return '<option value="' + p.id + '">' + esc(p.name) + '</option>'; }).join('');
  }
  // copy: a fresh course from c (same pack and settings; new name, dates and code; no judges; results not released).
  function editCourse(c, copy) {
    if (!S.cfg.packs.length) { message('Make an exam pack first (Exam packs tab).', 'err'); return; }
    S.editingCourse = c && !copy ? c : null;
    S.copyOf = copy ? c.id : null;
    $('courseFormTitle').textContent = copy ? 'Copy of ' + c.name : c ? 'Edit ' + c.name : 'New course';
    $('cName').value = c ? (copy ? c.name + ' (copy)' : c.name) : ''; $('cPack').value = c ? c.packId : S.cfg.packs[S.cfg.packs.length - 1].id;
    $('cOpens').value = c && !copy ? c.opens : ''; $('cCloses').value = c && !copy ? c.closes : '';
    $('cReleaseOnClose').checked = c ? !!c.releaseOnClose : true;
    $('copyNote').classList.toggle('hidden', !copy);
    $('cPass').value = c && c.passMark !== null ? c.passMark : '';
    $('cFeedback').value = c ? c.feedback : 'score';
    $('cShuffle').checked = !!(c && c.shuffle); $('cClosed').checked = !!(c && c.closed && !copy);
    // A copy keeps the setting but starts with an empty list (another state or month has other judges).
    $('cWho').value = c && c.restrict ? 'list' : 'open';
    $('cRoster').value = c && !copy ? R.rosterText(c.roster) : '';
    showRoster();
    $('courseForm').classList.remove('hidden');
    window.JudgleUtils.scrollBelowHeader($('courseForm'));
    $('cName').focus({ preventScroll: true });
    if (copy) $('cName').select();
  }
  function showRoster() {
    var on = $('cWho').value === 'list', note = $('rosterNote');
    $('rosterBox').classList.toggle('hidden', !on);
    if (!on) return;
    var r = R.parseRoster($('cRoster').value), n = r.list.length;
    var nos = r.list.filter(function (e) { return e.no; }).length, only = r.list.filter(function (e) { return !e.no && e.email; }).length;
    var txt = n ? n + ' judge' + (n === 1 ? '' : 's') + ': ' + nos + ' with a number, ' + only + ' with an email only.' : 'No judges yet.';
    if (r.bad.length) txt += ' Not read (needs a name and a number or email): ' + r.bad.slice(0, 5).join(' | ') + (r.bad.length > 5 ? ' and ' + (r.bad.length - 5) + ' more' : '') + '.';
    if (r.dupes.length) txt += ' Listed twice, left out: ' + r.dupes.slice(0, 5).join(' | ') + (r.dupes.length > 5 ? ' and ' + (r.dupes.length - 5) + ' more' : '') + '.';
    note.textContent = txt;
    note.classList.toggle('as-err', !!(r.bad.length || r.dupes.length));
  }
  function saveCourse() {
    var roster = R.parseRoster($('cRoster').value), restrict = $('cWho').value === 'list';
    if (restrict && !roster.list.length) { message('Add at least one judge to the list, or let anyone with the code sign in.', 'err'); return; }
    if (restrict && (roster.bad.length || roster.dupes.length) &&
      !confirm((roster.bad.length + roster.dupes.length) + ' line' + (roster.bad.length + roster.dupes.length === 1 ? '' : 's') + ' of the judge list will be left out (see the note under the list). Save anyway?')) return;
    var c = { id: S.editingCourse ? S.editingCourse.id : '', name: $('cName').value.trim(), packId: $('cPack').value, opens: $('cOpens').value, closes: $('cCloses').value,
      passMark: $('cPass').value === '' ? null : Math.round(+$('cPass').value), feedback: $('cFeedback').value, shuffle: $('cShuffle').checked, closed: $('cClosed').checked,
      releaseOnClose: $('cReleaseOnClose').checked, restrict: restrict, roster: restrict ? roster.list : [] };
    if (S.copyOf) {
      var from = S.cfg.courses.find(function (x) { return x.id === S.copyOf; });
      if (from && c.name === from.name && !confirm('The copy has the same name as ' + from.name + '. Save it anyway?')) return;
    }
    change('saveCourse', { course: c, copyOf: S.copyOf || undefined }).then(function (cfg) {
      S.copyOf = null;
      $('courseForm').classList.add('hidden');
      renderAll();
      var made = cfg.courses.find(function (x) { return x.id === cfg.lastId; });
      message(made ? (S.editingCourse ? 'Saved ' + made.name + '.' : 'Course made. Its code is ' + fmtCode(made.code) + '.') : 'Saved.', 'ok');
    }).catch(function () {});
  }
  function courseAction(act, id) {
    var c = S.cfg.courses.find(function (x) { return x.id === id; }); if (!c) return;
    if (act === 'edit') editCourse(c);
    else if (act === 'copy') editCourse(c, true);
    else if (act === 'release' || act === 'withdraw') {
      var rel = act === 'release';
      if (!confirm(rel ? 'Release the results for ' + c.name + '? Judges who have submitted will see ' + (c.feedback === 'full' ? 'their score and every panel answer' : 'their score and pass / fail') +
        '. Judges still sitting it could then hear the answers.' : 'Withdraw the results for ' + c.name + '? Judges will see "results not released yet" again.')) return;
      change('release', { id: id, released: rel }).then(function () { renderAll(); message((rel ? 'Released results for ' : 'Withdrew results for ') + c.name + '.', 'ok'); }).catch(function () {});
    }
    else if (act === 'link') {
      var link = judgeLink(c);
      (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(function () { message('Copied: ' + link, 'ok'); },
        function () { message('Judges\' link: ' + link, 'ok'); });
    } else if (act === 'results') { $('rCourse').value = id; if (S.tab === 'results') loadResults(); else setTab('results'); }
    else if (act === 'code') {
      if (!confirm('Make a new code for ' + c.name + '? The old code stops working; judges already signed in need the new one.')) return;
      change('newCode', { id: id }).then(function () { renderCourses(); message('New code for ' + c.name + '.', 'ok'); }).catch(function () {});
    } else if (act === 'delete') {
      if (!confirm('Delete ' + c.name + ' and every judge\'s answers in it? This can\'t be undone. Download the CSV first if you need it.')) return;
      change('deleteCourse', { id: id }).then(function () { renderAll(); message('Deleted ' + c.name + '.', 'ok'); }).catch(function () {});
    }
  }

  /* ---------- Exam packs: list ---------- */
  function renderPacks() {
    var ps = S.cfg.packs;
    $('packList').innerHTML = ps.length ? ps.map(function (p) {
      var used = S.cfg.courses.filter(function (c) { return c.packId === p.id; }).length, n = 0;
      p.sections.forEach(function (s) { n += s.routines.length; });
      return '<li class="aa-item aa-has-x">' + deleteX('pack', p.id, 'Delete exam pack') + '<div class="aa-item-main"><div class="aa-item-name">' + esc(p.name) + '</div><div class="ig-muted">' +
        p.sections.length + ' section' + (p.sections.length === 1 ? '' : 's') + ', ' + n + ' routine' + (n === 1 ? '' : 's') +
        (used ? ' · used by ' + used + ' course' + (used === 1 ? '' : 's') : '') + '</div></div><div class="aa-item-actions">' +
        icon('pack', 'edit', p.id, 'fa-pen', 'Edit exam pack') +
        icon('pack', 'copy', p.id, 'fa-copy', 'Copy as a new exam pack') + '</div></li>';
    }).join('') : '<li class="ig-muted">No exam packs yet.</li>';
  }
  function packAction(act, id) {
    var p = S.cfg.packs.find(function (x) { return x.id === id; }); if (!p) return;
    if (act === 'edit') openEditor(p);
    else if (act === 'copy') {
      var c = JSON.parse(JSON.stringify(p));
      c.id = ''; c.name = p.name + ' (copy)';
      c.sections.forEach(function (s) { s.id = rid(); s.routines.forEach(function (r) { r.id = rid(); }); });
      openEditor(c); S.dirty = true;
    } else if (act === 'delete') {
      if (!confirm('Delete the exam pack ' + p.name + '?')) return;
      change('deletePack', { id: id }).then(function () { renderAll(); }).catch(function () {});
    }
  }

  /* ---------- Exam packs: editor ---------- */
  function rid() { var s = ''; while (s.length < 10) s += Math.random().toString(36).slice(2); return s.slice(0, 10); }
  function emptyPanel(type, skills) {
    var n = function (v) { var a = []; for (var i = 0; i < skills; i++) a.push(v); return a; };
    return type === 'E' ? { ded: n(null), tol: n(null), land: null, landTol: null } : { codes: n(''), canon: n(''), dd: n(null), total: null };
  }
  function newRoutine(s) {
    var max = R.SKILLS[s.disc];
    return { id: rid(), title: 'Routine ' + (s.routines.length + 1), video: null, skills: max, panel: emptyPanel(s.type, max) };
  }
  function newSection(type) {
    var s = { id: rid(), type: type, disc: 'TRP', title: '', tol: 1, practice: false, routines: [] };
    s.routines.push(newRoutine(s));
    return s;
  }
  // Stored tolerances equal to the section's are shown blank ("section default"), so changing the default changes them.
  function openEditor(p, keepOpen) {
    var ed = p ? JSON.parse(JSON.stringify(p)) : { id: '', name: '', sections: [newSection('E')] };
    ed.sections.forEach(function (s) {
      s.routines.forEach(function (r) {
        if (s.type !== 'E') return;
        r.panel.tol = r.panel.tol.map(function (t) { return t === s.tol ? null : t; });
        if (r.panel.landTol === s.tol) r.panel.landTol = null;
      });
    });
    // A new pack starts with its routine open; a saved one opens folded to a line per routine.
    S.ed = ed; S.dirty = false; if (!keepOpen) S.open = {};
    if (!p) ed.sections.forEach(function (s) { s.routines.forEach(function (r) { S.open[r.id] = true; }); });
    $('packListCard').classList.add('hidden'); $('packEditor').classList.remove('hidden');
    $('packEditorTitle').textContent = p && p.id ? 'Edit exam pack' : 'New exam pack';
    $('pName').value = ed.name;
    var used = S.cfg.courses.filter(function (c) { return c.packId === ed.id; });
    $('packUsedNote').textContent = used.length ? 'Used by ' + used.map(function (c) { return c.name; }).join(', ') +
      '. Changing an answer re-marks every judge in ' + (used.length === 1 ? 'that course' : 'those courses') + '.' : '';
    renderEditor();
    window.scrollTo(0, 0);
  }
  function closeEditor(quiet) {
    if (!quiet && S.dirty && !confirm('Close without saving the exam pack?')) return;
    S.ed = null; S.dirty = false;
    $('packEditor').classList.add('hidden'); $('packListCard').classList.remove('hidden');
  }

  function sel(f, value, opts, attrs) {
    return '<select class="ig-select" data-f="' + f + '"' + attrs + '>' + opts.map(function (o) {
      return '<option value="' + esc(String(o[0])) + '"' + (String(o[0]) === String(value) ? ' selected' : '') + '>' + esc(o[1]) + '</option>';
    }).join('') + '</select>';
  }
  function tenthsOpts(max) { var o = []; for (var i = 0; i <= max; i++) o.push([i, '±' + R.fmt(i)]); return o; }
  function v(x) { return x === null || x === undefined ? '' : x; }

  // Redraws the editor. A focused box is let go first: its change event can ask for a redraw while this one is replacing it.
  var drawing = false;
  function renderEditor() {
    if (drawing) return;
    drawing = true;
    try {
      var f = document.activeElement;
      if (f && $('sections').contains(f)) f.blur();
      drawEditor();
    } finally { drawing = false; }
  }
  function drawEditor() {
    var ed = S.ed, h = '';
    ed.sections.forEach(function (s, si) {
      var at = ' data-s="' + si + '"', max = R.SKILLS[s.disc];
      h += '<div class="aa-section"><div class="aa-section-head"><strong>Section ' + (si + 1) + (s.title ? ': ' + esc(s.title) : '') + '</strong>' +
        (si > 0 ? iconBtn('secUp', at, 'fa-arrow-up', 'Move section ' + (si + 1) + ' up') : '') +
        iconBtn('secDel', at, 'fa-xmark', 'Delete section ' + (si + 1), 'aa-x') + '</div>' +
        '<div class="aa-row"><label><span class="ig-label">Type</span>' + sel('type', s.type, [['E', 'Execution'], ['DD', 'DD']], at) + '</label>' +
        '<label><span class="ig-label">Discipline</span>' + sel('disc', s.disc, [['TRP', 'TRP'], ['DMT', 'DMT'], ['TUM', 'TUM']], at) + '</label>' +
        (s.type === 'E' ? '<label><span class="ig-label">Default tolerance</span>' + sel('tol', s.tol, tenthsOpts(5), at) + '</label>' : '') + '</div>' +
        '<div class="aa-row"><label><span class="ig-label">Section name (for you: judges see Section ' + String.fromCharCode(65 + S.ed.sections.slice(0, si).filter(function (x) { return !x.practice; }).length) +
        ')</span><input class="ig-input" type="text" maxlength="120" data-f="stitle"' + at + ' value="' + esc(s.title) + '" placeholder="e.g. TRP Execution"></label></div>' +
        '<label class="aa-check"><input type="checkbox" data-f="practice"' + at + (s.practice ? ' checked' : '') + '> Practice section (not marked; judges can check their answers, so the panel\'s answers are sent to them)</label>';
      s.routines.forEach(function (r, ri) { h += routineHtml(s, si, r, ri, max); });
      h += '<div class="aa-actions"><button class="ig-btn" type="button" data-act="addRoutine"' + at + '>Add routine</button></div></div>';
    });
    $('sections').innerHTML = h || '<p class="ig-muted">No sections yet.</p>';
  }

  function routineHtml(s, si, r, ri, max) {
    var at = ' data-s="' + si + '" data-r="' + ri + '"', pn = r.panel, open = !!S.open[r.id];
    var h = '<div class="aa-routine' + (open ? ' open' : '') + '" id="rt-' + si + '-' + ri + '"><div class="aa-routine-head">' +
      '<button class="aa-fold" type="button" data-act="fold"' + at + ' aria-expanded="' + open + '"><i class="fa-solid fa-chevron-right" aria-hidden="true"></i>' +
      '<span id="sum-' + si + '-' + ri + '">' + rtSummary(s, r, ri) + '</span></button>' +
      (ri > 0 ? iconBtn('rtUp', at, 'fa-arrow-up', 'Move routine ' + (ri + 1) + ' up') : '') +
      iconBtn('rtDel', at, 'fa-xmark', 'Delete routine ' + (ri + 1), 'aa-x') + '</div><div class="aa-routine-body">';
    var skillOpts = []; for (var k = max; k >= 1; k--) skillOpts.push([k, k === max ? k + ' (complete)' : k + ' (interrupted)']);
    h += '<div class="aa-row"><label><span class="ig-label">Routine name (for you: judges see Routine ' + (ri + 1) + (s.routines.length > 1 ? ' of ' + s.routines.length : '') + ')</span><input class="ig-input" type="text" maxlength="120" data-f="rtitle"' + at + ' value="' + esc(r.title) + '"></label>' +
      '<label><span class="ig-label">Skills performed</span>' + sel('skills', r.skills, skillOpts, at) + '</label></div>';
    // Video
    var others = [];
    S.ed.sections.forEach(function (s2, a) { s2.routines.forEach(function (r2, b) { if ((a !== si || b !== ri) && r2.video) others.push([a + '.' + b, (s2.title || 'Section ' + (a + 1)) + ' · ' + (r2.title || 'Routine')]); }); });
    h += '<div class="aa-row"><label><span class="ig-label">Video link (Google Drive share link)</span><span class="aa-inline"><input class="ig-input" type="url" data-f="video"' + at +
      ' value="' + esc(V.link(r.video)) + '" placeholder="https://drive.google.com/file/d/.../view">' +
      (r.video ? iconBtn('showVideo', at, 'fa-play', 'Check the video') : '') + '</span></label>' +
      (others.length ? '<label><span class="ig-label">Or copy the video from</span>' + sel('copy', '', [['', 'Choose a routine...']].concat(others), at) + '</label>' : '') + '</div>' +
      '<p class="aa-note" id="vn-' + si + '-' + ri + '">' + (r.video ? 'Video set. ' : 'No video yet. ') + 'In Drive, share each video as "Anyone with the link".</p>' +
      '<div class="aa-mini-video hidden" id="mv-' + si + '-' + ri + '"></div>';
    // Panel answers
    if (s.type === 'E') {
      var land = R.hasLanding(s.disc, r.skills);
      h += '<div class="aa-fast"><input class="ig-input" type="text" data-f="fast"' + at + ' autocomplete="off" spellcheck="false" placeholder="Fast entry: ' + exampleLine(r.skills, land) +
        '" value="' + esc(fastLine(s, r)) + '"></div><p class="aa-note" id="fn-' + si + '-' + ri + '">' + fastNote(s, r) + '</p>';
      h += '<table class="aa-panel"><thead><tr><th>Skill</th><th>Panel (tenths)</th><th>Tolerance ±</th></tr></thead><tbody>';
      for (var i = 0; i < r.skills; i++) {
        h += '<tr><td>' + (i + 1) + '</td><td><input type="text" inputmode="numeric" maxlength="3" data-f="ded" data-k="' + i + '"' + at + ' value="' + v(pn.ded[i]) + '"></td>' +
          '<td><input type="text" inputmode="numeric" maxlength="3" data-f="tolk" data-k="' + i + '"' + at + ' value="' + v(pn.tol[i]) + '" placeholder="' + s.tol + '"></td></tr>';
      }
      if (land) h += '<tr class="aa-landing"><td>Landing</td><td><input type="text" inputmode="numeric" maxlength="3" data-f="land"' + at + ' value="' + v(pn.land) + '"></td>' +
        '<td><input type="text" inputmode="numeric" maxlength="3" data-f="landTol"' + at + ' value="' + v(pn.landTol) + '" placeholder="' + s.tol + '"></td></tr>';
      h += '</tbody></table><p class="aa-note" id="es-' + si + '-' + ri + '">' + eLine(s, r) + '</p>';
    } else {
      h += '<p class="aa-note">Type each DD code; its DD fills in from the DD Trainer\'s rules (repeats count 0). You can change any value. Judges must match exactly.</p>';
      h += '<table class="aa-panel"><thead><tr><th>Skill</th><th>DD code</th><th>DD</th></tr></thead><tbody>';
      for (var j = 0; j < r.skills; j++) {
        h += '<tr><td>' + (j + 1) + '</td><td><input type="text" maxlength="30" autocapitalize="off" spellcheck="false" data-f="code" data-k="' + j + '"' + at + ' value="' + esc(pn.codes[j] || '') + '"></td>' +
          '<td><input type="text" inputmode="decimal" maxlength="4" data-f="dd" data-k="' + j + '"' + at + ' value="' + (pn.dd[j] === null ? '' : R.fmt(pn.dd[j])) + '"></td></tr>';
      }
      h += '<tr class="aa-landing"><td colspan="2">Total DD</td><td><input type="text" inputmode="decimal" maxlength="4" data-f="total"' + at + ' value="' + (pn.total === null ? '' : R.fmt(pn.total)) + '"></td></tr></tbody></table>';
    }
    h += '<div class="aa-actions"><button class="ig-btn" type="button" data-act="preview"' + at + '>Preview as judge</button></div></div></div>';
    return h;
  }
  function iconBtn(act, at, fa, label, cls) {
    return '<button class="' + (cls || 'ig-btn aa-icon') + '" type="button" data-act="' + act + '"' + at + ' title="' + esc(label) + '" aria-label="' + esc(label) + '"><i class="fa-solid ' + fa + '" aria-hidden="true"></i></button>';
  }
  // The folded line: what the routine is and what still needs doing.
  function rtSummary(s, r, ri) {
    var max = R.SKILLS[s.disc], p = r.panel, blanks = 0;
    if (s.type === 'E') { blanks = p.ded.filter(function (d) { return d === null; }).length + (R.hasLanding(s.disc, r.skills) && p.land === null ? 1 : 0); }
    else { blanks = p.codes.filter(function (c) { return !c; }).length + p.dd.filter(function (d) { return d === null; }).length + (p.total === null ? 1 : 0); }
    var bits = ['<strong>Routine ' + (ri + 1) + '</strong>' + (r.title && r.title !== 'Routine ' + (ri + 1) ? ': ' + esc(r.title) : ''),
      r.skills + ' skills' + (r.skills < max ? ' (interrupted)' : ''),
      r.video ? 'video ✓' : '<span class="aa-todo">no video</span>',
      blanks ? '<span class="aa-todo">' + blanks + ' blank</span>' : 'answers ✓'];
    return bits.join(' · ');
  }
  function updateSummary(x) { var el = $('sum-' + x.si + '-' + x.ri); if (el) el.innerHTML = rtSummary(x.s, x.r, x.ri); }

  // Fast entry: the panel's line, e.g. "2 1 3 2 2 1 1 2 3 2 / 1", with - for a blank. It and the boxes always agree.
  function fastLine(s, r) {
    var a = r.panel.ded.map(function (d) { return d === null ? '-' : String(d); });
    while (a.length && a[a.length - 1] === '-') a.pop();
    var land = R.hasLanding(s.disc, r.skills) && r.panel.land !== null;
    return a.join(' ') + (land ? ' / ' + r.panel.land : '');
  }
  function fastNote(s, r) {
    return 'Fast entry fills the boxes as you type: deductions in tenths (2 = 0.2)' + (R.hasLanding(s.disc, r.skills) ? ', landing after a /' : '') +
      ', - for a blank. Blank tolerance = section default (±' + R.fmt(s.tol) + ').';
  }
  function fastInput(el, x) {
    var s = x.s, r = x.r, note = $('fn-' + x.si + '-' + x.ri), land = R.hasLanding(s.disc, r.skills), err = '';
    var parts = el.value.split(/[\/|]/), toks = parts[0].trim().split(/[\s,;]+/).filter(Boolean);
    var box = function (f, k) { return document.querySelector('#rt-' + x.si + '-' + x.ri + ' input[data-f="' + f + '"]' + (k === undefined ? '' : '[data-k="' + k + '"]')); };
    if (parts.length > 2) err = 'Use one / before the landing.';
    else if (toks.length > r.skills) err = 'Only ' + r.skills + ' skills: put the landing after a /.';
    else if (parts.length === 2 && !land) err = 'No landing: the routine has fewer than ' + R.SKILLS[s.disc] + ' skills.';
    for (var i = 0; i < r.skills && !err; i++) {
      var t = toks[i], val = t === undefined || t === '-' ? null : R.parseTenths(t);
      if (t !== undefined && t !== '-' && !R.validSkill(val)) { err = 'Skill ' + (i + 1) + ': "' + t + '" is not 0 to 5 tenths.'; break; }
      r.panel.ded[i] = val; var b = box('ded', i); if (b) { b.value = v(val); b.classList.remove('as-bad'); }
    }
    if (!err && land) {
      var lt = parts.length === 2 ? parts[1].trim() : '', lv = lt === '' ? null : R.parseTenths(lt);
      if (lt !== '' && !R.validLanding(lv)) err = 'Landing must be 0, 1, 2, 3, 5 or 10 tenths.';
      else { r.panel.land = lv; var lb = box('land'); if (lb) { lb.value = v(lv); lb.classList.remove('as-bad'); } }
    }
    el.classList.toggle('as-bad', !!err);
    note.textContent = err || fastNote(s, r); note.classList.toggle('as-err', !!err);
    $('es-' + x.si + '-' + x.ri).textContent = eLine(s, r);
    updateSummary(x);
  }
  function exampleLine(n, land) { var a = []; for (var i = 0; i < n; i++) a.push([2, 1, 3, 2, 2, 1, 1, 2, 3, 2][i % 10]); return a.join(' ') + (land ? ' / 1' : ''); }
  function eLine(s, r) {
    var pn = r.panel, sum = 0, blanks = 0, land = R.hasLanding(s.disc, r.skills);
    for (var i = 0; i < r.skills; i++) { if (pn.ded[i] === null) blanks++; else sum += pn.ded[i]; }
    if (land) { if (pn.land === null) blanks++; else sum += pn.land; }
    return blanks ? blanks + ' panel answer' + (blanks === 1 ? '' : 's') + ' still blank (blank ones are not marked).' :
      'Panel deductions ' + R.fmt(sum) + ' · panel E-Score ' + R.fmt(Math.max(0, R.baseScore(s.disc, r.skills) - sum));
  }

  function at(el) { return { s: S.ed.sections[+el.getAttribute('data-s')], r: el.hasAttribute('data-r') ? S.ed.sections[+el.getAttribute('data-s')].routines[+el.getAttribute('data-r')] : null,
    si: +el.getAttribute('data-s'), ri: +el.getAttribute('data-r'), k: +el.getAttribute('data-k') }; }

  // Typing: update the pack, mark bad entries, refresh the line below. No redraw, so the keyboard stays put.
  function onEdInput(e) {
    var el = e.target, f = el.getAttribute('data-f'); if (!f || !S.ed) return;
    var x = at(el), s = x.s, r = x.r, raw = el.value, val, ok = true;
    S.dirty = true;
    if (f === 'stitle') s.title = raw;
    else if (f === 'rtitle') { r.title = raw; updateSummary(x); }
    else if (f === 'fast') fastInput(el, x);
    else if (f === 'ded' || f === 'tolk' || f === 'land' || f === 'landTol') {
      val = R.parseTenths(raw);
      if (f === 'ded') { ok = raw.trim() === '' || R.validSkill(val); r.panel.ded[x.k] = ok ? val : null; }
      if (f === 'tolk') { ok = raw.trim() === '' || (val !== null && val <= 5); r.panel.tol[x.k] = ok ? val : null; }
      if (f === 'land') { ok = raw.trim() === '' || R.validLanding(val); r.panel.land = ok ? val : null; }
      if (f === 'landTol') { ok = raw.trim() === '' || (val !== null && val <= 10); r.panel.landTol = ok ? val : null; }
      el.classList.toggle('as-bad', !ok);
      $('es-' + x.si + '-' + x.ri).textContent = eLine(s, r);
      var fl = document.querySelector('#rt-' + x.si + '-' + x.ri + ' input[data-f="fast"]');
      if (fl && (f === 'ded' || f === 'land')) { fl.value = fastLine(s, r); fl.classList.remove('as-bad'); }
      updateSummary(x);
    } else if (f === 'code') {
      r.panel.codes[x.k] = raw.trim();
      r.panel.canon[x.k] = R.canonCode(s.disc, raw);
      var dv = R.ddValues(s.disc, r.panel.codes);
      r.panel.dd[x.k] = dv.dd[x.k];
      var box = document.querySelector('#rt-' + x.si + '-' + x.ri + ' input[data-f="dd"][data-k="' + x.k + '"]');
      if (box) { box.value = dv.dd[x.k] === null ? '' : R.fmt(dv.dd[x.k]); box.classList.remove('as-bad'); }
      el.classList.toggle('as-bad', !!raw.trim() && dv.dd[x.k] === null);
      el.title = raw.trim() && dv.dd[x.k] === null ? 'The DD Trainer can\'t read this code: type its DD yourself' : '';
      updateTotal(x, r); updateSummary(x);
    } else if (f === 'dd') {
      val = R.parseDD(raw); ok = raw.trim() === '' || val !== null;
      r.panel.dd[x.k] = ok ? val : null;
      el.classList.toggle('as-bad', !ok);
      updateTotal(x, r); updateSummary(x);
    } else if (f === 'total') {
      val = R.parseDD(raw); ok = raw.trim() === '' || val !== null;
      r.panel.total = ok ? val : null;
      el.classList.toggle('as-bad', !ok);
      updateSummary(x);
    }
  }
  function updateTotal(x, r) {
    var all = r.panel.dd.every(function (d) { return d !== null; });
    r.panel.total = all ? r.panel.dd.reduce(function (a, b) { return a + b; }, 0) : null;
    var t = document.querySelector('#rt-' + x.si + '-' + x.ri + ' input[data-f="total"]');
    if (t) t.value = r.panel.total === null ? '' : R.fmt(r.panel.total);
  }

  // Choices that change the layout redraw the editor.
  function onEdChange(e) {
    var el = e.target, f = el.getAttribute('data-f'); if (!f || !S.ed) return;
    var x = at(el), s = x.s, r = x.r;
    S.dirty = true;
    if (f === 'type' || f === 'disc') {
      var type = f === 'type' ? el.value : s.type, disc = f === 'disc' ? el.value : s.disc;
      if (s.routines.some(hasAnswers) && !confirm('Changing the ' + (f === 'type' ? 'type' : 'discipline') + ' clears this section\'s panel answers. Carry on?')) { el.value = s[f]; return; }
      s.type = type; s.disc = disc;
      s.routines.forEach(function (rt) { rt.skills = Math.min(rt.skills, R.SKILLS[disc]); if (f === 'disc') rt.skills = R.SKILLS[disc]; rt.panel = emptyPanel(type, rt.skills); });
      renderEditor();
    } else if (f === 'tol') { s.tol = +el.value; renderEditor(); }
    else if (f === 'practice') s.practice = el.checked;
    else if (f === 'skills') { resize(s, r, +el.value); renderEditor(); }
    else if (f === 'video') {
      var raw = el.value.trim(), p = V.parse(raw), note = $('vn-' + x.si + '-' + x.ri);
      if (!raw) { r.video = null; note.textContent = 'No video yet.'; note.classList.remove('as-err'); }
      else if (!p) { note.textContent = 'That doesn\'t look like a Google Drive share link (or a direct https video file).'; note.classList.add('as-err'); return; }
      else { r.video = p; renderEditor(); }
    } else if (f === 'copy' && el.value) {
      var ab = el.value.split('.'), src = S.ed.sections[+ab[0]].routines[+ab[1]];
      r.video = JSON.parse(JSON.stringify(src.video));
      if (/^Routine \d+$/.test(r.title) || !r.title) r.title = src.title;
      renderEditor();
    }
  }
  function hasAnswers(r) {
    var p = r.panel;
    return (p.ded || p.dd || []).some(function (x) { return x !== null; }) || (p.codes || []).some(Boolean) || p.land !== null && p.land !== undefined;
  }
  // Fewer skills (interrupted): keep the answers that still apply; no landing.
  function resize(s, r, n) {
    var fit = function (a, blank) { a = (a || []).slice(0, n); while (a.length < n) a.push(blank); return a; };
    r.skills = n;
    if (s.type === 'E') {
      r.panel.ded = fit(r.panel.ded, null); r.panel.tol = fit(r.panel.tol, null);
      if (!R.hasLanding(s.disc, n)) { r.panel.land = null; r.panel.landTol = null; }
    } else {
      r.panel.codes = fit(r.panel.codes, ''); r.panel.canon = fit(r.panel.canon, ''); r.panel.dd = fit(r.panel.dd, null);
      r.panel.total = r.panel.dd.every(function (d) { return d !== null; }) ? r.panel.dd.reduce(function (a, b) { return a + b; }, 0) : null;
    }
  }

  function onEdClick(e) {
    var b = e.target.closest('[data-act]'); if (!b || !S.ed) return;
    var act = b.getAttribute('data-act'), x = at(b), s = x.s, r = x.r, secs = S.ed.sections;
    if (act === 'fold') { S.open[r.id] = !S.open[r.id]; var box = $('rt-' + x.si + '-' + x.ri); box.classList.toggle('open', S.open[r.id]); b.setAttribute('aria-expanded', String(!!S.open[r.id])); }
    else if (act === 'addRoutine') { var nr = newRoutine(s); S.open[nr.id] = true; s.routines.push(nr); S.dirty = true; renderEditor(); }
    else if (act === 'rtDel') { if (hasAnswers(r) && !confirm('Delete ' + (r.title || 'this routine') + ' and its answers?')) return; s.routines.splice(x.ri, 1); S.dirty = true; renderEditor(); }
    else if (act === 'rtUp') { s.routines.splice(x.ri - 1, 0, s.routines.splice(x.ri, 1)[0]); S.dirty = true; renderEditor(); }
    else if (act === 'secDel') { if (!confirm('Delete section ' + (x.si + 1) + ' and its routines?')) return; secs.splice(x.si, 1); S.dirty = true; renderEditor(); }
    else if (act === 'secUp') { secs.splice(x.si - 1, 0, secs.splice(x.si, 1)[0]); S.dirty = true; renderEditor(); }
    else if (act === 'showVideo') {
      var mv = $('mv-' + x.si + '-' + x.ri);
      if (mv.classList.contains('hidden')) { mv.innerHTML = '<div class="as-video">' + V.embedHtml(r.video, r.title) + '</div><p class="aa-note">If Drive says you need access, change the file\'s sharing to "Anyone with the link".</p>'; mv.classList.remove('hidden'); }
      else { mv.innerHTML = ''; mv.classList.add('hidden'); }
    } else if (act === 'preview') {
      ST.setJSON(K.assessPreview, { pack: packForSave(), routineId: r.id });
      window.open('assess.html?preview=1', '_blank');
    }
  }

  // Import: a pack file (made by Claude from a course's answer slides) opens in the editor, not saved until Save exam pack.
  function importFile(file) {
    if (!file) return;
    if (S.ed && S.dirty && !confirm('Close the exam pack you\'re editing without saving?')) return;
    var fr = new FileReader();
    fr.onload = function () {
      var obj = null;
      try { obj = JSON.parse(fr.result); } catch (e) { obj = null; }
      var res = R.importPack(obj);
      if (res.error) { message(res.error, 'err'); return; }
      var p = res.pack, noVideo = 0;
      p.sections.forEach(function (s) {
        s.id = rid();
        s.routines.forEach(function (r) {
          r.id = rid();
          r.video = typeof r.video === 'string' ? V.parse(r.video) : r.video && r.video.id ? V.parse(V.link(r.video)) : null;
          if (!r.video) noVideo++;
        });
      });
      closeEditor(true);
      openEditor(p);
      S.dirty = true;
      message('Imported ' + (p.name || 'the exam pack') + '. Check the answers' + (noVideo ? ', add the ' + noVideo + ' missing video' + (noVideo === 1 ? '' : 's') : '') +
        ', then tap Save exam pack.' + (res.blanked ? ' ' + res.blanked + ' answer' + (res.blanked === 1 ? ' didn\'t' : 's didn\'t') + ' fit the rules and ' + (res.blanked === 1 ? 'was' : 'were') + ' left blank.' : ''), res.blanked ? 'err' : 'ok');
    };
    fr.onerror = function () { message('Couldn\'t read that file.', 'err'); };
    fr.readAsText(file);
  }

  // The pack as stored: blank tolerances take the section default.
  function packForSave() {
    var p = JSON.parse(JSON.stringify(S.ed));
    p.name = $('pName').value.trim();
    p.sections.forEach(function (s) {
      s.routines.forEach(function (r) {
        if (s.type !== 'E') return;
        r.panel.tol = r.panel.tol.map(function (t) { return t === null ? s.tol : t; });
        if (R.hasLanding(s.disc, r.skills) && r.panel.landTol === null) r.panel.landTol = s.tol;
      });
    });
    return p;
  }
  function savePack() {
    var p = packForSave(), blanks = 0, noVideo = 0;
    if (!p.name) { message('Give the exam pack a name.', 'err'); $('pName').focus(); return; }
    p.sections.forEach(function (s) {
      s.routines.forEach(function (r) {
        if (!r.video) noVideo++;
        if (s.type === 'E') { blanks += r.panel.ded.filter(function (d) { return d === null; }).length + (R.hasLanding(s.disc, r.skills) && r.panel.land === null ? 1 : 0); }
        else blanks += r.panel.dd.filter(function (d) { return d === null; }).length + (r.panel.total === null ? 1 : 0);
      });
    });
    change('savePack', { pack: p }).then(function (cfg) {
      var saved = cfg.packs.find(function (x) { return x.id === cfg.lastId; });
      S.dirty = false;
      if (saved) { var y = window.scrollY; openEditor(saved, true); window.scrollTo(0, y); }
      renderAll();
      message('Saved ' + p.name + '.' + (blanks ? ' ' + blanks + ' panel answer' + (blanks === 1 ? ' is' : 's are') + ' blank (not marked).' : '') +
        (noVideo ? ' ' + noVideo + ' routine' + (noVideo === 1 ? ' has' : 's have') + ' no video.' : ''), blanks || noVideo ? '' : 'ok');
    }).catch(function () {});
  }

  /* ---------- Results ---------- */
  function renderResultsPicker() {
    var cur = $('rCourse').value;
    $('rCourse').innerHTML = S.cfg.courses.map(function (c) { return '<option value="' + c.id + '">' + esc(c.name) + '</option>'; }).join('') || '<option value="">No courses yet</option>';
    if (cur && S.cfg.courses.some(function (c) { return c.id === cur; })) $('rCourse').value = cur;
  }
  function loadResults() {
    var id = $('rCourse').value; if (!id) { $('resultsTable').innerHTML = ''; return; }
    if (S.results && S.results.course.id !== id) { S.results = null; $('resultsTable').innerHTML = '<p class="ig-muted">Loading...</p>'; $('itemsCard').classList.add('hidden'); $('btnCsv').disabled = $('btnCsvDetail').disabled = true; }
    status('wait', 'Loading...');
    post('/assess/admin/results', { courseId: id }).then(function (d) {
      S.results = d; status('ok', 'Results loaded');
      renderResults();
    }).catch(function (e) { fail(e); }).catch(function () {});
  }
  function t2(x) { return x === null || x === undefined ? '–' : (x > 0 ? '+' : '') + x.toFixed(2); }
  function tendency(b) { return b === null ? '' : b > 0.05 ? 'too much' : b < -0.05 ? 'too little' : 'about right'; }
  function mins(j) { var s = 0; j.sections.forEach(function (x) { x.routines.forEach(function (r) { s += r.secs || 0; }); }); return Math.round(s / 6) / 10; }

  function renderResults() {
    var d = S.results, js = d.judges, sections = d.pack.sections.filter(function (s) { return !s.practice; });
    var done = js.filter(function (j) { return j.submittedAt; }).length, ns = d.notStarted || [];
    $('resultsNote').textContent = done + ' submitted, ' + (js.length - done) + ' not yet' + (d.course.restrict ? ', ' + ns.length + ' not started' : '') + '. ' +
      (d.course.passMark !== null ? 'Pass mark ' + d.course.passMark + '%.' : '');
    $('btnCsv').disabled = $('btnCsvDetail').disabled = !js.length && !ns.length;
    if (!js.length && !ns.length) { $('resultsTable').innerHTML = '<p class="ig-muted">No judge has signed in to this course yet.</p>'; $('itemsCard').classList.add('hidden'); return; }
    var h = '<div class="ig-table-wrap"><table><thead><tr><th>Place</th><th>Judge</th><th>Score</th>' + (d.course.passMark !== null ? '<th>Pass</th>' : '') +
      sections.map(function (s) { return '<th>' + esc(s.title || s.disc + ' ' + s.type) + '</th>'; }).join('') +
      '<th>Too much / little</th><th>Average off</th><th>Spread</th><th>Status</th></tr></thead><tbody>';
    js.forEach(function (j) {
      h += '<tr' + (j.submittedAt ? '' : ' class="ig-dim"') + '><td>' + (j.place || '–') + '</td><td>' + esc(j.name) + (j.gaNo ? ' <span class="ig-muted">' + esc(j.gaNo) + '</span>' : '') + '</td>' +
        '<td>' + (j.pct === null ? '–' : j.pct + '%') + ' <span class="ig-muted">' + j.hits + '/' + j.count + '</span></td>' +
        (d.course.passMark !== null ? '<td>' + (j.submittedAt ? (j.pass ? 'Pass' : 'No') : '') + '</td>' : '') +
        j.sections.filter(function (s) { return !s.practice; }).map(function (s) { return '<td>' + (s.pct === null ? '–' : s.pct + '%') + '</td>'; }).join('') +
        '<td>' + t2(j.bias) + ' <span class="ig-muted">' + tendency(j.bias) + '</span></td><td>' + (j.mad === null ? '–' : j.mad.toFixed(2)) + '</td><td>' + (j.sd === null ? '–' : j.sd.toFixed(2)) + '</td>' +
        '<td>' + (j.submittedAt ? 'Submitted ' + esc(window.JudgleUtils.dateText(new Date(j.submittedAt).toLocaleDateString('en-CA'))) : 'Not submitted' + (j.blank ? ' (' + j.blank + ' blank)' : '')) +
        (j.offList ? ' <span class="aa-todo">· not on the list</span>' : '') + '</td></tr>';
    });
    ns.forEach(function (e) {
      h += '<tr class="ig-dim"><td>–</td><td>' + esc(e.name) + ' <span class="ig-muted">' + esc(e.no || e.email) + '</span></td><td>–</td>' + (d.course.passMark !== null ? '<td></td>' : '') +
        sections.map(function () { return '<td>–</td>'; }).join('') + '<td>–</td><td>–</td><td>–</td><td>Not started</td></tr>';
    });
    h += '</tbody></table></div>';
    js.forEach(function (j, n) {
      h += '<details class="as-detail aa-judge"><summary>' + esc(j.name) + ' — ' + (j.pct === null ? '–' : j.pct + '%') + (j.submittedAt ? '' : ' (not submitted)') + '</summary>' +
        '<button class="aa-x" type="button" data-judge="delete" data-n="' + n + '" title="Delete ' + esc(j.name) + '\'s answers" aria-label="Delete ' + esc(j.name) + '\'s answers"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>' +
        '<p class="ig-muted">Started ' + esc(new Date(j.startedAt).toLocaleString()) + ' · last saved ' + esc(new Date(j.savedAt).toLocaleString('en-AU', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })) + ' · about ' + mins(j) + ' min on the routines</p>';
      j.sections.forEach(function (s) {
        s.routines.forEach(function (r) {
          h += '<p class="as-check-sum">' + esc((s.title || s.disc) + ' · ' + (r.title || 'Routine')) + (s.practice ? ' (practice)' : '') + ': ' + r.hits + ' of ' + r.count +
            (r.ePanel !== undefined && r.ePanel !== null ? ' · E-Score ' + (r.eJudge === null ? '–' : R.fmt(r.eJudge)) + ' (panel ' + R.fmt(r.ePanel) + ')' : '') + '</p>' + itemsTable(r.items);
        });
      });
      h += (j.submittedAt ? '<div class="aa-actions"><button class="ig-btn" type="button" data-judge="reopen" data-n="' + n + '">Let them change their answers</button></div>' : '') + '</details>';
    });
    $('resultsTable').innerHTML = h;
    renderItems();
  }
  function itemsTable(items) {
    return '<div class="ig-table-wrap"><table class="as-items"><thead><tr><th></th><th>Judge</th><th>Panel</th><th></th></tr></thead><tbody>' + items.map(function (x) {
      return '<tr class="' + (x.hit ? 'as-hit' : 'as-miss') + '"><td>' + esc(x.label) + '</td><td>' + esc(R.show(x.kind, x.judge)) + '</td><td>' + esc(R.show(x.kind, x.panel)) +
        (x.tol ? ' <span class="ig-muted">±' + R.fmt(x.tol) + '</span>' : '') + '</td><td>' + (x.hit ? '✓' : '✗') + (x.diff ? ' <span class="as-over">' + R.fmtSigned(x.diff) + '</span>' : '') + '</td></tr>';
    }).join('') + '</tbody></table></div>';
  }
  function renderItems() {
    var a = R.itemAnalysis(S.results.judges);
    $('itemsCard').classList.toggle('hidden', !a.length);
    $('itemsTable').innerHTML = '<div class="ig-table-wrap"><table><thead><tr><th>Section</th><th>Routine</th><th>Item</th><th>Panel</th><th>Right</th><th>Judges\' average</th></tr></thead><tbody>' +
      a.map(function (m) {
        return '<tr' + (m.flag ? ' class="aa-flag"' : '') + '><td>' + esc(m.section) + '</td><td>' + esc(m.routine) + '</td><td>' + esc(m.label) + '</td><td>' + esc(R.show(m.kind, m.panel)) +
          '</td><td>' + m.hits + ' of ' + m.n + ' (' + m.rate + '%)</td><td>' + (m.mean === null ? '' : (m.mean / 10).toFixed(2)) + '</td></tr>';
      }).join('') + '</tbody></table></div>';
  }
  function judgeAction(act, n) {
    var j = S.results.judges[n], c = S.results.course;
    if (act === 'reopen' && !confirm('Let ' + j.name + ' change their answers? They will need to submit again.')) return;
    if (act === 'delete' && !confirm('Delete ' + j.name + '\'s answers in ' + c.name + '? This can\'t be undone.')) return;
    change(act === 'reopen' ? 'reopen' : 'deleteJudge', { courseId: c.id, key: j.key }).then(function () { renderLog(); loadResults(); }).catch(function () {});
  }

  function download(name, text) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv;charset=utf-8' }));
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }
  function fileName(extra) { return (S.results.course.name.replace(/[^\w\- ]+/g, '').trim().replace(/\s+/g, '-') || 'course') + extra + '.csv'; }
  function csvSummary() {
    var d = S.results, secs = d.pack.sections.filter(function (s) { return !s.practice; });
    var rows = [['Course', 'Place', 'Name', 'Judge number or email', 'Status', 'Submitted', 'Score %', 'Right', 'Items', 'Blank', 'Pass']
      .concat(secs.map(function (s) { return (s.title || s.disc + ' ' + s.type) + ' %'; }))
      .concat(['Too much (+) / too little (-), tenths', 'Average off, tenths', 'Spread, tenths', 'Minutes on routines'])];
    d.judges.forEach(function (j) {
      rows.push([d.course.name, j.place || '', j.name, j.gaNo, (j.submittedAt ? 'Submitted' : 'Not submitted') + (j.offList ? ' (not on the list)' : ''), j.submittedAt || '', j.pct, j.hits, j.count, j.blank,
        j.pass === null ? '' : j.pass ? 'Pass' : 'No']
        .concat(j.sections.filter(function (s) { return !s.practice; }).map(function (s) { return s.pct; }))
        .concat([j.bias, j.mad, j.sd, mins(j)]));
    });
    (d.notStarted || []).forEach(function (e) {
      rows.push([d.course.name, '', e.name, e.no || e.email, 'Not started', '', '', '', '', '', ''].concat(secs.map(function () { return ''; })).concat(['', '', '', '']));
    });
    download(fileName('-results'), R.csv(rows));
  }
  function csvDetail() {
    var d = S.results, rows = [['Course', 'Name', 'Judge number or email', 'Status', 'Section', 'Routine', 'Item', 'Judge', 'Panel', 'Tolerance', 'Difference', 'Right']];
    d.judges.forEach(function (j) {
      j.sections.forEach(function (s) {
        if (s.practice) return;
        s.routines.forEach(function (r) {
          r.items.forEach(function (x) {
            rows.push([d.course.name, j.name, j.gaNo, (j.submittedAt ? 'Submitted' : 'Not submitted') + (j.offList ? ' (not on the list)' : ''), s.title || s.disc + ' ' + s.type, r.title, x.label,
              x.kind === 'code' ? x.judge || '' : R.fmt(x.judge), x.kind === 'code' ? x.panel : R.fmt(x.panel), x.tol ? R.fmt(x.tol) : '', x.diff === null ? '' : R.fmt(x.diff), x.hit ? 'Yes' : 'No']);
          });
        });
      });
    });
    (d.notStarted || []).forEach(function (e) { rows.push([d.course.name, e.name, e.no || e.email, 'Not started', '', '', '', '', '', '', '', '']); });
    download(fileName('-answers'), R.csv(rows));
  }

  /* ---------- Log ---------- */
  function renderLog() {
    $('logList').innerHTML = S.cfg.log.length ? S.cfg.log.map(function (l) {
      return '<li><span class="ig-muted">' + esc(new Date(l.at).toLocaleString('en-AU', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' })) + (l.by ? ' · ' + esc(l.by) : '') + '</span><br>' + esc(l.text) + '</li>';
    }).join('') : '<li class="ig-muted">Nothing yet.</li>';
  }

  /* ---------- Start ---------- */
  function init() {
    S.base = window.JudgleSporttech.proxyBase();
    $('signInForm').addEventListener('submit', function (e) { e.preventDefault(); signIn($('adminPassword').value, $('adminName').value.trim().slice(0, 40), $('rememberMe').checked); });
    $('btnSignOut').addEventListener('click', function () { if (S.dirty && !confirm('Sign out without saving the exam pack?')) return; closeEditor(true); signedOut(); });
    document.querySelector('.aa-tabs').addEventListener('click', function (e) { var b = e.target.closest('[data-tab]'); if (b) setTab(b.getAttribute('data-tab')); });
    $('btnNewCourse').addEventListener('click', function () { editCourse(null); });
    $('btnSaveCourse').addEventListener('click', saveCourse);
    $('cWho').addEventListener('change', showRoster);
    $('cRoster').addEventListener('input', showRoster);
    $('btnCancelCourse').addEventListener('click', function () { $('courseForm').classList.add('hidden'); S.copyOf = null; });
    $('courseList').addEventListener('click', function (e) { var b = e.target.closest('[data-course]'); if (b) courseAction(b.getAttribute('data-course'), b.getAttribute('data-id')); });
    $('packList').addEventListener('click', function (e) { var b = e.target.closest('[data-pack]'); if (b) packAction(b.getAttribute('data-pack'), b.getAttribute('data-id')); });
    $('btnNewPack').addEventListener('click', function () { openEditor(null); });
    $('btnImportPack').addEventListener('click', function () { $('packFile').value = ''; $('packFile').click(); });
    $('packFile').addEventListener('change', function () { importFile(this.files && this.files[0]); });
    $('btnCancelPack').addEventListener('click', function () { closeEditor(false); });
    $('btnSavePack').addEventListener('click', savePack);
    $('pName').addEventListener('input', function () { S.dirty = true; });
    $('sections').addEventListener('input', onEdInput);
    $('sections').addEventListener('change', onEdChange);
    $('sections').addEventListener('click', onEdClick);
    $('sections').addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && e.target.getAttribute('data-f') === 'fast') { e.preventDefault(); e.target.blur(); }
    });
    $('addSectionBar').addEventListener('click', function (e) {
      var b = e.target.closest('[data-add-section]'); if (!b || !S.ed) return;
      var ns = newSection(b.getAttribute('data-add-section')); S.open[ns.routines[0].id] = true;
      S.ed.sections.push(ns); S.dirty = true; renderEditor();
    });
    $('btnLoadResults').addEventListener('click', loadResults);
    $('rCourse').addEventListener('change', loadResults);
    $('btnCsv').addEventListener('click', csvSummary);
    $('btnCsvDetail').addEventListener('click', csvDetail);
    $('resultsTable').addEventListener('click', function (e) { var b = e.target.closest('[data-judge]'); if (b) judgeAction(b.getAttribute('data-judge'), +b.getAttribute('data-n')); });
    window.addEventListener('beforeunload', function (e) { if (S.dirty) { e.preventDefault(); e.returnValue = ''; } });

    // A sign-in kept on this device (or in this browser session), while it lasts.
    var saved = SI.load(K.assessAdmin);
    if (saved && saved.token) {
      S.admin = saved; $('adminName').value = saved.name || '';
      opened().catch(function (e) {
        signedOut();
        message(e.status === 401 ? 'Your sign-in has ended. Sign in again.' : e.status ? e.message : 'Could not reach the Judgle server.', 'err');
      });
    }
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();
