/* Difficulty Trainer bulk check: thousands of generated routines and passes on all three apparatus, at every level, DD
   range and setting. The DDs are worked out again here, on their own, from the Code of Points rules in
   docs/dd-trainer-spec.md, so a slip in js/dd-rules.js can't hide itself.
   Run: node tests/dd-bulk-run.js [rounds per setting, 120 unless given] */
const D = require('../js/dd-rules.js');
const N = +process.argv[2] || 120;
const sum = a => a.reduce((x, y) => x + y, 0);

/* ---------- DDs, worked out separately (tenths) ---------- */
function tra(e) {
  const T = sum(e.tw), n = e.q >> 2, shaped = e.shape === '<' || e.shape === '/';
  if (!e.q && !T) return 1;
  let d = [0, 5, 10, 16, 22][n] + e.q % 4 + T;
  if (shaped) d += n >= 2 ? n : n === 1 && !T ? 1 : 0;
  if (e.dir === 'B' && n >= 2) d += n - 1;
  return d + (n === 2 ? Math.max(0, T - 4) : n === 3 ? 2 * Math.max(0, T - 2) : n === 4 ? 2 * T : 0);
}
const steps = (T, table, rest) => { let d = 0; for (let i = 0; i < T; i++) d += i < table.length ? table[i] : rest; return d; };
function dmt(e) {
  const T = sum(e.tw), n = e.q / 4;
  if (n % 1) return 0;
  if (!n) return T ? 2 * T : 1;
  if (n === 1) return 5 + steps(T, [2, 2, 3, 3, 4, 4, 5, 5], 6) + (!T && e.shape !== 'o' ? 1 : 0);
  return (5 * n + 2 * T) * n + (e.shape === '<' ? [0, 0, 4, 8, 16][n] : e.shape === '/' ? [0, 0, 8, 16][n] : 0);
}
function tum(e) {
  if (e.sp) return e.sp === '^' ? 2 : 1;
  const T = sum(e.tw), n = e.q / 4, front = e.dir === 'F' ? n : 0;
  if (n === 1) return 5 + front + steps(T, [2, 2, 2, 2, 3, 3], 4) + (!T && e.shape !== 'o' ? 1 : 0);
  return n * (5 * n + front + steps(T, n === 2 ? [1, 1, 2, 2, 3, 3] : [3, 3], 4) + (e.shape === '<' ? n - 1 : e.shape === '/' ? (n === 2 ? 2 : 4) : 0));
}
const DD = { TRA: tra, DMT: dmt, TUM: tum };

/* ---------- Where a skill lands: the body's angle after the somersault, turned over by an odd half twist ---------- */
function landsRight(e) {
  if (e.sp) return true;
  const a = (({ back: 90, front: 270 })[e.from] || 0) + (e.dir === 'B' ? 1 : -1) * e.q * 90, th = ((a % 360) + 360) % 360, odd = sum(e.tw) % 2;
  if (e.to === 'back') return th === (odd ? 270 : 90);
  if (e.to === 'front') return th === (odd ? 90 : 270);
  return th === 0;
}
function meets(level, s) {                                   // ALP 1st routine requirements
  const T = e => sum(e.tw), low = s.filter(e => e.q < 3).length, lands = e => e.to === 'back' || e.to === 'front';
  if (level === 4) return s.some(lands) && low <= 7;
  if (level === 5) return s.some(lands) && low <= 5;
  if (level === 6) return s.some(e => e.to === 'front') && s.some(e => e.to === 'back') && low <= 2 && s.some(e => e.q >= 4 && T(e) >= 2);
  if (level !== 7) return true;
  const need = [lands, e => e.from === 'back' || e.from === 'front', e => T(e) >= 3 && e.q <= 5, e => e.q >= 8 && e.q < 12];
  const go = (k, used) => k === 4 || s.some((e, i) => !used.includes(i) && need[k](e) && go(k + 1, used.concat(i)));
  return low <= 1 && go(0, []);
}

/* ---------- Every setting the page offers ---------- */
const cfg = [], RANGES = { TRA: [[2, 4], [5, 8], [9, 12], [13, 17]], DMT: [[1, 2.5], [2.5, 4.5], [4.5, 7], [7, 11]], TUM: [[1.5, 3.5], [3.5, 6], [6, 9], [9, 12.5]] };
for (let l = 1; l <= 10; l++) { cfg.push(['TRA', { level: l, routine: 1 }], ['DMT', { level: l, routine: 1 }]); if (l > 2) cfg.push(['TRA', { level: l, routine: 2 }]); }
Object.keys(RANGES).forEach(d => {
  cfg.push([d, { real: true, min: 1, max: 2 }]);
  RANGES[d].forEach(([min, max]) => {
    cfg.push([d, { min, max }]);
    if (d === 'TRA') cfg.push([d, { min, max, repeats: true }], [d, { min, max, v: 2 }], [d, { min, max, v: 2, repeats: true }]);   // v 2: today's rules; without it, links made before them
    else cfg.push([d, { min, max, v: 2 }]);
    if (d === 'DMT') cfg.push([d, { min, max, pair: true }], [d, { min, max, pair: true, repeats: true }], [d, { min, max, v: 2, pair: true }], [d, { min, max, v: 2, pair: true, repeats: true }]);
  });
});
const known = { TRA: {}, DMT: {} }, skill = (d, e) => [D.code(d, e), e.dir, e.from, e.to].join('|');
['TRA', 'DMT'].forEach(d => D.library(d).forEach(e => { known[d][skill(d, e)] = 1; }));
D.realPool().forEach(r => r.forEach(e => { known.TRA[skill('TRA', e)] = 1; }));
D.REAL_DMT.forEach((x, i) => D.realPass(i).forEach(e => { known.DMT[skill('DMT', e)] = 1; }));

/* ---------- Realistic made-up trampoline routines (v 2, owner, Dec 2026): each rule written out again here ---------- */
const real10 = D.realPool().filter(r => r.length === 10), name = e => D.code('TRA', e), feet = e => e.q >= 4 && e.from === 'feet' && e.to === 'feet';
const done = new Set([].concat(...D.realPool()).map(name)), starts = new Set(real10.map(r => name(r[0]))), ends = new Set(real10.map(r => name(r[9])));
function unreal(p, min, max) {
  const mid = (min + max) / 2, out = [], n = f => p.filter(f).length, triples = p.map((e, i) => e.q === 12 ? i : -1).filter(i => i >= 0);
  if (p.some(e => feet(e) && e.dir === 'F' && !sum(e.tw))) out.push('an untwisted forward somersault');
  if (p.some(e => feet(e) && !done.has(name(e)))) out.push('a somersault not in any real routine');
  if (triples.length && (triples[0] || triples.some((x, k) => k && x < 9 && x - triples[k - 1] > 2))) out.push('triples not together at the start');
  if (p.some((e, i) => e.q === 12 && e.shape === 'o' && p.some((x, j) => j > i && x.q === 12 && x.shape === '<' && x.tw.join() === e.tw.join()))) out.push('tuck triple before the same pike one');
  if (p.some((e, i) => e.q === 8 && e.shape === '/' && i < 8)) out.push('a straight double before skill 9');
  if ([p[0], p[9]].some(e => !e.q && e.from === 'feet' && e.to === 'feet') || p[9].q < 3) out.push('starts or ends on a jump or drop');
  const jumps = n(e => !e.q), body = n(e => e.to === 'back' || e.to === 'front');
  if (mid >= 5 && (jumps > 1 || body > 1)) out.push('too many jumps or drops');
  if (mid >= 8.5 && !p.every(feet)) out.push('a jump, drop or 3/4 skill in a big routine');
  if (mid >= 9 && (!starts.has(name(p[0])) || !ends.has(name(p[9])))) out.push('starts or ends with a skill real routines do not');
  if (mid >= 9 && p.slice(1, 9).some(e => tra(e) > tra(p[0]) + 1)) out.push('a middle skill bigger than the first');
  if (mid >= 12.5 && n(e => e.q === 4) > 1) out.push('singles in an elite routine');
  return out;
}

/* Double mini and tumbling (v 2): the DD of each skill is one a real pass had, skill by skill, and nothing athletes don't do */
const donePass = { DMT: new Set(), TUM: new Set() };
require('../data/dd-real.json').routines.forEach(x => { if (donePass[x.d]) donePass[x.d].add(x.dd.join()); });
D.REAL_DMT.forEach((x, i) => donePass.DMT.add(D.realPass(i).map(dmt).join())); D.REAL_TUM.forEach((x, i) => donePass.TUM.add(D.realTUM(i).map(tum).join()));
const offPattern = { DMT: 0, TUM: 0 }, passesSeen = { DMT: 0, TUM: 0 };
function unrealPass(d, p) {
  const out = [], T = e => sum(e.tw); passesSeen[d]++;
  if (!donePass[d].has(p.map(DD[d]).join())) offPattern[d]++;     // counted, not failed: data/dd-real.json is rebuilt each month
  if (d === 'DMT') {
    if (p.some(e => e.dir === 'F' && !T(e))) out.push('an untwisted front somersault on double mini');
    if (p.some(e => !e.q)) out.push('a jump used as a double mini skill');
    if (p.some(e => e.q === 4 && T(e) > 4)) out.push('a single with more than a double twist on double mini');
  } else {
    if (p.some((e, i) => !e.sp && e.q === 4 && T(e) > 4)) out.push('a single with more than a double twist in tumbling');
    if (p.slice(0, 7).some(e => !e.sp && e.q >= 12)) out.push('a triple in the middle of a tumbling pass');
    if (p.some((e, i) => !e.sp && i && i < 7 && T(e) % 2)) out.push('an odd twist in the middle of a tumbling pass');
    if (p[7].sp || (p[7].q >= 12 && (p[7].shape === '/' || T(p[7]) % 2))) out.push('a last tumbling skill nobody does');
    if (p[0].sp !== '(' && D.code('TUM', p[0]) !== '.1') out.push('a tumbling pass that starts with neither a round-off nor a barani');
  }
  return out;
}

const bad = {}, seen = {}; let rounds = 0, skills = 0;
const flag = (what, where) => { (bad[what] = bad[what] || []).push(where); };
cfg.forEach(([d, o]) => {
  for (let i = 0; i < N; i++) {
    const seed = 1 + (i * 7919 + 13) % 999999, m = D.generate(Object.assign({ disc: d, seed }, o)), sc = D.scoreRound(m); rounds++;
    const name = d + ' ' + JSON.stringify(o) + ' #' + seed, met = {}; let all = 0, fulls = 0, repeats = 0;
    m.passes.forEach((p, pi) => {
      const where = name + ': ' + p.map(e => D.code(d, e) + ' ' + (e.dir || '')).join(', ');
      let pos = 'feet', last = 'B', total = 0, triples = 0, big = 0, bonus = 0;
      if (p.length !== (d === 'TUM' ? 8 : d === 'DMT' ? 2 : o.level === 1 ? 5 : o.level === 2 ? 8 : 10)) flag('wrong number of skills', where);
      p.forEach((e, k) => {
        const v = DD[d](e), c = D.code(d, e), T = sum(e.tw), row = sc[pi].rows[k]; skills++;
        if (v !== D.dd(d, e)) flag('wrong DD', c + ' ' + e.dir + ' ' + D.dd(d, e) + ', should be ' + v);
        if (!D.codeMatches(d, e, c)) flag('its own DD code is marked wrong', c);
        if (d !== 'TUM' && !known[d][skill(d, e)]) flag('a skill nobody does', c + ' in ' + where);
        if (!seen[d + skill(d, e)]) {                          // the worked-out line adds up
          seen[d + skill(d, e)] = 1;
          const line = D.explainDD(d, e).replace(/ \(§.*\)$/, ''), left = line.split(' = ')[0];
          const got = Function('return ' + left.replace(/\d+ (half twists?|somersaults?) /g, '').replace(/[a-zA-Z,-]+/g, '').replace('×', '*'))();
          if (Math.abs(got * 10 - v) > 1e-6) flag('explanation does not add up', c + ': ' + line);
        }
        if (e.from !== pos) flag('impossible link', where);
        if (!landsRight(e)) flag('impossible landing', where);
        pos = e.to;
        if (d === 'TRA' && e.q >= 4 && e.from === 'feet' && e.to === 'feet') { if (e.dir === last && !m.realPick && !m.real) flag('directions do not alternate', where); last = e.dir; }
        const key = e.sp ? null : d === 'TUM' ? c : [c, e.dir, e.from, e.to].join('|');
        const rep = key && (d === 'TUM' && c === '2.' ? ++fulls > 3 : met[key]); if (key) met[key] = 1;
        if (rep) repeats++;
        if (!!rep !== !!row.repeatOf || row.dd !== (rep ? 0 : v)) flag('repeat not marked', where);
        if (!rep) { total += v; if (d === 'TRA' && e.q >= 12) triples++; if (d === 'TUM' && v >= (m.athlete === 'male' ? 44 : 20) && ++big > 1) bonus += 10; }
      });
      if (pos !== 'feet') flag('does not finish on the feet', where);
      if (d === 'TRA') bonus = 3 * Math.max(0, triples - (m.athlete === 'female' ? 2 : 5));
      if (sc[pi].total !== total + bonus) flag('wrong total', where + ' ' + sc[pi].total + ', should be ' + (total + bonus));
      all += total + bonus;
      // two realistic double mini passes with a repeat: pass 2 is in the range before the repeat comes off
      const before = o.v === 2 && d === 'DMT' && o.repeats ? sum(p.map(dmt)) - total : 0;
      if (m.inRange && !m.combined && (total + before + bonus < Math.round(m.min * 10) - (m.real && d === 'DMT' ? 999 : 0) || total + before + bonus > Math.round(m.max * 10))) flag('total outside the chosen range', where + ' ' + (total + bonus) / 10);
      if (o.v === 2 && d !== 'TRA') unrealPass(d, p).forEach(w => flag('not realistic: ' + w, where));
      if (o.v === 2 && d === 'TRA' && !m.realPick) unreal(p, o.min, o.max).forEach(w => flag('not realistic: ' + w, where));
      if (d === 'TRA' && o.routine === 1 && !meets(o.level, p)) flag('level requirement missed', where);
      if (d === 'DMT') {
        const [a, b] = p, back = a.dir === 'F' && sum(a.tw) % 2;          // which way round the mount leaves the athlete
        if (back ? b.dir !== 'B' : b.dir === 'B') flag('dismount can not follow the first skill', where);
        if (o.level < 3 && a.dir === 'F') flag('mount at Level 1 or 2', where);
      }
    });
    if (!m.inRange) flag('range missed', name);
    if (m.combined && (all < Math.round(m.min * 10) || all > Math.round(m.max * 10))) flag('level DD missed', name + ' ' + all / 10);
    if (repeats && !o.repeats && !o.real) flag('unplanned repeat', name);
    if (o.repeats && !repeats) flag('no repeat when asked for one', name);
  }
});
// Variety: no single real routine keeps coming back (1 in 12 at most).
[[6, 'female'], [6, 'male'], [8, 'female'], [10, 'male']].forEach(([level, athlete]) => {
  const n = {}; for (let s = 1; s <= 600; s++) { const m = D.generate({ disc: 'TRA', level, routine: 2, seed: s, athlete }); if (m.realPick) { const k = m.passes[0].map(e => D.code('TRA', e)).join(' '); n[k] = (n[k] || 0) + 1; } }
  if (Math.max(0, ...Object.values(n)) > 50) flag('same real routine too often', 'Level ' + level + ' ' + athlete + ' ' + Math.max(...Object.values(n)) + ' in 600');
});
// The real routines themselves: no untwisted front in skills 2 to 9 (the Japanese routine ends 12000o 12000<, both backward).
D.realPool().forEach(r => r.slice(1, 9).forEach(e => { if (feet(e) && e.dir === 'F' && !sum(e.tw)) flag('real routine read with a front in the middle', r.map(name).join(' ')); }));
// Links made before the realistic rules (no v) still give the same routines. If this fails, those links have changed.
// Adding a real routine changes it too (it can be picked): then put the new number here.
let old = 0; [[2, 4], [5, 8], [9, 12], [13, 17]].forEach(([min, max]) => [false, true].forEach(repeats => { for (let s = 1; s <= 200; s++) { const m = D.generate({ disc: 'TRA', min, max, repeats, seed: s * 4931 }); if (m.v) flag('old link got the new rules', String(s)); for (const ch of m.passes[0].map(name).join(' ')) old = (Math.imul(old, 31) + ch.charCodeAt(0)) | 0; } }));
if (old !== 570927845) flag('routines from old links have changed', String(old));
let oldPass = 0; [['DMT', {}], ['DMT', { pair: true }], ['DMT', { pair: true, repeats: true }], ['TUM', {}]].forEach(([d, o]) => RANGES[d].forEach(([min, max]) => { for (let s = 1; s <= 150; s++) { const m = D.generate(Object.assign({ disc: d, min, max, seed: s * 4931 }, o)); if (m.v) flag('old link got the new rules', d + s); for (const ch of m.passes.map(p => p.map(e => D.code(d, e)).join(' ')).join('|')) oldPass = (Math.imul(oldPass, 31) + ch.charCodeAt(0)) | 0; } }));
if (oldPass !== 1137685357) flag('double mini or tumbling passes from old links have changed', String(oldPass));
Object.keys(offPattern).forEach(d => { if (!passesSeen[d] || offPattern[d] > passesSeen[d] * 0.05) flag('passes with a DD pattern no real pass had', d + ' ' + offPattern[d] + ' of ' + passesSeen[d]); });
// Variety: one pass is never more than 1 in 6 on double mini, or 1 in 8 in tumbling, in any range on the menu
['DMT', 'TUM'].forEach(d => RANGES[d].forEach(([min, max]) => { const n = {}; for (let s = 1; s <= 600; s++) { const k = D.generate({ disc: d, min, max, v: 2, seed: s * 37 }).passes[0].map(e => D.code(d, e)).join(' '); n[k] = (n[k] || 0) + 1; } const top = Math.max(...Object.values(n)); if (top > (d === 'DMT' ? 100 : 75) || Object.keys(n).length < 25) flag('same pass too often', d + ' ' + min + '-' + max + ' ' + top + ' in 600, ' + Object.keys(n).length + ' different'); }));
// Skill lab: real codes play, typing slips don't.
['40o', '42/', '46/', '801<', '825o', '12222o', '160000o', '844/'].forEach(c => { if (!D.possible('TRA', D.parseCode(c))) flag('lab refuses a real skill', c); });
['499', '4123', '899o'].forEach(c => { if (D.possible('TRA', D.parseCode(c))) flag('lab plays nonsense', c); });
['(', '2.', '---o', '44/'].forEach(c => { if (!D.possible('TUM', D.parseTUM(c))) flag('lab refuses a real skill', c); });
['--------o', '99/'].forEach(c => { if (D.possible('TUM', D.parseTUM(c))) flag('lab plays nonsense', c); });

Object.keys(bad).forEach(k => console.log('FAIL', k, bad[k].length + 'x, e.g.', bad[k].slice(0, 3).join(' ; ')));
console.log(rounds + ' rounds, ' + skills + ' skills checked: ' + (Object.keys(bad).length ? Object.keys(bad).length + ' kinds of fault' : 'all clear'));
process.exit(Object.keys(bad).length ? 1 : 0);
