/* ==========================================================================
   AGC QUALIFICATION (qualify.html)
   Loads several Sporttech events, matches athletes across them and lists who has met the
   Australian Gymnastics Championships qualifying standards (rules in js/qualify-rules.js).
   Uses the same Sporttech proxy as Results Integrity (tools/sporttech-proxy/README.md).
   ========================================================================== */
(function () {
  'use strict';
  var Q = window.QualifyRules, IR = window.IntegrityRules, SI = window.JudgleSignIn;

  var EVENTS_CACHE_MS = 12 * 60 * 60 * 1000;
  // Proxy address is shared with Results Integrity; this page keeps its own event list (it needs the hosts).
  var LS = { proxy: 'judgle_integrity_proxy', events: 'judgle_qualify_events_v1', picked: 'judgle_qualify_events', year: 'judgle_qualify_year', merges: 'judgle_qualify_merges', notSame: 'judgle_qualify_notsame',
    editor: 'judgle_qualify_editor', uploaded: 'judgle_qualify_uploaded' };

  var $ = function (id) { return document.getElementById(id); };
  var lsGet = JudgleStorage.getJSON, lsSet = JudgleStorage.setJSON;   // shared helpers (js/judgle-storage.js)
  var esc = JudgleUtils.escapeHtml;   // shared (js/judgle-utils.js)

  var base = JudgleSporttech.proxyBase();   // shared proxy address (js/judgle-sporttech.js)

  var S = {
    events: null,            // Sporttech event list
    picked: [],              // [{ id, name, begin }]
    models: {},              // event id -> Sporttech model (this visit only)
    result: null, disc: 'all', status: 'all', div: 'all', text: '', busy: false,
    view: 'athlete', host: 'all', club: 'all', event: 'all', showCant: false, last: null,
    open: {}, expandAll: false,              // which athlete cards / disciplines are open (kept across filter changes)  // last: { models, meta } of the last check
    merging: false, sel: [], merges: [],     // merges: [{ key, others: [keys], label, otherLabels }]
    notSame: [],                             // [{ id, a, b, labelA, labelB }] pairs marked as different athletes
    shared: false, log: [], editor: null,    // shared: merges and pairs come from the proxy's storage (everyone sees them)
    sources: {}                              // event id -> 'saved' / 'live' / 'full' (where its results came from)
  };

  /* ---------- event picker ---------- */
  function loadEvents() {
    var cached = lsGet(LS.events, null);
    if (cached && Date.now() - cached.at < EVENTS_CACHE_MS) { S.events = cached.list; renderEvents(); return Promise.resolve(); }
    if (S.eventsLoading) return S.eventsLoading;
    $('eventListNote').textContent = 'Loading events from Sporttech...';
    return S.eventsLoading = fetch(base + '/api/events/?fetch_organizations=true').then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (j) {
      S.events = IR.readEventList(j);
      lsSet(LS.events, { at: Date.now(), list: S.events });
      renderEvents();
    }).catch(function (e) {
      S.eventsLoading = null;
      $('eventListNote').textContent = 'Could not load the event list (' + e.message + '). You can still paste an event link or ID.';
    });
  }

  function isPicked(id) { return S.picked.some(function (e) { return e.id === id; }); }

  function renderEvents() {
    var q = $('eventSearch').value.trim(), items = [], note;
    var pasted = Q.parseEventId(q), evs = S.events || [];
    if (pasted) {
      items = [evs.filter(function (e) { return e.id === pasted; })[0] || { id: pasted, name: 'Event ' + pasted, begin: '', end: '' }];
      note = 'Event from your link:';
    } else {
      // Default: Australian events from National Clubs the year before the AGC, up to today.
      var all = $('showAll').checked, today = new Date().toISOString().slice(0, 10);
      var from = Q.qualifyingFrom(evs, +$('agcYear').value || 2027);
      // Searching also finds earlier Australian events (e.g. last year's AGC, to use for athlete details).
      var pool = all ? evs : evs.filter(function (e) { return Q.isAustralianEvent(e) && (q || e.begin >= from.date) && e.begin <= today; });
      if (q) {
        var words = q.toLowerCase().split(/\s+/);
        pool = pool.filter(function (e) { var nm = e.name.toLowerCase(); return words.every(function (w) { return nm.indexOf(w) > -1; }); });
      }
      items = pool.sort(function (a, b) { return b.begin.localeCompare(a.begin); }).slice(0, all ? 60 : 200);
      var scope = all ? 'All trampoline events' : q ? 'Australian events (searching includes earlier ones, added as details only)' : 'Australian events from ' + (from.name || '1 July ' + from.date.slice(0, 4)) + ' (' + from.date + ') to today';
      note = items.length ? scope + '. Tap to add or remove:' : (q ? 'No events match.' : 'No events found.') + ' ' + scope + '.';
    }
    if (S.events || pasted) $('eventListNote').textContent = note;
    $('eventList').innerHTML = items.map(function (e) {
      var on = isPicked(e.id), dates = e.begin ? (e.begin === e.end || !e.end ? e.begin : e.begin + ' to ' + e.end) : '';
      return '<li><button type="button" class="ig-event' + (on ? ' qa-on' : '') + '" data-id="' + esc(e.id) + '" data-name="' + esc(e.name) +
        '" data-begin="' + esc(e.begin) + '" aria-pressed="' + on + '">' +
        '<span class="ig-event-name"><span class="qa-tick">' + (on ? '&#10003;' : '+') + '</span> ' + esc(e.name) + '</span>' +
        '<span class="ig-event-meta">' + esc([Q.australianHost(e), dates].filter(Boolean).join(' · ')) + '</span></button></li>';
    }).join('');
  }

  // Start of the qualifying period: events before it can only be used for details (year of birth, gender).
  function scoresFrom() { return Q.qualifyingFrom(S.events || [], +$('agcYear').value || 2027); }
  function isEarly(e) { return !!(e.begin && e.begin < scoresFrom().date); }
  function renderPicked() {
    setTimeout(renderDefault, 0);
    $('selected').innerHTML = S.picked.length ? S.picked.slice().sort(function (a, b) { return (a.begin || '').localeCompare(b.begin || ''); }).map(function (e) {
      var st = S.models[e.id] ? ' qa-loaded' : '';
      if (isEarly(e)) e.details = true;
      var early = isEarly(e), from = scoresFrom();
      return '<span class="qa-chip' + st + (e.details ? ' qa-details' : '') + '">' + esc(e.name) + (e.begin ? ' <small>' + esc(e.begin.slice(0, 4)) + '</small>' : '') +
        '<button type="button" class="qa-mode" data-details="' + esc(e.id) + '" aria-pressed="' + !!e.details + '"' + (early ? ' disabled' : '') + ' title="' +
          (early ? 'Before ' + (from.name || 'the qualifying period') + ': can only be used for year of birth and gender.'
            : e.details ? 'Details only: year of birth and gender, no scores. Tap to count its scores.' : 'Scores count. Tap to use for year of birth and gender only.') + '">' +
          (e.details ? 'Details only' : 'Scores') + '</button>' +
        '<button type="button" data-remove="' + esc(e.id) + '" title="Remove" aria-label="Remove ' + esc(e.name) + '"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button></span>';
    }).join('') : '<span class="ig-muted">No events chosen yet. Start with National Clubs Carnival, then add the state qualifying events.</span>';
    $('btnRun').disabled = !S.picked.length || S.busy;
    lsSet(LS.picked, S.picked);
    var url = new URL(location.href);
    if (S.picked.length) url.searchParams.set('events', S.picked.map(function (e) { return e.id; }).join(','));
    else url.searchParams.delete('events');
    var det = S.picked.filter(function (e) { return e.details; }).map(function (e) { return e.id; });
    if (det.length) url.searchParams.set('details', det.join(',')); else url.searchParams.delete('details');
    url.searchParams.set('year', $('agcYear').value);
    history.replaceState(null, '', url);
  }

  function togglePick(id, name, begin) {
    if (isPicked(id)) S.picked = S.picked.filter(function (e) { return e.id !== id; });
    else {
      // Events before the qualifying period (e.g. last year's AGC) start as details only.
      var from = Q.qualifyingFrom(S.events || [], +$('agcYear').value || 2027);
      S.picked.push({ id: id, name: name, begin: begin, details: !!(begin && begin < from.date) });
    }
    renderPicked(); renderEvents();
  }
  function toggleDetails(id) {
    S.picked.forEach(function (e) { if (e.id === id && !isEarly(e)) e.details = !e.details; });
    renderPicked();
  }

  /* ---------- loading ---------- */
  function status(text, cls) { $('statusText').textContent = text; $('liveDot').className = 'ig-dot' + (cls ? ' ' + cls : ''); }

  // Cut-down copy from the proxy first (kept there once an event is finished); the whole event from Sporttech if
  // the proxy has no shared storage.
  function loadModel(e) {
    if (S.models[e.id]) return Promise.resolve(S.models[e.id]);
    function whole() {
      S.sources[e.id] = 'full';
      return fetch(base + '/events/' + e.id + '/ovs/api/event?' + Q.QUERY).then(function (r) {
        if (r.status === 404) throw new Error(e.name + ': not found on Sporttech');
        if (!r.ok) throw new Error(e.name + ': Sporttech replied ' + r.status);
        return r.json();
      });
    }
    return fetch(base + '/qualify/event/' + e.id).then(function (r) {
      if (!r.ok) return whole();
      var src = r.headers.get('X-Qualify-Source') || 'live';
      S.sources[e.id] = /saved/.test(src) ? 'saved' : 'live';
      return r.json();
    }, whole).then(function (m) {
      S.models[e.id] = m;
      var t = m.Event && m.Event.Title;
      if (t && /^Event [0-9a-f-]{36}$/.test(e.name)) e.name = t;
      if (!e.begin && m.Event && m.Event.StartDate) e.begin = m.Event.StartDate.slice(0, 10);
      return m;
    });
  }

  function run() {
    if (S.busy || !S.picked.length) return;
    S.busy = true; $('btnRun').disabled = true;
    var list = S.picked.slice(), done = 0, failed = [];
    status('Loading 0 of ' + list.length + ' events...', 'wait');
    // The event list gives each event's host; results still load if it can't be fetched.
    var hostsReady = Promise.all([S.events ? null : loadEvents().catch(function () {}), loadDecisions()]);
    // One at a time: whole events are large and the proxy is shared.
    list.reduce(function (p, e) {
      return p.then(function () {
        return loadModel(e).catch(function (err) { failed.push(err.message); }).then(function () {
          done++; status('Loading ' + done + ' of ' + list.length + ' events...', 'wait'); renderPicked();
        });
      });
    }, hostsReady).then(function () {
      var ok = list.filter(function (e) { return S.models[e.id]; });
      var models = ok.map(function (e) { return S.models[e.id]; });
      var year = +$('agcYear').value || 2027;
      lsSet(LS.year, year);
      S.last = { models: models, meta: ok.map(function (e) { return { id: e.id, host: hostOf(e.id), details: !!e.details }; }), year: year };
      analyse();
      S.busy = false; renderPicked();
      status(models.length + ' event' + (models.length === 1 ? '' : 's') + ' loaded' + (failed.length ? ' · ' + failed.length + ' failed' : ''), failed.length ? 'err' : 'ok');
      if (failed.length) alertNote(failed.join('; '));
      $('headSub').textContent = 'AGC ' + year + ' · ' + models.length + ' event' + (models.length === 1 ? '' : 's');
      $('results').classList.remove('hidden');
      $('picker').classList.add('hidden');
      render();
    });
  }
  function hostOf(id) {
    var e = (S.events || []).filter(function (x) { return x.id === id; })[0];
    return e ? Q.australianHost(e) || 'Other' : null;
  }
  function analyse() {
    if (!S.last) return;   // nothing checked yet (e.g. default events saved from the picker)
    S.result = Q.analyse(S.last.models, { agcYear: S.last.year, meta: S.last.meta, merges: S.merges, scoresFrom: Q.qualifyingFrom(S.events || [], S.last.year).date,
      notSame: S.notSame.map(function (n) { return [n.a, n.b]; }) });
    var hosts = {};
    S.result.people.forEach(function (p) { p.hosts.forEach(function (h) { hosts[h] = 1; }); });
    var list = Object.keys(hosts).sort(function (a, b) { return (a === 'Other') - (b === 'Other') || (a === 'Australia') - (b === 'Australia') || a.localeCompare(b); });
    if (S.host !== 'all' && !hosts[S.host]) S.host = 'all';
    $('hostFilter').innerHTML = '<option value="all">All hosts</option>' + list.map(function (h) {
      return '<option value="' + esc(h) + '"' + (h === S.host ? ' selected' : '') + '>' + esc(h === 'Australia' ? 'Gymnastics Australia' : h) + '</option>';
    }).join('');
    $('hostFilter').classList.toggle('hidden', !list.length);
    // Clubs: every club an athlete represented, latest spelling, with the number of athletes.
    var clubs = {};
    S.result.people.forEach(function (p) {
      p.clubs.forEach(function (c) { var k = Q.normClub(c); if (!clubs[k]) clubs[k] = { name: c, n: 0 }; clubs[k].n++; });
    });
    var ck = Object.keys(clubs).sort(function (a, b) { return clubs[a].name.localeCompare(clubs[b].name, 'en', { sensitivity: 'base' }); });
    if (S.club !== 'all' && !clubs[S.club]) S.club = 'all';
    $('clubFilter').innerHTML = '<option value="all">All clubs</option>' + ck.map(function (k) {
      return '<option value="' + esc(k) + '"' + (k === S.club ? ' selected' : '') + '>' + esc(clubs[k].name) + ' (' + clubs[k].n + ')</option>';
    }).join('');
    // Events that count for scores, newest first.
    var evs = S.result.events.filter(function (e) { return !e.details && e.id; }).slice().reverse();
    if (S.event !== 'all' && !evs.some(function (e) { return e.id === S.event; })) S.event = 'all';
    $('eventFilter').innerHTML = '<option value="all">All events</option>' + evs.map(function (e) {
      return '<option value="' + esc(e.id) + '"' + (e.id === S.event ? ' selected' : '') + '>' + esc(e.title) + '</option>';
    }).join('');
    $('eventFilter').classList.toggle('hidden', evs.length < 2);
  }
  function alertNote(t) { $('eventListNote').textContent = 'Some events could not be loaded: ' + t; }

  /* ---------- rendering ---------- */
  function scoreText(disc, c) {
    var s = Q.score(c.score) + ' / DD ' + Q.tenths(c.dd);
    if (disc === 'TRP' && c.tof) s += ' (mark ' + Q.score(c.mark) + ' less ToF ' + Q.score(c.tof) + ')';
    if (c.parts && c.parts.length === 2) s += ' (' + c.parts.map(function (p) { return Q.score(p.mark); }).join(' + ') + ')';
    return s;
  }

  // Records flagged as possibly the same athlete as another.
  function mergeCandidate(p) { return p.flags.some(function (f) { return f.code === 'same-name' || f.code === 'near-name'; }); }
  // Person-level filters (also used while merging).
  function personPasses(p) {
    var t = S.text.toLowerCase();
    if (S.host !== 'all' && p.hosts.indexOf(S.host) < 0) return false;
    if (S.club !== 'all' && !p.clubs.some(function (c) { return Q.normClub(c) === S.club; })) return false;
    if (t && (p.name + ' ' + p.clubs.join(' ')).toLowerCase().indexOf(t) < 0) return false;
    return true;
  }
  // ignoreStatus: every filter except Qualified + check / To check / Everyone (for the counts at the top).
  function filtered(ignoreStatus) {
    var res = S.result;
    return res.rows.filter(function (r) {
      if (S.disc !== 'all' && r.disc !== S.disc) return false;
      if (!personPasses(r.person)) return false;
      if (S.merging && !ignoreStatus) return S.mergeAll || S.text || mergeCandidate(r.person);
      if (S.event !== 'all' && !r.records.some(function (x) { return x.event.id === S.event; })) return false;
      // Can't qualify from what they entered (e.g. Level 4): hidden unless asked for (always shown while merging).
      if (!r.possible && !S.showCant && !S.merging) return false;
      if (!ignoreStatus && S.status === 'in' && r.status === 'none') return false;
      if (!ignoreStatus && S.status === 'check' && r.status !== 'check') return false;
      if (S.div !== 'all') {
        if (S.div === 'none') { if (r.entry) return false; }
        else if (r.options ? !r.options.some(function (o) { return o.div && o.div.id === S.div; }) : !r.entry || r.entry.div.id !== S.div) return false;
      }
      return true;
    });
  }
  // Rows in display order: by athlete (surname, then discipline) or by division (status order from the rules).
  // By club: the athlete's latest club, or the chosen club when filtering by one they have left.
  function clubOf(p) {
    if (S.club !== 'all') { var c = p.clubs.filter(function (x) { return Q.normClub(x) === S.club; })[0]; if (c) return c; }
    return p.clubs[0] || 'No club';
  }
  // By state: the host of most of the athlete's events, not counting Gymnastics Australia's (national events
  // everyone goes to). A tie goes to the host of their latest event. Only GA events: "National events only".
  var STATE_ORDER = ['ACT', 'NSW', 'NT', 'QLD', 'SA', 'TAS', 'VIC', 'WA'];
  var NATIONAL_ONLY = 'National events only', NO_STATE = 'No host known';
  function stateOf(p) {
    if (p.state) return p.state;                     // from a details-only event (Australian Championships)
    if (p._state) return p._state;
    var n = {}, last = {}, seen = {}, any = false;
    p.records.forEach(function (r) {
      var h = r.event.host; if (!h) return;
      any = true;
      if (h === 'Australia' || h === 'Other' || seen[r.event.id]) return;
      seen[r.event.id] = 1; n[h] = (n[h] || 0) + 1;
      if (!last[h] || (r.event.date || '') > last[h]) last[h] = r.event.date || '';
    });
    var best = Object.keys(n).sort(function (a, b) { return n[b] - n[a] || last[b].localeCompare(last[a]) || a.localeCompare(b); })[0];
    return (p._state = best || (any ? NATIONAL_ONLY : NO_STATE));
  }
  function stateRank(s) { var i = STATE_ORDER.indexOf(s); return i > -1 ? i : s === NATIONAL_ONLY ? 90 : 99; }
  // An athlete's best result across disciplines: Senior first ... Youth U13, National 7 ... National 5,
  // then To check, then Not qualified.
  function bestRanks() {
    var best = {};
    S.result.rows.forEach(function (r) {
      var k = r.entry ? r.entry.div.order + (r.status === 'check' ? 50 : 0) : r.status === 'check' ? 200 : 300;
      if (!(best[r.person.key] <= k)) best[r.person.key] = k;
    });
    return best;
  }
  // By division: qualified rows under their division (Senior ... National 5), then To check, then Not qualified.
  function divGroup(r) {
    if (r.status === 'qualified' && r.entry) return { key: r.entry.div.id, name: r.entry.div.name, rank: r.entry.div.order };
    return r.status === 'check' ? { key: 'check', name: 'To check', rank: 50 } : { key: 'none', name: 'Not qualified', rank: 60 };
  }
  function groupOf(p) { return S.merging ? '' : S.view === 'club' ? clubOf(p) : S.view === 'state' ? stateOf(p) : ''; }
  function ordered() {
    var rows = filtered();
    var pos = {}; S.result.people.forEach(function (p, i) { pos[p.key] = i; });
    // By division: one group per division reached (an athlete can be in more than one: one per discipline).
    if (S.view === 'status' && !S.merging) return rows.slice().sort(function (a, b) {
      return divGroup(a).rank - divGroup(b).rank || pos[a.person.key] - pos[b.person.key] || Q.DISC_ORDER.indexOf(a.disc) - Q.DISC_ORDER.indexOf(b.disc);
    });
    var byClub = S.view === 'club' && !S.merging, byState = S.view === 'state' && !S.merging, rank = {};
    if (byState) { S.result.people.forEach(function (p) { delete p._state; }); rank = bestRanks(); }
    return rows.slice().sort(function (a, b) {
      return (byClub ? clubOf(a.person).localeCompare(clubOf(b.person), 'en', { sensitivity: 'base' }) : 0) ||
        (byState ? stateRank(stateOf(a.person)) - stateRank(stateOf(b.person)) || stateOf(a.person).localeCompare(stateOf(b.person)) ||
          rank[a.person.key] - rank[b.person.key] : 0) ||
        pos[a.person.key] - pos[b.person.key] || Q.DISC_ORDER.indexOf(a.disc) - Q.DISC_ORDER.indexOf(b.disc);
    });
  }
  function personMeta(p) {
    return [p.clubs.join(' / '), p.state ? p.state + ' (from ' + p.stateFrom + ')' : '', 'Age ' + p.ageText + ' in ' + S.result.agcYear + (p.yob ? ' (born ' + p.yob + ')' : ''),
      p.gender === 'F' ? 'Women' : p.gender === 'M' ? 'Men' : 'Gender unknown'].filter(Boolean).join(' · ');
  }
  function personLabel(p) { return p.name + ' (' + [p.yob ? 'born ' + p.yob : 'no YOB', p.clubs.join(' / '), p.hosts.join('/')].filter(Boolean).join(', ') + ')'; }
  function sev(r) { return r.status === 'qualified' ? 'ok' : r.status === 'check' ? 'medium' : 'none'; }
  // The division to show: one name, or "Junior U17 or Youth U15" when it depends on an unknown age.
  function entryName(r) {
    if (r.options) return r.options.map(function (o) { return o.div ? o.div.name : 'not qualified'; }).join(' or ');
    return r.entry ? r.entry.div.name : '';
  }
  function entryClass(r) {
    if (r.options) return 'qa-check';
    return r.entry ? 'qa-' + r.entry.div.stream : r.status === 'check' ? 'qa-check' : '';
  }
  function pillHtml(r) {
    var e = r.entry;
    return e || r.options ? '<span class="qa-pill ' + entryClass(r) + '">' + esc(entryName(r)) + '</span>'
      : r.status === 'check' ? '<span class="qa-pill qa-check">To check</span>' : '<span class="qa-pill">Not qualified</span>';
  }
  function chipsHtml(r) {
    var c = r.met.map(function (m) {
      var why = m.elig === 'yes' ? 'Age eligible' : m.elig === 'no' ? 'Standard met, but not age eligible' : 'Standard met, age eligibility unknown';
      return '<span class="qa-met qa-' + m.elig + (r.entry && m === r.entry ? ' qa-entry' : '') + '" title="' + esc(why) + '">' + esc(m.div.name) + '</span>';
    }).join('');
    return c ? '<div class="qa-chips">' + c + '</div>' : '';
  }
  function fromHtml(r) {
    var e = r.entry;
    return (e ? '<div class="ig-issue-nums">' + esc(e.record.event.title) + ' · ' + esc(e.record.comp.title) + ' · ' + esc(e.cand.label) + ': ' + esc(scoreText(r.disc, e.cand)) + '</div>' : '') + hereHtml(r);
  }
  // With an event chosen: the highest division the athlete met at that event (age allowing), or null.
  function metHere(r) {
    if (S.event === 'all') return undefined;
    var best = null, p = r.person;
    r.records.forEach(function (rec) {
      if (rec.event.id !== S.event) return;
      Q.DIVISIONS.forEach(function (d) {
        if (best && best.div.order <= d.order) return;
        if (!Q.canQualify(d, rec.source) || Q.eligibility(p.age, d) === 'no') return;
        rec.candidates.forEach(function (c) {
          if (Q.meets(r.disc, d.id, c, p.gender).met && (!best || d.order < best.div.order)) best = { div: d, cand: c, rec: rec };
        });
      });
    });
    return best;
  }
  function hereHtml(r) {
    var h = metHere(r); if (h === undefined) return '';
    var title = r.records.filter(function (x) { return x.event.id === S.event; })[0].event.title;
    return '<div class="qa-here' + (h ? ' qa-here-yes' : '') + '">' + (h ? '&#9733; At ' + esc(title) + ': ' + esc(h.div.name) + ' (' + esc(Q.score(h.cand.score)) + ' / DD ' + esc(Q.tenths(h.cand.dd)) + ')'
      : 'At ' + esc(title) + ': no standard met') + '</div>';
  }
  // Notes that are information, not something to check (no warning mark, don't make an athlete "To check").
  var INFO = { swapped: 1, 'gender-confirm': 1, details: 1, 'gender-majority': 1 };
  var GENDER_MARK = '<span class="qa-gmark" title="Gender not known: confirm it" aria-label="Confirm gender">&#9893;</span>';
  function confirmGender(rows) { return rows.some(function (r) { return r.discFlags.some(function (f) { return f.code === 'gender-confirm'; }); }); }
  // p: the athlete the flags belong to (adds "Not the same person" to same / similar name flags).
  function flagsHtml(fs, p) {
    return fs.map(function (f) {
      var btn = p && f.other ? ' <button type="button" class="qa-notsame" data-notsame="' + esc(p.key) + '" data-other="' + esc(f.other) + '">Not the same person</button>' : '';
      return '<div class="qa-flag' + (INFO[f.code] ? ' qa-info' : '') + (f.code === 'gender-confirm' ? ' qa-gender' : '') + '">' + esc(f.text) + btn + '</div>';
    }).join('');
  }

  // One athlete with a line per discipline.
  function personHtml(p, rows) {
    var sel = S.sel.indexOf(p.key) > -1;
    var merged = p.mergedFrom ? '<div class="qa-merged">Merged with ' + esc(p.mergedFrom.map(function (m) { return m.name + (m.yob ? ' (born ' + m.yob + ')' : '') + (m.clubs.length ? ', ' + m.clubs.join(' / ') : ''); }).join('; ')) + '</div>' : '';
    // Condensed line (name, club, age, a badge per discipline); tap for the card; tap a discipline for its routines.
    var open = S.merging || S.expandAll || S.open[p.key];
    var warn = p.flags.some(function (f) { return !INFO[f.code]; }) || rows.some(function (r) { return r.discFlags.some(function (f) { return !INFO[f.code]; }); });  // information notes don't count
    var badges = rows.map(function (r) {
      return '<span class="qa-badge ' + entryClass(r) + '"><b>' + r.disc + '</b> ' + esc(entryName(r) || (r.status === 'check' ? 'To check' : '-')) + (metHere(r) ? ' &#9733;' : '') + '</span>';
    }).join('');
    return '<div class="ig-issue qa-person' + (sel ? ' qa-sel' : '') + '" data-key="' + esc(p.key) + '">' +
      (S.merging ? '<input type="checkbox" class="qa-pick" data-sel="' + esc(p.key) + '"' + (sel ? ' checked' : '') + ' aria-label="Select ' + esc(p.name) + '">' : '') +
      '<details class="qa-card" data-open="' + esc(p.key) + '"' + (open ? ' open' : '') + '>' +
        '<summary class="qa-sum"><span class="qa-sum-name"><strong>' + esc(p.name) + '</strong>' + (warn ? ' <span class="qa-warn" title="Something to check">&#9888;</span>' : '') + (confirmGender(rows) ? ' ' + GENDER_MARK : '') +
          '<span class="qa-sum-meta">' + esc([p.clubs[0], 'Age ' + p.ageText].filter(Boolean).join(' · ')) + '</span></span>' +
          '<span class="qa-badges">' + badges + '</span></summary>' +
        '<div class="qa-card-body">' +
          '<div class="ig-issue-meta">' + esc(personMeta(p)) + (p.hosts.length ? ' · Events by ' + esc(p.hosts.join(', ')) : '') + '</div>' + merged + flagsHtml(p.flags, p) +
          rows.map(function (r) {
            var dk = p.key + '#' + r.disc;
            return '<details class="qa-disc sev-' + sev(r) + '" data-open="' + esc(dk) + '"' + (S.open[dk] ? ' open' : '') + '><summary><div class="qa-disc-top"><span class="ig-pill">' + r.disc + '</span>' + pillHtml(r) + '</div>' +
              chipsHtml(r) + fromHtml(r) + flagsHtml(r.discFlags) + '</summary>' + detailHtml(r) + '</details>';
          }).join('') +
        '</div></details></div>';
  }

  function detailHtml(r) {
    var lines = [];
    function link(text, url) { return url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(text) + '</a>' : esc(text); }
    r.records.forEach(function (rec) {
      var evCell = link(rec.event.title, Q.sporttechUrl(rec.event.id, null, r.disc)) + (rec.event.date ? '<br><span class="ig-muted">' + esc(rec.event.date) + (rec.event.host ? ' · ' + esc(rec.event.host) : '') + '</span>' : '');
      // Trampoline finals link to their own round.
      var compFor = function (stageId) { return link(rec.comp.title, Q.sporttechUrl(rec.event.id, stageId, r.disc)) + (rec.athlete.club ? '<br><span class="ig-muted">' + esc(rec.athlete.club) + '</span>' : ''); };
      var compCell = compFor(rec.comp.stageId);
      if (!rec.candidates.length) {
        // Why nothing can be used: the routine the rules look at wasn't scored (did not start, DSQ, or missing).
        var why = r.disc !== 'TRP' ? 'No scored passes' : rec.source.kind === 'intl' && rec.source.div === 'SEN' ? 'No scored routine' : 'No scored 2nd routine';
        lines.push('<tr><td>' + evCell + '</td><td>' + compCell + '</td><td>-</td><td class="ig-muted">' + why + ' (did not start, disqualified or not entered)</td><td>none</td></tr>');
      }
      rec.candidates.forEach(function (c) {
        var ok = Q.DIVISIONS.filter(function (d) { return Q.canQualify(d, rec.source) && Q.meets(r.disc, d.id, c, r.person.gender).met; })
          .map(function (d) { return d.name; }).join(', ');
        lines.push('<tr><td>' + evCell + '</td><td>' + (c.stageId != null ? compFor(c.stageId) : compCell) + '</td><td>' + esc(c.label) + '</td><td>' + esc(scoreText(r.disc, c)) + '</td><td>' + esc(ok || 'none') + '</td></tr>');
      });
    });
    return '<div class="ig-table-wrap qa-detail"><table><tr><th>Event</th><th>Competition</th><th>Routine</th><th>Score / DD</th><th>Standards met</th></tr>' +
      lines.join('') + '</table></div>';
  }

  // What's open on screen right now (read before redrawing, so nothing closes on a filter change).
  // Skipped when cards are forced open (merge mode, Expand all) or the open set was just reset.
  function keepOpen() {
    if (S.skipKeep || S.merging || S.expandAll) { S.skipKeep = false; return; }
    Array.prototype.forEach.call($('rows').querySelectorAll('details[data-open]'), function (d) {
      var k = d.getAttribute('data-open'); if (d.open) S.open[k] = 1; else delete S.open[k];
    });
  }
  function render() {
    var res = S.result; if (!res) return;
    keepOpen();
    // Counts follow the filters (discipline, division, host, club, name). The show buttons pick from these
    // counts, so they're left out. Results are counted per athlete per discipline.
    var counted = filtered(true), who = {};
    function c(s) { return counted.filter(function (r) { return r.status === s; }).length; }
    counted.forEach(function (r) { who[r.person.key] = 1; });
    $('countQualified').textContent = c('qualified');
    $('countCheck').textContent = c('check');
    $('countNone').textContent = c('none');
    $('countPeople').textContent = Object.keys(who).length;
    var cant = {}; res.rows.forEach(function (r) { if (!r.possible) cant[r.person.key + r.disc] = 1; });
    var nCant = Object.keys(cant).length;
    $('cantCount').textContent = nCant ? '(' + nCant + ')' : '';
    $('showCant').parentNode.classList.toggle('hidden', !nCant);
    var rows = ordered(), html = '';
    {
      var groups = [], cur = null, byDiv = S.view === 'status' && !S.merging;
      for (var i = 0; i < rows.length;) {
        var p = rows[i].person, mine = [], gk = byDiv ? divGroup(rows[i]).name : null;
        while (i < rows.length && rows[i].person === p && (!byDiv || divGroup(rows[i]).name === gk)) mine.push(rows[i++]);
        var club = byDiv ? gk : groupOf(p);
        if (!cur || cur.club !== club) groups.push(cur = { club: club, html: '', people: 0, qualified: 0 });
        cur.html += personHtml(p, mine); cur.people++;
        if (mine.some(function (r) { return r.status === 'qualified'; })) cur.qualified++;
      }
      // State / club groups: collapsible, closed until tapped (or Expand all); open ones stay open while filtering.
      html = groups.map(function (g) {
        if (!g.club) return g.html;
        var name = S.view === 'state' && g.club === 'Australia' ? 'Gymnastics Australia' : g.club;
        var key = 'group:' + S.view + ':' + g.club, open = S.expandAll || S.open[key];
        return '<details class="qa-group" data-open="' + esc(key) + '"' + (open ? ' open' : '') + '>' +
          '<summary class="qa-club-head"><strong>' + esc(name) + '</strong><span>' + (S.view === 'state'
          ? '<b class="qa-head-num">' + g.qualified + ' qualified</b> · ' + g.people + ' athlete' + (g.people === 1 ? '' : 's')
          : S.view === 'status' ? g.people + ' athlete' + (g.people === 1 ? '' : 's')
          : g.people + ' athlete' + (g.people === 1 ? '' : 's') + ' · <b class="qa-head-num">' + g.qualified + ' qualified</b>') + '</span></summary>' +
          g.html + '</details>';
      }).join('');
    }
    $('rows').innerHTML = rows.length ? html
      : '<p class="ig-empty">' + (res.rows.length ? 'Nobody matches these filters.' : 'No trampoline, double mini or tumbling results found in these events.') + '</p>';

    renderMergeBar(); renderMerges();
    var readable = res.coverage.filter(function (c) { return c.source; }).length;
    $('coverageSummary').textContent = res.events.length + ' events, ' + readable + ' of ' + res.coverage.length + ' competitions used';
    var srcText = { saved: 'Saved copy (finished event)', live: 'Live from Sporttech', full: 'Whole event from Sporttech' };
    $('coverageEvents').innerHTML = res.events.map(function (ev) {
      var src = S.sources[ev.id];
      return '<div class="qa-merge-item"><div><strong>' + esc(ev.title) + '</strong><br><span class="ig-muted">' +
        esc([ev.early ? 'Before the qualifying period: details only (year of birth, gender)' : ev.details ? 'Details only (year of birth, gender)' : '', ev.host, srcText[src]].filter(Boolean).join(' · ')) + '</span></div>' +
        (S.shared && src === 'saved' ? '<button type="button" class="ig-btn ig-ibtn" data-refresh="' + esc(ev.id) + '" title="Refresh copy: fetch the results again (e.g. after a late correction)" aria-label="Refresh copy"><i class="fa-solid fa-rotate" aria-hidden="true"></i></button>' : '') + '</div>';
    }).join('');
    $('coverage').innerHTML = '<tr><th>Event</th><th>Competition</th><th>Read as</th><th>Athletes</th></tr>' +
      res.coverage.slice().sort(function (a, b) { return (!a.source - !b.source) || a.event.localeCompare(b.event) || a.title.localeCompare(b.title); }).map(function (c) {
        var read = c.source ? [c.disc, c.source.label, c.gender === 'F' ? 'Women' : c.gender === 'M' ? 'Men' : 'No gender', c.note].filter(Boolean).join(' · ')
          : '<span class="ig-muted">' + esc(c.note) + '</span>';
        return '<tr class="' + (c.source ? '' : 'ig-dim') + '"><td>' + esc(c.event) + '</td><td>' + esc(c.title) + '</td><td>' + (c.source ? esc(read) : read) + '</td><td>' + c.athletes + '</td></tr>';
      }).join('');
  }

  function csv() {
    var res = S.result; if (!res) return;
    var head = ['Name', 'Club', 'Hosts', 'Year of birth', 'Age in ' + res.agcYear, 'Gender', 'Discipline', 'Status', 'AGC division', 'From event', 'From competition',
      'Routine', 'Score', 'DD', 'All standards met', 'Flags'];
    var evName = S.event !== 'all' && (res.events.filter(function (e) { return e.id === S.event; })[0] || {}).title;
    if (evName) head.push('Met at ' + evName);
    var lines = [head].concat(ordered().map(function (r) {
      var p = r.person, e = r.entry;
      return [p.name, p.clubs.join(' / '), p.hosts.join(' / '), p.yob || '', p.ageText, p.gender || '', r.disc, r.status, entryName(r),
        e ? e.record.event.title : '', e ? e.record.comp.title : '', e ? e.cand.label : '', e ? Q.score(e.cand.score) : '', e ? Q.tenths(e.cand.dd) : '',
        r.met.map(function (m) { return m.div.name + (m.elig === 'yes' ? '' : m.elig === 'no' ? ' (age)' : ' (age?)'); }).join('; '),
        r.flags.map(function (f) { return f.text; }).join(' ')].concat(evName ? [(metHere(r) || { div: { name: 'nothing' } }).div.name] : []);
    }));
    var text = lines.map(function (l) { return l.map(function (v) { v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv' }));
    a.download = 'agc-' + res.agcYear + '-qualification.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  /* ---------- manual merges ---------- */
  function setMerging(on) {
    if (on) keepOpen(); else S.skipKeep = true;   // cards are forced open while merging; afterwards go back to what was open before
    S.merging = on; S.sel = []; S.mergeAll = false; $('mergeAll').checked = false;
    document.body.classList.toggle('qa-merging', on);
    $('btnMerge').classList.toggle('on', on);
    $('mergeHint').classList.toggle('hidden', !on);
    render();
  }
  function renderMergeBar() {
    $('mergeBar').classList.toggle('hidden', !S.merging);
    if (!S.merging) return;
    var byKey = {}; S.result.people.forEach(function (p) { byKey[p.key] = p; });
    S.sel = S.sel.filter(function (k) { return byKey[k]; });
    var keep = $('mergeKey').value;
    $('mergeSelCount').textContent = S.sel.length + ' selected';
    var n = S.result.people.filter(mergeCandidate).length;
    $('mergeHintCount').textContent = n ? n + ' records share or nearly share a name with another athlete and are listed below.' : 'No records share a similar name. Search or tick Show all athletes to find others.';
    $('mergeKey').innerHTML = S.sel.map(function (k) { return '<option value="' + esc(k) + '"' + (k === keep ? ' selected' : '') + '>' + esc(personLabel(byKey[k])) + '</option>'; }).join('');
    $('mergeKey').disabled = S.sel.length < 2;
    $('btnDoMerge').disabled = S.sel.length < 2;
  }
  function doMerge() {
    if (S.sel.length < 2) return;
    var byKey = {}; S.result.people.forEach(function (p) { byKey[p.key] = p; });
    var key = $('mergeKey').value || S.sel[0], others = S.sel.filter(function (k) { return k !== key; });
    var item = { key: key, others: others, label: personLabel(byKey[key]), otherLabels: others.map(function (k) { return personLabel(byKey[k]); }) };
    // Stay in merge mode for the next pair.
    change({ op: 'merge', item: item }, function () { S.merges.push(Object.assign({ id: localId() }, item)); }).then(function () { S.sel = []; render(); });
  }
  function markNotSame(a, b) {
    var byKey = {}; S.result.people.forEach(function (p) { byKey[p.key] = p; });
    if (!byKey[a] || !byKey[b]) return;
    var item = { a: a, b: b, labelA: personLabel(byKey[a]), labelB: personLabel(byKey[b]) };
    change({ op: 'notsame', item: item }, function () { S.notSame.push(Object.assign({ id: localId() }, item)); });
  }

  /* ---------- shared storage (proxy) or this device ---------- */
  function localId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }
  function withIds(list) { return (list || []).map(function (x) { return x.id ? x : Object.assign({ id: localId() }, x); }); }
  function setDecisions(d) { S.merges = d.merges || []; S.notSame = d.notSame || []; S.log = d.log || []; S.defaults = d.defaults || null; renderDefault(); }
  // Default events (shared): what everyone sees when they open the page without a link of their own.
  function sameEvents(a, b) {
    function k(e) { return e.id + (e.details ? '*' : ''); }
    var x = a.map(k).sort().join(), y = b.map(k).sort().join();
    return x === y;
  }
  function renderDefault() {
    var box = $('defaultBox'); if (!box) return;
    box.classList.toggle('hidden', !S.shared);
    if (!S.shared) return;
    var d = S.defaults, isDefault = d && sameEvents(S.picked, d.events) && +$('agcYear').value === d.agcYear;
    $('defaultText').textContent = d ? (isDefault ? 'These are the default events for everyone' : 'Default for everyone: ' + d.events.length + ' event' + (d.events.length === 1 ? '' : 's') + ', AGC ' + d.agcYear) +
      ' (set' + (d.by ? ' by ' + d.by : '') + (d.at ? ', ' + when(d.at) : '') + ').' : 'No default events yet: people opening the page choose their own.';
    $('btnUseDefault').classList.toggle('hidden', !d || isDefault);
    $('btnSaveDefault').classList.toggle('hidden', !S.picked.length || !!isDefault);
  }
  function useDefault() {
    var d = S.defaults; if (!d) return;
    S.picked = d.events.map(function (e) { return { id: e.id, name: e.name || 'Event ' + e.id, begin: e.begin || '', details: !!e.details }; });
    $('agcYear').value = d.agcYear;
    renderPicked(); renderEvents();
  }
  // Reads the shared list; falls back to this device's list when the proxy has no storage.
  function loadDecisions() {
    return fetch(base + '/qualify/decisions', { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('no shared storage');
      return r.json();
    }).then(function (d) { S.shared = true; setDecisions(d); }, function () {
      S.shared = false; S.log = [];
      S.merges = withIds(lsGet(LS.merges, [])); S.notSame = withIds(lsGet(LS.notSame, []));
    });
  }
  // password: only when signing in; every other change carries the editor's sign-in (js/judgle-signin.js).
  function post(path, body, password) {
    var headers = { 'Content-Type': 'application/json' };
    if (password) headers['X-Editor-Password'] = password; else if (S.editor) headers['X-Editor-Session'] = S.editor.token;
    return fetch(base + path, { method: 'POST', headers: headers,
      body: JSON.stringify(body || {}) }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.status === 401) { S.editor = null; SI.clear(LS.editor); }
        if (!r.ok) { var e = new Error(j.error || 'The proxy replied ' + r.status); e.status = r.status; throw e; }
        return j;
      });
    });
  }
  // Makes one change: on the proxy (asks for the editor password first), or on this device.
  function change(body, local) {
    if (!S.shared) {
      local(); lsSet(LS.merges, S.merges); lsSet(LS.notSame, S.notSame);
      analyse(); render(); return Promise.resolve();
    }
    return signIn().then(function () {
      body.by = S.editor.name || '';
      return post('/qualify/decisions', body);
    }).then(function (d) { setDecisions(d); analyse(); render(); }, function (e) {
      if (e && e.cancelled) return;
      if (e && e.status === 401) return change(body, local);
      alert('Could not save the change: ' + (e && e.message || e));
    });
  }
  // Editor password and name for the change log, swapped for a sign-in: 12 hours, or 30 days with "Keep me signed in".
  function signIn() {
    if (S.editor) return Promise.resolve();
    return new Promise(function (resolve, reject) {
      var dlg = $('editorDialog'), form = $('editorForm');
      $('editorError').textContent = '';
      $('editorName').value = (lsGet(LS.editor + '_name', '') || ''); $('rememberMe').checked = false;
      function done(ok) {
        form.removeEventListener('submit', submit); $('btnEditorCancel').removeEventListener('click', cancel);
        dlg.close();
        if (ok) resolve(); else reject({ cancelled: true });
      }
      function submit(ev) {
        ev.preventDefault();
        var pw = $('editorPassword').value, name = $('editorName').value.trim().slice(0, 40), remember = $('rememberMe').checked;
        post('/qualify/editor', { name: name, remember: remember }, pw).then(function (d) {
          S.editor = SI.save(LS.editor, { token: d.token, name: d.name, expires: d.expires }, remember); lsSet(LS.editor + '_name', name);
          $('editorPassword').value = '';
          return uploadLocal();
        }).then(function () { done(true); renderMerges(); }, function (e) {
          S.editor = null;
          $('editorError').textContent = e.status === 401 ? 'That password is not right.' : e.status === 429 ? e.message : 'Could not check the password: ' + e.message;
        });
      }
      function cancel() { done(false); }
      form.addEventListener('submit', submit); $('btnEditorCancel').addEventListener('click', cancel);
      dlg.showModal(); $('editorPassword').focus();
    });
  }
  // The first time an editor signs in on a device, merges and pairs saved only on it are added to the shared list.
  function uploadLocal() {
    var m = lsGet(LS.merges, []), n = lsGet(LS.notSame, []);
    if (lsGet(LS.uploaded, false) || (!m.length && !n.length)) return Promise.resolve();
    return post('/qualify/decisions', { op: 'import', by: S.editor.name || '', merges: m, notSame: n }).then(function (d) {
      lsSet(LS.uploaded, true); setDecisions(d); analyse(); render();
    });
  }
  function signOut() { S.editor = null; SI.clear(LS.editor); renderMerges(); }
  // Shared with Squads and teams (js/selection.js): the same editor sign-in and saving.
  window.QualifyEditor = { signIn: signIn, post: post, name: function () { return S.editor && S.editor.name || ''; } };
  function when(iso) { var d = new Date(iso); return isNaN(d) ? '' : d.toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }); }
  function renderMerges() {
    $('mergeCountTotal').textContent = S.merges.length + S.notSame.length;
    $('sharedStatus').innerHTML = S.shared
      ? 'Shared with everyone using this page. ' + (S.editor ? 'Editing' + (S.editor.name ? ' as <strong>' + esc(S.editor.name) + '</strong>' : '') +
          ' · <button type="button" class="qa-link" id="btnSignOut">Sign out</button>' : 'View only · <button type="button" class="qa-link" id="btnSignIn">Editor sign-in</button>')
      : 'Kept on this device only: shared storage is not set up on the proxy.';
    $('logBox').classList.toggle('hidden', !S.shared);
    $('logCount').textContent = S.log.length;
    $('logList').innerHTML = S.log.slice(0, 100).map(function (l) {
      return '<li><span class="ig-muted">' + esc(when(l.at)) + (l.by ? ' · ' + esc(l.by) : '') + '</span><br>' + esc(l.text) + '</li>';
    }).join('') || '<li class="ig-muted">No changes yet.</li>';
    var applied = {};
    S.result.people.forEach(function (p) { (p.mergedFrom || []).forEach(function (m) { applied[p.key + '>' + m.key] = 1; }); });
    $('mergeList').innerHTML = S.merges.length ? S.merges.map(function (m, i) {
      var used = m.others.some(function (k) { return applied[m.key + '>' + k]; });
      return '<div class="qa-merge-item"><div><strong>' + esc(m.label) + '</strong><br><span class="ig-muted">with ' + esc(m.otherLabels.join('; ')) +
        (used ? '' : ' · not in these events') + (m.by ? ' · by ' + esc(m.by) : '') + '</span></div><button type="button" class="ig-btn ig-ibtn" data-unmerge="' + esc(m.id) + '" title="Undo" aria-label="Undo"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i></button></div>';
    }).join('') : '<p class="ig-muted">None yet. Tap Merge above the list to join records that belong to the same athlete.</p>';
    $('notSameList').innerHTML = S.notSame.length ? '<h3 class="qa-sub">Not the same person</h3>' + S.notSame.map(function (n, i) {
      return '<div class="qa-merge-item"><div><strong>' + esc(n.labelA) + '</strong><br><span class="ig-muted">and ' + esc(n.labelB) + (n.by ? ' · by ' + esc(n.by) : '') + '</span></div>' +
        '<button type="button" class="ig-btn ig-ibtn" data-samenot="' + esc(n.id) + '" title="Undo" aria-label="Undo"><i class="fa-solid fa-rotate-left" aria-hidden="true"></i></button></div>';
    }).join('') : '';
  }

  function standardsTable() {
    var discs = ['TRP', 'DMT', 'TUM'];
    return '<tr><th>Division</th><th>Ages</th>' + discs.map(function (d) { return '<th>' + Q.DISC_NAMES[d] + ' (men / women)</th>'; }).join('') + '</tr>' +
      Q.DIVISIONS.map(function (div) {
        var ages = div.ages[1] == null ? div.ages[0] + '+' : div.ages[0] + '-' + div.ages[1];
        return '<tr><td>' + div.name + (div.level ? ' <span class="ig-muted">(Level ' + div.level + '+)</span>' : '') + '</td><td>' + ages + '</td>' + discs.map(function (d) {
          var s = Q.STANDARDS[d][div.id], m = Q.score(s[0]).replace(/0+$/, '').replace(/\.$/, '.0') + ' / ' + Q.tenths(s[1]),
            w = Q.score(s[2]).replace(/0+$/, '').replace(/\.$/, '.0') + ' / ' + Q.tenths(s[3]);
          return '<td>' + (m === w ? m : m + '<br>' + w) + '</td>';
        }).join('') + '</tr>';
      }).join('');
  }

  function divOptions() {
    $('divFilter').innerHTML = '<option value="all">All divisions</option>' +
      Q.DIVISIONS.map(function (d) { return '<option value="' + d.id + '">' + d.name + '</option>'; }).join('') +
      '<option value="none">No division yet</option>';
  }

  /* ---------- wiring ---------- */
  document.addEventListener('DOMContentLoaded', function () {
    $('standardsTable').innerHTML = standardsTable();
    divOptions();
    var params = new URLSearchParams(location.search);
    var year = +params.get('year') || lsGet(LS.year, 0) || 2027;
    $('agcYear').value = year;
    var ids = (params.get('events') || '').split(',').map(Q.parseEventId).filter(Boolean);
    var detIds = (params.get('details') || '').split(',').map(Q.parseEventId).filter(Boolean);
    var saved = lsGet(LS.picked, []);
    var known = (lsGet(LS.events, { list: [] }).list || []);
    S.picked = ids.length ? ids.map(function (id) {
      var k = saved.concat(known).filter(function (e) { return e.id === id; })[0];
      return { id: id, name: k ? k.name : 'Event ' + id, begin: k ? k.begin : '', details: detIds.indexOf(id) > -1 };
    }) : saved;

    $('eventSearch').addEventListener('input', renderEvents);
    $('showAll').addEventListener('change', renderEvents);
    $('eventList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-id]'); if (b) togglePick(b.getAttribute('data-id'), b.getAttribute('data-name'), b.getAttribute('data-begin'));
    });
    $('selected').addEventListener('click', function (e) {
      var d = e.target.closest('[data-details]'); if (d) return toggleDetails(d.getAttribute('data-details'));
      var b = e.target.closest('[data-remove]'); if (b) togglePick(b.getAttribute('data-remove'));
    });
    $('agcYear').addEventListener('change', function () { renderPicked(); renderEvents(); });
    $('btnRun').addEventListener('click', run);
    $('btnEvents').addEventListener('click', function () {
      var show = $('picker').classList.contains('hidden');
      $('picker').classList.toggle('hidden', !show);
      if (show) { loadEvents(); $('eventSearch').focus(); }
    });
    document.querySelectorAll('[data-disc]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.disc = b.getAttribute('data-disc');
        document.querySelectorAll('[data-disc]').forEach(function (x) { x.classList.toggle('on', x === b); });
        render();
      });
    });
    document.querySelectorAll('[data-status]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.status = b.getAttribute('data-status');
        document.querySelectorAll('[data-status]').forEach(function (x) { x.classList.toggle('on', x === b); });
        render();
      });
    });
    $('divFilter').addEventListener('change', function () { S.div = this.value; if (S.div === 'none' && S.status === 'in') document.querySelector('[data-status="all"]').click(); else render(); });
    $('nameFilter').addEventListener('input', function () { S.text = this.value.trim(); render(); });
    $('btnCsv').addEventListener('click', csv);
    S.editor = SI.load(LS.editor);
    $('mergesCard').addEventListener('click', function (e) {
      if (e.target.id === 'btnSignIn') signIn().catch(function () {});
      if (e.target.id === 'btnSignOut') signOut();
    });
    $('coverageEvents').addEventListener('click', function (e) {
      var b = e.target.closest('[data-refresh]'); if (!b) return;
      var id = b.getAttribute('data-refresh');
      signIn().then(function () { return post('/qualify/event/' + id + '/refresh'); }).then(function () {
        delete S.models[id]; b.innerHTML = '<i class="fa-solid fa-check" aria-hidden="true"></i>'; b.title = 'Done: tap Check qualification'; b.setAttribute('aria-label', b.title); b.disabled = true;
      }, function (err) { if (!err || !err.cancelled) alert('Could not refresh: ' + (err && err.message || err)); });
    });
    document.querySelectorAll('[data-view]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.view = b.getAttribute('data-view');
        document.querySelectorAll('[data-view]').forEach(function (x) { x.classList.toggle('on', x === b); });
        render();
      });
    });
    $('hostFilter').addEventListener('change', function () { S.host = this.value; render(); });
    // Remember what's open so filtering doesn't close everything.
    $('rows').addEventListener('toggle', function (e) {
      var k = e.target.getAttribute && e.target.getAttribute('data-open'); if (!k) return;
      if (e.target.open) S.open[k] = 1; else delete S.open[k];
    }, true);
    $('btnExpand').addEventListener('click', function () {
      S.expandAll = !S.expandAll; if (!S.expandAll) { S.open = {}; S.skipKeep = true; }
      var lbl = S.expandAll ? 'Collapse all' : 'Expand all';
      this.innerHTML = '<i class="fa-solid ' + (S.expandAll ? 'fa-angles-up' : 'fa-angles-down') + '" aria-hidden="true"></i>';
      this.title = lbl; this.setAttribute('aria-label', lbl);
      render();
    });
    $('clubFilter').addEventListener('change', function () { S.club = this.value; render(); });
    $('eventFilter').addEventListener('change', function () { S.event = this.value; render(); });
    $('showCant').addEventListener('change', function () { S.showCant = this.checked; render(); });
    $('btnMerge').addEventListener('click', function () { setMerging(!S.merging); });
    $('mergeAll').addEventListener('change', function () { S.mergeAll = this.checked; render(); });
    $('btnCancelMerge').addEventListener('click', function () { setMerging(false); });
    $('btnDoMerge').addEventListener('click', doMerge);
    $('rows').addEventListener('change', function (e) {
      var k = e.target.getAttribute && e.target.getAttribute('data-sel'); if (!k) return;
      var i = S.sel.indexOf(k);
      if (e.target.checked && i < 0) S.sel.push(k); else if (!e.target.checked && i > -1) S.sel.splice(i, 1);
      e.target.closest('.qa-person').classList.toggle('qa-sel', e.target.checked);
      renderMergeBar();
    });
    $('rows').addEventListener('click', function (e) {
      var b = e.target.closest('[data-notsame]'); if (!b) return;
      e.preventDefault(); e.stopPropagation();
      markNotSame(b.getAttribute('data-notsame'), b.getAttribute('data-other'));
    });
    $('notSameList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-samenot]'); if (!b) return;
      var id = b.getAttribute('data-samenot');
      change({ op: 'unnotsame', id: id }, function () { S.notSame = S.notSame.filter(function (x) { return x.id !== id; }); });
    });
    $('mergeList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-unmerge]'); if (!b) return;
      var id = b.getAttribute('data-unmerge');
      change({ op: 'unmerge', id: id }, function () { S.merges = S.merges.filter(function (x) { return x.id !== id; }); });
    });
    $('btnSaveProxy').addEventListener('click', function () {
      var v = $('proxyInput').value.trim().replace(/\/+$/, '');
      if (!/^https?:\/\//.test(v)) { $('proxyInput').focus(); return; }
      lsSet(LS.proxy, v); location.reload();
    });

    $('btnUseDefault').addEventListener('click', function () { useDefault(); run(); });
    $('btnSaveDefault').addEventListener('click', function () {
      if (!S.picked.length) return;
      change({ op: 'defaults', agcYear: +$('agcYear').value || 2027, events: S.picked.map(function (e) { return { id: e.id, name: e.name, begin: e.begin, details: !!e.details }; }) }, function () {});
    });

    renderPicked();
    if (!base) { $('proxySetup').classList.remove('hidden'); $('picker').classList.add('hidden'); $('btnEvents').classList.add('hidden'); return; }
    loadEvents();
    // A link with events wins; otherwise the shared default events load and are checked straight away.
    loadDecisions().then(function () {
      if (ids.length) return run();
      if (S.shared && S.defaults && S.defaults.events.length) { useDefault(); run(); }
    });
  });
})();
