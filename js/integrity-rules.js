/* ==========================================================================
   RESULTS INTEGRITY RULES - pure functions, no page code. Used by integrity.html
   and by the node tests (tests/integrity-run.js).

   Sporttech units: DD, E, and penalties are in tenths (37 = 3.7).
   Marks are in thousandths (24000 = 24.000).

   EDIT HERE when limits change:
     DD_LIMITS   min / max DD per discipline, level and gender (tenths)
     LEVEL_WORDS words in competition names that mean "level" ("Level 5" = "National 5")
   ========================================================================== */
(function (root) {
  'use strict';

  var DISCIPLINES = { 0: 'TRP', 1: 'SYN', 2: 'DMT', 3: 'TUM' };

  // [min, max] in tenths. Use { F: [..], M: [..] } when men and women differ.
  var DD_LIMITS = {
    TRP: {
      4: [31, 44],
      5: [45, 59],
      6: { F: [60, 71], M: [60, 78] },
      7: { F: [72, 89], M: [79, 102] }
    }
  };

  // Trampoline: should the minimum DD only apply to a complete routine (10 elements)?
  // An interrupted routine naturally has low DD, so it is not penalised for the minimum by default.
  var TRP_MIN_NEEDS_COMPLETE = true;
  var TRP_ELEMENTS = 10;

  var LEVEL_WORDS = ['level', 'lvl', 'lv', 'l', 'national', 'nat', 'n'];
  var FEMALE_WORDS = ['f', 'female', 'females', 'women', 'womens', 'woman', 'w', 'girls', 'girl', 'ladies', 'wag'];
  var MALE_WORDS = ['m', 'male', 'males', 'men', 'mens', 'man', 'boys', 'boy', 'mag'];

  // Sporttech stage kinds. 0 = Qualification, 6 = Qualification 2; everything else is a final of some kind.
  var STAGE_NAMES = { 0: 'Qualification', 1: 'Quarter-final', 2: 'Semi-final', 3: 'Final', 4: 'Team semi-final',
    5: 'Team final', 6: 'Qualification 2', 7: 'Final 2', 8: 'Final 1' };
  var QUAL_KINDS = [0, 6];

  // Frame states and sub-states (from the Sporttech app).
  var STATE_NAMES = { 0: 'Not started', 1: 'Started', 2: 'Finished', 3: 'Published', 4: 'Failed', 5: 'Editing' };
  var CHECKED_STATES = [2, 3, 5];           // finished (not yet published), published, being edited
  var SKIP_SUBSTATES = [1, 5, 6, 7];        // DNS, DSQ, DQB, DNC
  var SUBSTATE_NAMES = { 1: 'DNS', 2: 'Blocked', 3: 'FSF', 4: 'DNF', 5: 'DSQ', 6: 'DQB', 7: 'DNC',
    8: 'Inquiry started', 9: 'Inquiry submitted', 10: 'Supervisor review', 11: 'Challenge: no answer' };

  function tokens(s) {
    return String(s || '').toLowerCase().replace(/'/g, '').split(/[^a-z0-9]+/).filter(Boolean);
  }

  // "Level 5 TRP Female", "National 5 Women", "L5 Men", "Nat5 M" -> { level: 5, gender: 'F' }
  function parseCompetitionName(title) {
    var t = tokens(title), level = null, gender = null, i, m;
    for (i = 0; i < t.length && level === null; i++) {
      m = t[i].match(/^([a-z]+)(\d{1,2})$/);                       // "l5", "nat5", "level5"
      if (m && LEVEL_WORDS.indexOf(m[1]) > -1) level = +m[2];
      else if (LEVEL_WORDS.indexOf(t[i]) > -1 && /^\d{1,2}$/.test(t[i + 1] || '')) level = +t[i + 1];
    }
    var f = t.some(function (w) { return FEMALE_WORDS.indexOf(w) > -1; });
    var mm = t.some(function (w) { return MALE_WORDS.indexOf(w) > -1; });
    if (f && !mm) gender = 'F'; else if (mm && !f) gender = 'M';
    return { level: level, gender: gender };
  }

  // Works out which DD rule (if any) applies to a competition.
  // Returns { disc, level, gender, limits: [min,max] | null, note }
  function competitionRule(comp) {
    var disc = DISCIPLINES[comp.Discipline] || ('D' + comp.Discipline);
    var p = parseCompetitionName(comp.Title);
    var out = { disc: disc, level: p.level, gender: p.gender, limits: null, note: '' };
    var table = DD_LIMITS[disc];
    if (!table) { out.note = 'No DD limits set for ' + disc + ' yet'; return out; }
    if (p.level === null) { out.note = 'No level found in the name'; return out; }
    var lim = table[p.level];
    if (!lim) { out.note = 'No DD limits for level ' + p.level; return out; }
    if (Array.isArray(lim)) { out.limits = lim; return out; }
    if (!p.gender) { out.note = 'Gender not found in the name (limits differ for men and women)'; return out; }
    out.limits = lim[p.gender];
    return out;
  }

  function n(v) { return typeof v === 'number' && isFinite(v) ? v : 0; }
  function tenths(v) { return (n(v) / 10).toFixed(1); }

  // Expected DD penalty (tenths) for one trampoline routine, or null when no DD rule applies to it.
  // routineIndex is 0-based within the performance. Qualification: rule on routine 2 only, min and max.
  // Finals: max only, every routine.
  function expectedTrpDdPenalty(limits, isQual, routineIndex, dd, nElements) {
    if (!limits) return null;
    if (isQual && routineIndex !== 1) return null;
    var under = 0, over = Math.max(0, dd - limits[1]);
    if (isQual && (!TRP_MIN_NEEDS_COMPLETE || nElements >= TRP_ELEMENTS)) under = Math.max(0, limits[0] - dd);
    return { expected: under + over, under: under, over: over };
  }

  // Runs every check on a Sporttech event model and returns { issues, coverage, counts }.
  function checkEvent(M) {
    var issues = [], coverage = [], checked = 0;
    var comps = M.Competitions || {}, stages = M.Stages || {}, groups = M.Groups || {},
      perfs = M.Performances || {}, frames = M.Frames || {}, athletes = M.Athletes || {};

    Object.keys(comps).forEach(function (cid) {
      var comp = comps[cid], rule = competitionRule(comp);
      var cov = { id: comp.ID, title: comp.Title, disc: rule.disc, level: rule.level, gender: rule.gender,
        limits: rule.limits, note: rule.note, routines: 0 };
      coverage.push(cov);

      (comp.Stages || []).forEach(function (sid) {
        var st = stages[sid]; if (!st) return;
        var isQual = QUAL_KINDS.indexOf(st.Kind) > -1;
        (st.Groups || []).forEach(function (gid) {
          var g = groups[gid]; if (!g) return;
          (g.Performances || []).forEach(function (pid) {
            var p = perfs[pid]; if (!p) return;
            var names = (p.Athletes || []).map(function (aid) {
              var a = athletes[aid]; return a ? (a.GivenName + ' ' + a.Surname).trim() : '#' + aid;
            });
            var club = (p.Athletes || []).map(function (aid) { return athletes[aid] && athletes[aid].Representing; })
              .filter(Boolean).filter(function (c, i, arr) { return arr.indexOf(c) === i; }).join(' / ');

            (p.Frames || []).forEach(function (fid, idx) {
              var f = frames[fid]; if (!f) return;
              if (CHECKED_STATES.indexOf(f.State) < 0 || SKIP_SUBSTATES.indexOf(f.SubState) > -1) return;
              checked++; cov.routines++;
              var dd = n(f.DifficultyT_G), dpen = n(f.DPenaltyT), pen = n(f.PenaltyT);
              var ctx = {
                frameId: f.ID, performanceId: p.ID, competition: comp.Title, disc: rule.disc,
                stage: STAGE_NAMES[st.Kind] || ('Stage ' + st.Kind), isQual: isQual, routine: idx + 1,
                athlete: names.join(' / '), club: club, dd: dd, ddPenalty: dpen, cjpPenalty: pen,
                elements: n(f.NElements), mark: n(f.MarkTTT_G),
                state: STATE_NAMES[f.State] || String(f.State), subState: SUBSTATE_NAMES[f.SubState] || '',
                time: f.LastPublishTime_G || f.LastFinishTime_G || f.LastEdit_G || ''
              };
              function add(code, severity, title, detail, extra) {
                var o = {}; for (var k in ctx) o[k] = ctx[k];
                o.code = code; o.severity = severity; o.title = title; o.detail = detail;
                if (extra) for (var e in extra) o[e] = extra[e];
                // key changes when the values change, so a corrected score raises a fresh issue if still wrong
                o.key = f.ID + ':' + code + ':' + dd + ':' + dpen + ':' + pen;
                issues.push(o);
              }

              // 1. CJP penalty must be an even number of tenths
              if (pen % 2 !== 0) {
                add('cjp-odd', 'high', 'Odd CJP penalty',
                  'CJP penalty ' + tenths(pen) + ' is not a valid amount (should be an even number of tenths).');
              }

              // 2. Trampoline DD limits
              if (rule.disc === 'TRP' && rule.limits) {
                var lim = rule.limits, e = expectedTrpDdPenalty(lim, isQual, idx, dd, n(f.NElements));
                if (e) {
                  var range = tenths(lim[0]) + '-' + tenths(lim[1]);
                  var why = e.under ? 'DD ' + tenths(dd) + ' is under the minimum ' + tenths(lim[0])
                    : e.over ? 'DD ' + tenths(dd) + ' is over the maximum ' + tenths(lim[1]) : '';
                  var extra = { expectedDdPenalty: e.expected, limits: lim };
                  if (dpen < e.expected) {
                    var misfiled = pen > 0 && dpen + pen === e.expected
                      ? ' The CJP penalty (' + tenths(pen) + ') makes up the difference, so it may have been entered in the CJP box instead of the DD penalty box.' : '';
                    add(dpen === 0 ? 'dd-missing' : 'dd-short', 'high',
                      dpen === 0 ? 'Missing DD penalty' : 'DD penalty too small',
                      why + ': expected penalty ' + tenths(e.expected) + ', recorded ' + tenths(dpen) + '. (Range ' + range + ')' + misfiled, extra);
                  } else if (dpen > e.expected) {
                    add('dd-extra', 'medium', e.expected ? 'DD penalty too large' : 'Unexpected DD penalty',
                      (why ? why + ': expected penalty ' + tenths(e.expected) : 'DD ' + tenths(dd) + ' is inside ' + range + ', so no DD penalty expected') +
                      ', recorded ' + tenths(dpen) + '. Check whether it is a different penalty.', extra);
                  } else if (isQual && idx === 1 && dd < lim[0] && n(f.NElements) < TRP_ELEMENTS && TRP_MIN_NEEDS_COMPLETE) {
                    add('dd-incomplete', 'info', 'Under minimum DD, routine incomplete',
                      'DD ' + tenths(dd) + ' is under the minimum ' + tenths(lim[0]) + ' but only ' + n(f.NElements) +
                      ' elements were completed, so no minimum penalty was expected.', extra);
                  }
                }
              }
            });
          });
        });
      });
    });

    var order = { high: 0, medium: 1, info: 2 };
    issues.sort(function (a, b) { return (order[a.severity] - order[b.severity]) || String(b.time).localeCompare(String(a.time)); });
    var counts = { high: 0, medium: 0, info: 0 };
    issues.forEach(function (i) { counts[i.severity]++; });
    return { issues: issues, coverage: coverage, counts: counts, checked: checked };
  }

  // Pulls an event id out of a pasted id or any sporttech.io URL.
  function parseEventId(s) {
    var m = String(s || '').match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i);
    return m ? m[0].toLowerCase() : null;
  }

  var API = {
    DISCIPLINES: DISCIPLINES, DD_LIMITS: DD_LIMITS, STAGE_NAMES: STAGE_NAMES, TRP_MIN_NEEDS_COMPLETE: TRP_MIN_NEEDS_COMPLETE,
    parseCompetitionName: parseCompetitionName, competitionRule: competitionRule,
    expectedTrpDdPenalty: expectedTrpDdPenalty, checkEvent: checkEvent, parseEventId: parseEventId, tenths: tenths,
    FETCH_QUERY: ['event', 'event_competitions', 'competition_stages', 'stage_groups', 'group_performances',
      'performance_frames', 'performance_athletes'].map(function (x) { return 'fetch_' + x + '=true'; }).join('&')
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.IntegrityRules = API;
})(this);
