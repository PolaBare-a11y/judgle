/* Landings Trainer, learning from misses. Run: node tests/landings-run.js */
'use strict';
const fs = require('fs'), path = require('path');
const R = require('../js/landings-rules.js'), L = R.LIMITS;
let pass = 0, fail = 0;
const eq = (name, got, want) => { const g = JSON.stringify(got), w = JSON.stringify(want); if (g === w) pass++; else { fail++; console.log('FAIL ' + name + '\n  got  ' + g + '\n  want ' + w); } };
const pair = (you, panel) => ({ you, panel });
// A history of n landings: make(i) gives the parts of landing i
const log = (d, n, make, h) => { h = h || R.empty(); for (let i = 0; i < n; i++) R.addLanding(h, d, R.marks(make(i))); return h; };
const mat = (zone, change, stab) => ({ zone: pair(zone[0], zone[1]), change: pair(change[0], change[1]), stability: pair(stab[0], stab[1]) });
const trp = (ob, stab) => ({ outbounce: pair(ob[0], ob[1]), stability: pair(stab[0], stab[1]) });
const A = ['A', 'A'], no = [0, 0], ok2 = [0.2, 0.2], missed = [0, 0.2], added = [0.2, 0];

// Marks
eq('each part is marked against the panel', R.marks(mat(['B', 'A'], missed, [0.3, 0.2])), [{ k: 'zone:A', ok: 0 }, { k: 'change:yes', ok: 0, d: -1 }, { k: 'stab:0.2', ok: 0, d: 1 }]);
eq('only the parts that were scored', R.marks({ stability: pair(1, 1) }), [{ k: 'stab:1.0', ok: 1 }]);

// The line
eq('the owner\'s example', R.line(log('DMT', 20, i => mat(A, i % 2 ? missed : no, [i % 4 ? 0.1 : 0.3, 0.1])), 'DMT'), 'Zones are good. You often miss the +0.2.');
eq('nothing before 10 landings', R.line(log('DMT', 9, () => mat(A, missed, no)), 'DMT'), '');
eq('a weak part with no strong one', R.line(log('DMT', 20, i => mat([i % 5 ? 'A' : 'B', 'A'], i % 5 === 1 ? missed : no, [i % 5 === 2 ? 0.1 : 0.2, 0.2])), 'DMT'), 'You often miss the +0.2.');
eq('no line when nothing stands out (a few of each wrong)', R.line(log('DMT', 20, i => mat([i % 5 ? 'A' : 'B', 'A'], i % 2 ? (i % 10 === 1 ? missed : ok2) : (i % 10 === 2 ? added : no), [i % 5 === 2 ? 0.1 : 0.2, 0.2])), 'DMT'), '');
eq('two misses is not "often"', R.line(log('DMT', 12, i => mat(A, i < 2 ? missed : no, [i % 5 ? 0.1 : 0.2, 0.1])), 'DMT'), 'Zones are good.');
eq('adding the +0.2', R.line(log('DMT', 12, i => mat(A, i % 2 ? added : no, no)), 'DMT'), 'Zones and stability are good. You often add the +0.2 when it isn\'t needed.');
eq('wrong zones', R.line(log('TUM', 12, i => mat([i % 2 ? 'LZ' : 'LA', 'LZ'], no, no)), 'TUM'), 'Stability is good. You often pick the wrong zone.');
eq('stability too low', R.line(log('DMT', 12, i => mat(A, no, [i % 2 ? 0.1 : 0.3, 0.3])), 'DMT'), 'Zones are good. You often go too low on stability.');
eq('stability too high, trampoline', R.line(log('TRP', 12, i => trp([0.1, 0.1], [i % 2 ? 0.3 : 0.2, 0.2])), 'TRP'), 'Outbounces are good. You often go too high on stability.');
eq('stability wrong both ways', R.line(log('DMT', 12, i => mat(A, no, [[0.1, 0.2, 0.3][i % 3], 0.2])), 'DMT'), 'Zones are good. You often get stability wrong.');
eq('outbounce missed / taken for a clean one', [R.line(log('TRP', 12, i => trp([i % 2 ? 0 : 0.1, 0.1], [i % 5 ? 0 : 0.1, 0])), 'TRP'), R.line(log('TRP', 12, i => trp([i % 2 ? 0.1 : 0, 0], [i % 5 ? 0 : 0.1, 0])), 'TRP')],
  ['You often miss the 0.1 for the outbounce.', 'You often take 0.1 for a clean outbounce.']);
eq('each discipline has its own line', R.line(log('DMT', 20, () => mat(A, missed, no)), 'TUM'), '');
eq('old mistakes drop off after 30 landings', R.line(log('DMT', 30, () => mat(A, ok2, no), log('DMT', 30, () => mat(A, missed, no))), 'DMT'), 'Zones and stability are good.');
eq('a miss put right (three in a row) leaves the line', R.line(log('DMT', 3, () => mat(A, ok2, no), log('DMT', 12, () => mat(A, missed, no))), 'DMT'), 'Zones and stability are good.');
eq('two right is not enough', R.line(log('DMT', 2, () => mat(A, ok2, no), log('DMT', 12, () => mat(A, missed, no))), 'DMT'), 'Zones and stability are good. You often miss the +0.2.');

// Misses: on after one wrong answer, off after three right in a row
let h = log('DMT', 1, () => mat(A, missed, no));
eq('one wrong answer is a miss', R.misses(h, 'DMT'), ['change:yes']);
log('DMT', 2, () => mat(A, ok2, no), h); log('DMT', 1, () => mat(A, missed, no), h); log('DMT', 2, () => mat(A, ok2, no), h);
eq('another wrong answer starts the count again', R.misses(h, 'DMT'), ['change:yes']);
log('DMT', 1, () => mat(A, ok2, no), h);
eq('three right in a row clears it', R.misses(h, 'DMT'), []);
eq('a landing without that part changes nothing', R.misses(log('DMT', 5, () => mat(A, no, no), log('DMT', 1, () => mat(A, missed, no))), 'DMT'), ['change:yes']);

// What is stored
h = log('TRP', 40, i => trp([0, 0.1], [0.2, 0.2]));
eq('keeps the last 30 only, and survives saving', [h.TRP.last.length, JSON.stringify(R.clean(JSON.parse(JSON.stringify(h)))) === JSON.stringify(h)], [30, true]);
eq('a damaged copy is ignored', [null, 5, 'x', [], { DMT: 3 }, { DMT: { last: 'x', misses: 4 } }, { DMT: { last: [[{ k: '<img>', ok: 0 }], null, [null]], misses: { '<b>': 0 } } }].map(x => JSON.stringify(R.clean(x)) === JSON.stringify(R.empty())), Array(7).fill(true));
eq('fits easily on the device', JSON.stringify(h).length < 4000, true);

// Practise my misses
eq('titles', [['change:yes'], ['stab:0.2', 'zone:B', 'zone:A'], ['stab:0.1', 'change:no', 'zone:A'], ['ob:0.1']].map(R.practiceTitle),
  ['Extra practice on the +0.2', 'Extra practice on zones and stability', 'Extra practice on zones, the +0.2 and stability', 'Extra practice on outbounces']);
let want = 0; for (let i = 0; i < 30000; i++) want += R.pickTarget(['change:yes', 'zone:B']).want ? 1 : 0;
eq('about 2 in 3 are a kind you miss', Math.abs(want / 30000 - 2 / 3) < 0.02, true);
eq('fits: the kind, or deliberately not', [[['zone:A', 'change:yes'], false, 'change:yes', true], [['zone:A', 'change:no'], true, 'change:yes', true], [['change:no'], true, 'change:yes', false], [['change:yes'], true, 'change:yes', false],
  [['change:no'], false, 'change:no', true], [['change:no'], true, 'change:no', true]].map(x => R.fits(x[0], x[1], { kind: x[2], want: x[3] })), [true, false, true, false, false, true]);

// Real videos: same discipline and deduction, or none
const list = new Function(fs.readFileSync(path.join(__dirname, '..', 'data', 'resources.js'), 'utf8') + '; return resourceData;')();
const have = d => [0, 0.1, 0.2, 0.3, 0.5, 1].filter(x => R.videoFor(list, d, x));
eq('videos there are', [have('TRP'), have('DMT'), have('TUM')], [[0, 0.1, 0.2], [0, 0.1, 0.2, 0.3, 1], []]);
eq('each one\'s title agrees with its label', list.filter(r => r.landing).every(r => r.title.startsWith(r.landing.discipline + ' ') && r.title.endsWith(r.landing.deduction ? ' ' + r.landing.deduction.toFixed(1) + ' Deduction' : ' No Deduction')), true);
eq('every example landing video is labelled', list.filter(r => /Instability Deductions/.test(r.title) && !r.landing).length, 0);
eq('button words', [R.videoWords('DMT', 0.2), R.videoWords('TRP', 0)], [{ title: 'Watch real landings with 0.2', sub: 'Double mini stability, on video', caption: 'Double mini stability, 0.2' }, { title: 'Watch real landings with no deduction', sub: 'Trampoline outbounce and stability, on video', caption: 'Trampoline outbounce and stability, no deduction' }]);
eq('limits agreed with the owner', [L.recent, L.minLandings, L.oftenMisses, L.cleared], [30, 10, 3, 3]);

console.log(fail ? fail + ' FAILED, ' + pass + ' passed' : 'landings: all ' + pass + ' passed');
process.exit(fail ? 1 : 0);
