/* ==========================================================================
   RESULTS INTEGRITY DASHBOARD (integrity.html)
   Watches one Sporttech event and lists results that break the rules in js/integrity-rules.js.

   How it stays live: every few seconds it sends a HEAD request for the event. Sporttech returns an ETag
   that changes whenever any result changes. When it changes, the page downloads the stage (round) list
   (about 25 KB) and then only the rounds whose LastEdit_G moved (about 6 KB each), and re-runs every check.
   The whole event (about 0.9 MB gzipped) is downloaded on opening and every 10 minutes as a safety net.

   Sporttech sends no CORS headers, so requests go through a proxy (see tools/sporttech-proxy/README.md).
   ========================================================================== */
(function () {
  'use strict';
  var R = window.IntegrityRules;

  // Set this to the Cloudflare Worker address once it is deployed (tools/sporttech-proxy/README.md).
  var DEFAULT_PROXY = 'https://sporttech-proxy.jed-spear.workers.dev';
  var FULL_REFRESH_MS = 10 * 60 * 1000;
  var EVENTS_CACHE_MS = 12 * 60 * 60 * 1000;
  var LS = { proxy: 'judgle_integrity_proxy', ack: 'judgle_integrity_ack_', events: 'judgle_integrity_events_v2',
    poll: 'judgle_integrity_poll', info: 'judgle_integrity_showinfo' };

  var $ = function (id) { return document.getElementById(id); };
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }
  function clock(d) { return d ? d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '-'; }
  // Sporttech times carry the venue's offset ("2026-09-17T14:11:25+10:00"): show venue time as written.
  function venueTime(s) {
    if (!s || s.length < 16) return '';
    var months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    return (+s.slice(8, 10)) + ' ' + months[+s.slice(5, 7) - 1] + ' ' + s.slice(11, 16);
  }

  /* ---------- connection ---------- */
  function proxyBase() {
    var q = new URLSearchParams(location.search).get('proxy');
    if (q) lsSet(LS.proxy, q.replace(/\/+$/, ''));
    var saved = lsGet(LS.proxy, '');
    if (saved) return saved;
    // On a laptop (tools/dev-server.js) the local proxy comes first.
    if (/^(localhost|127\.0\.0\.1)$/.test(location.hostname)) return location.origin + '/sporttech';
    if (DEFAULT_PROXY) return DEFAULT_PROXY.replace(/\/+$/, '');
    return '';
  }
  var base = proxyBase();
  function eventApi(id) { return base + '/events/' + id + '/ovs/api'; }

  /* ---------- state ---------- */
  var S = {
    eventId: null, model: null, etag: null, lastFull: 0, lastCheck: null, lastChange: null,
    result: null, prevKeys: null, firstSeen: {}, resolved: [], ack: {}, filter: 'open',
    showInfo: !!lsGet(LS.info, false), pollSec: +lsGet(LS.poll, 20) || 20,
    timer: null, nextAt: 0, busy: false, error: null, events: null, auto: true, autoSetByUser: false
  };

  /* ---------- event picker ---------- */
  function showPicker(show) {
    $('picker').classList.toggle('hidden', !show);
    $('dash').classList.toggle('hidden', show || !S.eventId);
    if (show) { $('eventSearch').focus(); loadEvents(); }
  }

  function loadEvents() {
    if (S.events) return renderEvents();
    var cached = lsGet(LS.events, null);
    if (cached && Date.now() - cached.at < EVENTS_CACHE_MS) { S.events = cached.list; return renderEvents(); }
    $('eventListNote').textContent = 'Loading events from Sporttech...';
    fetch(base + '/api/events/?fetch_organizations=true').then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (j) {
      S.events = R.readEventList(j);
      lsSet(LS.events, { at: Date.now(), list: S.events });
      renderEvents();
    }).catch(function (e) {
      $('eventListNote').textContent = 'Could not load the event list (' + e.message + '). You can still paste an event link or ID.';
    });
  }

  function renderEvents() {
    var q = $('eventSearch').value.trim(), list = $('eventList'), items = [], note;
    var pasted = R.parseEventId(q);
    var today = new Date().toISOString().slice(0, 10);
    var soon = new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10);
    var recent = new Date(Date.now() - 3 * 864e5).toISOString().slice(0, 10);
    // Australian events only (by Sporttech host organisation), unless "other countries" is ticked.
    var others = $('showAll').checked, where = others ? 'Trampoline' : 'Australian';
    var evs = (S.events || []).filter(function (e) { return others || R.isAustralianEvent(e); });
    if (pasted) {
      evs = S.events || [];
      var hit = evs.filter(function (e) { return e.id === pasted; })[0];
      items = [hit || { id: pasted, name: 'Event ' + pasted, begin: '', end: '' }];
      note = 'Event from your link:';
    } else if (q) {
      var words = q.toLowerCase().split(/\s+/);
      items = evs.filter(function (e) { var n = e.name.toLowerCase(); return words.every(function (w) { return n.indexOf(w) > -1; }); })
        .sort(function (a, b) { return b.begin.localeCompare(a.begin); }).slice(0, 60);
      note = items.length ? items.length + (items.length === 60 ? '+' : '') + ' matching events, newest first:' : 'No ' + where.toLowerCase() + ' events match.';
    } else {
      items = evs.filter(function (e) { return e.end >= recent && e.begin <= soon; })
        .sort(function (a, b) { return a.begin.localeCompare(b.begin); });
      note = items.length ? where + ' events on now, coming up, or just finished:' : 'No current ' + where.toLowerCase() + ' events. Search to find older ones.';
    }
    if (S.events || pasted) $('eventListNote').textContent = note;
    list.innerHTML = items.map(function (e) {
      var tag = !e.begin ? '' : e.begin > today ? 'Upcoming' : e.end < today ? 'Finished' : 'On now';
      var dates = e.begin ? (e.begin === e.end ? e.begin : e.begin + ' to ' + e.end) : '';
      return '<li><button type="button" class="ig-event" data-id="' + esc(e.id) + '">' +
        '<span class="ig-event-name">' + esc(e.name) + '</span>' +
        '<span class="ig-event-meta">' + esc([R.australianHost(e) === 'Australia' ? 'GA' : R.australianHost(e), dates].filter(Boolean).join(' · ')) + (tag ? ' <span class="ig-tag ig-tag-' + tag.replace(' ', '').toLowerCase() + '">' + tag + '</span>' : '') + '</span>' +
        '</button></li>';
    }).join('');
  }

  function openEvent(id) {
    var url = new URL(location.href);
    url.searchParams.set('event', id);
    history.replaceState(null, '', url);
    start(id);
  }

  /* ---------- polling ---------- */
  function start(id) {
    clearTimeout(S.timer);
    S.eventId = id; S.model = null; S.etag = null; S.lastFull = 0; S.result = null; S.prevKeys = null;
    S.firstSeen = {}; S.resolved = []; S.lastUpdate = ''; S.ack = lsGet(LS.ack + id, {}); S.error = null; S.lastChange = null;
    var known = (S.events || lsGet(LS.events, { list: [] }).list || []).filter(function (e) { return e.id === id; })[0];
    S.autoSetByUser = false; setAuto(!(known && known.end && known.end < localToday()));
    $('eventTitle').textContent = known ? known.name : 'Loading event...';
    $('eventSub').textContent = '';
    $('picker').classList.add('hidden');
    $('dash').classList.remove('hidden');
    $('issues').innerHTML = '<p class="ig-empty">Loading results...</p>';
    tick(true);
  }

  function localToday() {
    var d = new Date(); return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }
  function eventFinished() {
    var end = S.model && S.model.Event && String(S.model.Event.EndDate || '').slice(0, 10);
    return !!end && end < localToday();
  }
  // Auto refresh: on for live events, off for finished ones (until the user changes it).
  function setAuto(on) {
    S.auto = on; $('autoRefresh').checked = on; $('pollSelect').disabled = !on;
    if (on) { if (S.eventId && !S.busy && S.model) schedule(); } else { clearTimeout(S.timer); S.nextAt = 0; }
  }

  function schedule() {
    clearTimeout(S.timer);
    if (!S.auto) { S.nextAt = 0; return; }
    S.nextAt = Date.now() + S.pollSec * 1000;
    S.timer = setTimeout(function () { tick(false); }, S.pollSec * 1000);
  }

  function getJson(url) {
    return fetch(url, { cache: 'no-store' }).then(function (r) {
      if (!r.ok) throw new Error('Sporttech replied ' + r.status);
      return r.json();
    });
  }
  function merge(model, part) {
    Object.keys(part).forEach(function (type) {
      if (type === 'Event') { model.Event = part.Event; return; }
      var into = model[type] || (model[type] = {});
      Object.keys(part[type] || {}).forEach(function (k) { into[k] = part[type][k]; });
    });
  }

  // HEAD for the ETag. If it changed: fetch the stage list, then only the stages whose LastEdit_G moved.
  // The whole event is fetched on opening, on "Check now" and every FULL_REFRESH_MS as a safety net.
  function tick(force) {
    if (S.busy || !S.eventId) return;
    S.busy = true; clearTimeout(S.timer);
    var id = S.eventId, newEtag = null, api = eventApi(id);
    fetch(api, { method: 'HEAD', cache: 'no-store' }).then(function (h) {
      if (h.status === 404) throw new Error('Event not found on Sporttech');
      if (!h.ok) throw new Error('Sporttech replied ' + h.status);
      newEtag = h.headers.get('ETag');
      if (force || !S.model || !newEtag || Date.now() - S.lastFull > FULL_REFRESH_MS) {
        return getJson(api + '/event?' + R.FULL_QUERY).then(function (m) { return { full: m }; });
      }
      if (newEtag === S.etag) return null;
      return getJson(api + '/event?' + R.LIGHT_QUERY).then(function (light) {
        var old = S.model.Stages || {};
        var changed = Object.keys(light.Stages || {}).filter(function (sid) {
          return !old[sid] || old[sid].LastEdit_G !== light.Stages[sid].LastEdit_G;
        });
        return Promise.all(changed.map(function (sid) { return getJson(api + '/stages/' + sid + '?' + R.STAGE_QUERY); }))
          .then(function (parts) { return { light: light, parts: parts, changed: changed }; });
      });
    }).then(function (got) {
      if (id !== S.eventId) return;
      S.lastCheck = new Date(); S.error = null;
      if (!got) return;
      if (S.model && newEtag !== S.etag) S.lastChange = new Date();
      if (got.full) { S.model = got.full; S.lastFull = Date.now(); S.lastUpdate = 'whole event'; }
      else {
        // stage parts first, then the stage list, so Stage records carry the new LastEdit_G
        got.parts.forEach(function (p) { merge(S.model, p); });
        merge(S.model, got.light);
        S.lastUpdate = got.changed.length + (got.changed.length === 1 ? ' round' : ' rounds');
      }
      S.etag = newEtag;
      if (got.full && !S.autoSetByUser) setAuto(!eventFinished());
      analyse();
    }).catch(function (e) {
      if (id !== S.eventId) return;
      S.error = e.message || 'Network error';
      if (!S.model) $('issues').innerHTML = '<p class="ig-empty">Could not load results: ' + esc(S.error) +
        '.<br>The page will keep retrying.</p>';
    }).then(function () {
      S.busy = false;
      if (id === S.eventId) { schedule(); renderStatus(); }
    });
  }

  /* ---------- analysis ---------- */
  function analyse() {
    var res = R.checkEvent(S.model), now = new Date(), keys = {};
    res.issues.forEach(function (i) {
      keys[i.key] = i;
      if (!S.firstSeen[i.key]) S.firstSeen[i.key] = S.prevKeys ? now : 0;  // 0 = was there when the page opened
    });
    if (S.prevKeys) {
      Object.keys(S.prevKeys).forEach(function (k) {
        if (!keys[k]) S.resolved.unshift({ issue: S.prevKeys[k], at: now });
      });
    }
    S.prevKeys = keys; S.result = res;
    var ev = S.model.Event || {};
    if (ev.Title) $('eventTitle').innerHTML = '<a class="ig-st-link" href="' + esc(R.sporttechUrl(S.eventId)) + '" target="_blank" rel="noopener" title="Open the event in Sporttech">' + esc(ev.Title) + ' &#8599;</a>';
    $('eventSub').textContent = [ev.Subtitle, (ev.StartDate || '').slice(0, 10)].filter(Boolean).join(' · ');
    document.title = (ev.Title ? ev.Title + ' - ' : '') + 'Results Integrity';
    render();
  }

  /* ---------- rendering ---------- */
  function issueHtml(i, opts) {
    var acked = !!S.ack[i.key], seen = S.firstSeen[i.key];
    var fresh = seen && Date.now() - seen < 5 * 60 * 1000 && !acked && !opts.resolved;
    var nums = ['DD ' + R.tenths(i.dd), 'DD pen ' + R.tenths(i.ddPenalty), 'CJP pen ' + R.tenths(i.cjpPenalty)];
    if (i.kind === 'setup') nums = [];
    if (i.kind === 'dns') nums = [];
    if (i.kind === 'tie') nums = ['Score ' + (i.mark / 1000).toFixed(3), 'Place ' + i.rank].concat(i.cut ? ['Cut-off ' + i.cut, i.competitors + ' competitors'] : []);
    if (i.kind === 'total') nums = ['Total ' + (i.mark / 1000).toFixed(3), 'Should be ' + (i.calc / 1000).toFixed(3)];
    if (i.kind === 'lineup') nums = (i.rank ? ['Qualification place ' + i.rank] : []).concat(['Cut-off ' + i.cut, i.finalSize + ' to the final', i.competitors + ' competitors']);
    if (!i.kind && i.expectedDdPenalty != null) nums.splice(2, 0, 'expected DD pen ' + R.tenths(i.expectedDdPenalty));
    if (i.disc === 'TRP' && !i.kind) nums.push('ToF ' + (i.tof ? (i.tof / 1000).toFixed(3) : '-'), 'HD ' + (i.hd ? (i.hd / 100).toFixed(2) : '-'), i.elements + ' skills');
    if (i.mark && !i.kind) nums.push('Score ' + (i.mark / 1000).toFixed(3));
    var status = i.state + (i.subState ? ' · ' + i.subState : '');
    return '<div class="ig-issue sev-' + i.severity + (fresh ? ' fresh' : '') + (acked ? ' acked' : '') + '">' +
      '<div class="ig-issue-main">' +
        '<div class="ig-issue-top"><span class="ig-pill">' + esc(i.title) + '</span>' +
          (fresh ? '<span class="ig-new">New</span>' : '') +
          (i.impact && i.impact.crosses ? '<span class="ig-hot">' + (i.impact.crosses === 'medal' ? 'Affects medals' : 'Affects the final') + '</span>' : '') +
          '<strong>' + esc(i.athlete) + '</strong>' + (i.club ? ' <span class="ig-muted">' + esc(i.club) + '</span>' : '') + '</div>' +
        '<div class="ig-issue-meta"><a class="ig-st-link" href="' + esc(R.sporttechUrl(S.eventId, i.stageId)) + '" target="_blank" rel="noopener" title="Open this round in Sporttech">' +
          esc(i.competition) + ' · ' + esc(i.stage) + ' &#8599;</a>' + (i.routine ? ' · Routine ' + i.routine : '') +
          ' · ' + esc(status) + (i.time ? ' ' + esc(venueTime(i.time)) : '') + '</div>' +
        '<div class="ig-issue-detail">' + esc(i.detail) + '</div>' +
        (i.place ? '<div class="ig-place">Place ' + i.place + ' of ' + i.field + (i.cut ? ' · finals cut-off ' + i.cut : '') + (i.provisional ? ' (round in progress)' : '') + '</div>' : '') +
        (i.impact ? '<div class="ig-impact' + (i.impact.crosses ? ' hot' : '') + '">' + esc(i.impact.text) + '</div>' : '') +
        (nums.length ? '<div class="ig-issue-nums">' + nums.map(esc).join(' · ') + '</div>' : '') +
        (opts.resolved ? '<div class="ig-issue-meta">Cleared at ' + clock(opts.at) + '</div>' : '') +
      '</div>' +
      (opts.resolved ? '' : '<button type="button" class="ig-btn ig-ack" data-ack="' + esc(i.key) + '">' + (acked ? 'Undo' : 'Reviewed') + '</button>') +
    '</div>';
  }

  function render() {
    var res = S.result; if (!res) return;
    var visible = res.issues.filter(function (i) {
      if (i.severity === 'info' && !S.showInfo) return false;
      var a = !!S.ack[i.key];
      return S.filter === 'all' || (S.filter === 'ack' ? a : !a);
    });
    var open = res.issues.filter(function (i) { return !S.ack[i.key]; });
    function count(sev) { return open.filter(function (i) { return i.severity === sev; }).length; }
    $('countHigh').textContent = count('high');
    $('countMedium').textContent = count('medium');
    $('countInfo').textContent = count('info');
    $('countChecked').textContent = res.checked;

    // Event set-up flags get their own group above the results flags.
    var setup = visible.filter(function (i) { return i.kind === 'setup'; });
    visible = visible.filter(function (i) { return i.kind !== 'setup'; });
    $('setupBox').classList.toggle('hidden', !setup.length);
    $('setupCount').textContent = setup.length;
    $('setup').innerHTML = setup.map(function (i) { return issueHtml(i, {}); }).join('');
    $('issues').innerHTML = visible.length ? visible.map(function (i) { return issueHtml(i, {}); }).join('')
      : '<p class="ig-empty">' + (S.filter === 'ack' ? 'Nothing marked as reviewed yet.' : res.checked
        ? 'No problems found in ' + res.checked + ' routines.' : 'No routines have been scored yet.') + '</p>';

    $('resolvedCount').textContent = S.resolved.length;
    $('resolved').innerHTML = S.resolved.length ? S.resolved.slice(0, 50).map(function (r) { return issueHtml(r.issue, { resolved: true, at: r.at }); }).join('')
      : '<p class="ig-empty">Issues that disappear (for example after a score is corrected) are listed here.</p>';

    var cov = res.coverage.slice().sort(function (a, b) { return (!a.limits - !b.limits) || a.disc.localeCompare(b.disc) || a.title.localeCompare(b.title); });
    var ruled = cov.filter(function (c) { return c.limits || c.skillMax; }).length;
    $('coverageSummary').textContent = ruled + ' of ' + cov.length + ' with DD rules';
    $('coverage').innerHTML = '<tr><th>Competition</th><th>Read as</th><th>DD rule</th><th>Set-up</th><th>Routines</th></tr>' +
      cov.map(function (c) {
        var read = [c.disc, c.level !== null ? 'Level ' + c.level : '', c.kind === 'senior' ? 'Senior' : c.age || '',
          c.gender === 'F' ? 'Women' : c.gender === 'M' ? 'Men' : c.combined ? 'Combined W + M' : ''].filter(Boolean).join(' \u00b7 ');
        var rule = c.limits ? limitText(c.limits) : c.skillMax ? 'Max ' + R.tenths(c.skillMax) + ' per skill'
          : '<span class="ig-muted">' + esc(c.note) + '</span>';
        return '<tr class="' + (c.limits || c.skillMax ? '' : 'ig-dim') + '"><td>' + (c.firstStageId != null ? '<a class="ig-st-link" href="' + esc(R.sporttechUrl(S.eventId, c.firstStageId)) + '" target="_blank" rel="noopener">' + esc(c.title) + '</a>' : esc(c.title)) + '</td><td>' + esc(read) + '</td><td>' + rule + '</td><td>' + (/^Not checked/.test(c.setup || '') ? '<span class="ig-muted">' + esc(c.setup) + '</span>' : esc(c.setup || '')) + '</td><td>' + c.routines + '</td></tr>';
      }).join('');
  }
  function limitText(l) {
    return R.tenths(l[0]) + ' to ' + R.tenths(l[1]) + (l[2] != null ? ' (single pass ' + R.tenths(l[2]) + ')' : '');
  }

  function renderStatus() {
    var dot = $('liveDot'), txt = $('statusText');
    if (!S.eventId) { dot.className = 'ig-dot'; txt.textContent = 'Not connected'; return; }
    var next = S.auto ? ' · next in ' + Math.max(0, Math.round((S.nextAt - Date.now()) / 1000)) + 's'
      : ' · auto refresh off' + (eventFinished() ? ' (event finished)' : '');
    if (S.error) { dot.className = 'ig-dot err'; txt.textContent = S.error + (S.auto ? ' · retry in ' + Math.max(0, Math.round((S.nextAt - Date.now()) / 1000)) + 's' : ' · tap Check now to retry'); return; }
    if (!S.lastCheck) { dot.className = 'ig-dot wait'; txt.textContent = 'Connecting...'; return; }
    dot.className = S.auto ? 'ig-dot ok' : 'ig-dot';
    txt.textContent = 'Checked ' + clock(S.lastCheck) + (S.lastChange ? ' · last change ' + clock(S.lastChange) + (S.lastUpdate ? ' (' + S.lastUpdate + ')' : '') : '') +
      next;
  }

  /* ---------- wiring ---------- */
  function limitsTable() {
    var discs = ['TRP', 'DMT', 'TUM'], rows = [];
    [4, 5, 6, 7].forEach(function (lv) {
      rows.push('<tr><td>Level ' + lv + '</td>' + discs.map(function (d) {
        var l = R.LEVEL_LIMITS[d][lv];
        if (!l) return '<td>-</td>';
        if (Array.isArray(l)) return '<td>' + limitText(l) + '</td>';
        return '<td>W ' + limitText(l.F) + '<br>M ' + limitText(l.M) + '</td>';
      }).join('') + '</tr>');
    });
    ['U13', 'U15', 'U17', 'U22'].forEach(function (a) {
      rows.push('<tr><td>' + a + ' (per skill)</td>' + discs.map(function (d) { return '<td>' + R.tenths(R.SKILL_MAX[d][a]) + '</td>'; }).join('') + '</tr>');
    });
    return '<tr><th></th><th>Trampoline</th><th>Double mini</th><th>Tumbling</th></tr>' + rows.join('');
  }

  document.addEventListener('DOMContentLoaded', function () {
    $('limitsTable').innerHTML = limitsTable();
    $('showInfo').checked = S.showInfo;
    $('pollSelect').value = String(S.pollSec);

    $('eventSearch').addEventListener('input', renderEvents);
    $('showAll').addEventListener('change', renderEvents);
    $('autoRefresh').addEventListener('change', function () { S.autoSetByUser = true; setAuto(this.checked); if (this.checked && S.eventId && !S.busy) tick(false); renderStatus(); });
    $('eventSearch').addEventListener('keydown', function (e) {
      if (e.key !== 'Enter') return;
      var first = $('eventList').querySelector('[data-id]');
      if (first) openEvent(first.getAttribute('data-id'));
    });
    $('eventList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-id]'); if (b) openEvent(b.getAttribute('data-id'));
    });
    $('btnChange').addEventListener('click', function () { showPicker($('picker').classList.contains('hidden')); });
    $('btnRefresh').addEventListener('click', function () { tick(true); });
    $('pollSelect').addEventListener('change', function () { S.pollSec = +this.value; lsSet(LS.poll, S.pollSec); if (S.eventId && !S.busy) schedule(); });
    $('showInfo').addEventListener('change', function () { S.showInfo = this.checked; lsSet(LS.info, S.showInfo); render(); });
    document.querySelectorAll('[data-filter]').forEach(function (b) {
      b.addEventListener('click', function () {
        S.filter = b.getAttribute('data-filter');
        document.querySelectorAll('[data-filter]').forEach(function (x) { x.classList.toggle('on', x === b); });
        render();
      });
    });
    $('issues').addEventListener('click', function (e) {
      var b = e.target.closest('[data-ack]'); if (!b) return;
      var k = b.getAttribute('data-ack');
      if (S.ack[k]) delete S.ack[k]; else S.ack[k] = Date.now();
      lsSet(LS.ack + S.eventId, S.ack); render();
    });
    $('btnSaveProxy').addEventListener('click', function () {
      var v = $('proxyInput').value.trim().replace(/\/+$/, '');
      if (!/^https?:\/\//.test(v)) { $('proxyInput').focus(); return; }
      lsSet(LS.proxy, v); location.reload();
    });

    setInterval(renderStatus, 1000);

    if (!base) { $('proxySetup').classList.remove('hidden'); $('btnChange').classList.add('hidden'); return; }
    var id = R.parseEventId(new URLSearchParams(location.search).get('event'));
    if (id) start(id); else showPicker(true);
  });
})();
