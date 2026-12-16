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
    set: 'snrSquad', gender: 'all', open: {}, csv: [], chosen: {}, picking: false, draft: [] };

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
      // Only events that can count: those in the last MONTHS (results are counted from then on).
      var from = SR.windowFrom(today());
      S.events = (d.athleteDefaults && d.athleteDefaults.events || []).filter(function (e) { return !e.begin || e.begin >= from; });
      S.chosen = d.selectionEvents || {};
      if (!S.events.length) { status('No events in the last ' + SR.MONTHS + ' months yet: editors choose them on the Athlete Dashboard.'); return; }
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
        render();
      });
    }, function () { status('Shared storage is not set up on the proxy.'); });
    return S.loading;
  }

  /* ---------- lists ----------
     Squad or team chosen at the top; then a fold per discipline (TRP, DMT, TUM); inside it a fold per band (teams: per age
     group, with its entry count, then its bands). Men are listed before women inside each band; the gender filter narrows. */
  var GENDERS = { all: ['M', 'F'], M: ['M'], F: ['F'] }, G_NAME = { M: 'Men', F: 'Women' };
  function filters() {
    $('selSet').innerHTML = SR.SET_IDS.map(function (id) { return '<button type="button" data-sel-set="' + id + '"' + (id === S.set ? ' class="on"' : '') + '>' + esc(SR.SET_SHORT[id]) + '</button>'; }).join('');
    Array.prototype.forEach.call(document.querySelectorAll('[data-sel-gender]'), function (b) { b.classList.toggle('on', b.getAttribute('data-sel-gender') === S.gender); });
  }
  function render() {
    filters();
    if (!S.result) return;
    var people = S.result.people.filter(function (p) { return p.alp; });
    // The list as shown, for the download: one line per athlete per band (and Close).
    var csv = S.csv = [];
    function csvRow(disc, group, g, p, res, c, extra) {
      var parts = {}; (c ? c.parts : []).forEach(function (pt) { parts[pt.id] = SR.fmt(pt.unit, pt.have); });
      var r = c && c.cand.record;
      csv.push([SR.SET_SHORT[S.set], disc, group, g === 'M' ? 'M' : 'F', p.name, p.club || '', p.yob || '', res.age != null ? res.age : '', parts.total || '', parts.obj || '', parts.dd || '',
        c && c.hits || '', extra || '', c ? c.cand.label : '', r ? r.event.title : '', r ? r.event.date : '', res.notes.join('; ')]);
    }
    var opts = { asOf: today(), events: chosenIds() }, gs = GENDERS[S.gender];
    renderCounting();
    function who(p, res, disc, g) {
      return '<span class="qa-sel-g">' + (g === 'M' ? 'M' : 'F') + '</span> <a class="qa-sel-name" href="athlete.html?athlete=' + encodeURIComponent(p.key) + '&disc=' + disc + '">' + esc(p.name) + '</a>' +
        '<br><span class="ig-muted">' + esc([p.club, res.age != null ? 'age ' + res.age + ' in ' + SR.POLICY_YEAR : ''].filter(Boolean).join(' · ')) + '</span>' +
        (res.notes.length ? '<br><span class="qa-sel-warn" title="' + esc(res.flags.join(' · ')) + '">' + esc(res.notes.join(' · ')) + '</span>' : '');
    }
    function where(c) { var r = c.cand.record; return link(r.event.title, DATA.roundUrl(r)) + '<br><span class="ig-muted">' + esc(c.cand.label + ' · ' + monthText(r.event.date)) + '</span>'; }
    function vals(c) {
      return c.parts.map(function (pt) { return '<span class="ig-muted">' + esc(pt.short) + '</span> ' + SR.fmt(pt.unit, pt.have); }).join('<br>') +
        (c.hits > 1 ? '<br><span class="qa-sel-hits">&times;' + c.hits + ' hits</span>' : '');
    }
    // A band's marks on its heading: one set (a gender chosen) or men's and women's.
    function marks(band) { return '<span class="qa-sel-marks">' + gs.map(function (g) { return (gs.length > 1 ? g + ' ' : '') + SR.standardText(band, g); }).join(' · ') + '</span>'; }
    function table(rows) { return '<div class="ig-table-wrap"><table class="qa-sel-table"><colgroup><col class="qa-sel-c1"><col class="qa-sel-c2"><col class="qa-sel-c3"></colgroup>' + rows + '</table></div>'; }
    // Folds: open to start with; open / closed kept while filters change.
    function fold(key, title, body, cls) {
      key = S.set + ':' + key;
      return '<details class="qa-sel-group' + (cls ? ' ' + cls : '') + '" data-fold="' + esc(key) + '"' + (S.open[key] !== false ? ' open' : '') + '><summary>' + title + '</summary>' + body + '</details>';
    }
    function count(n) { return ' <span class="ig-muted">' + n + '</span>'; }
    var html = '';
    Q.DISC_ORDER.forEach(function (disc) {
      if (!people.some(function (p) { return p.records.some(function (r) { return r.disc === disc; }); })) return;
      // One list per gender shown; bands are shared, so rows join up band by band, men first.
      var lists = gs.map(function (g) { return { g: g, L: SR.listFor(people, S.set, disc, g, opts) }; }).filter(function (x) { return x.L; });
      if (!lists.length) return;
      var set = lists[0].L.set;
      function rowsFor(band) {
        var out = [];
        lists.forEach(function (x) { x.L.groups.forEach(function (gr) { if (gr.band === band) gr.rows.forEach(function (r) { out.push({ g: x.g, r: r }); }); }); });
        return out;
      }
      function bandFold(band) {
        var rows = rowsFor(band); if (!rows.length) return '';
        var name = band.name.length === 1 ? 'Band ' + band.name : SR.bandName(band);
        return fold(disc + ':b:' + SR.bandName(band) + SR.agesLabel(band.ages), esc(name) + count(rows.length) + ' ' + marks(band),
          table(rows.map(function (x) {
            var b = x.r.result.best;
            csvRow(disc, SR.bandName(band), x.g, x.r.person, x.r.result, b.check, b.doubles ? SR.doublesWords(b.doubles) : '');
            return '<tr><td>' + who(x.r.person, x.r.result, disc, x.g) + '</td><td>' + vals(b.check) + (b.doubles ? '<br><span class="qa-sel-warn">' + esc(SR.doublesWords(b.doubles)) + '</span>' : '') + '</td><td>' + where(b.check) + '</td></tr>';
          }).join('')));
      }
      var inner = '', hit = 0;
      lists.forEach(function (x) { x.L.groups.forEach(function (gr) { hit += gr.rows.length; }); });
      if (set.kind === 'team') {
        // Teams: a fold per age group; its title gives the entry count for each gender shown.
        var by = S.cutoff ? 'by AGC' : 'so far';
        var ents = lists.map(function (x) { return { g: x.g, E: SR.entriesFor(people, S.set, disc, x.g, Object.assign({ cutoff: S.cutoff }, opts)) }; });
        ents[0].E.forEach(function (eg, i) {
          var bands = set.bands.filter(function (b) { return SR.agesLabel(b.ages) === eg.key; });
          var title = '<span class="qa-sel-age">' + esc(eg.key) + '</span> ' + ents.map(function (x) {
            var e = x.E[i];
            return '<span class="qa-sel-count' + (e.count ? ' on' : '') + '">' + (gs.length > 1 ? G_NAME[x.g] + ' ' : '') + e.count + ' hit ' + by +
              (e.cap ? ' &rarr; ' + e.entries + ' entr' + (e.entries === 1 ? 'y' : 'ies') : '') + '</span>';
          }).join(' ');
          var body = bands.map(bandFold).join('');
          inner += fold(disc + ':a:' + eg.key, title, body || '<p class="ig-muted">No one has hit a band yet.</p>', 'qa-sel-age-group');
        });
      } else inner += set.bands.map(bandFold).join('');
      var close = [];
      lists.forEach(function (x) { x.L.close.forEach(function (c) { close.push({ g: x.g, c: c }); }); });
      if (close.length) inner += fold(disc + ':close', 'Close' + count(close.length), table(close.map(function (x) {
        var c = x.c;
        csvRow(disc, 'Close: ' + SR.bandName(c.result.next.band), x.g, c.person, c.result, c.result.next.check, c.part.short + ' ' + SR.gapText(c.part));
        return '<tr><td>' + who(c.person, c.result, disc, x.g) + '</td><td>' + esc(SR.bandName(c.result.next.band)) + '<br><span class="qa-sel-short">&#10007; ' + esc(c.part.short) + ' ' + esc(SR.gapText(c.part)) + '</span></td><td>' + where(c.result.next.check) + '</td></tr>';
      }).join('')));
      html += fold(disc, '<span class="qa-sel-disc">' + esc(Q.DISC_NAMES[disc]) + '</span> <span class="qa-sel-count' + (hit ? ' on' : '') + '">' + hit + ' with a band</span>',
        inner || '<p class="ig-muted">No one has hit a band yet.</p>', 'qa-sel-disc-group');
    });
    $('selBody').innerHTML = html || '<p class="ig-muted">No results yet.</p>';
    $('selCsv').disabled = !S.csv.length;
    $('selCutoff').textContent = S.set.indexOf('Team') > -1 ? (S.cutoff ? 'Entry counts stop at AGC (' + dateText(S.cutoff) + ').' : 'AGC ' + SR.POLICY_YEAR + ' isn\u2019t in the event list yet: entry counts are so far.') : '';
  }

  /* ---------- counting events (editors) ----------
     Each squad / team can have its own list of events that count (the policy's nominated events). No list: every
     international division in the last 12 months counts. */
  function chosenIds() { var m = {}; Object.keys(S.chosen || {}).forEach(function (k) { m[k] = S.chosen[k].events || []; }); return m; }
  function evName(e) { var m = DATA.models[e.id], ev = m && m.Event || {}; return ev.Title || e.name || e.id; }
  function evDate(e) { var m = DATA.models[e.id], ev = m && m.Event || {}; return String(ev.StartDate || e.begin || '').slice(0, 10); }
  function renderCounting() {
    var c = S.chosen[S.set], n = c ? c.events.length : 0;
    $('selCounting').innerHTML = n ? 'Counting <b>' + n + ' event' + (n === 1 ? '' : 's') + '</b>' + (c.by ? ' chosen by ' + esc(c.by) : '') + (c.at ? ', ' + esc(dateText(c.at.slice(0, 10))) : '') :
      'Counting <b>every international event</b> in the last ' + SR.MONTHS + ' months';
    if (!S.picking) { $('selPick').classList.add('hidden'); return; }
    $('selPick').classList.remove('hidden');
    var list = S.events.slice().sort(function (a, b) { return evDate(b).localeCompare(evDate(a)); });
    $('selPickList').innerHTML = list.map(function (e) {
      var on = S.draft.indexOf(e.id) > -1;
      return '<li><label class="qa-sel-pick' + (on ? ' on' : '') + '"><input type="checkbox" data-pick="' + esc(e.id) + '"' + (on ? ' checked' : '') + '> <span>' + esc(evName(e)) +
        '</span> <span class="ig-muted">' + esc(dateText(evDate(e)) + (e.host === 'Other' ? ' · overseas' : '') + (DATA.isBook(e.id) ? ' · results book' : '')) + '</span></label></li>';
    }).join('') || '<li class="ig-muted">No events in the last ' + SR.MONTHS + ' months.</li>';
    $('selPickNote').textContent = S.draft.length ? S.draft.length + ' ticked: only these count for ' + SR.SET_SHORT[S.set].toLowerCase() + '.' : 'None ticked: every international event counts.';
  }
  function openPick() { S.picking = !S.picking; S.draft = ((S.chosen[S.set] || {}).events || []).slice(); renderCounting(); }
  function savePick() {
    var E = window.QualifyEditor; if (!E) return;
    var ids = S.draft.slice(), names = S.events.filter(function (e) { return ids.indexOf(e.id) > -1; }).map(evName);
    E.signIn().then(function () { return E.post('/qualify/decisions', { op: 'selectionEvents', by: E.name(), set: S.set, events: ids, names: names }); })
      .then(function (d) { S.chosen = d.selectionEvents || {}; S.picking = false; render(); },
        function (e) { if (!e || !e.cancelled) alert('Could not save: ' + (e && e.message || e)); });
  }

  // Download the list as it's shown (CSV, opens in Excel or Sheets).
  function download() {
    if (!S.csv.length) return;
    var head = ['Squad or team', 'Discipline', 'Band', 'Gender', 'Name', 'Club', 'Year of birth', 'Age in ' + SR.POLICY_YEAR, 'Total', 'Objective', 'DD',
      'Hits', 'Note', 'Routine', 'Event', 'Date', 'Check'];
    var text = [head].concat(S.csv).map(function (l) { return l.map(function (v) { v = String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; }).join(','); }).join('\r\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob(['\ufeff' + text], { type: 'text/csv' }));
    a.download = SR.SET_SHORT[S.set].toLowerCase().replace(/ /g, '-') + '-' + today() + '.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  }

  document.addEventListener('DOMContentLoaded', function () {
    if (!$('selView')) return;
    $('qaView').addEventListener('click', function (e) { var b = e.target.closest('[data-qview]'); if (b) setView(b.getAttribute('data-qview') === 'sel'); });
    $('selView').addEventListener('click', function (e) {
      var b = e.target.closest('[data-sel-set],[data-sel-gender]'); if (!b) return;
      if (b.hasAttribute('data-sel-set')) { S.set = b.getAttribute('data-sel-set'); S.draft = ((S.chosen[S.set] || {}).events || []).slice(); }
      else S.gender = b.getAttribute('data-sel-gender');
      render();
    });
    $('selCsv').addEventListener('click', download);
    $('selEvents').addEventListener('click', openPick);
    $('selPickList').addEventListener('change', function (e) {
      var id = e.target.getAttribute('data-pick'); if (!id) return;
      S.draft = S.draft.filter(function (x) { return x !== id; }); if (e.target.checked) S.draft.push(id);
      renderCounting();
    });
    $('selPickSave').addEventListener('click', savePick);
    $('selPickAll').addEventListener('click', function () { S.draft = []; renderCounting(); });
    $('selPickCancel').addEventListener('click', function () { S.picking = false; renderCounting(); });
    $('selView').addEventListener('toggle', function (e) { var k = e.target.getAttribute && e.target.getAttribute('data-fold'); if (k) S.open[k] = e.target.open; }, true);
    var p = new URLSearchParams(location.search);
    // ?disc= (from an athlete's page): start with that discipline open.
    if (/^(TRP|DMT|TUM)$/.test(p.get('disc') || '')) S.open[S.set + ':' + p.get('disc')] = true;
    if (SR.SET_IDS.indexOf(p.get('set')) > -1) S.set = p.get('set');
    filters();
    if (p.get('view') === 'selection') setView(true);
  });
})();
