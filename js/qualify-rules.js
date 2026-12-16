/* ==========================================================================
   AGC QUALIFICATION RULES - pure functions, no page code. Used by qualify.html
   and by the node tests (tests/qualify-run.js).
   Source: Gymnastics Australia TRP Technical Regulations 2026 V1, Appendix 1 (pp. 53-55),
   sections 9.11-9.13 (qualifying process).
   Trampoline: individual finals count as well as qualification. Double mini / tumbling: qualification only.

   Units follow Sporttech: scores in thousandths (32500 = 32.500), DD in tenths (79 = 7.9),
   time of flight in milliseconds (the same number as its score in thousandths).

   Needs js/integrity-rules.js (competition name reading) loaded first.

   EDIT HERE when the regulations change:
     STANDARDS          Appendix 1 minimum score and DD per division
     DIVISIONS          AGC divisions, ages in the AGC year, minimum level for national stream
     TOF_IN_LEVEL_MARK  set true if Levels trampoline marks on Sporttech include time of flight
     CLUB_NAMES         club names entered more than one way: the name to show, then the other ways it's entered
   ========================================================================== */
(function (root) {
  'use strict';
  var IR = root.IntegrityRules || (typeof require === 'function' ? require('./integrity-rules.js') : null);

  // [men score, men DD, women score, women DD]
  var STANDARDS = {
    TRP: { N5: [29000, 45, 29000, 45], N6: [30500, 60, 30500, 60], N7: [32500, 79, 32000, 72],
      Y13: [30500, 60, 30500, 60], Y15: [31000, 65, 31000, 65], JU17: [32500, 79, 32000, 72],
      J17: [33000, 86, 32500, 79], SEN: [35000, 103, 34000, 90] },
    DMT: { N5: [40500, 29, 40500, 29], N6: [41500, 40, 41500, 40], N7: [43500, 67, 43000, 60],
      Y13: [41500, 40, 41500, 40], Y15: [42500, 53, 42000, 48], JU17: [43500, 67, 43000, 60],
      J17: [45000, 81, 44000, 68], SEN: [46000, 92, 45000, 80] },
    TUM: { N5: [37500, 24, 37500, 24], N6: [39000, 36, 39000, 36], N7: [40000, 48, 40000, 48],
      Y13: [35500, 36, 35500, 36], Y15: [36000, 42, 36000, 42], JU17: [36500, 48, 36500, 48],
      J17: [38000, 56, 38000, 56], SEN: [38500, 60, 38500, 60] }
  };

  // Highest first: international beats national, and within a stream the first one met wins.
  // ages: [min, max] in the AGC year (null = no maximum).
  var DIVISIONS = [
    { id: 'SEN', name: 'Senior', stream: 'intl', ages: [17, null] },
    { id: 'J17', name: 'Junior 17+', stream: 'intl', ages: [17, null] },
    { id: 'JU17', name: 'Junior U17', stream: 'intl', ages: [15, 16] },
    { id: 'Y15', name: 'Youth U15', stream: 'intl', ages: [13, 14] },
    { id: 'Y13', name: 'Youth U13', stream: 'intl', ages: [9, 12] },
    { id: 'N7', name: 'National 7', stream: 'nat', ages: [9, null], level: 7 },
    { id: 'N6', name: 'National 6', stream: 'nat', ages: [9, 16], level: 6 },
    { id: 'N5', name: 'National 5', stream: 'nat', ages: [9, 12], level: 5 }
  ];
  var DIV = {}; DIVISIONS.forEach(function (d, i) { d.order = i; DIV[d.id] = d; });

  // International stream competitions: age group read from the name -> division, and ages in that event's year.
  var AGE_TO_DIV = { U13: 'Y13', U15: 'Y15', U17: 'JU17', U22: 'J17' };
  var SOURCE_AGES = { Y13: [9, 12], Y15: [13, 14], JU17: [15, 16], J17: [17, null], SEN: [17, null] };

  var Q_STAGES = [0, 6];                    // Qualification, Qualification 2
  // Trampoline only: individual finals also count (quarter-final, semi-final, Final, Final 1, Final 2). Team rounds don't.
  var TRP_FINAL_STAGES = [1, 2, 3, 8, 7];
  var FINAL_NAMES = { 1: 'Quarter-final', 2: 'Semi-final', 3: 'Final', 8: 'Final 1', 7: 'Final 2' };
  var CHECKED_STATES = [2, 3, 5];
  var SKIP_SUBSTATES = [1, 5, 6, 7];        // DNS, DSQ, DQB, DNC
  var TOF_IN_LEVEL_MARK = false;
  var DISC_NAMES = { TRP: 'Trampoline', DMT: 'Double mini', TUM: 'Tumbling' };

  function n(v) { return typeof v === 'number' && isFinite(v) ? v : 0; }
  function score(v) { return (n(v) / 1000).toFixed(3); }
  function tenths(v) { return (n(v) / 10).toFixed(1); }
  function usable(f) { return f && CHECKED_STATES.indexOf(f.State) > -1 && SKIP_SUBSTATES.indexOf(f.SubState) < 0; }

  function normName(s) {
    return String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
      .replace(/[^a-z\s-]/g, '').replace(/[\s-]+/g, ' ').trim();
  }
  function normClub(s) { return String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(); }

  // Club names entered more than one way on Sporttech. Name to use: [other ways it's entered].
  // Matching ignores capitals, spaces and punctuation, so only genuinely different spellings need listing.
  var CLUB_NAMES = {
    'Kingborough Gymsports': ['KG'],
    'YMCA Gymnastics State Sport Park': ['YMCA State Sport Park'],
    'United Queenstown Gymsports': ['Queenstown Gymnastics Club']
  };
  var CLUB_LOOKUP = {};
  Object.keys(CLUB_NAMES).forEach(function (name) {
    CLUB_LOOKUP[normClub(name)] = name;
    CLUB_NAMES[name].forEach(function (v) { CLUB_LOOKUP[normClub(v)] = name; });
  });
  function clubName(s) { var raw = String(s || '').trim(); return CLUB_LOOKUP[normClub(raw)] || raw; }

  // Sporttech athlete records: find a year of birth / gender whatever the field is called.
  function readYob(a) {
    if (!a) return null;
    for (var k in a) {
      if (!/birth|yob|born/i.test(k)) continue;
      var m = String(a[k] == null ? '' : a[k]).match(/\b(19[3-9]\d|20[0-4]\d)\b/);
      if (m) return +m[1];
    }
    return null;
  }
  function readGender(a) {
    if (!a) return null;
    for (var k in a) {
      if (!/^(gender|sex)$/i.test(k) || typeof a[k] !== 'string') continue;
      var v = a[k].trim().toLowerCase();
      if (/^(f|female|w|women|woman)$/.test(v)) return 'F';
      if (/^(m|male|men|man)$/.test(v)) return 'M';
    }
    return null;
  }

  // What a competition can qualify for. { kind: 'level', level } | { kind: 'intl', div } | null
  function competitionSource(comp) {
    var r = IR.competitionRule(comp);
    var out = { disc: r.disc, gender: r.gender, source: null, note: '' };
    if (['TRP', 'DMT', 'TUM'].indexOf(r.disc) < 0) { out.note = r.disc === 'SYN' ? 'Synchro is not used' : 'Unknown discipline'; return out; }
    if (r.kind === 'level') out.source = { kind: 'level', level: r.level, label: 'Level ' + r.level };
    else if (r.kind === 'senior') out.source = { kind: 'intl', div: 'SEN', label: 'Senior' };
    else if (r.kind === 'age') out.source = { kind: 'intl', div: AGE_TO_DIV[r.age], label: DIV[AGE_TO_DIV[r.age]].name };
    else out.note = 'No level, age group or "Senior" found in the name';
    return out;
  }

  // Can a competition of this source give this division?
  // International: only from international stream events; Senior only from Senior events.
  // National: Levels events at or above the division's level, or any international stream event (e.g. a Junior U17
  // athlete turning 17 can qualify for Junior 17+ or National 7). International comes first; national is the fallback.
  function canQualify(div, source) {
    if (!source) return false;
    if (div.stream === 'intl') return source.kind === 'intl' && (div.id !== 'SEN' || source.div === 'SEN');
    return source.kind === 'intl' || (source.kind === 'level' && source.level >= div.level);
  }

  // One athlete in one competition: the qualification routines that can be used.
  // TRP: routine 2 (time of flight taken off), or either routine in Senior. DMT / TUM: both passes added.
  // finals (TRP only): [{ kind, stageId, frame }], each final routine scored like routine 2.
  // single: the organiser set the competition up with one routine per athlete and put the voluntary in it,
  // so routine 1 is used (a real 1st routine has no DD, so it can't pass a DD check by mistake).
  function candidates(disc, source, frames, single, finals) {
    var fs = frames.filter(usable), out = [];
    if (disc === 'TRP') {
      var tofIn = source.kind === 'intl' || TOF_IN_LEVEL_MARK;
      var trpCand = function (label, f, stageId) {
        var tof = tofIn ? n(f.TimeTMS_G) : 0;
        var c = { label: label, score: n(f.MarkTTT_G) - tof, mark: n(f.MarkTTT_G), tof: tof, dd: n(f.DifficultyT_G), elements: n(f.NElements) };
        if (stageId != null) { c.final = true; c.stageId = stageId; }
        return c;
      };
      var use = source.kind === 'intl' && source.div === 'SEN' ? [0, 1] : single ? [0] : [1];
      use.forEach(function (i) {
        var f = frames[i]; if (!usable(f)) return;
        out.push(trpCand('Routine ' + (i + 1) + (single && i === 0 && use.length === 1 ? ' (only routine)' : ''), f));
      });
      (finals || []).forEach(function (x) {
        if (usable(x.frame)) out.push(trpCand(FINAL_NAMES[x.kind] || 'Final', x.frame, x.stageId));
      });
    } else if (fs.length) {
      var pair = frames.slice(0, 2).filter(usable);
      if (pair.length) out.push({
        label: pair.length === 2 ? 'Passes 1 + 2' : 'One pass only',
        score: pair.reduce(function (s, f) { return s + n(f.MarkTTT_G); }, 0),
        dd: pair.reduce(function (s, f) { return s + n(f.DifficultyT_G); }, 0),
        parts: pair.map(function (f) { return { mark: n(f.MarkTTT_G), dd: n(f.DifficultyT_G) }; })
      });
    }
    return out;
  }

  // Reads one Sporttech event model into athlete-in-competition records.
  // meta (optional): { id: Sporttech event id, host: 'QLD' etc. }
  function readEvent(M, fallbackYear, meta) {
    meta = meta || {};
    var ev = M.Event || {}, year = +(String(ev.StartDate || '').slice(0, 4)) || fallbackYear || null;
    var comps = M.Competitions || {}, stages = M.Stages || {}, groups = M.Groups || {},
      perfs = M.Performances || {}, frames = M.Frames || {}, athletes = M.Athletes || {};
    var records = [], coverage = [];
    Object.keys(comps).forEach(function (cid) {
      var comp = comps[cid], cs = competitionSource(comp);
      var cov = { event: ev.Title || '', title: comp.Title, disc: cs.disc, source: cs.source, gender: cs.gender, note: cs.note, athletes: 0 };
      coverage.push(cov);
      if (!cs.source) return;
      var byAthlete = {}, order = [], qStages = [], finals = {};
      var compStages = (comp.Stages || []).map(function (sid) { var st = stages[sid]; if (st && st.ID == null) st = Object.assign({ ID: +sid }, st); return st; });
      compStages.filter(function (s) { return s && Q_STAGES.indexOf(s.Kind) > -1; })
        .sort(function (a, b) { return Q_STAGES.indexOf(a.Kind) - Q_STAGES.indexOf(b.Kind); })
        .forEach(function (st) {
          qStages.push(st.ID);
          (st.Groups || []).forEach(function (gid) {
            var g = groups[gid]; if (!g) return;
            (g.Performances || []).forEach(function (pid) {
              var p = perfs[pid]; if (!p || (p.Athletes || []).length !== 1) return;
              var aid = p.Athletes[0];
              if (!byAthlete[aid]) { byAthlete[aid] = []; order.push(aid); }
              (p.Frames || []).forEach(function (fid) { byAthlete[aid].push(frames[fid] || null); });
            });
          });
        });
      // Trampoline finals: one routine per athlete per round, added as extra attempts.
      if (cs.disc === 'TRP') compStages.filter(function (s) { return s && TRP_FINAL_STAGES.indexOf(s.Kind) > -1; })
        .sort(function (a, b) { return TRP_FINAL_STAGES.indexOf(a.Kind) - TRP_FINAL_STAGES.indexOf(b.Kind); })
        .forEach(function (st) {
          (st.Groups || []).forEach(function (gid) {
            var g = groups[gid]; if (!g) return;
            (g.Performances || []).forEach(function (pid) {
              var p = perfs[pid]; if (!p || (p.Athletes || []).length !== 1) return;
              var aid = p.Athletes[0];
              if (!byAthlete[aid]) { byAthlete[aid] = []; order.push(aid); }
              (finals[aid] = finals[aid] || []).push({ kind: st.Kind, stageId: st.ID, frame: frames[(p.Frames || [])[0]] || null });
            });
          });
        });
      // One routine per athlete: nobody in the competition has anything in a 2nd routine slot (State 0 = empty).
      var single = cs.disc === 'TRP' && order.length > 0 && order.every(function (aid) {
        return byAthlete[aid].slice(1).every(function (f) { return !f || !f.State; });
      });
      if (single) cov.note = 'One routine per athlete: routine 1 used';
      order.forEach(function (aid) {
        var a = athletes[aid] || {}, fr = byAthlete[aid];
        cov.athletes++;
        records.push({
          event: { id: meta.id || ev.UUID || ev.ID || '', title: ev.Title || '', year: year, date: String(ev.StartDate || '').slice(0, 10), host: meta.host || null },
          comp: { id: comp.ID, title: comp.Title, stageId: qStages[0] == null ? null : qStages[0] }, disc: cs.disc, source: cs.source, compGender: cs.gender,
          athlete: readAthlete(a, aid),
          candidates: candidates(cs.disc, cs.source, fr, single, finals[aid])
        });
      });
    });
    return { records: records, coverage: coverage, year: year, title: ev.Title || '' };
  }

  // Groups records into people. Same name, then: same year of birth; with no year of birth, the same club.
  // Clubs an athlete represented, most recent event first (spelling as last entered).
  function clubsLatestFirst(records) {
    var seen = {}, out = [];
    records.slice().sort(function (a, b) { return (b.event.date || '').localeCompare(a.event.date || '') || (b.event.year || 0) - (a.event.year || 0); })
      .forEach(function (r) { var c = normClub(r.athlete.club); if (c && !seen[c]) { seen[c] = 1; out.push(r.athlete.club.trim()); } });
    return out;
  }

  // Name words in any order, so "French Matthew" (surname typed as the given name) matches "Matthew French".
  function nameKey(name) { return normName(name).split(' ').sort().join(' '); }

  // Virtual selection activity entries carry a code after the given name ("Troy F_VSA3": the letter marks the round,
  // the number the activity). Taken off so these results join the athlete's others; their Representing is the state,
  // not a club, so it isn't used.
  // Any VSA code, in the given name or surname, with or without a space or underscore before it: "Troy F_VSA3",
  // "Troy_VSA2", "Q1_VSA", "VSA 3". Only whole codes (VSA then digits, _ or - to the end of the word) are taken off.
  var VSA_TAG = /(^|[\s_])([A-Za-z0-9]{1,3}_)?VSA[\d_-]*(?=\s|$)(\s*\d+(?=\s|$))?/gi;
  function stripVsa(s) {
    var found = '';
    var out = String(s || '').replace(VSA_TAG, function (m) { found = found || m.replace(/^[\s_]+/, ''); return ' '; }).replace(/\s+/g, ' ').trim();
    return { text: out, code: found.trim() };
  }
  // Sporttech athlete -> { given, surname, name, club, clubEntered, yob, gender, vsa }
  function readAthlete(a, aid) {
    a = a || {};
    var g = stripVsa(a.GivenName), sn = stripVsa(a.Surname);
    var given = g.text, surname = sn.text, vsa = g.code || sn.code;
    return { given: given, surname: surname, name: (given + ' ' + surname).trim() || '#' + aid,
      club: vsa ? '' : clubName(a.Representing), clubEntered: a.Representing || '', yob: readYob(a), gender: readGender(a), vsa: vsa };
  }

  function matchAthletes(records) {
    var byName = {}, people = [];
    records.forEach(function (r) { var k = nameKey(r.athlete.name); (byName[k] = byName[k] || []).push(r); });
    Object.keys(byName).forEach(function (k) {
      var rs = byName[k], buckets = [], unsure = false;
      function add(b, r) { b.records.push(r); if (r.athlete.club) b.clubs[normClub(r.athlete.club)] = r.athlete.club; }
      rs.filter(function (r) { return r.athlete.yob; }).forEach(function (r) {
        var b = buckets.filter(function (x) { return x.yob === r.athlete.yob; })[0];
        if (!b) buckets.push(b = { yob: r.athlete.yob, clubs: {}, records: [] });
        add(b, r);
      });
      // Records with a club first, so a record with neither can join them.
      rs.filter(function (r) { return !r.athlete.yob; }).sort(function (x, y) { return !x.athlete.club - !y.athlete.club; }).forEach(function (r) {
        var c = normClub(r.athlete.club);
        // No club either (e.g. virtual selection entries): the only athlete with that name, if there is just one.
        var hits = c ? buckets.filter(function (x) { return x.clubs[c] !== undefined; }) : buckets.filter(function (x) { return x.yob || x.club; });
        if (hits.length === 1) return add(hits[0], r);
        if (hits.length > 1) unsure = true;
        var b = buckets.filter(function (x) { return !x.yob && x.club === c; })[0];
        if (!b) buckets.push(b = { yob: null, club: c, clubs: {}, records: [] });
        add(b, r);
      });
      buckets.forEach(function (b) {
        var flags = [];
        if (unsure) flags.push({ code: 'same-name', text: 'Some results with this name could belong to more than one athlete.' });
        // Name as entered most often (latest event on a tie).
        var count = {}, best = null;
        b.records.slice().sort(function (x, y) { return (y.event.date || '').localeCompare(x.event.date || '') || (y.event.year || 0) - (x.event.year || 0); })
          .forEach(function (r) {
            var n = normName(r.athlete.name); count[n] = (count[n] || 0) + 1;
            if (!best || count[n] > count[normName(best.athlete.name)]) best = r;
          });
        var forms = Object.keys(count);
        if (forms.length > 1) flags.push({ code: 'swapped', text: 'Name entered both ways round (' + forms.map(function (f) {
          return b.records.filter(function (r) { return normName(r.athlete.name) === f; })[0].athlete.name; }).join(' / ') + '): joined automatically.' });
        people.push({ key: normName(best.athlete.name) + '|' + (b.yob || b.club || ''), name: best.athlete.name, given: best.athlete.given, surname: best.athlete.surname, clubs: clubsLatestFirst(b.records),
          yob: b.yob, records: b.records, flags: flags });
      });
    });
    return people;
  }

  // Manual merges: [{ key: person key with the right details, others: [person keys] }], applied in order.
  // The merged athlete keeps the key record's name, clubs, year of birth (unless it has none) and gender.
  function applyMerges(people, merges) {
    (merges || []).forEach(function (m) {
      var byKey = {}; people.forEach(function (p) { byKey[p.key] = p; });
      var keep = byKey[m.key]; if (!keep) return;
      var others = (m.others || []).map(function (k) { return byKey[k]; }).filter(function (p) { return p && p !== keep; });
      if (!others.length) return;
      others.forEach(function (o) {
        keep.records = keep.records.concat(o.records);
        if (!keep.yob && o.yob) keep.yob = o.yob;
        o.flags.forEach(function (f) { if (!keep.flags.some(function (x) { return x.text === f.text; })) keep.flags.push(f); });
      });
      keep.genderFrom = keep.genderFrom || personGender({ records: keep.records.filter(function (r) { return others.every(function (o) { return o.records.indexOf(r) < 0; }); }) }).gender;
      keep.mergedFrom = (keep.mergedFrom || []).concat(others.map(function (o) { return { key: o.key, name: o.name, clubs: o.clubs, yob: o.yob }; }));
      people = people.filter(function (p) { return others.indexOf(p) < 0; });
    });
    return people;
  }

  // People who still share a name after matching and merges.
  // "Not the same person" pairs: { 'keyA||keyB': 1 } with the keys sorted.
  function pairKey(a, b) { return a < b ? a + '||' + b : b + '||' + a; }
  function otherText(q) { return q.name + ' (' + [q.yob ? 'born ' + q.yob : 'no year of birth', q.clubs.join(' / ')].filter(Boolean).join(', ') + ')'; }

  // People who still share a name after matching and merges: one flag per other athlete.
  function flagSameNames(people, notSame) {
    var byName = {};
    people.forEach(function (p) { var k = nameKey(p.name); (byName[k] = byName[k] || []).push(p); });
    Object.keys(byName).forEach(function (k) {
      var ps = byName[k]; if (ps.length < 2) return;
      ps.forEach(function (p) {
        ps.slice().reverse().forEach(function (q) {
          if (q === p || notSame[pairKey(p.key, q.key)]) return;
          p.flags.unshift({ code: 'same-name', other: q.key, text: 'Same name as ' + otherText(q) +
            '. Check whether they are the same person, and merge them if so.' });
        });
      });
    });
  }

  // Edit distance of at most one (a letter added, missing, changed, or two letters swapped)?
  function oneEdit(a, b) {
    if (a === b) return true;
    var la = a.length, lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    var i = 0; while (i < la && i < lb && a[i] === b[i]) i++;
    if (la === lb) return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
    return la > lb ? a.slice(i + 1) === b.slice(i) : a.slice(i) === b.slice(i + 1);
  }
  // Two names that are probably the same person typed differently.
  function nearNames(a, b) {
    var ga = normName(a.given), sa = normName(a.surname), gb = normName(b.given), sb = normName(b.surname);
    if (!sa || !sb) return false;
    var na = (ga + sa).replace(/ /g, ''), nb = (gb + sb).replace(/ /g, '');
    if (na === nb || ga + sa === sb + gb) return true;                       // spacing only ("Mc Donald"), or swapped and squashed
    function given(x, y) { return oneEdit(x, y) || (x.length >= 3 && y.length >= 3 && (x.indexOf(y) === 0 || y.indexOf(x) === 0)); } // Matt / Matthew
    if (sa === sb) return ga.length > 1 && gb.length > 1 && given(ga, gb);
    if (ga === gb && ga) return sa.length > 3 && oneEdit(sa, sb);
    return (sa === gb && given(ga, sb)) || (ga === sb && given(sa, gb));      // swapped with a typo
  }
  // Flags athletes whose names are close to another athlete's (not the same name: that is same-name).
  function flagNearNames(people, notSame) {
    var idx = {};
    people.forEach(function (p) {
      [normName(p.surname), normName(p.given)].forEach(function (t) { if (t) (idx[t] = idx[t] || []).push(p); });
    });
    people.forEach(function (p) {
      var seen = [], k = nameKey(p.name);
      [normName(p.surname), normName(p.given)].forEach(function (t) {
        (idx[t] || []).forEach(function (q) {
          if (q === p || seen.indexOf(q) > -1 || nameKey(q.name) === k || notSame[pairKey(p.key, q.key)] || !nearNames(p, q)) return;
          if (p.yob && q.yob && Math.abs(p.yob - q.yob) > 1) return;          // clearly different people
          seen.push(q);
        });
      });
      // Surname typos: compare against people sharing the given name with a similar surname length (handled above via idx by given).
      seen.forEach(function (q) {
        var same = p.clubs.some(function (c) { return q.clubs.indexOf(c) > -1; });
        p.flags.push({ code: 'near-name', other: q.key, text: 'Similar name: ' + otherText(q) + (same ? ', same club' : '') + '. Check whether they are the same person, and merge them if so.' });
      });
    });
  }

  // Gender from the results: each event counts once (its athlete record, else the competition name). When events
  // disagree, most events win (one event entered in the wrong gender is a data-entry slip); a tie stays unknown.
  // -> { gender, conflict: events disagree, tie, odd: titles of the events that disagree with the gender used }
  function personGender(p) {
    var byEvent = {};
    p.records.forEach(function (r) {
      var x = r.athlete.gender || r.compGender; if (!x) return;
      var k = r.event.id || r.event.title || '';
      (byEvent[k] = byEvent[k] || { g: {}, title: r.event.title || '' }).g[x] = 1;
    });
    var n = { M: 0, F: 0 }, evs = Object.keys(byEvent).map(function (k) { return byEvent[k]; });
    evs.forEach(function (e) { Object.keys(e.g).forEach(function (x) { n[x]++; }); });
    var conflict = n.M > 0 && n.F > 0, gender = n.M > n.F ? 'M' : n.F > n.M ? 'F' : null;
    var odd = gender && conflict ? evs.filter(function (e) { return !e.g[gender]; }).map(function (e) { return e.title; }) : [];
    return { gender: gender, conflict: conflict, tie: conflict && !gender, odd: odd };
  }

  // Age range in the AGC year: exact from the year of birth, otherwise from the international stream
  // divisions the athlete has competed in (shifted to the AGC year).
  function ageRange(p, agcYear) {
    if (p.yob) { var a = agcYear - p.yob; return { lo: a, hi: a, how: 'yob' }; }
    var lo = -Infinity, hi = Infinity, any = false;
    p.records.forEach(function (r) {
      if (!r.source || r.source.kind !== 'intl' || !r.event.year) return;
      var s = SOURCE_AGES[r.source.div], shift = agcYear - r.event.year;
      any = true; lo = Math.max(lo, s[0] + shift); hi = Math.min(hi, s[1] == null ? Infinity : s[1] + shift);
    });
    if (!any) return null;
    if (lo > hi) return { lo: null, hi: null, how: 'conflict' };
    return { lo: lo, hi: hi, how: 'guess' };
  }
  function eligibility(range, div) {
    if (!range || range.lo == null) return 'maybe';
    var dlo = div.ages[0], dhi = div.ages[1] == null ? Infinity : div.ages[1];
    if (range.lo >= dlo && range.hi <= dhi) return 'yes';
    if (range.hi < dlo || range.lo > dhi) return 'no';
    return 'maybe';
  }
  function ageText(r) {
    if (!r) return 'Unknown';
    if (r.how === 'conflict') return 'Unclear';
    if (r.lo === r.hi) return String(r.lo);
    return r.hi === Infinity ? r.lo + '+' : r.lo + '-' + r.hi;
  }

  // Does a candidate meet a division's standard? With no gender, either standard counts (flagged).
  function meets(disc, divId, cand, gender) {
    var s = STANDARDS[disc][divId];
    var m = cand.score >= s[0] && cand.dd >= s[1], f = cand.score >= s[2] && cand.dd >= s[3];
    if (gender === 'M') return { met: m };
    if (gender === 'F') return { met: f };
    return { met: m || f, note: m === f ? '' : (f ? "Meets the women's standard only" : "Meets the men's standard only") };
  }

  // Australian events (shared with Results Integrity, in js/integrity-rules.js).
  var AUS_HOSTS = IR.AUS_HOSTS, australianHost = IR.australianHost, isAustralianEvent = IR.isAustralianEvent;

  // Qualifying period starts at AUS National Clubs in the year before the AGC (events: [{ name, begin: 'YYYY-MM-DD' }]).
  function qualifyingFrom(events, agcYear) {
    var y = String(agcYear - 1);
    var ncc = (events || []).filter(function (e) { return isAustralianEvent(e) && /national clubs/i.test(e.name) && (e.begin || '').slice(0, 4) === y; })
      .sort(function (a, b) { return a.begin.localeCompare(b.begin); })[0];
    return ncc ? { date: ncc.begin, name: ncc.name } : { date: y + '-07-01', name: null };
  }

  // Details-only events (e.g. last year's AGC): year of birth and gender for athletes in the qualifying events.
  // Matched by name only (clubs are ignored), so only when the name belongs to exactly one person on both sides and
  // nothing known contradicts it. Years of birth that disagree: a Gymnastics Australia event wins over a state event;
  // between two GA events (or two state events) the details event wins. Always noted.
  var GA_HOST = 'Australia';
  // At Australian Championships "Representing" is the athlete's state, not their club.
  var STATE_NAMES = { act: 'ACT', 'australian capital territory': 'ACT', nsw: 'NSW', 'new south wales': 'NSW', nt: 'NT', 'northern territory': 'NT',
    qld: 'QLD', queensland: 'QLD', sa: 'SA', 'south australia': 'SA', tas: 'TAS', tasmania: 'TAS', vic: 'VIC', victoria: 'VIC',
    wa: 'WA', 'western australia': 'WA' };
  function stateCode(s) { var n = normClub(s); return STATE_NAMES[n] || STATE_NAMES[n.replace(/ /g, '')] || null; }   // also "W.A."
  function applyDetails(people, detailRecords, agcYear) {
    if (!detailRecords.length) return;
    // Details people: one per name, only when every record with that name agrees on the year of birth.
    var det = {};
    detailRecords.forEach(function (r) {
      var k = nameKey(r.athlete.name), d = det[k] || (det[k] = { yobs: {}, genders: {}, states: {}, event: r.event, ga: false, name: r.athlete.name });
      if (r.athlete.yob) d.yobs[r.athlete.yob] = 1;
      var st = stateCode(r.athlete.clubEntered); if (st) d.states[st] = 1;
      var g = r.athlete.gender || r.compGender; if (g) d.genders[g] = 1;
      if (r.event.host === GA_HOST) d.ga = true;
    });
    var count = {};
    people.forEach(function (p) { var k = nameKey(p.name); count[k] = (count[k] || 0) + 1; });
    people.forEach(function (p) {
      var k = nameKey(p.name), d = det[k];
      if (!d || count[k] !== 1) return;
      var yobs = Object.keys(d.yobs).map(Number), gs = Object.keys(d.genders);
      if (yobs.length > 1 || gs.length > 1) return;                    // two people with that name in the details event
      var yob = yobs[0] || null, g = gs[0] || null, mine = personGender(p);
      if (g && mine.gender && g !== mine.gender) {
        p.flags.push({ code: 'details-gender', text: d.event.title + ' has ' + d.name + ' in ' + (g === 'F' ? "women's" : "men's") + ' competition: not used, as the gender differs here.' });
        return;
      }
      if (yob && !p.yob) {                                              // must fit the age range from international divisions
        var r = ageRange(p, agcYear), age = agcYear - yob;
        if (r && r.lo != null && (age < r.lo || age > r.hi)) {
          p.flags.push({ code: 'details-age', text: d.event.title + ' has ' + d.name + ' born ' + yob + ': not used, as it doesn\'t fit the divisions entered.' });
          return;
        }
      }
      var src = d.event.title + ' (matched by name)';
      if (yob && !p.yob) { p.yob = yob; p.flags.push({ code: 'details', text: 'Year of birth ' + yob + ' from ' + src + '.' }); }
      else if (yob && p.yob !== yob) {
        var mineGA = p.records.some(function (r) { return r.athlete.yob === p.yob && r.event.host === GA_HOST; });
        var useDetails = d.ga || !mineGA;
        var was = p.yob;
        if (useDetails) p.yob = yob;
        var why = (useDetails ? d.ga : mineGA) ? ' (Gymnastics Australia event)' : '';
        p.flags.push({ code: 'yob-conflict', text: 'Year of birth differs: ' + was + ' in the qualifying events, ' + yob + ' at ' + src + '. Using ' + p.yob + why + '.' });
      }
      if (g && !mine.gender && !p.genderFrom) {
        p.genderFrom = g;
        p.flags.push({ code: 'details', text: (g === 'F' ? 'Women' : 'Men') + "'s, from " + src + '.' });
      }
      // State, when the details event records one (Australian Championships). Not shown as a note: it's in the card.
      var sts = Object.keys(d.states);
      if (sts.length === 1) { p.state = sts[0]; p.stateFrom = d.event.title; }
    });
  }

  // For each age in the athlete's possible range: the division they'd enter (international before national, then
  // the highest). Returns [{ div, ages: [..] }] in division order, with "not qualified" (div null) last.
  function outcomesByAge(met, range) {
    var out = [], hi = Math.min(range.hi, range.lo + 40);
    for (var a = range.lo; a <= hi; a++) {
      var at = met.filter(function (m) { var lo = m.div.ages[0], top = m.div.ages[1] == null ? Infinity : m.div.ages[1]; return a >= lo && a <= top; })[0];
      var div = at ? at.div : null;
      var o = out.filter(function (x) { return x.div === div; })[0];
      if (!o) out.push(o = { div: div, ages: [] });
      o.ages.push(a);
    }
    return out.sort(function (x, y) { return (x.div ? x.div.order : 99) - (y.div ? y.div.order : 99); });
  }
  function agesText(ages) {
    var lo = ages[0], hi = ages[ages.length - 1];
    return lo === hi ? lo : hi - lo >= 40 ? lo + '+' : lo + '-' + hi;
  }

  // Everything together. models: Sporttech event models. opts.agcYear (default 2027).
  function analyse(models, opts) {
    opts = opts || {};
    var agcYear = opts.agcYear || 2027, records = [], coverage = [], events = [];
    var detailRecords = [];
    models.forEach(function (M, i) {
      var meta = (opts.meta || [])[i];
      var e = readEvent(M, opts.fallbackYear, meta);
      // Events before the qualifying period (opts.scoresFrom, 'YYYY-MM-DD') can't count for scores: details only.
      var start = String((M.Event || {}).StartDate || '').slice(0, 10);
      var early = !!(opts.scoresFrom && start && start < opts.scoresFrom);
      if (early) meta = Object.assign({}, meta, { details: true, early: true });
      // Details-only events give year of birth and gender, never scores.
      if (meta && meta.details) detailRecords = detailRecords.concat(e.records);
      else { records = records.concat(e.records); coverage = coverage.concat(e.coverage); }
      events.push({ id: meta && meta.id, title: e.title, year: e.year, host: meta && meta.host || null, records: e.records.length, details: !!(meta && meta.details), early: early });
    });
    var people = applyMerges(matchAthletes(records), opts.merges), rows = [];
    applyDetails(people, detailRecords, agcYear);
    var notSame = {};
    (opts.notSame || []).forEach(function (pr) { notSame[pairKey(pr[0], pr[1])] = 1; });
    flagSameNames(people, notSame);
    flagNearNames(people, notSame);
    people.forEach(function (p) {
      var g = personGender(p), range = ageRange(p, agcYear);
      p.gender = p.genderFrom || g.gender; p.age = range; p.ageText = ageText(range);
      p.hosts = []; p.records.forEach(function (r) { if (r.event.host && p.hosts.indexOf(r.event.host) < 0) p.hosts.push(r.event.host); });
      p.hosts.sort();
      if (g.tie && !p.genderFrom) p.flags.push({ code: 'gender', text: 'Results show as many men\'s as women\'s competitions.' });
      else if (g.conflict && !p.genderFrom) p.flags.push({ code: 'gender-majority', text: (g.gender === 'M' ? 'Men\'s' : 'Women\'s') + ' used (most events). Entered as ' +
        (g.gender === 'M' ? 'female' : 'male') + ' at ' + g.odd.join(', ') + '.' });
      if (!range) p.flags.push({ code: 'age', text: 'Age unknown: no year of birth and no international stream event.' });
      else if (range.how === 'conflict') p.flags.push({ code: 'age', text: 'Age unclear: the international stream divisions entered don\'t agree.' });
      else if (range.how === 'guess') p.flags.push({ code: 'age', text: 'No year of birth: age ' + ageText(range) + ' in ' + agcYear + ' estimated from the international stream division entered.' });
      ['TRP', 'DMT', 'TUM'].forEach(function (disc) {
        var recs = p.records.filter(function (r) { return r.disc === disc; });
        if (!recs.length) return;
        var met = [];
        DIVISIONS.forEach(function (div) {
          var best = null;
          recs.forEach(function (r) {
            if (!canQualify(div, r.source)) return;
            r.candidates.forEach(function (c) {
              var m = meets(disc, div.id, c, p.gender);
              if (m.met && (!best || c.score > best.cand.score)) best = { record: r, cand: c, note: m.note };
            });
          });
          if (!best) return;
          met.push({ div: div, elig: eligibility(range, div), record: best.record, cand: best.cand, note: best.note });
        });
        // Senior met: the athlete must compete Senior, so Junior 17+ isn't offered as well.
        if (met.some(function (m) { return m.div.id === 'SEN' && m.elig === 'yes'; })) met = met.filter(function (m) { return m.div.id !== 'J17'; });
        // Work out the entry at each age the athlete could be. International first (whoever reaches it must compete
        // there, so national doesn't apply); otherwise the highest national division; otherwise nothing.
        var options = range && range.lo != null ? outcomesByAge(met, range) : null;
        var entry = null, flags = [];
        if (options) {
          // International at every possible age: national stream is ignored altogether.
          if (options.every(function (o) { return o.div && o.div.stream === 'intl'; })) met = met.filter(function (m) { return m.div.stream === 'intl'; });
          entry = options[0].div ? met.filter(function (m) { return m.div === options[0].div; })[0] : null;
          if (options.length > 1) flags.push({ code: 'maybe', text: 'Depends on age: ' + options.map(function (o) {
            return (o.div ? o.div.name : 'not qualified') + ' if ' + agesText(o.ages);
          }).join(', ') + '.' });
        } else {
          // Age unknown: list what's been met; nothing is certain.
          met.forEach(function (m) { if (m.elig === 'maybe') flags.push({ code: 'maybe', text: m.div.name + ' standard met: depends on age.' }); });
        }
        // Gender not known: one standard only -> to check; both -> qualified either way, but confirm the gender.
        if (entry && entry.note) flags.push({ code: 'gender', text: entry.note + ' (gender not known), so check the gender.' });
        else if (entry && !p.gender) flags.push({ code: 'gender-confirm', text: 'Gender not known: meets both the men\'s and women\'s standard, so qualifies either way. Confirm the gender.' });
        recs.sort(function (a, b) { return (a.event.date || '').localeCompare(b.event.date || '') || a.event.title.localeCompare(b.event.title) || a.comp.title.localeCompare(b.comp.title); });
        var all = p.flags.concat(flags);
        rows.push({
          person: p, disc: disc, entry: entry, met: met, records: recs, flags: all, discFlags: flags,
          // possible: some division could come from these competitions at this athlete's age (Level 4 and below never;
          // a Level 5 athlete too old for National 5 neither). False rows are hidden on the page unless asked for.
          possible: recs.some(function (rec) { return DIVISIONS.some(function (d) { return canQualify(d, rec.source) && eligibility(range, d) !== 'no'; }); }),
          // options: the possible entries by age when the age isn't known exactly ([{ div, ages }], div null = none)
          options: options && options.length > 1 ? options : null,
          status: entry ? (all.some(function (f) { return f.code === 'maybe' || f.code === 'gender'; }) ? 'check' : 'qualified')
            : met.some(function (m) { return m.elig === 'maybe'; }) ? 'check' : 'none'
        });
      });
    });
    people.sort(byName);
    rows.sort(function (a, b) {
      var sa = { qualified: 0, check: 1, none: 2 };
      return (sa[a.status] - sa[b.status]) || ((a.entry ? a.entry.div.order : 99) - (b.entry ? b.entry.div.order : 99)) ||
        a.disc.localeCompare(b.disc) || a.person.name.localeCompare(b.person.name);
    });
    return { agcYear: agcYear, rows: rows, people: people, records: records, coverage: coverage, events: events };
  }

  // Alphabetical by the name as shown (given name, then surname).
  function byName(a, b) {
    return a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }) ||
      (a.surname || '').localeCompare(b.surname || '', 'en', { sensitivity: 'base' }) || a.key.localeCompare(b.key);
  }
  var DISC_ORDER = ['TRP', 'DMT', 'TUM'];

  var sporttechUrl = IR.sporttechUrl;  // shared with Results Integrity

  var API = {
    sporttechUrl: sporttechUrl,
    normClub: normClub, clubName: clubName, stateCode: stateCode, readAthlete: readAthlete, flagSameNames: flagSameNames, flagNearNames: flagNearNames, pairKey: pairKey, CLUB_NAMES: CLUB_NAMES, byName: byName, DISC_ORDER: DISC_ORDER, applyMerges: applyMerges, personGender: personGender, nameKey: nameKey, nearNames: nearNames, oneEdit: oneEdit,
    STANDARDS: STANDARDS, DIVISIONS: DIVISIONS, DIV: DIV, DISC_NAMES: DISC_NAMES,
    readYob: readYob, readGender: readGender, normName: normName, competitionSource: competitionSource, canQualify: canQualify,
    candidates: candidates, readEvent: readEvent, matchAthletes: matchAthletes, ageRange: ageRange, eligibility: eligibility,
    meets: meets, analyse: analyse, isAustralianEvent: isAustralianEvent, australianHost: australianHost, AUS_HOSTS: AUS_HOSTS, qualifyingFrom: qualifyingFrom, score: score, tenths: tenths, ageText: ageText,
    parseEventId: IR.parseEventId,
    // Whole event without per-skill judge entries (not needed here, and the largest part of the download).
    QUERY: ['event', 'event_competitions', 'competition_stages', 'stage_groups', 'group_performances', 'performance_frames', 'performance_athletes']
      .map(function (x) { return 'fetch_' + x + '=true'; }).join('&')
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  else root.QualifyRules = API;
})(this);
