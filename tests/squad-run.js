/* Squad rule tests. Run: node tests/squad-run.js
   Made-up athletes only: who is in the real squad is private, so no real squad names here.
   1. Reading the squad list, typed or pasted.   2. Finding each athlete's results.   3. Which routines count, the usual score, gaps, places.
   4. The results books: the Australian trampoline routines counted here are the ones Event Analysis counts. (An athlete who changed country
      keeps the routines from before too, so only the ones entered as AUS are compared.) */
const fs = require('fs'), path = require('path');
const S = require('../js/squad-rules.js'), L = require('../js/selectors-rules.js'), R = require('../js/analysis-rules.js'), A = require('../js/athlete-rules.js');
let pass = 0, fail = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : fail++;
  if (!ok) console.log('FAIL ' + name + '\n   got  ' + JSON.stringify(got) + '\n   want ' + JSON.stringify(want));
}

/* ---------- the list ---------- */
const names = t => S.parseList(t).athletes.map(a => a.n + (a.g ? ' ' + a.g : ''));
eq('list: typed, with headings', names('Men\nAl Example\nBo Mid-Sample\n\nWomen:\n Cy  De Test '), ['Al Example M', 'Bo Mid-Sample M', 'Cy De Test F']);
eq('list: no headings', names('Al Example\nCy Test'), ['Al Example', 'Cy Test']);
eq('list: a table copied with tabs', S.parseList('Senior Men\nNAME\tCLUB\tSTATE\nAl Example\tSometown Gymnastics & Aquatic Centre\tNSW\nSenior Women\nName Club State\nCy Test\tGSA T-Jets\tSA'), { athletes: [{ n: 'Al Example', g: 'M' }, { n: 'Cy Test', g: 'F' }], left: [] });
eq('list: a table copied a cell at a time', S.parseList('Senior Men\nNAME\nCLUB\nSTATE\nAl Example\nSometown Youth Club\nVIC'), { athletes: [{ n: 'Al Example', g: 'M' }], left: ['Sometown Youth Club'] });
eq('list: bullets, numbers, clubs after the name, repeats', names('\u2022 Al Example \u2013 Sometown Gym\n2. Bo Sample (Sometown)\n- Cy Test, QLD\nExample Al'), ['Al Example', 'Bo Sample', 'Cy Test']);
eq('list: one word, or anything with a number, is left out and shown', S.parseList('Madonna\nAthlete 7\nAl Example').left, ['Madonna', 'Athlete 7']);
eq('list: back to text and read again', S.parseList(S.listText([{ n: 'Cy Test', g: 'F' }, { n: 'Al Example', g: 'M' }, { n: 'Di Nobody', g: '' }])).athletes.map(a => a.n + a.g), ['Al ExampleM', 'Cy TestF', 'Di NobodyF']);

/* ---------- made-up athletes ---------- */
// one routine: [total, DD, ToF, E, HD, skills]
const X = (n, kind, [mark, dd, tof, e, hd, el]) => ({ n, kind, mark: mark * 1000, dd: dd * 10, tof: tof * 1000, e: e * 10, hd: hd * 100, elements: el == null ? 10 : el, need: 10, complete: el == null || el >= 10 });
const rec = (date, title, o, list) => Object.assign({ disc: 'TRP', phase: 'Q', stageKind: 0, stage: 'Qualification', senior: true, single: false, team: false, aid: 'a', comp: { id: 1, title: 'Senior' },
  source: { kind: 'intl', div: 'SEN' }, event: { id: title, title, date, overseas: /World/.test(title), world: /World/.test(title) }, athlete: { name: 'Al Example', gender: 'M' } }, o, { routines: list.map(r => X(...r)) });
const P = (name, yob, records, o) => { const w = name.split(' '); return Object.assign({ key: name.toLowerCase() + '|' + (yob || ''), name, given: w.slice(0, -1).join(' '), surname: w[w.length - 1], yob, gender: 'M', nations: ['AUS'], alp: true, records }, o); };
const wc = rec('2026-03-01', 'World Cup Sometown 2026', {}, [[1, 0, [58, 17, 16.5, 15.5, 9]], [2, 0, [20, 6, 6, 5, 3, 4]], [3, 6, [59, 17.2, 16.6, 16, 9.2]]]);
const clubs = rec('2026-09-17', 'National Clubs 2026', {}, [[1, 0, [56, 15, 16.5, 15.7, 8.8]], [2, 0, [60, 17.4, 16.8, 16.6, 9.2]]]);
const clubsF = rec('2026-09-17', 'National Clubs 2026', { phase: 'F', stageKind: 3, stage: 'Final' }, [[1, 3, [61, 17.6, 17, 17.2, 9.2]]]);
const old = rec('2025-09-01', 'World Cup Otherton 2025', {}, [[1, 0, [55, 15, 16, 15.5, 8.5]], [2, 0, [56, 15, 16, 16, 9]], [3, 6, [57, 15, 17, 16, 9]]]);
const young = rec('2026-05-01', 'Somestate Champs 2026', { senior: false, source: { kind: 'intl', div: 'J17' } }, [[1, 0, [45, 4, 16, 16, 9]], [2, 0, [54, 13, 16, 16, 9]]]);
const levels = rec('2026-05-01', 'Somestate Champs 2026', { source: { kind: 'level', level: 8 } }, [[1, 0, [70, 20, 17, 18, 9.5]]]);
const dmt = Object.assign(rec('2026-05-01', 'Somestate Champs 2026', {}, [[1, 0, [70, 20, 17, 18, 9.5]]]), { disc: 'DMT' });
const al = P('Al Example', 2004, [old, wc, young, levels, dmt, clubs, clubsF]);

/* ---------- finding them ---------- */
const people = [al, P('Alan Exemple', 2001, [wc]), P('Bo Sample', 2003, [wc]), P('Al Example', 1990, [dmt], { key: 'al example|1990' }), P('Cy Test', 2002, [wc], { nations: ['NZL'], alp: false })];
const f = (a, ns, ps) => { const r = S.find(ps || people, a, ns); return [r.person && r.person.yob, r.joined, r.twins, r.near.map(p => p.name)]; };
eq('find: by name, in any order of words', [f({ n: 'Al Example' }), f({ n: 'EXAMPLE Al' })], [[2004, 1, false, []], [2004, 1, false, []]]);
eq('find: a typo offers the nearest name', f({ n: 'Bo Sampel' }), [null, 0, false, ['Bo Sample']]);
eq('find: nobody', f({ n: 'Zed Nobody' }), [null, 0, false, []]);
eq('find: another country\u2019s athlete is not ours', f({ n: 'Cy Test' }), [null, 0, false, []]);
eq('find: the record an editor picked, also after a merge', [f({ n: 'Bob Samples', k: 'bo sample|2003' }), f({ n: 'Bob Samples', k: 'bob|1' }, [], [P('Bo Sample', 2003, [wc], { mergedFrom: [{ key: 'bob|1' }] })])], [[2003, 1, false, []], [2003, 1, false, []]]);
const split = [P('Di Split', 2005, [wc]), P('Di Split', null, [clubs, clubsF], { key: 'di split|sometown' })];
eq('find: a record with no year of birth is read together with the other', [f({ n: 'Di Split' }, [], split), S.find(split, { n: 'Di Split' }).person.records.length], [[2005, 2, false, []], 3]);
eq('find: unless an editor said they are not the same', f({ n: 'Di Split' }, [['di split|2005', 'di split|sometown']], split), [null, 1, true, []]);
eq('find: different years of birth are different people', f({ n: 'Di Split' }, [], [P('Di Split', 2005, [wc, clubs]), P('Di Split', 1999, [wc], { key: 'di split|1999' })]), [2005, 1, true, []]);

/* ---------- which routines count ---------- */
const year = { from: '2026-01-01' }, rows = S.routines(al, year);
eq('routines: international trampoline from the period, oldest first', rows.map(r => r.v.total + (r.complete ? '' : ' cut short') + ' ' + r.round), ['58 Qualification', '20 cut short Qualification', '59 Semi-final', '54 Qualification', '56 Qualification', '60 Qualification', '61 Final']);
eq('routines: World Cups and Worlds only', S.routines(al, { from: '2026-01-01', intl: true }).map(r => r.v.total), [58, 20, 59]);
eq('routines: the year before stops where this one starts', S.routines(al, { from: '2025-01-01', to: '2026-01-01' }).length, 3);
eq('routines: the objective score is DD + ToF + HD', rows[0].v.obj, 42.5);

/* ---------- the usual score ---------- */
const u = S.usual(rows);
eq('usual: the middle of the complete routines, part by part', [u.n, u.v.total, u.v.dd, u.v.tof, u.v.e, u.v.hd], [6, 58.5, 17.1, 16.55, 16, 9.1]);
eq('usual: what there is when there are fewer, nothing when none was complete', [S.usual(rows.slice(0, 3)).v.total, S.usual(rows.slice(0, 3)).n, S.usual(rows.slice(1, 2)), S.usual([])], [58.5, 2, null, null]);
eq('usual: more routines at the same level don\u2019t raise it', S.usual(rows.concat(rows)).v.total, 58.5);

/* ---------- against an event ---------- */
const field = [[62, 61], [60, 60], [58, 57], [55, null], [50, null]].map(([q, s], i) => [].concat({ ev: 'w', who: 'w' + i, aus: false, disc: 'TRP', group: 'SEN', sex: 'M', round: 'Q1', semi: s != null, fin: i < 2, single: true, top: true, complete: true, v: { total: q, obj: q - 16, dd: q / 4, tof: 17, e: 16, hd: 9 } },
  s != null ? { ev: 'w', who: 'w' + i, aus: false, disc: 'TRP', group: 'SEN', sex: 'M', round: 'Q2', semi: true, fin: i < 2, single: true, top: true, complete: true, v: { total: s, obj: s - 16, dd: s / 4, tof: 17, e: 16, hd: 9 } } : [])).flat();
const lv = S.level(field), r = S.row(rows, S.routines(al, { from: '2025-01-01', to: '2026-01-01' }), lv);
eq('level: what it took, and how many got through', [lv.v.total, lv.n], [{ semi: 58, fin: 60 }, { semi: 3, fin: 2 }]);
eq('row: gaps, completion and the change on the year before', [r.semi, r.fin, r.done, r.started, r.change], [0.5, -1.5, 6, 7, 2.5]);
eq('row: the best routine beside it, and whether it would have got through', [r.best, r.bestSemi, S.row(rows.slice(3, 4), null, lv).bestSemi], [61, true, false]);
eq('row: the part furthest from the semi-finalists', [r.parts.map(p => p.id + ' ' + p.semi), r.short], [['dd 2.35', 'tof -0.45', 'e 0', 'hd 0.1'], 'tof']);
eq('row: where the usual score would have placed', r.place, { place: 3, of: 5 });
const thin = S.row(rows.slice(0, 3), S.routines(al, { from: '2025-01-01', to: '2026-01-01' }), lv), none = S.row([], null, lv);
eq('row: no change shown from fewer than three routines', [thin.change, thin.semi], [null, 0.5]);
eq('row: no results', [none.usual, none.best, none.bestSemi, none.semi, none.short, none.place, none.started], [null, null, false, null, null, null, 0]);
const toFinal = S.level(field.filter(x => x.round === 'Q1').map(x => ({ ...x, semi: false }))), straight = S.row(rows, null, toFinal);
eq('an event that went straight to a final: compared with the finalists', [toFinal.v.total, straight.semi, straight.fin, straight.to, straight.short === straight.parts.filter(p => p.fin < 0).sort((a, b) => a.fin - b.fin)[0].id, r.to], [{ semi: null, fin: 60 }, null, -1.5, 'fin', true, 'semi']);
eq('in a few numbers: everyone in the squad is counted', S.headline([r, thin, none]), { n: 3, semi: 2, fin: 0 });
eq('events: newest first, the best of each, how far and the place', S.events(rows, { 'World Cup Sometown 2026': { '1|a': 17 } }).map(e => [e.ev, e.best, e.done + '/' + e.started, e.got, e.place]),
  [['National Clubs 2026', 61, '3/3', 'Final', null], ['Somestate Champs 2026', 54, '1/1', 'Qualification', null], ['World Cup Sometown 2026', 59, '2/3', 'Semi-final', 17]]);
eq('periods', [S.period('12m', '2027-01-01'), S.period('cycle', '2027-01-01')], [{ from: '2026-01-01', before: ['2025-01-01', '2026-01-01'] }, { from: L.CYCLE_FROM, before: null }]);

/* ---------- the results books ---------- */
const books = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/events/index.json'), 'utf8')), models = books.map(e => JSON.parse(fs.readFileSync(path.join(__dirname, '../data/events/' + e.id + '.json'), 'utf8')));
const all = A.analyse(models, { meta: books.map(e => ({ id: e.id, host: 'Other' })) }).people.filter(p => p.nations.indexOf('AUS') > -1);
const key = x => x.map(v => v.join('|')).sort().join('\n'), mine = all.flatMap(p => S.routines(Object.assign({}, p, { records: p.records.filter(r => r.athlete.nation === 'AUS') }), {}).map(q => [q.ev, q.who, q.v.total, q.v.obj, q.complete]));
const theirs = books.flatMap((e, i) => R.pick(R.routines(models[i], Object.assign({ host: 'Other' }, e)), { disc: 'TRP', who: 'aus' }).map(q => [q.ev, q.who, q.v.total, q.v.obj, q.complete]));
eq('results books: the same Australian routines as Event Analysis', [mine.length === theirs.length, mine.length > 90, key(mine) === key(theirs)], [true, true, true]);

/* ---------- the check behind the usual score (tools/selectors-check) ---------- */
{
  const C = require('../tools/selectors-check/check.js'), at = (who, date, totals, ok) => totals.map(total => ({ ev: date, date, who, sex: 'M', aus: false, round: 'Q1', ok: ok !== false, v: { total } }));
  const got = C.pairs([].concat(at('a', '2025-03-01', [50, 54]), at('a', '2025-09-01', [55]), at('a', '2026-02-01', [53.5, 40]), at('a', '2026-09-15', [60]), at('b', '2025-09-01', [50, 51]), at('b', '2026-02-01', [52])));
  eq('guides check: needs three routines from the year before', got.map(p => [p.who, p.date, p.now]), [['a', '2026-02-01', 53.5]]);
  eq('guides check: each guide', [got[0].g.median, got[0].g.best, got[0].g.second, got[0].g.best3, got[0].g.last, got[0].g.best5], [54, 55, 54, 53, 55, null]);
  eq('guides check: reached it, or not', ['best', 'best3'].map(id => C.score(got, id).reached), [0, 1]);
  eq('guides check: names match in any order, with or without accents', [C.nameOf({ given: 'Zoé', surname: "O'NEIL" }), C.nameOf({ given: "O'Neil", surname: 'Zoe' })].map((x, i, l) => x === l[0]), [true, true]);
}

console.log(pass + ' squad tests passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
