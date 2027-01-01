/* Event Analysis rule tests. Run: node tests/analysis-run.js
   1. Made-up events: which routines count, groups, Australians, finalists, penalties.
   2. The results books: the Nanjing 2026 numbers, and the real semi-final and final cut-offs at the Worlds, checked by hand on
      1 January 2027 (a second program read the files directly). */
const fs = require('fs'), path = require('path');
const R = require('../js/analysis-rules.js'), A = require('../js/athlete-rules.js');
let pass = 0, fail = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : fail++;
  if (!ok) console.log('FAIL ' + name + '\n   got  ' + JSON.stringify(got) + '\n   want ' + JSON.stringify(want));
}

/* ---------- made-up events ---------- */
// comps: [[title, discipline, [[stage kind, [[athlete name, country or club, [frames]]]]]]]
// frame: 'DNS' or [skills, DD, E, HD, ToF, penalty]
function event(name, date, comps) {
  const M = { Event: { Title: name, StartDate: date + 'T00:00:00Z', UUID: 'u' }, Competitions: {}, Stages: {}, Groups: {}, Performances: {}, Frames: {}, Athletes: {} };
  let n = 0; const who = {};
  comps.forEach(([title, disc, stages]) => {
    const c = ++n; M.Competitions[c] = { ID: c, Title: title, Discipline: disc, Stages: [] };
    stages.forEach(([kind, perfs]) => {
      const s = ++n; M.Competitions[c].Stages.push(s); M.Stages[s] = { ID: s, Kind: kind, Groups: [s] }; M.Groups[s] = { Performances: [] };
      perfs.forEach(([athlete, rep, frames]) => {
        if (!who[athlete]) { who[athlete] = ++n; M.Athletes[n] = { GivenName: athlete, Surname: 'Test', Representing: rep }; }
        const p = ++n; M.Groups[s].Performances.push(p); M.Performances[p] = { Athletes: [who[athlete]], Frames: [] };
        frames.forEach(f => { const id = ++n; M.Performances[p].Frames.push(id);
          if (f === 'DNS') { M.Frames[id] = { State: 3, SubState: 1 }; return; }
          const [sk, dd, e, hd, tof, pen] = f; M.Frames[id] = { State: 3, SubState: 0, NElements: sk, DifficultyT_G: Math.round(dd * 10), ETotalT_G: Math.round(e * 10), Displacement_G: Math.round((hd || 0) * 100), TimeTMS_G: Math.round((tof || 0) * 1000),
            MarkTTT_G: Math.round((dd + e + (hd || 0) + (tof || 0) - (pen || 0)) * 1000) }; });
      });
    });
  });
  return M;
}
const full = (dd, tof) => [10, dd, 15, 9.2, tof];
const wcEv = { id: 'wc', name: 'FIG Trampoline World Cup Testville 2026 (Some Cup)', begin: '2026-05-01', host: 'Other', skills: 'estimated' };
const wc = R.routines(event(wcEv.name, wcEv.begin, [
  ['Senior Men TRP', 0, [
    [0, [['Al', 'AUS', [full(16, 16), full(17, 17)]], ['Bo', 'NZL', [full(14, 15), [6, 9, 9, 5, 9]]], ['Cy', 'GBR', ['DNS', full(18, 18)]]]],
    [6, [['Cy', 'GBR', [full(18.5, 17.9)]]]],
    [3, [['Cy', 'GBR', [full(19, 18.1)]], ['Al', 'AUS', [full(17, 17.2)]]]],
    [5, [['Bo', 'NZL', [full(14, 15.2)]]]]]],
  ['Junior U17 Women TRP', 0, [[0, [['Di', 'AUS', [full(0, 15), full(10, 14)]], ['Ed', 'USA', [full(0, 15.5), full(12, 14.6)]]]]]],
  ['Senior Women DMT', 2, [[0, [['Fi', 'AUS', [[2, 6, 18.5, 0, 0, 0.6], [1, 3, 8, 0, 0]]], ['Gi', 'USA', [[2, 7, 18, 0, 0], [2, 7.4, 18.2, 0, 0, 0.2]]]]]]],
  ['Senior Men SYN', 1, [[0, [['Al', 'AUS', [full(10, 16)]]]]]]
]), wcEv);
const men = { disc: 'TRP', sex: 'M', group: 'SEN' };
eq('senior qualification: both routines count, DNS doesn\'t', R.completion(R.pick(wc, { ...men, round: 'Q1' })), { done: 4, started: 5, pct: 80 });
eq('only complete routines give numbers', R.describe(R.pick(wc, { ...men, round: 'Q1' }), 'dd').vals, [14, 16, 17, 18]);
const lined = R.lineUp([{ lo: 50, hi: 62, at: 59 }, { lo: 14, hi: 20, at: 18 }, { lo: 15, hi: 16, at: 17 }], 200), edge = (q, k) => [lined.x + (q.lo - q.at) * k, lined.x + (q.hi - q.at) * k];
eq('graphs lined up on one value: everything fits, and each uses the width it can', [[{ lo: 50, hi: 62, at: 59 }, lined.k[0]], [{ lo: 14, hi: 20, at: 18 }, lined.k[1]], [{ lo: 15, hi: 17, at: 17 }, lined.k[2]]].map(q => edge(...q)).map(q => q[0] >= -0.001 && q[1] <= 200.001 && (Math.abs(q[0]) < 0.001 || Math.abs(q[1] - 200) < 0.001)), [true, true, true]);
eq('graphs lined up: nothing to spread out', R.lineUp([{ lo: 5, hi: 5, at: 5 }], 100), { x: 50, k: [1] });
eq('Qualification 2, finals and team finals are kept apart', ['Q2', 'F', 'T'].map(r => R.describe(R.pick(wc, { ...men, round: r }), 'dd').vals), [[18.5], [17, 19], [14]]);
eq('ages 11-21: the 1st routine is left out', R.describe(R.pick(wc, { disc: 'TRP', group: 'JU17', round: 'Q1' }), 'tof').vals, [14, 14.6]);
eq('finalists: their qualification routines', R.describe(R.pick(wc, { ...men, round: 'Q1', who: 'fin' }), 'dd').vals, [16, 17, 18]);
eq('Australians and the rest of the world', ['aus', 'world'].map(w => R.describe(R.pick(wc, { ...men, round: 'Q1', who: w }), 'dd').vals), [[16, 17], [14, 18]]);
eq('double mini: penalty worked out from the pass total, one-skill pass left out', R.describe(R.pick(wc, { disc: 'DMT' }), 'pen').vals, [0, 0.2, 0.6]);
eq('double mini has no ToF or HD', [R.describe(R.pick(wc, { disc: 'DMT' }), 'tof'), R.describe(R.pick(wc, { disc: 'DMT' }), 'hd')], [null, null]);
eq('synchro is never read', [...new Set(wc.map(r => r.disc))].sort(), ['DMT', 'TRP']);

const ausEv = { id: 'nc', name: 'AUS National Clubs 2026', begin: '2026-09-17', host: 'Australia' };
const nc = R.routines(event(ausEv.name, ausEv.begin, [
  ['Junior U17 Women TRP', 0, [[0, [['Hi', 'Sky Club', [full(0, 15), full(9, 13.8)]], ['Jo', 'NZL', [full(0, 15), full(11, 14)]]]]]],
  ['Level 7 Women TRP', 0, [[0, [['Ky', 'Sky Club', [full(0, 14), full(8, 13)]]]]]], ['Level 7A Women TRP', 0, [[0, [['Li', 'Sky Club', [full(0, 14), full(8.5, 13.2)]]]]]],
  ['Level 8 Women TRP', 0, [[0, [['My', 'Sky Club', [full(9, 14), full(9.5, 14.2)]]]]]],
  ['Youth U13 Men TRP', 0, [[0, [['No', 'Sky Club', [full(7, 13)]]]]]]
]), ausEv);
eq('Australian event: groups in order, levels after the age groups', R.groupsIn(nc).map(R.groupLabel), ['11-12', '15-16', 'Level 7', 'Level 7A', 'Level 8']);
eq('Level 7: 2nd routine; Level 8: both; one-routine competition: that routine', ['L7', 'L8', 'Y13'].map(g => R.describe(R.pick(nc, { group: g }), 'dd').vals), [[8], [9, 9.5], [7]]);
eq('Australian event: a visiting country isn\'t Australian', R.pick(nc, { group: 'JU17' }).map(r => r.aus), [true, false]);

// Australia against the world: the world never includes Australians; ahead of = share beaten, a tie is half
const vs = R.against(nc, wc, R.measure('TRP', 'dd'), 'median');
eq('v world: only age groups both have', vs.map(x => x.group), ['JU17']);
eq('v world: numbers', vs.map(x => [x.aus.median, x.world.median, x.gap, x.ahead]), [[9, 12, -3, 0]]);
const same = R.against(R.pick(wc, { ...men, round: 'Q1' }), R.pick(wc, { ...men, round: 'Q1' }), R.measure('TRP', 'dd'), 'mean');
eq('v world at the same event: average, and ahead of half the field', same.map(x => [x.aus.mean, x.world.mean, x.gap, x.ahead]), [[16.5, 16, 0.5, 50]]);
const penV = R.against(R.pick(wc, { disc: 'DMT' }), R.pick(wc, { disc: 'DMT' }), R.measure('DMT', 'pen'), 'median');
eq('landing penalty: always an average, and lower is better', penV.map(x => [R.fmt(R.shown(x.aus, R.measure('DMT', 'pen'), 'median')), R.fmt(R.shown(x.world, R.measure('DMT', 'pen'), 'median')), x.ahead]), [['0.60', '0.10', 0]]);

/* ---------- what it took to get through: 75%, semi-final, final ---------- */
// Eight seniors: two routines each in Q1 (the better one counts), six to Qualification 2, three to the final on that score alone.
const lvEv = { id: 'lv', name: 'FIG Trampoline World Cup Cutville 2026', begin: '2026-03-01', host: 'Other' };
const nat = ['CHN', 'CHN', 'GBR', 'USA', 'AUS', 'JPN', 'FRA', 'NZL'];
const lvRows = R.routines(event(lvEv.name, lvEv.begin, [
  ['Senior Men TRP', 0, [
    [0, nat.map((c, i) => ['A' + i, c, [full(18 - i, 17), full(10 - i / 10, 16)]])],
    [6, [0, 1, 2, 3, 4, 6].map(i => ['A' + i, nat[i], [full(17 - i, 16.5 - i / 10)]])],        // A5 kept out by a country limit: A6 went instead
    [3, [0, 2, 4].map(i => ['A' + i, nat[i], [full(19, 17)]])]]],
  ['Junior U17 Men TRP', 0, [
    [0, nat.slice(0, 5).map((c, i) => ['B' + i, c, [full(0, 15), full(12 - i, 15)]])],
    [3, nat.slice(0, 2).map((c, i) => ['B' + i, c, [full(12, 15)]])]]],
  ['Senior Men DMT', 2, [
    [0, [['C0', 'AUS', [[2, 9, 18, 0, 0], [2, 8, 18, 0, 0]]], ['C1', 'USA', [[2, 7, 18, 0, 0, 0.9], [2, 7, 17, 0, 0]]], ['C2', 'GBR', [[2, 6, 17, 0, 0, 1.2], [2, 6, 17, 0, 0]]]]],
    [3, [['C0', 'AUS', [[2, 9, 18, 0, 0]]], ['C1', 'USA', [[2, 9, 18, 0, 0]]]]]]]
]), lvEv);
const lvOf = (f, id, round) => (({ semi, fin, nSemi, nFin, semiCut, finCut }) => [R.fmt(semi), R.fmt(fin), nSemi, nFin, semiCut, finCut])(R.levels(R.pick(lvRows, f), R.measure(f.disc, id), round));
const snr = { disc: 'TRP', sex: 'M', group: 'SEN' }, jnr = { disc: 'TRP', sex: 'M', group: 'JU17' }, dmt = { disc: 'DMT', sex: 'M', group: 'SEN' };
eq('levels: Total is the lowest score that got through, the better Q1 routine and the Q2 routine', lvOf(snr, 'total', 'Q1'), ['53.20', '53.30', 6, 3, true, true]);
eq('levels: DD is what three in four of them reached', lvOf(snr, 'dd', 'Q1'), ['14.25', '14.00', 6, 3, false, false]);
eq('levels: in Qualification 2 only the final is left, in the final neither', [lvOf(snr, 'total', 'Q2').slice(0, 2), lvOf(snr, 'total', 'F').slice(0, 2)], [['-', '53.30'], ['-', '-']]);
eq('levels: two routines added up have no single cut-off, so Total is three in four too', lvOf(jnr, 'total', 'Q1'), ['-', '50.45', 0, 2, false, false]);
eq('levels: a landing penalty counts the other way (three in four had no more than this)', lvOf(dmt, 'pen', 'Q1'), ['-', '0.23', 0, 2, false, false]);
eq('levels: 75% is the upper quarter mark, the lower one for a penalty', [R.levels(R.pick(lvRows, jnr), R.measure('TRP', 'dd'), 'Q1').p75, R.levels(R.pick(lvRows, dmt), R.measure('DMT', 'pen'), 'Q1').p75], [11, 0]);
const sumLv = R.summary(lvRows, [lvEv], { disc: 'TRP', round: 'Q1', who: 'aus', group: 'SEN' })[0].sexes.M;
eq('levels in the table come from the whole field, even when only Australians are shown', [sumLv.completion.started, R.fmt(sumLv.levels.total.semi)], [2, '53.20']);
const tr = R.trend(R.pick(lvRows, snr), R.measure('TRP', 'total'), 'Q1');
eq('trends: everyone, Australians and the levels', [tr.all.n, tr.aus.n, R.fmt(tr.semi), R.fmt(tr.fin), tr.nSemi, tr.nFin], [16, 2, '53.20', '53.30', 6, 3]);

/* ---------- a team final that scores the same as a qualification routine ---------- */
const twinEv = { id: 'tw', name: 'World Championships 2026', begin: '2026-11-04', host: 'Other' };
const twin = f => R.routines(event(twinEv.name, twinEv.begin, [['Senior Women TRP', 0, [[0, [['Sy', 'AUS', [[10, 14.2, 14.3, 9.3, 15.22], full(14, 15)]]]], [5, [['Sy', 'AUS', [f]]]]]]]), twinEv);
eq('team final with the same score and DD but another ToF is kept', R.pick(twin([10, 14.2, 14.5, 9, 15.32]), { round: 'T' }).length, 1);
eq('a team round that copies the routine is still dropped', R.pick(twin([10, 14.2, 14.3, 9.3, 15.22]), { round: 'T' }).length, 0);

/* ---------- names, sets and series ---------- */
const named = (name, begin) => ({ id: name, name, begin, host: '' });
eq('kinds of event', ['FIG Trampoline Gymnastics World Championships 2025', '2nd FIG Trampoline Gymnastics Junior World Championships 2025', '31st FIG World Age Group Competitions 2025', 'World Cup Arosa', 'The World Games Chengdu 2025', 'AUS Australian Championships 2026', 'AUS National Clubs 2026', 'AUS National Clubs Carnival 2026', 'QLD State Championships 2026']
  .map(n => R.kindOf({ name: n })), ['worlds', 'jworlds', 'wagc', 'wcup', 'games', 'agc', 'clubs', 'clubs', 'other']);
eq('short names', [[wcEv.name, '2026-05-01'], ['39th Trampoline & Tumbling World Championships Nanjing 2026', '2026-11-04'], ['AUS Australian Championships 2026', '2026-05-20'], ['QLD State Championships 2026', '2026-08-01']].map(x => R.shortName(named(x[0], x[1]))),
  ['Testville World Cup 2026', 'Worlds 2026', 'AGC 2026', 'QLD State Championships 2026']);
const all = JSON.parse(fs.readFileSync(path.join(__dirname, '../data/events/index.json'), 'utf8'));
const sets = R.worldSets(all), ev = id => all.find(e => e.id === id);
eq('world championship years: 2023 without its 16-athlete Junior Worlds', sets.slice(0, 4).map(s => s.year + ' ' + s.ids.map(i => R.kindOf(ev(i))).join('+')), ['2026 worlds+jworlds+wagc', '2025 worlds+jworlds+wagc', '2023 worlds+wagc', '2022 worlds+wagc']);
eq('over time: oldest first, WAGC and Junior Worlds together', R.seriesEvents(all, 'ages').map(e => R.shortName(e)).slice(0, 4), ['WAGC 2022', 'WAGC 2023', 'WAGC 2025', 'Junior Worlds 2025']);

eq('trends: World Cups and Worlds in date order, no Junior Worlds or World Games', R.seriesEvents(all, 'intl').filter(e => e.begin < '2026-11-30').map(e => R.shortName(e)),
  ['Worlds 2022', 'Palm Beach World Cup 2023', 'Worlds 2023', 'Baku World Cup 2024', 'Riccione World Cup 2025', 'Worlds 2025', 'Alkmaar World Cup 2026', 'Arosa World Cup 2026', 'Riccione World Cup 2026', 'Worlds 2026']);
eq('trends: AGC and National Clubs can be laid over it', R.homeEvents([...all, ausEv, { ...ausEv, name: 'AUS Australian Championships 2026' }, { ...ausEv, name: 'QLD State Championships 2026' }]).map(e => R.shortName(e)), ['National Clubs 2026', 'AGC 2026']);

/* ---------- numbers ---------- */
eq('two decimals, halves up', [15.485, 13.375, 8.95, 0, null].map(R.fmt), ['15.49', '13.38', '8.95', '0.00', '-']);
eq('gaps', [1.3, -0.2, 0.001].map(R.fmtGap), ['+1.30', '\u22120.20', '0.00']);
eq('spread', (({ n, median, min, max, q1, q3 }) => [n, median, min, max, q1, q3])(R.describe([1, 2, 3, 4, 5].map(v => ({ complete: true, v: { dd: v } })), 'dd')), [5, 3, 1, 5, 2, 4]);
eq('nothing complete: no number', R.describe([{ complete: false, v: { dd: 9 } }], 'dd'), null);

/* ---------- rule changes and notes ---------- */
const w = (d, ...names) => names.map((n, i) => named(n, d[i]));
const years = w(['2023-11-09', '2025-11-05', '2026-11-04'], 'World Championships 2023', 'World Championships 2025', 'World Championships 2026');
eq('warnings: DD and HD only when shown and only across the change', [R.warnings('TRP', years, ['dd']).length, R.warnings('TRP', years, ['hd']).length, R.warnings('TRP', years, ['tof', 'e']).length, R.warnings('TRP', years, ['total']).length,
  R.warnings('TRP', years.slice(1), ['dd']).length, R.warnings('DMT', years, ['dd']).length], [1, 1, 0, 2, 0, 0]);
eq('harsher HD: September in Australia, November at WGYM events', [ausEv, { ...ausEv, begin: '2026-09-16' }, { name: 'FIG World Cup X', begin: '2026-10-02', host: 'Other' }, { name: 'World Championships', begin: '2026-11-04', host: 'Other' }].map(R.hdNew), [true, false, false, true]);
const note = R.notes({ disc: 'TRP', round: 'Q1', who: 'all', events: [wcEv], rows: R.pick(wc, { disc: 'TRP', round: 'Q1' }) });
eq('notes: what is included', note.inc, ['Individual trampoline, the first round of qualification, complete routines only', 'Senior: both qualification routines', 'Younger age groups: the 2nd routine only',
  'Testville World Cup 2026: the results book doesn\u2019t list the skills done, so which routines were complete is a close estimate']);
eq('notes: what is not', note.not, ['Interrupted routines', 'Qualification 2, finals and team finals', '1st routines of the younger age groups, as they don\u2019t carry a full DD']);
const lvNote = R.notes({ disc: 'TRP', round: 'Q1', who: 'all', events: [wcEv], rows: R.pick(wc, { disc: 'TRP', round: 'Q1' }), levels: ['p75', 'semi', 'fin'] });
eq('notes: the levels are explained only when shown', [lvNote.inc.filter(t => /^75%|^Semi-final .*Final:/.test(t)).length, note.inc.filter(t => /75%|got through/.test(t)).length], [2, 0]);
const mail = R.emailCopy('A & B', [{ title: 'Men', head: ['Event', 'ToF'], rows: [['Worlds <1>', '16.67']] }], note);
eq('email: a table, safely written, and a plain copy', [/<table/.test(mail.html), /Worlds &lt;1&gt;/.test(mail.html), /A &amp; B/.test(mail.html), /MEN \(ToF\)\nWorlds <1>: 16\.67/.test(mail.text)], [true, true, true, true]);

/* ---------- Nanjing 2026 ---------- */
const rows = [].concat(...sets[0].ids.map(id => R.routines(JSON.parse(fs.readFileSync(path.join(__dirname, '../data/events/' + id + '.json'), 'utf8')), ev(id))));
const line = (sex, kind, group) => { const c = R.pick(rows, { disc: 'TRP', round: 'Q1', sex, group, evs: [all.find(e => R.kindOf(e) === kind && R.yearOf(e) === 2026).id] }), d = R.completion(c), t = R.describe(c, 'tof'), x = R.describe(c, 'dd');
  return [R.fmt(t.median), R.fmt(t.mean), R.fmt(x.median), R.fmt(x.mean), d.done + '/' + d.started].join(' '); };
eq('Nanjing men', [['worlds', 'SEN'], ['jworlds', 'JU17'], ['wagc', ''], ['wagc', 'Y13'], ['wagc', 'Y15'], ['wagc', 'J17']].map(x => line('M', x[0], x[1])),
  ['16.67 16.61 18.10 17.46 112/175', '15.49 15.42 13.60 13.34 52/79', '14.78 14.98 12.10 12.42 133/187', '14.24 14.00 10.60 10.43 32/41', '14.64 14.76 10.85 11.34 56/67', '15.94 15.95 15.60 15.18 45/79']);
eq('Nanjing women', [['worlds', 'SEN'], ['jworlds', 'JU17'], ['wagc', ''], ['wagc', 'Y13'], ['wagc', 'Y15'], ['wagc', 'J17']].map(x => line('F', x[0], x[1])),
  ['15.08 15.03 14.10 13.61 100/136', '14.41 14.35 10.60 10.67 42/67', '14.22 14.10 10.25 10.16 144/186', '13.38 13.47 8.75 8.80 38/45', '14.29 14.26 10.15 10.31 48/67', '14.43 14.37 11.00 10.93 58/74']);


/* ---------- the real cut-offs at the Worlds ---------- */
const cutAt = (year, sex) => { const e = all.find(x => R.kindOf(x) === 'worlds' && R.yearOf(x) === year);
  const x = R.levels(R.pick(R.routines(JSON.parse(fs.readFileSync(path.join(__dirname, '../data/events/' + e.id + '.json'), 'utf8')), e), { disc: 'TRP', sex, group: 'SEN' }), R.measure('TRP', 'total'), 'Q1');
  return [R.fmt(x.semi), R.fmt(x.fin), x.nSemi, x.nFin, x.semiCut && x.finCut].join(' '); };
eq('Worlds men: semi-final and final cut-offs', [2022, 2023, 2025, 2026].map(y => cutAt(y, 'M')), ['56.06 57.20 24 8 true', '57.66 59.67 24 8 true', '59.62 60.58 24 8 true', '58.97 62.70 24 8 true']);
eq('Worlds women: semi-final and final cut-offs', [2022, 2023, 2025, 2026].map(y => cutAt(y, 'F')), ['52.68 54.15 24 8 true', '53.17 54.29 24 8 true', '54.11 55.49 24 8 true', '53.61 55.61 24 8 true']);

eq('own scale for men and women: Total, Objective, DD and ToF only', ['total', 'obj', 'dd', 'tof', 'e', 'hd', 'pen'].map(id => R.ownScale({ id })), [true, true, true, true, false, false, false]);

/* ---------- events as named on Sporttech ---------- */
eq('World Cup names', ['FIG TRA World Cup - 53rd Nissen Cup - ID 18300', 'FIG World Cup - 51st Nissen Cup - ID 16778', 'FIG Trampoline World Cup - SANTAR\u00c9M 2023', 'WGYM Trampoline World Cup - COIMBRA 2026', 'FIG WORLD CUP 2024 COTTBUS', 'TRA World Cup Varna 2025', 'FIG World Cup DTO Alkmaar 2024']
  .map(name => R.shortName({ name, begin: '2026-06-26' }, true)), ['Arosa World Cup', 'Arosa World Cup', 'Santar\u00e9m World Cup', 'Coimbra World Cup', 'Cottbus World Cup', 'Varna World Cup', 'Alkmaar World Cup']);
eq('an AGC qualifier or trial is not the AGC', ['AUS Australian Championships 2026', 'AGC 2026', 'SA Term 1 Interclub and AGC Qualifier Trial #2 2026', 'AGC Team Trial'].map(name => R.kindOf({ name })), ['agc', 'agc', 'other', 'other']);
const plainEv = { id: 'pc', name: 'Fig World Cup 2026 Cottbus', begin: '2026-10-17', host: 'Other' };
const plain = R.routines(event('FIG Trampoline World Cup Cottbus 2026', plainEv.begin, [['Men', 0, [[0, [['Al', 'AUS', [full(16, 16), full(17, 17)]], ['Bo', 'NZL', [full(14, 15), full(15, 15)]]]], [6, [['Al', 'AUS', [full(17, 17)]]]], [3, [['Al', 'AUS', [full(17, 17.2)]]]]]]]), plainEv);
eq('a World Cup whose competition is just "Men" is read as Senior', [plain.length, [...new Set(plain.map(r => r.group))], R.levels(plain, R.measure('TRP', 'total'), 'Q1').semi], [6, ['SEN'], 58.2]);

console.log(pass + ' event analysis tests passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
