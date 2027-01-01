/* ==========================================================================
   SELECTORS (selectors.html)
   How are scores tracking? Senior trampoline at World Cups and World Championships: our results on the spread graph, what it
   took to reach the semi-final and final over time, and where GA's selection scores sit. No athlete is named.
   Rules in js/selectors-rules.js. Events, graphs and copying are shared with Event Analysis (js/analysis-shared.js).
   The choices are kept in the address, so a link opens the same view.
   ========================================================================== */
(function () {
  'use strict';
  var R = window.AnalysisRules, L = window.SelectorsRules, X = window.AnalysisShared;
  var $ = function (id) { return document.getElementById(id); };
  var esc = JudgleUtils.escapeHtml, KEY = X.KEY;
  var STORE = X.store(), run = 0, last = null;

  var S = { sex: '', span: 'cycle', ga: 'snrTeam', m: 'total', marks: ['semi', 'fin'], lines: ['semi', 'fin', 'best'] };
  var DEFAULTS = JSON.parse(JSON.stringify(S)), LISTS = ['marks', 'lines'];
  var LINES = [['all', 'Median', 'lAll'], ['semi', 'Semi-final', 'lSemi'], ['fin', 'Final', 'lFin'], ['best', 'Our best', 'lBest']];

  function today() { return new Date().toISOString().slice(0, 10); }
  function status(text, cls) { $('statusText').textContent = text; $('liveDot').className = 'ig-dot' + (cls ? ' ' + cls : ''); }
  function known(list, id) { return list.some(function (x) { return (x.id || x[0]) === id; }); }

  /* ---------- the address: only what differs from the start ---------- */
  function readAddress() {
    var q = new URLSearchParams(location.search);
    Object.keys(DEFAULTS).forEach(function (k) { if (q.has(k)) S[k] = LISTS.indexOf(k) > -1 ? q.get(k).split(',').filter(function (x) { return x && x !== 'none'; }) : q.get(k); });
    if (S.sex !== 'M' && S.sex !== 'F') S.sex = '';
    if (!known(L.SPANS, S.span)) S.span = DEFAULTS.span;
    if (!known(L.SETS, S.ga)) S.ga = DEFAULTS.ga;
    if (!known(L.MEASURES, S.m)) S.m = DEFAULTS.m;
  }
  function address() {
    var q = new URLSearchParams(), proxy = new URLSearchParams(location.search).get('proxy');
    if (proxy) q.set('proxy', proxy);
    Object.keys(DEFAULTS).forEach(function (k) { var v = String(S[k]); if (v !== String(DEFAULTS[k])) q.set(k, v || 'none'); });
    var s = q.toString().replace(/%2C/g, ',');
    return location.pathname + (s ? '?' + s : '');
  }

  /* ---------- small helpers ---------- */
  function sexes() { return R.SEXES.filter(function (s) { return !S.sex || s[0] === S.sex; }); }
  function seg(id, attr, value) {
    Array.prototype.forEach.call($(id).querySelectorAll('button'), function (b) { var on = b.getAttribute('data-' + attr) === value; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); });
  }
  function range(v) { return v ? v[0] === v[1] ? R.fmt(v[0]) : R.fmt(v[0]) + ' to ' + R.fmt(v[1]) : '-'; }
  function tag(games) { return games ? ' <span class="se-og">' + esc(games) + '</span>' : ''; }
  // rows: [{ ev, cells: [{ text, small, cls }] }], the event first in each
  function table(title, head, rows) {
    return '<h3 class="an-sex">' + esc(title) + '</h3><div class="ig-table-wrap an-table"><table><thead><tr>' + head.map(function (h) { return '<th scope="col">' + esc(h[0]) + (h[1] ? '<small>' + esc(h[1]) + '</small>' : '') + '</th>'; }).join('') + '</tr></thead><tbody>' +
      rows.map(function (r) {
        return '<tr><td>' + esc(R.shortName(r.ev)) + tag(L.olympic(r.ev)) + '</td>' + r.cells.map(function (c) { return '<td' + (c.cls ? ' class="' + c.cls + '"' : '') + '>' + esc(c.text) + (c.small ? '<small>' + esc(c.small) + '</small>' : '') + '</td>'; }).join('') + '</tr>';
      }).join('') + '</tbody></table></div>';
  }
  function forEmail(title, head, rows) {
    return { title: title, head: head.map(function (h) { return h[0] + (h[1] ? ' ' + h[1] : ''); }), rows: rows.map(function (r) { return [R.shortName(r.ev)].concat(r.cells.map(function (c) { return c.text + (c.small ? ' (' + c.small + ')' : ''); })); }) };
  }

  /* ---------- drawing the page ---------- */
  function show() {
    var mine = ++run;
    seg('sexSeg', 'sex', S.sex);
    $('spanSel').innerHTML = L.SPANS.map(function (s) { return X.option(s[0], s[1], s[0] === S.span); }).join('');
    $('gaSel').innerHTML = L.SETS.map(function (s) { return X.option(s[0], s[1], s[0] === S.ga); }).join('');
    $('measureSeg').innerHTML = L.MEASURES.map(function (x) { return '<button type="button" data-m="' + x.id + '"' + (x.id === S.m ? ' class="on"' : '') + ' aria-pressed="' + (x.id === S.m) + '">' + esc(x.label) + '</button>'; }).join('');
    history.replaceState(null, '', address());
    var evs = L.eventsIn(STORE.events, S.span, today()), ids = evs.map(function (e) { return e.id; });
    road();
    STORE.need(ids, function (text) { status(text, 'wait'); }).then(function (rows) {
      if (mine !== run) return;                     // something else was chosen while this loaded
      var said = STORE.ready(ids); status(said[0], said[1]); X.hideTip();
      rows = R.pick(rows, { disc: 'TRP', group: 'SEN' });
      var m = L.measure(S.m), total = L.measure('total');
      // One list per gender: each event's rows, its numbers for the chosen measure, and its totals.
      var per = sexes().map(function (s) {
        return { sex: s[0], title: s[1], bands: L.bands(S.ga, s[0]), list: evs.map(function (e) {
          var mineRows = R.pick(rows, { evs: [e.id], sex: s[0] }); return { ev: e, rows: mineRows, r: L.event(mineRows, m), t: m.id === 'total' ? null : L.event(mineRows, total) };
        }).filter(function (x) { return x.r.world; }) };
      }).filter(function (p) { return p.list.length; });
      ['nowCard', 'spreadCard', 'trackCard', 'tableCard', 'gaCard'].forEach(function (id) { $(id).classList.toggle('hidden', !per.length); });
      if (!per.length) return;
      now(per); spread(per, m); track(per, m); results(per, m); ga(per);
    });
  }

  function now(per) {
    $('now').innerHTML = per.map(function (p) {
      var h = L.headline(p.list.map(function (x) { return x.t || x.r; })); if (!h) return '';
      function line(key, text, v) { return '<div><dt>' + KEY[key] + ' ' + text + '</dt><dd>' + range(v) + '</dd></div>'; }
      return '<div class="se-tile"><h3>' + esc(p.title) + '</h3><p class="se-big"><b>' + h.semi + ' of ' + h.n + '</b> events we made the semi-final</p><p class="se-big se-mid"><b>' + h.fin + ' of ' + h.nFin + '</b> events we made the final</p><dl>' +
        (h.entered < h.all ? '<div><dt>Events we entered</dt><dd>' + h.entered + ' of ' + h.all + '</dd></div>' : '') +
        line('home', 'Our best', h.best) + line('semi', 'Semi-final cut-off', h.cutSemi) + line('fin', 'Final cut-off', h.cutFin) + '</dl></div>';
    }).join('');
  }

  // GA's scores for the number on show. Only the total, objective score and DD have one.
  function guides(p, m) { return p.bands.filter(function (b) { return b.v[m.id] != null; }).map(function (b) { return { k: b.k, v: b.v[m.id], name: b.name }; }); }
  function gaName() { return 'GA ' + L.scoresYear() + ' ' + (L.SETS.filter(function (s) { return s[0] === S.ga; })[0] || ['', ''])[1].toLowerCase(); }

  var LEVEL_TEXT = 'On Total, that is the lowest score that got through. On the other numbers it is what three in four of those who got through reached.';
  function spread(per, m) {
    var any = per.some(function (p) { return guides(p, m).length; });
    $('spreadNote').textContent = 'Each dot is one complete qualification routine. Green dots are Australians. S and F mark what it took to reach the semi-final and the final. ' + LEVEL_TEXT + (any ? ' The dashed grey lines are GA\u2019s scores.' : '') + R.scaleText(m) + ' Tap a row for its numbers.';
    $('markChips').innerHTML = X.chips([['semi', 'Semi-final cut-off', 'semi'], ['fin', 'Final cut-off', 'fin']], S.marks, 'mark');
    $('spreadLegend').innerHTML = [['aus', 'Australian'], ['dot', 'Everyone else']].concat(any ? [['guide', gaName()]] : [])
      .map(function (k) { return '<span>' + KEY[k[0]] + esc(k[1]) + '</span>'; }).join('');
    $('spread').innerHTML = '';
    X.strips($('spread'), per.map(function (p) {
      var g = guides(p, m);
      return { title: p.title, guides: g, note: g.map(function (x) { return x.k + ' ' + x.v.toFixed(1); }).join('  \u00b7  '), rows: p.list.map(function (x) {
        var r = x.r, og = L.olympic(x.ev);
        return { label: R.shortName(x.ev) + (og ? ' \u00b7 ' + og : ''), d: r.world, rows: r.rows, aus: true, lv: { p75: r.p75, semi: r.semi, fin: r.fin, nSemi: r.nSemi, nFin: r.nFin },
          value: r.best == null ? 'No Australian' : 'Our best ' + R.fmt(r.best), more: [r.entered ? 'Australians: ' + r.entered + ' entered, ' + (r.nSemi ? r.toSemi + ' in the semi-final, ' : '') + r.toFin + ' in the final' : 'No Australians entered'].concat(r.best == null ? [] : ['Our best ' + R.fmt(r.best)]) };
      }) };
    }), m, { stat: 'median', unit: 'routines', marks: S.marks, quiet: true });
  }

  function track(per, m) {
    var any = per.some(function (p) { return guides(p, m).length; }), names = {}; LINES.forEach(function (l) { names[l[0]] = l[1]; });
    $('trackTitle').textContent = 'Tracking: ' + m.label;
    $('trackNote').textContent = 'What it took at each event, and our best there. ' + LEVEL_TEXT + (any ? ' The dashed lines straight across are GA\u2019s scores: when the yellow line is above one, that score wouldn\u2019t have made the semi-final.' : '') + ' Events are in date order, evenly spaced. Tap the graph for the numbers.';
    $('lineChips').innerHTML = X.chips(LINES, S.lines, 'line');
    $('track').innerHTML = '';
    var show = LINES.map(function (l) { return l[0]; }).filter(function (id) { return S.lines.indexOf(id) > -1; });
    var rule = { dd: [R.DD_RULE_FROM, 'New DD values'], hd: [window.AthleteRules.HD_WORLD_RULE_FROM, 'Harsher HD'] }[m.id];
    per.forEach(function (p) {
      X.lineChart($('track'), p.title, p.list.map(function (x) {
        return { label: R.shortName(x.ev) + (L.olympic(x.ev) ? ' (' + L.olympic(x.ev) + ')' : ''), tick: R.shortName(x.ev, true).replace(/ World Cup$/, ''), strong: R.kindOf(x.ev) === 'worlds', year: R.yearOf(x.ev), begin: x.ev.begin, v: { all: x.r.all, semi: x.r.semi, fin: x.r.fin, best: x.r.best } };
      }), show, m, { stat: 'median', names: names, ends: { all: 'Median', semi: 'Semi', fin: 'Final', best: 'Ours' }, rule: rule, guides: guides(p, m) });
    });
  }

  function results(per, m) {
    var head = [['Event'], ['Our best'], ['Place'], ['To semi'], ['To final']], mail = [], evs = [], used = [];
    function gap(v, n, of) { return { text: R.fmtGap(v), small: of ? n + ' of ' + of : '', cls: v == null ? '' : Math.round(v * 100) >= 0 ? 'se-up' : '' }; }
    var NO_SEMI = { text: '-', small: 'none held' };      // straight from qualification to the final
    $('tableTitle').textContent = 'Our results: ' + m.label;
    $('results').innerHTML = per.map(function (p) {
      var rows = p.list.map(function (x) {
        var r = x.r; if (evs.indexOf(x.ev) < 0) evs.push(x.ev); used = used.concat(r.rows);
        return { ev: x.ev, cells: [{ text: R.fmt(r.best) }, { text: r.place ? L.ordinal(r.place) : '-', small: r.place && R.kindOf(x.ev) === 'wcup' ? L.points(r.place) + ' pts' : '' }, r.nSemi ? gap(r.gapSemi, r.toSemi, r.entered) : NO_SEMI, gap(r.gapFin, r.toFin, r.entered)] };
      });
      mail.push(forEmail(p.title + ': our results, ' + m.label, head, rows));
      return table(p.title, head, rows);
    }).join('');
    var warn = R.warnings('TRP', evs, [m.id === 'obj' ? 'total' : m.id]);
    $('warnings').innerHTML = warn.map(function (w) { return '<p class="an-warn"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i><span>' + esc(w) + '</span></p>'; }).join('');
    var note = R.notes({ disc: 'TRP', round: 'Q1', who: 'all', events: evs, rows: used, levels: ['semi', 'fin'] });
    note.inc.push('Our best: the best Australian number from a complete qualification routine. Place: the best Australian place at the end of the competition');
    note.inc.push('To semi and To final: our best less the score that got through, then how many of our athletes made it');
    last = { title: 'Senior trampoline: how are scores tracking?', sections: mail, note: { inc: note.inc, not: note.not, warn: warn } };
  }

  function ga(per) {
    var on = per.some(function (p) { return p.bands.length; }); $('gaCard').classList.toggle('hidden', !on); if (!on) return;
    $('gaTitle').textContent = 'Where GA\u2019s ' + L.scoresYear() + (S.ga === 'snrSquad' ? ' squad' : ' team') + ' scores place';
    $('gaNote').textContent = 'Where each total would have placed in the first round of qualification, counting each athlete\u2019s better routine. Green is inside the number who went to the semi-final (or to the final, at an event with no semi-final). It is a guide: each country has a limit, so the last one through isn\u2019t always 24th.';
    $('ga').innerHTML = per.map(function (p) {
      var head = [['Event']].concat(p.bands.map(function (b) { return [b.k, b.v.total.toFixed(1)]; }), [['Semi']]), rows = p.list.map(function (x) {
        return { ev: x.ev, cells: p.bands.map(function (b) { var w = L.wouldPlace(x.rows, b.v.total); return { text: L.ordinal(w.place), cls: w.place <= (x.r.nSemi || x.r.nFin) ? 'se-up' : '' }; }).concat([x.r.nSemi ? { text: 'top ' + x.r.nSemi } : { text: '-', small: 'final ' + x.r.nFin }]) };
      });
      last.sections.push(forEmail(p.title + ': where the ' + gaName() + ' scores would have placed', head, rows));
      return table(p.title, head, rows);
    }).join('') + (S.ga === 'snrSquad' ? '<p class="ig-muted an-key">P Podium \u00b7 PR Podium Ready \u00b7 PP Podium Potential \u00b7 Dev Developing Senior</p>' : '');
  }

  function road() {
    var list = L.coming(today()); $('roadCard').classList.toggle('hidden', !list.length);
    function d(x, o) { return new Date(x + 'T00:00:00Z').toLocaleDateString('en-AU', Object.assign({ timeZone: 'UTC' }, o)); }
    $('road').innerHTML = list.map(function (e) {
      var same = e.begin.slice(0, 7) === e.end.slice(0, 7), year = e.end.slice(0, 4) === today().slice(0, 4) ? {} : { year: 'numeric' },
        when = (same ? d(e.begin, { day: 'numeric' }) : d(e.begin, { day: 'numeric', month: 'short' })) + '\u2013' + d(e.end, Object.assign({ day: 'numeric', month: 'short' }, year));
      return '<li><span class="se-when">' + esc(when) + '</span><span>' + esc(e.name) + '</span>' + (e.games ? '<span class="se-og">' + 'Olympic qualifier</span>' : '') + '</li>';
    }).join('');
  }

  /* ---------- taps ---------- */
  function flip(key, id) { S[key] = S[key].indexOf(id) > -1 ? S[key].filter(function (x) { return x !== id; }) : S[key].concat([id]); show(); }
  function on(id, attr, act) { $(id).addEventListener('click', function (e) { var b = e.target.closest('[data-' + attr + ']'); if (b) act(b.getAttribute('data-' + attr)); }); }
  document.addEventListener('DOMContentLoaded', function () {
    readAddress();
    on('sexSeg', 'sex', function (v) { S.sex = v; show(); }); on('measureSeg', 'm', function (v) { S.m = v; show(); });
    on('markChips', 'mark', function (v) { flip('marks', v); }); on('lineChips', 'line', function (v) { flip('lines', v); });
    $('spanSel').addEventListener('change', function () { S.span = this.value; show(); });
    $('gaSel').addEventListener('change', function () { S.ga = this.value; show(); });
    $('btnCopy').addEventListener('click', function () {
      if (last) X.copy(R.emailCopy(last.title, last.sections, last.note), function () { X.copied($('btnCopy'), 'Copied'); status('Copied', 'ok'); }, function () { status('Couldn\u2019t copy: press and hold the table to copy it', 'err'); });
    });
    $('btnLink').addEventListener('click', function () { X.copyText(location.origin + address(), function () { X.copied($('btnLink'), ''); status('Link copied', 'ok'); }, function () { status('Couldn\u2019t copy the link', 'err'); }); });
    document.addEventListener('click', function (e) { if (!e.target.closest('.an-chart')) X.hideTip(); });
    var w = window.innerWidth; window.addEventListener('resize', function () { if (window.innerWidth !== w) { w = window.innerWidth; if (STORE.events.length) show(); } });
    status('Loading events...', 'wait');
    STORE.load().then(show);
  });
})();
