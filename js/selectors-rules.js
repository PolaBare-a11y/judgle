/* ==========================================================================
   SELECTORS RULES - pure functions, no page code. Used by selectors.html and by the node tests (tests/selectors-run.js).

   How are scores tracking? Senior individual trampoline at World Cups and World Championships: what it took to reach the
   semi-final (Qualification 2) and final, the best Australian results, and where Gymnastics Australia's selection scores sit.
   Groups of routines only: no athlete is named.
   The routines and the semi-final and final levels come from js/analysis-rules.js. GA's scores come from SETS in
   js/selection-rules.js, so new scores are only typed in there.

   Needs js/analysis-rules.js and js/selection-rules.js loaded first (and what they need).

   EDIT HERE:
     CYCLE_FROM   the start of this Olympic cycle (also when the new DD values began)
     OLYMPIC      the events that count towards each Olympic Games
     COMING       this year's senior events, for the list of what's next (dates as in EVENTS, js/alloc-rules.js)
     POINTS       World Cup points by place (World Gymnastics Trampoline World Cup Rules 2025-2028, Article 16)
   Sources for OLYMPIC: Olympic Qualification System LA 2028 Trampoline (12 May 2026) and its World Cup appendix; for Paris 2024,
   the World Cups listed by European Gymnastics in March 2024. The three World Cups for February to April 2028 aren't named yet.
   ========================================================================== */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var R = root.AnalysisRules || (node ? require('./analysis-rules.js') : null);
  var SR = root.SelectionRules || (node ? require('./selection-rules.js') : null);

  var CYCLE_FROM = '2025-01-01';
  var OLYMPIC = [
    { games: 'Paris 2024', from: '2023-07-01', to: '2024-04-30', cups: ['Coimbra', 'Palm Beach', 'Varna', 'Baku', 'Cottbus'] },
    { games: 'LA 2028', from: '2027-05-01', to: '2028-04-30', cups: ['Baku', 'Metz', 'Riccione'] }
  ];
  var COMING = [
    { name: 'Baku World Cup', begin: '2027-05-28', end: '2027-05-30' },
    { name: 'Metz World Cup', begin: '2027-06-11', end: '2027-06-13' },
    { name: 'Riccione World Cup', begin: '2027-10-01', end: '2027-10-03' },
    { name: 'Cottbus World Cup', begin: '2027-10-08', end: '2027-10-10' },
    { name: 'World Championships', begin: '2027-11-10', end: '2027-11-13' }
  ];
  var POINTS = [60, 55, 50, 44, 38, 32, 28, 25, 22, 21, 20, 19, 18, 17, 16, 15, 14, 13, 12, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];

  // The numbers on offer: GA sets a total, an objective score (DD + ToF + HD) and a DD.
  var MEASURES = [
    { id: 'total', label: 'Total', name: 'Routine total' }, { id: 'obj', label: 'Objective', name: 'Objective score (DD + ToF + HD)' }, { id: 'dd', label: 'DD', name: 'DD' },
    { id: 'tof', label: 'ToF', name: 'Time of flight' }, { id: 'e', label: 'E', name: 'Execution' }, { id: 'hd', label: 'HD', name: 'HD' }
  ];
  function measure(id) { return MEASURES.filter(function (m) { return m.id === id; })[0] || MEASURES[0]; }

  /* ---------- events ---------- */
  var SPANS = [['12m', 'Last 12 months'], ['cycle', 'This Olympic cycle'], ['all', 'All years']];
  function yearBefore(today) { return (+today.slice(0, 4) - 1) + today.slice(4); }
  // World Cups and World Championships in date order, from the start of the span.
  function eventsIn(events, span, today) {
    var from = span === '12m' ? yearBefore(today) : span === 'all' ? '' : CYCLE_FROM;
    return R.seriesEvents(events, 'intl').filter(function (e) { return (e.begin || '') >= from; });
  }
  // The Olympic Games an event counts towards, or ''. Worlds: the one in the window. World Cups: only the ones listed.
  function olympic(ev) {
    var k = R.kindOf(ev), hit = OLYMPIC.filter(function (o) {
      return (ev.begin || '') >= o.from && ev.begin <= o.to && (k === 'worlds' || (k === 'wcup' && o.cups.some(function (c) { return (ev.name || '').indexOf(c) > -1; })));
    })[0];
    return hit ? hit.games : '';
  }
  function coming(today) { return COMING.filter(function (e) { return e.end >= today; }).map(function (e) { return { name: e.name, begin: e.begin, end: e.end, games: olympic(e) }; }); }

  /* ---------- one event, one gender. rows: every senior routine of it (every round), from AnalysisRules.routines ---------- */
  function athletes(rows) {
    var by = {};
    rows.forEach(function (r) {
      var a = by[r.who] = by[r.who] || { who: r.who, aus: r.aus, Q1: null, Q2: null, F: null }, k = r.round;
      if (k === 'T') return;
      if (a[k] == null || r.v.total > a[k]) a[k] = r.v.total;
    });
    return Object.keys(by).map(function (k) { return by[k]; }).filter(function (a) { return a.Q1 != null || a.Q2 != null || a.F != null; });
  }
  // Places over the whole competition: finalists by the final, then the other semi-finalists by Qualification 2, then everyone else
  // by their better routine. Equal scores share a place. -> { who: place }
  function places(rows) {
    var list = athletes(rows).map(function (a) { return { who: a.who, tier: a.F != null ? 0 : a.Q2 != null ? 1 : 2, v: a.F != null ? a.F : a.Q2 != null ? a.Q2 : a.Q1 }; });
    list.sort(function (a, b) { return a.tier - b.tier || b.v - a.v; });
    var out = {}; list.forEach(function (a, i) { var p = list[i - 1]; out[a.who] = p && p.tier === a.tier && p.v === a.v ? out[p.who] : i + 1; });
    return out;
  }
  function points(place) { return place ? POINTS[place - 1] || 0 : 0; }
  // Where a total would have placed in the first round of qualification (by each athlete's better routine). -> { place, of }
  function wouldPlace(rows, score) {
    var q = athletes(rows).filter(function (a) { return a.Q1 != null; });
    return { place: q.filter(function (a) { return a.Q1 > score + 1e-9; }).length + 1, of: q.length };
  }
  // How one event went. best: the best Australian number in a complete qualification routine. place: the best Australian place.
  // entered / toSemi / toFin: how many Australians. gapSemi, gapFin: best less the level.
  function event(rows, m) {
    var t = R.trend(rows, m, 'Q1'), here = R.pick(rows, { round: 'Q1' }), aus = R.pick(rows, { who: 'aus' }), pl = places(rows), mine = athletes(aus);
    var place = mine.map(function (a) { return pl[a.who]; }).sort(function (a, b) { return a - b; })[0] || null, best = t.aus ? t.aus.max : null;
    function through(k) { return mine.filter(function (a) { return aus.some(function (r) { return r.who === a.who && r[k]; }); }).length; }
    return { world: R.describe(here, m.id), rows: here, semi: t.semi, fin: t.fin, p75: t.p75, nSemi: t.nSemi, nFin: t.nFin, all: t.all, best: best, place: place, entered: mine.length, toSemi: through('semi'), toFin: through('fin'),
      gapSemi: best != null && t.semi != null ? best - t.semi : null, gapFin: best != null && t.fin != null ? best - t.fin : null };
  }

  /* ---------- GA's scores ---------- */
  var SETS = [['snrTeam', 'Senior team'], ['snrSquad', 'Senior squad'], ['none', 'Hide']];
  var SHORT = { 'Podium': 'P', 'Podium Ready': 'PR', 'Podium Potential': 'PP', 'Developing Senior': 'Dev' };
  // The bands of a team or squad, highest first, without the ones for one age only. -> [{ name, k: short name, v: { total, obj, dd } }]
  // Double mini and tumbling (disc) have a total and a DD for both passes, and no objective score.
  function bands(set, sex, disc) {
    var s = SR.setFor(set, disc || 'TRP'); if (!s) return [];
    return s.bands.filter(function (b) { return !b.ages; }).map(function (b) { var x = b[sex === 'M' ? 'M' : 'W']; return { name: b.name, k: SHORT[b.name] || b.name, v: x.length > 2 ? { total: x[0], obj: x[1], dd: x[2] } : { total: x[0], dd: x[1] } }; });
  }
  function scoresYear() { var y = /20\d\d/.exec(SR.SCORES_FROM); return y ? y[0] : ''; }

  // The events on show in a few numbers, for one gender. list: [event(rows, total)]
  // Each count is out of the events an Australian entered that had that round (some World Cups go straight to a final).
  // -> { all: events, entered: events with an Australian, n: of those, with a semi-final, nFin: with a final, semi, fin: how many had an Australian in it,
  //      and the lowest and highest of: best, and cutSemi and cutFin at every event } or null
  function headline(list) {
    var got = list.filter(function (r) { return r.semi != null || r.fin != null; }); if (!got.length) return null;
    function range(k) { var v = got.map(function (r) { return r[k]; }).filter(function (x) { return x != null; }); return v.length ? [Math.min.apply(null, v), Math.max.apply(null, v)] : null; }
    function count(k) { return got.filter(function (r) { return r[k] > 0; }).length; }
    var ours = got.filter(function (r) { return r.entered > 0; });
    function held(k) { return ours.filter(function (r) { return r[k] != null; }).length; }
    return { all: got.length, entered: ours.length, n: held('semi'), nFin: held('fin'), semi: count('toSemi'), fin: count('toFin'), best: range('best'), cutSemi: range('semi'), cutFin: range('fin') };
  }
  function ordinal(n) { var t = n % 100; return n + (t > 10 && t < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th'); }

  var API = { CYCLE_FROM: CYCLE_FROM, OLYMPIC: OLYMPIC, COMING: COMING, POINTS: POINTS, MEASURES: MEASURES, SPANS: SPANS, SETS: SETS, measure: measure, eventsIn: eventsIn, olympic: olympic, coming: coming,
    places: places, points: points, wouldPlace: wouldPlace, event: event, bands: bands, scoresYear: scoresYear, headline: headline, ordinal: ordinal };
  if (node) module.exports = API;
  else root.SelectorsRules = API;
})(this);
