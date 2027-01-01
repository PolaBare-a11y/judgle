/* Selectors rule tests. Run: node tests/selectors-run.js
   1. Made-up results: places, ties, World Cup points, our best, gaps.
   2. Olympic qualifiers, spans and the season's dates.
   3. The results books: every Australian place since 2022 matches the order printed in the book (checked by hand, 1 January 2027). */
const fs = require('fs'), path = require('path');
const L = require('../js/selectors-rules.js'), R = require('../js/analysis-rules.js'), SR = require('../js/selection-rules.js'), AL = require('../js/alloc-rules.js');
let pass = 0, fail = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : fail++;
  if (!ok) console.log('FAIL ' + name + '\n   got  ' + JSON.stringify(got) + '\n   want ' + JSON.stringify(want));
}

/* ---------- made-up results ---------- */
// one athlete: [name, Australian, [Q1 totals], Q2 total, final total]
const rowsOf = list => [].concat(...list.map(([who, aus, q1, q2, f]) => {
  const best = Math.max(...q1), row = (round, total) => ({ ev: 'x', disc: 'TRP', group: 'SEN', sex: 'M', who, aus: !!aus, round, semi: q2 != null, fin: f != null, single: true, top: round !== 'Q1' || total === best,
    complete: total > 30, v: { total, dd: total / 4, tof: 16, e: 15, hd: 9, obj: total - 15 } });
  return [...q1.map(t => row('Q1', t)), ...(q2 != null ? [row('Q2', q2)] : []), ...(f != null ? [row('F', f)] : [])];
}));
const meet = rowsOf([['a', 0, [58, 60], 61, 59], ['b', 1, [59, 57], 60, 62], ['c', 0, [61, 20], 58], ['d', 1, [56, 55], 58], ['e', 0, [57, 50]], ['f', 1, [57, 12]], ['g', 0, [40, 41]]]);
eq('places: the final, then the rest of the semi-final, then the better routine; equal scores share', L.places(meet), { b: 1, a: 2, c: 3, d: 3, e: 5, f: 5, g: 7 });
eq('World Cup points: 1st, 8th, 16th, 24th, 30th, 31st, none', [1, 8, 16, 24, 30, 31, null].map(L.points), [60, 25, 15, 7, 1, 0, 0]);
eq('World Cup points: 30 places, always going down', [L.POINTS.length, L.POINTS.every((p, i) => !i || p < L.POINTS[i - 1])], [30, true]);
const ev = L.event(meet, L.measure('total'));
eq('an event: our best, our best place, entered and through', [ev.best, ev.place, ev.entered, ev.toSemi, ev.toFin], [59, 1, 3, 2, 1]);
eq('an event: the cut-offs and the gaps', [ev.semi, ev.fin, ev.gapSemi, ev.gapFin], [56, 60, 3, -1]);
eq('an interrupted routine is never our best', L.event(rowsOf([['a', 0, [50, 51]], ['b', 1, [22, 12]]]), L.measure('total')).best, null);
eq('no Australians: no place, no gap', (({ best, place, entered, gapSemi }) => [best, place, entered, gapSemi])(L.event(meet.filter(r => !r.aus), L.measure('total'))), [null, null, 0, null]);
eq('where a score would have placed: behind better scores, level with equal ones', [61.5, 60, 57, 30].map(s => { const w = L.wouldPlace(meet, s); return w.place + '/' + w.of; }), ['1/7', '2/7', '4/7', '8/7']);
eq('in a few numbers', L.headline([ev, L.event(meet.filter(r => !r.aus), L.measure('total'))]), { all: 2, entered: 1, n: 1, nFin: 1, semi: 1, fin: 1, best: [59, 59], cutSemi: [56, 60], cutFin: [60, 61] });
const straight = L.event(rowsOf([['a', 0, [58, 60], null, 62], ['b', 1, [59, 57], null, 61], ['c', 1, [55, 50]], ['d', 0, [56, 54]]]), L.measure('total'));
eq('straight to a final: no semi-final cut-off, and it only counts for the finals', [straight.semi, straight.fin, straight.nSemi, straight.toFin, (({ n, nFin, semi, fin }) => [n, nFin, semi, fin])(L.headline([ev, straight]))], [null, 59, 0, 1, [1, 2, 1, 2]]);
eq('ordinals', [1, 2, 3, 4, 11, 12, 13, 21, 22, 33, 101].map(L.ordinal), ['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '33rd', '101st']);

/* ---------- GA's scores ---------- */
eq('GA team scores come from the selection rules', L.bands('snrTeam', 'M').map(b => b.k + ' ' + b.v.total), SR.setFor('snrTeam', 'TRP').bands.map(b => b.name + ' ' + b.M[0]));
eq('GA squad scores: short names, the bands for one age left out', L.bands('snrSquad', 'F').map(b => b.k), ['P', 'PR', 'PP', 'Dev']);
eq('GA scores hidden', L.bands('none', 'M'), []);
eq('the year of GA\'s scores is known', /^20\d\d$/.test(L.scoresYear()), true);

/* ---------- events ---------- */
const E = (name, begin) => ({ id: name, name, begin, host: 'Other' });
eq('Olympic qualifiers', [E('FIG Trampoline World Cup Palm Beach 2023', '2023-08-03'), E('FIG Trampoline World Cup Baku 2023', '2023-02-18'), E('World Championships 2023', '2023-11-09'), E('World Cup Alkmaar 2024', '2024-03-08'), E('World Championships 2026', '2026-11-04'),
  E('World Cup Baku 2027', '2027-05-28'), E('World Cup Coimbra 2027', '2027-07-02'), E('World Cup Cottbus 2027', '2027-10-08'), E('World Championships 2027', '2027-11-10'), E('Junior World Championships 2027', '2027-11-17')].map(L.olympic),
  ['Paris 2024', '', 'Paris 2024', '', '', 'LA 2028', '', '', 'LA 2028', '']);
const books = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/events/index.json'), 'utf8')).filter(e => e.begin < '2026-12-01');
eq('this Olympic cycle, and the last 12 months', ['cycle', '12m'].map(s => L.eventsIn(books, s, '2027-01-01').map(e => R.shortName(e))), [
  ['Riccione World Cup 2025', 'Worlds 2025', 'Alkmaar World Cup 2026', 'Arosa World Cup 2026', 'Riccione World Cup 2026', 'Worlds 2026'], ['Alkmaar World Cup 2026', 'Arosa World Cup 2026', 'Riccione World Cup 2026', 'Worlds 2026']]);
eq('the last 12 months move along', L.eventsIn(books, '12m', '2026-11-05').map(e => R.shortName(e))[0], 'Worlds 2025');
eq('what is next: finished events drop off', [L.coming('2027-06-13').map(e => e.name), L.coming('2028-01-01')], [['Metz World Cup', 'Riccione World Cup', 'Cottbus World Cup', 'World Championships'], []]);
L.COMING.forEach(c => { const a = AL.EVENTS.find(x => x.n === c.name && x.s.slice(0, 4) === c.begin.slice(0, 4)); if (a) eq('dates match Judge Allocation: ' + c.name, [c.begin, c.end], [a.s, a.e]); });

/* ---------- the results books ---------- */
const PLACES = { M: ['6,53,65', '23,28', '18,41,65,82', '32,41,44', '21,42,63', '14,51,57,88', '13,64', '11,12,41,51', '8', '28,77,87'], F: ['14,19,34,48', '26,29,34,55', '20,27,65,72', '31,35', '13', '31,64,66', '22', '38', '40', '33,62'] };
const real = L.eventsIn(books, 'all', '2027-01-01').map(e => ({ e, rows: R.pick(R.routines(JSON.parse(fs.readFileSync(path.join(__dirname, '../data/events/' + e.id + '.json'), 'utf8')), e), { disc: 'TRP', group: 'SEN' }) }));
['M', 'F'].forEach(sex => eq('Australian places since 2022, as printed: ' + sex, real.map(x => { const rows = R.pick(x.rows, { sex }), pl = L.places(rows); return [...new Set(rows.filter(r => r.aus).map(r => r.who))].map(w => pl[w]).sort((a, b) => a - b).join(','); }), PLACES[sex]));
const nanjing = R.pick(real[real.length - 1].rows, { sex: 'M' });
eq('Nanjing men: where 59.4, 56.8 and 55.0 would have placed', [59.4, 56.8, 55].map(s => { const w = L.wouldPlace(nanjing, s); return w.place + '/' + w.of; }), ['21/90', '44/90', '55/90']);
eq('the objective score is DD + ToF + HD', nanjing.filter(r => r.v.obj != null).every(r => Math.abs(r.v.obj - (r.v.dd + r.v.tof + r.v.hd)) < 0.0011), true);

console.log(pass + ' selectors tests passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
