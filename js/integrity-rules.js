/* ==========================================================================
   RESULTS INTEGRITY RULES - pure functions, no page code. Used by integrity.html
   and by the node tests (tests/integrity-run.js).
   Source: Gymnastics Australia TRP/DMT/TUM Competition Sheets 2025-2028.

   Sporttech units: DD, E, penalties and bonus are in tenths (37 = 3.7).
   Marks are in thousandths (24000 = 24.000).

   EDIT HERE when limits change:
     LEVEL_LIMITS  national stream (levels): [min, max, single pass max for finals without F2], in tenths
     SKILL_MAX     youth / junior: maximum DD of any one skill, in tenths
     AGE_PATTERNS  how age groups appear in competition names
   ========================================================================== */
(function (root) {
  'use strict';

  var DISCIPLINES = { 0: 'TRP', 1: 'SYN', 2: 'DMT', 3: 'TUM' };

  // Use { F: [..], M: [..] } when women and men differ.
  var LEVEL_LIMITS = {
    TRP: { 4: [31, 44], 5: [45, 59], 6: { F: [60, 71], M: [60, 78] }, 7: { F: [72, 89], M: [79, 102] } },
    DMT: { 4: [20, 28, 14], 5: [29, 39, 20], 6: { F: [40, 59, 30], M: [40, 66, 33] }, 7: { F: [60, 79, 40], M: [67, 91, 46] } },
    TUM: { 4: [19, 23, 12], 5: [24, 35, 18], 6: [36, 47, 24], 7: [48, 58, 29] }
  };
  var SKILL_MAX = {
    TRP: { U13: 17, U15: 21, U17: 21, U22: 22 },
    DMT: { U13: 40, U15: 46, U17: 46, U22: 52 },
    TUM: { U13: 28, U15: 43, U17: 43, U22: 45 }
  };
  var HD_MIN_PER_SKILL = 50;  // HD in hundredths: worst deduction is 0.5 per skill, so HD can't go below 0.5 per skill
  var TOF_MIN_PER_SKILL = 500, TOF_MAX_PER_SKILL = 2500;  // ToF in ms per skill (5 s / 25 s for 10 skills)
  var MEDALS = ['gold', 'silver', 'bronze'];
  var TUM_BONUS = 20;          // national stream: 2.0 for an 8 skill 2nd / final exercise
  var TRP_REQUIREMENT_PEN = 20; // 2.0 per missing requirement or repeated element in routine 1

  // Checked against the lower-cased competition name, first match wins.
  var AGE_PATTERNS = [
    ['U22', /\bu\s?22\b|\b17\s*\+|\b17\s*(-|\/|to)\s*21\b|\b17\s*(&|and)\s*(o|over|older)\b/],
    ['U17', /\bu\s?17\b|\b15\s*(-|\/|&|and)\s*16\b/],
    ['U15', /\bu\s?15\b|\b13\s*(-|\/|&|and)\s*14\b/],
    ['U13', /\bu\s?13\b|\b11\s*(-|\/|&|and)\s*12\b|\b12\s*(&|and)?\s*u(nder)?\b/]
  ];
  var LEVEL_WORDS = ['level', 'lvl', 'lv', 'l', 'national', 'nat', 'n'];
  var FEMALE_WORDS = ['f', 'female', 'females', 'women', 'womens', 'woman', 'w', 'girls', 'girl', 'ladies', 'wag'];
  var MALE_WORDS = ['m', 'male', 'males', 'men', 'mens', 'man', 'boys', 'boy', 'mag'];
  // Senior, also written Snr, Sen or Elite ("TRP Sen Women"). "Open" is left unread: it can mean a mixed category.
  var SENIOR = /\bsenior|\bsnr\b|\bseniors\b|\bsen\b|\belite\b/;

  // Sporttech stage kinds. Minimum DD applies in Qualification (Q1) only.
  var STAGE_NAMES = { 0: 'Qualification', 1: 'Quarter-final', 2: 'Semi-final', 3: 'Final', 4: 'Team semi-final',
    5: 'Team final', 6: 'Qualification 2', 7: 'Final 2', 8: 'Final 1' };
  var Q1 = 0, F2 = 7;

  var STATE_NAMES = { 0: 'Not started', 1: 'Started', 2: 'Finished', 3: 'Published', 4: 'Failed', 5: 'Editing' };
  var CHECKED_STATES = [2, 3, 5];           // finished (not yet published), published, being edited
  var SKIP_SUBSTATES = [1, 5, 6, 7];        // DNS, DSQ, DQB, DNC
  var SUBSTATE_NAMES = { 1: 'DNS', 2: 'Blocked', 3: 'FSF', 4: 'DNF', 5: 'DSQ', 6: 'DQB', 7: 'DNC',
    8: 'Inquiry started', 9: 'Inquiry submitted', 10: 'Supervisor review', 11: 'Challenge: no answer' };
  var PER_SKILL_OPTION = 14;                // stage CalcOptions: DD entered skill by skill
  var J_DIFF = '5';                         // JudgeDeducts[5][0..9] = per-skill DD

  function tokens(s) {
    return String(s || '').toLowerCase().replace(/'/g, '').split(/[^a-z0-9]+/).filter(Boolean);
  }

  // "Level 5 TRP Female", "National 5 Women", "Youth 13/14 Boys", "Junior 17+ Men", "Senior TUM"
  function parseCompetitionName(title) {
    var t = tokens(title), lower = String(title || '').toLowerCase(), level = null, gender = null, age = null, i, m;
    for (i = 0; i < t.length && level === null; i++) {
      m = t[i].match(/^([a-z]+)(\d{1,2})$/);                       // "l5", "nat5", "level5"
      if (m && LEVEL_WORDS.indexOf(m[1]) > -1) level = +m[2];
      else if (LEVEL_WORDS.indexOf(t[i]) > -1 && /^\d{1,2}$/.test(t[i + 1] || '')) level = +t[i + 1];
    }
    for (i = 0; i < AGE_PATTERNS.length && !age; i++) if (AGE_PATTERNS[i][1].test(lower)) age = AGE_PATTERNS[i][0];
    var f = t.some(function (w) { return FEMALE_WORDS.indexOf(w) > -1; });
    var mm = t.some(function (w) { return MALE_WORDS.indexOf(w) > -1; });
    if (f && !mm) gender = 'F'; else if (mm && !f) gender = 'M';
    return { level: level, gender: gender, age: age, senior: SENIOR.test(lower) };
  }

  // Which DD rules apply to a competition. Level beats senior beats age group.
  // Returns { disc, level, gender, age, kind: 'level'|'age'|'senior'|null, limits, skillMax, note }
  function competitionRule(comp) {
    var disc = DISCIPLINES[comp.Discipline] || ('D' + comp.Discipline);
    var p = parseCompetitionName(comp.Title);
    var out = { disc: disc, level: p.level, gender: p.gender, age: p.age, kind: null, limits: null, skillMax: null, note: '' };
    if (p.level !== null) {
      out.kind = 'level';
      var lim = (LEVEL_LIMITS[disc] || {})[p.level];
      if (!LEVEL_LIMITS[disc]) out.note = 'No DD limits for ' + disc;
      else if (!lim) out.note = 'No DD limits for level ' + p.level;
      else if (Array.isArray(lim)) out.limits = lim;
      else if (p.gender) out.limits = lim[p.gender];
      else {
        // Combined / mixed (or no gender in the name): widest range of the two.
        out.combined = true;
        out.limits = [Math.min(lim.F[0], lim.M[0]), Math.max(lim.F[1], lim.M[1])];
        if (lim.F[2] != null) out.limits.push(Math.max(lim.F[2], lim.M[2]));
      }
      return out;
    }
    if (p.senior) { out.kind = 'senior'; out.age = null; out.note = 'Senior: no DD checks'; return out; }
    if (p.age) {
      out.kind = 'age';
      out.skillMax = (SKILL_MAX[disc] || {})[p.age] || null;
      if (!out.skillMax) out.note = 'No per-skill maximum for ' + disc + ' ' + p.age;
      return out;
    }
    out.note = 'No level, age group or "Senior" found in the name';
    return out;
  }

  // ---- Event set-up template (from AUS National Clubs 2026, with corrections) ----
  // Sporttech round options (CalcOptions) and their labels.
  var OPTION_LABELS = { 1: 'Sum of 2 maximum between Q2, F1, F2', 2: 'Use Ref judges in total deduction calculation', 3: 'Use cropped average for E score',
    4: 'Add qualification stage results to this stage', 5: 'Use best routine as the result', 6: 'Treat routine as Round (score from 0)', 7: 'Show results in 2017 rules',
    8: 'Use points for Team scores (2022 rules)', 9: 'Show medalists', 10: 'Qualify top Athlete in a group', 11: 'Use E1 as reference for highlights',
    12: 'Use WAGC style tiebreaks', 13: 'Ignore ToF from HDTMD', 14: 'Use per-element D score', 15: 'Use 7 as max E score for 1 skill in DMT',
    16: 'Use average of the E scores x2', 17: 'Use average of the E scores x3', 18: 'Allow unranked to share Place with ranked athletes',
    19: 'Use sum of routines as first tiebreak', 20: 'Show sum of the result with previous stage', 21: 'Input D elements description', 22: 'Crop ToF to 2 digits',
    23: 'Show sum of routines', 24: 'Do not break ties', 25: 'Use total performance score', 26: 'Allow manual per-element HD input', 27: 'Force landing deduction',
    28: 'Use N best scores, max 1 from athlete', 29: 'Use points for Team scores (2025 rules)', 30: 'Use 8 as max E score for 1 skill in DMT',
    31: 'Use customisable tiebreaks', 32: 'Use last routine as counting for tiebreaks', 33: 'Use median of judges E scores x2', 34: 'Round E to 2 digits',
    35: 'Round down E to 2 digits', 36: 'Pick best from current and previous stage', 37: 'Use customisable team tiebreaks', 38: 'Use flag logic for qualification',
    39: 'Calculate D using CoP 2025-2028' };
  var TIEBREAK_LABELS = { 1: 'Higher T-score of counting exercise', 2: 'Higher H-score of counting exercise', 3: 'Higher D-score of counting exercise',
    4: 'Higher sum of E-scores of counting exercises', 5: 'Higher sum of scores of all exercises', 6: 'Higher sum of D-scores of all exercises',
    7: 'Higher sum of E-scores of all exercises', 8: 'Lower sum of CJP penalties', 9: 'Higher D-score of one exercise', 10: 'Higher previous stage ranking',
    11: 'Higher Qualification ranking', 12: 'Lower sum of E-judge deductions', 13: 'Higher sum including previous stage', 14: 'Higher T-score of last exercise',
    15: 'Higher H-score of last exercise', 16: 'Higher D-score of last exercise' };
  // Not checked: team-only options, customisable tiebreaks, CoP 2025 difficulty.
  var SETUP_IGNORE = [8, 25, 28, 29, 31, 37, 39];
  // Expected options per discipline / category (L = levels 4-7, YJ = youth & junior, S = senior) / round.
  // Show medalists (9) is added by the round: on for the deciding final (F2, or the final when there is no F2), off otherwise.
  var SETUP = {
    TRP: { Q: { L: [12, 13, 14, 19], YJ: [12, 14, 22], S: [5, 14, 22] }, F: { L: [4, 12, 13, 14, 19], YJ: [12, 14, 22], S: [5, 14, 22] }, tiebreaks: [1, 2, 3] },
    DMT: { Q: { L: [14, 19, 30], YJ: [14, 30], S: [14, 30] }, F: { L: [4, 14, 19, 30], YJ: [14, 30], S: [14, 30] }, tiebreaks: [10] },
    TUM: { Q: { L: [14, 19], YJ: [14], S: [14] }, F: { L: [4, 14, 19], YJ: [14], S: [14] }, tiebreaks: [10] }
  };

  function n(v) { return typeof v === 'number' && isFinite(v) ? v : 0; }
  // Routine score in thousandths from its parts (E, DD, penalties, bonus in tenths; HD in hundredths; ToF in ms).
  function routineScore(f) {
    return (n(f.ETotalT_G) + n(f.DifficultyT_G) - n(f.PenaltyT) - n(f.DPenaltyT) + n(f.BonusT)) * 100 + n(f.Displacement_G) * 10 + n(f.TimeTMS_G);
  }
  function tenths(v) { return (n(v) / 10).toFixed(1); }

  // Per-skill DD values (tenths) when the stage enters DD skill by skill, else null.
  function skillDDs(f, stage) {
    if (!stage || (stage.CalcOptions || []).indexOf(PER_SKILL_OPTION) < 0) return null;
    var row = f.JudgeDeducts && f.JudgeDeducts[J_DIFF];
    if (!row) return null;
    var out = [];
    for (var i = 0; i < 10; i++) out.push(typeof row[i] === 'number' ? row[i] : (typeof row[String(i)] === 'number' ? row[String(i)] : null));
    return out.some(function (v) { return v !== null; }) ? out : null;
  }

  // Is a routine / pass complete?
  // TRP: 10 elements. DMT: 2 elements. TUM: 8 elements, or a 5 skill pass entered as 5 elements.
  // (Sporttech enters a TUM 5 skill pass as 8 elements with three zero-DD lead-in skills, so 5 entered
  // elements with zero lead-ins means the pass stopped after 2 skills.)
  function isComplete(disc, f, skills) {
    var ne = n(f.NElements);
    if (disc === 'TRP') return ne >= 10;
    if (disc === 'DMT') return ne >= 2;
    if (disc === 'TUM') {
      if (ne >= 8) return true;
      if (ne === 5) return leadIns(f, skills) !== true;
      return false;
    }
    return true;
  }
  // TUM 5 skill passes are entered as 8 elements with three zero lead-ins. Are the first three skills lead-ins?
  // Per-skill DD first (all three 0), else E deductions (the E judges gave 0 on all three - a real 8 skill pass
  // almost never gets that). Returns true / false, or null when neither is available.
  var E_JUDGES = ['0', '1', '2', '3', '4', '7'];
  function leadIns(f, skills) {
    if (skills) return !skills[0] && !skills[1] && !skills[2];
    var vals = [], jd = f.JudgeDeducts || {};
    E_JUDGES.forEach(function (j) {
      var row = jd[j]; if (!row) return;
      for (var i = 0; i < 3; i++) { var v = row[i] != null ? row[i] : row[String(i)]; if (typeof v === 'number') vals.push(v); }
    });
    if (!vals.length) return null;
    // Allow the odd stray entry (one judge typing 0.1 on a lead-in): lead-ins when at least 75% of entries are 0.
    return vals.filter(function (v) { return v === 0; }).length >= 0.75 * vals.length;
  }
  function tumPassType(f, skills) {
    if (n(f.NElements) < 8) return 'short';
    var li = leadIns(f, skills);
    return li === null ? 'unknown' : li ? 'five' : 'eight';
  }

  // Expected DD penalty for a DD total against [min, max], or null when no rule applies.
  function expectedDdPenalty(dd, min, max, applyMin) {
    var under = applyMin && min != null ? Math.max(0, min - dd) : 0;
    var over = max != null ? Math.max(0, dd - max) : 0;
    return { expected: under + over, under: under, over: over };
  }
  // Kept for the trampoline-only callers and tests.
  function expectedTrpDdPenalty(limits, isQual, routineIndex, dd, nElements) {
    if (!limits) return null;
    if (isQual && routineIndex !== 1) return null;
    return expectedDdPenalty(dd, limits[0], limits[1], isQual && nElements >= 10);
  }

  // Runs every check on a Sporttech event model and returns { issues, coverage, counts, checked }.
  function checkEvent(M) {
    var issues = [], coverage = [], checked = 0, stageCtx = {};
    var comps = M.Competitions || {}, stages = M.Stages || {}, groups = M.Groups || {},
      perfs = M.Performances || {}, frames = M.Frames || {}, athletes = M.Athletes || {};

    function athleteKey(p) { return (p.Athletes || []).slice().sort().join(','); }
    function usable(f) { return f && CHECKED_STATES.indexOf(f.State) > -1 && SKIP_SUBSTATES.indexOf(f.SubState) < 0; }

    Object.keys(comps).forEach(function (cid) {
      var comp = comps[cid], rule = competitionRule(comp), disc = rule.disc;
      var cov = { id: comp.ID, title: comp.Title, disc: disc, level: rule.level, gender: rule.gender, age: rule.age,
        kind: rule.kind, combined: !!rule.combined, firstStageId: (comp.Stages || [])[0], limits: rule.limits, skillMax: rule.skillMax, note: rule.note, routines: 0 };
      coverage.push(cov);
      var compStages = (comp.Stages || []).map(function (sid) { return stages[sid]; }).filter(Boolean);
      var hasF2 = compStages.some(function (s) { return s.Kind === F2; });

      // Trampoline: is ToF / HD in use in this competition? (most routines with skills have it)
      var tofUsed = false, hdUsed = false;
      if (disc === 'TRP') {
        var withSkills = 0, tofOn = 0, hdOn = 0;
        compStages.forEach(function (st) { eachPerf(st, function (p) { (p.Frames || []).forEach(function (fid) {
          var f = frames[fid]; if (!usable(f) || !n(f.NElements)) return;
          withSkills++; if (n(f.TimeTMS_G)) tofOn++; if (n(f.Displacement_G)) hdOn++;
        }); }); });
        tofUsed = tofOn >= 2 && tofOn * 2 >= withSkills;
        hdUsed = hdOn >= 2 && hdOn * 2 >= withSkills;
      }

      // DMT/TUM finals with F2: index each athlete's first final (F1) routine.
      var f1ByAthlete = {};
      if (hasF2) compStages.forEach(function (st) {
        if (st.Kind === Q1 || st.Kind === F2) return;
        eachPerf(st, function (p) { var f = frames[(p.Frames || [])[0]]; if (f) f1ByAthlete[athleteKey(p)] = f; });
      });

      compStages.forEach(function (st) {
        var isQ1 = st.Kind === Q1;
        // Has everyone else in this qualification round finished routine 2 (or not started it)?
        var r2Pending = 0;
        if (isQ1) eachPerf(st, function (p) {
          var r1 = frames[(p.Frames || [])[0]], r2 = frames[(p.Frames || [])[1]];
          if (r2 && !(r1 && r1.SubState === 1) && !usable(r2) && SKIP_SUBSTATES.indexOf(r2.SubState) < 0) r2Pending++;
        });
        eachPerf(st, function (p) {
          var names = (p.Athletes || []).map(function (aid) {
            var a = athletes[aid]; return a ? (a.GivenName + ' ' + a.Surname).trim() : '#' + aid;
          });
          var club = (p.Athletes || []).map(function (aid) { return athletes[aid] && athletes[aid].Representing; })
            .filter(Boolean).filter(function (c, i, arr) { return arr.indexOf(c) === i; }).join(' / ');
          var pf = (p.Frames || []).map(function (fid) { return frames[fid]; });

          // Routine 1 DNS, routine 2 neither scored nor DNS: marked something else, or still waiting once the rest of the
          // round has done routine 2.
          var q1 = pf[0], q2 = pf[1];
          if (isQ1 && q1 && q1.SubState === 1 && q2 && q2.SubState !== 1 && !usable(q2) && (q2.State !== 0 || q2.SubState || r2Pending === 0)) {
            issues.push({ code: 'dns-r2-mark', severity: 'medium', title: 'Routine 2 not marked DNS', kind: 'dns',
              detail: 'Routine 1 is DNS, so routine 2 should be marked DNS, but it is ' + (q2.SubState ? 'marked ' + (SUBSTATE_NAMES[q2.SubState] || q2.SubState)
                : (STATE_NAMES[q2.State] || 'not started').toLowerCase() + (q2.State === 0 ? ' while the rest of the round has done routine 2' : '')) + '.',
              frameId: q2.ID, performanceId: p.ID, stageId: st.ID, competition: comp.Title, disc: disc, stage: STAGE_NAMES[st.Kind] || ('Stage ' + st.Kind),
              isQual: true, routine: 2, athlete: names.join(' / '), club: club, mark: 0, state: STATE_NAMES[q2.State] || '', subState: SUBSTATE_NAMES[q2.SubState] || '',
              time: q2.LastEdit_G || st.LastEdit_G || '', key: 'dns-r2:' + q2.ID + ':' + q2.State + ':' + q2.SubState });
          }

          pf.forEach(function (f, idx) {
            if (!usable(f)) return;
            checked++; cov.routines++;
            var skills = skillDDs(f, st);
            var dd = n(f.DifficultyT_G), dpen = n(f.DPenaltyT), pen = n(f.PenaltyT), bonus = n(f.BonusT);
            var ctx = {
              frameId: f.ID, performanceId: p.ID, stageId: st.ID, competition: comp.Title, disc: disc,
              stage: STAGE_NAMES[st.Kind] || ('Stage ' + st.Kind), isQual: isQ1, routine: idx + 1,
              athlete: names.join(' / '), club: club, dd: dd, ddPenalty: dpen, cjpPenalty: pen, bonus: bonus,
              elements: n(f.NElements), mark: n(f.MarkTTT_G), skills: skills, tof: n(f.TimeTMS_G), hd: n(f.Displacement_G),
              state: STATE_NAMES[f.State] || String(f.State), subState: SUBSTATE_NAMES[f.SubState] || '',
              time: f.LastPublishTime_G || f.LastFinishTime_G || f.LastEdit_G || ''
            };
            function add(code, severity, title, detail, extra) {
              var o = {}; for (var k in ctx) o[k] = ctx[k];
              o.code = code; o.severity = severity; o.title = title; o.detail = detail;
              if (extra) for (var e in extra) o[e] = extra[e];
              // key changes when the values change, so a corrected score raises a fresh issue if still wrong
              o.key = f.ID + ':' + code + ':' + dd + ':' + dpen + ':' + pen + ':' + bonus + ':' + n(f.TimeTMS_G) + ':' + n(f.Displacement_G) + (extra && extra.keyExtra ? ':' + extra.keyExtra : '');
              issues.push(o);
            }
            // Compare a recorded DD penalty with the expected one and raise the right flag.
            function ddCheck(e, recorded, why, rangeText, extra) {
              extra = extra || {}; extra.expectedDdPenalty = e.expected; extra.recordedDdPenalty = recorded;
              var exp = tenths(e.expected), rec = tenths(recorded);
              if (recorded < e.expected) {
                var misfiled = pen > 0 && recorded + pen === e.expected
                  ? ' The CJP penalty (' + tenths(pen) + ') makes up the difference, so it may have been entered in the CJP box instead of the DD penalty box.' : '';
                extra.scoreDelta = misfiled ? 0 : -(e.expected - recorded) * 100; extra.misfiled = !!misfiled;
                add(recorded === 0 ? 'dd-missing' : 'dd-short', 'high', recorded === 0 ? 'Missing DD penalty' : 'DD penalty too small',
                  why + ': expected penalty ' + exp + ', recorded ' + rec + '. (' + rangeText + ')' + misfiled, extra);
              } else if (recorded > e.expected) {
                extra.scoreDelta = (recorded - e.expected) * 100;
                add('dd-extra', 'medium', e.expected ? 'DD penalty too large' : 'Unexpected DD penalty',
                  (e.expected ? why + ': expected penalty ' + exp : why + ', so no DD penalty expected') +
                  ', recorded ' + rec + '. (' + rangeText + ') Check whether it is a different penalty.', extra);
              }
            }

            // 00. Routine 1 DNS means routine 2 should be DNS too (qualification).
            if (isQ1 && idx === 1 && pf[0] && pf[0].SubState === 1) {
              add('dns-r2', 'high', 'Routine 2 scored after a DNS', 'Routine 1 is DNS, so routine 2 should be DNS too, but routine 2 is ' +
                (STATE_NAMES[f.State] || 'entered').toLowerCase() + (n(f.MarkTTT_G) ? ' with a score of ' + (n(f.MarkTTT_G) / 1000).toFixed(3) : '') + '.',
                f.State === 3 && n(f.MarkTTT_G) ? { scoreDelta: -n(f.MarkTTT_G) } : null);
            }

            // 0. The routine score should add up: E + DD + HD + ToF - CJP penalty - DD penalty + bonus
            //    (all in thousandths; matches every routine at Nationals 2026). Synchro not checked yet.
            if (disc !== 'SYN') {
              var calc = routineScore(f);
              if (calc !== n(f.MarkTTT_G)) {
                var parts = ['E ' + tenths(f.ETotalT_G), 'DD ' + tenths(dd)];
                if (n(f.Displacement_G)) parts.push('HD ' + (n(f.Displacement_G) / 100).toFixed(2));
                if (n(f.TimeTMS_G)) parts.push('ToF ' + (n(f.TimeTMS_G) / 1000).toFixed(3));
                if (pen) parts.push('- CJP pen ' + tenths(pen));
                if (dpen) parts.push('- DD pen ' + tenths(dpen));
                if (bonus) parts.push('+ bonus ' + tenths(bonus));
                add('score-calc', 'high', "Score doesn't add up", 'Routine score ' + (n(f.MarkTTT_G) / 1000).toFixed(3) + ', but ' + parts.join(' ') +
                  ' = ' + (calc / 1000).toFixed(3) + ' (difference ' + ((n(f.MarkTTT_G) - calc) / 1000).toFixed(3) + '). Check for a manual override or a mistyped value.',
                  { calc: calc, keyExtra: calc + ':' + n(f.MarkTTT_G) });
              }
            }

            // 1. CJP penalty must be an even number of tenths (every listed CJP penalty is)
            if (pen % 2 !== 0) {
              add('cjp-odd', 'high', 'Odd CJP penalty',
                'CJP penalty ' + tenths(pen) + ' is not a valid amount (every CJP penalty is an even number of tenths).');
            }

            // 1b. Trampoline ToF and HD: missing (not brought across) or impossible for the number of skills
            if (disc === 'TRP' && n(f.NElements) > 0) tofHdCheck();
            function tofHdCheck() {
              var ne = n(f.NElements), tof = n(f.TimeTMS_G), hd = n(f.Displacement_G);   // ToF in ms, HD in hundredths
              var skillsTxt = ne + (ne === 1 ? ' skill' : ' skills');
              var noTof = tofUsed && !tof, noHd = hdUsed && !hd;
              if (noTof && noHd) add('tofhd-missing', 'high', 'Missing ToF and HD',
                'No time of flight or HD for a routine with ' + skillsTxt + ', while the rest of the competition has them. The scores may not have been brought across from the HD/ToF machine.');
              else if (noTof) add('tof-missing', 'high', 'Missing ToF', 'No time of flight for a routine with ' + skillsTxt + ', while the rest of the competition has it.');
              else if (noHd) add('hd-missing', 'high', 'Missing HD', 'No HD for a routine with ' + skillsTxt + ', while the rest of the competition has it.');
              if (tof && tof < TOF_MIN_PER_SKILL * ne) add('tof-low', 'high', 'ToF looks wrong',
                'Time of flight ' + (tof / 1000).toFixed(3) + ' s is under 0.5 s per skill for ' + skillsTxt + '. A digit may be missing.', { tof: tof });
              else if (tof > TOF_MAX_PER_SKILL * ne) add('tof-high', 'medium', 'ToF looks too high',
                'Time of flight ' + (tof / 1000).toFixed(3) + ' s is over 2.5 s per skill for ' + skillsTxt + '.', { tof: tof });
              // HD deductions are 0.1, 0.3 or 0.5 per skill, so the lowest possible HD is 0.5 per skill (5.00 for 10).
              if (hd && hd < HD_MIN_PER_SKILL * ne) add('hd-low', 'high', 'Impossible HD',
                'HD ' + (hd / 100).toFixed(2) + ' is below ' + (HD_MIN_PER_SKILL * ne / 100).toFixed(2) + ', the lowest possible for ' + skillsTxt +
                ' (at most 0.5 off per skill). Check the manual entry.', { hd: hd });
              else if (hd > 100 * ne) add('hd-high', 'high', 'Impossible HD',
                'HD ' + (hd / 100).toFixed(2) + ' is more than ' + skillsTxt + ' allows (' + (ne).toFixed(2) + ' max). Check the manual entry.', { hd: hd });
            }

            // 2. Youth / junior: no single skill over the per-skill maximum (only when DD is entered per skill)
            if (rule.kind === 'age' && rule.skillMax && skills) {
              var over = [];
              skills.forEach(function (v, i) { if (v !== null && v > rule.skillMax) over.push('skill ' + (i + 1) + ' = ' + tenths(v)); });
              if (over.length) add('skill-max', 'high', 'Skill DD over maximum',
                over.join(', ') + ' is over the ' + rule.age + ' maximum of ' + tenths(rule.skillMax) + ' per skill.',
                { keyExtra: over.join('|') });
            }

            if (rule.kind !== 'level' || !rule.limits) {
              // Youth / junior trampoline routine 1 still has requirement penalties.
              if (disc === 'TRP' && rule.kind === 'age' && isQ1 && idx === 0) trpRoutineOne();
              return;
            }
            var lim = rule.limits, range = 'Range ' + tenths(lim[0]) + '-' + tenths(lim[1]);

            // 3. Trampoline DD limits: Q1 routine 2 min + max (min only if complete), finals max on every routine
            if (disc === 'TRP') {
              if (isQ1 && idx === 0) { trpRoutineOne(); return; }
              if (isQ1 && idx !== 1) return;
              var complete = isComplete('TRP', f, skills);
              var e = expectedDdPenalty(dd, lim[0], lim[1], isQ1 && complete);
              var why = e.under ? 'DD ' + tenths(dd) + ' is under the minimum ' + tenths(lim[0])
                : e.over ? 'DD ' + tenths(dd) + ' is over the maximum ' + tenths(lim[1]) : 'DD ' + tenths(dd) + ' is inside the range';
              ddCheck(e, dpen, why, range, { limits: lim });
              if (isQ1 && !complete && dd < lim[0] && dpen === e.expected) {
                add('dd-incomplete', 'info', 'Under minimum DD, routine incomplete',
                  'DD ' + tenths(dd) + ' is under the minimum ' + tenths(lim[0]) + ' but only ' + n(f.NElements) +
                  ' elements were completed, so no minimum penalty was expected.', { limits: lim });
              }
            }

            // 4. DMT / TUM DD limits
            if (disc === 'DMT' || disc === 'TUM') dmtTumDd();
            function dmtTumDd() {
              if (isQ1) {
                // Total of both routines, checked once routine 2 is in. Min only when both are complete.
                if (idx !== 1 || !usable(pf[0])) return;
                var f1 = pf[0], s1 = skillDDs(f1, st);
                var total = n(f1.DifficultyT_G) + dd, recorded = n(f1.DPenaltyT) + dpen;
                var both = isComplete(disc, f1, s1) && isComplete(disc, f, skills);
                var eq = expectedDdPenalty(total, lim[0], lim[1], both);
                var whyQ = 'DD total ' + tenths(n(f1.DifficultyT_G)) + ' + ' + tenths(dd) + ' = ' + tenths(total) +
                  (eq.under ? ' is under the minimum ' + tenths(lim[0]) : eq.over ? ' is over the maximum ' + tenths(lim[1]) : ' is inside the range');
                ddCheck(eq, recorded, whyQ, range, { limits: lim, ddTotal: total });
                if (!both && total < lim[0] && recorded === eq.expected) {
                  add('dd-incomplete', 'info', 'Under minimum DD, routine incomplete',
                    'DD total ' + tenths(total) + ' is under the minimum ' + tenths(lim[0]) +
                    ' but not both routines were complete, so no minimum penalty was expected.', { limits: lim, ddTotal: total });
                }
              } else if (hasF2) {
                // Finals with F2: max applies to F1 + F2, penalty on F2.
                if (st.Kind !== F2) return;
                var fa = f1ByAthlete[athleteKey(p)];
                if (!usable(fa)) return;
                var tot = n(fa.DifficultyT_G) + dd, rec = n(fa.DPenaltyT) + dpen;
                var ef = expectedDdPenalty(tot, null, lim[1], false);
                ddCheck(ef, rec, 'DD F1 + F2 ' + tenths(n(fa.DifficultyT_G)) + ' + ' + tenths(dd) + ' = ' + tenths(tot) +
                  (ef.over ? ' is over the maximum ' + tenths(lim[1]) : ' is within the maximum'), 'Max ' + tenths(lim[1]) + ' for F1 + F2',
                  { limits: lim, ddTotal: tot });
              } else if (st.Kind === 3) {
                // A round titled "Final" (no F2): treat as F2, so the two-pass maximum applies.
                // If the round holds both passes, they are added together and the penalty is expected on pass 2.
                var two = pf.length >= 2;
                if (two && idx !== 1) return;
                var p1 = two ? pf[0] : null;
                if (two && !usable(p1)) return;
                var totF = (two ? n(p1.DifficultyT_G) : 0) + dd, recF = (two ? n(p1.DPenaltyT) : 0) + dpen;
                var eF = expectedDdPenalty(totF, null, lim[1], false);
                ddCheck(eF, recF, (two ? 'DD ' + tenths(n(p1.DifficultyT_G)) + ' + ' + tenths(dd) + ' = ' + tenths(totF) : 'DD ' + tenths(dd)) +
                  (eF.over ? ' is over the maximum ' + tenths(lim[1]) : ' is within the maximum'), 'Max ' + tenths(lim[1]) + ' (Final treated as F2)',
                  { limits: lim, ddTotal: totF });
              } else if (lim[2] != null) {
                // Final 1 without F2: single pass maximum.
                var es = expectedDdPenalty(dd, null, lim[2], false);
                ddCheck(es, dpen, 'DD ' + tenths(dd) + (es.over ? ' is over the single pass maximum ' + tenths(lim[2]) : ' is within the single pass maximum'),
                  'Single pass max ' + tenths(lim[2]) + ' (final with no F2)', { limits: lim });
              }
            }

            // 5. Tumbling national stream bonus: 2.0 for an 8 skill 2nd exercise or final exercise
            if (disc === 'TUM') {
              var eligible = !isQ1 || idx === 1, type = tumPassType(f, skills);
              if (isQ1 && idx === 0 && type === 'eight') {
                add('tum-8-first', 'medium', '8 skill pass in first exercise',
                  'Routine 1 looks like an 8 skill pass (DD on the first three skills). The transition rule allows 8 skill passes only for the 2nd and final passes.');
              }
              if (eligible && type === 'eight' && bonus !== TUM_BONUS) {
                add('tum-bonus-missing', 'high', bonus ? 'Wrong 8 skill bonus' : 'Missing 8 skill bonus',
                  'Complete 8 skill pass in the ' + (isQ1 ? '2nd exercise' : 'final') + ': expected bonus ' + tenths(TUM_BONUS) + ', recorded ' + tenths(bonus) + '.',
                  { scoreDelta: (TUM_BONUS - bonus) * 100 });
              } else if (bonus && (!eligible || type === 'five' || type === 'short')) {
                add('tum-bonus-extra', 'medium', 'Unexpected bonus',
                  'Bonus ' + tenths(bonus) + ' recorded, but ' + (!eligible ? 'the bonus is only for the 2nd and final exercises'
                    : type === 'five' ? 'this is a 5 skill pass (no DD on its first three skills)' : 'the pass has only ' + n(f.NElements) + ' elements') + '.',
                  { scoreDelta: -bonus * 100 });
              }
            }

            // Trampoline routine 1: requirement / repetition penalties come in whole 2.0s.
            function trpRoutineOne() {
              if (dpen % TRP_REQUIREMENT_PEN !== 0) {
                add('trp-r1-pen', 'medium', 'Odd routine 1 DD penalty',
                  'Routine 1 DD penalty ' + tenths(dpen) + ' is not a multiple of ' + tenths(TRP_REQUIREMENT_PEN) +
                  ' (2.0 per missing requirement or repeated element).');
              }
            }
          });
        });
      });
      compStages.forEach(function (st) { stageCtx[st.ID] = { comp: comp, rule: rule, hasF2: hasF2, st: st }; });
      tieChecks(comp, rule, compStages, hasF2);
      lineupCheck(comp, rule, compStages, hasF2);
      totalsCheck(comp, rule, compStages);
      cov.setup = setupCheck(comp, rule, compStages, hasF2);
    });

    // Genuine ties (same rank and identical tie-break keys) at a medal position in the deciding final, or across
    // the cut-off for finals in qualification. Checked once the whole round has finished.
    // A round's standing: who is ranked, finals cut-off (qualification) or medal round, finished or not.
    function stageInfo(rule, st, hasF2) {
      var isQ1 = st.Kind === Q1;
      var medalStage = hasF2 ? st.Kind === F2 : (st.Kind === 3 || st.Kind === 8);
      var ps = [], done = true;
      // Sporttech keeps spare routine slots: only the round's own routines (PerfomanceFramesLimit) count.
      var used = st.PerfomanceFramesLimit > 0 ? st.PerfomanceFramesLimit : Infinity;
      eachPerf(st, function (p) {
        var fs = (p.Frames || []).slice(0, used).map(function (fid) { return frames[fid]; });
        var allDns = fs.length > 0 && fs.every(function (f) { return f && f.SubState === 1; });
        if (fs.some(function (f) { return !f || (!usable(f) && SKIP_SUBSTATES.indexOf(f.SubState) < 0); })) done = false;
        ps.push({ p: p, allDns: allDns });
      });
      var competitors = ps.filter(function (x) { return !x.allDns && x.p.Ranked !== false; }).length;
      var cut = null, cutWhy = '';
      if (isQ1) {
        if (rule.kind === 'level') {
          cut = competitors >= 50 ? 16 : competitors >= 30 ? 12 : 8;
          cutWhy = 'national stream: ' + competitors + ' competitors, not counting double DNS';
        } else { cut = 8; cutWhy = 'international stream'; }
      }
      var ranked = ps.filter(function (x) { return !x.allDns && x.p.Ranked !== false && n(x.p.MarkTTT_G) > 0 && x.p.Rank_G > 0; })
        .map(function (x) { return x.p; }).sort(function (a, b) { return a.Rank_G - b.Rank_G; });
      return { isQ1: isQ1, medalStage: medalStage, ps: ps, done: done, competitors: competitors, cut: cut, cutWhy: cutWhy, ranked: ranked,
        oneRoutineCounts: (st.CalcOptions || []).some(function (o) { return o === 5 || o === 6; }) };
    }
    function perfName(p) {
      return (p.Athletes || []).map(function (aid) { var a = athletes[aid]; return a ? (a.GivenName + ' ' + a.Surname).trim() : '#' + aid; }).join(' / ');
    }
    function ord(k) { var s = ['th', 'st', 'nd', 'rd'], v = k % 100; return k + (s[(v - 20) % 10] || s[v] || s[0]); }

    // Place on every flag, and for flags with a known score change, where the athlete would finish once fixed.
    function placings() {
      var cache = {};
      issues.forEach(function (i) {
        var sc = stageCtx[i.stageId], p = perfs[i.performanceId];
        if (!sc || !p) return;
        var info = cache[i.stageId] || (cache[i.stageId] = stageInfo(sc.rule, sc.st, sc.hasF2));
        i.provisional = !info.done; i.field = info.ranked.length; i.cut = info.cut; i.medalStage = info.medalStage;
        var place = p.Ranked !== false && n(p.MarkTTT_G) > 0 && p.Rank_G > 0 ? p.Rank_G : null;
        i.place = place;
        if (typeof i.scoreDelta !== 'number' || !place) return;
        var prefix = info.done ? '' : 'So far (round not finished): ';
        if (i.scoreDelta === 0) { i.impact = { text: 'Score unchanged once the penalty is moved to the DD penalty box.' }; return; }
        if (info.oneRoutineCounts) { i.impact = { text: 'Score change depends on which routine counts in this round.' }; return; }
        var newMark = n(p.MarkTTT_G) + i.scoreDelta;
        var others = info.ranked.filter(function (o) { return o.ID !== p.ID; });
        var newPlace = 1 + others.filter(function (o) { return n(o.MarkTTT_G) > newMark; }).length;
        var tied = others.filter(function (o) { return n(o.MarkTTT_G) === newMark; });
        var sign = i.scoreDelta < 0 ? '-' : '+';
        var text = prefix + 'If fixed (' + sign + tenths(Math.abs(i.scoreDelta) / 100) + '): ' + (newMark / 1000).toFixed(3) + ', ' +
          (newPlace === place ? 'still ' + ord(place) : ord(newPlace) + ' (now ' + ord(place) + ')') +
          (tied.length ? ', level on score with ' + tied.map(perfName).join(', ') + ' (tie-breaks decide)' : '') + '.';
        var crosses = null;
        var at = function (k) { return info.ranked.filter(function (o) { return o.Rank_G === k && o.ID !== p.ID; }); };
        if (info.cut) {
          var c = info.cut, inNow = place <= c, inNew = newPlace <= c;
          if (inNow && !inNew) {
            crosses = 'final'; var mover = at(c + 1);
            text += ' Would drop out of the final (top ' + c + ')' + (mover.length ? '; ' + mover.map(perfName).join(', ') + ' (' + ord(c + 1) + ') would move in' : '') + '.';
          } else if (!inNow && inNew) {
            crosses = 'final'; var bumped = at(c);
            text += ' Would move into the final (top ' + c + ')' + (bumped.length ? '; ' + bumped.map(perfName).join(', ') + ' (' + ord(c) + ') would drop out' : '') + '.';
          } else if (tied.length && newPlace <= c && newPlace + tied.length > c) {
            crosses = 'final'; text += ' Would be level on score at the finals cut-off (top ' + c + ').';
          }
        }
        if (info.medalStage) {
          var mNow = place <= 3 ? MEDALS[place - 1] : null, mNew = newPlace <= 3 ? MEDALS[newPlace - 1] : null;
          if (mNow !== mNew) {
            crosses = 'medal';
            text += mNow && mNew ? ' Would change from ' + mNow + ' to ' + mNew + '.' : mNow ? ' Would lose ' + mNow + '.' : ' Would win ' + mNew + '.';
            // who takes the medal place this athlete leaves, or is pushed down by them
            if (newPlace > place && mNow) { var up = at(place + 1); if (up.length) text += ' ' + up.map(perfName).join(', ') + ' (' + ord(place + 1) + ') would move up to ' + mNow + '.'; }
            if (newPlace < place && mNew) { var down = at(newPlace); if (down.length) text += ' ' + down.map(perfName).join(', ') + ' would move down from ' + mNew + '.'; }
          }
        }
        i.impact = { text: text, newMark: newMark, newPlace: newPlace, crosses: crosses };
      });
    }

    function tieChecks(comp, rule, compStages, hasF2) {
      compStages.forEach(function (st) {
        var info = stageInfo(rule, st, hasF2), isQ1 = info.isQ1, medalStage = info.medalStage, ps = info.ps;
        if (!isQ1 && !medalStage) return;
        if (!info.done || !ps.length) return;
        var competitors = info.competitors, cut = info.cut, cutWhy = info.cutWhy;
        var flagged = {};
        function push(code, title, detail, tied, r) {
          var k = tk(tied[0]);
          if (flagged[k]) return; flagged[k] = 1;
          issues.push({ code: code, severity: 'medium', title: title, detail: detail, kind: 'tie',
            competition: comp.Title, disc: rule.disc, stage: STAGE_NAMES[st.Kind] || ('Stage ' + st.Kind), isQual: isQ1, stageId: st.ID,
            routine: null, athlete: tied.map(perfName).join(' & '), club: '', rank: r, cut: cut, competitors: competitors,
            mark: n(tied[0].MarkTTT_G), state: 'Round finished', subState: '', time: st.LastEdit_G || '',
            key: 'tie:' + st.ID + ':' + r + ':' + tied.map(function (p) { return p.ID; }).sort().join(',') + ':' + k });
        }
        // Genuine tie = same score and identical tie-break keys (Sporttech may still give them different places).
        if (isQ1) {
          var qf = qualifiers(info);
          if (qf.boundary) {
            var tied = qf.boundary, r = Math.min.apply(null, tied.map(function (p) { return p.Rank_G; }));
            push('tie-cut', 'Tie at the finals cut-off', tied.length + ' athletes are tied on ' + (n(tied[0].MarkTTT_G) / 1000).toFixed(3) +
              ' (places ' + r + '-' + (r + tied.length - 1) + ') across the cut-off of ' + qf.size + ' for the final (' + cutWhy +
              (qf.guestsIn.length ? '; ' + qf.guestsIn.length + ' guest' + (qf.guestsIn.length > 1 ? 's' : '') + ' in the top ' + cut + ' add ' + (qf.guestsIn.length > 1 ? 'places' : 'a place') : '') +
              '). Tie-breaks cannot separate them, so check who goes through.', tied, r);
          }
        }
        if (medalStage) {
          var byKey = {};
          info.ranked.forEach(function (p) { (byKey[tk(p)] = byKey[tk(p)] || []).push(p); });
          Object.keys(byKey).forEach(function (k) {
            var tied = byKey[k]; if (tied.length < 2) return;
            var r = Math.min.apply(null, tied.map(function (p) { return p.Rank_G; }));
            if (r > 3) return;
            push('tie-medal', 'Tie for a medal', tied.length + ' athletes are tied on ' + (n(tied[0].MarkTTT_G) / 1000).toFixed(3) + ' for ' + MEDALS[r - 1] +
              '. Tie-breaks cannot separate them. Check medals and the ceremony.', tied, r);
          });
        }
      });
    }

    // Round totals: sum of the round's published routines, or the best one (option 5), plus the previous round's
    // total (option 4). Rounds counting the last routine (option 6) are not checked.
    function totalsCheck(comp, rule, compStages) {
      if (rule.disc === 'SYN') return;
      compStages.forEach(function (st, si) {
        var opts = st.CalcOptions || [];
        if (opts.indexOf(6) > -1) return;
        var prev = opts.indexOf(4) > -1 ? compStages[si - 1] : null, prevTotals = {};
        if (opts.indexOf(4) > -1 && !prev) return;
        if (prev) eachPerf(prev, function (p) { prevTotals[athleteKey(p)] = n(p.MarkTTT_G); });
        var used = st.PerfomanceFramesLimit > 0 ? st.PerfomanceFramesLimit : Infinity;
        eachPerf(st, function (p) {
          var fs = (p.Frames || []).slice(0, used).map(function (fid) { return frames[fid]; }).filter(Boolean);
          if (fs.some(function (f) { return f.State === 2 || f.State === 5; })) return;   // being finished or edited
          var marks = fs.filter(function (f) { return f.State === 3; }).map(function (f) { return n(f.MarkTTT_G); });
          if (!marks.length) return;
          var own = opts.indexOf(5) > -1 ? Math.max.apply(null, marks) : marks.reduce(function (a, b) { return a + b; }, 0);
          var expect = own + (prev ? (prevTotals[athleteKey(p)] || 0) : 0);
          if (expect === n(p.MarkTTT_G)) return;
          var fmt = function (m) { return (m / 1000).toFixed(3); };
          var how = (opts.indexOf(5) > -1 ? 'best routine ' + fmt(own) : (marks.length > 1 ? 'routines ' : 'routine ') + marks.map(fmt).join(' + ')) +
            (prev ? ' + previous round ' + fmt(prevTotals[athleteKey(p)] || 0) : '');
          issues.push({ code: 'total-calc', severity: 'high', title: "Round total doesn't add up", kind: 'total',
            detail: 'Total ' + (n(p.MarkTTT_G) / 1000).toFixed(3) + ', but ' + how + ' = ' + (expect / 1000).toFixed(3) +
              ' (difference ' + ((n(p.MarkTTT_G) - expect) / 1000).toFixed(3) + '). Rankings use the total, so check it before results are final.',
            competition: comp.Title, disc: rule.disc, stage: STAGE_NAMES[st.Kind] || ('Stage ' + st.Kind), isQual: st.Kind === Q1, stageId: st.ID,
            performanceId: p.ID, routine: null, athlete: perfName(p), club: '', mark: n(p.MarkTTT_G), calc: expect,
            state: 'Round total', subState: '', time: st.LastEdit_G || '',
            key: 'total:' + p.ID + ':' + n(p.MarkTTT_G) + ':' + expect });
        });
      });
    }

    // Event set-up: each round's options, tie-breaks and routine count against the template. Returns a short
    // coverage note.
    function setupCheck(comp, rule, compStages, hasF2) {
      var disc = rule.disc;
      var cat = rule.kind === 'level' && rule.level >= 4 && rule.level <= 7 ? 'L' : rule.kind === 'age' ? 'YJ' : rule.kind === 'senior' ? 'S' : null;
      function push(st, code, title, detail, keyExtra) {
        issues.push({ code: code, severity: 'medium', title: title, detail: detail, kind: 'setup',
          competition: comp.Title, disc: disc, stage: STAGE_NAMES[st.Kind] || ('Stage ' + st.Kind), isQual: st.Kind === Q1, stageId: st.ID,
          routine: null, athlete: comp.Title + ' \u00b7 ' + (STAGE_NAMES[st.Kind] || ('Stage ' + st.Kind)), club: '', mark: 0,
          state: 'Set-up', subState: '', time: '', key: 'setup:' + st.ID + ':' + code + ':' + keyExtra });
      }
      function names(list) { return list.map(function (o) { return '"' + (OPTION_LABELS[o] || 'option ' + o) + '"'; }).join(', '); }
      if (disc === 'SYN') {
        compStages.forEach(function (st) {
          if (st.Kind !== Q1 && (st.CalcOptions || []).indexOf(4) < 0)
            push(st, 'setup-options', 'Round set-up differs', 'Expected on: ' + names([4]) + ' (synchro finals add qualification results).', '4');
        });
        return 'Synchro: finals add qualification results';
      }
      var tpl = SETUP[disc];
      if (!tpl || !cat) return 'Not checked: ' + (!tpl ? 'no set-up template for ' + disc : 'category not recognised from the name');
      compStages.forEach(function (st) {
        var isQ = st.Kind === Q1, isFinal = st.Kind === 3 || st.Kind === 7 || st.Kind === 8;
        if (!isQ && !isFinal) return;
        if (st.Kind === 3 && disc !== 'TRP') push(st, 'setup-final-kind', 'Round type "Final"', 'Double mini and tumbling should use Final 1 / Final 2, not a round of type "Final".', '3');
        var want = (isQ ? tpl.Q : tpl.F)[cat].slice();
        var deciding = !isQ && (st.Kind === F2 || !hasF2);
        if (deciding) want.push(9);
        var have = (st.CalcOptions || []).filter(function (o) { return SETUP_IGNORE.indexOf(o) < 0; });
        var missing = want.filter(function (o) { return have.indexOf(o) < 0; }).sort(function (a, b) { return a - b; });
        var extra = have.filter(function (o) { return want.indexOf(o) < 0; }).sort(function (a, b) { return a - b; });
        var lines = [];
        if (missing.length) lines.push('Should be on: ' + names(missing) + '.');
        if (extra.length) lines.push('Should be off: ' + names(extra) + '.' + (extra.indexOf(9) > -1 && !deciding ? ' (Medalists show on the deciding final, F2.)' : ''));
        var tbWant = isQ ? [] : tpl.tiebreaks, tbHave = (st.Tiebreakers || []).filter(function (t) { return t; });
        if (tbWant.join() !== tbHave.join()) {
          var tbText = function (l) { return l.length ? l.map(function (t) { return TIEBREAK_LABELS[t] || 'tie-break ' + t; }).join(' > ') : 'none'; };
          lines.push('Tie-breaks should be ' + tbText(tbWant) + '; set to ' + tbText(tbHave) + '.');
        }
        var rWant = isQ ? 2 : 1;
        if (st.PerfomanceFramesLimit !== rWant) lines.push('Routines per athlete should be ' + rWant + '; set to ' + st.PerfomanceFramesLimit + '.');
        if (lines.length) push(st, 'setup-options', 'Round set-up differs', lines.join(' '), missing.join('.') + '|' + extra.join('.') + '|' + tbHave.join('.') + '|' + st.PerfomanceFramesLimit);
      });
      return 'Checked (' + { L: 'Levels', YJ: 'Youth/Junior', S: 'Senior' }[cat] + ' template)';
    }

    // Event-level settings.
    function eventSetupCheck(ev) {
      var probs = [];
      if (ev.UseGuestStyleUnranked !== true) probs.push('"Allow unranked (guests) to share a place with ranked athletes" should be on.');
      if (ev.HideOnlineResults) probs.push('"Hide online results" should be off.');
      if (ev.HideOnlineDetailedResults) probs.push('"Hide online detailed results" should be off.');
      if (!probs.length) return;
      issues.push({ code: 'setup-event', severity: 'medium', title: 'Event settings differ', detail: probs.join(' '), kind: 'setup',
        competition: ev.Title || 'Event', disc: '', stage: 'Event settings', isQual: false, stageId: null, routine: null,
        athlete: 'Event settings', club: '', mark: 0, state: 'Set-up', subState: '', time: '',
        key: 'setup-event:' + probs.join('|') });
    }

    function tk(p) { return JSON.stringify(p.RankingKeys_G || [n(p.MarkTTT_G)]); }

    // Who goes to the final from a finished qualification: the top `cut` non-guests, plus any guest placed in the
    // top `cut` (each such guest adds a place). boundary: a genuine tie straddling the last place.
    function qualifiers(info) {
      var cut = info.cut, non = info.ranked;
      var guests = info.ps.filter(function (x) { return !x.allDns && x.p.Ranked === false && n(x.p.MarkTTT_G) > 0 && x.p.Rank_G > 0; }).map(function (x) { return x.p; });
      var guestsIn = guests.filter(function (p) { return p.Rank_G <= cut; });
      var inList = non.slice(0, cut).concat(guestsIn);
      var last = non[cut - 1], next = non[cut], boundary = null;
      if (last && next && tk(last) === tk(next)) boundary = non.filter(function (p) { return tk(p) === tk(last); });
      var q = {}; inList.forEach(function (p) { q[athleteKey(p)] = p; });
      return { cut: cut, size: cut + guestsIn.length, guestsIn: guestsIn, guests: guests, qualified: q, list: inList, boundary: boundary, non: non };
    }

    // Finals line-up: once qualification has finished and the final has a start list, everyone who qualified should
    // be in it and nobody else (a reserve can replace a qualifier who is missing or did not start the final).
    function lineupCheck(comp, rule, compStages, hasF2) {
      var qSt = compStages.filter(function (s) { return s.Kind === Q1; })[0];
      var fSt = compStages.filter(function (s) { return s.Kind === 8 || s.Kind === 3; })[0];
      if (!qSt || !fSt) return;
      var info = stageInfo(rule, qSt, hasF2);
      if (!info.done || !info.ranked.length) return;
      var finalists = {}; eachPerf(fSt, function (p) { finalists[athleteKey(p)] = p; });
      if (!Object.keys(finalists).length) return;
      var qf = qualifiers(info), byKey = {};
      info.ps.forEach(function (x) { byKey[athleteKey(x.p)] = x; });
      var borderline = {}; (qf.boundary || []).forEach(function (p) { borderline[athleteKey(p)] = 1; });
      var fUsed = fSt.PerfomanceFramesLimit > 0 ? fSt.PerfomanceFramesLimit : Infinity;
      function finalDns(p) { var fs = (p.Frames || []).slice(0, fUsed).map(function (fid) { return frames[fid]; }); return fs.length && fs.every(function (f) { return f && f.SubState === 1; }); }
      function qDns(p) { return (p.Frames || []).slice(0, qSt.PerfomanceFramesLimit || Infinity).some(function (fid) { return frames[fid] && frames[fid].SubState === 1; }); }

      var missing = [], extras = [];
      Object.keys(qf.qualified).forEach(function (k) { if (!finalists[k] && !borderline[k]) missing.push(qf.qualified[k]); });
      Object.keys(finalists).forEach(function (k) { if (!qf.qualified[k] && !borderline[k]) extras.push(finalists[k]); });
      // Reserves: next-best non-qualifiers, up to the number of qualifiers missing or not starting the final.
      var gaps = missing.length + Object.keys(qf.qualified).filter(function (k) { return finalists[k] && finalDns(finalists[k]); }).length;
      var reserveOrder = qf.non.slice(qf.cut).map(athleteKey).filter(function (k) { return !borderline[k]; }).slice(0, gaps);
      var why = 'final places (top ' + qf.cut + (qf.guestsIn.length ? ' + ' + qf.guestsIn.length + ' guest' + (qf.guestsIn.length > 1 ? 's' : '') + ' in the top ' + qf.cut + ' = ' + qf.size : '') +
        '; ' + (rule.kind === 'level' ? 'national stream, ' + info.competitors + ' competitors' : 'international stream') + ')';
      function push(p, code, severity, title, detail, place) {
        issues.push({ code: code, severity: severity, title: title, detail: detail, kind: 'lineup',
          competition: comp.Title, disc: rule.disc, stage: STAGE_NAMES[fSt.Kind] || 'Final', isQual: false, stageId: fSt.ID,
          routine: null, athlete: perfName(p), club: '', rank: place, cut: qf.cut, finalSize: qf.size, competitors: info.competitors,
          mark: 0, state: 'Start list', subState: '', time: fSt.LastEdit_G || qSt.LastEdit_G || '',
          key: 'lineup:' + fSt.ID + ':' + code + ':' + athleteKey(p) });
      }
      missing.forEach(function (qp) {
        var x = byKey[athleteKey(qp)], dnsQ = x && qDns(x.p);
        push(qp, 'final-missing', dnsQ ? 'medium' : 'high', 'Qualified but not in the final',
          ord(qp.Rank_G) + ' in qualification' + (qp.Ranked === false ? ' (guest in the top ' + qf.cut + ')' : '') + ', inside the ' + why +
          ', but not in the ' + (STAGE_NAMES[fSt.Kind] || 'final') + ' start list.' + (dnsQ ? ' They did not start a qualification routine, so they may have withdrawn.' : ''), qp.Rank_G);
      });
      extras.forEach(function (fp) {
        var k = athleteKey(fp), x = byKey[k], qp = x && x.p;
        if (!qp) {
          push(fp, 'final-extra', 'high', 'In the final without qualifying', 'In the ' + (STAGE_NAMES[fSt.Kind] || 'final') + ' start list but not in qualification.', null);
          return;
        }
        var place = qp.Rank_G, guest = qp.Ranked === false;
        if (!guest && reserveOrder.indexOf(k) > -1) {
          push(fp, 'final-reserve', 'medium', 'Reserve in the final', ord(place) + ' in qualification, outside the ' + why +
            ', in the final as a reserve for a qualifier who is missing or did not start. Check it was the next in line.', place);
        } else {
          push(fp, 'final-extra', 'high', 'In the final without qualifying', ord(place) + ' in qualification' +
            (guest ? ' (guest, only included if in the top ' + qf.cut + ')' : '') + ', outside the ' + why + ', but in the final start list.', place);
        }
      });
    }

    function eachPerf(st, fn) {
      (st.Groups || []).forEach(function (gid) {
        var g = groups[gid]; if (!g) return;
        (g.Performances || []).forEach(function (pid) { var p = perfs[pid]; if (p) fn(p); });
      });
    }

    if (M.Event) eventSetupCheck(M.Event);
    placings();
    var order = { high: 0, medium: 1, info: 2 };
    var hot = function (i) { return i.impact && i.impact.crosses ? 0 : 1; };
    issues.sort(function (a, b) { return (order[a.severity] - order[b.severity]) || (hot(a) - hot(b)) || String(b.time).localeCompare(String(a.time)); });
    var counts = { high: 0, medium: 0, info: 0 };
    issues.forEach(function (i) { counts[i.severity]++; });
    return { issues: issues, coverage: coverage, counts: counts, checked: checked };
  }

  // Pulls an event id out of a pasted id or any sporttech.io URL.
  function parseEventId(s) {
    var m = String(s || '').match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    return m ? m[0].toLowerCase() : null;
  }

  // Event list filters. Sporttech's event list has no country, so Australian events are known by their host
  // organisation (Sporttech organisation IDs, from /api/events/?fetch_organizations=true).
  var AUS_HOSTS = {
    '105858c4-1527-43a8-72f9-d20fe14b4d33': 'Australia',
    '5effdfa6-a281-4e0a-71bd-41418a224b75': 'ACT',
    '97999cd9-7f10-4e06-7d16-46fa6338963b': 'NSW',
    '4ec42269-1454-4213-5b13-d3c1414e0def': 'QLD',
    'c47ea3fa-bd89-4352-746a-f9df6bd6554a': 'SA',
    'daf1ece6-0ede-4e5a-62d7-0a688dd118a9': 'TAS',
    '51a85b9a-763d-49e9-4cdc-206ac74b3952': 'VIC',
    '6de668c4-5866-42fc-4ff5-df3a7203a9f8': 'WA'
  };
  // Without host information (an old cached list), fall back to the name: AUS, QLD, NSW, VIC, SA, WA, TAS, ACT, NT.
  var AUS_EVENT = /^(AUS|QLD|NSW|VIC|SA|WA|TAS|ACT|NT)\b|australia/i;
  // event: { name, hosts: [organisation id] } or just a name
  function australianHost(e) {
    var hosts = e && e.hosts || [];
    for (var i = 0; i < hosts.length; i++) if (AUS_HOSTS[hosts[i]]) return AUS_HOSTS[hosts[i]];
    return null;
  }
  function isAustralianEvent(e) {
    if (e && typeof e === 'object' && e.hosts) return !!australianHost(e);
    return AUS_EVENT.test(String(e && typeof e === 'object' ? e.name : e || ''));
  }
  // Links to Sporttech's own results pages: a competition's qualification round, or the event's page for the
  // discipline ({disc}: TRA, DMT, TUM) when the round isn't known.
  var EVENT_URL = 'https://sporttech.io/events/{event}/ovs/event/{disc}';
  var EVENT_HOME_URL = 'https://sporttech.io/events/{event}/ovs/';
  var STAGE_URL = 'https://sporttech.io/events/{event}/ovs/stages/{stage}';
  var SPORTTECH_DISC = { TRP: 'TRA', DMT: 'DMT', TUM: 'TUM' };
  function sporttechUrl(eventId, stageId, disc) {
    if (!eventId) return '';
    var t = stageId != null ? STAGE_URL : SPORTTECH_DISC[disc] ? EVENT_URL : EVENT_HOME_URL;
    return t.replace('{event}', encodeURIComponent(eventId)).replace('{stage}', encodeURIComponent(stageId)).replace('{disc}', SPORTTECH_DISC[disc] || '');
  }

  // Event list from /api/events/?fetch_organizations=true -> trampoline events with their host organisations.
  function readEventList(j) {
    var all = (j && j.event) || {};
    return Object.keys(all).map(function (k) { return all[k]; })
      .filter(function (e) { return e.sport === 'Trampoline'; })
      .map(function (e) {
        var hosts = (e.organizations || []).filter(function (o) { return o.participation === 'host'; }).map(function (o) { return o.organization_id; });
        if (!hosts.length && e.created_by) hosts.push(e.created_by);
        return { id: e.event_id, name: e.en_name || '(no name)', begin: (e.begin_date || '').slice(0, 10), end: (e.end_date || '').slice(0, 10), hosts: hosts };
      });
  }

  function q(list) { return list.map(function (x) { return 'fetch_' + x + '=true'; }).join('&'); }

  var API = {
    routineScore: routineScore, SETUP: SETUP, OPTION_LABELS: OPTION_LABELS, AUS_HOSTS: AUS_HOSTS, australianHost: australianHost, isAustralianEvent: isAustralianEvent, sporttechUrl: sporttechUrl, readEventList: readEventList,
    DISCIPLINES: DISCIPLINES, LEVEL_LIMITS: LEVEL_LIMITS, SKILL_MAX: SKILL_MAX, STAGE_NAMES: STAGE_NAMES,
    parseCompetitionName: parseCompetitionName, competitionRule: competitionRule, isComplete: isComplete,
    expectedDdPenalty: expectedDdPenalty, expectedTrpDdPenalty: expectedTrpDdPenalty,
    checkEvent: checkEvent, parseEventId: parseEventId, tenths: tenths,
    // Whole event with per-skill DD (first load and safety refresh), the stage list only (to spot which stages
    // changed), and one stage in full (to refresh just the stages that changed).
    FULL_QUERY: q(['event', 'event_competitions', 'competition_stages', 'stage_groups', 'group_performances',
      'performance_frames', 'performance_athletes', 'frame_judge_deducts']),
    LIGHT_QUERY: q(['event', 'event_competitions', 'competition_stages']),
    STAGE_QUERY: q(['stage_groups', 'group_performances', 'performance_frames', 'performance_athletes', 'frame_judge_deducts'])
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.IntegrityRules = API;
})(this);
