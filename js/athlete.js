/* ==========================================================================
   ATHLETE DASHBOARD (athlete.html)
   Loads the events editors have chosen (shared on the proxy, like AGC Qualification's defaults), matches athletes
   across them, and shows one athlete's key numbers and their history per discipline. Rules in js/athlete-rules.js.
   ========================================================================== */
(function () {
  'use strict';
  var A = window.AthleteRules, Q = window.QualifyRules, IR = window.IntegrityRules, SR = window.SelectionRules;

  var EVENTS_CACHE_MS = 12 * 60 * 60 * 1000;
  // Proxy, editor sign-in and the Sporttech event list are shared with AGC Qualification.
  var LS = { proxy: 'judgle_integrity_proxy', events: 'judgle_qualify_events_v1', editor: 'judgle_qualify_editor', show: 'judgle_athlete_chart', last: 'judgle_athlete_last', evFilter: 'judgle_athlete_event_filter', range: 'judgle_athlete_range', favs: 'judgle_athlete_favourites' };
  var LIST_MAX = 80, EV_MAX = 150;

  var $ = function (id) { return document.getElementById(id); };
  var lsGet = JudgleStorage.getJSON, lsSet = JudgleStorage.setJSON;   // shared helpers (js/judgle-storage.js)
  var esc = JudgleUtils.escapeHtml;   // shared (js/judgle-utils.js)

  var base = JudgleSporttech.proxyBase();   // shared proxy address (js/judgle-sporttech.js)

  var S = {
    defaults: null, shared: false, editor: null, merges: [],
    events: [],            // [{ id, name, begin, host }] to load
    models: {}, failed: {}, fromDevice: {}, result: null,
    person: null, disc: 'TRP', phase: 'QF', search: '', club: 'all', overseas: false, listOpen: true,
    show: lsGet(LS.show, {}),          // metric id -> true / false (chart panels)
    range: Object.assign({ mode: '12m', from: '', to: '' }, lsGet(LS.range, {})),   // chart time period
    vs: [], cmpScore: 'r2', clubDisc: null, clubSort: { col: 'score', dir: -1 }, clubPick: [],            // compare: other athletes' keys (up to 2), score line shown
    evFilter: Object.assign({ where: 'aus', host: 'all', year: 'all', finished: true, types: [] }, lsGet(LS.evFilter, {})),   // editor event picker filters
    list: null, picked: [], books: [],            // editor: Sporttech event list, events being chosen
    favs: lsGet(LS.favs, []),                     // starred athletes' keys: shown first in the athlete list
    selList: false, selSet: 'snrSquad', selDisc: 'TRP', selGender: 'M', selOpen: {}   // Selection lists view (no athlete open)
  };

  // Links to Sporttech (new tab), as on AGC Qualification.
  function link(text, url) { return url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(text) + '</a>' : esc(text); }
  // Results-book events (converted from WGYM results-book PDFs, data/events/) aren't on Sporttech: they link to the
  // event's page on gymnastics.sport (results book under its documents).
  function book(id) { return S.books.filter(function (b) { return b.id === id; })[0] || null; }
  function isBook(id) { return !!book(id); }
  function figUrl(b) { return b && b.fig ? 'https://www.gymnastics.sport/site/events/detail.php?id=' + encodeURIComponent(b.fig) + '&type=sport#loaded' : null; }
  function eventUrl(id, disc) { return isBook(id) ? figUrl(book(id)) : Q.sporttechUrl(id, null, disc); }
  function roundUrl(r) { return isBook(r.event.id) ? eventUrl(r.event.id) : r.stageId != null ? Q.sporttechUrl(r.event.id, r.stageId) : eventUrl(r.event.id, r.disc); }

  function status(text, cls) { $('statusText').textContent = text; $('liveDot').className = 'ig-dot' + (cls ? ' ' + cls : ''); }
  function dateText(d) {
    if (!d) return '';
    var x = new Date(d + 'T00:00:00Z');
    return isNaN(x) ? d : x.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  }
  function monthText(d) { var x = new Date(d + 'T00:00:00Z'); return isNaN(x) ? d : x.toLocaleDateString([], { month: 'short', year: 'numeric', timeZone: 'UTC' }); }

  /* ---------- loading ---------- */
  // Results books: World Championships / World Age Group results converted from the WGYM PDFs (tools/results-books).
  function loadBooks() {
    return fetch('data/events/index.json').then(function (r) { return r.ok ? r.json() : []; }).then(function (l) {
      S.books = (Array.isArray(l) ? l : []).map(function (e) { return { id: e.id, name: e.name, begin: e.begin, end: e.end, host: 'Other', hosts: [], book: true, fig: e.fig || null }; });
    }, function () { S.books = []; });
  }
  function loadDecisions() {
    return fetch(base + '/qualify/decisions', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('no shared storage');
      return r.json();
    }).then(function (d) {
      S.shared = true; S.merges = d.merges || []; S.notSame = d.notSame || []; S.defaults = d.athleteDefaults || null;
    }, function () { S.shared = false; S.merges = []; S.notSame = []; S.defaults = null; });
  }
  /* Finished events are kept on this device (IndexedDB), so return visits only download new or live events.
     CACHE_V follows the proxy's event copy version (worker.js SLIM_VERSION): bump both together. */
  var CACHE_V = 'v5', idb = null;
  function idbOpen() {
    if (idb) return idb;
    idb = new Promise(function (resolve) {
      try {
        var rq = indexedDB.open('judgle-athlete', 1);
        rq.onupgradeneeded = function () { rq.result.createObjectStore('events'); };
        rq.onsuccess = function () { pruneOld(rq.result); resolve(rq.result); };
        rq.onerror = rq.onblocked = function () { resolve(null); };
      } catch (e) { resolve(null); }
    });
    return idb;
  }
  // Copies from an older CACHE_V are never read again: delete them (v3 and before held full dates of birth).
  function pruneOld(db) {
    try {
      var cur = db.transaction('events', 'readwrite').objectStore('events').openCursor();
      cur.onsuccess = function () { var c = cur.result; if (!c) return; if (!c.value || c.value.v !== CACHE_V) c.delete(); c.continue(); };
    } catch (e) {}
  }
  function idbDo(mode, fn) {
    return idbOpen().then(function (db) {
      if (!db) return null;
      return new Promise(function (resolve) {
        try {
          var tx = db.transaction('events', mode), rq = fn(tx.objectStore('events'));
          tx.oncomplete = function () { resolve(rq && rq.result); };
          tx.onerror = tx.onabort = function () { resolve(null); };
        } catch (e) { resolve(null); }
      });
    });
  }
  function idbGet(id) { return idbDo('readonly', function (st) { return st.get(id); }); }
  function idbPut(id, model) { return idbDo('readwrite', function (st) { return st.put({ v: CACHE_V, at: Date.now(), model: model }, id); }); }
  function idbCount() { return idbDo('readonly', function (st) { return st.count(); }); }
  function idbClear() { return idbDo('readwrite', function (st) { return st.clear(); }); }

  function loadModel(e) {
    if (S.models[e.id]) return Promise.resolve(S.models[e.id]);
    if (isBook(e.id)) return fetch('data/events/' + e.id + '.json').then(function (r) {
      if (!r.ok) throw new Error((e.name || e.id) + ': results book not found');
      return r.json();
    }).then(function (m) { S.models[e.id] = m; return m; });
    function whole() {
      return fetch(base + '/events/' + e.id + '/ovs/api/event?' + Q.QUERY).then(function (r) {
        if (!r.ok) throw new Error((e.name || e.id) + ': Sporttech replied ' + r.status);
        return r.json();
      });
    }
    function download() {
      return fetch(base + '/qualify/event/' + e.id).then(function (r) {
        if (!r.ok) return whole();
        var src = r.headers.get('X-Qualify-Source') || '';
        return r.json().then(function (m) {
          // Only finished events (the proxy's saved copies) are kept; a live event is downloaded again next time.
          if (src === 'saved' || src === 'saved-now') return idbPut(e.id, m).then(function () { return m; });
          return m;
        });
      }, whole);
    }
    return idbGet(e.id).then(function (hit) {
      if (hit && hit.v === CACHE_V && hit.model) { S.fromDevice[e.id] = 1; return hit.model; }
      return download();
    }).then(function (m) { S.models[e.id] = m; return m; });
  }
  // Events load several at a time; the list fills in as they arrive.
  function loadAll() {
    var list = S.events.slice(), done = 0, i = 0, failed = [];
    if (!list.length) { status('No events', 'err'); return Promise.resolve(); }
    status('Loading 0 of ' + list.length + ' events...', 'wait');
    function next() {
      if (i >= list.length) return Promise.resolve();
      var e = list[i++];
      return loadModel(e).catch(function (err) { failed.push(err.message); S.failed[e.id] = err.message; }).then(function () {
        done++; status('Loading ' + done + ' of ' + list.length + ' events...', 'wait');
        if (done % 8 === 0) analyse();
        return next();
      });
    }
    return Promise.all([next(), next(), next(), next()]).then(function () {
      analyse();
      var n = done - failed.length, dev = Object.keys(S.fromDevice).length;
      status(n + ' event' + (n === 1 ? '' : 's') + ' loaded' + (dev ? ' (' + dev + ' from this device)' : '') + (failed.length ? ' · ' + failed.length + ' failed' : ''), failed.length ? 'err' : 'ok');
      renderEvents();
    });
  }
  function analyse() {
    var ok = S.events.filter(function (e) { return S.models[e.id]; });
    S.result = A.analyse(ok.map(function (e) { return S.models[e.id]; }), { meta: ok.map(function (e) { return { id: e.id, host: e.host || null }; }), merges: S.merges,
      notSame: (S.notSame || []).map(function (n) { return [n.a, n.b]; }) });
    var people = S.result.people.filter(function (p) { return p.australian; }).length;
    $('headSub').textContent = people + ' athletes · ' + ok.length + ' events' + (S.result.events.length ? ' · ' + monthText(S.result.events[0].date) + ' to ' + monthText(S.result.events[S.result.events.length - 1].date) : '');
    $('athleteSearch').disabled = false;
    clubOptions(); renderList(); renderEvents();
    // Re-find the chosen athlete in the new result (records change as events arrive).
    var key = S.person ? S.person.key : new URLSearchParams(location.search).get('athlete') || null;
    var p = key && (S.result.people.filter(function (x) { return x.key === key; })[0] ||
      S.result.people.filter(function (x) { return (x.mergedFrom || []).some(function (m) { return m.key === key; }); })[0]);
    if (!S.vs.length && !S.person) S.vs = (new URLSearchParams(location.search).get('vs') || '').split(',').filter(Boolean).slice(0, 5);
    S.vs = S.vs.map(function (k) { var q = personByKey(k); return q ? q.key : k; });
    if (p) { if (!S.person) S.listOpen = false; choose(p, true); }
  }

  /* ---------- athlete list ---------- */
  function clubOptions() {
    var clubs = {};
    S.result.people.forEach(function (p) {
      if (!p.australian && !S.overseas) return;
      p.clubs.forEach(function (c) { var k = Q.normClub(c); if (!clubs[k]) clubs[k] = c; });
    });
    var ks = Object.keys(clubs).sort(function (a, b) { return clubs[a].localeCompare(clubs[b], 'en', { sensitivity: 'base' }); });
    if (S.club !== 'all' && !clubs[S.club]) S.club = 'all';
    $('clubFilter').innerHTML = '<option value="all">All clubs</option>' + ks.map(function (k) {
      return '<option value="' + esc(k) + '"' + (k === S.club ? ' selected' : '') + '>' + esc(clubs[k]) + '</option>';
    }).join('');
  }
  function isDupe(p) { return p.flags.some(function (f) { return f.code === 'same-name' || f.code === 'near-name'; }); }
  function matches(p) {
    if (!S.overseas && !p.australian) return false;
    if (S.dupes && !isDupe(p)) return false;
    if (S.club !== 'all' && !p.clubs.some(function (c) { return Q.normClub(c) === S.club; })) return false;
    if (S.search) {
      var hay = Q.normName(p.name) + ' ' + p.clubs.join(' ').toLowerCase() + ' ' + p.nations.join(' ').toLowerCase();
      return Q.normName(S.search).split(' ').every(function (w) { return hay.indexOf(w) > -1; });
    }
    return true;
  }
  // Favourites: starred athletes come first in the list (kept on this device). A key merged into another record still counts.
  function isFav(p) {
    return S.favs.indexOf(p.key) > -1 || (p.mergedFrom || []).some(function (m) { return S.favs.indexOf(m.key) > -1; });
  }
  function toggleFav(p) {
    var keys = [p.key].concat((p.mergedFrom || []).map(function (m) { return m.key; }));
    if (isFav(p)) S.favs = S.favs.filter(function (k) { return keys.indexOf(k) < 0; });
    else S.favs.push(p.key);
    lsSet(LS.favs, S.favs);
  }
  function renderList() {
    if (!S.result) return;
    var all = S.result.people.filter(matches);
    all = all.filter(isFav).concat(all.filter(function (p) { return !isFav(p); }));
    var shown = all.slice(0, LIST_MAX);
    var open = (S.listOpen || !S.person) && !(S.club !== 'all' && !S.person && !S.search) && !(S.selList && !S.person && !S.search);
    renderClub(); renderSelList();
    $('athleteList').classList.toggle('hidden', !open);
    $('listNote').classList.toggle('hidden', !open);
    if (!open) return;
    $('athleteList').innerHTML = shown.map(function (p) {
      var on = S.person && S.person.key === p.key;
      var fav = isFav(p);
      return '<li class="at-li"><button type="button" class="at-fav' + (fav ? ' on' : '') + '" data-fav="' + esc(p.key) + '" aria-pressed="' + fav + '" aria-label="' + (fav ? 'Remove ' : 'Add ') + esc(p.name) + (fav ? ' from' : ' to') + ' favourites" title="' + (fav ? 'Remove from favourites' : 'Favourite: show first in the list') + '">' + (fav ? '\u2605' : '\u2606') + '</button>' +
        '<button type="button" class="at-item' + (on ? ' on' : '') + '" data-key="' + esc(p.key) + '" role="option" aria-selected="' + on + '">' +
        '<span class="at-item-name">' + esc(p.name) + (isDupe(p) ? ' <span class="at-dupe" title="Same or similar name as another athlete">?</span>' : '') + '</span>' +
        '<span class="at-item-meta">' + esc([p.club || p.nations[0] || '', p.yob ? 'born ' + p.yob : ''].filter(Boolean).join(' · ')) + '</span>' +
        '<span class="at-item-discs">' + p.discs.map(function (d) { return '<span class="qa-badge">' + d + '</span>'; }).join('') + '</span></button></li>';
    }).join('');
    $('listNote').textContent = !S.result.people.length ? 'No athletes yet.' : all.length > shown.length ? 'Showing ' + shown.length + ' of ' + all.length + ': type a name to narrow.' :
      all.length ? all.length + ' athlete' + (all.length === 1 ? '' : 's') : 'No athletes match.';
  }


  /* ---------- club view (a club chosen, no athlete open) ---------- */
  var CLUB_COLS = {
    TRP: [['score', 'R2 / Q1', 'r2'], ['dd', 'DD', 'dd'], ['tof', 'ToF', 'tof'], ['complete', 'Completed', 'complete']],
    DMT: [['score', 'Total', 'total'], ['dd', 'DD', 'dd'], ['pass', 'Best pass', 'pass'], ['complete', 'Completed', 'complete']]
  };
  CLUB_COLS.TUM = CLUB_COLS.DMT;
  function clubPeople() {
    return S.result.people.filter(function (p) { return p.clubs.some(function (c) { return Q.normClub(c) === S.club; }); });
  }
  function renderClub() {
    var show = !!S.result && S.club !== 'all' && !S.person && !S.search && !S.selList;
    $('clubCard').classList.toggle('hidden', !show);
    if (!show) return;
    var people = clubPeople(), discs = Q.DISC_ORDER.filter(function (d) { return people.some(function (p) { return p.discs.indexOf(d) > -1; }); });
    if (!discs.length) { $('clubTable').innerHTML = '<tr><td class="ig-muted">No results for this club.</td></tr>'; return; }
    if (discs.indexOf(S.clubDisc) < 0) S.clubDisc = discs.map(function (d) { return [d, people.filter(function (p) { return p.discs.indexOf(d) > -1; }).length]; }).sort(function (a, b) { return b[1] - a[1]; })[0][0];
    var disc = S.clubDisc, cols = CLUB_COLS[disc];
    $('clubTitle').textContent = $('clubFilter').selectedOptions[0] ? $('clubFilter').selectedOptions[0].textContent : 'Club';
    $('clubDisc').innerHTML = discs.map(function (d) { return '<button type="button" data-club-disc="' + d + '"' + (d === disc ? ' class="on"' : '') + '>' + d + '</button>'; }).join('');
    var rows = people.filter(function (p) { return p.discs.indexOf(disc) > -1; }).map(function (p) {
      var D = A.dashboard(p, disc, 'Q'), by = {};
      D.metrics.forEach(function (m) { by[m.metric.id] = m; });
      var last = p.records.filter(function (r) { return r.disc === disc; }).map(function (r) { return r.event.date; }).sort().pop() || '';
      var row = { p: p, D: D, last: last, passed: D.passed.badged, competed: D.competed.level, vals: {} };
      cols.forEach(function (c) { var m = by[c[2]]; row.vals[c[0]] = m && m.summary ? { v: m.summary.recent.value, u: m.metric.unit, trend: m.summary.n > 1 ? m.trend : null } : null; });
      return row;
    });
    var sc = S.clubSort, dir = sc.dir;
    function key(r) {
      if (sc.col === 'name') return Q.normName(r.p.surname + ' ' + r.p.given);
      if (sc.col === 'passed') return r.passed ? A.levelRank(r.passed.code) : -1;
      if (sc.col === 'competed') return r.competed ? r.competed.rank : -1;
      if (sc.col === 'last') return r.last;
      var v = r.vals[sc.col]; return v ? v.v : -Infinity;
    }
    rows.sort(function (a, b) { var x = key(a), y = key(b); return (x < y ? -1 : x > y ? 1 : 0) * dir || Q.byName(a.p, b.p); });
    function th(col, label) { return '<th><button type="button" class="at-sort' + (sc.col === col ? ' on' : '') + '" data-club-sort="' + col + '">' + label + (sc.col === col ? (dir < 0 ? ' &#9660;' : ' &#9650;') : '') + '</button></th>'; }
    $('clubTable').innerHTML = '<tr><th></th>' + th('name', 'Athlete') + th('passed', 'ALP passed') + th('competed', 'Competed') +
      cols.map(function (c) { return th(c[0], c[1]); }).join('') + th('last', 'Latest') + '</tr>' +
      rows.map(function (r) {
        var on = S.clubPick.indexOf(r.p.key) > -1;
        return '<tr' + (on ? ' class="at-picked"' : '') + '><td><input type="checkbox" data-club-pick="' + esc(r.p.key) + '"' + (on ? ' checked' : '') + ' aria-label="Compare ' + esc(r.p.name) + '"></td>' +
          '<td><button type="button" class="qa-link at-club-name" data-club-open="' + esc(r.p.key) + '">' + esc(r.p.name) + '</button>' + (r.p.yob ? '<br><span class="ig-muted">born ' + r.p.yob + '</span>' : '') + '</td>' +
          '<td>' + (r.passed ? 'Level ' + esc(r.passed.code) : '<span class="ig-muted">-</span>') + '</td>' +
          '<td>' + (r.competed ? esc(r.competed.label) : '<span class="ig-muted">-</span>') + '</td>' +
          cols.map(function (c) { var v = r.vals[c[0]]; return '<td>' + (v ? A.fmt(v.u, v.v) + (v.trend != null ? ' ' + ARROW[v.trend] : '') : '<span class="ig-muted">-</span>') + '</td>'; }).join('') +
          '<td>' + (r.last ? esc(monthText(r.last)) : '') + '</td></tr>';
      }).join('');
    S.clubPick = S.clubPick.filter(function (k) { return rows.some(function (r) { return r.p.key === k; }); });
    $('clubPicked').textContent = rows.length + ' athlete' + (rows.length === 1 ? '' : 's') + (S.clubPick.length ? ' · ' + S.clubPick.length + ' ticked' : '');
    $('btnClubCompare').disabled = S.clubPick.length < 2;
    $('btnClubCompare').textContent = S.clubPick.length > 1 ? 'Compare ' + S.clubPick.length : 'Compare';
  }

  /* ---------- selection lists (Selection button, no athlete open) ----------
     Everyone who has hit each band of one squad / team, discipline and gender (js/selection-rules.js), and who is close. */
  function renderSelList() {
    var show = !!S.result && S.selList && !S.person && !S.search;
    $('selListCard').classList.toggle('hidden', !show);
    $('btnSelList').classList.toggle('ig-primary', S.selList); $('btnSelList').setAttribute('aria-pressed', S.selList);
    if (!show) return;
    $('selListSet').innerHTML = SR.SET_IDS.map(function (id) { return '<button type="button" data-sel-set="' + id + '"' + (id === S.selSet ? ' class="on"' : '') + '>' + esc(SR.SET_SHORT[id]) + '</button>'; }).join('');
    $('selListDisc').innerHTML = Q.DISC_ORDER.map(function (d) { return '<button type="button" data-sel-disc="' + d + '"' + (d === S.selDisc ? ' class="on"' : '') + '>' + d + '</button>'; }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('[data-sel-gender]'), function (b) { b.classList.toggle('on', b.getAttribute('data-sel-gender') === S.selGender); });
    $('selListSub').textContent = '2026 scores · last ' + SR.MONTHS + ' months';
    var people = S.result.people.filter(function (p) { return p.alp && (S.club === 'all' || p.clubs.some(function (c) { return Q.normClub(c) === S.club; })); });
    var L = SR.listFor(people, S.selSet, S.selDisc, S.selGender, { asOf: new Date().toISOString().slice(0, 10) });
    function who(p, res) {
      var flag = res.flags.length ? ' <span class="at-warn-text" title="' + esc(res.flags.join(' · ')) + '">?</span>' : '';
      return '<button type="button" class="qa-link at-club-name" data-sel-open="' + esc(p.key) + '">' + esc(p.name) + '</button>' + flag +
        '<br><span class="ig-muted">' + esc([p.club, res.age != null ? 'age ' + res.age + ' in ' + SR.POLICY_YEAR : 'age unknown'].filter(Boolean).join(' · ')) + '</span>';
    }
    function where(c) { var r = c.cand.record; return esc(c.cand.label) + ', ' + link(r.event.title, roundUrl(r)) + '<br><span class="ig-muted">' + esc(monthText(r.event.date)) + '</span>'; }
    function vals(c) { return c.parts.map(function (pt) { return '<span class="ig-muted">' + esc(pt.label) + '</span> ' + SR.fmt(pt.unit, pt.have); }).join('<br>'); }
    // Each band is a fold (closed to start with); one shared column layout so the three columns line up across bands.
    var pre = S.selSet + S.selDisc + S.selGender + ':';
    function fold(key, title, count, body) {
      return '<details class="at-sel-group" data-fold="' + esc(pre + key) + '"' + (S.selOpen[pre + key] ? ' open' : '') + '><summary>' + title + ' <span class="ig-muted">' + count + '</span></summary>' +
        '<div class="ig-table-wrap"><table class="at-sel-table"><colgroup><col class="at-sel-c1"><col class="at-sel-c2"><col class="at-sel-c3"></colgroup>' + body + '</table></div></details>';
    }
    var html = '';
    (L ? L.groups : []).forEach(function (g) {
      html += fold(bandName(L.set, g.band) + (g.band.ages ? g.band.ages.join('-') : ''), esc(bandName(L.set, g.band)), g.rows.length,
        g.rows.map(function (x) {
          var b = x.result.best;
          return '<tr><td>' + who(x.person, x.result) + '</td><td>' + vals(b.check) + (b.doubles ? '<br>' + doublesText(b.doubles) : '') + '</td><td>' + where(b.check) + '</td></tr>';
        }).join(''));
    });
    if (L && L.close.length) {
      html += fold('close', 'Close', L.close.length,
        L.close.map(function (x) {
          var c = x.result.next.check;
          return '<tr><td>' + who(x.person, x.result) + '</td><td>' + esc(bandName(L.set, x.result.next.band)) + '<br><span class="at-sel-part no">&#10007; ' + esc(x.part.label) + ' <em>' + esc(gapText(x.part)) + '</em></span></td><td>' + where(c) + '</td></tr>';
        }).join(''));
    }
    $('selListBody').innerHTML = html || '<p class="ig-muted">No one has hit a band for this ' + (L && L.set.kind === 'team' ? 'team' : 'squad') + ' yet.</p>';
  }

  /* ---------- dashboard ---------- */
  function choose(p, quiet) {
    S.person = p;
    if (p.discs.indexOf(S.disc) < 0) S.disc = p.discs[0];
    if (!quiet) {
      S.listOpen = false; $('athleteSearch').value = ''; S.search = '';
      lsSet(LS.last, p.key);
    }
    if (!quiet) S.vs = S.vs.filter(function (k) { return k !== p.key; });
    setUrl();
    renderList();
    $('dash').classList.remove('hidden');
    renderDash();
    if (!quiet) $('dash').scrollIntoView({ behavior: 'smooth', block: 'start' });
  }
  function personByKey(k) {
    if (!S.result || !k) return null;
    return S.result.people.filter(function (x) { return x.key === k; })[0] ||
      S.result.people.filter(function (x) { return (x.mergedFrom || []).some(function (m) { return m.key === k; }); })[0] || null;
  }
  function setUrl() {
    var url = new URL(location.href);
    if (S.person) url.searchParams.set('athlete', S.person.key); else url.searchParams.delete('athlete');
    if (S.vs.length) url.searchParams.set('vs', S.vs.join(',')); else url.searchParams.delete('vs');
    history.replaceState(null, '', url);
  }
  function closeAthlete() {
    S.vs = [];
    S.person = null; S.dash = null; S.listOpen = true;
    $('dash').classList.add('hidden');
    lsSet(LS.last, '');
    setUrl();
    renderList();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    $('athleteSearch').focus();
  }
  function everyone() { return [S.person].concat(S.vs.map(personByKey).filter(Boolean)); }
  function renderDash() {
    var p = S.person; if (!p) return;
    $('athName').textContent = p.name;
    // One club: the latest result's, not a state team (every club the athlete has competed for is on hover).
    $('athMeta').textContent = [p.club, p.nations.join(' / '), p.yob ? 'Born ' + p.yob : '', p.records.length ? 'Latest ' + dateText(p.latest) : ''].filter(Boolean).join(' · ');
    $('athMeta').title = p.clubs.length > 1 ? 'Clubs: ' + p.clubs.join(' / ') : '';
    var discs = p.discs.slice();
    S.vs.forEach(function (k) { var q = personByKey(k); if (q) q.discs.forEach(function (d) { if (discs.indexOf(d) < 0) discs.push(d); }); });
    discs = Q.DISC_ORDER.filter(function (d) { return discs.indexOf(d) > -1; });
    $('discSeg').innerHTML = discs.map(function (d) { return '<button type="button" data-disc="' + d + '"' + (d === S.disc ? ' class="on"' : '') + '>' + d + '</button>'; }).join('');
    // Phases without results are greyed.
    ['Q', 'F', 'QF'].forEach(function (ph) {
      var b = document.querySelector('[data-phase="' + ph + '"]');
      var has = everyone().some(function (q) { return q.records.some(function (r) { return r.disc === S.disc && (ph === 'QF' || r.phase === ph); }); });
      b.classList.toggle('on', ph === S.phase); b.disabled = !has;
    });
    if (!everyone().some(function (q) { return q.records.some(function (r) { return r.disc === S.disc && (S.phase === 'QF' || r.phase === S.phase); }); })) {
      if (S.phase === 'QF') { S.disc = p.discs[0]; } S.phase = 'QF'; return renderDash();
    }
    var D = A.dashboard(p, S.disc, S.phase);
    S.dash = D;
    var cmp = compareSet();
    renderCompareBar(cmp);
    ['levelRow', 'kpis', 'moreCard', 'mergeCard', 'resultsCard'].forEach(function (id) { $(id).classList.toggle('hidden', cmp.length > 1); });
    if (cmp.length > 1) $('selCard').classList.add('hidden');
    $('compareCard').classList.toggle('hidden', cmp.length < 2);
    if (cmp.length > 1) {
      S.cmp = cmp;
      renderCompareTable(cmp); renderToggles(D); renderRange(D); drawCompare(cmp); renderSkills();
      return;
    }
    S.cmp = null;
    renderLevels(D); renderSelection(); renderKpis(D); renderToggles(D); renderRange(D); drawChart(D); renderSkills(); renderResults(D); renderMerge();
  }

  var FORMAT = { prelim: 'preliminary', vol2: '2nd routine', best: 'best routine' };
  function markText(v) { return A.fmt('score', v[0]) + ' / DD ' + A.fmt('dd', v[1]); }

  // One levels line: passed · competed · next, with small notes (A level, international division, completion, gender).
  function renderLevels(D) {
    // The ALP is Australian: no levels card for an overseas athlete, or a visiting nation's athlete at Australian events.
    $('levelRow').classList.toggle('hidden', !S.person.alp);
    if (!S.person.alp) { $('levelRow').innerHTML = ''; return; }
    var c = D.competed, P = D.passed, b = P.badged, g = S.person.gender === 'M' ? 'M' : 'W';
    var parts = ['<span class="at-lv-main"><small>ALP passed</small><strong class="' + (b && c.level && A.levelRank(b.code) >= c.level.rank ? 'at-good' : '') + '">' +
      (b ? 'Level ' + esc(b.code) : 'None yet') + '</strong></span>'];
    parts.push('<span class="at-lv-main"><small>Competed</small><strong>' + (c.level ? esc(c.level.label) : '-') + '</strong></span>');
    var nx = A.nextLevel(S.disc, b && b.code);
    if (nx) {
      var alt = nx[1][0], mk = Array.isArray(alt[2]) ? alt[2] : alt[2][g];
      parts.push('<span class="at-lv-main"><small>Next</small><strong>Level ' + esc(nx[0]) + '</strong><em>' + mk[0].toFixed(1) + ' / DD ' + mk[1].toFixed(1) + '</em></span>');
    }
    var notes = [];
    if (P.a) notes.push('<span class="at-note">' + esc(P.a.code) + ' marks met</span>');
    if (b) notes.push('Passed with ' + FORMAT[b.hit.format] + ' ' + markText(b.hit.value) + ', ' + link(b.record.event.title + ' ' + b.record.stage.toLowerCase(), roundUrl(b.record)) + ' (' + esc(monthText(b.record.event.date)) + ')');
    if (c.div && !(c.level && c.level.from)) notes.push('International: ' + esc(c.div.label));
    else if (c.level && c.level.from) notes.push('From ' + esc(c.level.from));
    var con = D.consistency;
    if (con && con.window.all) notes.push('Completed ' + Math.round(con.window.rate * 100) + '% of ' + (S.disc === 'TRP' ? 'routines' : 'passes') + ' (12 months)');
    if (P.genderCheck) notes.push('<span class="at-warn-text">Gender not recorded: women\'s marks used</span>');
    $('levelRow').innerHTML = '<div class="at-levels-card' + (P.genderCheck ? ' at-check' : '') + '"><div class="at-lv-row">' + parts.join('') + '</div>' +
      '<p class="at-lv-notes">' + notes.join(' · ') + '</p></div>';
  }

  // Squad and team selection (js/selection-rules.js): per squad / team, the best band hit and the next band up,
  // with a tick or cross for each part from the one routine that came closest. Australian athletes only.
  function bandName(set, band) { return band.name + (band.name.length === 1 && band.ages ? ' (' + band.ages[0] + '-' + band.ages[1] + ')' : ''); }
  function gapText(p) { return p.missing ? 'not published' : (p.unit === 'dd' ? (p.gap / 10).toFixed(1) : String(+(p.gap / 1000).toFixed(3))) + ' short'; }
  function whereText(c) {
    var r = c.cand.record;
    return c.cand.label + ', ' + link(r.event.title, roundUrl(r)) + ' (' + esc(monthText(r.event.date)) + ')';
  }
  function doublesText(d) { return d ? '<span class="at-warn-text">Check ' + (d === '**' ? 'a double in each pass' : 'a double in one pass') + '</span>' : ''; }
  function renderSelection() {
    var p = S.person, card = $('selCard');
    var list = SR && p.alp ? SR.forPerson(p, S.disc, { asOf: new Date().toISOString().slice(0, 10) }) : [];
    card.classList.toggle('hidden', !list.length);
    if (!list.length) { $('selBody').innerHTML = ''; return; }
    $('selSub').textContent = '2026 scores · international divisions, last ' + SR.MONTHS + ' months';
    // Collapsed line: each squad / team's best band.
    $('selSum').innerHTML = list.map(function (x) {
      return '<span class="at-sel-chip' + (x.best ? ' on' : '') + '">' + esc(SR.SET_SHORT[x.set.id]) + ': <b>' + (x.best ? esc(bandName(x.set, x.best.band)) : '-') + '</b></span>';
    }).join('');
    $('selBody').innerHTML = list.map(function (x) {
      var b = x.best, nx = x.next;
      var head = '<summary class="at-sel-head"><span class="at-sel-name">' + esc(x.set.name) + '</span>' +
        '<strong class="' + (b ? 'at-good' : 'ig-muted') + '">' + (b ? esc(bandName(x.set, b.band)) : 'None yet') + '</strong></summary>';
      var lines = [];
      if (b) lines.push('<div class="at-sel-next at-sel-hit">' + b.check.parts.map(function (pt) {
        return '<span class="at-sel-part ok" title="' + esc(pt.label + ' needed ' + SR.fmt(pt.unit, pt.need)) + '">&#10003; ' + esc(pt.label) + ' <b>' + SR.fmt(pt.unit, pt.have) + '</b> <em>/ ' + SR.fmt(pt.unit, pt.need) + '</em></span>';
      }).join('') + '</div><p class="at-sel-from">' + [whereText(b.check), doublesText(b.doubles)].filter(Boolean).join(' · ') + '</p>');
      if (nx) {
        var parts = nx.check ? nx.check.parts.map(function (pt) {
          var t = pt.label + ' ' + SR.fmt(pt.unit, pt.have) + ' / ' + SR.fmt(pt.unit, pt.need);
          return '<span class="at-sel-part ' + (pt.ok ? 'ok' : 'no') + '" title="' + esc(t) + '">' + (pt.ok ? '&#10003; ' : '&#10007; ') + esc(pt.label) +
            (pt.missing ? '' : ' <b>' + SR.fmt(pt.unit, pt.have) + '</b>') + ' <em>' + (pt.ok ? '/ ' + SR.fmt(pt.unit, pt.need) : esc(gapText(pt))) + '</em></span>';
        }).join('') : '<span class="ig-muted">No international ' + (S.disc === 'TRP' ? 'routines' : 'rounds') + ' in this period</span>';
        lines.push('<div class="at-sel-next"><small>Next</small><strong>' + esc(bandName(x.set, nx.band)) + '</strong>' + parts + '</div>');
        if (nx.check) lines.push('<p class="at-sel-from">Closest: ' + [whereText(nx.check), doublesText(nx.doubles)].filter(Boolean).join(' · ') + '</p>');
      }
      if (b && !nx) lines.push('<p class="at-sel-from">Top band for this age</p>');
      if (x.flags.length) lines.push('<p class="at-sel-from at-warn-text">' + esc(x.flags.join(' · ')) + '</p>');
      var key = 'card:' + x.set.id;
      return '<details class="at-sel-set" data-fold="' + key + '"' + (S.selOpen[key] ? ' open' : '') + '>' + head + lines.join('') + '</details>';
    }).join('');
  }

  var TREND_TEXT = { 1: 'above avg', '-1': 'below avg', 0: 'about avg' };
  var LOWER_TEXT = { 1: 'better than avg', '-1': 'worse than avg', 0: 'about avg' };   // lower is better (CJP penalty): the arrow shows better / worse
  var ARROW = { 1: '<span class="at-up">&#9650;</span>', '-1': '<span class="at-down">&#9660;</span>', 0: '<span class="at-flat">&#9644;</span>' };
  // Headline numbers: the main score, DD, and ToF + HD (TRP) or the best single pass (DMT / TUM).
  // TRP main score: the 2nd routine (Final in finals), or for an athlete now in Senior format, their best routine.
  function headline(D) {
    var by = {}; D.metrics.forEach(function (m) { by[m.metric.id] = m; });
    var last = D.records[D.records.length - 1], out = [], main;
    if (S.disc === 'TRP') main = by.r2 || by.fin;
    else main = by.total || by.pass;
    if (main) out.push([main]);
    if (by.dd) out.push([by.dd]);
    if (S.disc === 'TRP') { var t = [by.tof, by.hd].filter(Boolean); if (t.length) out.push(t); }
    // Double mini / tumbling: the CJP landing penalty takes the slot trampoline uses for ToF + HD (beside the best pass).
    else { var lp = [main !== by.pass ? by.pass : null, by.pen].filter(Boolean); if (lp.length) out.push(lp); }
    return out;
  }
  // An athlete now in Senior format: their R2 line is the better routine of each round.
  var TILE_LABEL = {};
  function tileLabel(m) {
    if (m.metric.id === 'r2' && S.dash && S.dash.records.length && S.dash.records[S.dash.records.length - 1].senior) return 'Best routine';
    return TILE_LABEL[m.metric.id] || m.label;
  }
  // One value per competition (event): the average of its results (both routines, qualification and finals...).
  function perEvent(list) {
    var out = [];
    list.forEach(function (p) {
      var l = out[out.length - 1];
      if (l && l.event === p.record.event.id && l.date === p.date) { l.sum += p.value; l.n++; l.value = l.sum / l.n; }
      else out.push({ event: p.record.event.id, date: p.date, sum: p.value, n: 1, value: p.value });
    });
    return out;
  }
  // Small trend line under a tile: the same 12 months as the tile's best / average / latest (summary.from to .to),
  // one point per competition (its average), placed by date so it has the main chart's shape.
  function sparkline(m) {
    var s = m.summary; if (!s) return '';
    var pts = perEvent(m.points.filter(function (p) { return !p.old && (!s.from || p.date > s.from) && p.date <= s.to; }))
      .map(function (p) { return { v: p.value, t: t(p.date) }; }).filter(function (p) { return isFinite(p.t); });
    if (pts.length < 2) return '';
    var W = 120, H = 28, lo = Math.min.apply(null, pts.map(function (p) { return p.v; })), hi = Math.max.apply(null, pts.map(function (p) { return p.v; }));
    var t0 = pts[0].t, t1 = pts[pts.length - 1].t;
    if (hi === lo) { hi += 1; lo -= 1; }
    var xy = pts.map(function (p, i) { var f = t1 > t0 ? (p.t - t0) / (t1 - t0) : i / (pts.length - 1); return [f * (W - 6) + 3, H - 3 - (p.v - lo) / (hi - lo) * (H - 6)]; });
    var last = xy[xy.length - 1];
    return '<svg class="at-spark" viewBox="0 0 ' + W + ' ' + H + '" preserveAspectRatio="none" aria-hidden="true"><path d="' +
      xy.map(function (q, i) { return (i ? 'L' : 'M') + q[0].toFixed(1) + ' ' + q[1].toFixed(1); }).join(' ') + '"/><path class="at-spark-dot" d="M' + last[0].toFixed(1) + ' ' + last[1].toFixed(1) + 'l0 0"/></svg>';
  }
  function kpiPart(m) {
    var s = m.summary, u = m.metric.unit;
    if (!s) return '<div class="at-kpi-part"><small>' + esc(m.metric.short) + '</small><strong class="at-dim">-</strong><span class="at-sub">None since ' + monthText(m.metric.ruleFrom) + '</span></div>';
    var tip = (m.metric.lower ? 'Lowest' : 'Best') + ' in 12 months ' + A.fmt(u, s.recent.value) + ' on ' + dateText(s.recent.date) + ' · PB ' + A.fmt(u, s.best.value) + ' on ' + dateText(s.best.date) + ' · average ' + A.fmt(u, s.avg) + ' over ' + s.n + ' in 12 months' +
      (s.n > 2 && u === 'score' ? ' (spread ±' + A.fmt(u, s.sd) + ')' : '') + ' · latest ' + A.fmt(u, s.latest.value) + ' on ' + dateText(s.latest.date);
    return '<div class="at-kpi-part" title="' + esc(tip) + '"><small>' + esc(tileLabel(m)) + (m.metric.ruleFrom ? ' <em>since ' + monthText(m.metric.ruleFrom) + '</em>' : '') + '</small>' +
      '<strong>' + A.fmt(u, s.recent.value) + '</strong>' +
      '<span class="at-sub at-pb" title="' + esc(s.best.record.event.title + ', ' + s.best.record.comp.title + ' · ' + s.best.record.stage) + '">&#9733; PB' +
        (s.best === s.recent ? '' : ' ' + A.fmt(u, s.best.value)) + ' · ' + esc(s.best.record.event.title) + ' (' + esc(monthText(s.best.date)) + ')</span>' +
      '<span class="at-sub">Latest <b>' + A.fmt(u, s.latest.value) + '</b> ' + (s.n > 1 ? ARROW[m.trend] + ' ' + (m.metric.lower ? LOWER_TEXT : TREND_TEXT)[m.trend] : '') + '</span>' + sparkline(m) + '</div>';
  }
  function renderKpis(D) {
    var heads = headline(D);
    $('kpis').innerHTML = heads.map(function (group) {
      var ids = group.map(function (m) { return panelOf(m.metric.id); }).filter(Boolean);
      return '<button type="button" class="at-kpi' + (group.length > 1 ? ' at-kpi-pair' : '') + (ids.some(isOn) ? ' on' : '') + '" data-metric="' + ids.join(',') + '">' +
        group.map(kpiPart).join('') + '</button>';
    }).join('') || '<p class="ig-muted">No results in these rounds.</p>';
    $('kpisHead').classList.toggle('hidden', !heads.length);
    // Every number, as a compact table
    $('moreCount').textContent = D.metrics.length;
    $('moreTable').innerHTML = '<tr><th>Number</th><th>Best (12 mo)</th><th>Avg (12 mo)</th><th>Latest</th><th></th><th>Rounds</th><th>PB</th></tr>' + D.metrics.map(function (m) {
      var s = m.summary, u = m.metric.unit;
      if (!s) return '<tr class="ig-dim"><td>' + esc(m.label) + '</td><td colspan="6">None since ' + monthText(m.metric.ruleFrom) + '</td></tr>';
      return '<tr><td>' + esc(m.label) + (m.metric.ruleFrom ? ' <span class="ig-muted">(since ' + monthText(m.metric.ruleFrom) + ')</span>' : '') + '</td><td><b>' + A.fmt(u, s.recent.value) + '</b><br><span class="ig-muted">' + esc(monthText(s.recent.date)) + '</span></td>' +
        '<td>' + A.fmt(u, s.avg) + (s.n > 2 && u === 'score' ? '<br><span class="ig-muted">±' + A.fmt(u, s.sd) + '</span>' : '') + '</td><td>' + A.fmt(u, s.latest.value) + '</td><td>' + (s.n > 1 ? ARROW[m.trend] : '') + '</td><td>' + s.n + '</td><td>' + A.fmt(u, s.best.value) + '<br><span class="ig-muted">' + esc(s.best.record.event.title + ' (' + monthText(s.best.date) + ')') + '</span></td></tr>';
    }).join('');
  }

  /* ---------- chart (small multiples sharing a time axis) ----------
     Each panel holds one or more series (TRP routine score: 1st, 2nd, Final and Senior routines on one panel). */
  var PANELS = {
    TRP: [
      { id: 'score', label: 'Routine score', short: 'Score', series: ['r1', 'r2', 'fin'], alt: { label: 'Qualification total', series: ['total'] } },
      { id: 'dd', series: ['dd'] }, { id: 'tof', series: ['tof'] }, { id: 'hd', series: ['hd'] }, { id: 'e', series: ['e'] },
      { id: 'completion', label: 'Completion', short: 'Completion', series: ['complete', 'skills'] }
    ],
    DMT: [
      { id: 'total', series: ['total'] }, { id: 'dd', series: ['dd'] }, { id: 'pass', series: ['pass'] }, { id: 'passDd', series: ['passDd'] },
      { id: 'e', series: ['e'] }, { id: 'pen', series: ['pen'] }, { id: 'completion', label: 'Completion', short: 'Completion', series: ['complete', 'skills'] }
    ]
  };
  PANELS.TUM = PANELS.DMT;
  // Dashed date lines that only mark a change (the numbers are tracked across them as before).
  var MARKS = { 'TRP:dd': [{ date: '2025-01-01', text: 'New DD values (2025)' }] };
  function drawMarks(g, key, x, t, lo, hi, y0, PH, W, R) {
    (MARKS[key] || []).forEach(function (mk) {
      if (!(t(mk.date) > lo && t(mk.date) < hi)) return;
      var rx = x(mk.date), right = rx > W - R - 110;
      svgEl('line', { x1: rx, x2: rx, y1: y0, y2: y0 + PH, class: 'at-rule' }, g);
      svgEl('text', { x: right ? rx - 6 : rx + 6, y: y0 + PH - 4, class: 'at-rule-text', 'text-anchor': right ? 'end' : 'start' }, g).textContent = mk.text;
    });
  }
  // Series colour slot (validated categorical palette, css/athlete.css) and legend names.
  var SLOT = { r1: 's1', r2: 's2', fin: 's3', total: 's2', complete: 's2', skills: 's3' };
  var LEGEND = { r1: 'R1', r2: 'R2', fin: 'F', complete: 'Routines', skills: 'Skills' };
  var DEFAULT_ON = { score: 1, total: 1, dd: 1, tof: 1, hd: 1, pass: 1, completion: 1 };
  function panelOf(metricId) {
    var hit = (PANELS[S.disc] || []).filter(function (p) { return p.series.indexOf(metricId) > -1 || (p.alt && p.alt.series.indexOf(metricId) > -1); })[0];
    return hit ? hit.id : null;
  }
  function isOn(id) { return S.show[id] == null ? !!DEFAULT_ON[id] : S.show[id]; }
  function scoreMode() { return S.show.scoreMode === 'total' ? 'total' : 'routines'; }
  // Panels with their series' data for this dashboard: [{ panel, label, series: [dashboard metric] }]
  function panelsFor(D) {
    var by = {}; D.metrics.forEach(function (m) { by[m.metric.id] = m; });
    return (PANELS[S.disc] || []).map(function (p) {
      var useAlt = p.alt && scoreMode() === 'total' && by[p.alt.series[0]];
      var ids = useAlt ? p.alt.series : p.series;
      var series = ids.map(function (id) { return by[id]; }).filter(function (m) { return m && m.points.length; });
      var label = useAlt ? p.alt.label : p.label || (series[0] && series[0].label) || '';
      return { panel: p, label: label, short: p.short || (series[0] && series[0].metric.short) || p.id, series: series };
    }).filter(function (x) { return x.series.length; });
  }
  function renderToggles(D) {
    var by = {}; D.metrics.forEach(function (m) { by[m.metric.id] = m; });
    var hasTotal = S.disc === 'TRP' && by.total && by.total.points.length;
    $('chartToggles').innerHTML = panelsFor(D).map(function (x) {
      var id = x.panel.id;
      return '<label class="at-toggle"><input type="checkbox" data-show="' + id + '"' + (isOn(id) ? ' checked' : '') + '> ' + esc(x.short) + '</label>';
    }).join('') + (S.cmp ? '' : '<span class="at-toggle-sep" aria-hidden="true"></span><label class="at-toggle" title="One line through every routine, instead of a line per routine (R1, R2, F)"><input type="checkbox" data-show="combine"' + (combined() ? ' checked' : '') + '> Combine</label>') + (S.cmp && S.disc === 'TRP' ? '<span class="ig-seg at-score-mode" role="group" aria-label="Score line">' + cmpScoreOptions().map(function (o) {
      return '<button type="button" data-cmp-score="' + o[0] + '"' + (S.cmpScore === o[0] ? ' class="on"' : '') + '>' + o[1] + '</button>'; }).join('') + '</span>' :
      hasTotal ? '<span class="ig-seg at-score-mode" role="group" aria-label="Score shows">' +
      '<button type="button" data-score="routines"' + (scoreMode() === 'routines' ? ' class="on"' : '') + '>Routines</button>' +
      '<button type="button" data-score="total"' + (scoreMode() === 'total' ? ' class="on"' : '') + '>Q total</button></span>' : '');
    Array.prototype.forEach.call(document.querySelectorAll('.at-kpi[data-metric]'), function (b) { b.classList.toggle('on', b.getAttribute('data-metric').split(',').some(isOn)); });
  }
  function redraw() { if (S.cmp) drawCompare(S.cmp); else drawChart(S.dash); renderSkills(); }
  function toggle(id, on) {
    S.show[id] = on == null ? !isOn(id) : on; lsSet(LS.show, S.show);
    renderToggles(S.dash); redraw();
  }

  var NS = 'http://www.w3.org/2000/svg';
  function svgEl(tag, attrs, parent) {
    var e = document.createElementNS(NS, tag);
    for (var k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }
  function t(d) { return Date.parse(d + 'T00:00:00Z'); }

  /* Time period: 12 months / 2 years before the athlete's latest result (so a quiet athlete still shows their last
     season), all, since their first competition at their highest level, or custom dates. -> { from, to } ('' = open) */
  function sinceLevel(D) {
    var c = D.competed.level; if (!c) return null;
    var first = D.records.filter(function (r) { var l = A.recordLevel(r); return l && l.code && A.levelRank(l.code) === c.rank; })
      .map(function (r) { return r.event.date; }).sort()[0];
    return first ? { from: first, label: 'Since ' + c.label } : null;
  }
  function chartRange(D) {
    var last = D.records.map(function (r) { return r.event.date; }).sort().pop() || '', r = S.range;
    if (r.mode === '12m') return { from: A.monthsBefore(last, 12), to: '' };
    if (r.mode === '2y') return { from: A.monthsBefore(last, 24), to: '' };
    if (r.mode === 'level') { var lv = sinceLevel(D); return { from: lv ? lv.from : '', to: '' }; }
    if (r.mode === 'custom') return { from: r.from || '', to: r.to || '' };
    return { from: '', to: '' };
  }
  function renderRange(D) {
    var lv = sinceLevel(D);
    if (S.range.mode === 'level' && !lv) S.range.mode = '12m';
    $('rangeLevel').textContent = lv ? lv.label : 'Since level';
    $('rangeLevel').classList.toggle('hidden', !lv);
    Array.prototype.forEach.call(document.querySelectorAll('#rangeSeg [data-range]'), function (b) { b.classList.toggle('on', b.getAttribute('data-range') === S.range.mode); });
    $('rangeCustom').classList.toggle('hidden', S.range.mode !== 'custom');
    if (S.range.mode === 'custom') {
      var all = D.records.map(function (r) { return r.event.date; }).sort();
      if (!S.range.from) S.range.from = all[0] || ''; if (!S.range.to) S.range.to = all[all.length - 1] || '';
      $('rangeFrom').value = S.range.from; $('rangeTo').value = S.range.to;
    }
  }
  function setRange(k, v) { S.range[k] = v; lsSet(LS.range, S.range); if (S.dash) { renderRange(S.dash); redraw(); } }
  function inRange(d, rg) { return (!rg.from || d >= rg.from) && (!rg.to || d <= rg.to); }

  // Fewer charts ticked: each one gets taller (more room to read the lines).
  function panelHeight(n) {
    var phone = window.innerWidth <= 600;
    var h = { 1: 240, 2: 170, 3: 130, 4: 105 }[n] || 88;
    return phone ? Math.min(h, n === 1 ? 190 : n === 2 ? 140 : h) : h;
  }
  /* Lines in a panel. Combine off: each number gets a line per routine, R1, R2 and F (double mini and
     tumbling: Pass 1, Pass 2 and F; numbers for both passes together: Q and F), in the routine score's colours. Combine
     on (the default): one line through every result. The routine score keeps its own lines; completion is one line per competition. */
  var SPLIT_NAME = { r1: 'R1', r2: 'R2', fin: 'F', q: 'Q' };
  function combined() { return S.show.combine == null ? true : !!S.show.combine; }   // Combine is on to start with
  function splitLines(P, m) {
    var one = [{ id: m.metric.id, legend: LEGEND[m.metric.id] || m.metric.short, pts: m.points }];
    if (combined() || P.panel.id === 'score' || m.metric.perEvent) return one;
    var by = {}, order = ['r1', 'r2', 'q', 'fin'];
    m.points.forEach(function (p) {
      var k = p.record.phase === 'F' ? 'fin' : p.routine === 1 ? 'r1' : p.routine === 2 ? 'r2' : 'q';
      (by[k] = by[k] || []).push(p);
    });
    var keys = order.filter(function (k) { return by[k]; });
    if (keys.length < 2) return one;
    return keys.map(function (k) {
      var name = S.disc !== 'TRP' && (k === 'r1' || k === 'r2') ? 'Pass ' + k.slice(1) : SPLIT_NAME[k];
      return { id: k === 'q' ? m.metric.id : k, legend: name, pts: by[k] };
    });
  }
  function drawChart(D) {
    var box = $('chart'); box.innerHTML = ''; $('chartTip').classList.add('hidden');
    var rg = chartRange(D);
    var shown = D.records.filter(function (r) { return inRange(r.event.date, rg); });
    D = Object.assign({}, D, { records: shown, metrics: D.metrics.map(function (m) {
      return Object.assign({}, m, { points: m.points.filter(function (p) { return inRange(p.date, rg); }) });
    }) });
    var panels = panelsFor(D).filter(function (x) { return isOn(x.panel.id); });
    if (!shown.length) { box.innerHTML = '<p class="ig-muted at-chart-empty">No results in this period.</p>'; return; }
    if (!panels.length) { box.innerHTML = '<p class="ig-muted at-chart-empty">Tick a number above to show it.</p>'; return; }
    var W = Math.max(280, box.clientWidth || 600), L = 52, R = 14, PH = panelHeight(panels.length), GAP = 34, TOP = 22, AX = 24;
    var H = TOP + panels.length * PH + (panels.length - 1) * GAP + AX;
    var svg = svgEl('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Results over time' }, box);
    var dates = D.records.map(function (r) { return t(r.event.date); }).filter(isFinite);
    var lo = Math.min.apply(null, dates), hi = Math.max.apply(null, dates);
    if (hi - lo < 60 * 864e5) { lo -= 30 * 864e5; hi += 30 * 864e5; }
    var pad = (hi - lo) * 0.04; lo -= pad; hi += pad;
    var x = function (d) { return L + (t(d) - lo) / (hi - lo) * (W - L - R); };
    var plotted = [];
    panels.forEach(function (P, i) {
      var y0 = TOP + i * (PH + GAP), first = P.series[0], u = first.metric.unit, ruleFrom = first.metric.ruleFrom;
      var vals = []; P.series.forEach(function (m) { m.points.forEach(function (p) { vals.push(p.value); }); });
      var vmin = Math.min.apply(null, vals), vmax = Math.max.apply(null, vals);
      if (vmax === vmin) { vmin -= (u === 'score' || u === 'tof' ? 500 : 5); vmax += (u === 'score' || u === 'tof' ? 500 : 5); }
      var vp = (vmax - vmin) * 0.14; vmin -= vp; vmax += vp;
      if (u === 'pct') { vp = 10; vmin = -10; vmax = 110; }   // completion: always 0-100%
      if (u === 'pen' && vmin < 0) { vmax -= vmin; vmin = 0; vp = 0; }   // penalties: from 0
      var y = function (v) { return y0 + PH - (v - vmin) / (vmax - vmin) * PH; };
      var g = svgEl('g', { class: 'at-panel' }, svg);
      var title = svgEl('text', { x: L, y: y0 - 9, class: 'at-ptitle' }, g);
      title.textContent = P.label + (ruleFrom ? ' (counted from ' + monthText(ruleFrom) + ')' : '');
      // Lines: a series each, or (Combine off) a line per routine within a number.
      var lines = []; P.series.forEach(function (m) { splitLines(P, m).forEach(function (l) { l.m = m; lines.push(l); }); });
      // Legend for panels with more than one line: marker + name, after the title.
      if (lines.length > 1) {
        var lx = L + title.getComputedTextLength() + 18;
        lines.forEach(function (l) {
          var id = l.id;
          marker(g, id, lx + 4, y0 - 13, id === 'fin' && P.panel.id !== 'score', '');
          var tx = svgEl('text', { x: lx + 12, y: y0 - 9, class: 'at-legend-text' }, g);
          tx.textContent = l.legend + (P.panel.id === 'score' && id === 'r2' && l.pts.some(function (p) { return p.record.senior; }) ? ' / Senior: Q1' : '');
          lx += 12 + tx.getComputedTextLength() + 14;
        });
      }
      [vmin + vp, (vmin + vmax) / 2, vmax - vp].forEach(function (v) {
        svgEl('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'at-grid' }, g);
        svgEl('text', { x: L - 6, y: y(v) + 3, class: 'at-ytick' }, g).textContent = A.fmt(u, v);
      });
      if (ruleFrom && t(ruleFrom) > lo && t(ruleFrom) < hi) {
        var rx = x(ruleFrom), right = rx > W - R - 80;
        svgEl('line', { x1: rx, x2: rx, y1: y0, y2: y0 + PH, class: 'at-rule' }, g);
        svgEl('text', { x: right ? rx - 6 : rx + 6, y: y0 + PH - 4, class: 'at-rule-text', 'text-anchor': right ? 'end' : 'start' }, g).textContent = 'New HD rules';
      }
      drawMarks(g, S.disc + ':' + P.panel.id, x, t, lo, hi, y0, PH, W, R);
      P.series.forEach(function (m) {
        var id = m.metric.id, s = m.summary, slot = SLOT[id] || 's2';
        var counted = m.points.filter(function (p) { return !p.old; });
        // 12-month average (one-line panels only, to keep shared panels readable)
        if (lines.length === 1 && s && s.n > 1 && counted.length && t(s.to) >= lo) {
          var ax1 = x(s.from && t(s.from) > lo ? s.from : counted[0].date), ax2 = x(t(s.to) > hi ? counted[counted.length - 1].date : s.to);
          svgEl('line', { x1: ax1, x2: Math.max(ax2, ax1 + 8), y1: y(s.avg), y2: y(s.avg), class: 'at-avg' }, g);
        }
        // Line through each competition's average; every result still gets its dot.
        function path(list, cls) {
          var ev = perEvent(list); if (ev.length < 2) return;
          svgEl('path', { d: ev.map(function (p, k) { return (k ? 'L' : 'M') + x(p.date).toFixed(1) + ' ' + y(p.value).toFixed(1); }).join(' '), class: cls }, g);
        }
        lines.filter(function (l) { return l.m === m; }).forEach(function (l) {
          var lslot = SLOT[l.id] || 's2';
          path(l.pts.filter(function (p) { return p.old; }), 'at-line at-line-old');
          path(l.pts.filter(function (p) { return !p.old; }), 'at-line at-' + lslot + (l.id === 'skills' ? ' at-dashed' : ''));
          l.pts.forEach(function (p) {
            // Final rounds sit a little right of the qualification dots of the same competition, so neither hides the other.
            var nudge = !m.metric.perEvent && p.record.phase === 'F' ? ({ 7: 14, 4: 14, 5: 21 }[p.record.stageKind] || 7) : 0;
            // WGYM-sanctioned (international) event: a red border on the dot (it keeps its series colour inside).
            var el = marker(g, l.id, x(p.date) + nudge, y(p.value), p.record.phase === 'F' && !m.metric.perEvent, (p.old ? ' at-pt-old' : '') + (p.record.event.world ? ' at-world' : ''));
            el.setAttribute('data-date', p.date); plotted.push(p.date);
          });
        });
        // Personal best: a star above it (with its value on one-series panels)
        if (s && inRange(s.best.date, rg) && u !== 'pct') {
          var bx = x(s.best.date), by = y(s.best.value), end = bx > W - R - 50;
          svgEl('text', { x: Math.min(bx, W - R - 2), y: by - 8, class: 'at-pb-mark' + (P.series.length > 1 ? ' at-' + slot + '-text' : ''), 'text-anchor': end ? 'end' : 'middle' }, g).textContent =
            '\u2605' + (P.series.length === 1 ? ' ' + A.fmt(u, s.best.value) : '');
        }
      });
    });
    var yAx = H - 6, ticks = timeTicks(lo, hi, Math.max(2, Math.floor((W - L - R) / 80)));
    ticks.forEach(function (tk) {
      svgEl('text', { x: L + (tk.t - lo) / (hi - lo) * (W - L - R), y: yAx, class: 'at-xtick', 'text-anchor': 'middle' }, svg).textContent = tk.label;
    });
    var cross = svgEl('line', { x1: 0, x2: 0, y1: TOP - 4, y2: H - AX, class: 'at-cross hidden' }, svg);
    var hit = svgEl('rect', { x: L, y: 0, width: W - L - R, height: H, fill: 'transparent', class: 'at-hit' }, svg);
    var uniq = plotted.filter(function (d, k) { return plotted.indexOf(d) === k; });
    function at(ev) {
      var r = svg.getBoundingClientRect(), px = (ev.clientX - r.left) * (W / r.width);
      var best = null, bd = Infinity;
      uniq.forEach(function (d) { var dx = Math.abs(x(d) - px); if (dx < bd) { bd = dx; best = d; } });
      if (!best || bd > 40) return hide();
      cross.setAttribute('x1', x(best)); cross.setAttribute('x2', x(best)); cross.classList.remove('hidden');
      Array.prototype.forEach.call(svg.querySelectorAll('.at-pt'), function (c) { c.classList.toggle('at-pt-hot', c.getAttribute('data-date') === best); });
      var card = $('chartTip').parentNode.getBoundingClientRect();
      showTip(best, panels, { x: r.left - card.left + x(best) * (r.width / W), y: ev.clientY - card.top, top: r.top - card.top, bottom: r.bottom - card.top, width: card.width });
    }
    function hide() {
      cross.classList.add('hidden'); $('chartTip').classList.add('hidden');
      Array.prototype.forEach.call(svg.querySelectorAll('.at-pt-hot'), function (c) { c.classList.remove('at-pt-hot'); });
    }
    hit.addEventListener('pointermove', at);
    hit.addEventListener('pointerdown', at);
    hit.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') hide(); });
  }
  // A data mark: 1st routine a square, everything else a circle; finals hollow; colour by series.
  function marker(g, id, cx, cy, hollow, extra) {
    var cls = 'at-pt at-' + (SLOT[id] || 's2') + (hollow ? ' at-pt-f' : ' at-pt-q') + (extra || '');
    if (id === 'r1') return svgEl('rect', { x: cx - 3.5, y: cy - 3.5, width: 7, height: 7, rx: 1, class: cls }, g);
    return svgEl('circle', { cx: cx, cy: cy, r: 4, class: cls }, g);
  }
  function timeTicks(lo, hi, max) {
    var months = (hi - lo) / (30.4 * 864e5), steps = [1, 2, 3, 6, 12, 24], step = steps.filter(function (s) { return months / s <= max; })[0] || 24;
    var d = new Date(lo); d = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
    while (d.getUTCMonth() % step) d.setUTCMonth(d.getUTCMonth() + 1);
    var out = [];
    while (d.getTime() < hi) {
      out.push({ t: d.getTime(), label: step >= 12 ? String(d.getUTCFullYear()) : d.toLocaleDateString([], { month: 'short', timeZone: 'UTC' }) + (d.getUTCMonth() < step || out.length === 0 ? ' ' + String(d.getUTCFullYear()).slice(2) : '') });
      d.setUTCMonth(d.getUTCMonth() + step);
    }
    return out;
  }
  // Tooltip: each round of the competition, one line per routine / pass with its numbers together.
  function routineName(r, x) {
    if (r.disc !== 'TRP') return 'Pass ' + x.n;
    return r.phase === 'F' ? 'F' : 'R' + x.n;
  }
  function showTip(date, panels, at) {
    var recs = S.dash.records.filter(function (r) { return r.event.date === date; });
    var html = '<strong>' + esc(dateText(date)) + '</strong>';
    var byEvent = {};
    recs.forEach(function (r) { (byEvent[r.event.title] = byEvent[r.event.title] || []).push(r); });
    var showDone = panels.some(function (P) { return P.panel.id === 'completion'; });
    Object.keys(byEvent).forEach(function (title) {
      html += '<div class="at-tip-ev">' + esc(title) + (byEvent[title][0].event.world ? ' <span class="at-world-tag" title="WGYM-sanctioned (international) event">WGYM</span>' : '') + '</div>';
      byEvent[title].forEach(function (r) {
        html += '<div class="at-tip-round">' + esc(r.comp.title) + ' · ' + esc(r.stage) + '</div>' +
          (r.routines.length ? r.routines.map(function (x) {
            return '<div class="at-tip-row"><span class="at-tip-name">' + esc(routineName(r, x)) + '</span> ' + routineText(r.disc, x) + '</div>';
          }).join('') : '<div class="at-tip-row ig-muted">Did not start</div>');
      });
      if (showDone) {
        var c = A.completion(byEvent[title]);
        html += '<div class="at-tip-row at-tip-done">Completed <b>' + c.done + ' of ' + c.started + '</b> ' + (S.disc === 'TRP' ? 'routines' : 'passes') + ' · <b>' + c.skills + ' of ' + c.due + '</b> skills</div>';
      }
    });
    var tip = $('chartTip'); tip.innerHTML = html; tip.classList.remove('hidden');
    // Beside the crosshair on the side with more room, level with the pointer, so it covers other dates rather than
    // the one being read. On phones it sits at the bottom of the card (css).
    if (window.innerWidth <= 600) { tip.style.left = tip.style.top = ''; return; }
    var tw = tip.offsetWidth, th = tip.offsetHeight, gap = 14;
    var left = at.x + gap + tw <= at.width - 8 ? at.x + gap : Math.max(8, at.x - gap - tw);
    var top = Math.min(Math.max(at.top, at.y - th / 2), Math.max(at.top, at.bottom - th));
    tip.style.left = left + 'px'; tip.style.top = top + 'px';
  }


  /* ---------- compare (up to 3 athletes: this one plus 2) ----------
     Each athlete has a colour slot (validated palette) and a dot shape, so they're told apart without colour too. */
  // Up to 6 athletes: 3 validated colours, solid for the first three and dashed for the next three, each with its
  // own dot shape and a name label, so no two athletes rely on colour alone.
  var CMP_MAX = 6, CMP_SHAPE = ['circle', 'square', 'diamond', 'triangle', 'tridown', 'pentagon'];
  function col(i) { return i % 3; }
  function compareSet() {
    return everyone().slice(0, CMP_MAX).map(function (p, i) { return { p: p, i: i, D: A.dashboard(p, S.disc, S.phase) }; });
  }
  function shapeSvg(i, cx, cy, cls, r) {
    r = r || 4;
    var sh = CMP_SHAPE[i] || 'circle';
    if (sh === 'square') return '<rect x="' + (cx - r + .5) + '" y="' + (cy - r + .5) + '" width="' + (2 * r - 1) + '" height="' + (2 * r - 1) + '" rx="1" class="' + cls + '"/>';
    if (sh === 'triangle') return '<path d="M' + cx + ' ' + (cy - r - 1) + 'L' + (cx + r + 1) + ' ' + (cy + r) + 'L' + (cx - r - 1) + ' ' + (cy + r) + 'Z" class="' + cls + '"/>';
    if (sh === 'tridown') return '<path d="M' + cx + ' ' + (cy + r + 1) + 'L' + (cx + r + 1) + ' ' + (cy - r) + 'L' + (cx - r - 1) + ' ' + (cy - r) + 'Z" class="' + cls + '"/>';
    if (sh === 'pentagon') { var pts = []; for (var k = 0; k < 5; k++) { var a = -Math.PI / 2 + k * 2 * Math.PI / 5; pts.push((+cx + (r + 1) * Math.cos(a)).toFixed(1) + ' ' + (+cy + (r + 1) * Math.sin(a)).toFixed(1)); } return '<path d="M' + pts.join('L') + 'Z" class="' + cls + '"/>'; }
    if (sh === 'diamond') return '<path d="M' + cx + ' ' + (cy - r - 1) + 'L' + (cx + r + 1) + ' ' + cy + 'L' + cx + ' ' + (cy + r + 1) + 'L' + (cx - r - 1) + ' ' + cy + 'Z" class="' + cls + '"/>';
    return '<circle cx="' + cx + '" cy="' + cy + '" r="' + r + '" class="' + cls + '"/>';
  }
  // Legend key: a short line (solid / dashed) with the athlete's dot shape on it.
  function keySvg(i) {
    return '<svg class="at-ckey" viewBox="0 0 22 12" aria-hidden="true"><path d="M1 6H21" class="at-line at-c' + col(i) + '-line' + (i >= 3 ? ' at-dashed' : '') + '"/>' +
      shapeSvg(i, 11, 6, 'at-c' + col(i) + '-fill', 3.5) + '</svg>';
  }
  function firstName(p) { return p.given || p.name.split(' ')[0]; }
  function renderCompareBar(cmp) {
    var on = cmp.length > 1;
    $('compareBar').classList.toggle('hidden', !on && $('compareAdd').classList.contains('hidden'));
    $('btnCompare').textContent = on ? '+ Add athlete' : '+ Compare';
    $('btnCompare').disabled = cmp.length >= CMP_MAX;
    $('compareChips').innerHTML = on ? cmp.map(function (c) {
      var noDisc = !c.D.records.length;
      var foc = S.cmpFocus === c.p.key;
      return '<span class="at-chip-ath' + (noDisc ? ' at-dim' : '') + (foc ? ' at-focus' : '') + '"><button type="button" class="at-chip-focus" data-cmp-focus="' + esc(c.p.key) + '" aria-pressed="' + foc + '" title="Highlight on the chart">' + keySvg(c.i) + ' ' + esc(c.p.name) + '</button>' +
        (noDisc ? ' <small>no ' + S.disc + ' results</small>' : '') +
        '<button type="button" class="at-chip-x" data-cmp-open="' + esc(c.p.key) + '" title="Open ' + esc(c.p.name) + ' on their own" aria-label="Open ' + esc(c.p.name) + '"><i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></button>' +
        (c.i ? '<button type="button" class="at-chip-x" data-cmp-remove="' + esc(c.p.key) + '" title="Remove ' + esc(c.p.name) + '" aria-label="Remove ' + esc(c.p.name) + '"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>' : '') + '</span>';
    }).join('') + '<button type="button" class="ig-btn ig-ibtn at-cmp-end" id="btnCompareEnd" title="End compare" aria-label="End compare"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>' : '';
  }
  function renderCompareList() {
    var q = Q.normName($('compareSearch').value.trim()), taken = everyone().map(function (p) { return p.key; });
    var words = q ? q.split(' ') : [];
    var hits = S.result.people.filter(function (p) {
      if (taken.indexOf(p.key) > -1 || (!S.overseas && !p.australian)) return false;
      if (!words.length) return p.discs.indexOf(S.disc) > -1;
      var hay = Q.normName(p.name) + ' ' + p.clubs.join(' ').toLowerCase();
      return words.every(function (w) { return hay.indexOf(w) > -1; });
    }).slice(0, 30);
    $('compareList').innerHTML = hits.map(function (p) {
      return '<li><button type="button" class="at-item" data-cmp-add="' + esc(p.key) + '"><span class="at-item-name">' + esc(p.name) + '</span>' +
        '<span class="at-item-meta">' + esc([p.club || p.nations[0] || '', p.yob ? 'born ' + p.yob : ''].filter(Boolean).join(' · ')) + '</span>' +
        '<span class="at-item-discs">' + p.discs.map(function (d) { return '<span class="qa-badge">' + d + '</span>'; }).join('') + '</span></button></li>';
    }).join('') || '<li class="ig-muted">No athletes match.</li>';
  }
  function openCompareAdd() {
    $('compareAdd').classList.remove('hidden'); $('compareBar').classList.remove('hidden');
    $('compareSearch').value = ''; renderCompareList(); $('compareSearch').focus();
  }
  function addCompare(k) {
    if (everyone().length >= CMP_MAX || S.vs.indexOf(k) > -1 || (S.person && S.person.key === k)) return;
    S.vs.push(k); $('compareAdd').classList.add('hidden'); setUrl(); renderDash();
  }
  function removeCompare(k) { S.vs = S.vs.filter(function (x) { return x !== k; }); if (S.cmpFocus === k) S.cmpFocus = null; setUrl(); renderDash(); }

  // Head-to-head table: a row per number, a column per athlete; the leader of each row is marked.
  function renderCompareTable(cmp) {
    var ids = [], seen = {};
    cmp.forEach(function (c) { c.D.metrics.forEach(function (m) { if (!seen[m.metric.id]) { seen[m.metric.id] = 1; ids.push(m.metric.id); } }); });
    var order = A.METRICS[S.disc].map(function (m) { return m.id; }).filter(function (id) { return seen[id]; });
    var head = '<tr><th></th>' + cmp.map(function (c) { return '<th>' + keySvg(c.i) + ' ' + esc(c.p.name) + '</th>'; }).join('') + '</tr>';
    var rows = order.map(function (id) {
      var cells = cmp.map(function (c) { return c.D.metrics.filter(function (m) { return m.metric.id === id; })[0]; });
      var def = A.METRICS[S.disc].filter(function (m) { return m.id === id; })[0], u = def.unit;
      var vals = cells.map(function (m) { return m && m.summary ? m.summary.recent.value : null; });
      var top = (def.lower ? Math.min : Math.max).apply(null, vals.filter(function (v) { return v != null; }));
      var label = cells.filter(Boolean)[0].label + (id === 'r2' && S.disc === 'TRP' ? ' / Senior: Q1' : '');
      return '<tr><th>' + esc(label) + (def.ruleFrom ? ' <span class="ig-muted">(since ' + monthText(def.ruleFrom) + ')</span>' : '') + '</th>' + cells.map(function (m, k) {
        if (!m || !m.summary) return '<td class="ig-muted">-</td>';
        var su = m.summary, lead = vals.filter(function (v) { return v != null; }).length > 1 && su.recent.value === top;
        return '<td' + (lead ? ' class="at-lead"' : '') + '><b>' + A.fmt(u, su.recent.value) + '</b>' + (lead ? ' <span class="at-lead-mark" title="' + (def.lower ? 'Lowest' : 'Highest') + '">&#9650;</span>' : '') +
          '<br><span class="ig-muted">avg ' + A.fmt(u, su.avg) + ' · latest ' + A.fmt(u, su.latest.value) + '</span></td>';
      }).join('') + '</tr>';
    });
    // Levels
    rows.push('<tr><th>ALP level passed</th>' + cmp.map(function (c) { var b = c.D.passed.badged; return '<td>' + (b ? 'Level ' + esc(b.code) + (c.D.passed.a ? ' <span class="ig-muted">(' + esc(c.D.passed.a.code) + ')</span>' : '') : '<span class="ig-muted">-</span>') + '</td>'; }).join('') + '</tr>');
    rows.push('<tr><th>Highest level competed</th>' + cmp.map(function (c) { var l = c.D.competed.level; return '<td>' + (l ? esc(l.label) : '<span class="ig-muted">-</span>') + '</td>'; }).join('') + '</tr>');
    rows.push('<tr><th>Rounds in 12 months</th>' + cmp.map(function (c) {
      var last = c.D.records.length ? c.D.records[c.D.records.length - 1].event.date : '', from = last ? A.monthsBefore(last, 12) : '';
      return '<td>' + c.D.records.filter(function (r) { return r.event.date > from; }).length + (last ? ' <span class="ig-muted">· latest ' + esc(monthText(last)) + '</span>' : '') + '</td>';
    }).join('') + '</tr>');
    $('compareTable').innerHTML = head + rows.join('');
  }

  // Compare chart: one line per athlete for each panel's main number (score panel: R2, F, R1 or Q total).
  var CMP_SCORE = { TRP: [['r2', 'R2 / Q1'], ['fin', 'F'], ['r1', 'R1'], ['total', 'Q total']] };
  // Score lines with results for at least one of the athletes (in these rounds); the chosen one falls back if empty.
  function cmpScoreOptions() {
    var opts = CMP_SCORE.TRP.filter(function (o) {
      return (S.cmp || []).some(function (c) { return c.D.metrics.some(function (m) { return m.metric.id === o[0] && m.points.length; }); });
    });
    if (opts.length && !opts.some(function (o) { return o[0] === S.cmpScore; })) S.cmpScore = opts[0][0];
    return opts;
  }
  function cmpSeriesId(P) {
    if (P.id === 'score') return S.cmpScore;
    return P.series[0];
  }
  function drawCompare(cmp) {
    var box = $('chart'); box.innerHTML = ''; $('chartTip').classList.add('hidden');
    var all = { records: [] }; cmp.forEach(function (c) { all.records = all.records.concat(c.D.records); });
    all.records.sort(A.byDate);
    all.competed = cmp[0].D.competed;
    var rg = chartRange(all);
    var shown = all.records.filter(function (r) { return inRange(r.event.date, rg); });
    if (!shown.length) { box.innerHTML = '<p class="ig-muted at-chart-empty">No results in this period.</p>'; return; }
    var panels = (PANELS[S.disc] || []).filter(function (P) { return isOn(P.id); }).map(function (P) {
      var id = cmpSeriesId(P);
      var lines = cmp.map(function (c) {
        var m = c.D.metrics.filter(function (x) { return x.metric.id === id; })[0];
        return { c: c, m: m, pts: m ? m.points.filter(function (p) { return inRange(p.date, rg); }) : [] };
      });
      var def = A.METRICS[S.disc].filter(function (m) { return m.id === id; })[0];
      var label = P.id === 'score' ? 'Routine score: ' + (CMP_SCORE.TRP.filter(function (x) { return x[0] === id; })[0] || [0, ''])[1] : P.id === 'completion' ? 'Routines completed' : (def ? (typeof def.label === 'string' ? def.label : A.metricLabel(def, S.phase)) : P.id);
      return { P: P, id: id, def: def, label: label, lines: lines };
    }).filter(function (x) { return x.def && x.lines.some(function (l) { return l.pts.length; }); });
    if (!panels.length) { box.innerHTML = '<p class="ig-muted at-chart-empty">Tick a number above to show it.</p>'; return; }
    var W = Math.max(280, box.clientWidth || 600), L = 52, R = 64, PH = panelHeight(panels.length), GAP = 34, TOP = 22, AX = 24;
    var H = TOP + panels.length * PH + (panels.length - 1) * GAP + AX;
    var svg = svgEl('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Athletes compared over time' }, box);
    var dates = shown.map(function (r) { return t(r.event.date); }).filter(isFinite);
    var lo = Math.min.apply(null, dates), hi = Math.max.apply(null, dates);
    if (hi - lo < 60 * 864e5) { lo -= 30 * 864e5; hi += 30 * 864e5; }
    var pad = (hi - lo) * 0.04; lo -= pad; hi += pad;
    var x = function (d) { return L + (t(d) - lo) / (hi - lo) * (W - L - R); };
    var plotted = [];
    panels.forEach(function (X, i) {
      var y0 = TOP + i * (PH + GAP), u = X.def.unit, ruleFrom = X.def.ruleFrom;
      var vals = []; X.lines.forEach(function (l) { l.pts.forEach(function (p) { vals.push(p.value); }); });
      var vmin = Math.min.apply(null, vals), vmax = Math.max.apply(null, vals);
      if (vmax === vmin) { vmin -= (u === 'score' || u === 'tof' ? 500 : 5); vmax += (u === 'score' || u === 'tof' ? 500 : 5); }
      var vp = (vmax - vmin) * 0.14; vmin -= vp; vmax += vp;
      if (u === 'pct') { vp = 10; vmin = -10; vmax = 110; }
      if (u === 'pen' && vmin < 0) { vmax -= vmin; vmin = 0; vp = 0; }
      var y = function (v) { return y0 + PH - (v - vmin) / (vmax - vmin) * PH; };
      var g = svgEl('g', { class: 'at-panel' }, svg);
      svgEl('text', { x: L, y: y0 - 9, class: 'at-ptitle' }, g).textContent = X.label + (ruleFrom ? ' (counted from ' + monthText(ruleFrom) + ')' : '');
      [vmin + vp, (vmin + vmax) / 2, vmax - vp].forEach(function (v) {
        svgEl('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'at-grid' }, g);
        svgEl('text', { x: L - 6, y: y(v) + 3, class: 'at-ytick' }, g).textContent = A.fmt(u, v);
      });
      if (ruleFrom && t(ruleFrom) > lo && t(ruleFrom) < hi) {
        var rx = x(ruleFrom);
        svgEl('line', { x1: rx, x2: rx, y1: y0, y2: y0 + PH, class: 'at-rule' }, g);
      }
      drawMarks(g, S.disc + ':' + X.P.id, x, t, lo, hi, y0, PH, W, R);
      var ends = [];
      X.lines.forEach(function (l) {
        var ci = l.c.i, cc = col(ci), counted = l.pts.filter(function (p) { return !p.old; }), older = l.pts.filter(function (p) { return p.old; });
        var ev = perEvent(counted), evOld = perEvent(older);
        function line(list, cls) {
          if (list.length < 2) return;
          svgEl('path', { d: list.map(function (p, k) { return (k ? 'L' : 'M') + x(p.date).toFixed(1) + ' ' + y(p.value).toFixed(1); }).join(' '), class: cls, 'data-ath': ci }, g);
        }
        line(evOld, 'at-line at-line-old');   // HD before the rule change: faded, not joined to the counted line
        line(ev, 'at-line at-c' + cc + '-line' + (ci >= 3 ? ' at-dashed' : ''));
        l.pts.forEach(function (p) {
          var nudge = !l.m.metric.perEvent && p.record.phase === 'F' ? 7 : 0, cx = x(p.date) + nudge, cy = y(p.value);
          var holder = svgEl('g', {}, g);
          holder.setAttribute('data-ath', ci);
          holder.innerHTML = shapeSvg(ci, cx.toFixed(1), cy.toFixed(1), 'at-pt at-c' + cc + (p.record.phase === 'F' && !l.m.metric.perEvent ? '-hollow' : '-fill') + (p.old ? ' at-pt-old' : '') + (p.record.event.world ? ' at-world' : ''));
          holder.firstChild.setAttribute('data-date', p.date);
          plotted.push(p.date);
        });
        var lastEv = ev.length ? ev : evOld;
        if (lastEv.length) ends.push({ ci: ci, y: y(lastEv[lastEv.length - 1].value), x: x(lastEv[lastEv.length - 1].date), name: firstName(l.c.p) });
      });
      // Direct labels at each line's last point, nudged apart.
      ends.sort(function (a, b) { return a.y - b.y; });
      for (var k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 12) ends[k].y = ends[k - 1].y + 12;
      ends.forEach(function (e) { svgEl('text', { x: Math.min(e.x + 10, W - R + 4), y: e.y + 3, class: 'at-end-label', 'data-ath': e.ci }, g).textContent = e.name; });
    });
    timeTicks(lo, hi, Math.max(2, Math.floor((W - L - R) / 80))).forEach(function (tk) {
      svgEl('text', { x: L + (tk.t - lo) / (hi - lo) * (W - L - R), y: H - 6, class: 'at-xtick', 'text-anchor': 'middle' }, svg).textContent = tk.label;
    });
    applyFocus(svg, cmp);
    var cross = svgEl('line', { x1: 0, x2: 0, y1: TOP - 4, y2: H - AX, class: 'at-cross hidden' }, svg);
    var hit = svgEl('rect', { x: L, y: 0, width: W - L - R, height: H, fill: 'transparent', class: 'at-hit' }, svg);
    var uniq = plotted.filter(function (d, k) { return plotted.indexOf(d) === k; });
    function at(ev) {
      var r = svg.getBoundingClientRect(), px = (ev.clientX - r.left) * (W / r.width);
      var best = null, bd = Infinity;
      uniq.forEach(function (d) { var dx = Math.abs(x(d) - px); if (dx < bd) { bd = dx; best = d; } });
      if (!best || bd > 40) return hide();
      cross.setAttribute('x1', x(best)); cross.setAttribute('x2', x(best)); cross.classList.remove('hidden');
      var card = $('chartTip').parentNode.getBoundingClientRect();
      compareTip(best, cmp, { x: r.left - card.left + x(best) * (r.width / W), y: ev.clientY - card.top, top: r.top - card.top, bottom: r.bottom - card.top, width: card.width });
    }
    function hide() { cross.classList.add('hidden'); $('chartTip').classList.add('hidden'); }
    hit.addEventListener('pointermove', at);
    hit.addEventListener('pointerdown', at);
    hit.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') hide(); });
  }
  // Highlight one athlete (from their chip): everyone else's lines, dots and labels fade.
  function applyFocus(svg, cmp) {
    var fi = -1; cmp.forEach(function (c) { if (c.p.key === S.cmpFocus) fi = c.i; });
    Array.prototype.forEach.call(svg.querySelectorAll('[data-ath]'), function (el) { el.classList.toggle('at-faded', fi > -1 && +el.getAttribute('data-ath') !== fi); });
  }
  function compareTip(date, cmp, at) {
    var html = '<strong>' + esc(dateText(date)) + '</strong>';
    cmp.forEach(function (c) {
      var recs = c.D.records.filter(function (r) { return r.event.date === date; });
      if (!recs.length) return;
      html += '<div class="at-tip-ev">' + keySvg(c.i) + ' ' + esc(c.p.name) + '</div><div class="at-tip-round">' + esc(recs[0].event.title) + (recs[0].event.world ? ' <span class="at-world-tag" title="WGYM-sanctioned (international) event">WGYM</span>' : '') + '</div>';
      recs.forEach(function (r) {
        html += '<div class="at-tip-round">' + esc(r.comp.title) + ' · ' + esc(r.stage) + '</div>' +
          (r.routines.length ? r.routines.map(function (x) { return '<div class="at-tip-row"><span class="at-tip-name">' + esc(routineName(r, x)) + '</span> ' + routineText(r.disc, x) + '</div>'; }).join('') : '<div class="at-tip-row ig-muted">Did not start</div>');
      });
    });
    placeTip(html, at);
  }
  function placeTip(html, at, id) {
    var tip = $(id || 'chartTip'); tip.innerHTML = html; tip.classList.remove('hidden');
    if (window.innerWidth <= 600) { tip.style.left = tip.style.top = ''; return; }
    var tw = tip.offsetWidth, th = tip.offsetHeight, gap = 14;
    var left = at.x + gap + tw <= at.width - 8 ? at.x + gap : Math.max(8, at.x - gap - tw);
    var top = Math.min(Math.max(at.top, at.y - th / 2), Math.max(at.top, at.bottom - th));
    tip.style.left = left + 'px'; tip.style.top = top + 'px';
  }

  /* ---------- skill by skill (under the chart) ----------
     Average execution deduction per skill: a line per routine (R1, R2, F in the chart's colours) or, in compare, a line
     per athlete; then the landing (and the CJP penalty in double mini and tumbling). Same rounds (Qualification / Finals /
     Both) and time period as the chart above. Tumbling: 5 skill (short track) and 8 skill passes are shown separately. */
  var SKILL_KEYS = ['r1', 'r2', 'f'], SKILL_MARK = { r1: 'r1', r2: 'r2', f: 'fin', all: 'all' }, SKILL_SLOT = { r1: 's1', r2: 's2', f: 's3', all: 's2' };
  function skillName(k) { return k === 'f' ? 'F' : (S.disc === 'TRP' ? 'R' : 'Pass ') + k.slice(1); }
  function passWord(k) { return (S.disc === 'TRP' ? 'routine' : 'pass') + (k > 1 ? (S.disc === 'TRP' ? 's' : 'es') : ''); }
  function skOn(id) { var v = S.show['sk:' + id]; return v == null ? true : !!v; }   // everything, Combine included, starts on
  function skFmt(v, dp) { return v == null ? '-' : (v / 10).toFixed(dp || 1); }   // chart: 1 decimal place; hover: 2
  // Execution as one E judge would give it: Sporttech's per-skill figure counts two E scores, so halve it (landing too).
  // The CJP penalty isn't an E deduction and stays as it is.
  function perJudge(prof) {
    function half(x) { return { avg: x.avg == null ? null : x.avg / 2, n: x.n, min: x.min == null ? null : x.min / 2, max: x.max == null ? null : x.max / 2 }; }
    return Object.assign({}, prof, { e: prof.e.map(half), land: half(prof.land) });
  }
  // Records in view for each athlete shown: [{ c (compare entry or null), recs }]
  function skillSets() {
    var cmp = S.cmp;
    if (!cmp) { var rg = chartRange(S.dash); return [{ c: null, recs: S.dash.records.filter(function (r) { return inRange(r.event.date, rg); }) }]; }
    var all = { records: [] }; cmp.forEach(function (c) { all.records = all.records.concat(c.D.records); });
    all.competed = cmp[0].D.competed;
    var rgc = chartRange(all);
    return cmp.map(function (c) { return { c: c, recs: c.D.records.filter(function (r) { return inRange(r.event.date, rgc); }) }; });
  }
  // Tumbling track shown: the one chosen if it's there, else the track of the latest pass judged skill by skill.
  function skillTrack(sets) {
    if (S.disc !== 'TUM') return { track: null, tracks: [] };
    var all = []; sets.forEach(function (s) { all = all.concat(s.recs); });
    var tracks = A.skillTracks(all);
    if (!tracks.length) return { track: null, tracks: tracks };
    if (tracks.indexOf(S.skTrack) > -1) return { track: S.skTrack, tracks: tracks };
    var latest = null;
    all.slice().sort(A.byDate).forEach(function (r) { r.routines.forEach(function (x) { if (x.skills && x.complete && x.track) latest = x.track; }); });
    return { track: latest || tracks[tracks.length - 1], tracks: tracks };
  }
  function renderSkills() {
    var card = $('skillCard'), box = $('skillChart'); if (!S.dash) return;
    box.innerHTML = ''; $('skillTip').classList.add('hidden');
    var sets = skillSets(), tk = skillTrack(sets), track = tk.track;
    var keys = SKILL_KEYS.filter(function (k) { return sets.some(function (s) { return A.skillProfile(s.recs, [k], track); }); });
    // Nothing judged skill by skill in this discipline at all: hide the card.
    var everJudged = sets.some(function (s) { return (s.c ? s.c.D : S.dash).records.some(function (r) { return r.routines.some(function (x) { return x.skills; }); }); });
    card.classList.toggle('hidden', !everJudged);
    if (!everJudged) return;
    var trackSeg = tk.tracks.length > 1 ? '<span class="ig-seg at-score-mode" role="group" aria-label="Pass length">' + tk.tracks.slice().reverse().map(function (t) {
      return '<button type="button" data-track="' + t + '"' + (t === track ? ' class="on"' : '') + '>' + t + ' skill</button>'; }).join('') + '</span>' : '';
    $('skillToggles').innerHTML = keys.map(function (k) {
      return '<label class="at-toggle"><input type="checkbox" data-skill="' + k + '"' + (skOn(k) ? ' checked' : '') + '> ' + esc(skillName(k)) + '</label>';
    }).join('') + (keys.length && S.disc !== 'TRP' ? '<span class="at-toggle-sep" aria-hidden="true"></span><label class="at-toggle"><input type="checkbox" data-skill="pen"' + (skOn('pen') ? ' checked' : '') + '> CJP penalty</label>' : '') +
      // Combine: the ticked routines as one line (compare already has one line per athlete).
      (keys.length > 1 && !S.cmp ? '<span class="at-toggle-sep" aria-hidden="true"></span><label class="at-toggle"><input type="checkbox" data-skill="combine"' + (skOn('combine') ? ' checked' : '') + '> Combine</label>' : '') + trackSeg;
    $('skillNote').textContent = 'Complete ' + passWord(2) + ' only (an interrupted ' + passWord(1) + ' is left out); the number beside each line is how many it averages. ' +
      'Execution is one E judge\u2019s deduction (the panel\u2019s per-skill figure halved, as it counts two E scores); L is the landing (with anything in the A column). ' +
      (S.disc !== 'TRP' ? 'CJP: the landing area penalty. ' : '') + 'Combine averages the ticked ' + passWord(2) + ' as one line. ' +
      (S.disc === 'TRP' ? 'Sporttech publishes time of flight, HD and DD as routine totals only, so they can\u2019t be shown per skill. ' : '') +
      (S.disc === 'TUM' ? 'Short-track passes entered with three lead-in skills start at their first real skill. ' : '') +
      'Only competitions judged skill by skill (not with the whole deduction in the A column, and not results books).';
    if (!keys.length) { box.innerHTML = '<p class="ig-muted at-chart-empty">No ' + passWord(2) + ' judged skill by skill in these rounds and this time period.</p>'; return; }
    var on = keys.filter(skOn);
    if (!on.length) { box.innerHTML = '<p class="ig-muted at-chart-empty">Tick a ' + passWord(1) + ' above to show it.</p>'; return; }
    // Series: one per routine (one athlete) or one per athlete (compare: the ticked routines together).
    var series = [];
    if (!S.cmp && skOn('combine') && on.length > 1) { var pc = A.skillProfile(sets[0].recs, on, track); if (pc) series.push({ id: 'all', name: on.map(skillName).join(' + '), prof: perJudge(pc) }); }
    else if (!S.cmp) on.forEach(function (k) { var p = A.skillProfile(sets[0].recs, [k], track); if (p) series.push({ id: k, name: skillName(k), prof: perJudge(p) }); });
    else sets.forEach(function (s) { var p = A.skillProfile(s.recs, on, track); if (p) series.push({ id: 'c' + s.c.i, c: s.c, name: firstName(s.c.p), prof: perJudge(p) }); });
    if (!series.length) { box.innerHTML = '<p class="ig-muted at-chart-empty">No ' + passWord(2) + ' judged skill by skill for ' + esc(on.map(skillName).join(' / ')) + ' in this period.</p>'; return; }
    drawSkills(box, series, track);
  }
  function drawSkills(box, series, track) {
    var need = Math.max.apply(null, series.map(function (s) { return s.prof.need; }));
    var land = series.some(function (s) { return s.prof.land.n; });
    // Double mini and tumbling: the CJP penalty (landing accuracy) after the landing.
    var pen = S.disc !== 'TRP' && skOn('pen') && series.some(function (s) { return s.prof.pen.n; });
    var landAt = need, penAt = need + (land ? 1 : 0), slots = penAt + (pen ? 1 : 0);
    var W = Math.max(280, box.clientWidth || 600), L = 44, R = S.cmp ? 84 : 14, TOP = 22, AX = 22, PH = window.innerWidth <= 600 ? 180 : 230;
    var H = TOP + PH + AX, y0 = TOP;
    var svg = svgEl('svg', { width: W, height: H, viewBox: '0 0 ' + W + ' ' + H, role: 'img', 'aria-label': 'Execution deduction per skill' }, box);
    var bw = (W - L - R) / slots, cx = function (i) { return L + bw * (i + 0.5); };
    var bands = [];
    for (var b = 0; b < slots; b++) bands.push(svgEl('rect', { x: L + bw * b, y: TOP - 4, width: bw, height: PH + 8, class: 'at-skill-band' }, svg));
    function lineCls(s) { return s.c ? 'at-line at-c' + col(s.c.i) + '-line' + (s.c.i >= 3 ? ' at-dashed' : '') : 'at-line at-' + SKILL_SLOT[s.id]; }
    function dot(g, s, x, y) {
      if (s.c) { var h = svgEl('g', { 'data-ath': s.c.i }, g); h.innerHTML = shapeSvg(s.c.i, x.toFixed(1), y.toFixed(1), 'at-pt at-c' + col(s.c.i) + '-fill'); return; }
      marker(g, SKILL_MARK[s.id], x, y, s.id === 'f', '');
    }
    var g = svgEl('g', { class: 'at-panel' }, svg);
    var title = svgEl('text', { x: L, y: y0 - 9, class: 'at-ptitle' }, g);
    var one = series.length === 1 ? series[0] : null, count = function (s) { return s.prof.routines + ' ' + passWord(s.prof.routines); };
    title.textContent = (pen ? 'E judge deduction per skill, landing and CJP penalty' : 'E judge deduction per skill') + (track ? ', ' + track + ' skill passes' : '') +
      (one && !one.c ? ', ' + one.name + (one.id === 'all' ? ' together' : '') + ', ' + count(one) : '') + ' (lower is better)';
    // Legend (one athlete, more than one routine): marker + name after the title. Compare: names at the line ends.
    if (!S.cmp && series.length > 1) {
      var lx = L + title.getComputedTextLength() + 18;
      series.forEach(function (s) {
        marker(g, SKILL_MARK[s.id], lx + 4, y0 - 13, s.id === 'f', '');
        var tx = svgEl('text', { x: lx + 12, y: y0 - 9, class: 'at-legend-text' }, g); tx.textContent = s.name + ' (' + s.prof.routines + ')';
        lx += 12 + tx.getComputedTextLength() + 14;
      });
    }
    var vals = []; series.forEach(function (s) { s.prof.e.forEach(function (v) { if (v.avg != null) vals.push(v.avg); }); if (land && s.prof.land.n) vals.push(s.prof.land.avg); if (pen && s.prof.pen.n) vals.push(s.prof.pen.avg); });
    var top = Math.max(2, 2 * Math.ceil(Math.max.apply(null, vals) / 2)), vmax = top * 1.15;   // even tenths: 0 / mid / top ticks in whole tenths
    var y = function (v) { return y0 + PH - v / vmax * PH; };
    [0, top / 2, top].forEach(function (v) {
      svgEl('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: 'at-grid' }, g);
      svgEl('text', { x: L - 6, y: y(v) + 3, class: 'at-ytick' }, g).textContent = skFmt(v);
    });
    if (land || pen) svgEl('line', { x1: L + bw * need, x2: L + bw * need, y1: y0, y2: y0 + PH, class: 'at-skill-land' }, g);
    var ends = [];
    series.forEach(function (s, si) {
      // Several series: each sits a little apart within the skill so dots don't hide each other.
      var off = series.length > 1 ? (si - (series.length - 1) / 2) * Math.min(6, bw / (series.length + 2)) : 0;
      var pts = s.prof.e.map(function (v, i) { return v.avg == null ? null : { x: cx(i) + off, y: y(v.avg) }; });
      var d = '', down = false;
      pts.forEach(function (p) { if (!p) { down = false; return; } d += (down ? 'L' : 'M') + p.x.toFixed(1) + ' ' + p.y.toFixed(1); down = true; });
      if (d) { var path = svgEl('path', { d: d, class: lineCls(s) }, g); if (s.c) path.setAttribute('data-ath', s.c.i); }
      pts.forEach(function (p) { if (p) dot(g, s, p.x, p.y); });
      if (land && s.prof.land.n) dot(g, s, cx(landAt) + off, y(s.prof.land.avg));
      if (pen && s.prof.pen.n) dot(g, s, cx(penAt) + off, y(s.prof.pen.avg));
      var last = pts.filter(Boolean).pop(); if (s.c && last) ends.push({ ci: s.c.i, y: last.y, name: s.name + ' (' + s.prof.routines + ')' });
    });
    if (S.cmp) {
      ends.sort(function (a, b) { return a.y - b.y; });
      for (var k = 1; k < ends.length; k++) if (ends[k].y - ends[k - 1].y < 12) ends[k].y = ends[k - 1].y + 12;
      ends.forEach(function (e) { svgEl('text', { x: W - R + 6, y: e.y + 3, class: 'at-end-label', 'data-ath': e.ci }, g).textContent = e.name; });
    }
    for (var i = 0; i < slots; i++) svgEl('text', { x: cx(i), y: H - 6, class: 'at-xtick', 'text-anchor': 'middle' }, svg).textContent = i < need ? String(i + 1) : i === landAt && land ? 'L' : 'CJP';
    if (S.cmp) applyFocus(svg, S.cmp);
    var hit = svgEl('rect', { x: L, y: 0, width: W - L - R, height: H, fill: 'transparent', class: 'at-hit' }, svg);
    function at(ev) {
      var r = svg.getBoundingClientRect(), px = (ev.clientX - r.left) * (W / r.width), i = Math.floor((px - L) / bw);
      if (i < 0 || i >= slots) return hide();
      bands.forEach(function (bd, k) { bd.classList.toggle('on', k === i); });
      var card = $('skillTip').parentNode.getBoundingClientRect();
      placeTip(skillTip(series, i < need ? i : i === landAt && land ? 'land' : 'pen'), { x: r.left - card.left + cx(i) * (r.width / W), y: ev.clientY - card.top, top: r.top - card.top, bottom: r.bottom - card.top, width: card.width }, 'skillTip');
    }
    function hide() { $('skillTip').classList.add('hidden'); bands.forEach(function (bd) { bd.classList.remove('on'); }); }
    hit.addEventListener('pointermove', at);
    hit.addEventListener('pointerdown', at);
    hit.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse') hide(); });
  }
  // i: skill index, 'land' (landing deduction) or 'pen' (CJP penalty)
  function skillTip(series, i) {
    var html = '<strong>' + (i === 'land' ? 'Landing (and A column)' : i === 'pen' ? 'CJP penalty (landing area)' : 'Skill ' + (i + 1)) + '</strong>';
    series.forEach(function (s) {
      var e = i === 'land' ? s.prof.land : i === 'pen' ? s.prof.pen : s.prof.e[i];
      var key = s.c ? keySvg(s.c.i) + ' ' : '';
      html += '<div class="at-tip-row"><span class="at-tip-name">' + key + esc(s.name) + '</span> ' +
        (e && e.n ? (i === 'pen' ? 'CJP' : 'E') + ' <b>' + skFmt(e.avg, 2) + '</b>' + (e.n > 1 ? ' <span class="ig-muted">(' + skFmt(e.min, 2) + '–' + skFmt(e.max, 2) + ', ' + e.n + ' ' + passWord(2) + ')</span>' : ' <span class="ig-muted">(1 ' + passWord(1) + ')</span>') : '<span class="ig-muted">no complete ' + passWord(2) + '</span>') + '</div>';
    });
    return html;
  }

  /* ---------- same athlete? (merges shared with AGC Qualification) ---------- */
  function personLabel(p) { return p.name + ' (' + [p.yob ? 'born ' + p.yob : 'no year of birth', p.clubs.join(' / ') || p.nations.join(' / ')].filter(Boolean).join(', ') + ')'; }
  function byKey(k) { return S.result.people.filter(function (x) { return x.key === k; })[0]; }
  function candRow(q, why) {
    var last = q.records[q.records.length - 1];
    return '<div class="qa-merge-item"><div><strong>' + esc(personLabel(q)) + '</strong><br><span class="ig-muted">' + esc((why ? why + ' · ' : '') + q.records.length + ' result' + (q.records.length === 1 ? '' : 's') +
      (last ? ' · latest ' + last.event.title : '') + ' · ' + q.discs.join(', ')) + '</span></div><div class="at-merge-btns">' +
      '<button type="button" class="ig-btn ig-primary" data-merge="' + esc(q.key) + '">Merge</button>' +
      (why ? '<button type="button" class="ig-btn" data-notsame="' + esc(q.key) + '">Not the same</button>' : '') + '</div></div>';
  }
  function renderMerge() {
    var p = S.person; if (!p || !S.result) return;
    var seen = {}, rows = [];
    p.flags.forEach(function (f) {
      if ((f.code !== 'same-name' && f.code !== 'near-name') || !f.other || seen[f.other]) return;
      var q = byKey(f.other); if (!q) return;
      seen[f.other] = 1; rows.push(candRow(q, f.code === 'same-name' ? 'Same name' : 'Similar name'));
    });
    $('mergeMatches').innerHTML = rows.length ? '<h3 class="qa-sub">Possible matches</h3>' + rows.join('') : '<p class="ig-muted">No other records with the same or a similar name.</p>';
    var badge = $('mergeBadge'); badge.textContent = rows.length + ' possible'; badge.classList.toggle('hidden', !rows.length);
    $('mergeCard').classList.toggle('at-merge-flag', rows.length > 0);
    var merged = (p.mergedFrom || []).map(function (m) {
      var item = (S.merges || []).filter(function (x) { return x.key === p.key && (x.others || []).indexOf(m.key) > -1; })[0];
      return '<div class="qa-merge-item"><div><strong>' + esc(m.name) + '</strong><br><span class="ig-muted">' + esc([m.yob ? 'born ' + m.yob : '', (m.clubs || []).join(' / ')].filter(Boolean).join(', ') +
        (item && item.by ? ' · merged by ' + item.by : '')) + '</span></div>' + (item ? '<button type="button" class="ig-btn ig-ibtn" data-unmerge="' + esc(item.id) + '" title="Undo this merge" aria-label="Undo this merge"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i></button>' : '') + '</div>';
    });
    $('mergeDone').innerHTML = merged.length ? '<h3 class="qa-sub">Merged into this athlete</h3>' + merged.join('') : '';
    renderMergeFound();
  }
  function renderMergeFound() {
    var q = Q.normName($('mergeSearch').value.trim()), p = S.person;
    if (!q || !p) { $('mergeFound').innerHTML = ''; return; }
    var words = q.split(' ');
    var hits = S.result.people.filter(function (x) {
      if (x === p) return false;
      var hay = Q.normName(x.name) + ' ' + x.clubs.join(' ').toLowerCase();
      return words.every(function (w) { return hay.indexOf(w) > -1; });
    }).slice(0, 12);
    $('mergeFound').innerHTML = hits.length ? hits.map(function (x) { return candRow(x, ''); }).join('') : '<p class="ig-muted">No athletes match.</p>';
  }
  // Keeps the details (name, year of birth, clubs) of the record with a year of birth, else the one with more results.
  function keepFirst(a, b) { return (!!b.yob - !!a.yob) || (b.records.length - a.records.length); }
  function decide(body) {
    if (!S.shared) { alert('Merging needs the shared storage on the proxy.'); return Promise.resolve(); }
    return signIn().then(function () { return post('/qualify/decisions', Object.assign({ by: S.editor.name || '' }, body)); }).then(function (d) {
      S.merges = d.merges || []; S.notSame = d.notSame || []; analyse();
    }, function (e) { if (!e || !e.cancelled) alert('Could not save: ' + (e && e.message || e)); });
  }
  function mergeWith(otherKey) {
    var p = S.person, q = byKey(otherKey); if (!p || !q) return;
    var pair = [p, q].sort(keepFirst), keep = pair[0], other = pair[1];
    if (!confirm('Merge ' + personLabel(other) + ' into ' + personLabel(keep) + '?\n\nThis also applies on AGC Qualification.')) return;
    decide({ op: 'merge', item: { key: keep.key, others: [other.key], label: personLabel(keep), otherLabels: [personLabel(other)] } });
  }
  function notSameAs(otherKey) {
    var p = S.person, q = byKey(otherKey); if (!p || !q) return;
    decide({ op: 'notsame', item: { a: p.key, b: q.key, labelA: personLabel(p), labelB: personLabel(q) } });
  }

  /* ---------- every result ---------- */
  // Numbers for complete routines / passes only; an interrupted one just says so.
  function routineText(disc, x) {
    if (!x.complete) return '<span class="at-interrupted">Interrupted: ' + x.elements + ' of ' + (x.need || A.ELEMENTS[disc]) + ' skills</span>';
    var parts = ['<b>' + A.fmt('score', x.mark) + '</b>'];
    if (x.dd) parts.push('DD ' + A.fmt('dd', x.dd));
    if (disc === 'TRP') {
      if (x.tof) parts.push('ToF ' + A.fmt('tof', x.tof));
      if (x.hd) parts.push('HD ' + A.fmt('hd', x.hd));
    }
    if (x.e) parts.push('E ' + A.fmt('e', x.e));
    if (disc !== 'TRP' && x.pen) parts.push('CJP \u2212' + A.fmt('pen', x.pen));
    return parts.join(' · ');
  }
  function renderResults(D) {
    var recs = D.records.slice().reverse();
    $('resultCount').textContent = recs.length;
    $('resultsTable').innerHTML = '<tr><th>Date</th><th>Event</th><th>Competition</th><th>Round</th><th>' + (S.disc === 'TRP' ? 'Routines' : 'Passes') + '</th></tr>' +
      recs.map(function (r) {
        var lv = A.recordLevel(r);
        return '<tr><td>' + esc(dateText(r.event.date)) + '</td><td>' + link(r.event.title, eventUrl(r.event.id, r.disc)) + (r.event.world ? ' <span class="at-world-tag" title="WGYM-sanctioned (international) event">WGYM</span>' : r.event.overseas ? ' <span class="qa-badge">Overseas</span>' : '') + '</td><td>' + esc(r.comp.title) + (r.team ? ' <span class="qa-badge">Team</span>' : '') +
          (lv ? '<br><span class="ig-muted">' + esc(lv.label) + '</span>' : '') + '</td><td>' + link(r.stage, roundUrl(r)) + '</td><td>' +
          (r.routines.length ? r.routines.map(function (x) { return '<div><span class="ig-muted">' + (S.disc === 'TRP' ? 'R' : 'P') + x.n + '</span> ' + routineText(S.disc, x) + '</div>'; }).join('') : '<span class="ig-muted">Did not start</span>') +
          '</td></tr>';
      }).join('');
  }

  /* ---------- events (and editors choosing them) ---------- */
  function renderEvents() {
    $('eventCount').textContent = S.events.length;
    idbCount().then(function (n) {
      $('deviceNote').innerHTML = n ? n + ' finished event' + (n === 1 ? ' is' : 's are') + ' kept on this device for quick loading. <button type="button" class="qa-link" id="btnClearDevice">Clear them</button>' : '';
    });
    $('eventsNote').textContent = S.shared ? (S.defaults ? 'Chosen' + (S.defaults.by ? ' by ' + S.defaults.by : '') + (S.defaults.at ? ', ' + dateText(S.defaults.at.slice(0, 10)) : '') + '.' : 'No events chosen yet.')
      : 'Shared storage is not set up on the proxy: open the page with ?events=<id>,<id> to choose events.';
    var counts = {};
    if (S.result) S.result.records.forEach(function (r) { counts[r.event.id] = (counts[r.event.id] || 0) + 1; });
    $('eventsTable').innerHTML = S.events.length ? '<tr><th>Date</th><th>Event</th><th>Host</th><th>Results</th></tr>' + S.events.slice().sort(function (a, b) { return (b.begin || '').localeCompare(a.begin || ''); }).map(function (e) {
      return '<tr><td>' + esc(dateText(e.begin)) + '</td><td>' + link(e.name || e.id, eventUrl(e.id)) + '</td><td>' + esc((e.host === 'Other' ? 'Overseas' : e.host || '') + (isBook(e.id) ? ' · results book' : '')) + '</td><td>' +
        (S.failed[e.id] ? '<span class="qa-warn">Failed</span>' : S.models[e.id] ? counts[e.id] || 0 : '<span class="ig-muted">...</span>') + '</td></tr>';
    }).join('') : '';
    $('sharedStatus').innerHTML = !S.shared ? '' : S.editor ? 'Editing' + (S.editor.name ? ' as <strong>' + esc(S.editor.name) + '</strong>' : '') + ' · <button type="button" class="qa-link" id="btnSignOut">Sign out</button>'
      : '<button type="button" class="qa-link" id="btnSignIn">Editor sign-in</button> to choose the events.';
    $('editorPicker').classList.toggle('hidden', !(S.shared && S.editor));
  }
  // password: only when signing in; every other change carries the editor's sign-in (js/judgle-signin.js, shared with
  // AGC Qualification: signing in on either page signs in on both).
  function post(path, body, password) {
    var headers = { 'Content-Type': 'application/json' };
    if (password) headers['X-Editor-Password'] = password; else if (S.editor) headers['X-Editor-Session'] = S.editor.token;
    return fetch(base + path, { method: 'POST', headers: headers, body: JSON.stringify(body || {}) })
      .then(function (r) {
        return r.json().catch(function () { return {}; }).then(function (j) {
          if (r.status === 401) { S.editor = null; window.JudgleSignIn.clear(LS.editor); }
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
          S.editor = window.JudgleSignIn.save(LS.editor, { token: d.token, name: d.name, expires: d.expires }, remember);
          lsSet(LS.editor + '_name', name); $('editorPassword').value = ''; done(true);
        }, function (e) { S.editor = null; $('editorError').textContent = e.status === 401 ? 'That password is not right.' : e.status === 429 ? e.message : 'Could not check the password: ' + e.message; });
      }
      function cancel() { done(false); }
      form.addEventListener('submit', submit); $('btnEditorCancel').addEventListener('click', cancel);
      dlg.showModal(); $('editorPassword').focus();
    });
  }
  function openPicker() {
    S.picked = S.events.map(function (e) { return Object.assign({}, e); });
    renderEvents(); renderPicked();
    if (S.list) return renderEventList();
    var cached = lsGet(LS.events, null);
    if (cached && Date.now() - cached.at < EVENTS_CACHE_MS) { S.list = cached.list; return renderEventList(); }
    $('eventList').innerHTML = '<li class="ig-muted">Loading events from Sporttech...</li>';
    fetch(base + '/api/events/?fetch_organizations=true').then(function (r) { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
      .then(function (j) { S.list = IR.readEventList(j); lsSet(LS.events, { at: Date.now(), list: S.list }); renderEventList(); },
        function (e) { $('eventList').innerHTML = '<li class="qa-warn">Could not load the event list: ' + esc(e.message) + '</li>'; });
  }
  // Host of a Sporttech event: 'Australia' (GA), a state, 'Other' (overseas), or '' for an Australian-named event whose
  // host isn't known (an old cached list).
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
  function evFinished(e, today) { return (e.end || e.begin || '') < today; }
  function evFilterOk(e, today) {
    var h = hostOf(e), f = S.evFilter;
    if (f.finished && !evFinished(e, today)) return false;
    if (f.year !== 'all' && (e.begin || '').slice(0, 4) < f.year) return false;
    if (f.types.length) { var ts = evTypes(e); if (!f.types.some(function (t) { return ts.indexOf(t) > -1; })) return false; }
    if (f.where === 'aus' && h === 'Other') return false;
    if (f.where === 'overseas' && h !== 'Other') return false;
    if (f.where === 'aus' && f.host !== 'all' && h !== f.host) return false;
    return true;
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
      return '<button type="button" class="at-chip' + (on ? ' on' : '') + '" data-type="' + t[0] + '" aria-pressed="' + on + '">' + t[1] + '</button>';
    }).join('');
  }
  function setEvFilter(k, v) { S.evFilter[k] = v; lsSet(LS.evFilter, S.evFilter); renderEvFilters(); renderEventList(); }
  function allEvents() { return (S.list || []).concat(S.books.filter(function (b) { return !(S.list || []).some(function (e) { return e.id === b.id; }); })); }
  function isPicked(id) { return S.picked.some(function (e) { return e.id === id; }); }
  function renderEventList() {
    if (!S.list) return;
    if ($('evYear').options.length < 2) renderEvFilters();   // years appear once the list has loaded
    var q = $('eventSearch').value.trim(), pasted = Q.parseEventId(q), today = new Date().toISOString().slice(0, 10), items;
    if (pasted) items = [allEvents().filter(function (e) { return e.id === pasted; })[0] || { id: pasted, name: 'Event ' + pasted, begin: '', hosts: [] }];
    else {
      var words = q.toLowerCase().split(/\s+/).filter(Boolean);
      var all = allEvents().filter(function (e) { return evFilterOk(e, today) && words.every(function (w) { return e.name.toLowerCase().indexOf(w) > -1; }); })
        .sort(function (a, b) { return b.begin.localeCompare(a.begin); });
      items = all.slice(0, EV_MAX);
    }
    $('eventListNote').textContent = pasted ? '' : all.length > items.length ? 'Showing the latest ' + items.length + ' of ' + all.length + ': search to narrow.' : all.length + ' event' + (all.length === 1 ? '' : 's');
    $('eventList').innerHTML = items.map(function (e) {
      var h = hostOf(e);
      return '<li><button type="button" class="ig-event' + (isPicked(e.id) ? ' qa-on' : '') + '" data-pick="' + esc(e.id) + '"><span class="ig-event-name"><span class="qa-tick">' + (isPicked(e.id) ? '&#10003;' : '') + '</span>' +
        esc(e.name) + '</span><span class="ig-event-meta">' + esc([dateText(e.begin), e.book ? 'Results book' : '', h === 'Other' ? 'Overseas' : h === 'Australia' ? 'Gymnastics Australia' : h].filter(Boolean).join(' · ')) + '</span></button></li>';
    }).join('') || '<li class="ig-muted">No events match.</li>';
  }
  function renderPicked() {
    $('selected').innerHTML = S.picked.slice().sort(function (a, b) { return (a.begin || '').localeCompare(b.begin || ''); }).map(function (e) {
      return '<span class="qa-chip">' + esc(e.name || e.id) + ' <small>' + esc(e.begin ? e.begin.slice(0, 4) : '') + '</small><button type="button" data-unpick="' + esc(e.id) + '" title="Remove" aria-label="Remove"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></span>';
    }).join('');
    $('pickedCount').textContent = S.picked.length + ' event' + (S.picked.length === 1 ? '' : 's');
    var same = S.picked.map(function (e) { return e.id; }).sort().join() === S.events.map(function (e) { return e.id; }).sort().join();
    $('btnSaveEvents').disabled = !S.picked.length || same;
  }
  function pick(id) {
    if (isPicked(id)) S.picked = S.picked.filter(function (e) { return e.id !== id; });
    else {
      var known = allEvents().filter(function (x) { return x.id === id; })[0], e = known || { id: id, name: 'Event ' + id, begin: '', hosts: [] };
      S.picked.push({ id: e.id, name: e.name, begin: e.begin, host: known ? hostOf(e) : '' });
    }
    renderPicked(); renderEventList();
  }
  function saveEvents() {
    signIn().then(function () {
      return post('/qualify/decisions', { op: 'athleteDefaults', by: S.editor.name || '', events: S.picked });
    }).then(function (d) {
      S.defaults = d.athleteDefaults; S.merges = d.merges || S.merges;
      S.events = S.defaults.events.slice();
      renderPicked(); renderEvents(); loadAll();
    }, function (e) { if (!e || !e.cancelled) alert('Could not save: ' + (e && e.message || e)); });
  }

  /* ---------- wiring ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    var params = new URLSearchParams(location.search);
    if (/^(TRP|DMT|TUM)$/.test(params.get('disc') || '')) S.disc = params.get('disc');
    if (/^(Q|F|QF)$/.test(params.get('phase') || '')) S.phase = params.get('phase');
    S.editor = window.JudgleSignIn.load(LS.editor);

    $('athleteSearch').addEventListener('input', function () { S.search = this.value.trim(); S.listOpen = true; renderList(); });
    $('athleteSearch').addEventListener('focus', function () { S.listOpen = true; renderList(); });
    $('athleteSearch').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { var b = $('athleteList').querySelector('[data-key]'); if (b) b.click(); }
      if (e.key === 'Escape' && S.person) { S.listOpen = false; renderList(); this.blur(); }
    });
    $('clubFilter').addEventListener('change', function () { S.club = this.value; S.listOpen = true; renderList(); });
    $('showDupes').addEventListener('change', function () { S.dupes = this.checked; S.listOpen = true; renderList(); });
    $('showOverseas').addEventListener('change', function () { S.overseas = this.checked; S.listOpen = true; clubOptions(); renderList(); });
    $('athleteList').addEventListener('click', function (e) {
      var f = e.target.closest('[data-fav]');
      if (f) {
        var q = personByKey(f.getAttribute('data-fav'));
        if (q) { toggleFav(q); renderList(); var nb = $('athleteList').querySelector('[data-fav="' + CSS.escape(q.key) + '"]'); if (nb) nb.focus(); }
        return;
      }
      var b = e.target.closest('[data-key]'); if (!b) return;
      var p = S.result.people.filter(function (x) { return x.key === b.getAttribute('data-key'); })[0];
      if (p) choose(p);
    });
    $('btnCloseAthlete').addEventListener('click', closeAthlete);
    $('btnSelList').addEventListener('click', function () {
      S.selList = !S.selList;
      if (S.selList && S.person) closeAthlete(); else { S.listOpen = true; renderList(); }
    });
    // Folds keep their open / closed state when the lists or the card are redrawn.
    ['selListCard', 'selCard'].forEach(function (id) {
      $(id).addEventListener('toggle', function (e) { var k = e.target.getAttribute && e.target.getAttribute('data-fold'); if (k) S.selOpen[k] = e.target.open; }, true);
    });
    $('selListCard').addEventListener('click', function (e) {
      var b = e.target.closest('[data-sel-set],[data-sel-disc],[data-sel-gender],[data-sel-open]'); if (!b) return;
      if (b.hasAttribute('data-sel-set')) S.selSet = b.getAttribute('data-sel-set');
      else if (b.hasAttribute('data-sel-disc')) S.selDisc = b.getAttribute('data-sel-disc');
      else if (b.hasAttribute('data-sel-gender')) S.selGender = b.getAttribute('data-sel-gender');
      else { var q = personByKey(b.getAttribute('data-sel-open')); if (q) { S.disc = S.selDisc; S.vs = []; choose(q); } return; }
      renderSelList();
    });
    $('clubCard').addEventListener('click', function (e) {
      var b = e.target.closest('[data-club-disc],[data-club-sort],[data-club-open],#btnClubCompare'); if (!b) return;
      if (b.hasAttribute('data-club-disc')) { S.clubDisc = b.getAttribute('data-club-disc'); renderClub(); }
      else if (b.hasAttribute('data-club-sort')) {
        var col = b.getAttribute('data-club-sort');
        S.clubSort = { col: col, dir: S.clubSort.col === col ? -S.clubSort.dir : (col === 'name' ? 1 : -1) }; renderClub();
      } else if (b.hasAttribute('data-club-open')) { var q = personByKey(b.getAttribute('data-club-open')); if (q) { S.disc = S.clubDisc; S.vs = []; choose(q); } }
      else if (b.id === 'btnClubCompare' && S.clubPick.length > 1) {
        var main = personByKey(S.clubPick[0]); if (!main) return;
        S.disc = S.clubDisc; S.phase = 'QF'; S.vs = S.clubPick.slice(1, 6); choose(main); setUrl(); renderDash();
      }
    });
    $('clubCard').addEventListener('change', function (e) {
      var k = e.target.getAttribute('data-club-pick'); if (!k) return;
      if (e.target.checked) { if (S.clubPick.length >= 6) { e.target.checked = false; return; } S.clubPick.push(k); }
      else S.clubPick = S.clubPick.filter(function (x) { return x !== k; });
      renderClub();
    });
    $('btnCompare').addEventListener('click', openCompareAdd);
    $('compareSearch').addEventListener('input', renderCompareList);
    $('compareSearch').addEventListener('keydown', function (e) { if (e.key === 'Escape') { $('compareAdd').classList.add('hidden'); renderCompareBar(compareSet()); } });
    $('compareBar').addEventListener('click', function (e) {
      var b = e.target.closest('[data-cmp-add],[data-cmp-remove],[data-cmp-open],[data-cmp-focus],#btnCompareEnd'); if (!b) return;
      if (b.id === 'btnCompareEnd') { S.vs = []; S.cmpFocus = null; setUrl(); renderDash(); return; }
      if (b.hasAttribute('data-cmp-focus')) {
        var k = b.getAttribute('data-cmp-focus'); S.cmpFocus = S.cmpFocus === k ? null : k;
        renderCompareBar(S.cmp); var sv = $('chart').querySelector('svg'); if (sv) applyFocus(sv, S.cmp); return;
      }
      if (b.hasAttribute('data-cmp-add')) addCompare(b.getAttribute('data-cmp-add'));
      else if (b.hasAttribute('data-cmp-remove')) removeCompare(b.getAttribute('data-cmp-remove'));
      else { var q = personByKey(b.getAttribute('data-cmp-open')); if (q && q !== S.person) { S.vs = []; choose(q); } }
    });
    $('mergeSearch').addEventListener('input', renderMergeFound);
    $('rangeSeg').addEventListener('click', function (e) { var b = e.target.closest('[data-range]'); if (b) setRange('mode', b.getAttribute('data-range')); });
    $('rangeFrom').addEventListener('change', function () { setRange('from', this.value); });
    $('rangeTo').addEventListener('change', function () { setRange('to', this.value); });
    $('mergeCard').addEventListener('click', function (e) {
      var b = e.target.closest('[data-merge],[data-notsame],[data-unmerge]'); if (!b) return;
      if (b.hasAttribute('data-merge')) mergeWith(b.getAttribute('data-merge'));
      else if (b.hasAttribute('data-notsame')) notSameAs(b.getAttribute('data-notsame'));
      else decide({ op: 'unmerge', id: b.getAttribute('data-unmerge') });
    });
    $('discSeg').addEventListener('click', function (e) { var b = e.target.closest('[data-disc]'); if (b) { S.disc = b.getAttribute('data-disc'); renderDash(); } });
    $('phaseSeg').addEventListener('click', function (e) { var b = e.target.closest('[data-phase]'); if (b && !b.disabled) { S.phase = b.getAttribute('data-phase'); renderDash(); } });
    // A tile shows or hides its numbers on the chart (a ToF + HD tile both together).
    $('kpis').addEventListener('click', function (e) {
      var b = e.target.closest('[data-metric]'); if (!b) return;
      var ids = b.getAttribute('data-metric').split(','), on = !ids.some(isOn);
      ids.forEach(function (id) { S.show[id] = on; }); lsSet(LS.show, S.show); renderToggles(S.dash); drawChart(S.dash);
    });
    $('chartToggles').addEventListener('click', function (e) {
      var c = e.target.closest('[data-cmp-score]');
      if (c) { S.cmpScore = c.getAttribute('data-cmp-score'); renderToggles(S.dash); drawCompare(S.cmp); return; }
      var b = e.target.closest('[data-score]'); if (!b) return;
      S.show.scoreMode = b.getAttribute('data-score'); lsSet(LS.show, S.show); renderToggles(S.dash); drawChart(S.dash);
    });
    $('chartToggles').addEventListener('change', function (e) { var id = e.target.getAttribute('data-show'); if (id) toggle(id, e.target.checked); });
    $('skillToggles').addEventListener('click', function (e) { var b = e.target.closest('[data-track]'); if (b) { S.skTrack = +b.getAttribute('data-track'); renderSkills(); } });
    $('skillToggles').addEventListener('change', function (e) { var id = e.target.getAttribute('data-skill'); if (id) { S.show['sk:' + id] = e.target.checked; lsSet(LS.show, S.show); renderSkills(); } });
    var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (S.dash) redraw(); }, 150); });

    $('deviceNote').addEventListener('click', function (e) {
      if (e.target.id !== 'btnClearDevice') return;
      idbClear().then(function () { S.fromDevice = {}; renderEvents(); });
    });
    $('editorBox').addEventListener('click', function (e) {
      if (e.target.id === 'btnSignIn') signIn().then(openPicker, function () {});
      if (e.target.id === 'btnSignOut') { S.editor = null; window.JudgleSignIn.clear(LS.editor); renderEvents(); }
    });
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
    renderEvFilters();
    $('eventList').addEventListener('click', function (e) { var b = e.target.closest('[data-pick]'); if (b) pick(b.getAttribute('data-pick')); });
    $('selected').addEventListener('click', function (e) { var b = e.target.closest('[data-unpick]'); if (b) pick(b.getAttribute('data-unpick')); });
    $('btnSaveEvents').addEventListener('click', saveEvents);

    if (!base) { $('proxySetup').classList.remove('hidden'); status('No connection', 'err'); return; }
    if (!params.get('athlete') && lsGet(LS.last, '')) {
      var u = new URL(location.href); u.searchParams.set('athlete', lsGet(LS.last, '')); history.replaceState(null, '', u);
    }
    // A link with ?events= wins (e.g. to try events before saving them); otherwise the events editors chose.
    var ids = (params.get('events') || '').split(',').map(Q.parseEventId).filter(Boolean);
    Promise.all([loadDecisions(), loadBooks()]).then(function () {
      S.events = ids.length ? ids.map(function (id) { return { id: id, name: 'Event ' + id, begin: '', host: params.get('host') || null }; }) : (S.defaults ? S.defaults.events.slice() : []);
      renderEvents();
      if (S.editor && S.shared) openPicker();
      if (!S.events.length) {
        status('No events chosen', 'err');
        $('headSub').textContent = 'No events chosen yet';
        $('listNote').textContent = S.shared ? 'Editors: open Events loaded below and sign in to choose the events.' : 'Open the page with ?events=<id>,<id> to choose events.';
        return;
      }
      return loadAll().then(function () {
        // Names for events opened by link
        S.events.forEach(function (e) { var m = S.models[e.id]; if (m && m.Event) { if (/^Event /.test(e.name)) e.name = m.Event.Title; if (!e.begin) e.begin = String(m.Event.StartDate || '').slice(0, 10); } });
        renderEvents();
      });
    });
  });
})();
