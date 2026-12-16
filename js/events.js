/* ==========================================================================
   EVENTS (events.html)
   One list of events for the whole suite, kept on the proxy. Each event is ticked for what it's used for:
     dash      the Athlete Dashboard (and Squads and teams can load it)
     agc       AGC Qualification: 'scores', or 'details' (year of birth and gender only)
     snrSquad, jnrSquad, snrTeam, jnrTeam   the events that count for that squad or team
   Saving writes the list (worker op eventLibrary); the proxy writes the older lists every page reads from it.
   Anyone can see the list; changing it needs the editor sign-in (shared with AGC Qualification).
   ========================================================================== */
(function () {
  'use strict';
  var Q = window.QualifyRules, IR = window.IntegrityRules, SI = window.JudgleSignIn;
  var $ = function (id) { return document.getElementById(id); };
  var esc = JudgleUtils.escapeHtml;
  var lsGet = JudgleStorage.getJSON, lsSet = JudgleStorage.setJSON;
  var base = JudgleSporttech.proxyBase();
  var DATA = base ? window.AthleteData.create(base) : null;
  // Shared with the other pages: the Sporttech event list cache, the finder's filters, the editor sign-in.
  var LS = { events: 'judgle_qualify_events_v1', evFilter: 'judgle_athlete_event_filter', editor: 'judgle_qualify_editor' };
  var EVENTS_CACHE_MS = 12 * 60 * 60 * 1000, EV_MAX = 150;
  var SETS = [['snrSquad', 'Snr squad'], ['jnrSquad', 'Jnr squad'], ['snrTeam', 'Snr team'], ['jnrTeam', 'Jnr team']];

  var S = { lib: [], saved: '', agcYear: 2027, by: null, at: null, joined: false, log: [], editor: null,
    show: 'all', find: '', list: null, books: [],
    evFilter: Object.assign({ where: 'aus', host: 'all', year: 'all', finished: true, types: [] }, lsGet(LS.evFilter, {})) };

  function status(t, cls) { $('statusText').textContent = t; $('liveDot').className = 'ig-dot' + (cls ? ' ' + cls : ''); }
  function dateText(d) { if (!d) return ''; var x = new Date(d + 'T00:00:00Z'); return isNaN(x) ? d : x.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); }
  function when(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }
  function link(text, url) { return url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(text) + '</a>' : esc(text); }
  function blankUses() { return { dash: true, agc: '', snrSquad: false, jnrSquad: false, snrTeam: false, jnrTeam: false }; }
  function snapshot() { return JSON.stringify({ y: S.agcYear, e: S.lib.map(function (e) { return [e.id, e.uses]; }) }); }

  /* ---------- the list ---------- */
  function load() {
    return fetch(base + '/qualify/decisions', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('no shared storage'); return r.json(); })
      .then(function (d) { setLibrary(d); status('Ready', 'ok'); }, function () { status('No shared storage', 'err'); $('libList').innerHTML = '<li class="ig-muted">Shared storage is not set up on the proxy.</li>'; });
  }
  function setLibrary(d) {
    var L = d.eventLibrary || { events: [] };
    S.lib = (L.events || []).map(function (e) { return { id: e.id, name: e.name || '', begin: e.begin || '', host: e.host || '', book: !!e.book, uses: Object.assign(blankUses(), e.uses || {}) }; });
    S.agcYear = L.agcYear || (d.defaults && d.defaults.agcYear) || 2027; S.by = L.by; S.at = L.at; S.joined = !!L.joined; S.log = d.log || [];
    $('agcYear').value = S.agcYear;
    S.saved = snapshot();
    fillNames();
    render(); renderLog();
  }
  // Events from the older lists may be missing a name or date: fill them from the Sporttech list or a results book.
  function fillNames() {
    S.lib.forEach(function (e) {
      if (e.name && e.begin) return;
      var k = allEvents().filter(function (x) { return x.id === e.id; })[0];
      if (k) { e.name = e.name || k.name; e.begin = e.begin || k.begin; if (!e.host) e.host = hostOf(k); e.book = e.book || !!k.book; }
    });
  }
  function counts() {
    var c = { dash: 0, agc: 0, sel: 0 };
    S.lib.forEach(function (e) { if (e.uses.dash) c.dash++; if (e.uses.agc) c.agc++; if (SETS.some(function (s) { return e.uses[s[0]]; })) c.sel++; });
    return c;
  }
  function shown(e) {
    if (S.show === 'dash' && !e.uses.dash) return false;
    if (S.show === 'agc' && !e.uses.agc) return false;
    if (S.show === 'sel' && !SETS.some(function (s) { return e.uses[s[0]]; })) return false;
    if (S.find) { var n = (e.name || e.id).toLowerCase(); return S.find.toLowerCase().split(/\s+/).every(function (w) { return n.indexOf(w) > -1; }); }
    return true;
  }
  function chip(id, k, label, on, extra) {
    return '<button type="button" class="ev-use' + (on ? ' on' : '') + (extra || '') + '" data-ev="' + esc(id) + '" data-use="' + k + '" aria-pressed="' + !!on + '">' + label + '</button>';
  }
  function render() {
    var c = counts();
    $('libCount').textContent = S.lib.length;
    $('headSub').textContent = S.lib.length + ' events · dashboard ' + c.dash + ' · AGC ' + c.agc + ' · squads / teams ' + c.sel;
    Array.prototype.forEach.call(document.querySelectorAll('#libShow [data-show]'), function (b) { b.classList.toggle('on', b.getAttribute('data-show') === S.show); });
    var list = S.lib.filter(shown).sort(function (a, b) { return (b.begin || '').localeCompare(a.begin || ''); });
    $('libList').innerHTML = list.map(function (e) {
      var u = e.uses, meta = [dateText(e.begin), e.book ? 'Results book' : '', e.host === 'Other' ? 'Overseas' : e.host === 'Australia' ? 'Gymnastics Australia' : e.host].filter(Boolean).join(' · ');
      var agcLabel = u.agc === 'details' ? 'AGC: details' : u.agc ? 'AGC: scores' : 'AGC';
      return '<li class="ev-row' + (Object.keys(u).some(function (k) { return u[k]; }) ? '' : ' ev-unused') + '"><div class="ev-name"><span>' + link(e.name || e.id, DATA ? DATA.eventUrl(e.id) : null) + '</span>' +
        '<span class="ig-muted">' + esc(meta) + '</span>' +
        '<button type="button" class="ev-x" data-remove="' + esc(e.id) + '" title="Take off the list" aria-label="Take ' + esc(e.name || 'this event') + ' off the list"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></div>' +
        '<div class="ev-uses">' + chip(e.id, 'dash', 'Dashboard', u.dash) + chip(e.id, 'agc', agcLabel, u.agc, u.agc === 'details' ? ' ev-details' : '') +
        SETS.map(function (s) { return chip(e.id, s[0], s[1], u[s[0]]); }).join('') + '</div></li>';
    }).join('') || '<li class="ig-muted">' + (S.lib.length ? 'No events match.' : 'No events yet: add them below.') + '</li>';
    var changed = snapshot() !== S.saved;
    $('btnSave').disabled = !changed;
    $('saveNote').textContent = changed ? 'Not saved yet' : S.joined ? 'Joined from the pages\u2019 own lists: save to make it the one list' : '';
    $('sharedStatus').innerHTML = (S.at ? 'Saved' + (S.by ? ' by ' + esc(S.by) : '') + ', ' + esc(when(S.at)) + '. ' : '') +
      (S.editor ? 'Editing' + (S.editor.name ? ' as <strong>' + esc(S.editor.name) + '</strong>' : '') + ' · <button type="button" class="qa-link" id="btnSignOut">Sign out</button>'
        : '<button type="button" class="qa-link" id="btnSignIn">Editor sign-in</button> to change the events.');
    if (S.list) renderEventList();
  }
  function renderLog() {
    var mine = S.log.filter(function (l) { return /^(event-library|defaults|athlete-defaults|selection-events)$/.test(l.action || ''); });
    $('logList').innerHTML = mine.slice(0, 60).map(function (l) {
      return '<li><span class="ig-muted">' + esc(when(l.at)) + (l.by ? ' · ' + esc(l.by) : '') + '</span><br>' + esc(l.text) + '</li>';
    }).join('') || '<li class="ig-muted">No changes yet.</li>';
  }
  // A chip tapped: AGC goes off -> scores -> details -> off; the others on / off.
  function toggleUse(id, k) {
    var e = S.lib.filter(function (x) { return x.id === id; })[0]; if (!e) return;
    if (k === 'agc') e.uses.agc = !e.uses.agc ? 'scores' : e.uses.agc === 'scores' ? 'details' : '';
    else e.uses[k] = !e.uses[k];
    render();
  }

  /* ---------- saving ---------- */
  function post(path, body, password) {
    var headers = { 'Content-Type': 'application/json' };
    if (password) headers['X-Editor-Password'] = password; else if (S.editor) headers['X-Editor-Session'] = S.editor.token;
    return fetch(base + path, { method: 'POST', headers: headers, body: JSON.stringify(body || {}) }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401) { S.editor = null; SI.clear(LS.editor); }
        if (!r.ok) { var e = new Error(j.error || 'The proxy replied ' + r.status); e.status = r.status; throw e; }
        return j;
      });
    });
  }
  function signIn() {
    if (S.editor) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var dlg = $('editorDialog'), form = $('editorForm');
      $('editorError').textContent = ''; $('editorName').value = lsGet(LS.editor + '_name', '') || ''; $('rememberMe').checked = false;
      function done(ok) { form.removeEventListener('submit', submit); $('btnEditorCancel').removeEventListener('click', cancel); dlg.close(); if (ok) resolve(); else reject({ cancelled: true }); }
      function submit(ev) {
        ev.preventDefault();
        var name = $('editorName').value.trim().slice(0, 40), remember = $('rememberMe').checked;
        post('/qualify/editor', { name: name, remember: remember }, $('editorPassword').value).then(function (d) {
          S.editor = SI.save(LS.editor, { token: d.token, name: d.name, expires: d.expires }, remember);
          lsSet(LS.editor + '_name', name); $('editorPassword').value = ''; done(true); render();
        }, function (e) { S.editor = null; $('editorError').textContent = e.status === 401 ? 'That password is not right.' : e.status === 429 ? e.message : 'Could not check the password: ' + e.message; });
      }
      function cancel() { done(false); }
      form.addEventListener('submit', submit); $('btnEditorCancel').addEventListener('click', cancel);
      dlg.showModal(); $('editorPassword').focus();
    });
  }
  function save() {
    S.agcYear = Math.round(+$('agcYear').value) || S.agcYear;
    signIn().then(function () {
      return post('/qualify/decisions', { op: 'eventLibrary', by: S.editor.name || '', agcYear: S.agcYear, events: S.lib });
    }).then(function (d) { setLibrary(d); status('Saved for everyone', 'ok'); },
      function (e) { if (!e || !e.cancelled) alert('Could not save: ' + (e && e.message || e)); });
  }

  /* ---------- adding events: the Sporttech list and the results books ---------- */
  function hostOf(e) {
    var h = IR.australianHost(e); if (h) return h;
    return e.hosts && e.hosts.length ? 'Other' : IR.isAustralianEvent(e.name) ? '' : 'Other';
  }
  // Event types, read from the event name (an event can be more than one). Ticking none shows every event.
  var EV_TYPES = [
    ['nationals', 'Nationals', /\bnationals?\b(?!\s+clubs?)|australian championships|\bnational championships/i],
    ['state', 'State', /\bstate\b|\b(QLD|NSW|VIC|SA|WA|TAS|ACT|NT)\b.*\b(championships|champs)\b/i],
    ['clubs', 'Clubs', /\bclubs?\b|invitational|carnival|^(?!.*world).*\bcup\b/i],
    ['worldcup', 'World Cup', /world\s*cup/i],
    ['worlds', 'World Champs', /world\s*(championships|champs)|\bworlds\b/i],
    ['agegroup', 'Age Group', /age[\s-]*group|\bwagc\b/i],
    ['book', 'Results books', null]
  ];
  function evTypes(e) { return EV_TYPES.filter(function (t) { return t[2] ? t[2].test(e.name || '') : !!e.book; }).map(function (t) { return t[0]; }); }
  function evFilterOk(e, today) {
    var h = hostOf(e), f = S.evFilter;
    if (f.finished && (e.end || e.begin || '') >= today) return false;
    if (f.year !== 'all' && (e.begin || '').slice(0, 4) < f.year) return false;
    if (f.types.length) { var ts = evTypes(e); if (!f.types.some(function (t) { return ts.indexOf(t) > -1; })) return false; }
    if (f.where === 'aus' && h === 'Other') return false;
    if (f.where === 'overseas' && h !== 'Other') return false;
    if (f.where === 'aus' && f.host !== 'all' && h !== f.host) return false;
    return true;
  }
  function allEvents() { return (S.list || []).concat(S.books.filter(function (b) { return !(S.list || []).some(function (e) { return e.id === b.id; }); })); }
  function openAdd() {
    if (S.list) return renderEventList();
    var cached = lsGet(LS.events, null);
    if (cached && Date.now() - cached.at < EVENTS_CACHE_MS) { S.list = cached.list; fillNames(); return render(); }
    $('eventList').innerHTML = '<li class="ig-muted">Loading events from Sporttech...</li>';
    fetch(base + '/api/events/?fetch_organizations=true').then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (j) { S.list = IR.readEventList(j); lsSet(LS.events, { at: Date.now(), list: S.list }); fillNames(); render(); },
        function (e) { $('eventList').innerHTML = '<li class="qa-warn">Could not load the event list: ' + esc(e.message) + '</li>'; });
  }
  function renderEvFilters() {
    Array.prototype.forEach.call(document.querySelectorAll('#evWhere [data-where]'), function (b) { b.classList.toggle('on', b.getAttribute('data-where') === S.evFilter.where); });
    $('evHost').value = S.evFilter.host;
    $('evHost').classList.toggle('hidden', S.evFilter.where !== 'aus');   // host only narrows Australian events
    $('evFinished').checked = S.evFilter.finished;
    if (S.list) {
      var years = {}; allEvents().forEach(function (e) { if (e.begin) years[e.begin.slice(0, 4)] = 1; });
      $('evYear').innerHTML = '<option value="all">Any year</option>' + Object.keys(years).sort().reverse().map(function (y) { return '<option value="' + y + '">' + y + ' onwards</option>'; }).join('');
    }
    $('evYear').value = S.evFilter.year; if ($('evYear').value !== S.evFilter.year) { S.evFilter.year = 'all'; $('evYear').value = 'all'; }
    $('evTypes').innerHTML = EV_TYPES.map(function (t) {
      var on = S.evFilter.types.indexOf(t[0]) > -1;
      return '<button type="button" class="ev-chip' + (on ? ' on' : '') + '" data-type="' + t[0] + '" aria-pressed="' + on + '">' + t[1] + '</button>';
    }).join('');
  }
  function setEvFilter(k, v) { S.evFilter[k] = v; lsSet(LS.evFilter, S.evFilter); renderEvFilters(); renderEventList(); }
  function inLib(id) { return S.lib.some(function (e) { return e.id === id; }); }
  function renderEventList() {
    if (!S.list) return;
    if ($('evYear').options.length < 2) renderEvFilters();   // years appear once the list has loaded
    var q = $('eventSearch').value.trim(), pasted = Q.parseEventId(q), today = new Date().toISOString().slice(0, 10), items, all = [];
    if (pasted) items = [allEvents().filter(function (e) { return e.id === pasted; })[0] || { id: pasted, name: 'Event ' + pasted, begin: '', hosts: [] }];
    else {
      var words = q.toLowerCase().split(/\s+/).filter(Boolean);
      all = allEvents().filter(function (e) { return evFilterOk(e, today) && words.every(function (w) { return e.name.toLowerCase().indexOf(w) > -1; }); })
        .sort(function (a, b) { return b.begin.localeCompare(a.begin); });
      items = all.slice(0, EV_MAX);
    }
    $('eventListNote').textContent = pasted ? '' : all.length > items.length ? 'Showing the latest ' + items.length + ' of ' + all.length + ': search to narrow.' : all.length + ' event' + (all.length === 1 ? '' : 's');
    $('eventList').innerHTML = items.map(function (e) {
      var h = hostOf(e), on = inLib(e.id);
      return '<li><button type="button" class="ig-event' + (on ? ' qa-on' : '') + '" data-pick="' + esc(e.id) + '"><span class="ig-event-name"><span class="qa-tick">' + (on ? '&#10003;' : '') + '</span>' +
        esc(e.name) + '</span><span class="ig-event-meta">' + esc([dateText(e.begin), e.book ? 'Results book' : '', h === 'Other' ? 'Overseas' : h === 'Australia' ? 'Gymnastics Australia' : h].filter(Boolean).join(' · ')) + '</span></button></li>';
    }).join('') || '<li class="ig-muted">No events match.</li>';
  }
  // Tap an event: on the list (Dashboard ticked), or tap again to take it off.
  function pick(id) {
    if (inLib(id)) S.lib = S.lib.filter(function (e) { return e.id !== id; });
    else {
      var known = allEvents().filter(function (x) { return x.id === id; })[0], e = known || { id: id, name: 'Event ' + id, begin: '', hosts: [] };
      S.lib.push({ id: e.id, name: e.name, begin: e.begin, host: known ? hostOf(e) : '', book: !!e.book, uses: blankUses() });
    }
    render();
  }

  document.addEventListener('DOMContentLoaded', function () {
    S.editor = SI.load(LS.editor);
    if (!base) { $('proxySetup').classList.remove('hidden'); status('No connection', 'err'); return; }
    $('libList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-use],[data-remove]'); if (!b) return;
      if (b.hasAttribute('data-remove')) { var id = b.getAttribute('data-remove'); S.lib = S.lib.filter(function (x) { return x.id !== id; }); render(); }
      else toggleUse(b.getAttribute('data-ev'), b.getAttribute('data-use'));
    });
    $('libShow').addEventListener('click', function (e) { var b = e.target.closest('[data-show]'); if (b) { S.show = b.getAttribute('data-show'); render(); } });
    $('libSearch').addEventListener('input', function () { S.find = this.value.trim(); render(); });
    $('agcYear').addEventListener('input', function () { var y = Math.round(+this.value); if (y >= 2020 && y <= 2100) { S.agcYear = y; render(); } });
    $('btnSave').addEventListener('click', save);
    $('libCard').addEventListener('click', function (e) {
      if (e.target.id === 'btnSignIn') signIn().then(render, function () {});
      if (e.target.id === 'btnSignOut') { S.editor = null; SI.clear(LS.editor); render(); }
    });
    $('addCard').addEventListener('toggle', function () { if (this.open) openAdd(); });
    $('eventSearch').addEventListener('input', renderEventList);
    $('evWhere').addEventListener('click', function (e) { var b = e.target.closest('[data-where]'); if (b) setEvFilter('where', b.getAttribute('data-where')); });
    $('evHost').addEventListener('change', function () { setEvFilter('host', this.value); });
    $('evYear').addEventListener('change', function () { setEvFilter('year', this.value); });
    $('evFinished').addEventListener('change', function () { setEvFilter('finished', this.checked); });
    $('evTypes').addEventListener('click', function (e) {
      var b = e.target.closest('[data-type]'); if (!b) return;
      var t = b.getAttribute('data-type'), ts = S.evFilter.types.slice(), i = ts.indexOf(t);
      if (i > -1) ts.splice(i, 1); else ts.push(t);
      setEvFilter('types', ts);
    });
    $('eventList').addEventListener('click', function (e) { var b = e.target.closest('[data-pick]'); if (b) pick(b.getAttribute('data-pick')); });
    window.addEventListener('beforeunload', function (e) { if (snapshot() !== S.saved) { e.preventDefault(); e.returnValue = ''; } });
    renderEvFilters();
    status('Loading...', 'wait');
    DATA.loadBooks().then(function () { S.books = DATA.books; return load(); });
  });
})();
