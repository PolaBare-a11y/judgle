/* Live DD: reading handwritten codes for any routine, and the totals (js/dd-live-rules.js). Run: node tests/dd-live-run.js
   The writing is made up (tests/hand.js): it can't show how well a real hand is read. */
'use strict';
const L = require('../js/dd-live-rules.js'), D = require('../js/dd-rules.js'), P = require('../js/ddpad-rules.js'), H = require('./hand.js');
let bad = 0;
const check = (name, ok, detail) => { console.log((ok ? 'PASS ' : 'FAIL ') + name + (ok ? '' : '  -> ' + detail)); if (!ok) bad++; };
const full = (disc, codes, typed, who) => L.totals(disc, codes.map(c => ({ code: c, typed: !!typed })), who).rows.map(r => r.own === null ? '?' : r.full).join(' ');
const plain = el => D.code('TRA', el).replace(/ .*$/, '');

// What a code means
check('by hand: the somersault count is put back', full('TRA', ['001<', '01<', '1/', '31<', '44/', '101o']) === '12001< 801< 41/ 831< 844/ 12101o', full('TRA', ['001<', '01<', '1/', '31<', '44/', '101o']));
check('typed: 41/ and 44/ are singles, whole codes stay', full('TRA', ['41/', '44/', '12001<', '844/', '01<'], true) === '41/ 44/ 12001< 844/ 801<', full('TRA', ['41/', '44/', '12001<', '844/', '01<'], true));
check('a 3/4 then a ball out', full('TRA', ['01<', '30/', '51<', '31<']) === '801< 30/ 51< 831<', full('TRA', ['01<', '30/', '51<', '31<']));
check('a drop to the front and up again, not a double twice', full('TRA', ['11/', '11/', 'o', '10/', '10/']) === '11/ 11/ o 10/ 10/', full('TRA', ['11/', '11/', 'o', '10/', '10/']));
check('a 1 3/4 to the back', full('TRA', ['70<', '53/']) === '70< 53/', full('TRA', ['70<', '53/']));
const seat = L.totals('TRA', ['00', '00', 'o', '00', '01'].map(c => ({ code: c })));
check('seat drop, and seat to feet, are different skills; a second seat drop is a repeat', seat.rows.map(r => r.repeatOf).join() === '-1,-1,-1,0,-1', seat.rows.map(r => r.repeatOf).join());
check('not a code', full('TRA', ['', 'abc', '9', '<<'], true) === '? ? ? ?', full('TRA', ['', 'abc', '9', '<<'], true));

// Totals agree with the Difficulty Trainer
let off = [];
D.REAL_TRA.forEach((x, i) => { const els = D.realRoutine(i); ['female', 'male'].forEach(a => [0, 1].forEach(typed => {
  const t = L.totals('TRA', els.map(el => ({ code: typed ? plain(el) : L.asWritten(plain(el)), typed: !!typed })), a), s = D.score('TRA', els, { athlete: a });
  if (t.total !== s.total || t.bonus !== s.bonus) off.push(x + ' ' + t.total + ' v ' + s.total); })); });
check('every real senior trampoline routine', off.length === 0, off.slice(0, 4).join(' | '));
off = D.REAL_DMT.filter((x, i) => L.totals('DMT', x.split(' ').map(c => ({ code: c }))).total !== D.score('DMT', D.realPass(i)).total);
check('every real double mini pass', off.length === 0, off.slice(0, 4).join(' | '));
off = D.REAL_TUM.filter((x, i) => { const t = L.totals('TUM', x.split(' ').map(c => ({ code: c })), 'male'), s = D.score('TUM', D.realTUM(i), { athlete: 'male' }); return t.total !== s.total; });
check('every real tumbling pass', off.length === 0, off.slice(0, 4).join(' | '));
const gap = L.totals('TRA', [{ code: '001<' }, { code: '' }, { code: '001<' }, { code: '001<', notRepeat: true }]);
check('a blank adds nothing and is counted as missing; a repeat is 0 unless the judge says not', gap.missing === 1 && gap.total === 40 && gap.rows[2].repeatOf === 0 && gap.rows[3].dd === 20, JSON.stringify(gap));
check('tumbling: 2/ is a full, 822/ is 22/, ro is a round-off', full('TUM', ['ro', 'f', '2/', '822/']) === '( F 2. 22/', full('TUM', ['ro', 'f', '2/', '822/']));

// Reading ink
const rd = L.reader([]);
function rate(disc, lists, mess) { let ok = 0, n = 0, wrong = 0; lists.forEach(r => { const so = []; r.forEach(w => { n++; const q = rd.skill(H.write(w, mess), disc, L.landed(disc, so)); so.push({ code: w }); if (P.codeFor(q) === w) ok++; else if (q && q.sure) wrong++; }); }); return { all: ok / n, wrong: wrong / n }; }
const club = D.REAL_CLUB.map((x, i) => D.realClub(i).map(plain).map(L.asWritten).filter(c => c !== '01')), dmt = D.REAL_DMT.map(x => x.split(' '));
const drops = []; for (let k = 0; k < 8; k++) drops.push(['30/', '50o'], ['30<', '51<'], ['10/', '51/'], ['70<', '50/'], ['30o', '53/']);
H.seed(3);
const a = rate('TRA', club, 1), b = rate('DMT', dmt, .7), c = rate('TRA', drops, .7);
check('club routines, with jumps, seat and back landings: at least 95 in 100', a.all >= .95 && a.wrong <= .01, JSON.stringify(a));
check('double mini: at least 95 in 100', b.all >= .95, JSON.stringify(b));
check('3/4s, 1 1/4s and 1 3/4s: at least 90 in 100', c.all >= .9, JSON.stringify(c));
let good = 0, els = 0, whole = 0;
D.REAL_TUM.forEach(x => { const want = x.toLowerCase().replace(/-/g, '0').split(' '), got = rd.pass(H.write(want.join(''), .8)).elements.map(e => e.code); want.forEach((w, i) => { els++; if (got[i] === w) good++; }); if (got.join(' ') === want.join(' ')) whole++; });
check('tumbling passes, read as one string: at least 95 in 100 elements', good / els >= .95 && whole >= D.REAL_TUM.length * .8, good + ' of ' + els + ', whole ' + whole);
const part = rd.pass(H.write('(f0', .2)); check('half an element waits', part.elements.length === 2 && part.open.length === 1, JSON.stringify(part.elements.map(e => e.code)));
const lone = rd.skill(H.write('2', .2), 'TRA', 'feet'), jump = rd.skill(H.write('o', .2), 'TRA', 'feet');
check('one clear circle is a tuck jump; half a skill is not a jump', P.codeFor(jump) === 'o' && P.codeFor(lone) === '', JSON.stringify([P.codeFor(jump), P.codeFor(lone)]));

// Splits and learning
const two = ['001<', '11<', '21<', '00o', '03<', '11o', '01<', '00<', '01o', '22/'], split = [];
two.forEach((w, i) => { const st = H.write(w, .2, i * 2500); if (i === 4) { const l = st[st.length - 1]; l.t0 += 800; l.t1 += 800; [st.slice(0, -1), [l]].forEach(s => split.push(L.entry(rd.skill(s, 'TRA', 'feet'), s))); } else split.push(L.entry(rd.skill(st, 'TRA', 'feet'), st)); });
const back = L.rejoin(rd, 'TRA', split);
check('eleven entries: the split skill is joined again', split.length === 11 && back.map(e => e.code).join(' ') === two.join(' '), back.map(e => e.code).join(' '));
const names = (code, ink, disc) => L.marksOf(rd, H.write(ink, .2), disc || 'TRA', code).map(m => m.name).join('');
check('a misread gives the marks as they were meant', names('831<', '31<') === '31<' && names('51<', '51<') === '51<' && names('22/', '22/', 'TUM') === '22/', [names('831<', '31<'), names('51<', '51<'), names('22/', '22/', 'TUM')].join(' '));

// Practice: is what was written the answer?
const every = [...D.REAL_TRA.map((x, i) => ['TRA', D.realRoutine(i)]), ...D.REAL_CLUB.map((x, i) => ['TRA', D.realClub(i)]), ...D.REAL_DMT.map((x, i) => ['DMT', D.realPass(i)])].reduce((a, x) => a.concat(x[1].map(el => [x[0], el])), []);
const hand = (d, el) => L.asWritten(D.code(d, el).replace(/ \(.*$/, '')), shaped = s => s === '01' ? '0/' : /^[1-9]\d*$/.test(s) ? s + '/' : s, no = every.filter(x => !L.fits(x[0], x[1], { code: shaped(hand(x[0], x[1])) }) || !L.fits(x[0], x[1], { code: D.code(x[0], x[1]).replace(/ \(.*$/, ''), typed: true }));
check('every real skill, written in shorthand, is marked right', every.length > 500 && !no.length, no.slice(0, 6).map(x => D.code(x[0], x[1]) + ' as ' + hand(x[0], x[1])).join(' | '));
const el831 = every.find(x => D.code('TRA', x[1]) === '831<')[1];
check('another shape, another twist or nothing is not', !['31o', '11<', '', '831o'].some(c => L.fits('TRA', el831, { code: c })) && L.fits('TRA', el831, { code: '831<', typed: true }));
const slip = H.write('31o', .2);
check('a 3 read as the answer\'s 1 isn\'t learned as a 1, unless the judge says so', L.marksOf(rd, slip, 'TRA', '811o', true).filter(m => m.name === '1').length === 1 && L.marksOf(rd, slip, 'TRA', '811o').filter(m => m.name === '1').length === 2, L.marksOf(rd, slip, 'TRA', '811o', true).map(m => m.name).join());
const many = Array.from({ length: 30 }, () => ({ name: '1', strokes: [] })), kept = L.keepMarks([{ name: '1', told: true, strokes: [] }], many);
check('marks the judge confirmed aren\'t pushed out by everyday ones', kept.some(m => m.told) && kept.length < 30, kept.length);

console.log(bad ? bad + ' failed' : 'All live DD tests passed');
process.exit(bad ? 1 : 0);
