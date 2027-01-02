/* ==========================================================================
   SQUAD RULES - pure functions, no page code. Used by squad.html and by the node tests (tests/squad-run.js).

   One row per athlete in the senior national squad, for each discipline: how they compare with what it took to reach the semi-final and
   final of a World Cup or World Championships.

   Double mini and tumbling: one score is a ROUND, both passes added together, with the DD of both. That is how qualification is decided
   (checked on the results books: both passes put the right athletes through, the better pass alone doesn't) and how GA's scores are set.
   E is what is left of the total after DD, so any landing penalty (CJP) is already off it. Finals of one pass each aren't a round.

   The main number is their usual score: the middle one of their complete routines. Checked on every World Cup and World Championships
   from 2022 to 2026 (tools/selectors-check). With Australian events counted too, as here, our athletes matched it at their next one 48%
   of the time and were usually level with it. They matched the average of their best three 17% of the time, and their best routine 10%.
   A best (or best three) also grows with the number of routines it is picked from, so it isn't fair between athletes.
   Double mini: matched 44% of the time at the next World Cup or Worlds (36 results) and 47% at the next event of any kind (133).
   Tumbling: 38% (only 16 results) and 43% (76). Their best round: 6% to 28%.

   What counts: complete routines (10 skills) or rounds (both passes complete) in international stream divisions, every round, finals
   and team finals too. Not the 1st trampoline routine of the younger age groups, which doesn't carry a full DD.
   Who is in the squad is private (kept by the proxy worker, /squad/...): never in this repo.

   Reads the athletes made by js/athlete-rules.js (analyse). Needs analysis-rules.js, selection-rules.js, selectors-rules.js and
   qualify-rules.js loaded first (and what they need).

   EDIT HERE:
     ENOUGH  fewer complete routines than this and the usual score is marked *
     SPANS   how far back the results go
     DISCS   each discipline: parts (compared with the semi-finalists and finalists, one by one), together (the graphs every athlete has on
             the opening view) and homeE (how much higher E usually is at Australian events than overseas, for the same athletes in the
             same year, from tools/selectors-check)
   ========================================================================== */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var R = root.AnalysisRules || (node ? require('./analysis-rules.js') : null);
  var SR = root.SelectionRules || (node ? require('./selection-rules.js') : null);
  var L = root.SelectorsRules || (node ? require('./selectors-rules.js') : null);
  var Q = root.QualifyRules || (node ? require('./qualify-rules.js') : null);

  var ENOUGH = 3;
  var SPANS = [['12m', 'Last 12 months'], ['cycle', 'This Olympic cycle']];
  var BOTH = [{ id: 'total', label: 'Total', name: 'Total of both passes' }, { id: 'dd', label: 'DD', name: 'DD of both passes' }, { id: 'e', label: 'E', name: 'Execution of both passes, after any landing penalty' }];
  // homeE: trampoline from 14 athletes (27 athlete years), double mini 17 (36), tumbling 12 (18), 2022 to 2026
  var DISCS = [
    { id: 'TRP', name: 'Trampoline', one: 'routine', many: 'routines', measures: L.MEASURES, parts: ['dd', 'tof', 'e', 'hd'], together: ['total', 'dd', 'tof'], homeE: 0.7 },
    { id: 'DMT', name: 'Double mini', one: 'round', many: 'rounds', measures: BOTH, parts: ['dd', 'e'], together: ['total', 'dd'], homeE: 0.8 },
    { id: 'TUM', name: 'Tumbling', one: 'round', many: 'rounds', measures: BOTH, parts: ['dd', 'e'], together: ['total', 'dd'], homeE: 0.7 }
  ];
  function disc(id) { return DISCS.filter(function (d) { return d.id === id; })[0] || DISCS[0]; }
  function measure(d, id) { return disc(d).measures.filter(function (m) { return m.id === id; })[0] || disc(d).measures[0]; }
  var IDS = ['total', 'obj', 'dd', 'tof', 'e', 'hd'];

  /* ---------- the squad list, as typed or pasted ----------
     One athlete a line. A line with Trampoline, Double mini or Tumbling starts that discipline, and one with Men or Women sets the gender
     for the names under it ("Senior Women DMT" does both). Names before any discipline are trampoline. Rows copied from Gymnastics
     Australia's squad page work too: the club, the state and the heading row are left out.
     -> { athletes: [{ n, g, d: discipline }], left: [lines left out] } */
  var SEX_WORD = { men: 'M', male: 'M', m: 'M', women: 'F', female: 'F', f: 'F' };
  var DISC_WORD = [['DMT', /\bdouble[\s-]*mini(?:[\s-]*tramp(?:oline)?)?\b|\bdmt\b/], ['TUM', /\btumbling\b|\btum\b/], ['TRP', /\btrampoline\b|\btramp\b|\btrp\b|\btra\b/]];
  var FILLER = /^(?:senior|snr|national|squads?|teams?|gymnastics|individual|20\d\d)$/;
  var TITLES = /^(?:name|club|state|athlete)s?(?:\s+(?:name|club|state))*$/i, STATE = /^(?:ACT|NSW|NT|QLD|SA|TAS|VIC|WA)$/i;
  var CLUB = /\b(?:gym\w*|clubs?|trampolin\w*|cent(?:re|er)|school|pcyc|ymca|aquatics?|sports?|academy|inc|t-jets)\b/i;
  // A line made only of heading words -> { d, g }, '' for what it doesn't say. Anything else -> null
  function heading(line) {
    var t = line.toLowerCase().replace(/['\u2019]s\b/g, ''), d = DISC_WORD.filter(function (w) { return w[1].test(t); })[0], g = '';
    if (d) t = t.replace(d[1], ' ');
    var words = t.split(/[^a-z0-9]+/).filter(Boolean);
    return words.every(function (w) { g = SEX_WORD[w] || g; return SEX_WORD[w] || FILLER.test(w); }) ? { d: d ? d[0] : '', g: g } : null;
  }
  function parseList(text) {
    var d = 'TRP', g = '', seen = {}, out = { athletes: [], left: [] };
    String(text || '').split(/\r?\n/).forEach(function (raw) {
      var line = raw.replace(/^[\s\u2022*\u00b7-]+|^\s*\d+[.)]\s+/g, '').split('\t')[0].trim(); if (!line) return;
      var h = heading(line); if (h) { if (h.d) { d = h.d; g = h.g; } else g = h.g || g; return; }
      if (TITLES.test(line) || STATE.test(line)) return;
      var name = line.split(/\s*[,(]|\s+[-\u2013\u2014]\s+/)[0].replace(/\s+/g, ' ').trim(), key = Q.nameKey(name);
      if (CLUB.test(name) || key.split(' ').length < 2 || /\d/.test(name)) { out.left.push(line); return; }
      if (seen[d + key]) return; seen[d + key] = 1;
      out.athletes.push({ n: name, g: g, d: d });
    });
    return out;
  }
  // The list back as text, with every heading in place, so there is somewhere to type the next name. An athlete saved without a discipline is trampoline.
  function listText(athletes) {
    return DISCS.map(function (d) {
      function names(g) { return athletes.filter(function (a) { return (a.d || 'TRP') === d.id && (a.g || '') === g; }).map(function (a) { return a.n; }); }
      return [[d.name].concat(names('')).join('\n'), ['Men'].concat(names('M')).join('\n'), ['Women'].concat(names('F')).join('\n')].join('\n\n');
    }).join('\n\n');
  }

  /* ---------- finding an athlete's results ---------- */
  function counted(p, d) { return p.records.filter(function (r) { return r.disc === d && SR.counts(r); }).length; }
  function australian(p) { return p.alp || p.nations.indexOf('AUS') > -1; }
  // a: { n, k, d }. people: AthleteRules.analyse(...).people. k: the record an editor picked, when the name wasn't enough.
  // Results can sit under two records when an event was entered without a year of birth. Here the names are known athletes, so records
  // with the same name are read together unless their years of birth differ or an editor marked them "not the same" (notSame: [[key, key]]).
  // -> { person or null, near: [people with a similar name], joined: how many records, twins: true when another athlete has the same name }
  function find(people, a, notSame) {
    var d = a.d || 'TRP', key = Q.nameKey(a.n), ours = people.filter(australian), hit = null, apart = {};
    (notSame || []).forEach(function (p) { apart[Q.pairKey(p[0], p[1])] = 1; });
    if (a.k) { hit = people.filter(function (p) { return p.key === a.k || (p.mergedFrom || []).some(function (m) { return m.key === a.k; }); })[0] || null; if (hit) key = Q.nameKey(hit.name); }
    var same = ours.filter(function (p) { return Q.nameKey(p.name) === key; }).sort(function (x, y) { return counted(y, d) - counted(x, d); });
    hit = hit || same[0];
    if (!hit) {
      var w = a.n.split(' '), typed = { given: w.slice(0, -1).join(' '), surname: w[w.length - 1] }, seen = {};
      return { person: null, joined: 0, twins: false, near: ours.filter(function (p) { var k = Q.nameKey(p.name); if (seen[k] || !counted(p, d) || !Q.nearNames(typed, p)) return false; seen[k] = 1; return true; }).slice(0, 3) };
    }
    var yob = hit.yob, others = same.filter(function (p) { return p !== hit && counted(p, d); }), mine = [], twins = false;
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
  // Both passes of one double mini or tumbling round, added. null when there are none, or for a final of one pass.
  // -> { complete: both passes done, v: { total, dd, e: the total less DD } }
  function round(r) {
    var two = r.routines.filter(function (x) { return x.n <= 2 && x.kind !== 6; }); if (!two.length || (r.phase === 'F' && two.length < 2)) return null;
    function sum(k) { return two.reduce(function (s, x) { return s + x[k]; }, 0); }
    var total = sum('mark') / 1000, dd = sum('dd') / 10;
    return { complete: two.length === 2 && two.every(function (x) { return x.complete; }), v: { total: round2(total), dd: round2(dd), e: round2(total - dd) } };
  }
  // o: { disc, from, to (dates, either can be left out), intl: World Cups and World Championships only }
  // -> [{ ev, title, begin, round, who (as in AnalysisRules.routines), complete, aus: true, v: { total, obj, dd, tof, e, hd } }], oldest first
  function routines(person, o) {
    var out = [], disc = o.disc || 'TRP';
    person.records.forEach(function (r) {
      var d = r.event.date; if (r.disc !== disc || !SR.counts(r) || !d || (o.from && d < o.from) || (o.to && d >= o.to)) return;
      var k = R.kindOf({ name: r.event.title }); if (o.intl && k !== 'wcup' && k !== 'worlds') return;
      var at = { ev: r.event.id, title: r.event.title, begin: d, who: r.comp.id + '|' + r.aid, team: !!r.team, aus: true };
      if (disc !== 'TRP') { var b = round(r); if (b) out.push(Object.assign(at, b, { round: r.team ? 'Team final' : r.phase === 'Q' ? 'Qualification' : r.stage })); return; }
      r.routines.forEach(function (x) {
        if (r.phase === 'Q' && !r.senior && !r.single && x.n === 1) return;
        var obj = SR.objective(x);
        out.push(Object.assign({}, at, { round: r.team ? 'Team final' : ROUND[x.kind] || r.stage, complete: x.complete,
          v: { total: x.mark / 1000, obj: obj == null ? null : obj / 1000, dd: x.dd / 10, tof: x.tof ? x.tof / 1000 : null, e: x.e / 10, hd: x.hd ? x.hd / 100 : null } }));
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

  // Event Analysis has a row for each pass. Here both passes of qualification become one row; the semi-final pass stays as it is, for the places.
  function rounds(rows) {
    var by = {}, out = [];
    rows.forEach(function (r) {
      if (r.round === 'Q2') out.push(r);
      if (r.round !== 'Q1') return;
      var k = r.ev + '|' + r.who, q = by[k]; if (!q) { q = by[k] = Object.assign({}, r, { passes: 0, single: true, top: true, v: { total: 0, dd: 0, e: 0 } }); out.push(q); }
      q.passes++; q.complete = q.complete && r.complete; q.v.total = round2(q.v.total + r.v.total); q.v.dd = round2(q.v.dd + r.v.dd); q.v.e = round2(q.v.total - q.v.dd);
    });
    out.forEach(function (q) { if (q.passes) q.complete = q.complete && q.passes === 2; });
    return out;
  }
  // What it took at one event, for one gender. rows: its senior routines or passes (AnalysisRules.routines), every round.
  // Double mini and tumbling: the semi-final is one pass, so where there is one, the final's level is what three in four finalists scored over
  // both passes in qualification. With no semi-final it is the lowest total that got through, like the semi-final's.
  // -> { rows, n: { semi, fin }: how many got through, v: { total: { semi, fin }, dd: ... } } or null
  function level(rows, d) {
    var one = (d || 'TRP') === 'TRP', v = {}, n = {};
    if (!one) rows = R.pick(rounds(rows), { round: 'Q1' });
    if (!rows.length) return null;
    var held = rows.some(function (r) { return r.semi; }), noCut = one || !held ? null : rows.map(function (r) { return Object.assign({}, r, { single: false }); });
    disc(d).measures.forEach(function (m) {
      var t = R.levels(rows, m, 'Q1'); v[m.id] = { semi: t.semi, fin: noCut ? R.levels(noCut, m, 'Q1').fin : t.fin };
      if (m.id === 'total') n = { semi: t.nSemi, fin: t.nFin };
    });
    return { rows: rows, n: n, v: v };
  }
  // Places over the whole competition (SelectorsRules.places). Double mini and tumbling finalists have none here: Final 1 or Final 2 says it.
  function places(rows, d) {
    if ((d || 'TRP') === 'TRP') return L.places(rows);
    var all = rounds(rows), fin = {}; all.forEach(function (r) { if (r.fin) fin[r.who] = 1; });
    var pl = L.places(all.concat(Object.keys(fin).map(function (w) { return { who: w, round: 'F', v: { total: 0 } }; })));
    Object.keys(fin).forEach(function (w) { delete pl[w]; });
    return pl;
  }
  function gap(u, lv, id, k) { var x = lv && lv.v[id][k]; return u && u.v[id] != null && x != null ? round2(u.v[id] - x) : null; }

  // Everything in one athlete's row. rows, before: their routines in the period, and in the year before it (or null).
  // usual: see above. best: their highest complete total, and bestSemi: whether that would have made the semi-final (or the final, with no semi-final).
  // change: the usual score against the year before, only when both have enough routines.
  function row(rows, before, lv, d) {
    var u = usual(rows), p = before ? usual(before) : null, short = null, top = u ? Math.max.apply(null, rows.filter(function (r) { return r.complete; }).map(function (r) { return r.v.total; })) : null;
    var to = lv && lv.v.total.semi == null && lv.v.total.fin != null ? 'fin' : 'semi';      // an event with no semi-final: compared with the finalists
    var parts = disc(d).parts.map(function (id) { return { id: id, usual: u ? u.v[id] : null, semi: gap(u, lv, id, 'semi'), fin: gap(u, lv, id, 'fin') }; });
    parts.forEach(function (x) { if (x[to] != null && x[to] < -0.004 && (!short || x[to] < short[to])) short = x; });
    return { rows: rows, usual: u, best: top, bestSemi: top != null && !!lv && lv.v.total[to] != null && top >= lv.v.total[to] - 0.0004, done: rows.filter(function (r) { return r.complete; }).length, started: rows.length, semi: gap(u, lv, 'total', 'semi'), fin: gap(u, lv, 'total', 'fin'),
      change: u && p && u.n >= ENOUGH && p.n >= ENOUGH ? round2(u.v.total - p.v.total) : null, parts: parts, to: to, short: short ? short.id : null, place: u && lv ? L.wouldPlace(lv.rows, u.v.total) : null };
  }
  // The furthest individual round they reached at each event, finals of one pass included. -> { event id: round }
  function reached(person, d) {
    var out = {};
    person.records.forEach(function (r) {
      if (r.disc !== d || r.team || !SR.counts(r)) return;
      r.routines.forEach(function (x) { var k = ROUND[x.kind] || r.stage; if (FAR.indexOf(k) > FAR.indexOf(out[r.event.id])) out[r.event.id] = k; });
    });
    return out;
  }
  // Their events, newest first. places: { event id: { who: place } } for the World Cups and World Championships among them. far: from reached.
  // -> [{ ev, title, begin, best, done, started, got: the furthest individual round, place }]
  var FAR = ['Qualification', 'Quarter-final', 'Semi-final', 'Final 1', 'Final', 'Final 2'];
  function events(rows, places, far) {
    var by = {}, out = [];
    rows.forEach(function (r) {
      var e = by[r.ev]; if (!e) { e = by[r.ev] = { ev: r.ev, title: r.title, begin: r.begin, best: null, done: 0, started: 0, got: (far && far[r.ev]) || '', place: null }; out.push(e); }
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

  var API = { ENOUGH: ENOUGH, SPANS: SPANS, DISCS: DISCS, disc: disc, measure: measure, parseList: parseList, listText: listText, find: find, round: round, routines: routines, usual: usual, rounds: rounds, level: level, places: places, row: row, reached: reached, events: events, headline: headline, period: period };
  if (node) module.exports = API;
  else root.SquadRules = API;
})(this);
