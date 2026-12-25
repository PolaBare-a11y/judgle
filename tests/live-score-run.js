/* Live score sums (js/live-score-rules.js). Run: node tests/live-score-run.js */
'use strict';
const L = require('../js/live-score-rules.js');
let bad = 0, n = 0;
function eq(name, got, want) { n++; if (JSON.stringify(got) !== JSON.stringify(want)) { bad++; console.log('FAIL', name, 'got', JSON.stringify(got), 'want', JSON.stringify(want)); } }
const dd = s => { const r = L.readDD(s); return r && r.v; };

// DD codes, dashes, his short triples, plain numbers
eq('40o', dd('40o'), 5); eq('41/', dd('41/'), 6); eq('42/', dd('42/'), 7); eq('801<', dd('801<'), 13);
eq('8-1< is 801<', L.readDD('8-1<'), L.readDD('801<')); eq('001< is 12001<', L.readDD('001<'), L.readDD('12001<'));
eq('--1< is 12001<', L.readDD('--1<'), L.readDD('12001<')); eq('001< reads as a triple', dd('001<') > 15, true);
eq('01< is 801<, 1/ is 41/', [L.readDD('01<'), L.readDD('1/')], [L.readDD('801<'), L.readDD('41/')]);
eq('a real short code stays as typed', [dd('30/') < 8, dd('01'), dd('10/') < 5], [true, 1, true]);
const DD = require('../js/dd-rules.js'), short = c => c.replace(/^(12(?=\d{3})|8(?=\d\d)|4(?=\d\D))/, '');
['831<', '821<', '813<', '811o', '822/', '823/', '833/', '12101o', '12201<', '12103o', '12000<'].forEach(c => eq(short(c) + ' is ' + c, L.readDD(short(c)), L.readDD(c)));
eq('31<, 11o and 22/ are doubles', [dd('31<'), dd('11o'), dd('22/')], [17, 13, 17]);
eq('singles and 1 1/4 stay as typed', [L.readDD('44/').key.split('|')[0], L.readDD('41/').key.split('|')[0], L.readDD('51<').key.split('|')[0]], ['4', '4', '5']);
// every double and triple in the real senior routines, written short (44/ aside: that is also a single)
const real = {}; DD.REAL_TRA.forEach((x, i) => DD.realRoutine(i).forEach(el => { if (el.q > 4) real[DD.code('TRA', el)] = 1; }));
eq('real routines written short', Object.keys(real).filter(c => { const a = L.readDD(short(c)), b = L.readDD(c); return !a || a.v !== b.v || a.key !== b.key; }), ['844/']);
eq('plain DD', dd('1.3'), 13); eq('rubbish', dd('banana'), null); eq('blank', dd(''), null); eq('tuck jump (TRA 17.1.2)', dd('o'), 1);

eq('list', L.splitList('801< 811<,40/\n41/'), ['801<', '811<', '40/', '41/']);

// A full routine
const codes = ['801<', '811<', '803<', '800<', '801o', '811o', '40/', '41/', '42/', '43/'];
const R = { skillsPerformed: 10, skillDeductions: [.2, .1, .2, .1, .3, .2, .1, .2, .2, .3], landingDeduction: .2,
  skillTimestamps: [2, 4, 6, 8, 10, 12, 14, 16, 18, 20], landingTimestamp: 22, skillDDs: codes,
  skillHD: ['r1c2', 'r1c1', 'r1c2', 'r1c2', 'r0c1', 'r1c2', 'r1c2', 'r1c3', 'r1c2', 'r0c0'] };
eq('before the start', [L.at(R, 1).n, L.at(R, 1).e, L.at(R, 1).total], [0, 0, 0]);
eq('after skill 4: E 2 x (4 - 0.6)', L.at(R, 8.1).e, 6800);
eq('after skill 4: HD', L.at(R, 8.1).h, 3900);
eq('after skill 10, not landed', [L.at(R, 21).e, L.at(R, 21).landed], [16200, false]);
eq('landed: E 2 x (10 - 2.1)', [L.at(R, 22).e, L.at(R, 22).landed], [15800, true]);
eq('final HD', L.at(R, 30, true).h, 9000);
const f = L.at(R, 30, true); eq('total adds up', f.total, f.e + f.h + f.tof + f.dd);
eq('DD adds up', f.dd, codes.reduce((a, c) => a + dd(c) * 100, 0));
eq('new number flash', [L.at(R, 8.1).fresh, L.at(R, 9).fresh, f.fresh], [true, false, false]);
eq('cells', L.cells(f).map(c => c.id), ['e', 'h', 'tof', 'dd', 'total']);

// Stops after 7: seven skills, no landing, and nothing drops
const S = Object.assign({}, R, { skillsPerformed: 7, landingTimestamp: 0 }), s = L.at(S, 30, true);
eq('early end', [s.n, s.landed, s.e], [7, false, 11600]); eq('early end same as live', s.e, L.at(S, 14.1).e);

// A repeated skill's DD is not counted; its other marks are
const P = Object.assign({}, R, { skillDDs: codes.slice(0, 9).concat('8-1<') });
eq('repeat', L.at(P, 30, true).dd, f.dd - dd('43/') * 100);

// Gaps: that part and the total stay off from the first skill
const G = Object.assign({}, R, { skillHD: R.skillHD.slice(0, 9) });
eq('gap hides HD and total', L.cells(L.at(G, 5)).map(c => c.id), ['e', 'tof', 'dd']);
eq('deductions only', L.cells(L.at({ skillsPerformed: 10, skillDeductions: R.skillDeductions, skillTimestamps: R.skillTimestamps, landingDeduction: 0, landingTimestamp: 22 }, 5)).map(c => c.id), ['e', 'tof']);

// Made-up time of flight: the same every time for a routine, different for another, believable, and adds up
const T = L.demoTof(R), sum = a => a.reduce((x, y) => x + y, 0);
eq('ToF steady', L.demoTof(Object.assign({}, R)), T); eq('ToF adds up', f.tof, sum(T));
eq('ToF differs for another routine', JSON.stringify(L.demoTof(Object.assign({}, R, { skillTimestamps: R.skillTimestamps.map(t => t + .01) }))) !== JSON.stringify(T), true);
eq('ToF varies by skill', new Set(T).size > 4, true);
let lo = 9e9, hi = 0; for (let k = 0; k < 2000; k++) { const x = sum(L.demoTof(Object.assign({}, R, { skillTimestamps: R.skillTimestamps.map(t => t + k / 100) }))); lo = Math.min(lo, x); hi = Math.max(hi, x); }
eq('ToF total for this DD (10.7) stays near 14.6 s', [lo > 13800, hi < 15400], [true, true]);
eq('harder routine, longer flight', sum(L.demoTof(Object.assign({}, R, { skillDDs: new Array(10).fill('12001<') }))) > sum(T), true);

eq('trampoline only', ['TRP', 'HD', 'DMT', 'TUM'].map(L.available), [true, false, false, false]);

console.log((n - bad) + '/' + n + ' live score tests passed');
process.exit(bad ? 1 : 0);
