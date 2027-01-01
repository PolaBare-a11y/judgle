/* ==========================================================================
   EVENT ANALYSIS RULES - pure functions, no page code. Used by analysis.html, selectors.html
   and by the node tests (tests/analysis-run.js, tests/selectors-run.js).

   Turns event models (Sporttech events and WGYM results books) into one row per routine or pass, then works out the
   median, average, spread and completion for any group of them. Reading an event is shared with the Athlete Dashboard
   (readEvent in js/athlete-rules.js), so both pages count the same routines.

   What counts:
     Trampoline       complete routines (10 skills). Senior format: every routine. Ages 11-21 and Levels 1-7: not the 1st
                      routine, which doesn't carry a full DD (unless the competition only had one routine).
     Double mini,     complete passes, each pass on its own.
     tumbling
   Values are in points and seconds.

   Needs js/integrity-rules.js, js/qualify-rules.js and js/athlete-rules.js loaded first.

   EDIT HERE:
     SMALL              fewer complete routines than this is marked as a small group
     THROUGH_SHARE      the semi-final and final level on numbers that aren't the cut-off themselves: what this share of those
                        who got through reached (0.75: three in four)
     DD_RULE_FROM       trampoline DD values went up for harder skills (Code of Points 2025-2028)
     JUNIOR_WORLDS_FROM the year the 15-16s moved from WAGC to the Junior World Championships
     MEASURES, ROUNDS   the numbers and rounds on offer
   ========================================================================== */
(function (root) {
  'use strict';
  var node = typeof module !== 'undefined' && module.exports;
  var IR = root.IntegrityRules || (node ? require('./integrity-rules.js') : null);
  var A = root.AthleteRules || (node ? require('./athlete-rules.js') : null);

  var SMALL = 10;
  var THROUGH_SHARE = 0.75;
  var DD_RULE_FROM = '2025-01-01';
  var JUNIOR_WORLDS_FROM = 2025;

  // Age groups in order, by the division id readEvent gives. Levels ('L7', 'L7A') come after them.
  var AGES = [['Y13', '11-12'], ['Y15', '13-14'], ['JU17', '15-16'], ['J17', '17-21'], ['SEN', 'Senior']];
  var ROUNDS = [['Q1', 'Qualification'], ['Q2', 'Qualification 2'], ['F', 'Finals'], ['T', 'Team finals']];
  var DISCS = { TRP: 'Trampoline', DMT: 'Double mini', TUM: 'Tumbling' };
  var SEXES = [['M', 'Men'], ['F', 'Women']];
  // mean: always shown as an average (the median landing penalty is mostly 0). lower: a lower number is better.
  var MEASURES = {
    TRP: [
      { id: 'tof', label: 'ToF', name: 'Time of flight' }, { id: 'dd', label: 'DD', name: 'DD' },
      { id: 'e', label: 'E', name: 'Execution' }, { id: 'hd', label: 'HD', name: 'HD' }, { id: 'total', label: 'Total', name: 'Routine total' }
    ],
    DMT: [
      { id: 'dd', label: 'DD', name: 'DD (one pass)' }, { id: 'e', label: 'E', name: 'Execution (one pass)' },
      { id: 'pen', label: 'Landing', name: 'Landing penalty (CJP), average', mean: true, lower: true }, { id: 'total', label: 'Total', name: 'Pass total' }
    ]
  };
  MEASURES.TUM = MEASURES.DMT;
  // Men and women are far apart on these, so on the spread graph each has its own scale. E, HD and landings keep one for both.
  var OWN_SCALE = ['total', 'obj', 'dd', 'tof'];
  function ownScale(m) { return OWN_SCALE.indexOf(m.id) > -1; }
  function scaleText(m) { return ownScale(m) ? ' Men and women each have their own scale.' : ' Men and women are on the same scale.'; }
  function measure(disc, id) { return MEASURES[disc].filter(function (m) { return m.id === id; })[0] || MEASURES[disc][0]; }

  /* ---------- events ---------- */
  // What kind of event this is, from its name.
  var KINDS = [
    ['jworlds', /\bjunior world/i], ['wagc', /\bworld age[\s-]*group|\bwagc\b/i], ['games', /\bworld games\b|olympic/i], ['wcup', /\bworld\s*cup\b/i],
    ['worlds', /\bworld (championships|champs)\b|\bworlds\b/i], ['clubs', /\bnational clubs?\b|\baus\b.*\bclubs?\b/i],
    ['agc', /australian (gymnastics |gymsports )?championships|\bAGC\b(?!\s*(?:team\s+)?(?:qualif|trial|select))/i]      // not "AGC Qualifier"
  ];
  function kindOf(ev) { var hit = KINDS.filter(function (k) { return k[1].test(ev.name || ''); })[0]; return hit ? hit[0] : 'other'; }
  function yearOf(ev) { return +(ev.begin || '').slice(0, 4) || null; }
  function isOverseas(ev) { return ev.host ? ev.host === 'Other' : !IR.isAustralianEvent(ev.name || ''); }
  var SHORT = { jworlds: 'Junior Worlds', wagc: 'WAGC', worlds: 'Worlds', clubs: 'National Clubs', agc: 'AGC' };
  // "FIG Trampoline World Cup Baku 2024 (AGF Trophy)" -> "Baku World Cup 2024"; the Nissen Cup is Arosa's World Cup. noYear: when every event on show is the same year.
  function shortName(ev, noYear) {
    var k = kindOf(ev), y = yearOf(ev), name = SHORT[k];
    if (k === 'wcup') {
      var place = (ev.name || '').replace(/\([^)]*\)/g, ' ').replace(/\bID\s*\d+/gi, ' ').replace(/\b\d*(st|nd|rd|th)?\s*nissen\s+cup\b/gi, 'Arosa')
        .replace(/\b(FIG|WGYM|TRA|DTO|trampoline|tumbling|gymnastics|world\s*cup|and|20\d\d)\b|&/gi, ' ').replace(/(^|\s)[-\u2013](?=\s|$)/g, ' ').replace(/\s+/g, ' ').trim()
        .split(' ').map(function (w) { return w.length > 3 && w === w.toUpperCase() ? w.charAt(0) + w.slice(1).toLowerCase() : w; }).join(' ');      // COTTBUS -> Cottbus
      name = (place ? place + ' ' : '') + 'World Cup';
    }
    if (!name) return (ev.name || ev.id || '').replace(/^(FIG|WGYM)\s+/i, '').replace(/\s*\((trampoline gymnastics)\)/i, '').trim();
    return name + (y && !noYear ? ' ' + y : '');
  }
  function newestFirst(a, b) { return (b.begin || '').localeCompare(a.begin || ''); }
  var WORLD_ORDER = ['worlds', 'jworlds', 'wagc'];
  // The world championship events of each year as one choice: Worlds, Junior Worlds and WAGC. The 2023 Junior Worlds are left
  // out (16 athletes an event, and the 15-16s were at WAGC that year).
  function worldSets(events) {
    var by = {};
    events.forEach(function (ev) {
      var k = kindOf(ev), y = yearOf(ev);
      if (!y || WORLD_ORDER.indexOf(k) < 0 || (k === 'jworlds' && y < JUNIOR_WORLDS_FROM)) return;
      (by[y] = by[y] || []).push(ev);
    });
    return Object.keys(by).sort().reverse().map(function (y) {
      var list = by[y].sort(function (a, b) { return WORLD_ORDER.indexOf(kindOf(a)) - WORLD_ORDER.indexOf(kindOf(b)); });
      return { id: 'w' + y, year: +y, label: 'World championships ' + y, ids: list.map(function (e) { return e.id; }) };
    });
  }
  // Kinds of event to follow over time, for Trends. The first is the international season: World Cups and Worlds in date order.
  var SERIES = [
    { id: 'intl', label: 'World Cups and Worlds', kinds: ['wcup', 'worlds'] },
    { id: 'worlds', label: 'World Championships', kinds: ['worlds'] },
    { id: 'ages', label: 'WAGC and Junior Worlds', kinds: ['wagc', 'jworlds'] },
    { id: 'wcup', label: 'World Cups', kinds: ['wcup'] },
    { id: 'agc', label: 'AGC', kinds: ['agc'] },
    { id: 'clubs', label: 'National Clubs', kinds: ['clubs'] }
  ];
  var HOME_KINDS = ['agc', 'clubs'];        // the Australian events that can be laid over an international trend
  function homeEvents(events) { return events.filter(function (ev) { return HOME_KINDS.indexOf(kindOf(ev)) > -1 && !isOverseas(ev); }); }
  function seriesEvents(events, id) {
    var s = SERIES.filter(function (x) { return x.id === id; })[0]; if (!s) return [];
    return events.filter(function (ev) {
      var k = kindOf(ev); return s.kinds.indexOf(k) > -1 && !(k === 'jworlds' && yearOf(ev) < JUNIOR_WORLDS_FROM);
    }).sort(function (a, b) { return -newestFirst(a, b); });
  }

  /* ---------- rows: one per routine or pass ---------- */
  function groupOf(source) {
    if (!source) return null;
    if (source.kind === 'intl') return source.div;
    return 'L' + source.level + (source.a ? 'A' : '');
  }
  function groupLabel(g) { var hit = AGES.filter(function (x) { return x[0] === g; })[0]; return hit ? hit[1] : 'Level ' + String(g).slice(1); }
  function groupRank(g) {
    for (var i = 0; i < AGES.length; i++) if (AGES[i][0] === g) return i;
    return 100 + parseInt(String(g).slice(1), 10) * 2 + (/A$/.test(g) ? 1 : 0);
  }
  // Australian: entered as AUS overseas; at an Australian event, anyone not entered by another country.
  function isAus(r, overseas) {
    var rep = r.athlete.clubEntered || '';
    return overseas ? /^AUS\d?$/.test(String(r.athlete.nation || rep).trim()) : !A.isOtherNation(rep);
  }
  // ev: { id, name, begin, host } -> [{ ev, disc, group, sex, round, who, aus, fin, semi, top, single, complete, v: { tof, dd, e, hd, obj, total, pen } }]
  //   fin / semi: the athlete went on to an individual final / to Qualification 2 (the semi-final)
  //   top: a routine that counted towards getting through qualification. single: one routine decides it there, not two added up
  function routines(model, ev) {
    var overseas = isOverseas(ev), out = [], fin = {}, semi = {};
    var recs = A.readEvent(model, { id: ev.id, name: ev.name, host: overseas ? 'Other' : ev.host || 'Australia' }).records.filter(function (r) {
      return !A.DISC_FROM[r.disc] || !r.event.date || r.event.date >= A.DISC_FROM[r.disc];
    });
    recs.forEach(function (r) {
      if (r.team) return;
      if (r.phase === 'F') fin[r.comp.id + '|' + r.aid] = true;
      else if (r.routines.some(function (x) { return x.kind === 6; })) semi[r.comp.id + '|' + r.aid] = true;
    });
    recs.forEach(function (r) {
      var g = groupOf(r.source), sex = r.compGender || r.athlete.gender;
      if (!g || !MEASURES[r.disc] || (sex !== 'M' && sex !== 'F')) return;
      var best = null; r.routines.forEach(function (x) { if (x.kind !== 6 && (!best || x.mark > best.mark)) best = x; });
      r.routines.forEach(function (x) {
        if (r.disc === 'TRP' && r.phase === 'Q' && !r.senior && !r.single && x.n === 1) return;      // the 1st routine: no full DD
        var trp = r.disc === 'TRP', obj = trp && x.tof && x.hd ? Math.round(x.dd * 100 + x.tof + x.hd * 10) / 1000 : null;      // objective score: DD + ToF + HD
        out.push({ ev: ev.id, disc: r.disc, group: g, sex: sex, who: r.comp.id + '|' + r.aid,
          round: r.team ? 'T' : r.phase === 'F' ? 'F' : x.kind === 6 ? 'Q2' : 'Q1',
          aus: isAus(r, overseas), fin: !!fin[r.comp.id + '|' + r.aid], semi: !!semi[r.comp.id + '|' + r.aid], complete: x.complete,
          top: !(trp && r.senior) || x.kind === 6 || x === best, single: trp && (r.senior || !!r.single),
          // A results book doesn't give the penalty by itself: it is what is missing from the pass total.
          v: { tof: trp && x.tof ? x.tof / 1000 : null, dd: x.dd / 10, e: x.e / 10, hd: trp && x.hd ? x.hd / 100 : null, obj: obj, total: x.mark / 1000,
            pen: trp ? null : x.pen != null ? x.pen / 10 : Math.max(0, Math.round((x.e + x.dd) - x.mark / 100) / 10) } });
      });
    });
    return out;
  }
  // f: { disc, sex, group, round, who: 'all' | 'fin' | 'aus' | 'world' (not Australian), evs: [ids] } - anything left out matches all
  function pick(rows, f) {
    return rows.filter(function (r) {
      return (!f.disc || r.disc === f.disc) && (!f.sex || r.sex === f.sex) && (!f.group || r.group === f.group) && (!f.round || r.round === f.round) &&
        (!f.evs || f.evs.indexOf(r.ev) > -1) && (!f.who || f.who === 'all' || (f.who === 'fin' ? r.fin : f.who === 'aus' ? r.aus : !r.aus));
    });
  }
  function groupsIn(rows) {
    var seen = {}; rows.forEach(function (r) { seen[r.group] = 1; });
    return Object.keys(seen).sort(function (a, b) { return groupRank(a) - groupRank(b); });
  }

  /* ---------- numbers ---------- */
  function quantile(sorted, q) {
    if (!sorted.length) return null;
    var i = (sorted.length - 1) * q, lo = Math.floor(i), hi = Math.ceil(i);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (i - lo);
  }
  // One number across the complete routines: null when there are none.
  function describe(rows, id) {
    var vals = rows.filter(function (r) { return r.complete && r.v[id] != null; }).map(function (r) { return r.v[id]; }).sort(function (a, b) { return a - b; });
    if (!vals.length) return null;
    return { n: vals.length, median: quantile(vals, 0.5), mean: vals.reduce(function (s, v) { return s + v; }, 0) / vals.length,
      min: vals[0], max: vals[vals.length - 1], q1: quantile(vals, 0.25), q3: quantile(vals, 0.75), vals: vals };
  }
  // Graphs of different numbers, lined up so one value of each (at) sits at the same place across the page. Each keeps its own scale.
  // spans: [{ lo, hi, at }], w: how wide they are -> { x: where the values line up, k: [how wide 1 point is, for each] }
  function lineUp(spans, w) {
    var s = spans.map(function (q) { var l = Math.max(0, q.at - q.lo), r = Math.max(0, q.hi - q.at); return { l: l, r: r, f: l + r ? l / (l + r) : 0.5 }; });
    var f = s.reduce(function (t, q) { return t + q.f; }, 0) / (s.length || 1), x = Math.max(0.2, Math.min(0.85, f)) * w;
    return { x: x, k: s.map(function (q) { var k = Math.min(q.l ? x / q.l : Infinity, q.r ? (w - x) / q.r : Infinity); return k === Infinity ? 1 : k; }) };
  }
  function completion(rows) {
    var done = rows.filter(function (r) { return r.complete; }).length;
    return { done: done, started: rows.length, pct: rows.length ? done / rows.length * 100 : null };
  }
  // The number to show: the median or average, except for measures always shown as an average.
  function shown(d, m, stat) { return d ? (m.mean || stat === 'mean' ? d.mean : d.median) : null; }
  // Two decimals, halves rounded up (15.485 is held as 15.48499...).
  function fmt(v) { return v == null || !isFinite(v) ? '-' : (Math.round((v + (v < 0 ? -1e-9 : 1e-9)) * 100) / 100).toFixed(2); }
  function fmtGap(v) { return v == null ? '-' : (Math.round(v * 100) > 0 ? '+' : Math.round(v * 100) < 0 ? '\u2212' : '') + fmt(Math.abs(v)); }

  /* What it took to get through: the 75% mark, and the semi-final and final levels, for one event, gender and age group.
     rows: every round of it (not narrowed to Australians or finalists). round: the round on show.
     Total is the real cut-off where one routine decides it: the lowest score that got through (a limit per country means that
     isn't always the 24th or 8th score). Any other number is never cut off by itself, so its level is what three in four of those
     who got through reached (THROUGH_SHARE), in the routine that got them there. The final comes from Qualification 2 where
     there is one. -> { p75, semi, fin: number or null, nSemi, nFin: athletes through, semiCut, finCut: true when it is the real cut-off } */
  function levels(rows, m, round) {
    var q1 = pick(rows, { round: 'Q1' }), q2 = pick(rows, { round: 'Q2' }), share = m.lower ? THROUGH_SHARE : 1 - THROUGH_SHARE;
    function athletes(list) { var s = {}; list.forEach(function (r) { s[r.ev + '|' + r.who] = 1; }); return Object.keys(s).length; }
    function level(list, single) {
      var cut = m.id === 'total' && list.length > 0 && single, d = describe(list, m.id);
      if (!d) return { v: null, cut: false };
      return cut ? { v: Math.min.apply(null, list.map(function (r) { return r.v.total; }).filter(function (v) { return v > 0; })), cut: true } : { v: quantile(d.vals, share), cut: false };
    }
    var semiRows = q1.filter(function (r) { return r.semi && r.top; }), into = q2.length ? q2 : q1.filter(function (r) { return r.top; }), finRows = into.filter(function (r) { return r.fin; });
    var s = round === 'Q1' ? level(semiRows, semiRows.every(function (r) { return r.single; })) : { v: null }, one = {};
    finRows.forEach(function (r) { one[r.ev + '|' + r.who] = (one[r.ev + '|' + r.who] || 0) + 1; });
    var oneEach = Object.keys(one).every(function (k) { return one[k] === 1; });
    var f = round === 'Q1' || round === 'Q2' ? level(finRows, q2.length ? oneEach : finRows.every(function (r) { return r.single; })) : { v: null };
    var d = describe(pick(rows, { round: round }), m.id);
    return { p75: d ? (m.lower ? d.q1 : d.q3) : null, semi: s.v, fin: f.v, nSemi: athletes(semiRows), nFin: athletes(finRows), semiCut: !!s.cut, finCut: !!f.cut };
  }

  // Table rows for the events chosen: each event's age groups, with an "all" row first for WAGC.
  // f: { disc, round, who, group } -> [{ ev, group ('' = all ages), sexes: { M: cell, F: cell } }], cell: { completion, by: { measure id: describe } }
  function summary(rows, events, f) {
    var out = [];
    events.forEach(function (ev) {
      var mine = pick(rows, { evs: [ev.id], disc: f.disc, round: f.round, who: f.who }), groups = groupsIn(mine).filter(function (g) { return !f.group || g === f.group; });
      var list = (kindOf(ev) === 'wagc' && groups.length > 1 ? [''] : []).concat(groups);
      list.forEach(function (g) {
        var sexes = {};
        SEXES.forEach(function (s) {
          var cell = pick(mine, { sex: s[0], group: g }); if (!cell.length) return;
          var by = {}; MEASURES[f.disc].forEach(function (m) { by[m.id] = describe(cell, m.id); });
          sexes[s[0]] = { completion: completion(cell), by: by, rows: cell };
          // "All ages" mixes several finals, so it has no levels.
          if (g) { var field = pick(rows, { evs: [ev.id], disc: f.disc, sex: s[0], group: g }), lv = sexes[s[0]].levels = {}; MEASURES[f.disc].forEach(function (m) { lv[m.id] = levels(field, m, f.round); }); }
        });
        if (sexes.M || sexes.F) out.push({ ev: ev, group: g, sexes: sexes });
      });
    });
    return out;
  }
  // One event in Trends: everyone, the Australians, and what it took to get through. rows: every round of it.
  function trend(rows, m, round) {
    var here = pick(rows, { round: round }), lv = levels(rows, m, round);
    return { all: describe(here, m.id), aus: describe(pick(here, { who: 'aus' }), m.id), p75: lv.p75, semi: lv.semi, fin: lv.fin, nSemi: lv.nSemi, nFin: lv.nFin };
  }
  // Australians against the rest of the world, per age group. ahead: the share (%) of the world's routines the Australian number beats.
  // field: every round of the world event, for its semi-final and final levels.
  function against(ausRows, worldRows, m, stat, field, round) {
    var groups = groupsIn(ausRows.concat(worldRows)).filter(function (g) { return pick(ausRows, { group: g }).length && pick(worldRows, { group: g }).length; });
    return groups.map(function (g) {
      var a = pick(ausRows, { group: g, who: 'aus' }), w = pick(worldRows, { group: g, who: 'world' });
      var da = describe(a, m.id), dw = describe(w, m.id), lv = levels(pick(field || worldRows, { group: g }), m, round || 'Q1');
      var va = shown(da, m, stat), vw = shown(dw, m, stat), ahead = null;
      if (va != null && dw) {
        var beat = 0; dw.vals.forEach(function (v) { beat += Math.abs(v - va) < 1e-9 ? 0.5 : (m.lower ? v > va : v < va) ? 1 : 0; });
        ahead = beat / dw.vals.length * 100;
      }
      return { group: g, aus: da, world: dw, levels: lv, ausRows: a, worldRows: w, gap: va != null && vw != null ? va - vw : null, ahead: ahead };
    }).filter(function (x) { return x.aus && x.world; });
  }

  /* ---------- what to say about the numbers ---------- */
  function hdNew(ev) { return (ev.begin || '') >= (isOverseas(ev) ? A.HD_WORLD_RULE_FROM : A.HD_RULE_FROM); }
  function straddles(events, test) { return events.some(test) && !events.every(test); }
  function listed(words) { return words.length < 2 ? words.join('') : words.slice(0, -1).join(', ') + ' and ' + words[words.length - 1]; }
  // Warnings for a comparison: rule changes between the events. ids: the measures on show.
  function warnings(disc, events, ids) {
    var out = [], has = function (id) { return ids.indexOf(id) > -1; };
    if (disc !== 'TRP') return out;
    if ((has('dd') || has('total')) && straddles(events, function (ev) { return (ev.begin || '') >= DD_RULE_FROM; }))
      out.push('DD values for harder skills went up on 1 January 2025, so part of any DD rise is the new values.');
    if ((has('hd') || has('total')) && straddles(events, hdNew))
      out.push('Harsher HD deductions began in late 2026 (17 September in Australia, 1 November at WGYM events), so HD before and after doesn\u2019t compare directly.');
    return out;
  }
  var ROUND_TEXT = { Q1: 'the first round of qualification', Q2: 'Qualification 2', F: 'finals', T: 'team finals' };
  // What the numbers include and leave out, for under the table and in the email copy.
  // o: { disc, round, who, events, rows, levels: ['p75', 'semi', 'fin'] on show }
  function notes(o) {
    var trp = o.disc === 'TRP', unit = trp ? 'routines' : 'passes', inc = [], not = [];
    var groups = groupsIn(o.rows), young = groups.some(function (g) { return g !== 'SEN' && !(g.charAt(0) === 'L' && parseInt(g.slice(1), 10) >= 8); });
    var old = groups.some(function (g) { return g === 'SEN' || (g.charAt(0) === 'L' && parseInt(g.slice(1), 10) >= 8); });
    inc.push('Individual ' + DISCS[o.disc].toLowerCase() + ', ' + ROUND_TEXT[o.round] + ', complete ' + unit + ' only');
    if (o.who === 'fin' && o.round !== 'F') inc.push('Only athletes who went on to a final');
    if (o.who === 'aus') inc.push('Only Australian athletes');
    if (trp && o.round === 'Q1') {
      if (old) inc.push('Senior: both qualification routines');
      if (young) inc.push((old ? 'Younger age groups' : 'All age groups') + ': the 2nd routine only');
    }
    if (!trp) inc.push('Each pass on its own');
    var est = o.events.filter(function (ev) { return ev.skills === 'estimated'; }).map(function (ev) { return shortName(ev); });
    if (est.length) inc.push(listed(est) + ': the results book doesn\u2019t list the skills done, so which ' + unit + ' were complete is a close estimate');
    var lv = o.levels || [];
    if (lv.indexOf('p75') > -1) inc.push('75%: three quarters of the complete ' + unit + ' are below this' + (trp ? '' : ' (for the landing penalty, above it)'));
    if (lv.indexOf('semi') > -1 || lv.indexOf('fin') > -1) inc.push((lv.indexOf('semi') < 0 ? 'Final' : lv.indexOf('fin') < 0 ? 'Semi-final (Qualification 2)' : 'Semi-final (Qualification 2) and Final') +
      ': for Total, the lowest score that got through, where one ' + (trp ? 'routine' : 'pass') + ' decides it. For everything else, what three in four of those who got through reached');
    not.push('Interrupted ' + unit);
    var others = ROUNDS.filter(function (r) { return r[0] !== o.round; }).map(function (r) { return r[0] === 'Q1' ? 'The first round of qualification' : r[1]; });
    not.push(listed(others.map(function (t, i) { return i ? t.charAt(0).toLowerCase() === 'q' ? t : t.toLowerCase() : t; })));
    if (trp && o.round === 'Q1' && young) not.push('1st routines of the younger age groups, as they don\u2019t carry a full DD');
    return { inc: inc, not: not };
  }

  /* ---------- copy for email ----------
     sections: [{ title, head: [..], rows: [[..]] }] -> { html, text }: a table that pastes into an email, and a plain copy */
  function esc(s) { return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;'); }
  function emailCopy(title, sections, note) {
    var td = 'border:1px solid #ccc;padding:5px 8px', html = '<p><b>' + esc(title) + '</b></p>', text = title + '\n';
    sections.forEach(function (s) {
      if (s.title) { html += '<p><b>' + esc(s.title) + '</b></p>'; text += '\n' + s.title.toUpperCase(); }
      text += ' (' + s.head.slice(1).join(' / ') + ')\n';
      html += '<table cellspacing="0" style="border-collapse:collapse"><tr style="background:#f0f0f0">' + s.head.map(function (h, i) { return '<th align="' + (i ? 'right' : 'left') + '" style="' + td + '">' + esc(h) + '</th>'; }).join('') + '</tr>' +
        s.rows.map(function (r) { return '<tr>' + r.map(function (c, i) { return '<td align="' + (i ? 'right' : 'left') + '" style="' + td + '">' + esc(c) + '</td>'; }).join('') + '</tr>'; }).join('') + '</table>';
      text += s.rows.map(function (r) { return r[0] + ': ' + r.slice(1).join(' / '); }).join('\n') + '\n';
    });
    [['What\u2019s included', note.inc.concat(note.warn || [])], ['What\u2019s not', note.not]].forEach(function (b) {
      if (!b[1].length) return;
      html += '<p><b>' + b[0] + '</b></p><ul>' + b[1].map(function (x) { return '<li>' + esc(x) + '</li>'; }).join('') + '</ul>';
      text += '\n' + b[0] + '\n' + b[1].map(function (x) { return '- ' + x; }).join('\n') + '\n';
    });
    return { html: html, text: text };
  }

  var API = { SMALL: SMALL, THROUGH_SHARE: THROUGH_SHARE, DD_RULE_FROM: DD_RULE_FROM, AGES: AGES, ROUNDS: ROUNDS, DISCS: DISCS, SEXES: SEXES, MEASURES: MEASURES, SERIES: SERIES,
    measure: measure, ownScale: ownScale, scaleText: scaleText, kindOf: kindOf, yearOf: yearOf, isOverseas: isOverseas, shortName: shortName, worldSets: worldSets, seriesEvents: seriesEvents, homeEvents: homeEvents, newestFirst: newestFirst,
    routines: routines, pick: pick, groupsIn: groupsIn, groupLabel: groupLabel, describe: describe, lineUp: lineUp, completion: completion, shown: shown, fmt: fmt, fmtGap: fmtGap,
    summary: summary, levels: levels, trend: trend, against: against, hdNew: hdNew, warnings: warnings, notes: notes, emailCopy: emailCopy };
  if (node) module.exports = API;
  else root.AnalysisRules = API;
})(this);
