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
eq('plain DD', dd('1.3'), 13); eq('rubbish', dd('banana'), null); eq('blank', dd(''), null); eq('tuck jump (TRA 17.1.2)', dd('o'), 1);

// Time of flight
eq('tof', ['1.78', '1,785', '1.8 s', ''].map(L.readTof), [1780, 1785, 1800, null]);
eq('tof slips', ['17.8', '178', '0.1', 'x'].map(L.readTof), [null, null, null, null]);
eq('list', L.splitList('1.78 1.80,1.75\n1.7'), ['1.78', '1.80', '1.75', '1.7']);
eq('tof text', [L.fmtTof(1780), L.fmtTof(1785)], ['1.78', '1.785']);

// A full routine
const codes = ['801<', '811<', '803<', '800<', '801o', '811o', '40/', '41/', '42/', '43/'];
const R = { skillsPerformed: 10, skillDeductions: [.2, .1, .2, .1, .3, .2, .1, .2, .2, .3], landingDeduction: .2,
  skillTimestamps: [2, 4, 6, 8, 10, 12, 14, 16, 18, 20], landingTimestamp: 22, skillDDs: codes,
  skillHD: ['r1c2', 'r1c1', 'r1c2', 'r1c2', 'r0c1', 'r1c2', 'r1c2', 'r1c3', 'r1c2', 'r0c0'], skillToF: new Array(10).fill('1.7') };
eq('before the start', [L.at(R, 1).n, L.at(R, 1).e, L.at(R, 1).total], [0, 0, 0]);
eq('after skill 4: E 2 x (4 - 0.6)', L.at(R, 8.1).e, 6800);
eq('after skill 4: HD, ToF', [L.at(R, 8.1).h, L.at(R, 8.1).tof], [3900, 6800]);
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
const G = Object.assign({}, R, { skillToF: R.skillToF.slice(0, 9) });
eq('gap hides ToF and total', L.cells(L.at(G, 5)).map(c => c.id), ['e', 'h', 'dd']);
eq('deductions only', L.cells(L.at({ skillsPerformed: 10, skillDeductions: R.skillDeductions, skillTimestamps: R.skillTimestamps, landingDeduction: 0, landingTimestamp: 22 }, 5)).map(c => c.id), ['e']);
eq('trampoline only', ['TRP', 'HD', 'DMT', 'TUM'].map(L.available), [true, false, false, false]);

console.log((n - bad) + '/' + n + ' live score tests passed');
process.exit(bad ? 1 : 0);
