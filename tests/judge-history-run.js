/* Tests for js/judge-history-rules.js (Judge History). Made-up judges only: real panels are confidential and never in the repo.
   Run: node tests/judge-history-run.js */
const R = require('../js/judge-history-rules.js');

let pass = 0, fail = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : fail++;
  if (!ok) console.log('FAIL ' + name + '\n   got  ' + JSON.stringify(got) + '\n   want ' + JSON.stringify(want));
}

// Names
eq('name: capitals tidied', R.cleanName('  ZED  QUILL '), 'Zed Quill');
eq('name: mixed case kept', R.cleanName('Ann McTest'), 'Ann McTest');
eq('name: hyphen and apostrophe', R.cleanName("MARY-JO O'TEST"), "Mary-Jo O'Test");
eq('key: first name alone is per state', R.nameKey('ZED', 'vic'), 'zed|VIC');
eq('key: full name matches across states', [R.nameKey('Zed Quill', 'VIC'), R.nameKey('zed  QUILL', 'NSW')], ['zed quill', 'zed quill']);
eq('key: accents ignored', R.nameKey('Zoë Test', ''), 'zoe test');
eq('key label', [R.keyLabel('zed|VIC'), R.keyLabel('zed quill')], ['Zed (VIC)', 'Zed Quill']);

// Roles (as written in state panel emails and sheets)
eq('roles', ['Chair (CJP)', 'CHAIR;', 'Difficulty', 'D.D.', 'Execution', 'NO.1', 'Horizontal Displacement', 'H.D.', 'Time of Flight', 'Reserve', 'Shadow/Trainee', 'Scorer/Computer', 'Video Replay', 'Other', ''].map(r => R.normRole(r, '')),
  ['CJP', 'CJP', 'DD', 'DD', 'E', 'E', 'HD', 'HD', 'ToF', 'Res', 'Trainee', 'Scorer', 'Video', 'Other', 'Other']);
eq('roles: from the position when there is no role', ['CJP', 'D1', 'D2', 'E1', 'E6', 'HD'].map(p => R.normRole('', p)), ['CJP', 'DD', 'DD', 'E', 'E', 'HD']);
eq('roles: "Other" stays Other even with a position', R.normRole('Other', 'E1'), 'Other');

// Apparatus
eq('apparatus', ['TRP', 'DMT/TUM', 'TRP/SYN', 'Trampoline & Synchro', 'double mini trampoline', '13 TRP1', ' DMT', 'TUM', '', 'Aerobics'].map(R.normApp),
  ['TRP', 'DMT/TUM', 'TRP/SYN', 'TRP/SYN', 'DMT', 'TRP', 'DMT', 'TUM', '', '']);

// Dates
eq('dates', ['2022-11-13', '13/11/2022', '3/2/23', '44878', 'Nov 2022', ''].map(R.normDate), ['2022-11-13', '2022-11-13', '2023-02-03', '2022-11-13', '', '']);
eq('levels', ['National Clubs', 'AGC national panel', 'State sanction', ''].map(v => R.normLevel(v, 'state')), ['clubs', 'national', 'state', 'state']);

// A state panel sheet (the layout of the "All panels" tab)
const head = ['Judge', 'Name as written', 'State', 'Event', 'Year', 'Date', 'Date basis', 'Event date as written', 'Session or category', 'Apparatus', 'Role', 'Position', 'Role as written', 'Event key'];
const row = (j, st, ev, d, sess, app, role, pos) => [j, j.toUpperCase(), st, ev, d.slice(0, 4), d, 'Event date', d, sess, app, role, pos, role, ''];
const sheet = [head,
  row('Zed', 'VIC', 'Test Qualifier 1', '2022-11-13', 'Session 1 TRP', 'TRP', 'Chair (CJP)', 'CJP'),
  row('Ann', 'VIC', 'Test Qualifier 1', '2022-11-13', 'Session 1 TRP', 'TRP', 'Difficulty', 'D1'),
  row('Zed', 'VIC', 'Test Qualifier 1', '2022-11-13', 'Session 2 DMT', 'DMT', 'Chair (CJP)', 'CJP'),
  row('Zed', 'VIC', 'Test Qualifier 1', '2022-11-14', 'Session 3 TUM', 'TUM', 'Execution', 'E1'),
  row('Zed Quill', 'NSW', 'Test State Champs', '2023-05-06', 'Session 1', 'TRP/SYN', 'Execution', 'E2'),
  row('Zed', 'QLD', 'Test Cup', '2024-03-01', 'Session 1', 'DMT/TUM', 'Horizontal Displacement', ''),
  ['', '', 'VIC', 'Test Qualifier 1', '2022', '', '', '', '', 'TRP', 'Execution', 'E3'],
  ['TBC', 'TBC', 'VIC', 'Test Qualifier 1', '2022', '', '', '', '', 'TRP', 'Execution', 'E4']];
const p = R.readSheet(sheet, { level: 'state', file: 'test.xlsx' });
eq('sheet: events grouped', p.events.map(e => [e.n, e.st, e.d, e.lv, e.rows.length]),
  [['Test Qualifier 1', 'VIC', '2022-11-13', 'state', 4], ['Test State Champs', 'NSW', '2023-05-06', 'state', 1], ['Test Cup', 'QLD', '2024-03-01', 'state', 1]]);
eq('sheet: blank and TBC names skipped', [p.spots, p.skipped, p.missing], [6, 2, []]);
eq('sheet: a row', p.events[0].rows[1], ['Ann', 'VIC', 'TRP', 'DD', 'D1', 'Session 1 TRP', '2022-11-13']);
eq('sheet: event key', p.events[0].k, 'state | VIC | test qualifier 1 | 2022');
eq('sheet: no judge column', R.readSheet([['Who', 'Where'], ['a', 'b']]).missing, ['a Judge column (or Given name and Surname)']);
eq('sheet: CSV reads the same', R.readSheet(R.parseCSV(sheet.map(r => r.map(c => '"' + String(c).replace(/"/g, '""') + '"').join(',')).join('\n')), { level: 'state' }).spots, 6);

// A national clubs Sporttech upload: two Panel columns, given name and surname, no event, date or state
const ncc = [['Session', 'Panel', null, null, null, 'Panel', 'Position', 'ExternalID', 'Representing', 'Surname', 'GivenName'],
  [1, 1, null, null, null, '12 TRP1', 'CJP', null, 'FIG', 'Quill', 'Zed'],
  [1, 1, null, null, null, '12 TRP1', 'D1', null, 'Int', 'Test', 'Ann'],
  [1, 2, null, null, null, '12 DMT', 'E1', null, 'Int', 'Quill', 'Zed'],
  [null, null, null, null, null, null, null, null, null, null, null]];
eq('national clubs: needs the event name typed', R.readSheet(ncc, { level: 'clubs' }).missing[0], 'an Event column (or type the event name)');
const n = R.readSheet(ncc, { level: 'clubs', event: 'Test National Clubs 2026', date: '2026-09-17' });
eq('national clubs: read', [n.events.length, n.events[0].k, n.events[0].d, n.missing, n.skipped], [1, 'clubs |  | test national clubs 2026 | 2026', '2026-09-17', [], 0]);
eq('quality: share of spots with apparatus and a known role', [R.quality(n), R.quality(p), R.quality({ events: [] })], [1, 1, 0]);
eq('quality: a tab that only looks like a panel sheet scores low', R.quality(R.readSheet([['Judge', 'Panel', 'Position'], ['Zed Quill', '1', 'x'], ['Ann Test', '2', 'y']], { event: 'E' })), 0);
eq('national clubs: apparatus from the panel name, role from the position', n.events[0].rows.map(r => [r[0], r[2], r[3], r[5]]),
  [['Zed Quill', 'TRP', 'CJP', '1'], ['Ann Test', 'TRP', 'DD', '1'], ['Zed Quill', 'DMT', 'E', '1']]);

// Who is who, merging and counts
const data = { events: p.events.concat(n.events), people: [] };
let idx = R.build(data);
eq('build: one judge per name key', idx.judges.map(j => j.name).sort(), ['Ann (VIC)', 'Ann Test', 'Zed (QLD)', 'Zed (VIC)', 'Zed Quill']);
const zq = idx.byKey['zed quill'];
eq('build: full name across states', [zq.spots.length, Object.keys(R.stats(zq).states)], [3, ['NSW']]);
eq('maybe same: first name in a state where the full name judged', R.maybeSame(idx, idx.byKey['zed|VIC']).map(j => j.name), []);
eq('maybe same: none for another first name', R.maybeSame(idx, idx.byKey['ann|VIC']).map(j => j.name), []);
data.events[1].rows.push(['Zed Quill', 'VIC', 'TRP', 'E', 'E3', 'Session 2', '2023-05-06']);
idx = R.build(data);
eq('maybe same: Zed (VIC) could be Zed Quill once Zed Quill judged in VIC', R.maybeSame(idx, idx.byKey['zed|VIC']).map(j => j.name), ['Zed Quill']);
data.events[1].rows.pop();
data.people = [{ id: 'p1', name: 'Zed Quill', keys: ['zed|VIC', 'zed quill'] }];
idx = R.build(data);
const z = idx.byKey['zed|VIC'];
eq('merge: both names are one judge', [z === idx.byKey['zed quill'], z.name, z.merged, z.spots.length], [true, 'Zed Quill', true, 6]);
eq('merge: written as', z.written, { Zed: 3, 'Zed Quill': 3 });
eq('merge: Zed (QLD) is still apart', idx.byKey['zed|QLD'].name, 'Zed (QLD)');
const s = R.stats(z);
eq('stats: events, spots, first, last', [s.events, s.spots, s.first, s.last], [3, 6, '2022-11-13', '2026-09-17']);
eq('stats: roles', s.roles, { CJP: 3, E: 3 });
eq('stats: roles by apparatus (TRP/SYN counts for both)', s.grid, { CJP: { TRP: 2, DMT: 1 }, E: { TUM: 1, TRP: 1, SYN: 1, DMT: 1 } });
eq('stats: states and levels', [s.states, s.levels], [{ VIC: 3, NSW: 1 }, { state: 2, clubs: 1 }]);
eq('stats: newest event first', s.list.map(x => x.e.n), ['Test National Clubs 2026', 'Test State Champs', 'Test Qualifier 1']);
eq('stats: roles at an event', s.list[2].roles, { 'TRP CJP': 1, 'DMT CJP': 1, 'TUM E': 1 });

// Filters
eq('filter: role', R.stats(z, { roles: ['CJP'] }).spots, 3);
eq('filter: apparatus (combined panels count)', R.stats(z, { apps: ['SYN'] }).spots, 1);
eq('filter: level', R.stats(z, { levels: ['clubs'] }).events, 1);
eq('filter: state', R.stats(z, { states: ['NSW'] }).spots, 1);
eq('filter: years', [R.stats(z, { from: '2023' }).events, R.stats(z, { to: '2022' }).events, R.stats(z, { from: '2023', to: '2023' }).events], [2, 1, 1]);
const t = R.table(idx, { roles: ['CJP'] }, '');
eq('table: only judges with a spot under the filters', t.map(x => [x.j.name, x.CJP, x.s.events]), [['Zed Quill', 3, 2]]);
eq('table: search by a name as written', R.table(idx, null, 'quill').map(x => x.j.name), ['Zed Quill']);
eq('table: HD includes ToF', R.table(idx, null, 'zed qld')[0].HD, 1);
eq('present: states and years', R.present(data), { states: ['NSW', 'QLD', 'VIC'], years: ['2022', '2023', '2024', '2026'] });
eq('import summary: re-import replaces', R.importSummary(p, data), { events: 3, added: 0, replaced: 3, spots: 6, skipped: 2 });

console.log(pass + ' judge history tests passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
