/* ==========================================================================
   SQUAD RULES - pure functions, no page code. Used by squad.html and by the node tests (tests/squad-run.js).

   One row per athlete in the national squad, senior individual trampoline: how they compare with what it took to reach the
   semi-final and final of a World Cup or World Championships.

   The main number is their usual score: the middle one of their complete routines. Checked on every World Cup and World Championships
   from 2022 to 2026 (tools/selectors-check). With Australian events counted too, as here, our athletes matched it at their next one 48%
   of the time and were usually level with it. They matched the average of their best three 17% of the time, and their best routine 10%.
   A best (or best three) also grows with the number of routines it is picked from, so it isn't fair between athletes.

   What counts: complete routines (10 skills) in international stream divisions, every round, finals and team finals too. Not the
   1st routine of the younger age groups, which doesn't carry a full DD.
   Who is in the squad is private (kept by the proxy worker, /squad/...): never in this repo.

   Reads the athletes made by js/athlete-rules.js (analyse). Needs analysis-rules.js, selection-rules.js, selectors-rules.js and
   qualify-rules.js loaded first (and what they need).

   EDIT HERE:
     ENOUGH  fewer complete routines than this and the usual score is marked *
     HOME_E  how much higher E usually is at Australian events than overseas, for the same athletes in the same year
     SPANS   how far back the results go
     PARTS   the parts compared with the semi-finalists and finalists, one by one
     TOGETHER   the graphs every athlete has on the opening view
   ========================================================================== */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var R = root.AnalysisRules || (node ? require('./analysis-rules.js') : null);
  var SR = root.SelectionRules || (node ? require('./selection-rules.js') : null);
  var L = root.SelectorsRules || (node ? require('./selectors-rules.js') : null);
  var Q = root.QualifyRules || (node ? require('./qualify-rules.js') : null);

  var ENOUGH = 3;
  var HOME_E = 0.7;         // 14 athletes, 27 athlete years, 2022 to 2026 (tools/selectors-check)
  var SPANS = [['12m', 'Last 12 months'], ['cycle', 'This Olympic cycle']];
  var PARTS = ['dd', 'tof', 'e', 'hd'];
  var TOGETHER = ['total', 'dd', 'tof'];
  var IDS = ['total', 'obj', 'dd', 'tof', 'e', 'hd'];

  /* ---------- the squad list, as typed or pasted ----------
     One athlete a line. A line with Men or Women sets the gender for the names under it. Rows copied from Gymnastics Australia's squad
     page work too: the club, the state and the heading row are left out. -> { athletes: [{ n, g }], left: [lines left out] } */
  var HEADING = /^(?:(?:senior|snr|national|squad)\s+)*(men|women|male|female|m|f)(?:['\u2019]s)?(?:\s+(?:senior|squad|team))?\s*:?$/i;
  var TITLES = /^(?:name|club|state|athlete)s?(?:\s+(?:name|club|state))*$|^trampoline$/i, STATE = /^(?:ACT|NSW|NT|QLD|SA|TAS|VIC|WA)$/i;
  var CLUB = /\b(?:gym\w*|clubs?|trampolin\w*|cent(?:re|er)|school|pcyc|ymca|aquatics?|sports?|academy|inc|t-jets)\b/i;
  function parseList(text) {
    var g = '', seen = {}, out = { athletes: [], left: [] };
    String(text || '').split(/\r?\n/).forEach(function (raw) {
      var line = raw.replace(/^[\s\u2022*\u00b7-]+|^\s*\d+[.)]\s+/g, '').split('\t')[0].trim(); if (!line) return;
      var h = HEADING.exec(line); if (h) { g = /^(men|male|m)$/i.test(h[1]) ? 'M' : 'F'; return; }
      if (TITLES.test(line) || STATE.test(line)) return;
      var name = line.split(/\s*[,(]|\s+[-\u2013\u2014]\s+/)[0].replace(/\s+/g, ' ').trim(), key = Q.nameKey(name);
      if (CLUB.test(name) || key.split(' ').length < 2 || /\d/.test(name)) { out.left.push(line); return; }
      if (seen[key]) return; seen[key] = 1;
      out.athletes.push({ n: name, g: g });
    });
    return out;
  }
  function listText(athletes) {
    return [['M', 'Men'], ['F', 'Women'], ['', '']].map(function (s) {
      var l = athletes.filter(function (a) { return (a.g || '') === s[0]; }); return l.length ? (s[1] ? [s[1]] : []).concat(l.map(function (a) { return a.n; })).join('\n') : '';
    }).filter(Boolean).join('\n\n');
  }

  /* ---------- finding an athlete's results ---------- */
  function trpCount(p) { return p.records.filter(function (r) { return r.disc === 'TRP' && SR.counts(r); }).length; }
  function australian(p) { return p.alp || p.nations.indexOf('AUS') > -1; }
  // a: { n, k }. people: AthleteRules.analyse(...).people. k: the record an editor picked, when the name wasn't enough.
  // Results can sit under two records when an event was entered without a year of birth. Here the names are known athletes, so records
  // with the same name are read together unless their years of birth differ or an editor marked them "not the same" (notSame: [[key, key]]).
  // -> { person or null, near: [people with a similar name], joined: how many records, twins: true when another athlete has the same name }
  function find(people, a, notSame) {
    var key = Q.nameKey(a.n), ours = people.filter(australian), hit = null, apart = {};
    (notSame || []).forEach(function (p) { apart[Q.pairKey(p[0], p[1])] = 1; });
    if (a.k) { hit = people.filter(function (p) { return p.key === a.k || (p.mergedFrom || []).some(function (m) { return m.key === a.k; }); })[0] || null; if (hit) key = Q.nameKey(hit.name); }
    var same = ours.filter(function (p) { return Q.nameKey(p.name) === key; }).sort(function (x, y) { return trpCount(y) - trpCount(x); });
    hit = hit || same[0];
    if (!hit) {
      var w = a.n.split(' '), typed = { given: w.slice(0, -1).join(' '), surname: w[w.length - 1] }, seen = {};
      return { person: null, joined: 0, twins: false, near: ours.filter(function (p) { var k = Q.nameKey(p.name); if (seen[k] || !trpCount(p) || !Q.nearNames(typed, p)) return false; seen[k] = 1; return true; }).slice(0, 3) };
    }
    var yob = hit.yob, others = same.filter(function (p) { return p !== hit && trpCount(p); }), mine = [], twins = false;
    others.sort(function (x, y) { return !x.yob - !y.yob; }).forEach(function (p) {
      if ((yob && p.yob && p.yob !== yob) || apart[Q.pairKey(p.key, hit.key)]) { twins = true; return; }
      yob = yob || p.yob; mine.push(p);
    });
    if (!mine.length) return { person: hit, joined: 1, near: [], twins: twins };
    return { person: Object.assign({}, hit, { yob: yob, gender: hit.gender || mine.map(function (p) { return p.gender; }).filter(Boolean)[0] || null, records: mine.reduce(function (l, p) { return l.concat(p.records); }, hit.records) }),
      joined: mine.length + 1, near: [], twins: twins };
  }

  /* ---------- an athlete's routines ---------- */
  var ROUND = { 0: 'Qualification', 6: 'Semi-final', 3: 'Final', 8: 'Final 1', 7: 'Final 2', 1: 'Quarter-final', 2: 'Semi-final', 4: 'Team semi-final', 5: 'Team final' };
  function round2(v) { return Math.round(v * 1000) / 1000; }
  // o: { from, to (dates, either can be left out), intl: World Cups and World Championships only }
  // -> [{ ev, title, begin, round, who (as in AnalysisRules.routines), complete, aus: true, v: { total, obj, dd, tof, e, hd } }], oldest first
  function routines(person, o) {
    var out = [];
    person.records.forEach(function (r) {
      var d = r.event.date; if (r.disc !== 'TRP' || !SR.counts(r) || !d || (o.from && d < o.from) || (o.to && d >= o.to)) return;
      var k = R.kindOf({ name: r.event.title }); if (o.intl && k !== 'wcup' && k !== 'worlds') return;
      r.routines.forEach(function (x) {
        if (r.phase === 'Q' && !r.senior && !r.single && x.n === 1) return;
        var obj = SR.objective(x);
        out.push({ ev: r.event.id, title: r.event.title, begin: d, round: r.team ? 'Team final' : ROUND[x.kind] || r.stage, who: r.comp.id + '|' + r.aid, team: !!r.team, complete: x.complete, aus: true,
          v: { total: x.mark / 1000, obj: obj == null ? null : obj / 1000, dd: x.dd / 10, tof: x.tof ? x.tof / 1000 : null, e: x.e / 10, hd: x.hd ? x.hd / 100 : null } });
      });
    });
    return out.sort(function (a, b) { return a.begin.localeCompare(b.begin); });
  }
  // Their usual score: the middle of their complete routines, for the total and for each part by itself (so the parts don't quite add up to
  // the total). -> { n: complete routines, v: { total, obj, dd, tof, e, hd } } or null
  function usual(rows) {
    var done = rows.filter(function (r) { return r.complete; }), v = {}; if (!done.length) return null;
    IDS.forEach(function (id) { var d = R.describe(done, id); v[id] = d ? round2(d.median) : null; });
    return { n: done.length, v: v };
  }

  // What it took at one event, for one gender. rows: its senior routines (AnalysisRules.routines), every round.
  // -> { rows, n: { semi, fin }: how many got through, v: { total: { semi, fin }, dd: ... } } or null
  function level(rows) {
    if (!rows.length) return null;
    var v = {}, n = {};
    IDS.forEach(function (id) { var t = R.levels(rows, L.measure(id), 'Q1'); v[id] = { semi: t.semi, fin: t.fin }; if (id === 'total') n = { semi: t.nSemi, fin: t.nFin }; });
    return { rows: rows, n: n, v: v };
  }
  function gap(u, lv, id, k) { var x = lv && lv.v[id][k]; return u && u.v[id] != null && x != null ? round2(u.v[id] - x) : null; }

  // Everything in one athlete's row. rows, before: their routines in the period, and in the year before it (or null).
  // usual: see above. best: their highest complete total, and bestSemi: whether that would have made the semi-final (or the final, with no semi-final).
  // change: the usual score against the year before, only when both have enough routines.
  function row(rows, before, lv) {
    var u = usual(rows), p = before ? usual(before) : null, short = null, top = u ? Math.max.apply(null, rows.filter(function (r) { return r.complete; }).map(function (r) { return r.v.total; })) : null;
    var to = lv && lv.v.total.semi == null && lv.v.total.fin != null ? 'fin' : 'semi';      // an event with no semi-final: compared with the finalists
    var parts = PARTS.map(function (id) { return { id: id, usual: u ? u.v[id] : null, semi: gap(u, lv, id, 'semi'), fin: gap(u, lv, id, 'fin') }; });
    parts.forEach(function (x) { if (x[to] != null && x[to] < -0.004 && (!short || x[to] < short[to])) short = x; });
    return { rows: rows, usual: u, best: top, bestSemi: top != null && !!lv && lv.v.total[to] != null && top >= lv.v.total[to] - 0.0004, done: rows.filter(function (r) { return r.complete; }).length, started: rows.length, semi: gap(u, lv, 'total', 'semi'), fin: gap(u, lv, 'total', 'fin'),
      change: u && p && u.n >= ENOUGH && p.n >= ENOUGH ? round2(u.v.total - p.v.total) : null, parts: parts, to: to, short: short ? short.id : null, place: u && lv ? L.wouldPlace(lv.rows, u.v.total) : null };
  }
  // Their events, newest first. places: { event id: { who: place } } for the World Cups and World Championships among them.
  // -> [{ ev, title, begin, best, done, started, got: the furthest individual round, place }]
  var FAR = ['Qualification', 'Quarter-final', 'Semi-final', 'Final 1', 'Final', 'Final 2'];
  function events(rows, places) {
    var by = {}, out = [];
    rows.forEach(function (r) {
      var e = by[r.ev]; if (!e) { e = by[r.ev] = { ev: r.ev, title: r.title, begin: r.begin, best: null, done: 0, started: 0, got: '', place: null }; out.push(e); }
      e.started++; if (r.complete) { e.done++; if (e.best == null || r.v.total > e.best) e.best = r.v.total; }
      if (!r.team && FAR.indexOf(r.round) > FAR.indexOf(e.got)) e.got = r.round;
      if (places && places[r.ev] && places[r.ev][r.who]) e.place = places[r.ev][r.who];
    });
    return out.reverse();
  }

  // In a few numbers, for one gender. list: [row] -> { n: athletes, semi, fin: how many are at or above that level on their usual score }
  function headline(list) {
    function at(k) { return list.filter(function (r) { return r[k] != null && r[k] >= -0.0004; }).length; }
    return { n: list.length, semi: at('semi'), fin: at('fin') };
  }

  /* ---------- periods ---------- */
  function yearBefore(d) { return (+d.slice(0, 4) - 1) + d.slice(4); }
  // -> { from, before: [from, to] of the year before, or null }
  function period(span, today) { var y = yearBefore(today); return span === 'cycle' ? { from: L.CYCLE_FROM, before: null } : { from: y, before: [yearBefore(y), y] }; }

  var API = { ENOUGH: ENOUGH, HOME_E: HOME_E, SPANS: SPANS, PARTS: PARTS, TOGETHER: TOGETHER, parseList: parseList, listText: listText, find: find, routines: routines, usual: usual, level: level, row: row, events: events, headline: headline, period: period };
  if (node) module.exports = API;
  else root.SquadRules = API;
})(this);
