/* DD Pad: reading handwritten DD shorthand (js/ddpad-rules.js). Run: node tests/ddpad-run.js
   The writing is made up here, with curves of its own rather than the reader's patterns, then wobbled, leaned and stretched.
   It can't show how well a real hand is read: that is what the page is for. */
'use strict';
const R = require('../js/ddpad-rules.js'), D = require('../js/dd-rules.js');
let bad = 0;
const check = (name, ok, detail) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  -> ' + detail)); if (!ok) bad++; };

let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
const wob = () => (rnd() + rnd() + rnd() + rnd() - 2) * Math.sqrt(3);
const HAND = {
  '-': [[[[0, .5], [.5, .48], [1, .5]]]],
  '0': [[[[.6, .05], [.2, .2], [.05, .6], [.3, .95], [.75, .85], [.9, .45], [.65, .08], [.5, .1]]], [[[.4, .02], [.8, .2], [.8, .7], [.45, 1], [.1, .7], [.15, .25], [.4, 0]]]],
  '1': [[[[.5, 0], [.48, .5], [.5, 1]]], [[[.55, 0], [.42, 1]]]],
  '2': [[[[.1, .3], [.4, 0], [.8, .2], [.6, .6], [.1, .95], [.5, .93], [.95, 1]]]],
  '3': [[[[.15, .15], [.5, 0], [.8, .2], [.45, .45], [.85, .7], [.5, 1], [.1, .85]]]],
  '4': [[[[.55, 0], [.35, .35], [.1, .6], [.5, .6], [.95, .58]], [[.7, .2], [.65, .6], [.6, 1]]], [[[.2, .05], [.1, .55], [.8, .5]], [[.75, 0], [.7, 1]]]],
  '5': [[[[.3, 0], [.22, .4], [.6, .38], [.85, .7], [.5, 1], [.1, .9]], [[.3, .02], [.9, 0]]], [[[.85, .03], [.3, 0], [.22, .42], [.65, .42], [.8, .75], [.45, 1], [.1, .88]]]],
  '<': [[[[.95, .05], [.5, .28], [.05, .5], [.5, .75], [1, .95]]], [[[.9, .1], [.05, .45], [.85, .95]]]],
  '/': [[[[.8, 0], [.5, .5], [.15, 1]]]],
  // an "a": how some judges write pike
  a: [[[[.8, .15], [.4, .02], [.08, .4], [.25, .85], [.6, .75], [.8, .2], [.78, .7], [1, .98]]]]
};
HAND.o = HAND['0'];
function curve(p) {
  const out = [];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[Math.max(0, i - 1)], b = p[i], c = p[i + 1], d = p[Math.min(p.length - 1, i + 2)];
    for (let k = 0; k < 8; k++) { const t = k / 8; out.push([0, 1].map(q => .5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t))); }
  }
  out.push(p[p.length - 1]); return out;
}
function mark(name, mess, t) {
  const v = HAND[name][Math.floor(rnd() * HAND[name].length)], turn = wob() * .13 * mess, sx = 1 + wob() * .18 * mess, sy = 1 + wob() * .18 * mess, lean = wob() * .15 * mess, big = 110 + rnd() * 60;
  return v.map((st, i) => ({ t0: t + i * 270, t1: t + i * 270 + 120, pts: curve(st.map(q => [q[0] + wob() * .055 * mess, q[1] + wob() * .055 * mess])).map(([x, y]) => {
    x = (x - .5) * sx - (y - .5) * lean; y = (y - .5) * sy;
    return [(x * Math.cos(turn) - y * Math.sin(turn)) * big + 180, (x * Math.sin(turn) + y * Math.cos(turn)) * big + 150];
  }) }));
}
function write(code, mess, o) {
  o = o || {}; let t = o.at || 0, out = [];
  [...code].forEach((c, i) => {
    const last = i === code.length - 1, m = mark(c === '0' && !last && o.dash !== false ? '-' : last && c === '<' && o.pike || c, mess, t);
    out = out.concat(m); t = m[m.length - 1].t1 + 150;
  });
  return out;
}

// Codes
check('the somersault count is put back', ['001<', '--1<', '01<', '1/', '31<', '101o', '12001<', '801<', '8-1<'].map(R.fullCode).join(' ') === '12001< 12001< 801< 41/ 831< 12101o 12001< 801< 801<', ['001<', '--1<', '01<', '1/', '31<', '101o', '12001<', '801<', '8-1<'].map(R.fullCode).join(' '));
check('not a skill: null', ['', '<', '11', '6<', '0011<', 'abc'].every(x => R.fullCode(x) === null), ['', '<', '11', '6<', '0011<', 'abc'].map(R.fullCode).join(' '));
const pools = ['elite', 'club'].map(l => R.pool(l).map(i => l === 'club' ? D.realClub(i) : D.realRoutine(i)));
check('routines to practise with, all of ten feet-to-feet somersaults', pools[0].length > 30 && pools[1].length > 20 && pools.every(p => p.every(r => r.length === 10)), pools.map(p => p.length).join());
const els = pools[0].concat(pools[1]).reduce((a, r) => a.concat(r), []);
check('every skill\'s own shorthand marks as right', els.every(el => R.same(el, R.short(el))), els.filter(el => !R.same(el, R.short(el))).map(R.short).join(' '));

// DD and repeats
const sums = R.totals(['001<', '11<', '001<', '', '001o', '811<']);
check('a repeat counts 0 and points at the first one', sums.map(x => x.dd).join() === [D.dd('TRA', els.find(e => R.short(e) === '001<')), D.dd('TRA', els.find(e => R.short(e) === '11<')), 0, '', D.dd('TRA', els.find(e => R.short(e) === '001o')), 0].join() && sums[2].repeatOf === 0 && sums[5].repeatOf === 1 && sums[2].full > 0, JSON.stringify(sums));
check('tuck and pike are different skills; a blank adds nothing', sums[4].repeatOf === -1 && sums[3].dd === null && sums[3].sum === sums[2].sum, JSON.stringify(sums));
const tri = ['001<', '001o', '003<', '001<', '000<', '101<', '000o'], bon = a => R.totals(tri, a).map(x => x.bonus).join();
check('triple bonus: from the 3rd for women and the 6th for men, never for a repeat', bon('female') === '0,0,3,0,3,3,3' && bon('male') === '0,0,0,0,0,0,3' && bon() === '0,0,0,0,0,0,0', bon('female') + ' / ' + bon('male'));
const off = [].concat(...pools).filter(r => ['female', 'male'].some(a => R.totals(r.map(R.short), a)[9].sum !== D.score('TRA', r, { athlete: a }).total) || R.totals(r.map(R.short))[9].sum !== D.score('TRA', r).elementTotal);
check('every routine adds up as in the Difficulty Trainer, bonus included', off.length === 0, off.map(r => r.map(R.short).join(' ') + ' ' + R.totals(r.map(R.short))[9].sum + ' v ' + D.score('TRA', r).elementTotal).slice(0, 5).join(' | '));

// Reading
const rd = R.reader();
function rate(mess, o, reader) { let ok = 0, sure = 0, sureOk = 0; els.forEach(el => { const c = R.short(el), r = (reader || rd).read(write(c, mess, o)); if (r && r.code === c) ok++; if (r && r.sure) { sure++; if (r.code === c) sureOk++; } }); return { all: ok / els.length, sure: sureOk / sure }; }
const tidy = rate(.5), normal = rate(1), zeros = rate(1, { dash: false });
check('tidy writing: at least 99 in 100 skills', tidy.all >= .99, tidy.all);
check('ordinary writing: at least 95 in 100', normal.all >= .95, normal.all);
check('zeros written as circles: at least 95 in 100', zeros.all >= .95, zeros.all);
check('when it says it is sure, at least 98 in 100 are right', normal.sure >= .98, normal.sure);
const own = []; R.TEACH.forEach(n => { for (let i = 0; i < 2; i++) own.push({ name: n, strokes: mark(n === '<' ? 'a' : n, .6, 0).map(s => s.pts) }); });
const a0 = rate(.6, { pike: 'a' }), a1 = rate(.6, { pike: 'a' }, R.reader(own));
check('pike written like an "a": read once taught (before that it can pass for a rushed tuck)', a1.all >= .95 && a1.all > a0.all, a0.all + ' -> ' + a1.all);
check('one mark is not a skill yet', rd.read(mark('1', .3, 0)) === null);
check('a tap or a resting finger is not a mark', !R.isMark({ pts: [[5, 5], [9, 8]] }) && R.isMark({ pts: [[5, 5], [60, 8]] }));

// Rushed marks
HAND.rush = [[[[.84, .1], [.9, .5], [.93, .97], [1, .55], [.92, .12], [.55, .02], [.2, .35], [.02, .8]]]];   // a tuck that never closes
HAND.thin = [[[[.6, .02], [.45, .5], [.5, .98], [.58, .5], [.48, .06]]]];
const tail = (code, name) => { const st = write(code.slice(0, -1) + '/', .5); return st.slice(0, -1).concat(mark(name, .5, st[st.length - 1].t0)); };
['rush', 'thin'].forEach(k => { let ok = 0; for (let i = 0; i < 40; i++) { const c = ['001o', '11o', '01o', '000o'][i % 4], r = rd.read(tail(c, k)); if (r && r.code === c) ok++; } check('a tuck written as "' + k + '" is not a pike or straight', ok >= 34, ok + ' of 40'); });
const drawn = pts => [{ pts: curve(pts).map(q => [q[0] * 120, q[1] * 120]), t0: 0, t1: 100 }], cost = pts => rd.cost(drawn(pts));
const flat3 = cost([[.05, 0], [.5, 0], [.55, .15], [.25, .45], [.9, .7], [.6, .85], [0, .8]]), quick2 = cost([[.1, 0], [.5, .02], [.5, .35], [.25, .9], [.6, .8]]);
check('a rushed 3 ends at the left, a 2 at the right', flat3['3'] < flat3['2'] && quick2['2'] < quick2['3'], JSON.stringify([flat3, quick2]));

// Learning: a judge whose 1 leans right over is read better after one checked routine
HAND.lean = [[[[1, 0], [.5, .33], [0, .62]]]];
const lean = c => { let t = 0, o = []; [...c].forEach((x, i) => { const m = mark(x === '1' ? 'lean' : x === '0' ? '-' : x, .4, t); o = o.concat(m); t = m[m.length - 1].t1 + 150; }); return o; };
const LC = ['001<', '11<', '101o', '31<', '01<', '21<', '13<', '01o', '11o', '001o'], score = q => { let k = 0; for (let i = 0; i < 60; i++) { const r = q.read(lean(LC[i % 10])); if (r && r.code === LC[i % 10]) k++; } return k; };
const got = R.learn([{ answer: LC, entries: LC.map(c => ({ code: c, first: '', strokes: lean(c) })) }], []), l0 = score(rd), l1 = score(R.reader(got));
check('it learns a judge\'s own marks from a checked routine', l1 >= 54 && l1 > l0, l0 + ' -> ' + l1 + ' of 60');
check('it doesn\'t learn from a code that isn\'t in the routine', R.learn([{ answer: ['44/'], entries: [{ code: '01<', first: '01<', strokes: write('01<', .2) }] }], []).length === 0);

// A slip is read as the slip it is
let slips = 0; for (let i = 0; i < 60; i++) { const c = ['31o', '21o', '13o'][i % 3], r = rd.read(write(c, .6)); if (r && r.code === c) slips++; }
check('a less common skill isn\'t turned into a common one', slips >= 57, slips + ' of 60');
const three = { code: '11o', first: '11o', strokes: write('31o', .2) }, ones = q => R.learn([{ answer: ['11o'], entries: [Object.assign({}, three, q)] }], []);
check('a 3 read as the answer\'s 1 isn\'t learnt as a 1', ones({}).filter(m => m.name === '1').length === 1, ones({}).map(m => m.name).join());
check('once the judge says it was a 3, it is learnt', ones({ code: '31o', mine: true }).some(m => m.name === '3'));
check('a reading marked as the judge\'s own mistake is learnt from', R.learn([{ answer: ['01<'], entries: [{ code: '31o', first: '31o', mine: true, strokes: three.strokes }] }], []).length === 3);

// Ending a skill
const pike = rd.read(write('01<', .2)), tuck = rd.read(write('01o', .2));
check('a clear pike ends sooner than a tuck', R.finished(pike, 400, 700) && !R.finished(tuck, 400, 700) && R.finished(tuck, 700, 700), JSON.stringify([pike, tuck]));
check('the pause ends the skill even when nothing can be read', !R.finished(null, 250, 300) && R.finished(null, 300, 300) && R.finished(null, 700, 700));
check('what can\'t be read is left blank', R.codeFor(null) === '' && R.codeFor({ code: '55/', fit: 9, clear: true }) === '' && R.codeFor({ code: '55/', fit: 4, clear: false }) === '' && R.codeFor({ code: '01o', fit: 3, clear: true }) === '01o' && R.codeFor(tuck) === '01o');


// A skill split by a pause
const codes = pools[0][0].map(R.short), entry = st => { const r = rd.read(st); return { strokes: st, code: r ? r.code : '', first: r ? r.code : '', sure: !!r && r.sure, vt: st[0].t0 }; };
const split = []; codes.forEach((c, i) => { const st = write(c, .2, { at: i * 2500 }); if (i === 2) { st[st.length - 1].t0 += 900; st[st.length - 1].t1 += 900; split.push(entry(st.slice(0, -1)), entry(st.slice(-1))); } else split.push(entry(st)); });
const back = R.rejoin(split, rd);
check('eleven entries: the split skill is joined again', split.length === 11 && back.length === 10 && back.map(x => x.code).join(' ') === codes.join(' '), back.map(x => x.code).join(' '));
check('ten entries are left alone', R.rejoin(back, rd).length === 10);

// Marking
const missed = codes.filter((c, i) => i !== 3), up = R.lineUp(missed, pools[0][0]);
check('a missed skill doesn\'t spoil the ones after it', up.length === 10 && up.filter(x => x.ok).length === 9 && up[3].got === -1, JSON.stringify(up));
const extra = codes.slice(); extra.splice(5, 0, '44/'); const ex = R.lineUp(extra, pools[0][0]);
check('nor does an extra one', ex.length === 11 && ex.filter(x => x.ok).length === 10 && ex[5].want === -1, JSON.stringify(ex));

const few = R.lineUp(['11/', '44/'], pools[0][0], (i, j) => (i ? 9 : 4) * 2 - j * 2);
check('with times, a wrong code goes with the skill it was written after', few.filter(x => x.got >= 0).map(x => x.want).join() === '4,9', JSON.stringify(few));

console.log(bad ? bad + ' failed' : 'All DD Pad tests passed');
process.exit(bad ? 1 : 0);
