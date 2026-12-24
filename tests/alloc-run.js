/* Judge allocation rule tests. Run: node tests/alloc-run.js
   Uses made-up judges only: real names and nominations never go in the repo. */
const R = require('../js/alloc-rules.js');
let pass = 0, fail = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : fail++;
  if (!ok) console.log('FAIL ' + name + '\n   got  ' + JSON.stringify(got) + '\n   want ' + JSON.stringify(want));
}

const reg = {
  judges: [
    { id: 'ann', n: 'Ann Alpha', f: ['ann'], l: 'alpha', em: ['ann@x.test'], b: { TRP: 2, DMT: 0, TUM: 0 } },
    { id: 'bob', n: 'Bob Beta', f: ['bob', 'robert'], l: 'beta', em: [], b: { TRP: 3, DMT: 4, TUM: 0 } },
    { id: 'cat', n: 'Cat Gamma', f: ['cat'], l: 'gamma', em: [], b: { TRP: 4, DMT: 0, TUM: 3 } },
    { id: 'dan', n: 'Dan Delta', f: ['dan'], l: 'delta', em: [], b: { TRP: 3, DMT: 0, TUM: 0 }, away: true },
    { id: 'eve', n: 'Eve Beta', f: ['eve'], l: 'beta', em: [], b: { TRP: 2, DMT: 0, TUM: 0 } }
  ],
  hist: [
    { j: 'ann', d: 'TRP', ev: 'World Cup', y: 2025, g: 2 }, { j: 'ann', d: 'TRP', ev: 'Worlds', y: 2026, g: 2 },
    { j: 'bob', d: 'TRP', ev: 'WAGC', y: 2025, g: 4 },
    { j: 'eve', d: 'TRP', ev: 'World Cup', y: 2025, g: 2 }, { j: 'eve', d: 'TRP', ev: 'Worlds', y: 2025, g: 2 }, { j: 'eve', d: 'TRP', ev: 'WAGC', y: 2026, g: 4 }
  ]
};
const fresh = () => ({ alloc: {}, noms: {}, set: R.defaultSet() });

// Keeping a category
let st = fresh(), m = R.model(reg, st);
eq('Cat 2 with two Group 2 events: one more needed', m.dstat('ann', 'TRP'), { k: 'short', cat: 2, s: { t: 1, g13: 0, g12: 0 } });
eq('Cat 2 kept by 2025-26 events', m.dstat('eve', 'TRP').k, 'ok');
eq('Cat 4: nothing to keep', m.dstat('cat', 'TRP').k, 'c4');
eq('no brevet', m.dstat('ann', 'DMT').k, 'no');
eq('a World Cup keeps Ann at Cat 2', m.effect('ann', 'baku', 'TRP'), { txt: 'Keeps Cat 2', long: 'This keeps Cat 2', k: 1 });
eq("USA Tour doesn't count", m.effect('ann', 'usa', 'TRP').k, 0);
eq('WAGC (Group 4) helps Bob keep Cat 3', m.effect('bob', 'wagc', 'TRP').txt, 'Keeps Cat 3');
eq('Cat 3 towards Cat 2 needs Group 1-3 events', m.effect('bob', 'wagc', 'TRP').long, 'This keeps Cat 3');
st.alloc['baku|TRP'] = ['ann']; m = R.model(reg, st);
eq('kept with this allocation', m.dstat('ann', 'TRP').k, 'now');
eq('no event 2025-26', [m.missed('cat'), m.missed('ann')], [true, false]);
eq('Group changed to "doesn\'t count" stops it counting', (() => { const s = fresh(); s.alloc['baku|TRP'] = ['ann']; s.set.groups.baku = 0; return R.model(reg, s).dstat('ann', 'TRP').k; })(), 'short');

// Clashes
st = fresh(); st.alloc = { 'jwc|TRP': ['bob'], 'wagc|TRP': ['bob'] }; m = R.model(reg, st);
eq('Junior Worlds and WAGC same discipline is not a clash', m.judgeClashes('bob'), []);
st.alloc['wagc|DMT'] = ['bob']; m = R.model(reg, st);
eq('different discipline on the same dates is', m.clash('bob', 'wagc', 'DMT'), 'Junior Worlds TRP');
st = fresh(); st.alloc = { 'tt|TRP': ['ann'], 'ric|TRP': ['ann'] }; m = R.model(reg, st);
eq('overlapping dates clash', m.clash('ann', 'ric', 'TRP'), 'Trans-Tasman TRP');
eq('counts the judge once', m.counts().cl, 1);

st = fresh(); st.alloc = { 'jwc|TRP': ['bob'] }; m = R.model(reg, st);
eq('moving off an event: it no longer clashes', [m.clash('bob', 'wagc', 'DMT'), m.clash('bob', 'wagc', 'DMT', 'jwc|TRP')], ['Junior Worlds TRP', '']);

// Suggest
st = fresh(); st.set.rules[0].j = ['eve']; m = R.model(reg, st);
const n = m.suggest();
eq('suggest fills slots', n > 5, true);
eq('pick list used for World Cups', [st.alloc['baku|TRP'], st.alloc['metz|TRP']], [['eve'], ['eve']]);
eq('never a clash', reg.judges.every(j => m.judgeClashes(j.id).length === 0), true);
eq('judge who said they are not judging internationally goes last', Object.values(st.alloc).some(a => a.indexOf('dan') > -1) && Object.values(st.alloc).filter(a => a.indexOf('dan') > -1).length > Object.values(st.alloc).filter(a => a.indexOf('cat') > -1).length, false);
st = fresh(); st.noms = { cat: { usa: ['TRP'] } }; m = R.model(reg, st); m.suggest();
eq('with nominations, only nominated judges', [st.alloc['usa|TRP'], st.alloc['baku|TRP']], [['cat'], undefined]);
st = fresh(); st.set.rules[2].j = ['bob']; m = R.model(reg, st); m.suggest();
eq('Junior Worlds and WAGC get the same judge', [st.alloc['jwc|TRP'], st.alloc['wagc|TRP']], [['bob'], ['bob']]);

st = fresh(); st.set.rules[0].j = ['ann']; st.noms = { eve: { baku: ['TRP'] } }; m = R.model(reg, st); m.suggest();
eq('nominated only: a pick list where nobody nominated leaves the slot empty', st.alloc['baku|TRP'], undefined);
st.set.nomOnly = false; m = R.model(reg, st); m.suggest();
eq('nominated only off: the pick list is used', st.alloc['baku|TRP'], ['ann']);

// Nominations spreadsheet
eq('event names', ['Baku World Cup', 'Junior World Championships', 'World Age Group Competitions', 'World Championships', 'Trans-Tasman', 'AERE Riccione'].map(R.evMatch), ['baku', 'jwc', 'wagc', 'wch', 'tt', 'ric']);
eq('several events in one cell', R.multi('Baku World Cup TRP, Junior World Championships DMT & TUM; WAGC'), { baku: ['TRP'], jwc: ['DMT', 'TUM'], wagc: ['*'] });
eq('CSV with quotes', R.parseCSV('Name,Events\n"Beta, Bob","Baku TRP, Metz TRP"\n'), [['Name', 'Events'], ['Beta, Bob', 'Baku TRP, Metz TRP']]);
eq('match by email', R.matchJudge(reg.judges, 'Someone Else', 'ANN@x.test'), 'ann');
eq('match by first and last name', R.matchJudge(reg.judges, 'Robert Beta', ''), 'bob');
eq('same surname, unknown first name: no guess', R.matchJudge(reg.judges, 'Zed Beta', ''), null);
const rows = R.parseCSV('Timestamp,First name,Last name,Email,Baku World Cup,Junior World Championships\n1,Ann,Alpha,,TRP,\n2,Robert,Beta,,,Trampoline\n3,Nobody,Here,,Yes,\n');
const sheet = R.readSheet(rows);
eq('columns read', sheet.roles, ['skip', 'first', 'last', 'email', 'ev:baku', 'ev:jwc']);
const res = R.readNominations(sheet, reg.judges);
eq('rows matched', res.map(r => r.j), ['ann', 'bob', null]);
eq('nominations', R.nominationsFrom(res), { ann: { baku: ['TRP'] }, bob: { jwc: ['TRP'] } });
eq('chosen by hand', R.readNominations(sheet, reg.judges, { 2: 'cat' })[2].j, 'cat');

// Bringing in the register
const imp = R.readImport(JSON.stringify({ kind: 'judgle-alloc-import', v: 1, register: reg, alloc: { 'baku|TRP': ['ann', 'ghost'], 'ric|DMT': ['bob'], 'nope|TRP': ['ann'] }, noms: {}, set: null }));
eq('import: judges and events', [imp.register.judges.length, imp.register.hist.length], [5, 6]);
eq('import: unknown judges, events and disciplines dropped', imp.alloc, { 'baku|TRP': ['ann'] });
eq('import: wrong text refused', (() => { try { R.readImport('{"a":1}'); return 'ok'; } catch (e) { return e.message; } })(), "That isn't a Judge Allocation backup.");
eq('import: no judges refused', (() => { try { R.readImport('{"kind":"judgle-alloc-import","register":{"judges":[]}}'); return 'ok'; } catch (e) { return e.message; } })(), 'It has no judges in it.');

// Register patches (small fixes to 2025-26 events)
const P = (changes) => JSON.stringify({ kind: 'judgle-alloc-patch', changes });
let pt = R.readPatch(P([{ op: 'copy', judge: 'Ann Alpha', event: 'World Cup 2025', from: 'TRP', to: 'DMT' }]), reg);
eq('patch: copy adds the event in another discipline', pt.register.hist.filter(h => h.j === 'ann' && h.d === 'DMT'), [{ j: 'ann', d: 'DMT', ev: 'World Cup', y: 2025, g: 2, ap: undefined }]);
eq('patch: original register untouched', reg.hist.length, 6);
eq('patch: rest kept', pt.register.hist.length, 7);
pt = R.readPatch(P([{ op: 'move', judge: 'bob', event: 'wagc 2025', from: 'trp', to: 'TUM' }]), reg);
eq('patch: move by id, any case', pt.register.hist.filter(h => h.j === 'bob').map(h => h.d), ['TUM']);
eq('patch: copy twice is a no-op', R.readPatch(P([{ op: 'copy', judge: 'Ann Alpha', event: 'World Cup 2025', from: 'TRP', to: 'DMT' }, { op: 'copy', judge: 'Ann Alpha', event: 'World Cup 2025', from: 'TRP', to: 'DMT' }]), reg).register.hist.length, 7);
eq('patch: unknown event stops it', (() => { try { R.readPatch(P([{ op: 'copy', judge: 'Ann Alpha', event: 'Nope 2025', from: 'TRP', to: 'DMT' }]), reg); return 'ok'; } catch (e) { return e.message; } })(), 'Change 1: Ann Alpha has no TRP event "Nope 2025".');
eq('patch: unknown judge refused', (() => { try { R.readPatch(P([{ op: 'copy', judge: 'zed', event: 'x', from: 'TRP', to: 'DMT' }]), reg); return 'ok'; } catch (e) { return e.message; } })(), 'Change 1: no judge called "zed".');
eq('patch: wrong text refused', (() => { try { R.readPatch('{"kind":"judgle-alloc-import"}', reg); return 'ok'; } catch (e) { return e.message; } })(), "That isn't a register patch.");

// Email summary
st = fresh(); st.alloc = { 'baku|TRP': ['ann'], 'tt|TRP': ['ann'], 'ric|TRP': ['ann'] }; st.noms = { ann: { baku: ['TRP'] } }; m = R.model(reg, st);
const s = R.summary(m, true, '14 Dec 2026');
eq('summary: allocations', s.text.indexOf('  TRP: Ann Alpha') > -1, true);
eq('summary: not nominated flagged', s.text.indexOf('Ann Alpha is allocated to Trans-Tasman Cup TRP without a nomination') > -1, true);
eq('summary: clash listed', s.text.indexOf('Ann Alpha clashes: Trans-Tasman TRP and Riccione WC TRP') > -1, true);
eq('summary: no-event judges listed', s.text.indexOf('Cat Gamma: not allocated') > -1, true);
eq('summary: names escaped in the email', R.summary(R.model({ judges: [{ id: 'x', n: '<b>X</b>', b: { TRP: 4 } }], hist: [] }, { alloc: { 'usa|TRP': ['x'] }, noms: {} }), false, 'd').html.indexOf('<b>X</b>') < 0, true);
eq('summary: without nomination checks', R.summary(m, false, 'd').text.indexOf('without a nomination') < 0, true);

// Notes on appointments
st = fresh(); st.alloc = { 'baku|TRP': ['ann'], 'jwc|TRP': ['bob', 'eve'] }; st.notes = { 'baku|TRP|ann': 'Reserve: Eve', 'jwc|TRP|eve': '<b>Shadow</b> judge', 'ric|TRP|ann': 'old note' };
m = R.model(reg, st);
eq('note for an appointment', [m.noteFor('baku', 'TRP', 'ann'), m.noteFor('baku', 'TRP', 'bob')], ['Reserve: Eve', '']);
const sn = R.summary(m, false, 'd');
eq('note in the plain-text summary', sn.text.indexOf('  TRP: Ann Alpha - Reserve: Eve') > -1, true);
eq('two judges, one with a note', sn.text.indexOf('  TRP: Bob Beta; Eve Beta - <b>Shadow</b> judge') > -1, true);
eq('note in the email table, escaped', [sn.html.indexOf('Reserve: Eve') > -1, sn.html.indexOf('<b>Shadow</b>') < 0, sn.html.indexOf('&lt;b&gt;Shadow') > -1], [true, true, true]);
eq('a note left from a removed appointment is not printed', sn.text.indexOf('old note') < 0, true);
eq('model starts notes empty', (() => { const x = { alloc: {} }; R.model(reg, x); return x.notes; })(), {});
const impN = R.readImport(JSON.stringify({ kind: 'judgle-alloc-import', register: reg, notes: { 'baku|TRP|ann': '  keep  ', 'baku|TRP|ghost': 'x', 'baku|XYZ|ann': 'x', 'metz|TRP|bob': 'y'.repeat(500), 'cot|TRP|eve': 3 } }));
eq('import: notes cleaned and trimmed', [impN.notes['baku|TRP|ann'], Object.keys(impN.notes).sort(), impN.notes['metz|TRP|bob'].length], ['keep', ['baku|TRP|ann', 'metz|TRP|bob'], R.NOTE_MAX]);

// Nothing confidential in the public files
const fs = require('fs'), path = require('path');
const pub = ['js/alloc-rules.js', 'js/alloc.js', 'judge-allocation.html', 'css/alloc.css', 'data/help.js'].map(f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8')).join('\n');
eq('no email addresses in the public files', (pub.match(/[\w.+-]+@[\w-]+\.[\w.]+/g) || []).filter(x => !/x\.test$/.test(x)), []);

// Reserves: listed, but don't count as an event, keep a category or fill the slot
{
  const s = fresh(); s.notes = {}; s.alloc = { 'wch|TRP': ['bob', 'ann'] }; s.set.res['wch|TRP|ann'] = 1;
  const x = R.model(reg, s), sum = R.summary(x, false, 'today');
  eq('reserve does not keep a category', x.dstat('ann', 'TRP').k, 'short');
  eq('reserve is not an event', [x.evCount('ann'), x.evCount('bob')], [0, 1]);
  eq('reserve does not fill or add a slot', [x.mains('wch|TRP'), x.slotsOf('wch|TRP'), x.counts().fill], [['bob'], 1, 1]);
  eq('reserve effect', x.effect('ann', 'wch', 'TRP').k, 0);
  eq('email lists the reserve', /TRP: Bob Beta; Ann Alpha \(reserve\)/.test(sum.text) && /Ann Alpha <span[^>]*>\(reserve\)/.test(sum.html), true);
  eq('email: a reserve is not under events per judge', /Ann Alpha: \d/.test(sum.text), false);
  s.alloc['wch|TRP'] = ['ann']; const y = R.model(reg, s);
  eq('email: only a reserve means not allocated', /TRP: not allocated; Ann Alpha \(reserve\)/.test(R.summary(y, false, 'today').text), true);
  s.set.rules[1].j = ['eve']; y.suggest();
  eq('Suggest fills a slot that only has a reserve', s.alloc['wch|TRP'], ['ann', 'eve']);
  delete s.set.res; eq('a plan saved before reserves still opens', R.model(reg, s).isRes('wch', 'TRP', 'ann'), false);
  const c = fresh(); c.alloc = { 'wch|TRP': ['cat'] }; c.set.res['wch|TRP|cat'] = 1;
  eq('no 2025-26 event and only a reserve: still unplaced', R.model(reg, c).counts().moLeft, 2);
}
// Notes and reserve marks go when the judge does
{
  const s = fresh(); s.alloc = { 'baku|TRP': ['ann'] };
  s.notes = { 'baku|TRP|ann': 'keep', 'baku|TRP|bob': 'old', 'metz|TRP|ann': 'old' }; s.set.res = { 'baku|TRP|ann': 1, 'wch|TRP|ann': 1 };
  eq('tidy says what changed', R.tidy(s), { notes: true, res: true });
  eq('tidy keeps only current appointments', [s.notes, s.set.res], [{ 'baku|TRP|ann': 'keep' }, { 'baku|TRP|ann': 1 }]);
  eq('tidy: nothing left to do', R.tidy(s), { notes: false, res: false });
}

// Editing judges
{
  const err = f => { try { f(); return 'ok'; } catch (e) { return e.message; } };
  const form = o => Object.assign({ n: 'Fay New', em: '', b: { TRP: 3 }, rows: [] }, o);
  const h2 = [{ j: 'x', d: 'TRP', ev: 'World Cup', y: 2025, g: 2, ap: true }, { j: 'x', d: 'TRP', ev: 'World Cup', y: 2025, g: 2 }, { j: 'x', d: 'DMT', ev: 'World Cup', y: 2025, g: 2 }];
  eq('two events with one name stay two rows', R.eventRows(h2).map(r => Object.keys(r.d).join()), ['TRP,DMT', 'TRP']);
  let a = R.saveJudge(reg, null, form({ n: ' Fay  New ', em: 'Fay@X.test; f2@x.test', rows: [{ ev: 'World Cup', y: 2026, g: 2, d: { TRP: {}, DMT: {} } }, { ev: '', y: 2026, g: 2, d: {} }] }));
  const fay = a.register.judges.find(j => j.id === a.id);
  eq('add a judge', [a.id, fay.n, fay.f, fay.l, fay.em, fay.b], ['fay-new', 'Fay New', ['fay'], 'new', ['fay@x.test', 'f2@x.test'], { TRP: 3, DMT: 0, TUM: 0 }]);
  eq('their past events', a.register.hist.filter(h => h.j === a.id).map(h => h.ev + h.y + h.d + h.g), ['World Cup2026TRP2', 'World Cup2026DMT2']);
  eq('the register passed in is not changed', reg.judges.length, 5);
  eq('new judge matches a nomination', R.matchJudge(a.register.judges, 'Fay New', ''), 'fay-new');
  const same = R.saveJudge(reg, 'ann', { n: 'Ann Alpha', em: 'ann@x.test', b: reg.judges[0].b, rows: R.eventRows(reg.hist.filter(h => h.j === 'ann')) }).register;
  eq('saving without changes keeps the events', R.model(same, fresh()).dstat('ann', 'TRP'), R.model(reg, fresh()).dstat('ann', 'TRP'));
  const ren = R.saveJudge(reg, 'bob', form({ n: 'Bob Gray' })).register.judges.find(j => j.id === 'bob');
  eq('renaming keeps other first names for matching', [ren.f, ren.l], [['bob', 'robert'], 'gray']);
  eq('same name refused', err(() => R.saveJudge(reg, null, form({ n: 'ann alpha' }))), 'There is already a judge called ann alpha.');
  eq('one name refused', err(() => R.saveJudge(reg, null, form({ n: 'Fay' }))), 'Type the first and last name.');
  eq('bad email refused', err(() => R.saveJudge(reg, null, form({ em: 'fay' }))), 'Check the email address.');
  eq('an event needs a discipline', err(() => R.saveJudge(reg, null, form({ rows: [{ ev: 'Worlds', y: 2026, g: 2, d: {} }] }))), 'Tick at least one discipline for Worlds.');
  const gone = R.dropJudge(reg, 'ann');
  eq('delete a judge and their events', [gone.judges.length, gone.hist.filter(h => h.j === 'ann').length], [4, 0]);
}

// One judge's nominations by hand
{
  const bob = reg.judges[1], old = { baku: ['TRP'], usa: ['*'], tt: ['TUM'] };
  const boxes = R.nomBoxes(bob, old), of = e => boxes.find(r => r.e === e).boxes.map(b => b.d + (b.on ? '+' : '')).join();
  eq('boxes: brevets held, plus anything already nominated', [of('baku'), of('usa'), of('tt'), of('ric')], ['TRP+,DMT', 'TRP+,DMT+', 'TRP,DMT,TUM+', 'TRP']);
  const on = {}; boxes.forEach(r => r.boxes.forEach(b => { if (b.on) on[r.e + '|' + b.d] = true; }));
  eq('saving without a change keeps everything, "any" included', R.nomsFromBoxes(bob, old, on), { usa: ['*'], baku: ['TRP'], tt: ['TUM'] });
  delete on['usa|DMT']; on['ric|TRP'] = true; delete on['baku|TRP'];
  const now = R.nomsFromBoxes(bob, old, on);
  eq('late nomination and withdrawal', now, { usa: ['TRP'], tt: ['TUM'], ric: ['TRP'] });
  eq('none left', R.nomsFromBoxes(bob, old, {}), null);
  eq('what a new list changes', R.nomChanges(reg.judges, { bob: old, ann: { baku: ['TRP'] } }, { bob: now, ann: { baku: ['*'] } }), [{ j: 'bob', add: ['Riccione WC TRP'], drop: ['USA Tour DMT', 'Baku WC TRP'] }]);
}

// Replies
{
  const s = fresh(); s.notes = {}; s.alloc = { 'wch|TRP': ['ann', 'bob'], 'tt|TRP': ['ann'], 'ric|TRP': ['ann'] };
  s.set.rep = { 'wch|TRP|ann': 'no', 'wch|TRP|bob': 'yes', 'ric|TRP|ann': 'no' };
  const x = R.model(reg, s), c = x.counts(), sum = R.summary(x, false, 'today', true).text;
  eq('declined: not an event, a filled slot, or a clash', [x.evCount('ann'), x.mains('wch|TRP'), x.judgeClashes('ann'), x.dstat('ann', 'TRP').k], [1, ['bob'], [], 'short']);
  eq('declined listed on its own', x.allocOf('ann', true).map(a => a.e), ['ric', 'wch']);
  eq('reply counts', [c.yes, c.wait, c.no], [1, 1, 2]);
  eq('email: accepted, waiting and declined', [/TRP: Bob Beta \(accepted\)/.test(sum), /WAITING TO HEAR\n  - Ann Alpha: Trans-Tasman TRP/.test(sum), /DECLINED\n  - Ann Alpha: Riccione WC TRP, Worlds TRP/.test(sum), /\(draft, today\)/.test(sum)], [true, true, true, true]);
  eq('email without replies says nothing about them', /accepted|WAITING|DECLINED/.test(R.summary(x, false, 'today', false).text), false);
  s.set.rep['tt|TRP|ann'] = 'yes';
  eq('email: all replies in, some places empty', /\(all replies in, 20 places empty, today\)/.test(R.summary(R.model(reg, s), false, 'today', true).text), true);
  const f = fresh(); f.notes = {}; R.EVENTS.forEach(e => e.d.forEach(d => { f.alloc[e.id + '|' + d] = ['bob']; f.set.rep[e.id + '|' + d + '|bob'] = 'yes'; }));
  eq('email: all accepted', /\(all accepted, today\)/.test(R.summary(R.model(reg, f), false, 'today', true).text), true);
  s.alloc['wch|TRP'] = ['ann']; x.suggest();
  eq('Suggest fills a declined place with someone else', s.alloc['wch|TRP'].length === 2 && s.alloc['wch|TRP'][0] === 'ann', true);
}
// History
{
  const p = o => Object.assign({ register: reg, alloc: {}, noms: {}, set: R.defaultSet(), notes: {} }, JSON.parse(JSON.stringify(o)));
  const set = o => Object.assign(R.defaultSet(), o);
  eq('history: nothing changed', R.describeChanges(p({}), p({})), []);
  eq('history: first time', R.describeChanges({}, p({ alloc: { 'baku|TRP': ['ann'] } })), ['Plan brought in: 5 judges, 1 allocations']);
  eq('history: put on, moved, taken off', R.describeChanges(p({ alloc: { 'baku|TRP': ['ann'], 'wch|TRP': ['eve'] } }), p({ alloc: { 'metz|TRP': ['ann'], 'ric|TRP': ['bob'] }, set: set({ res: { 'ric|TRP|bob': 1 } }) })),
    ['Ann Alpha moved from Baku WC TRP to Metz WC TRP', 'Bob Beta put on Riccione WC TRP (reserve)', 'Eve Beta taken off Worlds TRP']);
  const a1 = { 'baku|TRP': ['ann'] };
  eq('history: reply, reserve and note', R.describeChanges(p({ alloc: a1 }), p({ alloc: a1, notes: { 'baku|TRP|ann': 'Hi' }, set: set({ res: { 'baku|TRP|ann': 1 }, rep: { 'baku|TRP|ann': 'yes' } }) })),
    ['Ann Alpha made a reserve for Baku WC TRP', 'Ann Alpha accepted Baku WC TRP', 'Note for Ann Alpha, Baku WC TRP: "Hi"']);
  eq('history: declined, then cleared', [R.describeChanges(p({ alloc: a1 }), p({ alloc: a1, set: set({ rep: { 'baku|TRP|ann': 'no' } }) })), R.describeChanges(p({ alloc: a1, set: set({ rep: { 'baku|TRP|ann': 'no' } }) }), p({ alloc: a1 }))],
    [['Ann Alpha declined Baku WC TRP'], ['Reply cleared for Ann Alpha, Baku WC TRP']]);
  const ed = R.saveJudge(reg, 'ann', { n: 'Ann Alpha', em: 'ann@x.test', b: { TRP: 1 }, away: true, rows: R.eventRows(reg.hist.filter(h => h.j === 'ann')) }).register;
  eq('history: judge edited and deleted', R.describeChanges(p({}), p({ register: R.dropJudge(ed, 'dan') })), ['Ann Alpha edited: TRP Cat 2 → Cat 1, not available', 'Dan Delta deleted from the judges']);
  eq('history: nominations and pick list', R.describeChanges(p({}), p({ noms: { ann: { baku: ['TRP'] } }, set: (() => { const x = R.defaultSet(); x.rules[0].j = ['ann']; x.groups.usa = 4; return x; })() })),
    ['Ann Alpha nominated for Baku WC TRP', 'Pick list, World Cups, trampoline: added Ann Alpha', 'USA Tour now counts as Group 4']);
}

// Plan by event
{
  const s = fresh(); s.noms = { ann: { baku: ['TRP'] }, bob: { baku: ['TRP', 'DMT'], usa: ['*'] }, cat: { baku: ['TUM'] } };
  s.alloc = { 'baku|TRP': ['ann', 'bob'], 'baku|DMT': ['bob'], 'metz|TRP': ['eve'] };
  s.notes = { 'baku|TRP|ann': 'Events for next cycle <1>' }; s.set.res = { 'baku|TRP|bob': 1 }; s.set.rep = { 'baku|TRP|ann': 'yes', 'baku|DMT|bob': 'no' };
  s.set.why = { baku: 'Line one\nLine two' };
  const m1 = R.model(reg, s), p1 = R.planSummary(m1, 'today', true), sec = p1.text.split('\n\n').find(x => /^BAKU/.test(x));
  eq('plan: one event', sec, 'BAKU WORLD CUP (28–30 May, Azerbaijan)\nNominated: Ann Alpha (TRP), Bob Beta (TRP, DMT), Cat Gamma (TUM)\nTRP: Ann Alpha (accepted) - Events for next cycle <1>; Bob Beta (reserve)\nDMT: no one selected; Bob Beta (declined)\nTUM: no one selected\nReason: Line one\nLine two');
  eq('plan: did not nominate', /TRP: Eve Beta \(did not nominate\)/.test(p1.text), true);
  eq('plan: a nomination for any discipline, and no one', [/Nominated: Bob Beta\n/.test(p1.text), /Nominated: no one/.test(p1.text)], [true, true]);
  eq('plan: nominated but not selected', /NOT SELECTED FOR ANY EVENT\n  - Cat Gamma \(Baku WC\)\n$/.test(p1.text), true);
  eq('plan: html is escaped', /&lt;1&gt;/.test(p1.html) && !/<1>/.test(p1.html) && /Line one<br>Line two/.test(p1.html), true);
  eq('plan: replies left out', /accepted|declined/.test(R.planSummary(m1, 'today', false).text), false);
  eq('plan: before nominations', /Nominated: nominations not in yet/.test(R.planSummary(R.model(reg, fresh()), 'today', true).text), true);
}
// Plan tags
{
  const one = c => JSON.stringify({ kind: 'judgle-alloc-patch', changes: [c] });
  const t1 = R.readPatch(one({ op: 'tag', judge: 'ann alpha', tags: ['fig1', 'oly'] }), reg);
  eq('tags: set by a patch, in order', [t1.register.judges[0].tags, t1.done], [['oly', 'fig1'], ['Ann Alpha: Olympic selection, Cat 1 next cycle']]);
  eq('tags: a short first name is matched as for nominations', R.readPatch(one({ op: 'tag', judge: 'Robert Beta', tags: ['dev'] }), reg).done, ['Bob Beta: Development']);
  eq('tags: unknown tag stops the patch', (() => { try { R.readPatch(one({ op: 'tag', judge: 'ann', tags: ['zzz'] }), reg); return 'ok'; } catch (e) { return e.message; } })(), 'Change 1: unknown tag zzz.');
  const j = t1.register.judges[0];
  eq('tags: kept when a judge is edited, changed on the form', [undefined, ['dev']].map(tags => R.saveJudge(t1.register, 'ann', { n: j.n, b: j.b, rows: [], tags }).register.judges[0].tags), [['oly', 'fig1'], ['dev']]);
  eq('tags: come back from a backup', R.readImport(JSON.stringify({ kind: 'judgle-alloc-import', register: t1.register })).register.judges[0].tags, ['oly', 'fig1']);
  const q = r => ({ register: r, alloc: {}, noms: {}, set: R.defaultSet(), notes: {} });
  eq('history: tags and reasons', [R.describeChanges(q(reg), q(t1.register)), R.describeChanges(q(reg), Object.assign(q(reg), { set: Object.assign(R.defaultSet(), { why: { baku: 'Because' } }) }))],
    [['Ann Alpha edited: plan tags Olympic selection, Cat 1 next cycle'], ['Reason for Baku WC: "Because"']]);
}

// Cycle totals
{
  const r2 = { judges: reg.judges, hist: [{ j: 'ann', d: 'TRP', ev: 'Worlds', y: 2025, g: 2 }, { j: 'ann', d: 'DMT', ev: 'Worlds', y: 2025, g: 2 }, { j: 'ann', d: 'TRP', ev: 'USA Tour', y: 2026, g: 0 }] };
  const s = fresh(); s.notes = {}; s.alloc = { 'baku|TRP': ['ann'], 'baku|DMT': ['ann'], 'metz|TRP': ['ann'], 'wch|TRP': ['ann'], 'usa|TRP': ['ann'], 'ric|TRP': ['bob'] };
  s.set.res = { 'metz|TRP|ann': 1, 'ric|TRP|bob': 1 }; s.set.rep = { 'wch|TRP|ann': 'no' };
  const x = R.model(r2, s), f = (e, d, o) => x.cycIf('ann', e, d, o).map(y => y.d + y.was + '>' + y.now).join();
  eq('cycle: by discipline, without reserve, declined or uncounted', [x.cycDisc('ann', 'TRP'), x.cycDisc('ann', 'DMT')], [2, 2]);
  eq('cycle: each event once', x.cycCount('ann'), 2);
  eq('cycle: adding an event', [f('cot', 'TRP'), f('tt', 'TRP')], ['TRP2>3', 'TRP2>2']);
  eq('cycle: moving in a discipline, and to another', [f('cot', 'TRP', { from: 'baku|TRP' }), f('wch', 'DMT', { from: 'baku|TRP' })], ['TRP2>2', 'DMT2>3,TRP2>1']);
  eq('cycle: moving a reserve, or taking a reserve place, adds nothing', [f('cot', 'TRP', { from: 'metz|TRP' }), f('ric', 'TRP', { onto: 'bob' })], ['TRP2>2', 'TRP2>2']);
  eq('cycle: Junior Worlds and WAGC filled together', [f('jwc', 'TRP'), f('jwc', 'TRP', { from: 'baku|TRP' })], ['TRP2>4', 'TRP2>2']);
}

console.log(pass + ' allocation tests passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
