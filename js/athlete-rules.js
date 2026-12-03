/* ==========================================================================
   ATHLETE DASHBOARD RULES - pure functions, no page code. Used by athlete.html
   and by the node tests (tests/athlete-run.js).

   Reads Sporttech event models (every individual round, finals included) into one record per athlete, competition and
   round, then works out each athlete's key numbers (best / 12-month average / latest) per discipline.
   Athletes are matched across events exactly as on AGC Qualification (js/qualify-rules.js: name + year of birth,
   CLUB_NAMES, shared merges).

   Units follow Sporttech: scores in thousandths, DD and E in tenths, time of flight in ms, HD in hundredths.

   Needs js/integrity-rules.js and js/qualify-rules.js loaded first.

   EDIT HERE:
     HD_RULE_FROM   first day of the harsher HD deductions (HD numbers before it are shown, not counted)
     AVG_MONTHS     how far back "average" looks, from the athlete's latest result
     ALP_PASS       Athlete Levels Program pass marks per discipline and level   <- fill from the ALP
     INTL_LEVEL     international stream division -> ALP level it counts as       <- fill from the ALP
   ========================================================================== */
(function (root) {
  'use strict';
  var Q = root.QualifyRules || (typeof require === 'function' ? require('./qualify-rules.js') : null);

  var HD_RULE_FROM = '2026-11-01';
  var AVG_MONTHS = 12;

  // ALP pass marks: { TRP: { 5: { score: 30000, dd: 45 }, ... }, DMT: {...}, TUM: {...} }, scores in thousandths, DD in
  // tenths, compared with the qualification total (TRP: 1st + 2nd routine; DMT / TUM: both passes).
  // Empty until the ALP is added: the page then shows the highest level competed only.
  var ALP_PASS = { TRP: {}, DMT: {}, TUM: {} };
  // International stream division -> the level it counts as. Empty until the ALP is added.
  var INTL_LEVEL = {};

  var ELEMENTS = { TRP: 10, DMT: 2, TUM: 8 };          // a complete routine / pass
  var Q_KINDS = [0, 6], F_KINDS = [1, 2, 3, 7, 8];       // team rounds (4, 5) are not used
  var STAGE_NAMES = { 0: 'Qualification', 6: 'Qualification', 1: 'Quarter-final', 2: 'Semi-final', 3: 'Final', 8: 'Final 1', 7: 'Final 2' };
  var CHECKED_STATES = [2, 3, 5], SKIP_SUBSTATES = [1, 5, 6, 7];   // as qualify-rules: DNS, DSQ, DQB, DNC skipped

  function n(v) { return typeof v === 'number' && isFinite(v) ? v : 0; }
  function usable(f) { return f && CHECKED_STATES.indexOf(f.State) > -1 && SKIP_SUBSTATES.indexOf(f.SubState) < 0; }

  // Metrics, in tile / chart order. unit: how the raw number is shown. phases: which rounds give it.
  var METRICS = {
    TRP: [
      { id: 'total', label: 'Qualification total', short: 'Q total', unit: 'score', phases: 'Q', note: '1st + 2nd routine' },
      { id: 'r1', label: '1st routine', short: 'R1', unit: 'score', phases: 'Q' },
      { id: 'vol', label: { Q: '2nd routine', F: 'Final routine', QF: 'Voluntary routine' }, short: 'Vol', unit: 'score', phases: 'QF', note: 'Senior: each routine' },
      { id: 'dd', label: 'DD', short: 'DD', unit: 'dd', phases: 'QF', note: 'voluntary routines only' },
      { id: 'tof', label: 'Time of flight', short: 'ToF', unit: 'tof', phases: 'QF', note: 'complete routines' },
      { id: 'hd', label: 'HD', short: 'HD', unit: 'hd', phases: 'QF', note: 'complete routines', ruleFrom: HD_RULE_FROM },
      { id: 'e', label: 'Execution', short: 'E', unit: 'e', phases: 'QF', note: 'complete routines' }
    ],
    DMT: [
      { id: 'total', label: { Q: 'Qualification total', F: 'Final total', QF: 'Round total' }, short: 'Total', unit: 'score', phases: 'QF', note: 'both passes' },
      { id: 'dd', label: 'DD', short: 'DD', unit: 'dd', phases: 'QF', note: 'both passes' },
      { id: 'pass', label: 'Single pass', short: 'Pass', unit: 'score', phases: 'QF' },
      { id: 'passDd', label: 'Single pass DD', short: 'Pass DD', unit: 'dd', phases: 'QF' },
      { id: 'e', label: 'Execution (pass)', short: 'E', unit: 'e', phases: 'QF', note: 'complete passes' }
    ]
  };
  METRICS.TUM = METRICS.DMT;
  function metricLabel(m, phase) { return typeof m.label === 'string' ? m.label : m.label[phase] || m.label.QF; }

  function fmt(unit, v) {
    if (v == null || !isFinite(v)) return '-';
    if (unit === 'score' || unit === 'tof') return (v / 1000).toFixed(3);
    if (unit === 'hd') return (v / 100).toFixed(2);
    return (v / 10).toFixed(1);
  }
  // Size of a "real" change for the trend arrow, in raw units.
  var STEP = { score: 100, tof: 50, hd: 5, dd: 1, e: 1 };

  // One Sporttech event -> one record per athlete, competition and round (qualification rounds together).
  // meta: { id, host } (host: 'Australia', a state, 'Other' for overseas events, or null when not known)
  function readEvent(M, meta) {
    meta = meta || {};
    var ev = M.Event || {}, date = String(ev.StartDate || '').slice(0, 10), year = +date.slice(0, 4) || null;
    var comps = M.Competitions || {}, stages = M.Stages || {}, groups = M.Groups || {},
      perfs = M.Performances || {}, frames = M.Frames || {}, athletes = M.Athletes || {};
    var overseas = meta.host === 'Other';     // not run by Gymnastics Australia or a state body
    var records = [], coverage = [];
    Object.keys(comps).forEach(function (cid) {
      var comp = comps[cid], cs = Q.competitionSource(comp);
      var cov = { event: ev.Title || '', title: comp.Title, disc: cs.disc, source: cs.source, athletes: 0 };
      coverage.push(cov);
      if (['TRP', 'DMT', 'TUM'].indexOf(cs.disc) < 0) { cov.note = cs.note; return; }
      var rounds = {};   // 'Q' or stage id -> { kind, byAthlete, order }
      (comp.Stages || []).forEach(function (sid) {
        var st = stages[sid]; if (!st) return;
        var isQ = Q_KINDS.indexOf(st.Kind) > -1;
        if (!isQ && F_KINDS.indexOf(st.Kind) < 0) return;
        var key = isQ ? 'Q' : 'S' + sid;
        var rd = rounds[key] || (rounds[key] = { kind: isQ ? 0 : st.Kind, phase: isQ ? 'Q' : 'F', byAthlete: {}, order: [], sub: [] });
        rd.sub.push(st.Kind);
        (st.Groups || []).forEach(function (gid) {
          var g = groups[gid]; if (!g) return;
          (g.Performances || []).forEach(function (pid) {
            var p = perfs[pid]; if (!p || (p.Athletes || []).length !== 1) return;
            var aid = p.Athletes[0];
            if (!rd.byAthlete[aid]) { rd.byAthlete[aid] = []; rd.order.push(aid); }
            (p.Frames || []).forEach(function (fid) { rd.byAthlete[aid].push(frames[fid] || null); });
          });
        });
      });
      var seen = {};
      // Qualification 2 after Qualification: put Q frames in that order (as qualify-rules does).
      Object.keys(rounds).forEach(function (key) {
        var rd = rounds[key];
        // One routine per athlete in TRP qualification: nobody has a 2nd routine.
        var single = cs.disc === 'TRP' && rd.phase === 'Q' && rd.order.length > 0 && rd.order.every(function (aid) {
          return rd.byAthlete[aid].slice(1).every(function (f) { return !f || !f.State; });
        });
        rd.order.forEach(function (aid) {
          var a = athletes[aid] || {}, fr = rd.byAthlete[aid];
          var routines = [];
          fr.forEach(function (f, i) {
            if (!usable(f)) return;
            routines.push({ n: i + 1, mark: n(f.MarkTTT_G), dd: n(f.DifficultyT_G), tof: n(f.TimeTMS_G), hd: n(f.Displacement_G), e: n(f.ETotalT_G),
              elements: n(f.NElements), complete: n(f.NElements) >= ELEMENTS[cs.disc], rank: f.Rank_G == null ? null : f.Rank_G });
          });
          if (!seen[aid]) { seen[aid] = 1; cov.athletes++; }
          var rep = String(a.Representing || '').trim(), nation = overseas && /^[A-Z]{3}$/.test(rep);
          records.push({
            event: { id: meta.id || ev.UUID || ev.ID || '', title: ev.Title || '', year: year, date: date, host: meta.host || null, overseas: overseas },
            comp: { id: comp.ID, title: comp.Title }, disc: cs.disc, source: cs.source, compGender: cs.gender,
            phase: rd.phase, stageKind: rd.kind, stage: STAGE_NAMES[rd.kind] || 'Round', single: single,
            senior: !!(cs.source && cs.source.kind === 'intl' && cs.source.div === 'SEN'),
            athlete: { given: a.GivenName || '', surname: a.Surname || '', name: ((a.GivenName || '') + ' ' + (a.Surname || '')).trim() || '#' + aid,
              club: nation ? '' : Q.clubName(rep), clubEntered: rep, nation: nation ? rep : '', yob: Q.readYob(a), gender: Q.readGender(a) },
            routines: routines,
            frames: fr.length
          });
        });
      });
    });
    return { records: records, coverage: coverage, title: ev.Title || '', date: date };
  }

  // Order in an event: qualification before finals, Final 1 before Final 2.
  var KIND_ORDER = { 0: 0, 1: 1, 2: 2, 8: 3, 3: 4, 7: 5 };
  function byDate(a, b) {
    return (a.event.date || '').localeCompare(b.event.date || '') || (a.event.title || '').localeCompare(b.event.title || '') ||
      (KIND_ORDER[a.stageKind] - KIND_ORDER[b.stageKind]) || String(a.comp.title).localeCompare(String(b.comp.title));
  }

  // The numbers one record gives: { metricId: [{ value, routine }] }
  function values(r) {
    var out = {}, rs = r.routines;
    function add(id, v, routine) { (out[id] = out[id] || []).push({ value: v, routine: routine }); }
    function byN(k) { return rs.filter(function (x) { return x.n === k; })[0]; }
    if (r.disc === 'TRP') {
      var vol;
      if (r.phase === 'F') vol = rs.slice(0, 1);
      else if (r.senior) vol = rs.filter(function (x) { return x.n <= 2; });
      else if (r.single) vol = rs.filter(function (x) { return x.n === 1; });
      else {
        var r1 = byN(1), r2 = byN(2);
        vol = r2 ? [r2] : [];
        if (r1) add('r1', r1.mark, 1);
        if (r1 && r2) add('total', r1.mark + r2.mark, null);
      }
      vol.forEach(function (x) { add('vol', x.mark, x.n); if (x.dd) add('dd', x.dd, x.n); });
      rs.forEach(function (x) {
        if (!x.complete) return;
        if (x.tof) add('tof', x.tof, x.n);
        if (x.hd) add('hd', x.hd, x.n);
        if (x.e) add('e', x.e, x.n);
      });
    } else {
      var pair = rs.filter(function (x) { return x.n <= 2; });
      if (pair.length === 2) { add('total', pair[0].mark + pair[1].mark, null); add('dd', pair[0].dd + pair[1].dd, null); }
      pair.forEach(function (x) { add('pass', x.mark, x.n); add('passDd', x.dd, x.n); if (x.complete && x.e) add('e', x.e, x.n); });
    }
    return out;
  }

  function phaseOk(r, phase) { return phase === 'QF' || r.phase === phase; }
  function monthsBefore(date, months) {
    var d = new Date(date + 'T00:00:00Z'); if (isNaN(d)) return '';
    d.setUTCMonth(d.getUTCMonth() - months);
    return d.toISOString().slice(0, 10);
  }

  // Every point for one metric: [{ date, value, record, routine, old }] in date order.
  // old: before the metric's rule change (HD before November 2026): shown, but not in best / average / latest.
  function points(records, metric, phase) {
    var out = [];
    records.filter(function (r) { return phaseOk(r, phase); }).slice().sort(byDate).forEach(function (r) {
      (values(r)[metric.id] || []).forEach(function (v) {
        out.push({ date: r.event.date, value: v.value, record: r, routine: v.routine, old: !!(metric.ruleFrom && r.event.date && r.event.date < metric.ruleFrom) });
      });
    });
    return out;
  }

  // Best, average (AVG_MONTHS up to the latest result) and latest of the points that count.
  function summary(pts) {
    var use = pts.filter(function (p) { return !p.old; });
    if (!use.length) return null;
    var best = use.reduce(function (b, p) { return !b || p.value > b.value ? p : b; }, null);
    var latestDate = use[use.length - 1].date;
    var latest = use.filter(function (p) { return p.date === latestDate; });
    // Several values on the latest date (e.g. both senior routines): the latest round's best.
    var lastRec = latest[latest.length - 1].record;
    var latestP = latest.filter(function (p) { return p.record === lastRec; }).reduce(function (b, p) { return !b || p.value > b.value ? p : b; }, null);
    var from = monthsBefore(latestDate, AVG_MONTHS);
    var win = use.filter(function (p) { return !from || p.date > from; });
    var avg = win.reduce(function (s, p) { return s + p.value; }, 0) / win.length;
    var sd = Math.sqrt(win.reduce(function (s, p) { return s + Math.pow(p.value - avg, 2); }, 0) / win.length);
    return { best: best, latest: latestP, avg: avg, sd: sd, n: win.length, from: from, to: latestDate, count: use.length };
  }
  function trend(unit, s) {
    if (!s || s.n < 2) return 0;
    var d = s.latest.value - s.avg, step = STEP[unit] || 1;
    return d >= step ? 1 : d <= -step ? -1 : 0;
  }

  // Routines completed (all elements) out of routines started, in the average window and overall.
  function consistency(records, disc, phase) {
    var rs = records.filter(function (r) { return r.disc === disc && phaseOk(r, phase); });
    if (!rs.length) return null;
    var last = rs.map(function (r) { return r.event.date; }).sort().pop(), from = monthsBefore(last, AVG_MONTHS);
    function count(list) {
      var done = 0, all = 0;
      list.forEach(function (r) {
        // TRP 1st routine in levels events has no DD but is still a full routine; every usable routine counts.
        r.routines.forEach(function (x) { all++; if (x.complete) done++; });
      });
      return { done: done, all: all, rate: all ? done / all : null };
    }
    return { window: count(rs.filter(function (r) { return !from || r.event.date > from; })), all: count(rs), from: from, to: last };
  }

  // Level an athlete's competition counts as: { level, label } (international stream via INTL_LEVEL when known).
  function recordLevel(r) {
    if (!r.source) return null;
    if (r.source.kind === 'level') return { level: r.source.level, label: 'Level ' + r.source.level };
    var lv = INTL_LEVEL[r.source.div];
    return { level: lv == null ? null : lv, label: r.source.label, div: r.source.div };
  }
  // Highest level competed (and the highest international stream division, which may not map to a level yet).
  function highestCompeted(records, disc) {
    var best = null, div = null;
    records.forEach(function (r) {
      if (r.disc !== disc) return;
      var l = recordLevel(r); if (!l) return;
      if (l.level != null && (!best || l.level > best.level || (l.level === best.level && r.event.date > best.date))) best = { level: l.level, label: l.label, date: r.event.date, record: r };
      if (l.div) { var o = Q.DIV[l.div].order; if (!div || o < div.order) div = { order: o, label: l.label, record: r }; }
    });
    return { level: best, div: div };
  }
  // Highest ALP level passed: a qualification total (and DD) at or above that level's pass mark, at a competition of that
  // level or higher. null when the ALP pass marks aren't filled in.
  function levelPassed(records, disc) {
    var table = ALP_PASS[disc] || {}, levels = Object.keys(table).map(Number).sort(function (a, b) { return b - a; });
    if (!levels.length) return null;
    var out = { level: null };
    levels.some(function (L) {
      var hit = records.filter(function (r) {
        var l = recordLevel(r);
        return r.disc === disc && r.phase === 'Q' && l && l.level != null && l.level >= L;
      }).filter(function (r) {
        var v = values(r), tot = (v.total || v.vol || [])[0], dd = (v.dd || []).reduce(function (m, x) { return Math.max(m, x.value); }, 0);
        return tot && tot.value >= table[L].score && dd >= (table[L].dd || 0);
      }).sort(byDate).pop();
      if (hit) { out = { level: L, record: hit }; return true; }
      return false;
    });
    return out;
  }
  function alpReady(disc) { return Object.keys(ALP_PASS[disc] || {}).length > 0; }

  // Everything together. models: Sporttech event models; opts: { meta: [{ id, host }], merges }
  function analyse(models, opts) {
    opts = opts || {};
    var records = [], coverage = [], events = [];
    models.forEach(function (M, i) {
      var meta = (opts.meta || [])[i] || {};
      var e = readEvent(M, meta);
      records = records.concat(e.records); coverage = coverage.concat(e.coverage);
      events.push({ id: meta.id, title: e.title, date: e.date, host: meta.host || null, records: e.records.length });
    });
    var people = Q.applyMerges(Q.matchAthletes(records), opts.merges);
    people.forEach(function (p) {
      p.records.sort(byDate);
      p.discs = Q.DISC_ORDER.filter(function (d) { return p.records.some(function (r) { return r.disc === d; }); });
      p.clubs = p.clubs.filter(Boolean);
      p.nations = []; p.records.forEach(function (r) { if (r.athlete.nation && p.nations.indexOf(r.athlete.nation) < 0) p.nations.push(r.athlete.nation); });
      // Australian: competed at an Australian event (or the host isn't known).
      p.australian = p.records.some(function (r) { return !r.event.overseas; });
      p.latest = p.records.length ? p.records[p.records.length - 1].event.date : '';
    });
    people.sort(Q.byName);
    events.sort(function (a, b) { return (a.date || '').localeCompare(b.date || ''); });
    return { people: people, records: records, coverage: coverage, events: events };
  }

  // One athlete, one discipline, one phase ('Q', 'F' or 'QF'): everything the dashboard shows.
  function dashboard(person, disc, phase) {
    var recs = person.records.filter(function (r) { return r.disc === disc; });
    var metrics = METRICS[disc].filter(function (m) { return phase === 'QF' || m.phases.indexOf(phase) > -1; })
      .map(function (m) {
        var pts = points(recs, m, phase), s = summary(pts);
        return { metric: m, label: metricLabel(m, phase), points: pts, summary: s, trend: trend(m.unit, s) };
      }).filter(function (x) { return x.points.length; });
    return {
      disc: disc, phase: phase, records: recs.filter(function (r) { return phaseOk(r, phase); }),
      metrics: metrics, consistency: consistency(recs, disc, phase),
      competed: highestCompeted(recs, disc), passed: levelPassed(recs, disc), alpReady: alpReady(disc)
    };
  }

  var API = {
    HD_RULE_FROM: HD_RULE_FROM, AVG_MONTHS: AVG_MONTHS, ALP_PASS: ALP_PASS, INTL_LEVEL: INTL_LEVEL, METRICS: METRICS, ELEMENTS: ELEMENTS, STAGE_NAMES: STAGE_NAMES,
    readEvent: readEvent, values: values, points: points, summary: summary, trend: trend, consistency: consistency,
    highestCompeted: highestCompeted, levelPassed: levelPassed, recordLevel: recordLevel, analyse: analyse, dashboard: dashboard,
    fmt: fmt, metricLabel: metricLabel, monthsBefore: monthsBefore, byDate: byDate
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.AthleteRules = API;
})(this);
