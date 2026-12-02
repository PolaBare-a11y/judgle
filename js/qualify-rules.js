/* ==========================================================================
   AGC QUALIFICATION RULES - pure functions, no page code. Used by qualify.html
   and by the node tests (tests/qualify-run.js).
   Source: Gymnastics Australia TRP Technical Regulations 2026 V1, Appendix 1 (pp. 53-55),
   sections 9.11-9.13 (qualifying process).

   Units follow Sporttech: scores in thousandths (32500 = 32.500), DD in tenths (79 = 7.9),
   time of flight in milliseconds (the same number as its score in thousandths).

   Needs js/integrity-rules.js (competition name reading) loaded first.

   EDIT HERE when the regulations change:
     STANDARDS          Appendix 1 minimum score and DD per division
     DIVISIONS          AGC divisions, ages in the AGC year, minimum level for national stream
     TOF_IN_LEVEL_MARK  set true if Levels trampoline marks on Sporttech include time of flight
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

  var Q_STAGES = [0, 6];                    // Qualification, Qualification 2 (finals are not used)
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
  // National: Levels events at or above the division's level. (An athlete who has competed in the international
  // stream in a discipline can't qualify national stream in it at all - see analyse.)
  function canQualify(div, source) {
    if (!source) return false;
    if (div.stream === 'intl') return source.kind === 'intl' && (div.id !== 'SEN' || source.div === 'SEN');
    return source.kind === 'level' && source.level >= div.level;
  }

  // One athlete in one competition: the qualification routines that can be used.
  // TRP: routine 2 (time of flight taken off), or either routine in Senior. DMT / TUM: both passes added.
  // single: the organiser set the competition up with one routine per athlete and put the voluntary in it,
  // so routine 1 is used (a real 1st routine has no DD, so it can't pass a DD check by mistake).
  function candidates(disc, source, frames, single) {
    var fs = frames.filter(usable), out = [];
    if (disc === 'TRP') {
      var tofIn = source.kind === 'intl' || TOF_IN_LEVEL_MARK;
      var use = source.kind === 'intl' && source.div === 'SEN' ? [0, 1] : single ? [0] : [1];
      use.forEach(function (i) {
        var f = frames[i]; if (!usable(f)) return;
        var tof = tofIn ? n(f.TimeTMS_G) : 0;
        out.push({ label: 'Routine ' + (i + 1) + (single && i === 0 && use.length === 1 ? ' (only routine)' : ''), score: n(f.MarkTTT_G) - tof, mark: n(f.MarkTTT_G), tof: tof, dd: n(f.DifficultyT_G), elements: n(f.NElements) });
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
      var byAthlete = {}, order = [], qStages = [];
      (comp.Stages || []).map(function (sid) { var st = stages[sid]; if (st && st.ID == null) st = Object.assign({ ID: +sid }, st); return st; }).filter(function (s) { return s && Q_STAGES.indexOf(s.Kind) > -1; })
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
          athlete: { given: a.GivenName || '', surname: a.Surname || '', name: ((a.GivenName || '') + ' ' + (a.Surname || '')).trim() || '#' + aid,
            club: a.Representing || '', yob: readYob(a), gender: readGender(a) },
          candidates: candidates(cs.disc, cs.source, fr, single)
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
      rs.filter(function (r) { return !r.athlete.yob; }).forEach(function (r) {
        var c = normClub(r.athlete.club);
        var hits = buckets.filter(function (x) { return x.clubs[c] !== undefined; });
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

  function personGender(p) {
    var g = {};
    p.records.forEach(function (r) { var x = r.athlete.gender || r.compGender; if (x) g[x] = 1; });
    var ks = Object.keys(g);
    return { gender: ks.length === 1 ? ks[0] : null, conflict: ks.length > 1 };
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
  // Qualifying period starts at AUS National Clubs in the year before the AGC (events: [{ name, begin: 'YYYY-MM-DD' }]).
  function qualifyingFrom(events, agcYear) {
    var y = String(agcYear - 1);
    var ncc = (events || []).filter(function (e) { return isAustralianEvent(e) && /national clubs/i.test(e.name) && (e.begin || '').slice(0, 4) === y; })
      .sort(function (a, b) { return a.begin.localeCompare(b.begin); })[0];
    return ncc ? { date: ncc.begin, name: ncc.name } : { date: y + '-07-01', name: null };
  }

  // Everything together. models: Sporttech event models. opts.agcYear (default 2027).
  function analyse(models, opts) {
    opts = opts || {};
    var agcYear = opts.agcYear || 2027, records = [], coverage = [], events = [];
    models.forEach(function (M, i) {
      var meta = (opts.meta || [])[i];
      var e = readEvent(M, opts.fallbackYear, meta);
      records = records.concat(e.records); coverage = coverage.concat(e.coverage);
      events.push({ id: meta && meta.id, title: e.title, year: e.year, host: meta && meta.host || null, records: e.records.length });
    });
    var people = applyMerges(matchAthletes(records), opts.merges), rows = [];
    var notSame = {};
    (opts.notSame || []).forEach(function (pr) { notSame[pairKey(pr[0], pr[1])] = 1; });
    flagSameNames(people, notSame);
    flagNearNames(people, notSame);
    people.forEach(function (p) {
      var g = personGender(p), range = ageRange(p, agcYear);
      p.gender = p.genderFrom || g.gender; p.age = range; p.ageText = ageText(range);
      p.hosts = []; p.records.forEach(function (r) { if (r.event.host && p.hosts.indexOf(r.event.host) < 0) p.hosts.push(r.event.host); });
      p.hosts.sort();
      if (g.conflict && !p.genderFrom) p.flags.push({ code: 'gender', text: 'Results show both men\'s and women\'s competitions.' });
      if (!range) p.flags.push({ code: 'age', text: 'Age unknown: no year of birth and no international stream event.' });
      else if (range.how === 'conflict') p.flags.push({ code: 'age', text: 'Age unclear: the international stream divisions entered don\'t agree.' });
      else if (range.how === 'guess') p.flags.push({ code: 'age', text: 'No year of birth: age ' + ageText(range) + ' in ' + agcYear + ' estimated from the international stream division entered.' });
      ['TRP', 'DMT', 'TUM'].forEach(function (disc) {
        var recs = p.records.filter(function (r) { return r.disc === disc; });
        if (!recs.length) return;
        var met = [], intl = recs.some(function (r) { return r.source && r.source.kind === 'intl'; }), natBlocked = false;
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
          if (intl && div.stream === 'nat') { natBlocked = true; return; }
          met.push({ div: div, elig: eligibility(range, div), record: best.record, cand: best.cand, note: best.note });
        });
        var entry = met.filter(function (m) { return m.elig === 'yes'; })[0] || null;
        var flags = [];
        met.forEach(function (m) {
          if (m.elig === 'maybe' && (!entry || m.div.order < entry.div.order)) flags.push({ code: 'maybe', text: m.div.name + ' standard met: depends on age.' });
        });
        if (natBlocked) flags.push({ code: 'intl-only', text: 'A Levels result meets a national stream standard, but the athlete has competed in the international stream, so national stream doesn\'t apply.' });
        if (entry && entry.note) flags.push({ code: 'gender', text: entry.note + ' (gender not known).' });
        recs.sort(function (a, b) { return (a.event.date || '').localeCompare(b.event.date || '') || a.event.title.localeCompare(b.event.title) || a.comp.title.localeCompare(b.comp.title); });
        var all = p.flags.concat(flags);
        rows.push({
          person: p, disc: disc, entry: entry, met: met, records: recs, flags: all, discFlags: flags,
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

  // Surname, then given name.
  function byName(a, b) {
    return (a.surname || a.name).localeCompare(b.surname || b.name, 'en', { sensitivity: 'base' }) ||
      (a.given || a.name).localeCompare(b.given || b.name, 'en', { sensitivity: 'base' }) || a.key.localeCompare(b.key);
  }
  var DISC_ORDER = ['TRP', 'DMT', 'TUM'];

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

  var API = {
    sporttechUrl: sporttechUrl,
    normClub: normClub, byName: byName, DISC_ORDER: DISC_ORDER, applyMerges: applyMerges, nameKey: nameKey, nearNames: nearNames, oneEdit: oneEdit,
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
