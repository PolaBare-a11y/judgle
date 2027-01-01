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
     HD_WORLD_RULE_FROM  first day WGYM-sanctioned (international) events use them: HD at a WGYM event
                    before it is shown, not counted, even after HD_RULE_FROM
     AVG_MONTHS     how far back "average" looks, from the athlete's latest result
     ALP            Australian Levels Program pass marks (GA TRP ALP 2025 and Beyond, Version 1)
     INTL_LEVEL     international stream division -> the ALP level it counts as (the ALP's 1st routine equivalents)
   ========================================================================== */
(function (root) {
  'use strict';
  var Q = root.QualifyRules || (typeof require === 'function' ? require('./qualify-rules.js') : null);

  // Results before these dates aren't used: DMT and TUM moved to two counting E scores from the 2022 Australian
  // Championships (11-25 May 2022), so older marks don't compare.
  var DISC_FROM = { DMT: '2022-05-11', TUM: '2022-05-11' };
  var HD_RULE_FROM = '2026-09-17';         // AUS National Clubs 2026, the first event with the harsher HD deductions
  var HD_WORLD_RULE_FROM = '2026-11-01';   // the new rules at WGYM-sanctioned (international) events
  // WGYM-sanctioned events (a potentially harsher judging panel), marked on the chart, read from the name: World Cup,
  // World Championships, World Age Group, World Games, Olympics, continental championships, FIG / WGYM in the name.
  // Other overseas events (e.g. NZ competitions) aren't marked.
  var WORLD_EVENT = /\bworld\b|\bworlds\b|olympic|\b(oceania|oceanic|asian|european|pan[\s-]*am(erican)?|african|continental)\b.*\b(championships|champs|games|cup)\b|\b(FIG|WGYM)\b/i;
  // Only Seniors compete at a World Cup or the World Championships, and on Sporttech their competitions are often just "Men" or
  // "Individual Women". Overseas events only: an Australian event with no age group in the name can be a mixed category.
  var SENIOR_EVENT = /\bworld\s*cup\b|\bworld\s+(championships|champs)\b/i, NOT_SENIOR_EVENT = /\bjunior|\bage[\s-]*group|\bwagc\b|\byouth\b|\bfriendly\b/i;
  var AVG_MONTHS = 12;

  /* ALP pass marks, as written in the ALP (points). Each level: [code, [[format, where, marks], ...]] - any one alternative passes.
     marks: [score, DD] for everyone, or { W: [score, DD], M: [score, DD] }.
     TRP formats: 'prelim' 1st + 2nd routine, DD of the 2nd · 'vol2' 2nd routine and its DD (in a Senior-format round: the
       better routine) · 'best' the better of two voluntary routines (Senior format: Senior, Levels 8-10). Scores without
       time of flight (ExToF): time of flight is taken off international stream marks, which include it.
     DMT / TUM: 'prelim' both passes added, combined DD.
     where: 'any' · 'senior' Senior-format rounds · 'junior' international U13-U22 · 'youth' international U13-U17 ·
       'levelsU22' Levels rounds and U22 · 'levels' Levels rounds (TUM short track) · 'intl' international stream (TUM 8 skill) */
  var G = function (w, m) { return { W: w, M: m }; };
  var ALP = {
    TRP: [
      ['1', [['prelim', 'any', [55.0, 0.5]]]],
      ['2', [['prelim', 'any', [52.0, 0.8]]]],
      ['2A', [['prelim', 'any', [52.5, 1.3]]]],
      ['3', [['prelim', 'any', [52.5, 1.7]], ['vol2', 'any', [26.5, 1.7]]]],
      ['3A', [['prelim', 'any', [53.0, 2.1]], ['vol2', 'any', [27.0, 2.1]]]],
      ['4', [['prelim', 'any', [54.0, 3.1]], ['vol2', 'any', [28.0, 3.1]]]],
      ['4A', [['prelim', 'any', [54.5, 3.7]], ['vol2', 'any', [28.5, 3.7]]]],
      ['5', [['prelim', 'any', [55.0, 4.5]], ['vol2', 'any', [29.0, 4.5]]]],
      ['5A', [['prelim', 'any', [55.5, 5.2]], ['vol2', 'any', [29.5, 5.2]]]],
      ['6', [['prelim', 'any', [56.5, 6.0]], ['vol2', 'any', [30.5, 6.0]]]],
      ['6A', [['prelim', 'any', [57.0, 6.5]], ['vol2', 'any', [31.0, 6.5]]]],
      ['7', [['prelim', 'any', G([58.0, 7.2], [58.5, 7.9])], ['vol2', 'any', G([32.0, 7.2], [32.5, 7.9])]]],
      ['7A', [['prelim', 'levelsU22', G([62.5, 7.9], [63.5, 8.6])], ['prelim', 'youth', G([58.5, 7.9], [59.5, 8.6])],
        ['vol2', 'any', G([32.5, 7.9], [33.0, 8.6])]]],
      ['8', [['best', 'senior', G([34.0, 9.0], [35.0, 10.3])], ['vol2', 'junior', G([34.0, 9.0], [35.0, 10.3])]]],
      ['8A', [['best', 'senior', G([35.0, 10.0], [37.0, 11.4])], ['vol2', 'junior', G([35.0, 10.0], [37.0, 11.4])]]],
      ['9', [['best', 'senior', G([35.5, 10.7], [38.0, 12.5])], ['prelim', 'junior', G([63.0, 10.7], [65.0, 12.5])],
        ['vol2', 'junior', G([35.5, 10.7], [38.0, 12.5])]]],
      ['9A', [['best', 'senior', G([37.0, 11.4], [38.5, 14.0])], ['vol2', 'junior', G([37.0, 11.4], [38.5, 14.0])]]],
      ['10', [['best', 'senior', G([37.5, 12.5], [39.0, 14.5])], ['vol2', 'junior', G([37.5, 12.5], [39.0, 14.5])]]],
      ['10A', [['best', 'senior', G([39.0, 14.0], [41.5, 16.0])], ['vol2', 'junior', G([39.0, 14.0], [41.5, 16.0])]]]
    ],
    DMT: [
      ['1', [['prelim', 'any', [38.0, 0.4]]]], ['2', [['prelim', 'any', [38.2, 0.5]]]], ['2A', [['prelim', 'any', [38.5, 0.7]]]],
      ['3', [['prelim', 'any', [39.0, 1.1]]]], ['3A', [['prelim', 'any', [39.5, 1.5]]]],
      ['4', [['prelim', 'any', [39.5, 2.0]]]], ['4A', [['prelim', 'any', [40.0, 2.5]]]],
      ['5', [['prelim', 'any', [40.5, 2.9]]]], ['5A', [['prelim', 'any', [41.0, 3.4]]]],
      ['6', [['prelim', 'any', [41.5, 4.0]]]], ['6A', [['prelim', 'any', G([42.0, 4.8], [42.5, 5.3])]]],
      ['7', [['prelim', 'any', G([43.0, 6.0], [43.5, 6.7])]]], ['7A', [['prelim', 'any', G([44.0, 6.8], [45.0, 8.1])]]],
      ['8', [['prelim', 'any', G([45.0, 8.0], [46.0, 9.2])]]], ['8A', [['prelim', 'any', G([45.5, 8.8], [47.0, 10.4])]]],
      ['9', [['prelim', 'any', G([46.5, 9.6], [48.5, 11.6])]]], ['9A', [['prelim', 'any', G([47.0, 10.4], [49.5, 12.8])]]],
      ['10', [['prelim', 'any', G([47.5, 10.8], [50.5, 14.0])]]], ['10A', [['prelim', 'any', G([48.0, 11.2], [52.0, 15.2])]]]
    ],
    TUM: [
      ['1', [['prelim', 'any', [35.0, 0.0]]]], ['2', [['prelim', 'any', [35.0, 0.2]]]], ['2A', [['prelim', 'any', [35.0, 0.3]]]],
      ['3', [['prelim', 'any', [35.5, 0.5]]]], ['3A', [['prelim', 'any', [36.0, 0.7]]]],
      ['4', [['prelim', 'levels', [37.0, 1.9]]]],
      ['4A', [['prelim', 'levels', [37.5, 2.1]], ['prelim', 'intl', [34.5, 2.7]]]],
      ['5', [['prelim', 'levels', [37.5, 2.4]], ['prelim', 'intl', [35.0, 3.0]]]],
      ['5A', [['prelim', 'levels', [38.0, 3.0]], ['prelim', 'intl', [35.5, 3.6]]]],
      ['6', [['prelim', 'levels', [39.0, 3.6]], ['prelim', 'intl', [36.0, 4.2]]]],
      ['6A', [['prelim', 'levels', [39.5, 4.2]], ['prelim', 'intl', [36.5, 4.8]]]],
      ['7', [['prelim', 'levels', [40.0, 4.8]], ['prelim', 'intl', [38.0, 5.6]]]],
      ['7A', [['prelim', 'levels', [40.5, 5.4]], ['prelim', 'intl', [38.5, 6.0]]]],
      ['8', [['prelim', 'levels', [41.0, 5.9]], ['prelim', 'intl', [39.5, 6.5]]]],
      ['8A', [['prelim', 'levels', G([41.5, 6.3], [41.5, 6.5])], ['prelim', 'intl', G([40.0, 6.9], [40.0, 7.1])]]],
      ['9', [['prelim', 'levels', G([42.0, 6.6], [42.0, 6.9])], ['prelim', 'intl', G([40.5, 7.2], [41.0, 7.5])]]],
      ['9A', [['prelim', 'levels', G([42.0, 6.9], [43.5, 8.3])], ['prelim', 'intl', G([41.0, 7.5], [42.5, 8.9])]]],
      ['10', [['prelim', 'levels', G([43.5, 8.1], [45.0, 9.8])], ['prelim', 'intl', G([43.0, 9.1], [45.5, 11.6])]]],
      ['10A', [['prelim', 'levels', G([44.5, 9.2], [46.5, 11.2])], ['prelim', 'intl', G([44.0, 10.2], [47.0, 13.0])]]]
    ]
  };
  // International stream division -> level (the ALP's 1st voluntary equivalents; Senior is the Level 8 format).
  var INTL_LEVEL = { Y13: '5A', Y15: '6A', JU17: '7', J17: '7A', SEN: '8' };
  // Level code -> order ('7' < '7A' < '8').
  function levelRank(code) { var m = String(code || '').match(/^(\d+)(A?)$/); return m ? +m[1] * 2 + (m[2] ? 1 : 0) : -1; }
  // Senior (international stream) is grouped as Levels 8-10.
  function levelLabel(code, div) { return div === 'SEN' ? 'Level 8-10' : 'Level ' + code; }

  var ELEMENTS = { TRP: 10, DMT: 2, TUM: 8 };          // a complete routine / pass
  var Q_KINDS = [0, 6], F_KINDS = [1, 2, 3, 7, 8, 4, 5];   // team semi-final (4) and team final (5) are finals too
  var STAGE_NAMES = { 0: 'Qualification', 6: 'Qualification', 1: 'Quarter-final', 2: 'Semi-final', 3: 'Final', 8: 'Final 1', 7: 'Final 2', 4: 'Team semi-final', 5: 'Team final' };
  var CHECKED_STATES = [2, 3, 5], SKIP_SUBSTATES = [1, 5, 6, 7];   // as qualify-rules: DNS, DSQ, DQB, DNC skipped

  function n(v) { return typeof v === 'number' && isFinite(v) ? v : 0; }
  // Skill-by-skill execution: Sporttech's Deducts_G holds the panel's deduction for each skill in tenths
  // ([0]-[9] the skills, [10] the landing, [11] the A column at the end). Competitions that put the whole deduction in
  // the A column (or a results book, which has none) give null. -> { e: [tenths per skill done], land: tenths } | null
  var SKILL_LAND = 10, SKILL_A = 11;
  function skillDeducts(f, need) {
    var d = f && f.Deducts_G; if (!d || typeof d !== 'object') return null;
    function get(i) { var v = Array.isArray(d) ? d[i] : d[String(i)]; return typeof v === 'number' && isFinite(v) ? v : 0; }
    var done = Math.min(n(f.NElements), need || 10), e = [], sum = 0;
    for (var i = 0; i < done; i++) { e.push(get(i)); sum += get(i); }
    if (!done || !sum || get(SKILL_A) > sum) return null;
    return { e: e, land: get(SKILL_LAND) + get(SKILL_A) };
  }
  // Short-track tumbling entered as 8 elements: drop the three lead-ins so skill 1 is the first real skill.
  function leadSkip(sk, k) { return sk && k ? { e: sk.e.slice(k), land: sk.land } : sk; }
  function usable(f) { return f && CHECKED_STATES.indexOf(f.State) > -1 && SKIP_SUBSTATES.indexOf(f.SubState) < 0; }

  // Metrics, in tile / chart order. unit: how the raw number is shown. phases: which rounds give it.
  // perEvent: worked out per competition (all its rounds in view together), not per round.
  var COMPLETION = [
    { id: 'complete', label: 'Routines completed', short: 'Routines', unit: 'pct', phases: 'QF', perEvent: true, note: 'routines with every skill' },
    { id: 'skills', label: 'Skills completed', short: 'Skills', unit: 'pct', phases: 'QF', perEvent: true, note: 'skills done out of skills due (9 of 10 = 90%)' }
  ];
  var METRICS = {
    TRP: [
      { id: 'r2', label: '2nd routine', short: 'R2', unit: 'score', phases: 'Q', note: 'Levels, Youth and Junior qualification; Senior and Levels 8-10: the better routine (one-routine events: that routine)' },
      { id: 'r1', label: '1st routine', short: 'R1', unit: 'score', phases: 'Q', note: 'Levels, Youth and Junior qualification' },
      { id: 'fin', label: 'Final', short: 'F', unit: 'score', phases: 'F', note: 'every final, team finals included' },
      { id: 'total', label: 'Qualification total', short: 'Q total', unit: 'score', phases: 'Q', note: '1st + 2nd routine (not Senior)' },
      { id: 'dd', label: 'DD', short: 'DD', unit: 'dd', phases: 'QF', note: '2nd routines (Senior: better routine) and finals' },
      { id: 'tof', label: 'Time of flight', short: 'ToF', unit: 'tof', phases: 'QF', note: 'complete routines' },
      { id: 'hd', label: 'HD', short: 'HD', unit: 'hd', phases: 'QF', note: 'complete routines', ruleFrom: HD_RULE_FROM, worldRuleFrom: HD_WORLD_RULE_FROM },
      { id: 'e', label: 'Execution', short: 'E', unit: 'e', phases: 'QF', note: 'complete routines' }
    ].concat(COMPLETION),
    DMT: [
      { id: 'total', label: { Q: 'Qualification total', F: 'Final total', QF: 'Round total' }, short: 'Total', unit: 'score', phases: 'QF', note: 'both passes' },
      { id: 'dd', label: 'DD', short: 'DD', unit: 'dd', phases: 'QF', note: 'both passes' },
      { id: 'pass', label: 'Single pass', short: 'Pass', unit: 'score', phases: 'QF' },
      { id: 'passDd', label: 'Single pass DD', short: 'Pass DD', unit: 'dd', phases: 'QF' },
      { id: 'e', label: 'Execution (pass)', short: 'E', unit: 'e', phases: 'QF', note: 'complete passes' },
      // CJP penalty on a pass: in double mini and tumbling mostly the landing (landing area), so it tracks landing accuracy.
      { id: 'pen', label: 'Landing penalty (CJP)', short: 'Landing penalty', unit: 'pen', phases: 'QF', lower: true, note: 'complete passes; lower is better' }
    ].concat(COMPLETION)
  };
  METRICS.TUM = METRICS.DMT;
  function metricLabel(m, phase) { return typeof m.label === 'string' ? m.label : m.label[phase] || m.label.QF; }

  function fmt(unit, v) {
    if (v == null || !isFinite(v)) return '-';
    if (unit === 'score' || unit === 'tof') return (v / 1000).toFixed(3);
    if (unit === 'hd') return (v / 100).toFixed(2);
    if (unit === 'pct') return Math.round(v) + '%';
    return (v / 10).toFixed(1);
  }
  // Size of a "real" change for the trend arrow, in raw units.
  var STEP = { score: 100, tof: 50, hd: 5, dd: 1, e: 1, pct: 5, pen: 1 };

  // A Senior competition with no age group in its name: Sporttech's own age group says so, or it is a Seniors-only event.
  function seniorComp(ev, comp, meta) {
    if (comp.AgeGroup) return /^SEN/i.test(comp.AgeGroup);
    var names = (ev.Title || '') + ' ' + (meta.name || '');
    return SENIOR_EVENT.test(names) && !NOT_SENIOR_EVENT.test(names + ' ' + (comp.Title || ''));
  }

  /* ---------- the same event from two places: its WGYM results book, and Sporttech ---------- */
  function worldKind(name) {
    return /\bworld\s*cup\b/i.test(name) ? 'cup' : /\bjunior world|\bworld age[\s-]*group|\bwagc\b/i.test(name) ? 'ages' : /\bworld\s+(championships|champs)\b/i.test(name) ? 'worlds' : '';
  }
  // The WGYM event number: a results book has it (fig), and Sporttech names often end with it ("ID 18300").
  function wgymId(ev) { var m = /\bID\s*(\d{4,6})\b/i.exec(ev.name || ''); return String(ev.fig || (m ? m[1] : '') || ''); }
  function sameEvent(a, b) {
    var x = wgymId(a), y = wgymId(b); if (x && y) return x === y;
    var k = worldKind(a.name || ''), days = Math.abs(Date.parse(a.begin) - Date.parse(b.begin)) / 864e5;
    return !!k && k === worldKind(b.name || '') && days <= 3;
  }
  // Individual routines with a score in an event model.
  function routineCount(M) {
    var c = 0, perfs = (M && M.Performances) || {}, frames = (M && M.Frames) || {};
    Object.keys(perfs).forEach(function (k) { var p = perfs[k]; if ((p.Athletes || []).length === 1) (p.Frames || []).forEach(function (f) { if (usable(frames[f]) && n(frames[f].MarkTTT_G)) c++; }); });
    return c;
  }
  // events: [{ id, name, begin, fig, book }] -> the ids to leave out, so that no event counts twice. The results book is the one kept.
  // With models ({ id: event model }), Sporttech's copy is kept instead when it has every routine: it has the skill-by-skill deductions too.
  function copies(events, models) {
    var out = [], books = events.filter(function (e) { return e.book; });
    events.forEach(function (e) {
      if (e.book) return;
      var mine = books.filter(function (b) { return sameEvent(b, e); }); if (!mine.length) return;       // one Sporttech event can hold two books (WAGC and Junior Worlds)
      var whole = models && models[e.id] && mine.every(function (b) { return models[b.id]; }) &&
        routineCount(models[e.id]) >= mine.reduce(function (s, b) { return s + routineCount(models[b.id]); }, 0);
      out = out.concat(whole ? mine.map(function (b) { return b.id; }) : e.id);
    });
    return out;
  }

  // One Sporttech event -> one record per athlete, competition and round (qualification rounds together).
  // meta: { id, host, name } (host: 'Australia', a state, 'Other' for overseas events, or null when not known; name: its name on the Events page)
  function readEvent(M, meta) {
    meta = meta || {};
    var ev = M.Event || {}, date = String(ev.StartDate || '').slice(0, 10), year = +date.slice(0, 4) || null;
    var comps = M.Competitions || {}, stages = M.Stages || {}, groups = M.Groups || {},
      perfs = M.Performances || {}, frames = M.Frames || {}, athletes = M.Athletes || {};
    var overseas = meta.host === 'Other';     // not run by Gymnastics Australia or a state body
    var records = [], coverage = [];
    Object.keys(comps).forEach(function (cid) {
      var comp = comps[cid], cs = Q.competitionSource(comp);
      // "Level 7A" etc. (non-badged levels) aren't read by the shared name reader.
      var la = !cs.source && String(comp.Title || '').match(/\blevel\s*(\d{1,2})\s*a\b/i);
      if (la) cs = Object.assign({}, cs, { source: { kind: 'level', level: +la[1], a: true, label: 'Level ' + la[1] + 'A' } });
      if (!cs.source && overseas && seniorComp(ev, comp, meta)) cs = Object.assign({}, cs, { source: { kind: 'intl', div: 'SEN', label: 'Senior' } });
      var cov = { event: ev.Title || '', title: comp.Title, disc: cs.disc, source: cs.source, athletes: 0 };
      coverage.push(cov);
      if (['TRP', 'DMT', 'TUM'].indexOf(cs.disc) < 0) { cov.note = cs.note; return; }
      var team = /\bteams?\b/i.test(comp.Title || '');
      var rounds = {};   // 'Q' or stage id -> { kind, byAthlete, order }
      (comp.Stages || []).forEach(function (sid) {
        var st = stages[sid]; if (!st) return;
        var isQ = Q_KINDS.indexOf(st.Kind) > -1;
        if (!isQ && F_KINDS.indexOf(st.Kind) < 0) return;
        var key = isQ ? 'Q' : 'S' + sid;
        var rd = rounds[key] || (rounds[key] = { kind: isQ ? 0 : st.Kind, phase: isQ ? 'Q' : 'F', byAthlete: {}, kinds: {}, order: [], sub: [], stageId: st.ID != null ? st.ID : +sid });
        rd.sub.push(st.Kind);
        (st.Groups || []).forEach(function (gid) {
          var g = groups[gid]; if (!g) return;
          (g.Performances || []).forEach(function (pid) {
            var p = perfs[pid]; if (!p || (p.Athletes || []).length !== 1) return;
            var aid = p.Athletes[0];
            if (!rd.byAthlete[aid]) { rd.byAthlete[aid] = []; rd.kinds[aid] = []; rd.order.push(aid); }
            (p.Frames || []).forEach(function (fid) { rd.byAthlete[aid].push(frames[fid] || null); rd.kinds[aid].push(st.Kind); });
          });
        });
      });
      var seen = {};
      // Skills a complete routine / pass has in this competition: TRP 10, DMT 2; TUM 8, or fewer for short-track
      // Levels passes (5 skills): the most any athlete did here.
      var need = ELEMENTS[cs.disc];
      if (cs.disc === 'TUM') {
        var most = 0;
        Object.keys(rounds).forEach(function (k) { Object.keys(rounds[k].byAthlete).forEach(function (aid) { rounds[k].byAthlete[aid].forEach(function (f) { if (usable(f)) most = Math.max(most, n(f.NElements)); }); }); });
        if (most > 0 && most < need) need = most;
      }
      // Tumbling short track (5 skills) vs 8 skill passes. Short-track passes are entered either as 5 elements (need 5 above)
      // or as 8 with three lead-in skills that get no execution deduction: a competition where most passes judged skill by
      // skill have nothing on skills 1-3 is short track, and its passes' skills are read from the 4th on.
      var track = cs.disc === 'TUM' ? (need < 8 ? 5 : 8) : null, leadIns = 0;
      if (cs.disc === 'TUM' && need >= 8) {
        var judged = 0, zero = 0;
        Object.keys(rounds).forEach(function (k) { Object.keys(rounds[k].byAthlete).forEach(function (aid) { rounds[k].byAthlete[aid].forEach(function (f) {
          var sk = usable(f) && n(f.NElements) >= 8 ? skillDeducts(f, 8) : null; if (!sk) return;
          judged++; if (!sk.e[0] && !sk.e[1] && !sk.e[2]) zero++;
        }); }); });
        if (judged && zero * 2 >= judged) { track = 5; leadIns = 3; }
      }
      // Qualification 2 after Qualification: put Q frames in that order (as qualify-rules does).
      Object.keys(rounds).forEach(function (key) {
        var rd = rounds[key];
        // One routine per athlete in TRP qualification: nobody has a 2nd routine.
        var single = cs.disc === 'TRP' && rd.phase === 'Q' && rd.order.length > 0 && rd.order.every(function (aid) {
          return rd.byAthlete[aid].slice(1).every(function (f) { return !f || !f.State; });
        });
        var teamRound = team || rd.kind === 4 || rd.kind === 5;
        rd.order.forEach(function (aid) {
          var a = athletes[aid] || {}, fr = rd.byAthlete[aid];
          var routines = [];
          fr.forEach(function (f, i) {
            if (!usable(f)) return;
            // kind: the stage it was done in (0 Qualification, 6 Qualification 2, 3 Final ...)
            routines.push({ n: i + 1, kind: rd.kinds[aid][i], mark: n(f.MarkTTT_G), dd: n(f.DifficultyT_G), tof: n(f.TimeTMS_G), hd: n(f.Displacement_G), e: n(f.ETotalT_G),
              elements: n(f.NElements), need: need, complete: n(f.NElements) >= need, rank: f.Rank_G == null ? null : f.Rank_G,
              skills: leadSkip(skillDeducts(f, need), leadIns), track: track, pen: f.PenaltyT == null ? null : n(f.PenaltyT) });
          });
          if (!seen[aid]) { seen[aid] = 1; cov.athletes++; }
          var rep = String(a.Representing || '').trim(), nation = overseas && /^[A-Z]{3}$/.test(rep), who = Q.readAthlete(a, aid);
          if (nation) { who.club = ''; who.nation = rep; } else who.nation = '';
          records.push({
            event: { id: meta.id || ev.UUID || ev.ID || '', title: ev.Title || '', year: year, date: date, host: meta.host || null, overseas: overseas, world: WORLD_EVENT.test(ev.Title || '') },
            comp: { id: comp.ID, title: comp.Title }, disc: cs.disc, source: cs.source, compGender: cs.gender,
            phase: rd.phase, stageKind: rd.kind, stage: STAGE_NAMES[rd.kind] || 'Round', stageId: rd.stageId, single: single,
            // Senior format: two voluntary routines, the better one counts (Senior, and Levels 8-10 in the ALP). Team
            // competitions ("International TEAM TRP Male") are read the same way: each routine on its own, no total.
            // A trampoline competition with no level or age group in its name is read as Senior format too, so two
            // routines are never added into a total by guesswork.
            senior: teamRound || (cs.disc === 'TRP' && !cs.source) || !!(cs.source && ((cs.source.kind === 'intl' && cs.source.div === 'SEN') || (cs.source.kind === 'level' && cs.source.level >= 8))),
            team: teamRound,
            athlete: who,
            routines: routines, aid: aid,
            frames: fr.length
          });
        });
      });
    });
    // Team competitions repeat the individual routines (same frames copied into the team round): leave out a team
    // record whose routines are all already in one of the athlete's individual rounds at this event.
    // Time of flight, HD and E are in it too: a team final routine can score the same as a qualification routine by chance.
    function sig(x) { return [x.mark, x.dd, x.elements, x.tof, x.hd, x.e].join('/'); }
    var own = {};
    records.forEach(function (r) { if (!r.team) r.routines.forEach(function (x) { own[r.aid + '|' + r.disc + '|' + sig(x)] = 1; }); });
    records = records.filter(function (r) {
      return !r.team || !r.routines.length || !r.routines.every(function (x) { return own[r.aid + '|' + r.disc + '|' + sig(x)]; });
    });
    return { records: records, coverage: coverage, title: ev.Title || '', date: date };
  }

  // Order in an event: qualification before finals, Final 1 before Final 2.
  var KIND_ORDER = { 0: 0, 1: 1, 2: 2, 8: 3, 3: 4, 7: 5, 4: 6, 5: 7 };
  function byDate(a, b) {
    return (a.event.date || '').localeCompare(b.event.date || '') || (a.event.title || '').localeCompare(b.event.title || '') ||
      (KIND_ORDER[a.stageKind] - KIND_ORDER[b.stageKind]) || String(a.comp.title).localeCompare(String(b.comp.title));
  }

  // The numbers one record gives: { metricId: [{ value, routine }] }
  // Only complete routines / passes give numbers (an interrupted one would drag them down); completion tracks the rest.
  // TRP: R1 and R2 in Levels, Youth and Junior qualification (a one-routine event's routine is its R2); in Senior-format
  // qualification (Senior, Levels 8-10, unnamed categories) the better routine goes on the R2 line, so the line runs
  // on like for like from junior to senior; F: every final (individual and team). DD: those R2 routines and finals.
  function values(r) {
    var out = {}, rs = r.routines, ok = rs.filter(function (x) { return x.complete; });
    function add(id, v, routine) { (out[id] = out[id] || []).push({ value: v, routine: routine }); }
    function byN(k) { return ok.filter(function (x) { return x.n === k; })[0]; }
    function best(list) { return list.reduce(function (m, x) { return !m || x.mark > m.mark ? x : m; }, null); }
    if (r.disc === 'TRP') {
      var vols = [];
      if (r.phase === 'F') { var f = ok[0]; if (f) { add('fin', f.mark, f.n); vols.push(f); } }
      else if (r.senior) { var b = best(ok.filter(function (x) { return x.n <= 2; })); if (b) { add('r2', b.mark, b.n); vols.push(b); } }
      else if (r.single) { var o = byN(1); if (o) { add('r2', o.mark, 1); vols.push(o); } }
      else {
        var r1 = byN(1), r2 = byN(2);
        if (r1) add('r1', r1.mark, 1);
        if (r2) { add('r2', r2.mark, 2); vols.push(r2); }
        if (r1 && r2) add('total', r1.mark + r2.mark, null);
      }
      vols.forEach(function (x) { if (x.dd) add('dd', x.dd, x.n); });
      ok.forEach(function (x) {
        if (x.tof) add('tof', x.tof, x.n);
        if (x.hd) add('hd', x.hd, x.n);
        if (x.e) add('e', x.e, x.n);
      });
    } else {
      var pair = rs.filter(function (x) { return x.n <= 2; }), done = pair.filter(function (x) { return x.complete; });
      if (pair.length === 2 && done.length === 2) { add('total', pair[0].mark + pair[1].mark, null); add('dd', pair[0].dd + pair[1].dd, null); }
      done.forEach(function (x) { add('pass', x.mark, x.n); add('passDd', x.dd, x.n); if (x.e) add('e', x.e, x.n); if (x.pen != null) add('pen', x.pen, x.n); });
    }
    return out;
  }
  // Completion counts for some rounds: routines started and complete, skills done out of skills due.
  function completion(records) {
    var c = { started: 0, done: 0, skills: 0, due: 0 };
    records.forEach(function (r) {
      r.routines.forEach(function (x) {
        var need = x.need || ELEMENTS[r.disc] || 10;
        c.started++; if (x.complete) c.done++; c.due += need; c.skills += Math.min(x.elements, need);
      });
    });
    c.routines = c.started ? c.done / c.started * 100 : null;
    c.skillRate = c.due ? c.skills / c.due * 100 : null;
    return c;
  }

  function phaseOk(r, phase) { return phase === 'QF' || r.phase === phase; }
  function monthsBefore(date, months) {
    var d = new Date(date + 'T00:00:00Z'); if (isNaN(d)) return '';
    d.setUTCMonth(d.getUTCMonth() - months);
    return d.toISOString().slice(0, 10);
  }

  // Every point for one metric: [{ date, value, record, routine, old }] in date order.
  // old: before the metric's rule change (HD before AUS National Clubs 2026, or at a WGYM event before 1 Nov 2026):
  // shown, but not in best / average / latest.
  function isOld(metric, ev) {
    if (!ev.date) return false;
    if (metric.ruleFrom && ev.date < metric.ruleFrom) return true;
    return !!(metric.worldRuleFrom && ev.world && ev.date < metric.worldRuleFrom);
  }
  function points(records, metric, phase) {
    var out = [], list = records.filter(function (r) { return phaseOk(r, phase); }).slice().sort(byDate);
    if (metric.perEvent) {
      // One point per competition: every round of it in view together.
      var byEv = [];
      list.forEach(function (r) { var l = byEv[byEv.length - 1]; if (l && l.id === r.event.id && l.date === r.event.date) l.recs.push(r); else byEv.push({ id: r.event.id, date: r.event.date, recs: [r] }); });
      byEv.forEach(function (ev) {
        var c = completion(ev.recs), v = metric.id === 'skills' ? c.skillRate : c.routines;
        if (v != null) out.push({ date: ev.date, value: Math.round(v * 10) / 10, record: ev.recs[ev.recs.length - 1], records: ev.recs, counts: c, old: false });
      });
      return out;
    }
    list.forEach(function (r) {
      (values(r)[metric.id] || []).forEach(function (v) {
        out.push({ date: r.event.date, value: v.value, record: r, routine: v.routine, old: isOld(metric, r.event) });
      });
    });
    return out;
  }

  // Best, average (AVG_MONTHS up to the latest result) and latest of the points that count.
  // lower: a number where less is better (CJP penalty): best is the lowest.
  function summary(pts, lower) {
    var use = pts.filter(function (p) { return !p.old; });
    if (!use.length) return null;
    var better = function (p, b) { return !b || (lower ? p.value < b.value : p.value > b.value); };
    var best = use.reduce(function (b, p) { return better(p, b) ? p : b; }, null);
    var latestDate = use[use.length - 1].date;
    var latest = use.filter(function (p) { return p.date === latestDate; });
    // Several values on the latest date (e.g. both senior routines): the latest round's best.
    var lastRec = latest[latest.length - 1].record;
    var latestP = latest.filter(function (p) { return p.record === lastRec; }).reduce(function (b, p) { return better(p, b) ? p : b; }, null);
    var from = monthsBefore(latestDate, AVG_MONTHS);
    var win = use.filter(function (p) { return !from || p.date > from; });
    var avg = win.reduce(function (s, p) { return s + p.value; }, 0) / win.length;
    var sd = Math.sqrt(win.reduce(function (s, p) { return s + Math.pow(p.value - avg, 2); }, 0) / win.length);
    // recent: best in the 12-month window (the tile's headline); best: personal best of every result (PB).
    var recent = win.reduce(function (b, p) { return better(p, b) ? p : b; }, null);
    return { best: best, recent: recent, latest: latestP, avg: avg, sd: sd, n: win.length, from: from, to: latestDate, count: use.length };
  }
  // 1 latest above average, -1 below (lower: 1 means better, i.e. below average).
  function trend(unit, s, lower) {
    if (!s || s.n < 2) return 0;
    var d = (s.latest.value - s.avg) * (lower ? -1 : 1), step = STEP[unit] || 1;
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

  /* Skill by skill: averages per skill number for the routines asked for.
     Routine keys: 'r1' / 'r2' qualification routine (or pass) 1 and 2, 'f' finals. Only routines judged skill by skill
     count, and only complete ones (as every other number). track (tumbling): 5 short track or 8 skill passes, as they
     don't line up skill for skill.
     -> { keys, routines, need, e: [{ avg, n, min, max }] per skill, land, pen (CJP penalty): { avg, n, min, max } } | null */
  function routineKey(r, x) { return r.phase === 'F' ? 'f' : x.n <= 2 ? 'r' + x.n : null; }
  // Tumbling tracks among complete routines judged skill by skill: [5, 8], [8] ...
  function skillTracks(records) {
    var t = {}; records.forEach(function (r) { r.routines.forEach(function (x) { if (x.skills && x.complete && x.track) t[x.track] = 1; }); });
    return Object.keys(t).map(Number).sort();
  }
  function skillProfile(records, keys, track) {
    var list = [];
    records.forEach(function (r) { r.routines.forEach(function (x) {
      var k = routineKey(r, x);
      if (x.skills && x.complete && k && keys.indexOf(k) > -1 && (!track || x.track === track)) list.push(x);
    }); });
    if (!list.length) return null;
    var need = Math.max.apply(null, list.map(function (x) { return x.skills.e.length; }));
    var e = [], land = [], pen = [];
    for (var i = 0; i < need; i++) e.push([]);
    list.forEach(function (x) {
      x.skills.e.forEach(function (v, i) { e[i].push(v); });
      land.push(x.skills.land);
      if (x.pen != null) pen.push(x.pen);
    });
    function stats(vs) {
      if (!vs.length) return { avg: null, n: 0, min: null, max: null };
      return { avg: vs.reduce(function (s, v) { return s + v; }, 0) / vs.length, n: vs.length, min: Math.min.apply(null, vs), max: Math.max.apply(null, vs) };
    }
    return { keys: keys, track: track || null, routines: list.length, need: need, e: e.map(stats), land: stats(land), pen: stats(pen) };
  }

  // Level an athlete's competition counts as: { code, label, div } (international stream via INTL_LEVEL).
  function recordLevel(r) {
    if (!r.source) return null;
    if (r.source.kind === 'level') return { code: r.source.level + (r.source.a ? 'A' : ''), label: r.source.label };
    return { code: INTL_LEVEL[r.source.div] || null, label: r.source.label, div: r.source.div };
  }
  // Highest level competed (international stream divisions count as their ALP level) and the highest international division.
  function highestCompeted(records, disc) {
    var best = null, div = null;
    records.forEach(function (r) {
      if (r.disc !== disc) return;
      var l = recordLevel(r); if (!l) return;
      var rank = levelRank(l.code);
      if (l.code && (!best || rank > best.rank || (rank === best.rank && r.event.date > best.date))) best = { code: l.code, rank: rank, label: levelLabel(l.code, l.div), from: l.div ? l.label : null, date: r.event.date, record: r };
      if (l.div) { var o = Q.DIV[l.div].order; if (!div || o < div.order) div = { order: o, label: l.label, record: r }; }
    });
    return { level: best, div: div };
  }

  // What one qualification round gives for the ALP: { prelim: [score, dd], vol2: [..], best: [..] } in thousandths / tenths,
  // and the kinds of round it is ('senior', 'junior', 'youth', 'levelsU22', 'levels', 'intl').
  function alpRound(r) {
    // Complete routines / passes only (an interrupted routine doesn't pass a level).
    var intl = !!(r.source && r.source.kind === 'intl'), rs = r.routines.filter(function (x) { return x.complete; }), out = {}, kinds = { any: 1 };
    function by(k) { return rs.filter(function (x) { return x.n === k; })[0]; }
    if (r.disc === 'TRP') {
      var ex = function (x) { return x.mark - (intl ? x.tof : 0); };
      if (r.senior) {
        var b = rs.filter(function (x) { return x.n <= 2; }).reduce(function (m, x) { return !m || ex(x) > ex(m) ? x : m; }, null);
        if (b) out.best = out.vol2 = [ex(b), b.dd];
      } else if (r.single) {
        var o = by(1); if (o) out.vol2 = [ex(o), o.dd];
      } else {
        var r1 = by(1), r2 = by(2);
        if (r2) out.vol2 = [ex(r2), r2.dd];
        if (r1 && r2) out.prelim = [ex(r1) + ex(r2), r2.dd];
      }
    } else {
      var p = rs.filter(function (x) { return x.n <= 2; });
      if (p.length === 2) out.prelim = [p[0].mark + p[1].mark, p[0].dd + p[1].dd];
    }
    if (r.senior) kinds.senior = 1;
    if (intl) {
      kinds.intl = 1;
      if (r.source.div !== 'SEN') kinds.junior = 1;
      if (['Y13', 'Y15', 'JU17'].indexOf(r.source.div) > -1) kinds.youth = 1;
      if (r.source.div === 'J17') kinds.levelsU22 = 1;
    } else if (r.source && r.source.kind === 'level') { kinds.levels = 1; kinds.levelsU22 = 1; }
    return { values: out, kinds: kinds };
  }
  // The ALP levels one round meets. gender: 'W', 'M' or null (unknown: the women's mark, flagged).
  function roundPasses(r, gender) {
    var a = alpRound(r), out = [];
    (ALP[r.disc] || []).forEach(function (lv) {
      var hit = null;
      lv[1].some(function (alt) {
        var v = a.values[alt[0]]; if (!v || !a.kinds[alt[1]]) return false;
        var mk = Array.isArray(alt[2]) ? alt[2] : alt[2][gender || 'W'];
        if (v[0] >= Math.round(mk[0] * 1000) && v[1] >= Math.round(mk[1] * 10)) { hit = { format: alt[0], mark: mk, value: v, gendered: !Array.isArray(alt[2]) }; return true; }
        return false;
      });
      if (hit) out.push({ code: lv[0], rank: levelRank(lv[0]), record: r, hit: hit });
    });
    return out;
  }
  // Highest ALP level passed from qualification rounds (any Levels or international stream round meeting the marks):
  // { badged: { code, record, hit } | null, a: the highest A level if above it, genderCheck: true when it rests on an
  //   unknown gender (women's mark used) }
  function levelPassed(records, disc, personGender) {
    var all = [];
    records.forEach(function (r) {
      if (r.disc !== disc || r.phase !== 'Q' || !r.source) return;
      var g = r.compGender || r.athlete.gender || personGender || null;
      roundPasses(r, g === 'F' ? 'W' : g === 'M' ? 'M' : null).forEach(function (p) { p.genderUnknown = !g; all.push(p); });
    });
    function top(list) { return list.sort(function (x, y) { return y.rank - x.rank || (x.record.event.date || '').localeCompare(y.record.event.date || ''); })[0] || null; }
    var badged = top(all.filter(function (p) { return !/A$/.test(p.code); }));
    var a = top(all.filter(function (p) { return /A$/.test(p.code); }));
    if (a && badged && a.rank < badged.rank) a = null;
    var shown = [badged, a].filter(Boolean);
    return { badged: badged, a: a, genderCheck: shown.some(function (p) { return p.genderUnknown && p.hit.gendered; }) };
  }
  // Next badged level up and its marks (for the gender given), for the tile.
  function nextLevel(disc, code) {
    var list = (ALP[disc] || []).filter(function (lv) { return !/A$/.test(lv[0]) && levelRank(lv[0]) > levelRank(code || '0'); });
    return list[0] || null;
  }

  // Everything together. models: Sporttech event models; opts: { meta: [{ id, host }], merges }
  // A state team rather than a club: "QLD", "Team NSW", "Queensland State Team", "Gymnastics Victoria", "Gymnastics Australia".
  var STATE_TEAM = /^(?:(?:team|gymnastics)\s+)?(?:qld|nsw|vic|sa|wa|tas|act|nt|aus|queensland|new south wales|victoria|south australia|western australia|tasmania|australian capital territory|northern territory|australia)(?:\s+(?:state\s+)?(?:team|squad|gymnastics|trampoline|program))?$/i;
  // Another nation entered at an Australian event ("NZL", "New Zealand", "Team Japan"): not an ALP athlete.
  var NOCS = 'AIN ALG ARG ARM AUT AZE BEL BLR BRA BUL CAN CHI CHN COL CRO CZE DEN ESP EST FIJ FIN FRA GBR GEO GER GRE HKG HUN INA IND IRL ISR ITA JPN KAZ KOR LAT LTU MAS MDA MEX NAM NED NOR NZL PER PHI POL POR PUR ROU RSA RUS SGP SLO SRB SUI SVK SWE THA TJK TPE TUR UKR USA UZB VEN VIE WG1 WG2'.split(' ');
  var NATION_NAME = /^(?:(?:team|gymnastics)\s+)?(?:new zealand|japan|china|canada|great britain|united kingdom|england|scotland|wales|united states(?: of america)?|singapore|hong kong(?: china)?|malaysia|thailand|south africa|fiji|philippines|korea|chinese taipei|indonesia|india|france|germany|netherlands|belgium|switzerland|portugal|spain|italy|denmark|sweden|norway|finland|ireland)(?:\s+(?:team|gymnastics|trampoline))?$/i;
  function isOtherNation(club) {
    var c = String(club || '').replace(/\./g, '').replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
    // Short forms too ("NZ" as well as "NZL"); not two-letter state codes like SA, WA or NT.
    return NOCS.indexOf(c.toUpperCase().replace(/\d+$/, '')) > -1 && /^[A-Z]{3}\d?$/.test(c) || /^(?:NZ|UK|US)$/.test(c) || NATION_NAME.test(c);
  }
  function isStateTeam(club) { return STATE_TEAM.test(String(club || '').replace(/\./g, '').replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim()); }

  function analyse(models, opts) {
    opts = opts || {};
    var records = [], coverage = [], events = [];
    models.forEach(function (M, i) {
      var meta = (opts.meta || [])[i] || {};
      var e = readEvent(M, meta);
      e.records = e.records.filter(function (r) { return !DISC_FROM[r.disc] || !r.event.date || r.event.date >= DISC_FROM[r.disc]; });
      records = records.concat(e.records); coverage = coverage.concat(e.coverage);
      events.push({ id: meta.id, title: e.title, date: e.date, host: meta.host || null, records: e.records.length });
    });
    var people = Q.applyMerges(Q.matchAthletes(records), opts.merges);
    // Possible duplicates, as on AGC Qualification (pairs marked "not the same" are left out).
    var notSame = {}; (opts.notSame || []).forEach(function (pr) { notSame[Q.pairKey(pr[0], pr[1])] = 1; });
    Q.flagSameNames(people, notSame); Q.flagNearNames(people, notSame);
    people.forEach(function (p) {
      p.records.sort(byDate);
      p.discs = Q.DISC_ORDER.filter(function (d) { return p.records.some(function (r) { return r.disc === d; }); });
      p.clubs = p.clubs.filter(Boolean);
      // The club shown with the name: the latest result's club, skipping state teams (and VSA entries, which have none).
      var real = p.records.filter(function (r) { return r.athlete.club && !isStateTeam(r.athlete.club); });
      var any = p.records.filter(function (r) { return r.athlete.club; });
      p.club = real.length ? real[real.length - 1].athlete.club : any.length ? any[any.length - 1].athlete.club : (p.clubs[0] || '');
      p.nations = []; p.records.forEach(function (r) { if (r.athlete.nation && p.nations.indexOf(r.athlete.nation) < 0) p.nations.push(r.athlete.nation); });
      // Australian: competed at an Australian event (or the host isn't known).
      p.australian = p.records.some(function (r) { return !r.event.overseas; });
      // ALP applies to athletes entered by an Australian club or state at an Australian event (not a visiting nation).
      p.alp = p.records.some(function (r) { return !r.event.overseas && !isOtherNation(r.athlete.club); });
      p.latest = p.records.length ? p.records[p.records.length - 1].event.date : '';
      // Gender: from the athlete record or competition names (or the one the merge kept).
      // Most events win when they disagree (shared with AGC Qualification); a tie stays unknown.
      var gq = Q.personGender(p);
      p.gender = p.genderFrom || gq.gender;
      p.genderConflict = !p.genderFrom && gq.tie;
      p.genderOdd = p.genderFrom ? [] : gq.odd;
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
        var pts = points(recs, m, phase), s = summary(pts, m.lower);
        return { metric: m, label: metricLabel(m, phase), points: pts, summary: s, trend: trend(m.unit, s, m.lower) };
      }).filter(function (x) { return x.points.length; });
    return {
      disc: disc, phase: phase, records: recs.filter(function (r) { return phaseOk(r, phase); }),
      metrics: metrics, consistency: consistency(recs, disc, phase),
      competed: highestCompeted(recs, disc), passed: levelPassed(recs, disc, person.gender || null)
    };
  }

  var API = {
    HD_RULE_FROM: HD_RULE_FROM, HD_WORLD_RULE_FROM: HD_WORLD_RULE_FROM, WORLD_EVENT: WORLD_EVENT, DISC_FROM: DISC_FROM, AVG_MONTHS: AVG_MONTHS, ALP: ALP, INTL_LEVEL: INTL_LEVEL, levelRank: levelRank, alpRound: alpRound, roundPasses: roundPasses, nextLevel: nextLevel, METRICS: METRICS, ELEMENTS: ELEMENTS, STAGE_NAMES: STAGE_NAMES,
    readEvent: readEvent, copies: copies, values: values, completion: completion, points: points, summary: summary, trend: trend, consistency: consistency,
    highestCompeted: highestCompeted, levelPassed: levelPassed, recordLevel: recordLevel, analyse: analyse, dashboard: dashboard, isStateTeam: isStateTeam, isOtherNation: isOtherNation,
    fmt: fmt, metricLabel: metricLabel, skillDeducts: skillDeducts, skillProfile: skillProfile, skillTracks: skillTracks, routineKey: routineKey, monthsBefore: monthsBefore, byDate: byDate
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.AthleteRules = API;
})(this);
