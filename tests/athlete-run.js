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
eq('people', res.people.map(p => p.name), ['Ava Arc', 'Dee Mini', 'Olga Over', 'Sam Senior']);
eq('Ava: one athlete over three events', ava.records.length, 4);
eq('Ava: nation is not a club', [ava.clubs, ava.nations], [['Sky Club'], ['AUS']]);
eq('Dee: KG is Kingborough Gymsports', dee.clubs, ['Kingborough Gymsports']);
eq('Olga: overseas only', [olga.australian, ava.australian], [false, true]);
eq('disciplines', [ava.discs, dee.discs], [['TRP'], ['DMT']]);

// TRP qualification
const aq = A.dashboard(ava, 'TRP', 'Q');
eq('TRP Q tiles', aq.metrics.map(m => m.metric.id), ['total', 'r1', 'vol', 'dd', 'tof', 'hd', 'e']);
eq('TRP Q total: best / 12-month avg / latest', sumv(aq, 'total'), [96000, 90500, 96000]);
eq('TRP Q 1st routine', sumv(aq, 'r1'), [46000, 45500, 46000]);
eq('TRP Q 2nd routine (interrupted one still counts as a score)', sumv(aq, 'vol'), [50000, 45000, 50000]);
eq('TRP Q 2nd routine label', pick(aq, 'vol').label, '2nd routine');
eq('TRP DD: 1st routine DD ignored', pick(aq, 'dd').points.map(p => p.value), [60, 75, 70]);
eq('TRP ToF: complete routines only', pick(aq, 'tof').points.map(p => p.value), [14000, 14500, 14800, 15000, 15200]);
eq('TRP average window: 12 months to the latest result', pick(aq, 'total').summary.from, '2025-11-20');
// HD: harsher from November 2026, so only the overseas event counts
const hd = pick(aq, 'hd');
eq('HD: older results kept for the chart but marked', hd.points.map(p => p.old), [true, true, true, false, false]);
eq('HD: best / avg / latest from Nov 2026 only (latest = better routine of the latest round)', sumv(aq, 'hd'), [880, 875, 880]);
eq('trend arrow: latest vs average', [pick(aq, 'total').trend, pick(aq, 'tof').trend], [1, 1]);

// Finals and both
const af = A.dashboard(ava, 'TRP', 'F');
eq('TRP F tiles', af.metrics.map(m => m.metric.id), ['vol', 'dd', 'tof', 'hd', 'e']);
eq('TRP F label', pick(af, 'vol').label, 'Final routine');
eq('TRP F routine', sumv(af, 'vol'), [49500, 49500, 49500]);
const ab = A.dashboard(ava, 'TRP', 'QF');
eq('TRP Q+F voluntary: 2nd routines and finals together', pick(ab, 'vol').points.map(p => p.value), [49000, 49500, 40000, 50000]);
eq('TRP Q+F label', pick(ab, 'vol').label, 'Voluntary routine');

// Senior: both routines voluntary, no total or 1st routine
const sq = A.dashboard(sam, 'TRP', 'Q');
eq('Senior tiles', sq.metrics.map(m => m.metric.id), ['vol', 'dd', 'tof', 'hd', 'e']);
eq('Senior best routine', pick(sq, 'vol').summary.best.value, 56000);
eq('Senior DD from both routines', pick(sq, 'dd').points.map(p => p.value), [140, 145]);

// DMT
const dq = A.dashboard(dee, 'DMT', 'Q');
eq('DMT Q tiles', dq.metrics.map(m => m.metric.id), ['total', 'dd', 'pass', 'passDd', 'e']);
eq('DMT Q total: DNS round has no total', pick(dq, 'total').points.map(p => p.value), [44500]);
eq('DMT best single pass', pick(dq, 'pass').summary.best.value, 23500);
eq('DMT single pass DD', pick(dq, 'passDd').points.map(p => p.value), [30, 34, 40]);
const df = A.dashboard(dee, 'DMT', 'F');
eq('DMT finals: Final 1 and Final 2 each a round', pick(df, 'total').points.map(p => p.record.stage + ' ' + p.value), ['Final 1 45000', 'Final 2 44000']);
eq('DMT finals label', pick(df, 'total').label, 'Final total');

// Consistency: routines completed out of routines started
const ac = aq.consistency;
eq('consistency: last 12 months 3 of 4, overall 5 of 6', [ac.window.done, ac.window.all, ac.all.done, ac.all.all], [3, 4, 5, 6]);
eq('consistency DMT finals: one pass incomplete', [df.consistency.all.done, df.consistency.all.all], [3, 4]);

// Levels
eq('highest level competed', aq.competed.level.level, 7);
eq('highest international stream division', aq.competed.div.label, 'Youth U15');
eq('ALP not filled in yet', [aq.passed, aq.alpReady], [null, false]);
A.ALP_PASS.TRP[6] = { score: 90000, dd: 55 }; A.ALP_PASS.TRP[7] = { score: 99000, dd: 70 };
const withAlp = A.dashboard(ava, 'TRP', 'Q');
eq('ALP level passed (Level 7 mark not reached)', [withAlp.passed.level, withAlp.passed.record.comp.title], [6, 'Level 6 Girls TRP']);
A.INTL_LEVEL.Y15 = 8; A.ALP_PASS.TRP[8] = { score: 95000, dd: 70 };
const intl = A.dashboard(ava, 'TRP', 'Q');
eq('international stream maps to a level', [intl.competed.level.level, intl.passed.level], [8, 8]);

// Formatting
eq('fmt', [A.fmt('score', 49500), A.fmt('dd', 75), A.fmt('tof', 15200), A.fmt('hd', 870), A.fmt('e', 165)], ['49.500', '7.5', '15.200', '8.70', '16.5']);

console.log(pass + ' athlete tests passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
