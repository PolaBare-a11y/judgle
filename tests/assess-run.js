/* Tests for the judge assessment helpers (js/assess-rules.js, js/assess-video.js), and that practice marking on the
   judge's phone agrees with the Worker's marking. Run: node tests/assess-run.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const A = require('../js/assess-rules.js'), V = require('../js/assess-video.js'), D = require('../js/dd-rules.js');

let pass = 0, fail = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : fail++;
  if (!ok) console.log('FAIL ' + name + '\n   got  ' + JSON.stringify(got) + '\n   want ' + JSON.stringify(want));
}

// Typing deductions
eq('tenths: digits are tenths', ['0', '2', '5', '10', ' 3 '].map(A.parseTenths), [0, 2, 5, 10, 3]);
eq('tenths: decimals are points', ['0.2', '.3', '1.0', '0,5'].map(A.parseTenths), [2, 3, 10, 5]);
eq('tenths: blank or junk', ['', 'x', '1.25', '-1', '100'].map(A.parseTenths), [null, null, null, null, null]);
eq('skill range 0-5', [0, 5, 6, null].map(A.validSkill), [true, true, false, false]);
eq('landing values 0 1 2 3 5 10', [0, 1, 2, 3, 4, 5, 10, 6].map(A.validLanding), [true, true, true, true, false, true, true, false]);
eq('DD typed in points', ['1.6', '0.6', '12', '', 'a', '30'].map(A.parseDD), [16, 6, 120, null, null, null]);
eq('fmt', [A.fmt(2), A.fmt(10), A.fmt(0), A.fmt(null), A.fmtSigned(2), A.fmtSigned(-1)], ['0.2', '1.0', '0.0', '', '+0.2', '-0.1']);
eq('base score as judgle-rules', [A.baseScore('TRP', 10), A.baseScore('TRP', 7), A.baseScore('DMT', 2), A.baseScore('DMT', 1), A.baseScore('TUM', 8), A.baseScore('TUM', 3)], [100, 70, 100, 80, 100, 50]);

// Fast entry
eq('fast entry: TRP line with landing', A.parseLine('2 1 3 2 2 1 1 2 3 2 / 1', 'TRP', 10), { ded: [2, 1, 3, 2, 2, 1, 1, 2, 3, 2], land: 1 });
eq('fast entry: commas, decimals, | for landing', A.parseLine('0.2,0.1 | 1.0', 'DMT', 2), { ded: [2, 1], land: 10 });
eq('fast entry: interrupted routine has no landing', A.parseLine('1 1 1', 'TRP', 3), { ded: [1, 1, 1], land: null });
eq('fast entry: wrong count', A.parseLine('1 1', 'TRP', 10).error, 'Expected 10 skill deductions, got 2.');
eq('fast entry: out of range', A.parseLine('1 6 / 1', 'DMT', 2).error, 'Skill 2: "6" is not 0 to 5 tenths.');
eq('fast entry: bad landing', A.parseLine('1 1 / 4', 'DMT', 2).error, 'Landing must be 0, 1, 2, 3, 5 or 10 tenths.');
eq('fast entry: landing missing', /Add the landing/.test(A.parseLine('1 1', 'DMT', 2).error), true);
eq('fast entry: landing on an interrupted routine', /No landing/.test(A.parseLine('1 / 1', 'DMT', 1).error), true);

// DD codes: the standard spelling matches exactly when the DD Trainer's codeMatches does
for (const disc of ['TRA', 'DMT']) {
  const lib = D.library(disc), d2 = disc === 'TRA' ? 'TRP' : 'DMT';
  let bad = 0;
  for (const a of lib) for (const b of lib) {
    if (D.codeMatches(disc, a, D.code(disc, b)) !== A.codesMatch(A.canonCode(d2, D.code(disc, a), D), A.canonCode(d2, D.code(disc, b), D))) bad++;
  }
  eq('DD codes: same answer as the DD Trainer for every pair of ' + disc + ' library elements', bad, 0);
}
{
  const tl = []; D.REAL_TUM.forEach((_, i) => tl.push(...D.realTUM(i)));
  let bad = 0;
  for (const a of tl) for (const b of tl) if (D.codeMatches('TUM', a, D.codeTUM(b)) !== A.codesMatch(A.canonCode('TUM', D.codeTUM(a), D), A.canonCode('TUM', D.codeTUM(b), D))) bad++;
  eq('DD codes: same answer as the DD Trainer for real tumbling passes', bad, 0);
}
const same = (d, a, b) => A.codesMatch(A.canonCode(d, a, D), A.canonCode(d, b, D));
eq('DD codes: spacing, dashes and shape where it does not matter', [same('TRP', '42/', '4 2'), same('TRP', '801o', '8-1o'), same('TRP', '811/', '802/'), same('TRP', '<', '00<')], [true, true, true, true]);
eq('DD codes: tumbling 0 and dash are the same, and match packs saved with dashes', [same('TUM', '00/', '--/'), A.canonCode('TUM', '00o', D), A.canonCode('TUM', '2.', D)], [true, '--o', '2.']);
eq('DD codes: 820/ and 802/ differ, 811/ is 802/, no shape is tuck', [same('TRP', '820/', '802/'), same('TUM', '20/', '02/'), same('TUM', '11/', '02/'), same('TRP', '801', '801o')], [false, false, true, true]);
eq('DD values: twisting 1 3/4 and straight full in / full out both count', A.ddValues('TRP', ['820/', '802/', '710'], D).dd.slice(0, 2), [15, 15]);
eq('DD codes: different skills differ', [same('TRP', '41o', '41/'), same('TRP', '801<', '801o'), same('TUM', '22/', '22<'), same('TRP', '', '')], [false, false, false, false]);
eq('DD codes: landing note optional when typed, must be right when given', [same('TRP', '01 (seat)', '01'), same('TRP', '01 (seat)', '01 (Seat)'), same('TRP', '01 (seat)', '01 (feet)')], [true, true, false]);
eq('DD values fill in (repeat counts 0)', A.ddValues('TRP', ['40o', '42/', '40o', 'zz'], D), { dd: [5, 7, 0, null], total: null });
eq('DD values: total when all read', A.ddValues('DMT', ['801<', '42/'], D).total, 37);
// Import exam pack: values that break the rules are blanked and counted; DD codes get their standard spelling.
(function () {
  const r = A.importPack({ name: ' Test ', sections: [
    { type: 'E', disc: 'DMT', routines: [{ title: 'R1', video: 'https://drive.google.com/file/d/abcdefghijk/view', panel: { ded: [3, 9], land: 4 } }] },
    { type: 'DD', disc: 'TRP', tol: 9, routines: [{ panel: { codes: ['821<'], dd: [15], total: 15 }, skills: 1 }] }] }, D);
  eq('Import: name, sections and default tolerance', [r.pack.name, r.pack.sections.length, r.pack.sections[1].tol], ['Test', 2, 1]);
  eq('Import: bad deduction and landing blanked', [r.pack.sections[0].routines[0].panel.ded, r.pack.sections[0].routines[0].panel.land, r.blanked], [[3, null], null, 2]);
  eq('Import: DD code canon and untitled routine', [r.pack.sections[1].routines[0].panel.canon[0], r.pack.sections[1].routines[0].title], [A.canonCode('TRP', '821<', D), 'Routine 1']);
  eq('Import: not a pack', A.importPack({ foo: 1 }, D).error, 'That file isn\'t an exam pack.');
  eq('Import: section without a discipline', !!A.importPack({ sections: [{ type: 'E' }] }, D).error, true);
})();
// Odd half twists are forward skills: no backward bonus (§17.1.6.1). Values as in a GA Advanced Silver answer sheet.
eq('DD values: forward skills (odd half twists) get no backward bonus',
  A.ddValues('TRP', ['12001<', '12101o', '12001o', '831<', '821<', '813<', '803<', '811<', '801<', '822/'], D),
  { dd: [20, 20, 17, 17, 15, 17, 15, 15, 13, 17], total: 166 });

// Video links
eq('video: Drive share link', V.parse('https://drive.google.com/file/d/1AbC-dEf_GhIjKlMnOp/view?usp=sharing'), { provider: 'drive', id: '1AbC-dEf_GhIjKlMnOp' });
eq('video: Drive open?id link', V.parse('https://drive.google.com/open?id=1AbCdEfGhIjKlMnOpQ'), { provider: 'drive', id: '1AbCdEfGhIjKlMnOpQ' });
eq('video: bare file ID', V.parse('1AbCdEfGhIjKlMnOpQrStUvWx').provider, 'drive');
eq('video: direct https file (R2 later)', V.parse('https://media.example.com/r1.mp4'), { provider: 'url', id: 'https://media.example.com/r1.mp4' });
eq('video: junk refused', [V.parse('hello'), V.parse('http://x.com/a.mp4'), V.parse('')], [null, null, null]);
eq('video: Drive preview player', /src="https:\/\/drive\.google\.com\/file\/d\/1AbCdEfGhIjKlMnOpQ\/preview"/.test(V.embedHtml({ provider: 'drive', id: '1AbCdEfGhIjKlMnOpQ' })), true);
eq('video: bad stored values make no markup', [/<iframe|<video/.test(V.embedHtml({ provider: 'drive', id: '"><script>' })), /<video/.test(V.embedHtml({ provider: 'url', id: 'javascript:x' }))], [false, false]);
eq('video: link round trip', V.parse(V.link({ provider: 'drive', id: '1AbCdEfGhIjKlMnOpQ' })), { provider: 'drive', id: '1AbCdEfGhIjKlMnOpQ' });

// CSV
eq('csv: quotes, commas, formula injection', A.csv([['a,b', 'say "hi"', '=SUM(A1)', '-0.2', 3]]), '"a,b","say ""hi""",\'=SUM(A1),-0.2,3\r\n');
eq('course codes typed loosely', A.normCourseCode(' abcd-23 45 '), 'ABCD2345');

// Practice marking on the phone agrees with the Worker
const src = fs.readFileSync(path.join(__dirname, '..', 'tools', 'sporttech-proxy', 'worker.js'), 'utf8').replace('export default', 'var worker =');
const W = vm.createContext({ Response, Headers, URL, JSON, Date, Math, console, crypto, Uint8Array, Intl });
vm.runInContext(src, W);
let seed = 7; const rnd = n => { seed = (seed * 16807) % 2147483647; return seed % n; };
const pick = a => a[rnd(a.length)];
let agree = 0, tries = 0;
for (let t = 0; t < 300; t++) {
  const disc = pick(['TRP', 'DMT', 'TUM']), type = pick(['E', 'DD']), max = A.SKILLS[disc], skills = rnd(3) ? max : 1 + rnd(max);
  const s = { id: 'sect', type, disc, title: 'S', tol: rnd(3), practice: false };
  let r;
  if (type === 'E') {
    const nums = () => Array.from({ length: skills }, () => rnd(5) ? rnd(6) : null);
    r = { id: 'rout', title: 'R', skills, panel: { ded: nums(), tol: Array.from({ length: skills }, () => rnd(3)), land: skills === max ? pick([0, 1, 2, 3, 5, 10, null]) : null, landTol: rnd(3) } };
    s.routines = [r];
    const a = { e: nums(), land: pick([0, 1, 2, 3, 5, 10, null]) };
    const mine = A.markRoutine(s, r, a), theirs = JSON.parse(JSON.stringify(W.markRoutine(s, r, a)));
    tries++; if (JSON.stringify(mine) === JSON.stringify(theirs)) agree++; else if (tries - agree < 3) console.log(JSON.stringify(mine), '\n', JSON.stringify(theirs));
  } else {
    const codesFor = () => Array.from({ length: skills }, () => pick(disc === 'TUM' ? ['22/', '^', 'F', '(', '2-/', ''] : ['42/', '40o', '801<', '811/', '802/', '01 (seat)', '']));
    const pc = codesFor(), jc = codesFor();
    r = { id: 'rout', title: 'R', skills, panel: { codes: pc, canon: pc.map(c => A.canonCode(disc, c, D)), dd: pc.map(() => rnd(4) ? rnd(30) : null), total: rnd(4) ? rnd(100) : null } };
    s.routines = [r];
    const a = { codes: jc, canon: jc.map(c => A.canonCode(disc, c, D)), dd: jc.map(() => rnd(30)), total: rnd(100) };
    const mine = A.markRoutine(s, r, a), theirs = JSON.parse(JSON.stringify(W.markRoutine(s, r, a)));
    tries++; if (JSON.stringify(mine) === JSON.stringify(theirs)) agree++; else if (tries - agree < 3) console.log(JSON.stringify(mine), '\n', JSON.stringify(theirs));
  }
}
eq('practice marking on the phone matches the Worker (300 random routines)', agree, tries);

// Item analysis
const item = (label, hit, judge) => ({ kind: 'ded', label, panel: 2, tol: 1, judge, diff: judge - 2, hit });
const judge = (sub, hits) => ({ submittedAt: sub ? '2026-12-07' : null, sections: [{ title: 'A', practice: false, routines: [{ id: 'r1', title: 'R1', items: [item('Skill 1', hits[0], 2), item('Skill 2', hits[1], 5)] }] },
  { title: 'P', practice: true, routines: [{ id: 'p1', title: 'P1', items: [item('Skill 1', true, 2)] }] }] });
const ia = A.itemAnalysis([judge(true, [true, false]), judge(true, [true, false]), judge(true, [false, true]), judge(false, [false, false])]);
eq('item analysis: submitted judges only, practice left out', ia.map(m => [m.label, m.hits, m.n, m.rate, m.flag]), [['Skill 1', 2, 3, 67, false], ['Skill 2', 1, 3, 33, true]]);
eq('item analysis: judges\' average (tenths)', ia[1].mean, 5);

// Judge list for a restricted course
const ros = A.parseRoster('Name\tGA number\tEmail\nJo Judge\t12345\tJO@Club.org\nSmith, Sam, sam@club.org.au\nKim Lee\nX Y, bad@\nDup, 12345\n\n  Ava Ng; 98765  \nM-12 Only');
eq('list: spreadsheet (tabs), commas and semicolons; heading row skipped', ros.list, [{ name: 'Jo Judge', no: '12345', email: 'jo@club.org' }, { name: 'Smith Sam', no: '', email: 'sam@club.org.au' }, { name: 'Ava Ng', no: '98765', email: '' }]);
eq('list: lines without a number or email, bad emails and no name are reported', ros.bad, ['Kim Lee', 'X Y, bad@', 'M-12 Only']);
eq('list: the same number twice is reported', ros.dupes, ['Dup, 12345']);
eq('list: shown back one judge per line', A.rosterText(ros.list), 'Jo Judge, 12345, jo@club.org\nSmith Sam, sam@club.org.au\nAva Ng, 98765');
eq('list: reads back what it shows', A.parseRoster(A.rosterText(ros.list)).list, ros.list);

// Content-Security-Policy on both pages: requests only to the Worker in js/judgle-sporttech.js, only this site's scripts
{ const proxy = fs.readFileSync(path.join(__dirname, '..', 'js', 'judgle-sporttech.js'), 'utf8').match(/DEFAULT_PROXY = '([^']+)'/)[1];
  ['assess.html', 'assess-admin.html'].forEach(function (page) {
    const html = fs.readFileSync(path.join(__dirname, '..', page), 'utf8');
    const csp = (html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/) || [])[1] || '';
    const dir = n => ((csp.split(';').map(x => x.trim()).find(x => x.startsWith(n + ' ')) || '').split(/\s+/).slice(1));
    eq(page + ': CSP sends requests only to this site and the Worker (DEFAULT_PROXY)', dir('connect-src'), ["'self'", proxy.replace(/\/+$/, '')]);
    eq(page + ': CSP runs only this site\'s scripts', dir('script-src'), ["'self'"]);
    eq(page + ': no inline scripts or handlers (the CSP would block them)', /<script(?![^>]*\bsrc=)[^>]*>|\son[a-z]+="/i.test(html), false);
  }); }

console.log(pass + ' assessment tests passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
