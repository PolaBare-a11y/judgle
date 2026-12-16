/* ==========================================================================
   SELECTION RULES - pure functions, no page code. Used by athlete.html (Selection card)
   and by the node tests (tests/selection-run.js).

   Checks an athlete's results against Gymnastics Australia squad and team selection scores and gives, for each
   squad or team: the best band hit, and the next band up with a tick or cross for each part.
   Spec: docs/selection-spec.md.

   A band is hit only when every part is met in the SAME routine (TRP) or the same round (DMT / TUM):
     TRP      total score, objective score (DD + ToF + HD) and DD
     DMT/TUM  total of both passes and their combined DD (complete passes only)
   Only international stream divisions count (AGC and NCC international divisions, World Cups, World Championships,
   World Games, WAGC / Junior Worlds). Levels rounds never count. Time of flight stays in the TRP total.

   Reads the records made by js/athlete-rules.js (needs athlete-rules.js and qualify-rules.js loaded first in the page).

   Units follow Sporttech: scores in thousandths, DD in tenths, ToF in ms (= thousandths), HD in hundredths.
   Standards below are written in points, as in the policies.

   EDIT HERE when the policies change:
     SCORES_FROM   which policies the numbers come from (shown on the page)
     POLICY_YEAR   the year ages are worked out for (age = POLICY_YEAR - year of birth)
     MONTHS        results counted: this many months back from today
     AGC_DATE      team entry counts stop at this date (YYYY-MM-DD, AGC's first day). null: found from the event list
                   (an Australian Championships / AGC event in POLICY_YEAR), and until then the count is "so far"
     ENTRY_CAP     most entries per gender, discipline and age group (junior teams)
     SETS          each squad / team: disciplines, ages, and its bands (highest first). above: a set that, once a band of it
                   is hit, takes the athlete out of this one (in the Senior squad = not listed for the Junior squad)
   ========================================================================== */
(function (root) {
  'use strict';

  var SCORES_FROM = '2026 GA selection policies (placeholder until the 2027 policies are out)';
  var POLICY_YEAR = 2027;
  var MONTHS = 12;
  var AGC_DATE = null;
  var ENTRY_CAP = { jnrTeam: 4 };
  var AGC_NAME = /australian (gymnastics |gymsports )?championships|\bAGC\b/i;

  // Parts of a band. TRP: [total, objective, DD]; DMT / TUM: [total, DD].
  var PARTS = {
    TRP: [{ id: 'total', label: 'Total', short: 'Total', unit: 'score' }, { id: 'obj', label: 'Objective', short: 'Obj', unit: 'score' }, { id: 'dd', label: 'DD', short: 'DD', unit: 'dd' }],
    DMT: [{ id: 'total', label: 'Total', short: 'Total', unit: 'score' }, { id: 'dd', label: 'DD', short: 'DD', unit: 'dd' }]
  };
  PARTS.TUM = PARTS.DMT;

  // A band: { name, ages: [lo, hi] or null (any age the set allows), M: [...], W: [...], score: 'one' | 'two', doubles }
  //   score 'one' (TRP default): each complete voluntary routine (qualification or final) on its own.
  //   score 'two' (TRP): 1st + 2nd routine of the same qualification round added (total and objective), DD of the higher.
  //   DMT / TUM: always both passes of one round.
  //   doubles '*' a double somersault in at least one pass, '**' in each pass (tumbling): results can't show this.
  function B(name, ages, m, w, extra) { var b = { name: name, ages: ages, M: m, W: w }; for (var k in extra || {}) b[k] = extra[k]; return b; }

  var SETS = [
    { id: 'snrSquad', name: 'Senior National Squad', kind: 'squad', discs: ['TRP'], ages: [17, null], bands: [
      B('Podium', null, [60.5, 44.0, 17.3], [55.7, 39.6, 14.5]),
      B('Podium Ready', null, [59.5, 43.3, 17.1], [54.5, 38.8, 14.3]),
      B('Podium Potential', null, [58.0, 43.0, 16.6], [53.5, 37.9, 13.5]),
      B('Developing Senior', null, [55.5, 41.0, 15.6], [52.5, 36.5, 13.0]),
      B('Developing 19/22', [19, 22], [54.5, 40.0, 15.0], [52.0, 36.0, 12.0]),
      B('Developing 17/18', [17, 18], [53.5, 39.0, 14.0], [51.0, 35.0, 11.0])
    ] },
    { id: 'snrSquad', name: 'Senior National Squad', kind: 'squad', discs: ['DMT'], ages: [17, null], bands: [
      B('Senior', null, [52.0, 15.2], [48.0, 11.2]),
      B('Senior 19/21', [19, 21], [50.5, 14.0], [47.5, 10.8]),
      B('Senior 17/18', [17, 18], [49.5, 12.8], [47.0, 10.4])
    ] },
    { id: 'snrSquad', name: 'Senior National Squad', kind: 'squad', discs: ['TUM'], ages: [17, null], bands: [
      B('Senior', null, [45.5, 11.6], [43.0, 9.1]),
      B('Senior 19/21', [19, 21], [42.5, 8.9], [41.0, 7.5]),
      B('Senior 17/18', [17, 18], [41.0, 7.5], [40.5, 7.2])
    ] },
    { id: 'jnrSquad', name: 'Junior National Squad', kind: 'squad', above: 'snrSquad', discs: ['TRP'], ages: [11, 22], bands: [
      B('Junior 18/22', [18, 22], [53.0, 37.0, 12.0], [50.0, 34.4, 10.4]),
      B('Junior 15/17', [15, 17], [51.0, 36.0, 11.0], [49.0, 33.2, 9.7]),
      B('Junior 13/14', [13, 14], [50.0, 35.0, 10.0], [48.0, 31.8, 8.8]),
      B('Team Future 12/15', [11, 15], [47.0, 32.0, 8.5], [46.0, 30.3, 7.8])
    ] },
    { id: 'jnrSquad', name: 'Junior National Squad', kind: 'squad', above: 'snrSquad', discs: ['DMT'], ages: [11, 22], bands: [
      B('Junior 18/22', [18, 22], [48.5, 11.6], [46.5, 9.6]),
      B('Junior 15/17', [15, 17], [47.0, 10.4], [45.5, 8.4]),
      B('Junior 13/14', [13, 14], [46.0, 9.2], [45.0, 8.0]),
      B('Team Future 12/15', [11, 15], [45.0, 8.1], [44.0, 6.8])
    ] },
    { id: 'jnrSquad', name: 'Junior National Squad', kind: 'squad', above: 'snrSquad', discs: ['TUM'], ages: [11, 22], bands: [
      B('Junior 18/22', [18, 22], [42.5, 8.9], [40.5, 7.2]),
      B('Junior 15/17', [15, 17], [41.0, 7.5], [40.5, 7.2]),
      B('Junior 13/14', [13, 14], [40.0, 7.1], [40.0, 6.9]),
      B('Team Future 12/15', [11, 15], [39.5, 6.5], [39.5, 6.5])
    ] },
    { id: 'snrTeam', name: 'Senior team (World Cups, Worlds)', kind: 'team', discs: ['TRP'], ages: [17, null], bands: [
      B('A', null, [59.4, 44.0, 17.9], [54.5, 40.2, 14.5]),
      B('B', null, [56.8, 42.5, 16.8], [53.6, 39.0, 13.7]),
      B('C', null, [55.0, 40.5, 15.5], [52.5, 36.5, 12.5])
    ] },
    { id: 'snrTeam', name: 'Senior team (World Cups, Worlds)', kind: 'team', discs: ['DMT'], ages: [17, null], bands: [
      B('A', null, [55.0, 18.0], [50.0, 13.0]), B('B', null, [53.0, 17.0], [48.0, 12.0]), B('C', null, [51.5, 15.5], [47.0, 11.0])
    ] },
    { id: 'snrTeam', name: 'Senior team (World Cups, Worlds)', kind: 'team', discs: ['TUM'], ages: [17, null], bands: [
      B('A', null, [53.0, 17.0], [49.0, 13.0]), B('B', null, [49.0, 14.0], [45.0, 10.0]), B('C', null, [46.5, 11.5], [43.0, 8.0])
    ] },
    // Junior teams: Junior Worlds 15-16, WAGC 11-12, 13-14 and 17-21. Each age group has its own A / B / C.
    { id: 'jnrTeam', name: 'Junior team (WAGC, Junior Worlds)', kind: 'team', discs: ['TRP'], ages: [11, 21], bands: [
      B('A', [17, 21], [56.0, 39.5, 14.5], [52.5, 35.0, 12.5]), B('B', [17, 21], [54.4, 37.4, 12.4], [49.8, 33.0, 10.0]), B('C', [17, 21], [52.4, 36.4, 11.4], [48.3, 32.3, 9.1]),
      B('A', [15, 16], [99.0, 64.5, 14.0], [94.8, 61.3, 12.3], { score: 'two' }), B('B', [15, 16], [92.9, 61.4, 11.4], [90.8, 56.5, 10.0], { score: 'two' }), B('C', [15, 16], [91.8, 59.3, 10.3], [88.8, 55.1, 9.1], { score: 'two' }),
      B('A', [13, 14], [96.9, 62.4, 12.4], [93.4, 57.8, 10.8], { score: 'two' }), B('B', [13, 14], [91.8, 59.3, 10.3], [88.8, 55.1, 9.1], { score: 'two' }), B('C', [13, 14], [88.7, 55.7, 8.7], [85.7, 53.5, 8.0], { score: 'two' }),
      B('A', [11, 12], [94.9, 59.4, 11.4], [90.8, 56.5, 10.0], { score: 'two' }), B('B', [11, 12], [88.7, 55.7, 8.7], [85.7, 53.5, 8.0], { score: 'two' }), B('C', [11, 12], [86.7, 53.0, 8.0], [84.2, 52.3, 7.3], { score: 'two' })
    ] },
    { id: 'jnrTeam', name: 'Junior team (WAGC, Junior Worlds)', kind: 'team', discs: ['DMT'], ages: [11, 21], bands: [
      B('A', [17, 21], [52.0, 16.0], [47.0, 11.0]), B('B', [17, 21], [50.0, 14.0], [46.0, 10.0]), B('C', [17, 21], [48.0, 12.0], [45.0, 9.0]),
      B('A', [15, 16], [50.0, 14.0], [47.0, 11.0]), B('B', [15, 16], [48.0, 12.0], [46.0, 10.0]), B('C', [15, 16], [46.5, 10.5], [45.0, 9.0]),
      B('A', [13, 14], [48.0, 12.0], [46.0, 10.0]), B('B', [13, 14], [47.0, 11.0], [45.0, 9.0]), B('C', [13, 14], [45.0, 9.0], [44.0, 8.0]),
      B('A', [11, 12], [47.0, 11.0], [45.0, 9.0]), B('B', [11, 12], [45.0, 9.0], [44.0, 8.0]), B('C', [11, 12], [44.0, 8.0], [43.0, 7.0])
    ] },
    { id: 'jnrTeam', name: 'Junior team (WAGC, Junior Worlds)', kind: 'team', discs: ['TUM'], ages: [11, 21], bands: [
      B('A', [17, 21], [48.5, 13.5], [45.0, 10.0], { doubles: '**' }), B('B', [17, 21], [47.0, 12.0], [44.0, 9.0], { doubles: '**' }), B('C', [17, 21], [44.0, 9.0], [42.5, 7.5], { doubles: '**' }),
      B('A', [15, 16], [47.0, 12.0], [44.0, 9.0], { doubles: '**' }), B('B', [15, 16], [44.0, 9.0], [43.0, 8.0], { doubles: '**' }), B('C', [15, 16], [42.5, 7.5], [42.0, 7.0], { doubles: { M: '**', W: '*' } }),
      B('A', [13, 14], [44.0, 9.0], [43.0, 8.0], { doubles: '**' }), B('B', [13, 14], [42.5, 7.5], [42.0, 7.0], { doubles: { M: '**', W: '*' } }), B('C', [13, 14], [41.5, 6.5], [41.0, 6.0], { doubles: { M: '**', W: '*' } }),
      B('A', [11, 12], [42.5, 7.5], [42.0, 7.0], { doubles: '**' }), B('B', [11, 12], [41.5, 6.5], [41.0, 6.0], { doubles: '*' }), B('C', [11, 12], [41.0, 6.0], [40.5, 5.5])
    ] }
  ];

  function n(v) { return typeof v === 'number' && isFinite(v) ? v : 0; }
  // Policy points -> Sporttech units.
  function raw(unit, v) { return unit === 'dd' ? Math.round(v * 10) : Math.round(v * 1000); }
  function fmt(unit, v) { return v == null ? '-' : unit === 'dd' ? (v / 10).toFixed(1) : (v / 1000).toFixed(3); }

  // Does a round count? International stream divisions only (and overseas WGYM events, whose rounds may not name one).
  function counts(r) {
    if (r.source) return r.source.kind === 'intl';
    return !!(r.event && (r.event.overseas || r.event.world));
  }
  // Objective score of one routine (thousandths): DD + ToF + HD. null when ToF or HD isn't published.
  function objective(x) { return x.tof && x.hd ? n(x.dd) * 100 + n(x.tof) + n(x.hd) * 10 : null; }

  // Everything a record can offer, for one scoring method. -> [{ record, label, v: { total, obj, dd } }]
  function candidates(r, disc, method) {
    if (r.disc !== disc || !counts(r)) return [];
    var ok = r.routines.filter(function (x) { return x.complete; }), out = [];
    function by(k) { return ok.filter(function (x) { return x.n === k; })[0]; }
    if (disc === 'TRP') {
      if (method === 'two') {
        if (r.phase !== 'Q' || r.senior || r.single) return [];
        var r1 = by(1), r2 = by(2);
        if (!r1 || !r2) return [];
        var o1 = objective(r1), o2 = objective(r2);
        out.push({ record: r, label: 'R1 + R2', v: { total: r1.mark + r2.mark, obj: o1 == null || o2 == null ? null : o1 + o2, dd: Math.max(r1.dd, r2.dd) } });
      } else {
        ok.forEach(function (x) {
          if (!x.dd) return;   // a 1st routine with no DD isn't a voluntary
          out.push({ record: r, label: r.phase === 'F' ? r.stage : 'R' + x.n, v: { total: x.mark, obj: objective(x), dd: x.dd } });
        });
      }
    } else {
      var pair = r.routines.filter(function (x) { return x.n <= 2; });
      if (pair.length === 2 && pair[0].complete && pair[1].complete) {
        out.push({ record: r, label: r.phase === 'F' ? r.stage : 'Passes 1 + 2', v: { total: pair[0].mark + pair[1].mark, dd: pair[0].dd + pair[1].dd } });
      }
    }
    return out;
  }

  // One candidate against one band: a tick or cross per part, with the gap.
  function check(disc, band, gender, cand) {
    var marks = band[gender === 'M' ? 'M' : 'W'];
    var parts = PARTS[disc].map(function (p, i) {
      var need = raw(p.unit, marks[i]), have = cand.v[p.id];
      var ok = have != null && have >= need;
      return { id: p.id, label: p.label, short: p.short, unit: p.unit, need: need, have: have, ok: ok, gap: ok || have == null ? 0 : need - have, missing: have == null };
    });
    var met = parts.filter(function (p) { return p.ok; }).length;
    // How short, all parts together, as a share of what's needed (to find the closest routine).
    var short = parts.reduce(function (s, p) { return s + (p.ok ? 0 : p.missing ? 1 : p.gap / p.need); }, 0);
    return { cand: cand, parts: parts, met: met, hit: met === parts.length, short: short };
  }

  function inAges(ages, age) { return !ages || age == null || (age >= ages[0] && (ages[1] == null || age <= ages[1])); }
  function doublesFor(band, gender) { var d = band.doubles; return d && typeof d === 'object' ? d[gender === 'M' ? 'M' : 'W'] : d || null; }

  // Results counted: MONTHS back from opts.asOf (YYYY-MM-DD, default today).
  function windowFrom(asOf) {
    var d = new Date((asOf || new Date().toISOString().slice(0, 10)) + 'T00:00:00Z');
    d.setUTCMonth(d.getUTCMonth() - MONTHS);
    return d.toISOString().slice(0, 10);
  }

  // One set for one athlete. person: from athlete-rules analyse ({ records, yob, gender }).
  // -> { set, age, best: { band, check } | null, next: { band, check | null } | null, flags: [] } | null (set doesn't apply)
  function evaluate(set, person, disc, opts) {
    opts = opts || {};
    if (set.discs.indexOf(disc) < 0) return null;
    var year = opts.year || POLICY_YEAR, age = person.yob ? year - person.yob : null;
    if (age != null && !inAges(set.ages, age)) return null;
    if (set.above) { var up = setFor(set.above, disc), upRes = up && evaluate(up, person, disc, opts); if (upRes && upRes.best) return null; }
    var from = opts.from || windowFrom(opts.asOf), to = opts.asOf || null;
    // opts.events: { setId: [event ids] } chosen by editors; a set with a list counts only those events.
    var only = opts.events && opts.events[set.id] && opts.events[set.id].length ? opts.events[set.id] : null;
    var recs = person.records.filter(function (r) { return r.disc === disc && r.event.date && r.event.date >= from && (!to || r.event.date <= to) && (!only || only.indexOf(r.event.id) > -1); });
    var gender = person.gender === 'M' ? 'M' : person.gender === 'F' ? 'F' : null;
    var bands = set.bands.filter(function (b) { return inAges(b.ages, age); });
    var flags = [], notes = [];   // notes: the same, short, for the lists
    if (age == null) { flags.push('Age not known: every age group checked'); notes.push('Age unknown'); }
    if (!gender) { flags.push('Gender not recorded: women\'s scores used'); notes.push('Gender not recorded'); }
    var cache = {};
    function cands(method) {
      return cache[method] || (cache[method] = [].concat.apply([], recs.map(function (r) { return candidates(r, disc, method); })));
    }
    function bestCheck(band) {
      var list = cands(band.score || 'one').map(function (c) { return check(disc, band, gender, c); });
      // Hit: the highest total of the routines that hit. Not hit: most parts met, then the smallest gap, then the latest.
      var hits = list.filter(function (c) { return c.hit; });
      // hits: how many routines (rounds) met this band in the period.
      if (hits.length) { var top = hits.sort(function (a, b) { return b.cand.v.total - a.cand.v.total; })[0]; top.hits = hits.length; return top; }
      return list.sort(function (a, b) { return b.met - a.met || a.short - b.short || (b.cand.record.event.date || '').localeCompare(a.cand.record.event.date || ''); })[0] || null;
    }
    var best = null, idx = -1, checks = bands.map(bestCheck);
    for (var i = 0; i < bands.length; i++) if (checks[i] && checks[i].hit) { best = { band: bands[i], check: checks[i], doubles: doublesFor(bands[i], gender) }; idx = i; break; }
    // Next band up: the band just above the best hit (or the lowest band when none is hit), for this age.
    var nextIdx = best ? idx - 1 : bands.length - 1, next = null;
    if (nextIdx >= 0) next = { band: bands[nextIdx], check: checks[nextIdx], doubles: doublesFor(bands[nextIdx], gender) };
    return { set: set, age: age, from: from, results: recs.length, best: best, next: next, flags: flags, notes: notes };
  }

  // Every set that applies to this athlete in this discipline.
  function forPerson(person, disc, opts) {
    return SETS.map(function (s) { return evaluate(s, person, disc, opts); }).filter(Boolean);
  }

  // Sets to choose from on the lists: one entry per squad / team (whatever the discipline).
  var SET_IDS = ['snrSquad', 'jnrSquad', 'snrTeam', 'jnrTeam'];
  var SET_SHORT = { snrSquad: 'Senior squad', jnrSquad: 'Junior squad', snrTeam: 'Senior team', jnrTeam: 'Junior team' };
  function setFor(id, disc) { return SETS.filter(function (s) { return s.id === id && s.discs.indexOf(disc) > -1; })[0] || null; }

  // A list for one squad / team, discipline and gender: everyone who has hit a band, grouped by band (highest first),
  // and "close": athletes with no band who meet every part but one of the lowest band for their age.
  // people: from athlete-rules analyse. gender 'M' or 'F' ('F' also lists athletes with no gender recorded, flagged).
  // -> { set, groups: [{ band, rows: [{ person, result }] }], close: [{ person, result, part }] }
  function listFor(people, id, disc, gender, opts) {
    var set = setFor(id, disc); if (!set) return null;
    var byBand = [], close = [];
    set.bands.forEach(function (b) { byBand.push({ band: b, rows: [] }); });
    people.forEach(function (p) {
      if (!p.records.some(function (r) { return r.disc === disc; })) return;
      var g = p.gender === 'M' || p.gender === 'F' ? p.gender : null;
      if (gender === 'M' ? g !== 'M' : g === 'M') return;
      var res = evaluate(set, p, disc, opts); if (!res) return;
      if (res.best) { byBand[set.bands.indexOf(res.best.band)].rows.push({ person: p, result: res }); return; }
      var c = res.next && res.next.check;
      if (c && c.met === c.parts.length - 1) close.push({ person: p, result: res, part: c.parts.filter(function (x) { return !x.ok; })[0] });
    });
    function byTotal(a, b) { var x = (a.result.best || a.result.next).check.cand.v.total, y = (b.result.best || b.result.next).check.cand.v.total; return y - x; }
    byBand.forEach(function (g) { g.rows.sort(byTotal); });
    close.sort(function (a, b) { return a.part.gap / a.part.need - b.part.gap / b.part.need; });
    return { set: set, groups: byBand.filter(function (g) { return g.rows.length; }), close: close };
  }

  // Display helpers (pure text, shared by the athlete card and the lists).
  // Band name, with its age group when bands share a name across age groups (junior team A / B / C).
  function bandName(band) { return band.name + (band.name.length === 1 && band.ages ? ' (' + band.ages[0] + '-' + band.ages[1] + ')' : ''); }
  function agesLabel(ages) { return ages ? ages[0] + '-' + ages[1] : 'Senior'; }
  function gapText(p) { return p.missing ? 'not published' : (p.unit === 'dd' ? (p.gap / 10).toFixed(1) : String(+(p.gap / 1000).toFixed(3))) + ' short'; }
  // A band's marks as written in the policy: "58.0 / 43.0 / 16.6" (gender 'M' or 'F').
  function standardText(band, gender) { return band[gender === 'M' ? 'M' : 'W'].map(function (v) { return v.toFixed(1); }).join(' / '); }
  function doublesWords(d) { return d ? 'Check ' + (d === '**' ? 'a double in each pass' : 'a double in one pass') : ''; }

  // When team entry counts stop: AGC_DATE, or the first day of an Australian Championships / AGC event in the policy
  // year from the events loaded ([{ name, begin }]). null: AGC not in the list yet (counts are "so far").
  function agcCutoff(events, year) {
    if (AGC_DATE) return AGC_DATE;
    var y = String(year || POLICY_YEAR);
    var hit = (events || []).filter(function (e) { return AGC_NAME.test(e.name || '') && !/\bclubs?\b/i.test(e.name || '') && (e.begin || '').slice(0, 4) === y; })
      .sort(function (a, b) { return a.begin.localeCompare(b.begin); })[0];
    return hit ? hit.begin : null;
  }

  // Team entries: per age group, how many athletes have hit a band (the lowest band, C, is the objective score), counting
  // only results up to and including the cutoff (AGC). -> [{ ages, count, entries, cap, names }] in band order.
  function entriesFor(people, id, disc, gender, opts) {
    var set = setFor(id, disc); if (!set) return [];
    opts = opts || {};
    var cut = opts.cutoff && (!opts.asOf || opts.cutoff < opts.asOf) ? opts.cutoff : opts.asOf;
    var groups = [];
    set.bands.forEach(function (b) {
      var k = agesLabel(b.ages);
      if (!groups.some(function (g) { return g.key === k; })) groups.push({ key: k, ages: b.ages, count: 0, names: [] });
    });
    var L = listFor(people, id, disc, gender, Object.assign({}, opts, { asOf: cut }));
    (L ? L.groups : []).forEach(function (g) {
      var grp = groups.filter(function (x) { return x.key === agesLabel(g.band.ages); })[0];
      g.rows.forEach(function (r) { grp.count++; grp.names.push(r.person.name); });
    });
    var cap = ENTRY_CAP[id] || null;
    groups.forEach(function (g) { g.cap = cap; g.entries = cap ? Math.min(cap, g.count) : g.count; });
    return groups;
  }

  var API = { AGC_DATE: AGC_DATE, ENTRY_CAP: ENTRY_CAP, bandName: bandName, agesLabel: agesLabel, gapText: gapText, doublesWords: doublesWords,
    agcCutoff: agcCutoff, standardText: standardText, entriesFor: entriesFor, SET_IDS: SET_IDS, SET_SHORT: SET_SHORT, setFor: setFor, listFor: listFor, SCORES_FROM: SCORES_FROM, POLICY_YEAR: POLICY_YEAR, MONTHS: MONTHS, SETS: SETS, PARTS: PARTS,
    counts: counts, objective: objective, candidates: candidates, check: check, evaluate: evaluate, forPerson: forPerson,
    windowFrom: windowFrom, fmt: fmt, raw: raw };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.SelectionRules = API;
})(this);
