/* ==========================================================================
   AGC QUALIFICATION (qualify.html)
   Loads several Sporttech events, matches athletes across them and lists who has met the
   Australian Gymnastics Championships qualifying standards (rules in js/qualify-rules.js).
   Uses the same Sporttech proxy as Results Integrity (tools/sporttech-proxy/README.md).
   ========================================================================== */
(function () {
  'use strict';
  var Q = window.QualifyRules;

  var DEFAULT_PROXY = 'https://sporttech-proxy.jed-spear.workers.dev';
  var EVENTS_CACHE_MS = 12 * 60 * 60 * 1000;
  // Proxy address is shared with Results Integrity; this page keeps its own event list (it needs the hosts).
  var LS = { proxy: 'judgle_integrity_proxy', events: 'judgle_qualify_events_v1', picked: 'judgle_qualify_events', year: 'judgle_qualify_year' };

  var $ = function (id) { return document.getElementById(id); };
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v === null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }); }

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

  var S = {
    events: null,            // Sporttech event list
    picked: [],              // [{ id, name, begin }]
    models: {},              // event id -> Sporttech model (this visit only)
    result: null, disc: 'all', status: 'in', div: 'all', text: '', busy: false
  };

  /* ---------- event picker ---------- */
  function loadEvents() {
    var cached = lsGet(LS.events, null);
    if (cached && Date.now() - cached.at < EVENTS_CACHE_MS) { S.events = cached.list; return renderEvents(); }
    $('eventListNote').textContent = 'Loading events from Sporttech...';
    fetch(base + '/api/events/?fetch_organizations=true').then(function (r) {
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(function (j) {
      var all = (j && j.event) || {};
      S.events = Object.keys(all).map(function (k) { return all[k]; })
        .filter(function (e) { return e.sport === 'Trampoline'; })
        .map(function (e) {
          var hosts = (e.organizations || []).filter(function (o) { return o.participation === 'host'; }).map(function (o) { return o.organization_id; });
          if (!hosts.length && e.created_by) hosts.push(e.created_by);
          return { id: e.event_id, name: e.en_name || '(no name)', begin: (e.begin_date || '').slice(0, 10), end: (e.end_date || '').slice(0, 10), hosts: hosts };
        });
      lsSet(LS.events, { at: Date.now(), list: S.events });
      renderEvents();
    }).catch(function (e) {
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
      var pool = all ? evs : evs.filter(function (e) { return Q.isAustralianEvent(e) && e.begin >= from.date && e.begin <= today; });
      if (q) {
        var words = q.toLowerCase().split(/\s+/);
        pool = pool.filter(function (e) { var nm = e.name.toLowerCase(); return words.every(function (w) { return nm.indexOf(w) > -1; }); });
      }
      items = pool.sort(function (a, b) { return b.begin.localeCompare(a.begin); }).slice(0, all ? 60 : 200);
      var scope = all ? 'All trampoline events' : 'Australian events from ' + (from.name || '1 July ' + from.date.slice(0, 4)) + ' (' + from.date + ') to today';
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

  function renderPicked() {
    $('selected').innerHTML = S.picked.length ? S.picked.slice().sort(function (a, b) { return (a.begin || '').localeCompare(b.begin || ''); }).map(function (e) {
      var st = S.models[e.id] ? ' qa-loaded' : '';
      return '<span class="qa-chip' + st + '">' + esc(e.name) + (e.begin ? ' <small>' + esc(e.begin.slice(0, 4)) + '</small>' : '') +
        '<button type="button" data-remove="' + esc(e.id) + '" aria-label="Remove ' + esc(e.name) + '">&times;</button></span>';
    }).join('') : '<span class="ig-muted">No events chosen yet. Start with National Clubs Carnival, then add the state qualifying events.</span>';
    $('btnRun').disabled = !S.picked.length || S.busy;
    lsSet(LS.picked, S.picked);
    var url = new URL(location.href);
    if (S.picked.length) url.searchParams.set('events', S.picked.map(function (e) { return e.id; }).join(','));
    else url.searchParams.delete('events');
    url.searchParams.set('year', $('agcYear').value);
    history.replaceState(null, '', url);
  }

  function togglePick(id, name, begin) {
    if (isPicked(id)) S.picked = S.picked.filter(function (e) { return e.id !== id; });
    else S.picked.push({ id: id, name: name, begin: begin });
    renderPicked(); renderEvents();
  }

  /* ---------- loading ---------- */
  function status(text, cls) { $('statusText').textContent = text; $('liveDot').className = 'ig-dot' + (cls ? ' ' + cls : ''); }

  function loadModel(e) {
    if (S.models[e.id]) return Promise.resolve(S.models[e.id]);
    return fetch(base + '/events/' + e.id + '/ovs/api/event?' + Q.QUERY).then(function (r) {
      if (r.status === 404) throw new Error(e.name + ': not found on Sporttech');
      if (!r.ok) throw new Error(e.name + ': Sporttech replied ' + r.status);
      return r.json();
    }).then(function (m) {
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
    // One at a time: whole events are large and the proxy is shared.
    list.reduce(function (p, e) {
      return p.then(function () {
        return loadModel(e).catch(function (err) { failed.push(err.message); }).then(function () {
          done++; status('Loading ' + done + ' of ' + list.length + ' events...', 'wait'); renderPicked();
        });
      });
    }, Promise.resolve()).then(function () {
      var models = list.map(function (e) { return S.models[e.id]; }).filter(Boolean);
      var year = +$('agcYear').value || 2027;
      lsSet(LS.year, year);
      S.result = Q.analyse(models, { agcYear: year });
      S.busy = false; renderPicked();
      status(models.length + ' event' + (models.length === 1 ? '' : 's') + ' loaded' + (failed.length ? ' · ' + failed.length + ' failed' : ''), failed.length ? 'err' : 'ok');
      if (failed.length) alertNote(failed.join('; '));
      $('headSub').textContent = 'AGC ' + year + ' · ' + models.length + ' event' + (models.length === 1 ? '' : 's');
      $('results').classList.remove('hidden');
      $('picker').classList.add('hidden');
      render();
    });
  }
  function alertNote(t) { $('eventListNote').textContent = 'Some events could not be loaded: ' + t; }

  /* ---------- rendering ---------- */
  function scoreText(disc, c) {
    var s = Q.score(c.score) + ' / DD ' + Q.tenths(c.dd);
    if (disc === 'TRP' && c.tof) s += ' (mark ' + Q.score(c.mark) + ' less ToF ' + Q.score(c.tof) + ')';
    if (c.parts && c.parts.length === 2) s += ' (' + c.parts.map(function (p) { return Q.score(p.mark); }).join(' + ') + ')';
    return s;
  }

  function filtered() {
    var res = S.result, t = S.text.toLowerCase();
    return res.rows.filter(function (r) {
      if (S.disc !== 'all' && r.disc !== S.disc) return false;
      if (S.status === 'in' && r.status === 'none') return false;
      if (S.status === 'check' && r.status !== 'check') return false;
      if (S.div !== 'all') {
        if (S.div === 'none') { if (r.entry) return false; }
        else if (!r.entry || r.entry.div.id !== S.div) return false;
      }
      if (t && (r.person.name + ' ' + r.person.clubs.join(' ')).toLowerCase().indexOf(t) < 0) return false;
      return true;
    });
  }

  function rowHtml(r) {
    var p = r.person, e = r.entry;
    var pill = e ? '<span class="qa-pill qa-' + e.div.stream + '">' + esc(e.div.name) + '</span>'
      : r.status === 'check' ? '<span class="qa-pill qa-check">To check</span>' : '<span class="qa-pill">Not qualified</span>';
    var chips = r.met.map(function (m) {
      var why = m.elig === 'yes' ? 'Age eligible' : m.elig === 'no' ? 'Standard met, but not age eligible' : 'Standard met, age eligibility unknown';
      return '<span class="qa-met qa-' + m.elig + (e && m === e ? ' qa-entry' : '') + '" title="' + esc(why) + '">' + esc(m.div.name) + '</span>';
    }).join('');
    var flags = r.flags.map(function (f) { return '<div class="qa-flag">' + esc(f.text) + '</div>'; }).join('');
    var from = e ? esc(e.record.event.title) + ' · ' + esc(e.record.comp.title) + ' · ' + esc(e.cand.label) + ': ' + esc(scoreText(r.disc, e.cand)) : '';
    var meta = [p.clubs.join(' / '), 'Age ' + p.ageText + ' in ' + S.result.agcYear + (p.yob ? ' (born ' + p.yob + ')' : ''),
      p.gender === 'F' ? 'Women' : p.gender === 'M' ? 'Men' : 'Gender unknown'].filter(Boolean).join(' · ');
    return '<details class="ig-issue qa-row sev-' + (r.status === 'qualified' ? 'ok' : r.status === 'check' ? 'medium' : 'none') + '">' +
      '<summary class="ig-issue-main">' +
        '<div class="ig-issue-top"><span class="ig-pill">' + r.disc + '</span><strong>' + esc(p.name) + '</strong>' + pill + '</div>' +
        '<div class="ig-issue-meta">' + esc(meta) + '</div>' +
        (chips ? '<div class="qa-chips">' + chips + '</div>' : '') +
        (from ? '<div class="ig-issue-nums">' + from + '</div>' : '') + flags +
      '</summary>' + detailHtml(r) + '</details>';
  }

  function detailHtml(r) {
    var lines = [];
    r.records.slice().sort(function (a, b) { return (a.event.year || 0) - (b.event.year || 0); }).forEach(function (rec) {
      var can = Q.DIVISIONS.filter(function (d) { return Q.canQualify(d, rec.source); }).map(function (d) { return d.id; }).join(', ');
      if (!rec.candidates.length) {
        lines.push('<tr><td>' + esc(rec.event.title) + '</td><td>' + esc(rec.comp.title) + '</td><td>-</td><td class="ig-muted">No usable qualification routine</td><td>' + esc(can || 'nothing') + '</td></tr>');
      }
      rec.candidates.forEach(function (c) {
        var ok = Q.DIVISIONS.filter(function (d) { return Q.canQualify(d, rec.source) && Q.meets(r.disc, d.id, c, r.person.gender).met; })
          .map(function (d) { return d.name; }).join(', ');
        lines.push('<tr><td>' + esc(rec.event.title) + '</td><td>' + esc(rec.comp.title) + (rec.athlete.club ? '<br><span class="ig-muted">' + esc(rec.athlete.club) + '</span>' : '') +
          '</td><td>' + esc(c.label) + '</td><td>' + esc(scoreText(r.disc, c)) + '</td><td>' + esc(ok || 'none') + '</td></tr>');
      });
    });
    return '<div class="ig-table-wrap qa-detail"><table><tr><th>Event</th><th>Competition</th><th>Routine</th><th>Score / DD</th><th>Standards met</th></tr>' +
      lines.join('') + '</table></div>';
  }

  function render() {
    var res = S.result; if (!res) return;
    var inDisc = res.rows.filter(function (r) { return S.disc === 'all' || r.disc === S.disc; });
    function c(s) { return inDisc.filter(function (r) { return r.status === s; }).length; }
    $('countQualified').textContent = c('qualified');
    $('countCheck').textContent = c('check');
    $('countNone').textContent = c('none');
    $('countPeople').textContent = res.people.length;
    var rows = filtered();
    $('rows').innerHTML = rows.length ? rows.map(rowHtml).join('')
      : '<p class="ig-empty">' + (res.rows.length ? 'Nobody matches these filters.' : 'No trampoline, double mini or tumbling results found in these events.') + '</p>';

    var readable = res.coverage.filter(function (c) { return c.source; }).length;
    $('coverageSummary').textContent = res.events.length + ' events, ' + readable + ' of ' + res.coverage.length + ' competitions used';
    $('coverage').innerHTML = '<tr><th>Event</th><th>Competition</th><th>Read as</th><th>Athletes</th></tr>' +
      res.coverage.slice().sort(function (a, b) { return (!a.source - !b.source) || a.event.localeCompare(b.event) || a.title.localeCompare(b.title); }).map(function (c) {
        var read = c.source ? [c.disc, c.source.label, c.gender === 'F' ? 'Women' : c.gender === 'M' ? 'Men' : 'No gender'].join(' · ')
          : '<span class="ig-muted">' + esc(c.note) + '</span>';
        return '<tr class="' + (c.source ? '' : 'ig-dim') + '"><td>' + esc(c.event) + '</td><td>' + esc(c.title) + '</td><td>' + (c.source ? esc(read) : read) + '</td><td>' + c.athletes + '</td></tr>';
      }).join('');
  }

  function csv() {
    var res = S.result; if (!res) return;
    var head = ['Name', 'Club', 'Year of birth', 'Age in ' + res.agcYear, 'Gender', 'Discipline', 'Status', 'AGC division', 'From event', 'From competition',
      'Routine', 'Score', 'DD', 'All standards met', 'Flags'];
    var lines = [head].concat(filtered().map(function (r) {
      var p = r.person, e = r.entry;
      return [p.name, p.clubs.join(' / '), p.yob || '', p.ageText, p.gender || '', r.disc, r.status, e ? e.div.name : '',
        e ? e.record.event.title : '', e ? e.record.comp.title : '', e ? e.cand.label : '', e ? Q.score(e.cand.score) : '', e ? Q.tenths(e.cand.dd) : '',
        r.met.map(function (m) { return m.div.name + (m.elig === 'yes' ? '' : m.elig === 'no' ? ' (age)' : ' (age?)'); }).join('; '),
        r.flags.map(function (f) { return f.text; }).join(' ')];
    }));
    var text = lines.map(function (l) { return l.map(function (v) { v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['﻿' + text], { type: 'text/csv' }));
    a.download = 'agc-' + res.agcYear + '-qualification.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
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
    var saved = lsGet(LS.picked, []);
    var known = (lsGet(LS.events, { list: [] }).list || []);
    S.picked = ids.length ? ids.map(function (id) {
      var k = saved.concat(known).filter(function (e) { return e.id === id; })[0];
      return k ? { id: id, name: k.name, begin: k.begin } : { id: id, name: 'Event ' + id, begin: '' };
    }) : saved;

    $('eventSearch').addEventListener('input', renderEvents);
    $('showAll').addEventListener('change', renderEvents);
    $('eventList').addEventListener('click', function (e) {
      var b = e.target.closest('[data-id]'); if (b) togglePick(b.getAttribute('data-id'), b.getAttribute('data-name'), b.getAttribute('data-begin'));
    });
    $('selected').addEventListener('click', function (e) {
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
    $('btnSaveProxy').addEventListener('click', function () {
      var v = $('proxyInput').value.trim().replace(/\/+$/, '');
      if (!/^https?:\/\//.test(v)) { $('proxyInput').focus(); return; }
      lsSet(LS.proxy, v); location.reload();
    });

    renderPicked();
    if (!base) { $('proxySetup').classList.remove('hidden'); $('picker').classList.add('hidden'); $('btnEvents').classList.add('hidden'); return; }
    loadEvents();
    if (ids.length) run();
  });
})();
