/* Athlete dashboard rule tests. Run: node tests/athlete-run.js
   Events: tests/fixtures/athlete-events.json (built by tests/fixtures/make-athlete-fixture.js). */
const A = require('../js/athlete-rules.js');
const models = require('./fixtures/athlete-events.json');
let pass = 0, fail = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : fail++;
  if (!ok) console.log('FAIL ' + name + '\n   got  ' + JSON.stringify(got) + '\n   want ' + JSON.stringify(want));
}

const meta = [{ id: 'e1', host: 'QLD' }, { id: 'e2', host: 'Australia' }, { id: 'e3', host: 'Other' }];
const res = A.analyse(models, { meta: meta });
const who = name => res.people.find(p => p.name === name);
const ava = who('Ava Arc'), dee = who('Dee Mini'), sam = who('Sam Senior'), olga = who('Olga Over');
const pick = (d, id) => d.metrics.find(m => m.metric.id === id);
const sumv = (d, id) => { const m = pick(d, id); return m && m.summary ? [m.summary.best.value, Math.round(m.summary.avg), m.summary.latest.value] : null; };

// Matching across events (clubs written two ways; nation not used as a club)
eq('people', res.people.map(p => p.name), ['Ava Arc', 'Dee Mini', 'Olga Over', 'Sam Senior', 'Tia Tumble']);
eq('Ava: one athlete over three events', ava.records.length, 4);
eq('Ava: nation is not a club', [ava.clubs, ava.nations], [['Sky Club'], ['AUS']]);
eq('Dee: KG is Kingborough Gymsports', dee.clubs, ['Kingborough Gymsports']);
eq('Olga: overseas only', [olga.australian, ava.australian], [false, true]);
eq('disciplines', [ava.discs, dee.discs], [['TRP'], ['DMT']]);

// TRP qualification
const aq = A.dashboard(ava, 'TRP', 'Q');
eq('TRP Q metrics', aq.metrics.map(m => m.metric.id), ['r2', 'r1', 'total', 'dd', 'tof', 'hd', 'e', 'complete', 'skills']);
eq('TRP Q total: complete routines only (interrupted 2026 round left out)', pick(aq, 'total').points.map(p => p.value), [93000, 96000]);
eq('TRP Q total: best / 12-month avg / latest', sumv(aq, 'total'), [96000, 96000, 96000]);
eq('TRP Q 1st routine', sumv(aq, 'r1'), [46000, 45500, 46000]);
const sm = A.summary([{ date: '2021-05-12', value: 67900 }, { date: '2026-03-01', value: 64000 }, { date: '2026-09-01', value: 65000 }]);
eq('tile: best in 12 months, PB kept separately', [sm.recent.value, sm.recent.date, sm.best.value, sm.best.date, sm.n], [65000, '2026-09-01', 67900, '2021-05-12', 2]);
eq('TRP 2nd routine: interrupted routine not counted', pick(aq, 'r2').points.map(p => p.value), [49000, 50000]);
eq('TRP 2nd routine label', pick(aq, 'r2').label, '2nd routine');
eq('TRP DD: 2nd routine only (1st routine and interrupted routine ignored)', pick(aq, 'dd').points.map(p => p.value), [60, 70]);
eq('TRP ToF: complete routines only', pick(aq, 'tof').points.map(p => p.value), [14000, 14500, 14800, 15000, 15200]);
eq('TRP average window: 12 months to the latest result', pick(aq, 'total').summary.from, '2025-11-20');
// HD: harsher from National Clubs 2026 (17 Sep), so only the overseas event counts
const hd = pick(aq, 'hd');
eq('HD: older results kept for the chart but marked', hd.points.map(p => p.old), [true, true, true, false, false]);
eq('HD: best / avg / latest from Sep 2026 only (latest = better routine of the latest round)', sumv(aq, 'hd'), [880, 875, 880]);
eq('trend arrow: latest vs average (one total in 12 months: no arrow)', [pick(aq, 'total').trend, pick(aq, 'tof').trend], [0, 1]);
eq('routine completion per competition', pick(aq, 'complete').points.map(p => p.value), [100, 50, 100]);
eq('skill completion per competition (17 of 20 skills = 85%)', pick(aq, 'skills').points.map(p => p.value), [100, 85, 100]);
eq('completion: both rounds of a competition together', pick(A.dashboard(ava, 'TRP', 'QF'), 'complete').points.map(p => p.records.length), [2, 1, 1]);
eq('fmt pct', A.fmt('pct', 50), '50%');

// Finals and both
const af = A.dashboard(ava, 'TRP', 'F');
eq('TRP F metrics', af.metrics.map(m => m.metric.id), ['fin', 'dd', 'tof', 'hd', 'e', 'complete', 'skills']);
eq('TRP F label', pick(af, 'fin').label, 'Final');
eq('TRP F routine', sumv(af, 'fin'), [49500, 49500, 49500]);
const ab = A.dashboard(ava, 'TRP', 'QF');
eq('TRP Q+F: 1st, 2nd and Final as separate series', ['r1', 'r2', 'fin'].map(id => pick(ab, id).points.map(p => p.value)), [[44000, 45000, 46000], [49000, 50000], [49500]]);
eq('TRP Q+F DD: 2nd routines and finals', pick(ab, 'dd').points.map(p => p.value), [60, 62, 70]);

// Senior: both routines voluntary, no total or 1st routine
const sq = A.dashboard(sam, 'TRP', 'Q');
eq('Senior metrics (no R1 or total)', sq.metrics.map(m => m.metric.id), ['r2', 'dd', 'tof', 'hd', 'e', 'complete', 'skills']);
eq('Senior qualification: the better routine on the R2 line, with its DD', [pick(sq, 'r2').points.map(p => p.value), pick(sq, 'dd').points.map(p => p.value)], [[56000], [145]]);

// DMT
const dq = A.dashboard(dee, 'DMT', 'Q');
eq('DMT Q metrics', dq.metrics.map(m => m.metric.id), ['total', 'dd', 'pass', 'passDd', 'e', 'pen', 'complete', 'skills']);
eq('DMT Q total: DNS round has no total', pick(dq, 'total').points.map(p => p.value), [44500]);
eq('DMT best single pass', pick(dq, 'pass').summary.best.value, 23500);
eq('DMT single pass DD', pick(dq, 'passDd').points.map(p => p.value), [30, 34, 40]);
const df = A.dashboard(dee, 'DMT', 'F');
eq('DMT finals: Final 1 and Final 2 each a round (Final 2 had an incomplete pass)', pick(df, 'total').points.map(p => p.record.stage + ' ' + p.value), ['Final 1 45000']);
eq('DMT finals: complete passes only', pick(df, 'pass').points.map(p => p.value), [22600, 22400, 23000]);
eq('DMT finals label', pick(df, 'total').label, 'Final total');

// Consistency: routines completed out of routines started
const ac = aq.consistency;
eq('consistency: last 12 months 3 of 4, overall 5 of 6', [ac.window.done, ac.window.all, ac.all.done, ac.all.all], [3, 4, 5, 6]);
eq('consistency DMT finals: one pass incomplete', [df.consistency.all.done, df.consistency.all.all], [3, 4]);

// Levels
eq('highest level competed: Youth U15 counts as Level 6A, below Level 7', [aq.competed.level.code, aq.competed.level.label], ['7', 'Level 7']);
eq('highest international stream division', aq.competed.div.label, 'Youth U15');
eq('Senior counts as Level 8, shown as Level 8-10', [A.dashboard(sam, 'TRP', 'Q').competed.level.code, A.dashboard(sam, 'TRP', 'Q').competed.level.label], ['8', 'Level 8-10']);
// Ava (girls' competitions): Level 6 2025 prelim 44.000 + 49.000 = 93.000, R2 DD 6.0 -> meets L6 (56.5 / 6.0)... and above?
//   L6A needs 57.0 / 6.5: DD 6.0 short. Level 7 2026: R2 interrupted 40.000, DD 7.5: vol2 needs 32.0 -> L7 women met.
//   Overseas Youth U15: R2 50.000 - ToF 15.200 = 34.800 ExToF, DD 7.0 -> vol2 L6A (31.0 / 6.5) met, L7 needs 7.2.
const ap = aq.passed;
eq('ALP: interrupted routine can\'t pass (Level 7 round had one): Level 6 from 2025', [ap.badged.code, ap.badged.record.comp.title, ap.badged.hit.format], ['6', 'Level 6 Girls TRP', 'prelim']);
eq('ALP: 6A met overseas (complete routines, 65.800 / 7.0 without ToF), shown as a note', [ap.a.code, ap.a.record.event.title], ['6A', 'World Cup Overseas 2026']);
eq('ALP: gender from the competition name, no check needed', ap.genderCheck, false);
eq('ALP: international marks have time of flight taken off', A.alpRound(ava.records.find(r => r.event.overseas)).values.vol2, [34800, 70]);
eq('ALP: Senior Men best routine without ToF (56.000 - 17.200 = 38.800, DD 14.5): Level 9 and 9A (10 needs 39.0)',
  (() => { const p = A.dashboard(sam, 'TRP', 'Q').passed; return [p.badged.code, p.a && p.a.code, p.genderCheck]; })(), ['9', '9A', false]);
// DMT Dee: L7 2025 44.500 / 6.4 -> women's L7 is 43.0 / 6.0 (gender unknown -> women's) ; 7A needs 44.0 / 6.8: DD short
const dp = A.dashboard(dee, 'DMT', 'Q').passed;
eq('ALP DMT: Level 7 (Girls competition: women\'s mark)', [dp.badged.code, dp.genderCheck], ['7', false]);
eq('ALP DMT: finals not used', A.dashboard(dee, 'DMT', 'F').passed.badged.record.phase, 'Q');
eq('next badged level', A.nextLevel('TRP', '7')[0], '8');
eq('level order', ['10A', '7', '7A', '2', '10'].sort((a, b) => A.levelRank(a) - A.levelRank(b)), ['2', '7', '7A', '10', '10A']);
// Skills for a complete pass: TUM short track (5 skills) vs 8 skill, read from the competition
const tumEv = (els) => ({ Event: { Title: 'T', StartDate: '2026-02-01', UUID: 'tu' }, Competitions: { 1: { ID: 1, Title: 'Level 5 TUM Girls', Discipline: 3, Stages: [1] } },
  Stages: { 1: { ID: 1, Kind: 0, Groups: [1] } }, Groups: { 1: { Performances: [1, 2] } }, Performances: { 1: { Athletes: [1], Frames: [1, 2] }, 2: { Athletes: [2], Frames: [3, 4] } },
  Athletes: { 1: { GivenName: 'A', Surname: 'One' }, 2: { GivenName: 'B', Surname: 'Two' } },
  Frames: { 1: { State: 3, SubState: 0, NElements: els[0], MarkTTT_G: 19000 }, 2: { State: 3, SubState: 0, NElements: els[1], MarkTTT_G: 19000 }, 3: { State: 3, SubState: 0, NElements: els[2], MarkTTT_G: 19000 }, 4: { State: 3, SubState: 0, NElements: els[3], MarkTTT_G: 19000 } } });
eq('TUM short track: 5 skills is complete', A.readEvent(tumEv([5, 5, 5, 3]), {}).records.map(r => r.routines.map(x => x.complete)), [[true, true], [true, false]]);
eq('TUM 8 skill: 5 skills is interrupted', A.readEvent(tumEv([8, 8, 8, 5]), {}).records.map(r => r.routines.map(x => x.complete)), [[true, true], [true, false]]);
eq('TUM skills completed uses the competition\'s pass length (18 of 20)', A.completion(A.readEvent(tumEv([5, 5, 5, 3]), {}).records).skillRate, 90);

// A levels from the competition name, and TUM short track vs 8 skill
const mk = (title, disc, src, frames, gender) => ({ disc, phase: 'Q', source: src, compGender: gender || null, senior: false, single: false, athlete: {}, event: { date: '2026-01-01' }, comp: { title },
  routines: frames.map((f, i) => ({ n: i + 1, mark: f[0], dd: f[1], tof: f[2] || 0, complete: true })) });
eq('TUM short track (Levels round): 40.000 / 4.8 = Level 7', A.roundPasses(mk('L7', 'TUM', { kind: 'level', level: 7 }, [[20000, 24], [20000, 24]])).map(p => p.code).pop(), '7');
eq('TUM 8 skill (international round): 38.500 / 6.0 = Level 7A', A.roundPasses(mk('Y', 'TUM', { kind: 'intl', div: 'Y15' }, [[19250, 30], [19250, 30]])).map(p => p.code).pop(), '7A');
eq('TRP 7A in a Youth round uses the lower prelim', A.roundPasses(mk('Y', 'TRP', { kind: 'intl', div: 'Y15' }, [[42000, 0, 14000], [46500, 79, 15000]]), 'W').map(p => p.code + p.hit.format).pop(), '7Aprelim');
eq('TRP men\'s marks', A.roundPasses(mk('L7', 'TRP', { kind: 'level', level: 7 }, [[26000, 0], [32200, 75]]), 'M').map(p => p.code).pop(), '6A');
eq('gender unknown: women\'s mark, flagged to check', (() => { const p = A.levelPassed([mk('Level 7 TRP', 'TRP', { kind: 'level', level: 7 }, [[26000, 0], [32200, 75]])], 'TRP', null); return [p.badged.code, p.genderCheck]; })(), ['7', true]);
const fxA = { Event: { Title: 'A', StartDate: '2026-02-01' }, Competitions: { 1: { ID: 1, Title: 'Level 7A Women TRP', Discipline: 0, Stages: [1] } }, Stages: { 1: { ID: 1, Kind: 0, Groups: [1] } },
  Groups: { 1: { Performances: [1] } }, Performances: { 1: { Athletes: [1], Frames: [1, 2] } }, Athletes: { 1: { GivenName: 'Al', Surname: 'Pha' } },
  Frames: { 1: { State: 3, SubState: 0, NElements: 10, MarkTTT_G: 30000, DifficultyT_G: 20 }, 2: { State: 3, SubState: 0, NElements: 10, MarkTTT_G: 33000, DifficultyT_G: 80 } } };
const ra = A.readEvent(fxA, {}).records[0];
eq('Level 7A read from the name', [ra.source.label, A.recordLevel(ra).code], ['Level 7A', '7A']);
eq('7A met shows as a note above the badged level', (() => { const p = A.levelPassed([ra], 'TRP', null); return [p.badged.code, p.a.code]; })(), ['7', '7A']);

// Team competitions: each routine on its own (the better one is the voluntary), never a total
const teamEv = { Event: { Title: 'AUS Australian Championships 2024', StartDate: '2024-05-18', UUID: 't' }, Competitions: { 1: { ID: 1, Title: 'International TEAM TRP Male', Discipline: 0, Stages: [1, 2] } },
  Stages: { 1: { ID: 1, Kind: 0, Groups: [1] }, 2: { ID: 2, Kind: 5, Groups: [] } }, Groups: { 1: { Performances: [1] } }, Performances: { 1: { Athletes: [1], Frames: [1, 2] } },
  Athletes: { 1: { GivenName: 'Brock', Surname: 'Batty', Representing: 'Sky Club', DateOfBirth: '2004-01-01' } },
  Frames: { 1: { State: 3, SubState: 0, NElements: 10, MarkTTT_G: 57160, DifficultyT_G: 140 }, 2: { State: 3, SubState: 0, NElements: 10, MarkTTT_G: 58120, DifficultyT_G: 150 } } };
const tr = A.readEvent(teamEv, {}).records[0], tv = A.values(tr);
// Team round copying the individual routines is left out; a team-only result is kept
const dupEv = JSON.parse(JSON.stringify(teamEv));
dupEv.Competitions[2] = { ID: 2, Title: 'Senior TRP Male', Discipline: 0, Stages: [3] };
dupEv.Stages[3] = { ID: 3, Kind: 0, Groups: [3] }; dupEv.Groups[3] = { Performances: [3] }; dupEv.Performances[3] = { Athletes: [1], Frames: [5, 6] };
dupEv.Frames[5] = dupEv.Frames[1]; dupEv.Frames[6] = dupEv.Frames[2];
eq('team copy of the individual routines dropped', A.readEvent(dupEv, {}).records.map(r => r.comp.title), ['Senior TRP Male']);
eq('team qualification: the better routine, no total or 1st routine', [tr.team, tv.r2.map(v => v.value), tv.total, tv.r1, tv.dd.map(v => v.value)], [true, [58120], undefined, undefined, [150]]);
// The same score and DD by chance, but another routine (a different time of flight): kept
const twin = JSON.parse(JSON.stringify(dupEv)); twin.Frames[5] = { ...twin.Frames[1], TimeTMS_G: 17000 }; twin.Frames[6] = { ...twin.Frames[2], TimeTMS_G: 17100 };
eq('team routines that only share a score with the individual ones are kept', A.readEvent(twin, {}).records.length, 2);
// Team final (stage kind 5) is a final: on the F line, kept even when the team qualification is a copy
const tf = JSON.parse(JSON.stringify(dupEv));
tf.Stages[2] = { ID: 2, Kind: 5, Groups: [4] }; tf.Groups[4] = { Performances: [4] }; tf.Performances[4] = { Athletes: [1], Frames: [7] };
tf.Frames[7] = { State: 3, SubState: 0, NElements: 10, MarkTTT_G: 58900, DifficultyT_G: 165 };
const tfr = A.readEvent(tf, {}).records;
eq('team final kept as a final (team qualification copy dropped)', tfr.map(r => r.comp.title + ' / ' + r.stage).sort(), ['International TEAM TRP Male / Team final', 'Senior TRP Male / Qualification']);
eq('team final on the F line', A.values(tfr.find(r => r.stage === 'Team final')).fin.map(v => v.value), [58900]);

// Senior written other ways, and trampoline competitions with no level or age group: never a total
const Q2 = require('../js/qualify-rules.js');
eq('Sen / Elite read as Senior (Open not: can be a mixed category)', ['TRP Sen Women', 'Elite Women TRP', 'Open Men TRP'].map(t => (Q2.competitionSource({ Title: t, Discipline: 0 }).source || {}).div), ['SEN', 'SEN', undefined]);
const unk = JSON.parse(JSON.stringify(teamEv)); unk.Competitions[1].Title = 'Invitational Men TRP';
const ur = A.readEvent(unk, {}).records[0];
eq('unknown TRP competition: Senior format (better routine, no total)', [ur.senior, A.values(ur).total, A.values(ur).r2.map(v => v.value)], [true, undefined, [58120]]);

// Virtual selection activities: "Troy F_VSA3" -> Troy, state not used as a club
const Q = require('../js/qualify-rules.js');
const vsa = Q.readAthlete({ GivenName: 'Troy F_VSA3', Surname: 'Smith', Representing: 'Queensland' }, 1);
eq('VSA: code taken off the given name, state not a club', [vsa.given, vsa.name, vsa.club, vsa.vsa], ['Troy', 'Troy Smith', '', 'F_VSA3']);
eq('VSA: other spellings', ['Troy Q_VSA1', 'Troy  VSA2', 'Troy_VSA', 'Troy_VSA3', 'Troy QF_VSA2', 'Troy VSA 3', 'Troy F_VSA3 ', 'Troy', 'Elvsa', 'Vsanna'].map(g => Q.readAthlete({ GivenName: g, Surname: 'S' }).given),
  ['Troy', 'Troy', 'Troy', 'Troy', 'Troy', 'Troy', 'Troy', 'Troy', 'Elvsa', 'Vsanna']);
eq('VSA: code on the surname', [Q.readAthlete({ GivenName: 'Troy', Surname: 'Smith F_VSA3' }).name, Q.readAthlete({ GivenName: 'Troy', Surname: 'Smith_VSA1' }).club], ['Troy Smith', '']);
const rec = (given, club, yob, date) => ({ athlete: Object.assign(Q.readAthlete({ GivenName: given, Surname: 'Smith', Representing: club }), { yob: yob }), event: { date: date, year: +date.slice(0, 4) } });
let ppl = Q.matchAthletes([rec('Troy Q_VSA3', 'Queensland', null, '2026-06-09'), rec('Troy', 'Sky Club', null, '2026-05-01')]);
eq('VSA results join the athlete (no year of birth: the only Troy Smith)', ppl.map(p => p.name + ' ' + p.records.length + ' ' + p.clubs.join('/')), ['Troy Smith 2 Sky Club']);
ppl = Q.matchAthletes([rec('Troy F_VSA3', 'Queensland', 2010, '2026-06-09'), rec('Troy', 'Sky Club', 2010, '2026-05-01')]);
eq('VSA results join by year of birth', ppl.map(p => p.records.length), [2]);
ppl = Q.matchAthletes([rec('Troy F_VSA3', 'Queensland', null, '2026-06-09'), rec('Troy', 'Sky Club', null, '2026-05-01'), rec('Troy', 'Other Club', null, '2026-05-02')]);
eq('VSA results with two Troy Smiths: kept apart and flagged', [ppl.length, ppl.every(p => p.flags.some(f => f.code === 'same-name'))], [3, true]);
// Possible duplicates flagged on the dashboard
const dup = A.analyse(models.concat([{ Event: { Title: 'Dup', StartDate: '2026-09-01', UUID: 'd' }, Competitions: { 1: { ID: 1, Title: 'Level 7 Girls TRP', Discipline: 0, Stages: [1] } },
  Stages: { 1: { ID: 1, Kind: 0, Groups: [1] } }, Groups: { 1: { Performances: [1] } }, Performances: { 1: { Athletes: [1], Frames: [1] } },
  Athletes: { 1: { GivenName: 'Eva', Surname: 'Arc', Representing: 'Sky Club', DateOfBirth: '2012-01-01' } }, Frames: { 1: { State: 3, SubState: 0, NElements: 10, MarkTTT_G: 30000 } } }]),
  { meta: meta.concat([{ id: 'd', host: 'QLD' }]) });
eq('dashboard flags similar names (Ava / Eva Arc)', dup.people.find(p => p.name === 'Ava Arc').flags.filter(f => f.code === 'near-name').map(f => f.other), ['eva arc|2012']);
eq('not the same: flag gone', A.analyse(models.concat([]), { meta: meta, notSame: [['ava arc|2012', 'eva arc|2012']] }).people.find(p => p.name === 'Ava Arc').flags.length, 0);

// DMT / TUM before 2022 (one counting E score then) not used; TRP kept
const old = JSON.parse(JSON.stringify(models[0])); old.Event.StartDate = '2021-05-12T08:00:00+10:00'; old.Event.UUID = 'old';
const withOld = A.analyse(models.concat([old]), { meta: meta.concat([{ id: 'old', host: 'QLD' }]) });
eq('DMT results before 2022 left out', withOld.people.find(p => p.name === 'Dee Mini').records.length, dee.records.length);
const early22 = JSON.parse(JSON.stringify(models[0])); early22.Event.StartDate = '2022-04-02T08:00:00+10:00'; early22.Event.UUID = 'e22';
const agc22 = JSON.parse(JSON.stringify(models[0])); agc22.Event.StartDate = '2022-05-12T08:00:00+10:00'; agc22.Event.UUID = 'agc22';
const w22 = A.analyse(models.concat([early22, agc22]), { meta: meta.concat([{ id: 'e22', host: 'ACT' }, { id: 'agc22', host: 'Australia' }]) });
eq('DMT: April 2022 left out, AGC May 2022 counted', w22.people.find(p => p.name === 'Dee Mini').records.filter(r => /^2022/.test(r.event.date)).map(r => r.event.date).filter((d, i, a) => a.indexOf(d) === i), ['2022-05-12']);
eq('TRP results before 2022 kept', withOld.people.find(p => p.name === 'Ava Arc').records.length, ava.records.length + 2);

eq('WGYM-sanctioned events marked', ['FIG Trampoline World Cup Baku 2026', '2025 Trampoline World Championships', 'World Age Group Competitions 2025', 'The World Games Chengdu 2025', '2026 Oceania Championships', 'AUS National Clubs 2026', 'QLD State Championships', 'Gold Coast Cup'].map(t => A.WORLD_EVENT.test(t)), [true, true, true, true, true, false, false, false]);
eq('overseas events not marked WGYM by host alone (NZ Open)', A.analyse([Object.assign(JSON.parse(JSON.stringify(models[0])), { Event: Object.assign({}, models[0].Event, { Title: 'NZ Open', UUID: 'nz' }) })], { meta: [{ id: 'nz', host: 'Other' }] }).people.map(p => p.records.length > 0 && p.records.every(r => r.event.overseas && !r.event.world)).every(Boolean), true);
eq('world flag on records', ava.records.filter(r => r.event.world).map(r => r.event.title), ['World Cup Overseas 2026']);
// HD at WGYM events: new rules only from 1 Nov 2026, so a World Cup between National Clubs and then is shown, not counted
const wcOct = JSON.parse(JSON.stringify(models[2])); wcOct.Event.StartDate = '2026-10-20T08:00:00+01:00';
const avaOct = A.analyse(models.slice(0, 2).concat([wcOct]), { meta: meta }).people.find(p => p.name === 'Ava Arc');
const hdOct = pick(A.dashboard(avaOct, 'TRP', 'QF'), 'hd');
eq('HD: World Cup before 1 Nov 2026 not counted', [hdOct.points.filter(p => p.record.event.world).length > 0, hdOct.points.every(p => p.old), hdOct.summary], [true, true, null]);
eq('HD: World Cup from 1 Nov 2026 counted', pick(A.dashboard(ava, 'TRP', 'QF'), 'hd').points.filter(p => p.record.event.world).map(p => p.old), [false, false]);
eq('HD: non-WGYM rules date unchanged', A.HD_RULE_FROM, '2026-09-17');

// The club shown with the name skips state teams
eq('state teams', ['QLD', 'Team NSW', 'Queensland State Team', 'Gymnastics Victoria', 'W.A.', 'Australia', 'Sunshine Coast Trampoline', 'Victorian Gymnastics Academy'].map(A.isStateTeam), [true, true, true, true, true, true, false, false]);
{
  const ev = (date, club) => ({ Event: { Title: 'Ev ' + date, StartDate: date + 'T00:00:00Z', UUID: date }, Competitions: { 1: { ID: 1, Title: 'Level 7 Women TRP', Discipline: 0, Stages: [1] } },
    Stages: { 1: { ID: 1, Kind: 0, Groups: [1] } }, Groups: { 1: { Performances: [1] } }, Performances: { 1: { Athletes: [1], Frames: [1] } },
    Frames: { 1: { State: 3, SubState: 0, NElements: 10, MarkTTT_G: 40000, DifficultyT_G: 20, TimeTMS_G: 14000, ETotalT_G: 160 } },
    Athletes: { 1: { GivenName: 'Clara', Surname: 'Clubtest', Representing: club, Sex: 'female', DateOfBirth: '2010-01-01T00:00:00Z' } } });
  const r = A.analyse([ev('2025-03-01', 'Old Club'), ev('2025-08-01', 'New Club'), ev('2025-10-01', 'QLD')], { meta: [{ host: 'QLD' }, { host: 'QLD' }, { host: 'QLD' }] });
  const c = r.people.find(p => p.name === 'Clara Clubtest');
  eq('club shown: latest, not the state team', c && c.club, 'New Club');
}

eq('visiting nations', ['NZ', 'N.Z.', 'SA', 'WA'].map(A.isOtherNation), [true, true, false, false]);
eq('visiting nations: codes and names', ['NZL', 'New Zealand', 'Team Japan', 'GBR', 'QLD', 'AUS', 'Sunshine Coast Trampoline', 'SCT', 'Victoria'].map(A.isOtherNation), [true, true, true, true, false, false, false, false, false]);

// Results books (data/events, converted from the WGYM PDFs by tools/results-books/convert.py)
{
  const fs = require('fs'), path = require('path'), dir = path.join(__dirname, '..', 'data', 'events');
  const idx = JSON.parse(fs.readFileSync(path.join(dir, 'index.json'), 'utf8'));
  const bm = idx.map(e => JSON.parse(fs.readFileSync(path.join(dir, e.id + '.json'), 'utf8')));
  const br = A.analyse(bm, { meta: idx.map(e => ({ id: e.id, host: 'Other' })) });
  const who = n => br.people.find(p => p.name === n);
  const marks = (p, t, ev) => p.records.filter(r => r.comp.title === t && (!ev || ev.test(r.event.title))).map(r => r.routines.map(x => x.mark));
  eq('book: Worlds Q and Q2 routines (Batty)', marks(who('Brock Batty'), 'Senior Men TRP', /World Championships 2025/), [[60200, 61720, 59650]]);
  const skills = (n, ev) => who(n).records.filter(r => ev.test(r.event.title)).map(r => r.routines.map(x => x.elements));
  eq('book: Arosa skills counted from the deductions (Batty Q 7, 10, Q2 10)', skills('Brock Batty', /Arosa/)[0], [7, 10, 10]);
  eq('book: GymResult skills from # (Batty Riccione Q 9, 10, Q2 10)', skills('Brock Batty', /Riccione 2026/)[0], [9, 10, 10]);
  eq('book: GymResult neutral athlete keeps her year of birth (Lebedeva)', who('Iana Lebedeva').yob, 2001);
  eq('book: year of birth from the entry list', [who('Brock Batty').yob, who('Katerina Goranova').yob], [2007, 2014]);
  eq('book: nation, not club', who('Brock Batty').nations, ['AUS']);
  eq('book: short routine estimated incomplete', who('Nicolas Diaz Ballas').records.filter(r => r.disc === 'TRP' && /World Championships 2025/.test(r.event.title))[0].routines.map(x => x.complete), [true, false]);
  eq('book: DMT team final kept as F', who('Nicolas Diaz Ballas').records.filter(r => r.team).map(r => [r.phase, r.routines[0].mark]), [['F', 28600]]);
  eq('book: WAGC age group read as Youth U13', who('Katerina Goranova').records[0].source.div, 'Y13');
  eq('book: WAGC finals (Izvekava 50.880)', who('Emiliya Izvekava').records.filter(r => r.phase === 'F').map(r => r.routines[0].mark), [50880]);
  eq('book: Junior Worlds read as Junior U17, two-line surname joined', [who('Xoey Butterworth Pascoe').records.find(r => /Junior World Championships 2025/.test(r.event.title)).source.div, who('Xoey Butterworth Pascoe').yob], ['JU17', 2009]);
  const kach = who('Alexsa Kachan').records.filter(r => /Junior World Championships Nanjing 2026/.test(r.event.title));
  eq('book: Junior Worlds 2026 (Kachan): divisions, double mini and tumbling rounds', [kach.map(r => r.source.div).filter((d, i, a) => a.indexOf(d) === i), kach.map(r => r.disc + ' ' + r.phase).sort()], [['JU17'], ['DMT F', 'DMT F', 'DMT Q', 'TUM F', 'TUM F', 'TUM Q']]);
  eq('book: WAGC 2026 double mini Q (Scott)', who('Jack Scott').records.some(r => /World Age Group Competitions Nanjing 2026/.test(r.event.title) && r.disc === 'DMT' && r.phase === 'Q'), true);
  eq('book: Worlds flagged as a world event', who('Brock Batty').records.find(r => /World Championships 2025/.test(r.event.title)).event.world, true);
}

// Formatting
eq('fmt', [A.fmt('score', 49500), A.fmt('dd', 75), A.fmt('tof', 15200), A.fmt('hd', 870), A.fmt('e', 165)], ['49.500', '7.5', '15.200', '8.70', '16.5']);


// Skill by skill (Sporttech Deducts_G: skills, landing [10], A column [11])
eq('skill deductions read per skill', A.skillDeducts({ NElements: 3, Deducts_G: { 0: 3, 1: 4, 2: 2, 10: 1, 11: 0 } }, 10), { e: [3, 4, 2], land: 1 });
eq('skill deductions: list form (proxy copy)', A.skillDeducts({ NElements: 2, Deducts_G: [5, 4, 0, 0, 0, 0, 0, 0, 0, 0, 0, 3] }, 2), { e: [5, 4], land: 3 });
eq('skill deductions: whole deduction in the A column is ignored', A.skillDeducts({ NElements: 10, Deducts_G: { 11: 30 } }, 10), null);
eq('skill deductions: none entered', [A.skillDeducts({ NElements: 10 }, 10), A.skillDeducts({ NElements: 10, Deducts_G: {} }, 10)], [null, null]);
const avaT = ava.records.filter(r => r.disc === 'TRP');
const p2 = A.skillProfile(avaT, ['r2']);
eq('skill profile R2: complete routines judged skill by skill (interrupted and A-column ones left out)', [p2.routines, p2.need], [2, 10]);
eq('skill profile R2: average deduction per skill from complete routines', p2.e.map(s => s.avg), [3, 3, 4, 3.5, 4, 4, 4, 4, 4.5, 2.5]);
eq('skill profile R2: n, range', [p2.e[8].n, p2.e[8].min, p2.e[8].max], [2, 4, 5]);
eq('skill profile R2: landing', [p2.land.avg, p2.land.n], [1, 2]);
eq('skill profile R1: A-column routine left out', A.skillProfile(avaT, ['r1']).routines, 2);
eq('skill tracks: trampoline has none', A.skillTracks(avaT), []);
eq('skill profile F', A.skillProfile(avaT, ['f']).e.map(s => s.avg), [3, 4, 4, 4, 4, 4, 4, 4, 4, 3]);
eq('skill profile: R1 + R2 + F together', A.skillProfile(avaT, ['r1', 'r2', 'f']).routines, 5);
eq('skill profile: nothing judged skill by skill', A.skillProfile(sam.records, ['r1', 'r2', 'f']), null);
// Double mini / tumbling: CJP penalty (landing accuracy), lower is better
const dsp = A.skillProfile(dee.records, ['r1', 'r2']);
eq('DMT skill profile: two skills, landing, CJP penalty', [dsp.need, dsp.e.map(s => s.avg), dsp.land.avg, dsp.pen.avg, dsp.pen.n], [2, [6.5, 5.5], 3, 2, 2]);
const dpen = pick(A.dashboard(dee, 'DMT', 'Q'), 'pen');
eq('DMT CJP penalty: a point per pass that has one', dpen.points.map(p => p.value), [3, 1]);
eq('DMT CJP penalty: best is the lowest', [dpen.summary.best.value, dpen.metric.lower], [1, true]);
eq('lower-is-better trend: latest below average is up (better)', A.trend('pen', { n: 2, latest: { value: 1 }, avg: 2 }, true), 1);


// Tumbling: short track (5 skills) entered as 8 elements with three lead-ins, or as 5 elements, vs 8 skill passes
function tumEvent(uuid, title, passes) {
  const M = { Event: { Title: title, StartDate: '2026-08-01T00:00:00Z', UUID: uuid }, Competitions: { 1: { ID: 1, Title: title.split(' @ ')[0], Discipline: 3, Stages: [1] } },
    Stages: { 1: { ID: 1, Kind: 0, Groups: [1] } }, Groups: { 1: { Performances: [] } }, Performances: {}, Frames: {}, Athletes: {} };
  passes.forEach(([given, list], i) => {
    const a = i + 1; M.Athletes[a] = { GivenName: given, Surname: 'Tumble', Representing: 'Roll Club', DateOfBirth: '2012-01-01T00:00:00Z' };
    M.Performances[a] = { Athletes: [a], Frames: [] }; M.Groups[1].Performances.push(a);
    list.forEach((d, k) => { const f = a * 10 + k; M.Frames[f] = { State: 3, SubState: 0, NElements: d.length - 1, MarkTTT_G: 30000, DifficultyT_G: 20, ETotalT_G: 180,
      Deducts_G: Object.fromEntries(d.slice(0, -1).map((v, j) => [String(j), v]).concat([['10', d[d.length - 1]]])) }; M.Performances[a].Frames.push(f); });
  });
  return M;
}
const tum = A.analyse([
  tumEvent('t1000000-0000-4000-8000-000000000001', 'Level 4 TUM Girls @ Short', [['Tia', [[0, 0, 0, 3, 4, 4, 5, 6, 2], [0, 0, 0, 4, 4, 5, 5, 6, 3]]], ['Uma', [[0, 0, 0, 2, 3, 3, 4, 5, 1], [1, 0, 0, 3, 3, 4, 4, 4, 2]]]]),
  tumEvent('t1000000-0000-4000-8000-000000000002', 'Junior U17 TUM Women @ Eight', [['Tia', [[2, 3, 3, 4, 4, 4, 5, 7, 3], [3, 3, 4, 4, 4, 5, 5, 6, 2]]]]),
  tumEvent('t1000000-0000-4000-8000-000000000003', 'Level 3 TUM Girls @ Five', [['Tia', [[3, 3, 4, 4, 5, 1]]]])
], { meta: [{ id: 'a', host: 'QLD' }, { id: 'b', host: 'QLD' }, { id: 'c', host: 'QLD' }] });
const tia = tum.people.find(p => p.name === 'Tia Tumble');
eq('TUM tracks: 5 skill (lead-ins, and 5 elements) and 8 skill', A.skillTracks(tia.records), [5, 8]);
eq('TUM short track: lead-ins dropped, skill 1 is the first real skill', A.skillProfile(tia.records, ['r1', 'r2'], 5).e.map(x => Math.round(x.avg * 100) / 100), [3.33, 3.67, 4.33, 4.67, 5.67]);
eq('TUM short track: passes entered as 8 and as 5 together', A.skillProfile(tia.records, ['r1', 'r2'], 5).routines, 3);
eq('TUM 8 skill', A.skillProfile(tia.records, ['r1', 'r2'], 8).e.map(x => x.avg), [2.5, 3, 3.5, 4, 4, 4.5, 5, 6.5]);
eq('TUM short track: completion still counts the 8 entered elements', tia.records[0].routines.map(x => x.complete), [true, true]);

/* ---------- World Cups with no age group in the competition's name, and events listed twice ---------- */
{
  const cup = (title, comp, age) => { const m = JSON.parse(JSON.stringify(teamEv)); m.Event = { Title: title, StartDate: '2026-10-17T00:00:00Z' }; Object.assign(m.Competitions[1], { Title: comp, AgeGroup: age }); return m; };
  const src = (title, comp, age, host) => { const r = A.readEvent(cup(title, comp, age), { id: 'x', host: host === undefined ? 'Other' : host }).records[0]; return r.source && r.source.div; };
  eq('World Cup: Sporttech\'s own age group is read', ['Men', 'MALE', 'Individual Women'].map(c => src('FIG Trampoline World Cup Cottbus 2026', c, 'SEN')), ['SEN', 'SEN', 'SEN']);
  eq('World Cup with no age group anywhere is Senior', ['IND Women', 'Man', 'Individual Men'].map(c => src('FIG World Cup DTO Alkmaar 2024', c, '')), ['SEN', 'SEN', 'SEN']);
  eq('the name on the Events page counts too', A.readEvent(cup('53rd Nissen Cup', 'Individual Men', ''), { host: 'Other', name: 'FIG World Cup - 53rd Nissen Cup' }).records[0].source.div, 'SEN');
  eq('not Senior: juniors, age groups, other overseas events', [src('FIG World Cup X', 'Men', 'JUN'), src('3rd Junior World Championships', 'Men', ''), src('32nd World Age Group Competitions', 'Men', ''),
    src('19th Loule Cup', 'Extra Competition', ''), src('FIG World Cup X', 'Junior Friendly Men', '')].map(x => x || null), [null, null, null, null, null]);
  eq('an Australian event is never guessed', [src('World Cup Trial QLD', 'Men', 'SEN', 'QLD'), src('AUS Australian Championships 2026', 'Men', 'SEN', 'Australia')].map(x => x || null), [null, null]);
  eq('a level or age group in the name still wins', src('FIG World Cup X', 'Junior U17 Men', 'SEN'), 'JU17');

  const bk = { id: 'b', book: true, fig: '18300', name: 'FIG Trampoline World Cup Arosa 2026 (53rd Nissen Cup)', begin: '2026-06-25' }, st = { id: 's', name: 'FIG TRA World Cup - 53rd Nissen Cup - ID 18300', begin: '2026-06-26' };
  const other = [{ id: 'c', name: 'WGYM Trampoline World Cup - COIMBRA 2026', begin: '2026-07-04' }, { id: 'n', name: 'AUS National Clubs 2026', begin: '2026-06-26' }];
  eq('listed twice: the results book is kept, other events stay', A.copies([bk, st].concat(other)), ['s']);
  eq('no results book in the list: nothing left out', A.copies([st].concat(other)), []);
  eq('matched by the WGYM number when the name has no World Cup in it', A.copies([{ id: 'b', book: true, fig: '18495', name: '53rd Nissen Cup 2026 Junior Competition, Arosa', begin: '2026-06-25' }, { id: 's', name: '53rd Nissen Cup Junior Competition - ID 18495', begin: '2026-06-25' }]), ['s']);
  eq('different numbers on the same days are different events', A.copies([bk, { id: 's', name: 'FIG World Cup X - ID 18301', begin: '2026-06-25' }]), []);
  eq('without a number: the same kind of event within 3 days', [['2026-02-25', 'World Cup Baku'], ['2026-03-05', 'World Cup Baku'], ['2026-02-25', 'Baku Open']].map(x => A.copies([{ id: 'b', book: true, name: 'FIG World Cup Baku 2026', begin: '2026-02-23' }, { id: 's', begin: x[0], name: x[1] }]).length), [1, 0, 0]);
  const wa = [{ id: 'w', book: true, name: '32nd World Age Group Competitions Nanjing 2026', begin: '2026-11-12' }, { id: 'j', book: true, name: '3rd Junior World Championships Nanjing 2026', begin: '2026-11-12' },
    { id: 's', name: '3rd Junior World Championships and 32nd World Age Group Competitions', begin: '2026-11-12' }];
  eq('one Sporttech event, two results books: left out once', A.copies(wa), ['s']);
  const full = cup('X', 'Men', 'SEN'), empty = { Event: {}, Competitions: {}, Stages: {}, Groups: {}, Performances: {}, Frames: {}, Athletes: {} };
  eq('with the results: Sporttech\'s copy is kept when it has every routine, never an empty one', [A.copies([bk, st], { b: full, s: full }), A.copies([bk, st], { b: full, s: empty }), A.copies([bk, st], { b: full })], [['b'], ['s'], ['s']]);
}

console.log(pass + ' athlete tests passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
