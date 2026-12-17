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
  ['TRP', 'DMT/TUM', 'TRP', 'TRP', 'DMT', 'TRP', 'DMT', 'TUM', '', '']);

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
eq('stats: roles by apparatus (synchro counts as TRP)', s.grid, { CJP: { TRP: 2, DMT: 1 }, E: { TUM: 1, TRP: 1, DMT: 1 } });
eq('apparatus: older stored SYN rows read as TRP', R.stats({ spots: [{ e: { d: '2025-01-01', lv: 'state', st: 'VIC' }, r: ['Zed', 'VIC', 'SYN', 'E', '', '', ''] }, { e: { d: '2025-01-01', lv: 'state', st: 'VIC' }, r: ['Zed', 'VIC', 'TRP/SYN', 'E', '', '', ''] }] }).apps, { TRP: 2 });
eq('stats: states and levels', [s.states, s.levels], [{ VIC: 3, NSW: 1 }, { state: 2, clubs: 1 }]);
eq('stats: newest event first', s.list.map(x => x.e.n), ['Test National Clubs 2026', 'Test State Champs', 'Test Qualifier 1']);
eq('stats: roles at an event', s.list[2].roles, { 'TRP CJP': 1, 'DMT CJP': 1, 'TUM E': 1 });

// Filters
eq('filter: role', R.stats(z, { roles: ['CJP'] }).spots, 3);
eq('filter: apparatus (synchro is in TRP)', [R.stats(z, { apps: ['TRP'] }).spots, R.stats(z, { apps: ['SYN'] }).spots], [3, 0]);
eq('filter: level', R.stats(z, { levels: ['clubs'] }).events, 1);
eq('filter: state', R.stats(z, { states: ['NSW'] }).spots, 1);
eq('filter: years', [R.stats(z, { from: '2023' }).events, R.stats(z, { to: '2022' }).events, R.stats(z, { from: '2023', to: '2023' }).events], [2, 1, 1]);
const t = R.table(idx, { roles: ['CJP'] }, '');
eq('table: only judges with a spot under the filters', t.map(x => [x.j.name, x.CJP, x.s.events]), [['Zed Quill', 3, 2]]);
eq('table: search by a name as written', R.table(idx, null, 'quill').map(x => x.j.name), ['Zed Quill']);
eq('table: HD includes ToF', R.table(idx, null, 'zed qld')[0].HD, 1);
eq('present: states and years', R.present(data), { states: ['NSW', 'QLD', 'VIC'], years: ['2022', '2023', '2024', '2026'] });
eq('import summary: re-import replaces', R.importSummary(p, data), { events: 3, added: 0, replaced: 3, spots: 6, skipped: 2 });

// National panel PDFs (AGC, National Clubs): text pieces as PDF.js gives them, made-up judges.
eq('pdf title: NCC', R.pdfTitle('NCC 2030 - (Updated 17/09/30 11:14)'), { name: 'National Clubs 2030', level: 'clubs', year: '2030' });
eq('pdf title: AGC', R.pdfTitle('AGC 2031 (Updated 01/05/31)'), { name: 'AGC 2031', level: 'national', year: '2031' });
eq('pdf title: not a panel sheet', R.pdfTitle('Some other page'), null);
eq('pdf: day of the week from the first day', [R.dayDate('2030-04-29', 'Thursday Afternoon - Session 1'), R.dayDate('2030-04-29', 'Session 2')], ['2030-05-02', '2030-04-29']);
const page = [
  { x: 40, y: 800, s: 'AGC 2030 - (Updated 01/05/30 10:00)' },
  { x: 40, y: 760, s: 'Thursday Afternoon - Session 1' },
  { x: 50, y: 740, s: 'TRP1' }, { x: 300, y: 740, s: 'DMT' }, { x: 500, y: 740, s: 'Reserve' }, { x: 500, y: 730, s: 'Di Test' },
  { x: 50, y: 725, s: 'Events' }, { x: 100, y: 725, s: 'Senior Women' }, { x: 100, y: 718, s: 'Open Men' },
  { x: 300, y: 725, s: 'Events' }, { x: 350, y: 725, s: 'Junior Boys' },
  { x: 50, y: 705, s: 'Time on Panel' }, { x: 120, y: 705, s: '13:00' }, { x: 300, y: 705, s: 'Time on Panel' }, { x: 370, y: 705, s: '13:00' },
  { x: 50, y: 690, s: 'CJP' }, { x: 80, y: 690, s: 'ZED QUILL' }, { x: 300, y: 690, s: 'CJP' }, { x: 330, y: 690, s: 'Cy Test' },
  { x: 50, y: 680, s: 'E1' }, { x: 80, y: 680, s: 'Ann Test, Bo Tester' }, { x: 300, y: 680, s: 'DD1' }, { x: 330, y: 680, s: 'Ann' }, { x: 350, y: 680, s: 'Test' }
];
let pdf = R.readPanelPdf([page], { date: '2030-04-29', file: 'test.pdf' });
eq('pdf: one event, nothing unread', [pdf.events.length, pdf.events[0].n, pdf.events[0].lv, pdf.events[0].d, pdf.unread], [1, 'AGC 2030', 'national', '2030-05-02', []]);
eq('pdf: panel spots (two names in a slot, a name in two pieces, a reserve)', pdf.events[0].rows.map(r => [r[0], r[2], r[3], r[4]]),
  [['Zed Quill', 'TRP', 'CJP', 'CJP'], ['Cy Test', 'DMT', 'CJP', 'CJP'], ['Ann Test', 'TRP', 'E', 'E1'], ['Bo Tester', 'TRP', 'E', 'E1'], ['Ann Test', 'DMT', 'DD', 'DD1'], ['Di Test', '', 'Res', 'Reserve']]);
eq('pdf: session and events (wrapped) kept', pdf.events[0].rows[0][5], 'Thursday Afternoon - Session 1 · TRP1 · Senior Women Open Men');
eq('pdf: no first day: the year', R.readPanelPdf([page], {}).events[0].rows[0][6], '2030');
eq('pdf: not a panel sheet', R.readPanelPdf([[{ x: 1, y: 1, s: 'Hello' }]], {}).missing.length, 1);

// Time since
const now = Date.parse('2030-06-15T00:00:00Z');
eq('months since', [R.monthsSince('2030-06-01', now), R.monthsSince('2029-06-01', now), R.monthsSince('2027', now), R.monthsSince('', now)], [0, 12, 35, null]);
eq('since text', [R.sinceText(0), R.sinceText(5), R.sinceText(23), R.sinceText(35), R.sinceText(null)], ['this month', '5 mo', '23 mo', '2 yr', '']);

// By discipline, and suggested merges
const d2 = { events: [pdf.events[0], { k: 'x', lv: 'state', st: 'VIC', n: 'Test Cup', d: '2029-02-01', rows: [['Zed', '', 'TRP', 'E', 'E2', '', '2029-02-01'], ['Zed Quil', 'VIC', 'TUM', 'CJP', 'CJP', '', '2029-02-01']] }], people: [] };
const ix = R.build(d2);
const zqRow = R.table(ix, null, '').filter(x => x.j.name === 'Zed Quill')[0];
eq('table: by discipline with roles and last date', [zqRow.byApp.TRP, zqRow.byApp.DMT.n], [{ n: 1, CJP: 1, DD: 0, E: 0, HD: 0, last: '2030-05-02' }, 0]);
const sg = R.suggestions(ix, []).map(x => [x.a.name, x.b.name, x.why]);
eq('suggestions: first name in the same state, similar names', sg.sort(), [['Zed (VIC)', 'Zed Quil', 'Same first name, both judged in VIC'], ['Zed Quill', 'Zed Quil', 'Similar names']].sort());
eq('suggestions: "not the same" hides a pair', R.suggestions(ix, [R.pairKey('zed quill', 'zed quil')]).length, 1);

// Merging ticked suggestions: keep the full name, join pairs that share a judge
const J = (id, name, n, keys) => ({ id: id, name: name, keys: keys || [id], spots: new Array(n).fill({}) });
eq('fullest name: longer first name', R.fullestName([J('a', 'Al Test', 9), J('b', 'Alexander Test', 1)]), 'Alexander Test');
eq('fullest name: same first name, more spots', R.fullestName([J('a', 'Ann Tester', 2), J('b', 'Ann Testa', 7)]), 'Ann Testa');
eq('fullest name: a full name over a first name alone', R.fullestName([J('a', 'Zed (VIC)', 30), J('b', 'Zed Quill', 1)]), 'Zed Quill');
const ja = J('a', 'Al Test', 3), jb = J('b', 'Alex Test', 2), jc = J('c', 'Alexander Test', 1, ['c', 'c2']), jd = J('d', 'Bo Quill', 1), je = J('e', 'Bob Quill', 1);
const mg = R.mergeGroups([{ a: ja, b: jb }, { a: jd, b: je }, { a: jc, b: jb }]);
eq('merge groups: shared judges join, keys gathered', mg.map(g => [g.name, g.keys.sort()]), [['Alexander Test', ['a', 'b', 'c', 'c2']], ['Bob Quill', ['d', 'e']]]);
eq('merge groups: two groups joined by a later pair', R.mergeGroups([{ a: ja, b: jb }, { a: jd, b: je }, { a: jb, b: jd }]).map(g => g.keys.sort()), [['a', 'b', 'd', 'e']]);

// Role as written, admin rows and "Video" in a judge slot
eq('roles: Exc, Judge 4, HD1', ['Exc 1', 'EXC 3', 'JUDGE 4', 'Judge No.', 'HD1', 'hd 2'].map(r => R.normRole(r, '')), ['E', 'E', 'E', 'E', 'HD', 'HD']);
const rw = R.readSheet([['Judge', 'State', 'Event', 'Date', 'Apparatus', 'Role', 'Position', 'Role as written'],
  ['Ann Test', 'QLD', 'Test Cup', '2026-03-21', 'TRP', 'Other', '', 'Exc 2'],
  ['Bo Quill', 'QLD', 'Test Cup', '2026-03-21', 'TRP', 'Other', '', 'listed judge (no role)'],
  ['Cy Test', 'QLD', 'Test Cup', '2026-03-21', 'TRP', 'Other', '', 'VSA recording'],
  ['Video Replay', 'SA', 'Test Cup', '2026-03-21', 'TRP', 'Video Replay', 'D2', 'DD2'],
  ['Video', 'SA', 'Test Cup', '2026-03-21', 'DMT', 'Video', 'D2', ''],
  ['Di Test', 'QLD', 'Test Cup', '2026-03-21', 'TRP', 'Chair (CJP)', 'CJP', 'CHAIR']], { level: 'state' });
eq('role as written used where Role says Other; admin and Video rows left out', [rw.events[0].rows.map(r => [r[0], r[3]]), rw.ignored], [[['Ann Test', 'E'], ['Bo Quill', 'Other'], ['Di Test', 'CJP']], 3]);

eq('reserves never shown or counted', [R.spotOk({ e: { lv: 'clubs' }, r: ['Zed', '', '', 'Res', 'Reserve', '', '2026'] }, null), R.spotOk({ e: { lv: 'clubs' }, r: ['Zed', '', 'TRP', 'E', 'E1', '', '2026'] }, null)], [false, true]);

// AGC qualifying events: panels here or not (made-up events)
const pe = [
  { k: 'state | VIC | omega cup | 2030', lv: 'state', st: 'VIC', n: 'Omega Cup', d: '2030-11-16', rows: [[]] },
  { k: 'state | SA | sa interclub 4 | 2030', lv: 'state', st: 'SA', n: 'SA Interclub 4', d: '2030-11-10', rows: [[]] },
  { k: 'clubs |  | national clubs 2030 | 2030', lv: 'clubs', st: '', n: 'National Clubs 2030', d: '2030', rows: [[]] },
  { k: 'national |  | agc 2030 | 2030', lv: 'national', st: '', n: 'AGC 2030', d: '2030', rows: [[]] }];
const agcEv = [{ id: '1', name: 'Vic Omega Qualifier 2031', begin: '2030-11-15', host: 'VIC' }, { id: '2', name: 'SA Term 4 Interclub 2030', begin: '2030-11-20', host: 'SA' },
  { id: '3', name: 'AUS National Clubs 2030', begin: '2030-09-17', host: 'Australia' }, { id: '4', name: 'AUS Australian Championships 2030', begin: '2030-07-07', host: 'Australia' }];
const ag = R.agcPanels(agcEv, pe, {});
eq('agc: state by date window, national by kind and year', ag.map(x => [x.ev.id, x.panel && x.panel.n]), [['2', null], ['1', 'Omega Cup'], ['3', 'National Clubs 2030'], ['4', 'AGC 2030']]);
eq('agc: candidates to link (same state, nearest first)', R.agcCandidates(agcEv[1], pe).map(p => p.n), ['SA Interclub 4']);
eq('agc: a link by hand wins', R.agcPanels([agcEv[1]], pe, { 2: 'state | SA | sa interclub 4 | 2030' }).map(x => [x.panel.n, x.linked]), [['SA Interclub 4', true]]);

// Asking a coordinator for the panels
const em = R.panelEmail({ name: 'Test Cup 2030', begin: '2030-05-01', host: 'VIC' }, { name: 'Kim Test', email: 'kim@example.org' }, 'Sam Taylor', '2030-06-01');
eq('email: friendly, past event', [em.subject, em.body], ['Judging panels - Test Cup 2030', 'Hey Kim,\n\nHope Test Cup 2030 went well! Could you please send through the judging panels when you get a chance? It\u2019s for my records and sanctioning :)\n\nCheers,\nSam']);
eq('email: upcoming event, mailto link', [/coming together for Test Cup 2030!/.test(R.panelEmail({ name: 'Test Cup 2030', begin: '2030-07-01' }, null, '', '2030-06-01').body), em.href.indexOf('mailto:kim@example.org?subject=Judging%20panels%20-%20Test') === 0, em.gmail.indexOf('https://mail.google.com/mail/?view=cm&fs=1&to=kim%40example.org&su=Judging%20panels%20-%20Test') === 0], [true, true, true]);
eq('email: who to ask', [R.agcRegion({ host: 'VIC', name: 'X' }), R.agcRegion({ host: 'Australia', name: 'AUS National Clubs 2030' })], ['VIC', '']);
// Same name, same year, months apart: two events; a weekend stays one
const sp = R.readSheet([['Judge', 'State', 'Event', 'Date', 'Apparatus', 'Role'],
  ['Ann Test', 'VIC', 'Test Qualifier', '2030-03-22', 'TRP', 'E'], ['Bo Quill', 'VIC', 'Test Qualifier', '2030-03-23', 'TRP', 'E'],
  ['Cy Test', 'VIC', 'Test Qualifier', '2030-11-15', 'DMT', 'E']], { level: 'state' });
eq('same-name events months apart are split', sp.events.map(e => [e.n, e.d, e.rows.map(r => r[0]), e.k]),
  [['Test Qualifier', '2030-03-22', ['Ann Test', 'Bo Quill'], 'state | VIC | test qualifier | 2030'],
   ['Test Qualifier (November 2030)', '2030-11-15', ['Cy Test'], 'state | VIC | test qualifier (november 2030) | 2030']]);
eq('a row with only a year stays with the earliest', R.splitByDate([{ k: 'state | VIC | q | 2030', lv: 'state', st: 'VIC', n: 'Q', d: '2030', rows: [['A', '', '', 'E', '', '', '2030-03-01'], ['B', '', '', 'E', '', '', '2030'], ['C', '', '', 'E', '', '', '2030-10-01']] }]).map(e => e.rows.map(r => r[0])), [['A', 'B'], ['C']]);

console.log(pass + ' judge history tests passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
