/* ==========================================================================
   SQUADS AND TEAMS (the second view on AGC Qualification, qualify.html)
   Who has hit each band of a Gymnastics Australia national squad or team, by discipline and gender, and who is close.
   Teams also show their entry count per age group: athletes with a band by AGC (WGYM entries go in before selection).
   Uses the Athlete Dashboard's event list (overseas World Cups, Worlds and results books included), loaded with
   js/athlete-data.js, and the athlete matching and merges shared with AGC Qualification. Rules: js/selection-rules.js.
   ========================================================================== */
(function () {
  'use strict';
  var A = window.AthleteRules, Q = window.QualifyRules, SR = window.SelectionRules;
  var $ = function (id) { return document.getElementById(id); };
  var esc = JudgleUtils.escapeHtml;
  var base = JudgleSporttech.proxyBase();
  var DATA = base ? window.AthleteData.create(base) : null;

  var S = { on: false, loading: null, result: null, events: [], cutoff: null,
    set: 'snrSquad', disc: 'TRP', gender: 'M', club: 'all', open: {} };

  function monthText(d) { var x = new Date(d + 'T00:00:00Z'); return isNaN(x) ? d : x.toLocaleDateString([], { month: 'short', year: 'numeric', timeZone: 'UTC' }); }
  function dateText(d) { var x = new Date(d + 'T00:00:00Z'); return isNaN(x) ? d : x.toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }); }
  function link(text, url) { return url ? '<a href="' + esc(url) + '" target="_blank" rel="noopener">' + esc(text) + '</a>' : esc(text); }
  function status(t) { $('selStatus').textContent = t; }
  function today() { return new Date().toISOString().slice(0, 10); }

  /* ---------- view switch (AGC qualification / Squads and teams) ---------- */
  function setView(sel) {
    S.on = sel;
    document.body.classList.toggle('qa-sel-mode', sel);
    Array.prototype.forEach.call(document.querySelectorAll('[data-qview]'), function (b) { b.classList.toggle('on', (b.getAttribute('data-qview') === 'sel') === sel); });
    var h1 = document.querySelector('.jg-header-title h1');
    if (h1) h1.textContent = sel ? 'Squads and Teams' : 'AGC Qualification';
    var url = new URL(location.href);
    if (sel) url.searchParams.set('view', 'selection'); else url.searchParams.delete('view');
    history.replaceState(null, '', url);
    if (sel) load();
  }

  /* ---------- loading: the Athlete Dashboard's events ---------- */
  function load() {
    if (S.loading) return S.loading;
    if (!DATA) { status('No connection to the proxy.'); return Promise.resolve(); }
    status('Loading the event list...');
    S.loading = Promise.all([
      fetch(base + '/qualify/decisions', { cache: 'no-store' }).then(function (r) { if (!r.ok) throw new Error('no shared storage'); return r.json(); }),
      DATA.loadBooks()
    ]).then(function (res) {
      var d = res[0] || {};
      S.events = (d.athleteDefaults && d.athleteDefaults.events || []).slice();
      if (!S.events.length) { status('No events chosen yet: editors choose them on the Athlete Dashboard.'); return; }
      status('Loading 0 of ' + S.events.length + ' events...');
      return DATA.loadAll(S.events, function (n, of) { status('Loading ' + n + ' of ' + of + ' events...'); }).then(function (failed) {
        var ok = S.events.filter(function (e) { return DATA.models[e.id]; });
        S.result = A.analyse(ok.map(function (e) { return DATA.models[e.id]; }), {
          meta: ok.map(function (e) { return { id: e.id, host: e.host || null }; }), merges: d.merges || [],
          notSame: (d.notSame || []).map(function (n) { return [n.a, n.b]; }) });
        // AGC: from the events' own names and dates (the list may only have ids and names).
        var named = ok.map(function (e) { var m = DATA.models[e.id], ev = m && m.Event || {}; return { name: ev.Title || e.name || '', begin: String(ev.StartDate || e.begin || '').slice(0, 10) }; });
        S.cutoff = SR.agcCutoff(named, SR.POLICY_YEAR);
        var first = S.result.events.length ? S.result.events[0].date : '', last = S.result.events.length ? S.result.events[S.result.events.length - 1].date : '';
        status(ok.length + ' events' + (first ? ', ' + monthText(first) + ' to ' + monthText(last) : '') + (failed.length ? ' · ' + failed.length + ' failed' : ''));
        clubOptions(); render();
      });
    }, function () { status('Shared storage is not set up on the proxy.'); });
    return S.loading;
  }

  function clubOptions() {
    var clubs = {};
    S.result.people.forEach(function (p) { if (p.alp) p.clubs.forEach(function (c) { var k = Q.normClub(c); if (!clubs[k]) clubs[k] = c; }); });
    var ks = Object.keys(clubs).sort(function (a, b) { return clubs[a].localeCompare(clubs[b], 'en', { sensitivity: 'base' }); });
    $('selClub').innerHTML = '<option value="all">All clubs</option>' + ks.map(function (k) { return '<option value="' + esc(k) + '"' + (k === S.club ? ' selected' : '') + '>' + esc(clubs[k]) + '</option>'; }).join('');
  }

  /* ---------- lists ---------- */
  function filters() {
    $('selSet').innerHTML = SR.SET_IDS.map(function (id) { return '<button type="button" data-sel-set="' + id + '"' + (id === S.set ? ' class="on"' : '') + '>' + esc(SR.SET_SHORT[id]) + '</button>'; }).join('');
    $('selDisc').innerHTML = Q.DISC_ORDER.map(function (d) { return '<button type="button" data-sel-disc="' + d + '"' + (d === S.disc ? ' class="on"' : '') + '>' + d + '</button>'; }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('[data-sel-gender]'), function (b) { b.classList.toggle('on', b.getAttribute('data-sel-gender') === S.gender); });
  }
  function render() {
    filters();
    if (!S.result) return;
    var people = S.result.people.filter(function (p) { return p.alp && (S.club === 'all' || p.clubs.some(function (c) { return Q.normClub(c) === S.club; })); });
    var opts = { asOf: today() };
    var L = SR.listFor(people, S.set, S.disc, S.gender, opts);
    var pre = S.set + S.disc + S.gender + ':';
    function who(p, res) {
      var flag = res.flags.length ? ' <span class="qa-sel-warn" title="' + esc(res.flags.join(' · ')) + '">?</span>' : '';
      return '<a class="qa-sel-name" href="athlete.html?athlete=' + encodeURIComponent(p.key) + '&disc=' + S.disc + '">' + esc(p.name) + '</a>' + flag +
        '<br><span class="ig-muted">' + esc([p.club, res.age != null ? 'age ' + res.age + ' in ' + SR.POLICY_YEAR : 'age unknown'].filter(Boolean).join(' · ')) + '</span>';
    }
    function where(c) { var r = c.cand.record; return esc(c.cand.label) + ', ' + link(r.event.title, DATA.roundUrl(r)) + '<br><span class="ig-muted">' + esc(monthText(r.event.date)) + '</span>'; }
    function vals(c) { return c.parts.map(function (pt) { return '<span class="ig-muted">' + esc(pt.label) + '</span> ' + SR.fmt(pt.unit, pt.have); }).join('<br>'); }
    function table(rows) { return '<div class="ig-table-wrap"><table class="qa-sel-table"><colgroup><col class="qa-sel-c1"><col class="qa-sel-c2"><col class="qa-sel-c3"></colgroup>' + rows + '</table></div>'; }
    // Folds: closed to start with; open / closed kept while filters change.
    function fold(key, title, body, cls) {
      return '<details class="qa-sel-group' + (cls ? ' ' + cls : '') + '" data-fold="' + esc(pre + key) + '"' + (S.open[pre + key] ? ' open' : '') + '><summary>' + title + '</summary>' + body + '</details>';
    }
    function bandFold(g) {
      return fold('b:' + SR.bandName(g.band) + SR.agesLabel(g.band.ages), esc(g.band.name.length === 1 ? 'Band ' + g.band.name : SR.bandName(g.band)) + ' <span class="ig-muted">' + g.rows.length + '</span>',
        table(g.rows.map(function (x) {
          var b = x.result.best;
          return '<tr><td>' + who(x.person, x.result) + '</td><td>' + vals(b.check) + (b.doubles ? '<br><span class="qa-sel-warn">' + esc(SR.doublesWords(b.doubles)) + '</span>' : '') + '</td><td>' + where(b.check) + '</td></tr>';
        }).join('')));
    }
    var html = '';
    if (L && L.set.kind === 'team') {
      // Teams: one fold per age group, its entry count in the title, its bands folded inside.
      var ent = SR.entriesFor(people, S.set, S.disc, S.gender, Object.assign({ cutoff: S.cutoff }, opts));
      var by = S.cutoff ? 'by AGC' : 'so far';
      ent.forEach(function (eg) {
        var groups = L.groups.filter(function (g) { return SR.agesLabel(g.band.ages) === eg.key; });
        var title = '<span class="qa-sel-age">' + esc(eg.key) + '</span> <span class="qa-sel-count' + (eg.count ? ' on' : '') + '">' + eg.count + ' hit ' + by + '</span>' +
          (eg.cap ? ' <span class="ig-muted">&rarr; ' + eg.entries + ' entr' + (eg.entries === 1 ? 'y' : 'ies') + (eg.count > eg.cap ? ' (most ' + eg.cap + ')' : '') + '</span>' : '');
        html += fold('a:' + eg.key, title, groups.length ? groups.map(bandFold).join('') : '<p class="ig-muted">No one has hit a band yet.</p>', 'qa-sel-age-group');
      });
    } else (L ? L.groups : []).forEach(function (g) { html += bandFold(g); });
    if (L && L.close.length) {
      html += fold('close', 'Close <span class="ig-muted">' + L.close.length + '</span>', table(L.close.map(function (x) {
        var c = x.result.next.check;
        return '<tr><td>' + who(x.person, x.result) + '</td><td>' + esc(SR.bandName(x.result.next.band)) + '<br><span class="qa-sel-short">&#10007; ' + esc(x.part.label) + ' ' + esc(SR.gapText(x.part)) + '</span></td><td>' + where(c) + '</td></tr>';
      }).join('')));
    }
    $('selBody').innerHTML = html || '<p class="ig-muted">No one has hit a band for this ' + (L && L.set.kind === 'team' ? 'team' : 'squad') + ' yet.</p>';
    $('selCutoff').textContent = L && L.set.kind === 'team' ? (S.cutoff ? 'Entry counts stop at AGC (' + dateText(S.cutoff) + ').' : 'AGC ' + SR.POLICY_YEAR + ' isn’t in the event list yet: entry counts are so far.') : '';
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (!$('selView')) return;
    $('qaView').addEventListener('click', function (e) { var b = e.target.closest('[data-qview]'); if (b) setView(b.getAttribute('data-qview') === 'sel'); });
    $('selView').addEventListener('click', function (e) {
      var b = e.target.closest('[data-sel-set],[data-sel-disc],[data-sel-gender]'); if (!b) return;
      if (b.hasAttribute('data-sel-set')) S.set = b.getAttribute('data-sel-set');
      else if (b.hasAttribute('data-sel-disc')) S.disc = b.getAttribute('data-sel-disc');
      else S.gender = b.getAttribute('data-sel-gender');
      render();
    });
    $('selClub').addEventListener('change', function () { S.club = this.value; render(); });
    $('selView').addEventListener('toggle', function (e) { var k = e.target.getAttribute && e.target.getAttribute('data-fold'); if (k) S.open[k] = e.target.open; }, true);
    var p = new URLSearchParams(location.search);
    if (/^(TRP|DMT|TUM)$/.test(p.get('disc') || '')) S.disc = p.get('disc');
    if (SR.SET_IDS.indexOf(p.get('set')) > -1) S.set = p.get('set');
    filters();
    if (p.get('view') === 'selection') setView(true);
  });
})();
