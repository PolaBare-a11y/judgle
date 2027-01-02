/* Tests for tools/sporttech-proxy/worker.js (AGC Qualification storage and event copies).
   Runs the worker in a sandbox with a pretend KV store and a pretend Sporttech. Run: node tests/worker-run.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const Q = require('../js/qualify-rules.js');
const models = require('./fixtures/qualify-events.json');

const src = fs.readFileSync(path.join(__dirname, '..', 'tools', 'sporttech-proxy', 'worker.js'), 'utf8').replace('export default', 'var worker =');
let upstreamCalls = 0;
const ctx = vm.createContext({
  Response, Headers, URL, JSON, Date, Math, console, crypto, Uint8Array, Intl, TextEncoder,
  fetch: async (u) => {
    upstreamCalls++;
    const id = (u.match(/events\/([0-9a-f-]{36})\//) || [])[1];
    // The first fixture event is made out to have finished in 2020; the second is still to come (live).
    let m = models.find(x => x.Event.UUID === id);
    if (m === models[0]) m = Object.assign({}, m, { Event: Object.assign({}, m.Event, { StartDate: '2020-09-17T00:00:00Z', EndDate: '2020-09-20T00:00:00Z' }) });
    if (m === models[1]) m = Object.assign({}, m, { Event: Object.assign({}, m.Event, { StartDate: '2099-03-14T00:00:00Z' }) });
    return m ? new Response(JSON.stringify(m), { status: 200 }) : new Response('nope', { status: 404 });
  }
});
vm.runInContext(src, ctx);
const W = ctx;

let pass = 0, fail = 0;
function eq(name, got, want) {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  ok ? pass++ : fail++;
  if (!ok) console.log('FAIL ' + name + '\n   got  ' + JSON.stringify(got) + '\n   want ' + JSON.stringify(want));
}

(async () => {
  // Slimmed events give exactly the same qualification as the full ones
  const sum = r => r.rows.map(x => [x.person.key, x.disc, x.status, x.entry && x.entry.div.id, x.met.map(m => m.div.id + m.elig).join(), x.flags.map(f => f.code).join()].join(':'));
  const full = Q.analyse(models, { agcYear: 2027 }), slim = Q.analyse(models.map(m => JSON.parse(JSON.stringify(W.slimEvent(m)))), { agcYear: 2027 });
  eq('slim event: same qualification results', sum(slim), sum(full));
  eq('slim event: same competitions read', slim.coverage.map(c => c.title + c.athletes + (c.note || '')), full.coverage.map(c => c.title + c.athletes + (c.note || '')));
  const finals = models[0].Stages[Object.keys(models[0].Stages).find(k => models[0].Stages[k].Kind === 3)];
  const fk = Object.keys(models[0].Stages).find(k => models[0].Stages[k].Kind === 3);
  eq('slim event: finals kept (athlete dashboard)', W.slimEvent(models[0]).Stages[fk].Groups, models[0].Stages[fk].Groups);
  const fr = { State: 3, SubState: 0, NElements: 10, DifficultyT_G: 60, MarkTTT_G: 50000, TimeTMS_G: 15000, Displacement_G: 950, ETotalT_G: 170, Rank_G: 2, Junk: 1 };
  const one = { Event: { Title: 'x' }, Competitions: { 1: { ID: 1, Title: 'T', Stages: [1, 2] } }, Stages: { 1: { ID: 1, Kind: 8, Groups: [1] }, 2: { ID: 2, Kind: 5, Groups: [2] } },
    Groups: { 1: { Performances: [1] }, 2: { Performances: [2] } }, Performances: { 1: { Athletes: [1], Frames: [1] }, 2: { Athletes: [1], Frames: [2] } }, Frames: { 1: fr, 2: fr }, Athletes: { 1: { GivenName: 'A' } } };
  const so = W.slimEvent(one);
  eq('slim event: HD, E and rank kept', [so.Frames[1].Displacement_G, so.Frames[1].ETotalT_G, so.Frames[1].Rank_G, so.Frames[1].Junk], [950, 170, 2, undefined]);
  const fd = Object.assign({}, fr, { Deducts_G: { 0: 3, 1: 4, 2: 2, 10: 1, 11: 0 } });
  const sd = W.slimEvent(Object.assign({}, one, { Frames: { 1: fd, 2: fr } }));
  eq('slim event: skill-by-skill deductions kept as a list', [sd.Frames[1].Deducts_G, sd.Frames[2].Deducts_G], [[3, 4, 2, 0, 0, 0, 0, 0, 0, 0, 1, 0], undefined]);
  eq('slim event: team rounds kept (team finals)', [so.Stages[2].Groups, !!so.Frames[2]], [[2], true]);
  eq('slim event: smaller', JSON.stringify(W.slimEvent(models[0])).length < JSON.stringify(models[0]).length, true);
  const kid = W.slimEvent(Object.assign({}, one, { Athletes: { 1: { GivenName: 'A', Surname: 'B', Representing: 'Club', Sex: 'female', DateOfBirth: '2013-07-23T00:00:00Z', Phone: '1' } } })).Athletes[1];
  eq('slim event: year of birth only, never the full date', kid, { GivenName: 'A', Surname: 'B', Representing: 'Club', Sex: 'female', YearOfBirth: 2013 });
  eq('slim event: no date of birth, no year', W.slimEvent(one).Athletes[1], { GivenName: 'A' });
  eq('slim event: the year is read as the pages read it', Q.readYob(kid), 2013);
  void finals;

  // Finished
  const day = 864e5, t = Date.parse('2026-12-10T00:00:00Z');
  eq('finished: 4 days after end', W.isFinished({ StartDate: '2026-12-04T00:00:00Z', EndDate: '2026-12-06T00:00:00Z' }, t), true);
  eq('finished: 2 days after end is not', W.isFinished({ EndDate: '2026-12-08T00:00:00Z' }, t), false);
  eq('finished: no end date, a week after start', W.isFinished({ StartDate: '2026-12-02T00:00:00Z' }, t + day), true);
  eq('finished: no dates', W.isFinished({}, t), false);

  // Changes
  const d = { version: 0, merges: [], notSame: [], log: [] };
  eq('merge', W.applyOp(d, { op: 'merge', by: 'Jed', item: { key: 'a|1', others: ['a|2'], label: 'A (born 1)', otherLabels: ['A (born 2)'] } }, t), '');
  eq('merge: stored with who and when', [d.merges.length, d.merges[0].by, d.merges[0].at.slice(0, 10), d.version], [1, 'Jed', '2026-12-10', 1]);
  W.applyOp(d, { op: 'merge', by: 'Jed', item: { key: 'a|1', others: ['a|2'] } }, t);
  eq('merge: same one twice is ignored', d.merges.length, 1);
  eq('merge: bad item refused', W.applyOp(d, { op: 'merge', item: { key: 'x' } }, t), 'Merge needs a key and at least one other record.');
  eq('not same', W.applyOp(d, { op: 'notsame', item: { a: 'b|1', b: 'c|1', labelA: 'B', labelB: 'C' } }, t), '');
  W.applyOp(d, { op: 'notsame', item: { a: 'c|1', b: 'b|1' } }, t);
  eq('not same: either order counts once', d.notSame.length, 1);
  eq('unmerge', W.applyOp(d, { op: 'unmerge', id: d.merges[0].id }, t), '');
  eq('unmerge: gone', d.merges.length, 0);
  eq('unmerge: unknown id', W.applyOp(d, { op: 'unmerge', id: 'zzz' }, t), 'That merge is no longer there.');
  eq('import: adds new, skips existing', [W.applyOp(d, { op: 'import', merges: [{ key: 'q|1', others: ['q|2'] }], notSame: [{ a: 'b|1', b: 'c|1' }, { a: 'd|1', b: 'e|1' }] }, t), d.merges.length, d.notSame.length], ['', 1, 2]);
  eq('log newest first', d.log.map(l => l.action), ['import', 'unmerge', 'notsame', 'merge']);
  eq('log text', d.log[3].text, 'Merged A (born 2) into A (born 1)');
  eq('unknown change', W.applyOp(d, { op: 'drop' }, t), 'Unknown change.');
  eq('defaults', W.applyOp(d, { op: 'defaults', by: 'Jed', agcYear: 2027, events: [{ id: 'aaaaaaaa-0000-4000-8000-000000002026', name: 'AUS National Clubs 2026', begin: '2026-09-17' }, { id: 'not-an-id', name: 'x' }] }, t), '');
  eq('defaults: stored (bad ids dropped)', [d.defaults.events.map(e => e.name), d.defaults.agcYear, d.defaults.by], [['AUS National Clubs 2026'], 2027, 'Jed']);
  eq('defaults: logged', d.log[0].text, 'Default events for everyone (AGC 2027): AUS National Clubs 2026');
  W.applyOp(d, { op: 'defaults', agcYear: 2027, events: [{ id: 'aaaaaaaa-0000-4000-8000-000000002026' }, { id: 'cccccccc-0000-4000-8000-000000002026', details: 1 }] }, t);
  eq('defaults: details-only events kept', d.defaults.events.map(e => e.details), [false, true]);
  eq('defaults: log says details only', /cccccccc-0000-4000-8000-000000002026 \(details only\)/.test(d.log[0].text), true);
  eq('athlete defaults', W.applyOp(d, { op: 'athleteDefaults', by: 'Jed', events: [{ id: 'aaaaaaaa-0000-4000-8000-000000002026', name: 'AUS National Clubs 2026', begin: '2026-09-17', host: 'Australia' }, { id: 'bad' }] }, t), '');
  eq('athlete defaults: stored', [d.athleteDefaults.events.map(e => e.name + '/' + e.host), d.athleteDefaults.by], [['AUS National Clubs 2026/Australia'], 'Jed']);
  eq('athlete defaults: AGC defaults untouched', d.defaults.agcYear, 2027);
  eq('athlete defaults: logged', /^Athlete dashboard events \(1\)/.test(d.log[0].text), true);
  eq('athlete defaults: need an event', W.applyOp(d, { op: 'athleteDefaults', events: [] }, t), 'Choose at least one event.');
  // Events page: one list, ticked by use; the older lists follow it.
  const olderLists = { athleteDefaults: { events: [{ id: 'A1A1A1A1-0000-4000-8000-000000002026', name: 'NCC 2026', begin: '2026-09-17', host: 'Australia' }] },
    defaults: { agcYear: 2027, events: [{ id: 'a1a1a1a1-0000-4000-8000-000000002026', name: 'NCC 2026', begin: '2026-09-17' }, { id: 'b2b2b2b2-0000-4000-8000-000000002026', name: 'AGC 2026', begin: '2026-05-10', details: true }] },
    selectionEvents: { jnrTeam: { events: ['a1a1a1a1-0000-4000-8000-000000002026'] } } };
  const lib = W.libraryFrom(olderLists);
  eq('library from the older lists: joined by event', lib.events.map(e => [e.name, e.uses.dash, e.uses.agc, e.uses.jnrTeam]), [['NCC 2026', true, 'scores', true], ['AGC 2026', false, 'details', false]]);
  eq('library from the older lists: AGC year', [lib.agcYear, lib.joined], [2027, true]);
  const dl = { version: 0, merges: [], notSame: [], log: [] };
  eq('library save', W.applyOp(dl, { op: 'eventLibrary', by: 'Jed', agcYear: 2027, events: [
    { id: 'a1a1a1a1-0000-4000-8000-000000002026', name: 'NCC 2026', begin: '2026-09-17', host: 'Australia', uses: { dash: true, agc: 'scores', snrSquad: true } },
    { id: 'b2b2b2b2-0000-4000-8000-000000002026', name: 'AGC 2026', begin: '2026-05-10', host: 'Australia', uses: { dash: false, agc: 'details' } },
    { id: 'c3c3c3c3-0000-4000-8000-000000002026', name: 'World Cup', begin: '2026-11-01', host: 'Other', uses: { dash: true, snrTeam: true } },
    { id: 'bad', uses: { dash: true } }] }, t), '');
  eq('library save: AGC defaults follow', [dl.defaults.agcYear, dl.defaults.events.map(e => e.name + (e.details ? '*' : ''))], [2027, ['NCC 2026', 'AGC 2026*']]);
  eq('library save: dashboard events follow', dl.athleteDefaults.events.map(e => e.name), ['NCC 2026', 'World Cup']);
  eq('library save: squad / team events follow', [dl.selectionEvents.snrSquad.events.length, dl.selectionEvents.snrTeam.events.length, dl.selectionEvents.jnrTeam], [1, 1, undefined]);
  eq('library save: stored, bad id dropped', [dl.eventLibrary.events.length, dl.eventLibrary.by], [3, 'Jed']);
  W.applyOp(dl, { op: 'athleteDefaults', by: 'Jed', events: [{ id: 'd4d4d4d4-0000-4000-8000-000000002026', name: 'State 2026' }] }, t);
  eq('a page list changed directly: the Events page list is joined again', [dl.eventLibrary, W.libraryFrom(dl).events.map(e => e.name + (e.uses.dash ? '+' : ''))], [undefined, ['NCC 2026', 'AGC 2026', 'State 2026+', '']]);
  eq('library save: AGC events need a year', W.applyOp(dl, { op: 'eventLibrary', events: [{ id: 'a1a1a1a1-0000-4000-8000-000000002026', uses: { agc: 'scores' } }] }, t), 'AGC year looks wrong.');
  eq('selection events', W.applyOp(d, { op: 'selectionEvents', by: 'Jed', set: 'jnrTeam', events: ['AAAAAAAA-0000-4000-8000-000000002026', 'bad'], names: ['AGC 2027'] }, t), '');
  eq('selection events: stored', [d.selectionEvents.jnrTeam.events, d.selectionEvents.jnrTeam.by], [['aaaaaaaa-0000-4000-8000-000000002026'], 'Jed']);
  eq('selection events: unknown set', W.applyOp(d, { op: 'selectionEvents', set: 'nope', events: [] }, t), 'Unknown squad or team.');
  eq('selection events: cleared', [W.applyOp(d, { op: 'selectionEvents', set: 'jnrTeam', events: [] }, t), d.selectionEvents.jnrTeam], ['', undefined]);
  eq('defaults: need an event', W.applyOp(d, { op: 'defaults', agcYear: 2027, events: [] }, t), 'Choose at least one event.');
  eq('defaults: need a sensible year', W.applyOp(d, { op: 'defaults', agcYear: 27, events: [{ id: 'aaaaaaaa-0000-4000-8000-000000002026' }] }, t), 'AGC year looks wrong.');
  eq('long names cut short', (W.applyOp(d, { op: 'merge', by: 'x'.repeat(99), item: { key: 'k'.repeat(500), others: ['o'] } }, t), [d.merges[d.merges.length - 1].by.length, d.merges[d.merges.length - 1].key.length]), [40, 120]);

  // Through the worker, with a pretend KV
  const store = {};
  const env = { EDITOR_PASSWORD: 'jump', QUALIFY: { get: async k => store[k] || null, put: async (k, v) => { store[k] = v; }, delete: async k => { delete store[k]; } } };
  const call = (p, o) => W.worker.fetch(new Request('https://proxy.test' + p, Object.assign({ headers: { Origin: 'https://www.judgle.com' } }, o || {})), env, {});
  const post = (p, body, pw) => call(p, { method: 'POST', body: JSON.stringify(body || {}), headers: { Origin: 'https://www.judgle.com', 'Content-Type': 'application/json', 'X-Editor-Password': pw || '' } });
  eq('read decisions: empty to start', await (await call('/qualify/decisions')).json(), { version: 0, merges: [], notSame: [], log: [], eventLibrary: { events: [], agcYear: null, by: null, at: null, joined: true } });
  eq('wrong password refused', (await post('/qualify/decisions', { op: 'merge', item: { key: 'a', others: ['b'] } }, 'nope')).status, 401);
  eq('editor check', (await post('/qualify/editor', {}, 'jump')).status, 200);
  const saved = await (await post('/qualify/decisions', { op: 'merge', by: 'Jed', item: { key: 'a', others: ['b'] } }, 'jump')).json();
  eq('save and read back', [saved.merges.length, (await (await call('/qualify/decisions')).json()).merges.length], [1, 1]);
  eq('other pages cannot change anything', (await call('/qualify/decisions', { method: 'POST', body: '{}', headers: { Origin: 'https://evil.example', 'X-Editor-Password': 'jump' } })).status, 403);
  eq('CORS allows the password header', (await call('/qualify/decisions', { method: 'OPTIONS' })).headers.get('Access-Control-Allow-Headers').includes('X-Editor-Password'), true);
  eq('no KV binding: says so', (await W.worker.fetch(new Request('https://proxy.test/qualify/decisions'), {}, {})).status, 501);

  // Event copies
  const id = models[0].Event.UUID;
  upstreamCalls = 0;
  const r1 = await call('/qualify/event/' + id), r2 = await call('/qualify/event/' + id);
  eq('event: first load from Sporttech and kept', [r1.headers.get('X-Qualify-Source'), r2.headers.get('X-Qualify-Source'), upstreamCalls], ['saved-now', 'saved', 1]);
  eq('event: copy reads the same', (await r2.json()).Competitions, W.slimEvent(models[0]).Competitions);
  const live = models[1].Event.UUID; upstreamCalls = 0;
  const l1 = await call('/qualify/event/' + live), l2 = await call('/qualify/event/' + live);
  eq('event: live events are not kept', [l1.headers.get('X-Qualify-Source'), l2.headers.get('X-Qualify-Source'), upstreamCalls], ['live', 'live', 2]);
  eq('event: refresh needs the password', (await post('/qualify/event/' + id + '/refresh', {}, '')).status, 401);
  await post('/qualify/event/' + id + '/refresh', {}, 'jump');
  eq('event: refresh forgets the copy', (await call('/qualify/event/' + id)).headers.get('X-Qualify-Source'), 'saved-now');
  eq('event: unknown event', (await call('/qualify/event/00000000-0000-4000-8000-000000000000')).status, 404);
  eq('proxy still forwards results', (await call('/events/' + id + '/ovs/api/event?x=1')).status, 200);
  eq('proxy still refuses other paths', (await call('/admin')).status, 403);


  /* ---------------- Judge assessment ---------------- */
  const A = require('../js/assess-rules.js'), D = require('../js/dd-rules.js');
  const akv = {};
  const aEnv = { ASSESS_ADMIN_PASSWORD: 'tuck', ASSESS: {
    get: async k => (k in akv ? akv[k] : null), put: async (k, v) => { akv[k] = v; }, delete: async k => { delete akv[k]; },
    list: async ({ prefix, cursor }) => { const all = Object.keys(akv).filter(k => k.startsWith(prefix)).sort(); const from = +(cursor || 0);
      return { keys: all.slice(from, from + 2).map(name => ({ name })), list_complete: from + 2 >= all.length, cursor: String(from + 2) }; } } };
  const apost = (p, body, pw, origin) => W.worker.fetch(new Request('https://proxy.test' + p, { method: 'POST', body: JSON.stringify(body || {}),
    headers: { Origin: origin || 'https://www.judgle.com', 'Content-Type': 'application/json', 'X-Admin-Password': pw || '' } }), aEnv, {});
  const admin = (op, extra) => apost('/assess/admin/change', Object.assign({ op, by: 'GA Ed' }, extra), 'tuck');

  eq('assess: no KV binding says so', (await W.worker.fetch(new Request('https://proxy.test/assess/join', { method: 'POST', body: '{}', headers: { Origin: 'https://www.judgle.com' } }), {}, {})).status, 501);
  eq('assess: admin needs the password', (await apost('/assess/admin/state', {}, 'nope')).status, 401);
  eq('assess: QUALIFY editor password does not open it', (await apost('/assess/admin/state', {}, 'jump')).status, 401);
  eq('assess: other pages refused', (await apost('/assess/admin/state', {}, 'tuck', 'https://evil.example')).status, 403);
  eq('assess: CORS allows the admin header', (await call('/assess/join', { method: 'OPTIONS' })).headers.get('Access-Control-Allow-Headers').includes('X-Admin-Password'), true);
  eq('assess: empty to start', await (await apost('/assess/admin/state', {}, 'tuck')).json(), { version: 0, packs: [], courses: [], log: [] });

  // Exam pack: TRP execution (complete routine with landing, and an interrupted one), DMT DD, and a practice section.
  const canon = (d, c) => c.map(x => A.canonCode(d, x, D));
  const pack = { name: 'Advanced Silver exam', sections: [
    { type: 'E', disc: 'TRP', title: 'A TRP Execution', tol: 1, routines: [
      { title: 'R1', video: { provider: 'drive', id: '1AbCdEfGhIjKlMnOpQrStUv' }, skills: 10, panel: { ded: [2, 1, 3, 2, 2, 1, 1, 2, 3, 2], tol: [1, 1, 1, 1, 1, 1, 1, 1, 1, 0], land: 1, landTol: 1 } },
      { title: 'R2 interrupted', video: { provider: 'drive', id: '<script>bad' }, skills: 7, panel: { ded: [1, 1, 1, 1, 1, 1, 1], land: 5 } }] },
    { type: 'DD', disc: 'DMT', title: 'B DMT DD', routines: [
      { title: 'P1', video: null, skills: 2, panel: { codes: ['801<', '42/'], canon: canon('DMT', ['801<', '42/']), dd: [28, 9], total: 37 } }] },
    { type: 'E', disc: 'TUM', title: 'Practice', practice: true, routines: [{ title: 'T1', skills: 8, panel: { ded: [1, 1, 1, 1, 1, 1, 1, 1], land: 0 } }] }] };
  let st = await (await admin('savePack', { pack })).json();
  const pk = st.packs[0];
  eq('assess: pack saved with ids and logged', [st.packs.length, /^[a-z0-9]+$/.test(pk.id), pk.sections.map(s => s.routines.length).join(), st.log[0].text], [1, true, '2,1,1', 'Added exam pack Advanced Silver exam (3 sections)']);
  eq('assess: bad video link dropped', pk.sections[0].routines[1].video, null);
  eq('assess: interrupted routine has no landing; blank tolerances take the section default', [pk.sections[0].routines[1].panel.land, pk.sections[0].routines[1].panel.tol[0]], [null, 1]);
  eq('assess: course needs a pack', (await (await admin('saveCourse', { course: { name: 'X', packId: 'nope' } })).json()).error, 'Choose an exam pack.');
  st = await (await admin('saveCourse', { course: { name: 'NSW Advanced Silver May 2026', packId: pk.id, feedback: 'full', passMark: 70, shuffle: true } })).json();
  const course = st.courses[0];
  eq('assess: course gets an 8 character code', /^[A-HJ-NP-Z2-9]{8}$/.test(course.code), true);
  const who = { code: course.code.slice(0, 4).toLowerCase() + '-' + course.code.slice(4), name: '  Jo   Judge ', gaNo: '12345' };

  // Judge
  eq('judge: wrong code', (await apost('/assess/join', { code: 'NOPE', name: 'Jo' })).status, 404);
  eq('judge: needs a name', (await apost('/assess/join', { code: course.code, name: '' })).status, 400);
  const joined = await (await apost('/assess/join', who)).json();
  const sent = JSON.stringify(joined.pack);
  eq('judge: code works in any case with a dash; name tidied', [joined.course.name, joined.judge.name], ['NSW Advanced Silver May 2026', 'Jo Judge']);
  eq('judge: panel answers are never sent (except practice)', [/"ded":\[2,1,3/.test(sent), /801</.test(sent), /"total":37/.test(sent), !!joined.pack.sections[2].routines[0].panel, !!joined.pack.sections[0].routines[0].panel], [false, false, false, true, false]);
  eq('judge: nothing saved yet', [joined.saved, joined.result], [null, null]);
  eq('judge: no section or routine titles sent (judges see Section A, Routine 1 of 2)', /A TRP Execution|"R1"|R2 interrupted|"title"/.test(sent), false);
  const ids = pk.sections.map(s => s.routines.map(r => r.id));
  const ans = {};
  ans[ids[0][0]] = { e: [2, 2, 3, 0, 2, 1, 1, 2, 3, 3], land: 2, secs: 95 };      // skill 4 too low by 0.2, skill 10 out (tolerance 0)
  ans[ids[0][1]] = { e: [1, 1, 1, 1, 1, 1, 9], land: 5 };                           // 9 not allowed: blank; landing ignored (interrupted)
  ans[ids[1][0]] = { codes: ['8-1<', '42'], canon: canon('DMT', ['8-1<', '42']), dd: [28, 8], total: 36 };
  eq('judge: autosave', (await apost('/assess/save', Object.assign({ answers: ans }, who))).status, 200);
  const again = await (await apost('/assess/join', Object.assign({}, who, { name: 'jo judge' }))).json();
  eq('judge: same name (any case) resumes saved answers, cleaned', [again.saved.answers[ids[0][1]].e[6], again.saved.answers[ids[0][1]].land, again.saved.submittedAt], [null, null, null]);
  const early = await (await apost('/assess/submit', Object.assign({ answers: ans }, who))).json();
  eq('judge: results held back until released (no answers in the reply)', [early.result.level, /"items"|"pct"/.test(JSON.stringify(early))], ['pending', false]);
  eq('judge: coming back before release still pending', (await (await apost('/assess/join', who)).json()).result.level, 'pending');
  st = await (await admin('release', { id: course.id, released: true })).json();
  eq('admin: release logged', st.log[0].text, 'Released results for NSW Advanced Silver May 2026');
  const sub = { result: (await (await apost('/assess/join', who)).json()).result };
  // Items: R1 10 + landing = 11 (hits: 1,2,3,5,6,7,8,9 + landing 2 vs 1 = 9); R2 7 (6 hits); DD: 2 codes + 2 values + total = 5 (2 codes, 1 value) -> 9+6+3 = 18 of 23
  eq('judge: submit marks against the panel', [sub.result.hits, sub.result.count, sub.result.pct, sub.result.pass], [18, 23, 78.3, true]);
  const ar1 = sub.result.sections[0].routines.find(r => r.id === ids[0][0]);
  eq('judge: full feedback shows each item', ar1.items.map(i => i.hit ? 1 : 0).join(''), '11101111101');
  eq('judge: E-Score judge vs panel (tenths)', [ar1.ePanel, ar1.eJudge], [100 - 19 - 1, 100 - 19 - 2]);
  eq('judge: DD codes match in any spelling', sub.result.sections[1].routines[0].items.map(i => i.kind + (i.hit ? '+' : '-')).join(' '), 'code+ dd+ code+ dd- total-');
  eq('judge: practice not counted', sub.result.sections.length, 2);
  eq('judge: feedback has no titles either', /"title"/.test(JSON.stringify(sub.result)), false);
  eq('judge: E deductions: too much on average, spread', [sub.result.bias, sub.result.mad], [0.06, 0.29]);
  eq('judge: cannot change after submitting', (await apost('/assess/save', Object.assign({ answers: {} }, who))).status, 409);
  eq('judge: cannot submit twice', (await apost('/assess/submit', Object.assign({ answers: ans }, who))).status, 409);
  eq('judge: sees their result when they come back', (await (await apost('/assess/join', who)).json()).result.pct, 78.3);

  // Second judge, feedback "score" only, then admin results
  await apost('/assess/submit', { code: course.code, name: 'Sam Spot', answers: { [ids[0][0]]: { e: [2, 1, 3, 2, 2, 1, 1, 2, 3, 2], land: 1 } } });
  await apost('/assess/save', { code: course.code, name: 'Kim Draft', answers: {} });
  await admin('saveCourse', { course: Object.assign({}, course, { feedback: 'score', released: false }) });
  eq('admin: saving a course keeps it released (only Release / Withdraw change that)', JSON.parse(akv.config).courses[0].released, true);
  const scoreOnly = (await (await apost('/assess/join', who)).json()).result;
  eq('judge: score-only feedback has no answers', [scoreOnly.level, scoreOnly.pct, JSON.stringify(scoreOnly).includes('"items"')], ['score', 78.3, false]);
  await admin('saveCourse', { course: Object.assign({}, course, { feedback: 'none' }) });
  eq('judge: no feedback', (await (await apost('/assess/join', who)).json()).result, { level: 'none' });
  const res = await (await apost('/assess/admin/results', { courseId: course.id }, 'tuck')).json();
  eq('results: every judge, placed (drafts last)', res.judges.map(j => [j.name, j.place, j.submittedAt ? 1 : 0]), [['Jo Judge', 1, 1], ['Sam Spot', 2, 1], ['Kim Draft', null, 0]]);
  eq('results: unanswered items count as missed', [res.judges[1].hits, res.judges[1].count, res.judges[1].blank], [11, 23, 12]);
  // Correcting the panel re-marks everyone
  const fixed = JSON.parse(JSON.stringify(pk)); fixed.sections[1].routines[0].panel.dd[1] = 8; fixed.sections[1].routines[0].panel.total = 36;
  st = await (await admin('savePack', { pack: fixed })).json();
  eq('results: corrected answer re-marks (logged)', [(await (await apost('/assess/admin/results', { courseId: course.id }, 'tuck')).json()).judges[0].hits, /re-marked/.test(st.log[0].text)], [20, true]);
  eq('admin: cannot delete a pack a course uses', (await (await admin('deletePack', { id: pk.id })).json()).error, 'A course uses this exam pack. Delete the course first.');
  await admin('reopen', { courseId: course.id, key: res.judges[0].key });
  eq('admin: reopen lets the judge change answers', (await apost('/assess/save', Object.assign({ answers: ans }, who))).status, 200);
  const oldCode = course.code;
  st = await (await admin('newCode', { id: course.id })).json();
  eq('admin: new code; the old one stops working', [st.courses[0].code !== oldCode, (await apost('/assess/join', who)).status], [true, 404]);
  const c2 = st.courses[0];
  await admin('saveCourse', { course: Object.assign({}, c2, { closes: '2020-01-01' }) });
  eq('judge: closed course says so', (await (await apost('/assess/save', { code: c2.code, name: 'Sam Spot', answers: {} })).json()).error, 'This course closed on 2020-01-01.');
  eq('judge: after closing, a submitted judge can still see their result', (await apost('/assess/join', { code: c2.code, name: 'Sam Spot' })).status, 200);
  await admin('saveCourse', { course: Object.assign({}, c2, { opens: '2099-01-01', closes: '' }) });
  eq('judge: not open yet', (await (await apost('/assess/join', { code: c2.code, name: 'New One' })).json()).error, 'This course opens on 2099-01-01.');
  // Copy: a fresh course, own code, nothing released, logged as a copy
  st = await (await admin('saveCourse', { copyOf: c2.id, course: Object.assign({}, c2, { id: '', name: 'QLD Advanced Silver June 2026', opens: '', closes: '' }) })).json();
  const cp = st.courses.find(c => c.name === 'QLD Advanced Silver June 2026');
  eq('copy: new course with its own code, same pack, not released', [st.courses.length, cp.code !== c2.code, cp.packId === c2.packId, cp.released, cp.feedback], [2, true, true, false, 'none']);
  eq('copy: logged', st.log[0].text, 'Copied NSW Advanced Silver May 2026 to course QLD Advanced Silver June 2026 (Advanced Silver exam)');
  eq('copy: no judges carried over', (await (await apost('/assess/admin/results', { courseId: cp.id }, 'tuck')).json()).judges.length, 0);
  await admin('deleteCourse', { id: cp.id });
  // Withdraw, then release automatically when the course closes
  await admin('release', { id: c2.id, released: false });
  await admin('saveCourse', { course: Object.assign({}, c2, { opens: '', closes: '2020-01-01', feedback: 'score', releaseOnClose: false }) });
  eq('release: withdrawn, closed, no automatic release: still pending', (await (await apost('/assess/join', { code: c2.code, name: 'Sam Spot' })).json()).result.level, 'pending');
  await admin('saveCourse', { course: Object.assign({}, c2, { opens: '', closes: '2020-01-01', feedback: 'score', releaseOnClose: true }) });
  eq('release: automatic once the course has closed', (await (await apost('/assess/join', { code: c2.code, name: 'Sam Spot' })).json()).result.level, 'score');
  eq('release: automatic waits while the course is open', W.released({ releaseOnClose: true, closes: '2099-01-01' }, Date.now()), false);
  eq('release: a course closed by hand counts as closed', W.released({ releaseOnClose: true, closed: true }, Date.now()), true);
  st = await (await admin('deleteCourse', { id: c2.id })).json();
  eq('admin: deleting a course deletes its judges\' answers', [st.courses.length, Object.keys(akv).filter(k => /^(sub|done):/.test(k)).length, /and its 3 judge results/.test(st.log[0].text)], [0, 0, true]);
  eq('admin: unknown change', (await admin('nope')).status, 400);
  // A submission can't be undone by an autosave that lands late
  {
    st = await (await admin('saveCourse', { course: { name: 'Race course', packId: pk.id, feedback: 'score' } })).json();
    const rc = st.courses.find(c => c.name === 'Race course');
    const as = (name, extra) => Object.assign({ code: rc.code, name }, extra);
    const land = n => ({ [ids[0][0]]: { e: [2, 1, 3, 2, 2, 1, 1, 2, 3, 2], land: n } });
    const rows = async () => (await (await apost('/assess/admin/results', { courseId: rc.id }, 'tuck')).json()).judges;
    const row = async name => (await rows()).find(j => j.name === name);
    const saved = async name => (await (await apost('/assess/join', as(name))).json()).saved;
    const kept = () => Object.keys(akv).filter(k => k.includes(':' + rc.id + ':'));
    const realPut = aEnv.ASSESS.put;
    // Holds the next KV write until let go, and says when it has been reached
    const holdNextPut = () => {
      let letGo, reached;
      const gate = new Promise(r => { letGo = r; }), atPut = new Promise(r => { reached = r; });
      aEnv.ASSESS.put = async (k, v) => { aEnv.ASSESS.put = realPut; reached(); await gate; return realPut(k, v); };
      return { atPut, letGo };
    };
    for (const first of [true, false]) {
      const name = first ? 'Race First' : 'Race Later';
      if (!first) await apost('/assess/save', as(name, { answers: land(1) }));
      const hold = holdNextPut();
      const slow = apost('/assess/save', as(name, { answers: land(2) }));
      await hold.atPut;
      const sent = await apost('/assess/submit', as(name, { answers: land(3) }));
      hold.letGo(); await slow;
      const now = await saved(name), r = await row(name);
      eq('race: still submitted when an autosave lands after it (' + (first ? 'first' : 'later') + ' autosave)',
        [sent.status, !!now.submittedAt, now.answers[ids[0][0]].land, !!r.submittedAt, r.place !== null], [200, true, 3, true, true]);
      eq('race: and nothing can be changed after (' + (first ? 'first' : 'later') + ' autosave)',
        [(await apost('/assess/save', as(name, { answers: {} }))).status, (await apost('/assess/submit', as(name, { answers: {} }))).status], [409, 409]);
    }
    eq('race: each judge listed once', (await rows()).map(j => j.name).sort(), ['Race First', 'Race Later']);
    let puts = 0;
    aEnv.ASSESS.put = async (k, v) => { puts++; return realPut(k, v); };
    await apost('/assess/save', as('Count Writes', { answers: land(1) })); await apost('/assess/submit', as('Count Writes', { answers: land(1) }));
    aEnv.ASSESS.put = realPut;
    eq('submit: one KV write for the autosave, one for the submission', puts, 2);
    // Reopen, for a submission stored either way: the submitted answers come back, can be changed and submitted again
    akv['sub:' + rc.id + ':' + W.judgeKey('Old Shape', '')] = JSON.stringify({ name: 'Old Shape', gaNo: '', answers: land(5), startedAt: '2026-01-01T00:00:00.000Z', savedAt: '2026-01-01T01:00:00.000Z', submittedAt: '2026-01-01T01:00:00.000Z' });
    eq('old submission: still counts as submitted', [(await saved('Old Shape')).submittedAt, (await row('Old Shape')).submittedAt, (await row('Old Shape')).place !== null], ['2026-01-01T01:00:00.000Z', '2026-01-01T01:00:00.000Z', true]);
    eq('old submission: cannot be changed or sent again', [(await apost('/assess/save', as('Old Shape', { answers: {} }))).status, (await apost('/assess/submit', as('Old Shape', { answers: {} }))).status], [409, 409]);
    for (const [name, was] of [['Old Shape', 5], ['Race First', 3]]) {
      const op = await admin('reopen', { courseId: rc.id, key: (await row(name)).key });
      const back = await saved(name);
      eq('reopen: ' + name + ' is open again with the submitted answers', [op.status, back.submittedAt, back.answers[ids[0][0]].land, (await row(name)).submittedAt], [200, null, was, null]);
      eq('reopen: ' + name + ' can save, then submit again', [(await apost('/assess/save', as(name, { answers: land(0) }))).status, (await apost('/assess/submit', as(name, { answers: land(10) }))).status], [200, 200]);
      const again2 = await saved(name);
      eq('reopen: ' + name + ' counts as submitted again', [!!again2.submittedAt, again2.answers[ids[0][0]].land, !!(await row(name)).submittedAt], [true, 10, true]);
    }
    // Deleting leaves nothing behind (a leftover would bring the judge back)
    await admin('deleteJudge', { courseId: rc.id, key: (await row('Race First')).key });
    eq('delete judge: autosave and submission both gone', [kept().filter(k => /race%20first/.test(k)).length, await row('Race First'), await saved('Race First')], [0, undefined, null]);
    eq('delete judge: already gone', (await admin('deleteJudge', { courseId: rc.id, key: W.judgeKey('Race First', '') })).status, 400);
    await apost('/assess/save', as('Only Draft', { answers: {} })); await apost('/assess/submit', as('Only Done', { answers: {} }));
    st = await (await admin('deleteCourse', { id: rc.id })).json();
    eq('delete course: every autosave and submission gone, each judge counted once', [kept().length, /and its 5 judge results/.test(st.log[0].text)], [0, true]);
  }
  // Restricted to a list of judges
  eq('list: needs at least one judge', (await (await admin('saveCourse', { course: { name: 'L', packId: pk.id, restrict: true, roster: [{ name: 'No Id' }] } })).json()).error,
    'Add at least one judge to the list, or let anyone with the code sign in.');
  st = await (await admin('saveCourse', { course: { name: 'VIC List Course', packId: pk.id, feedback: 'score', restrict: true, roster: [
    { name: 'Jo  Judge', no: '12345', email: ' JO@Club.org ' }, { name: 'Sam Email', email: 'sam@club.org' }, { name: 'Bad' }, { name: 'Dup', no: '12345' }, { name: 'Bad Mail', email: 'nope' }] } })).json();
  const lc = st.courses.find(c => c.name === 'VIC List Course');
  eq('list: cleaned (no id, duplicate and bad email left out; email lower case)', lc.roster, [{ name: 'Jo Judge', no: '12345', email: 'jo@club.org' }, { name: 'Sam Email', no: '', email: 'sam@club.org' }]);
  eq('list: logged with the count', /VIC List Course \(Advanced Silver exam, 2 judges on the list\)/.test(st.log[0].text), true);
  eq('list: needs a number or email', (await (await apost('/assess/join', { code: lc.code, name: 'Jo Judge' })).json()).error, 'This course is only open to judges on its list. Enter your judge number or email.');
  const off = await apost('/assess/join', { code: lc.code, name: 'Jo Judge', gaNo: '99999' });
  eq('list: someone not on the list is refused', [off.status, (await off.json()).error], [403, 'You\'re not on the list for this course. Check your judge number or email, or contact the course organiser.']);
  const byMail = await (await apost('/assess/join', { code: lc.code, name: 'jo', gaNo: ' JO@club.ORG' })).json();
  eq('list: email matches without capitals or spaces; the name comes from the list', [byMail.judge.name, byMail.pack.sections.length], ['Jo Judge', 3]);
  await apost('/assess/save', { code: lc.code, name: 'whoever', gaNo: 'jo@club.org', answers: { [ids[0][0]]: { e: [2, 1, 3, 2, 2, 1, 1, 2, 3, 2], land: 1 } } });
  const byNo = await (await apost('/assess/join', { code: lc.code, name: 'Someone Else', gaNo: '12345' })).json();
  eq('list: the number finds the same answers as the email', [byNo.judge.name, byNo.saved && byNo.saved.answers[ids[0][0]].land], ['Jo Judge', 1]);
  let lr = await (await apost('/assess/admin/results', { courseId: lc.id }, 'tuck')).json();
  eq('list: results show who has started and who has not', [lr.judges.map(j => [j.name, j.gaNo, j.offList]), lr.notStarted], [[['Jo Judge', '12345', false]], [{ name: 'Sam Email', no: '', email: 'sam@club.org' }]]);
  await admin('saveCourse', { course: Object.assign({}, lc, { roster: [{ name: 'Sam Email', email: 'sam@club.org' }] }) });
  eq('list: taken off the list, can\'t sign in again', (await apost('/assess/join', { code: lc.code, name: 'Jo Judge', gaNo: '12345' })).status, 403);
  lr = await (await apost('/assess/admin/results', { courseId: lc.id }, 'tuck')).json();
  eq('list: their answers are kept, marked not on the list', [lr.judges.length, lr.judges[0].offList, lr.judges[0].hits > 0], [1, true, true]);
  await admin('saveCourse', { course: Object.assign({}, lc, { restrict: false, roster: [] }) });
  eq('list: an open course takes an email in place of a number', (await (await apost('/assess/join', { code: lc.code, name: 'Open Judge', gaNo: 'open.judge@club.org' })).json()).judge.gaNo, 'open.judge@club.org');
  eq('list: open course results list nobody as not started', (await (await apost('/assess/admin/results', { courseId: lc.id }, 'tuck')).json()).notStarted, []);
  await admin('deleteCourse', { id: lc.id });

  // Shuffle: same order for one judge every time, and routines differ between judges somewhere
  const W2 = W.judgePack({ id: 'p', name: 'p', sections: [{ id: 's1', routines: Array.from({ length: 8 }, (_, i) => ({ id: 'r' + i })) }] }, 'a', true);
  const W3 = W.judgePack({ id: 'p', name: 'p', sections: [{ id: 's1', routines: Array.from({ length: 8 }, (_, i) => ({ id: 'r' + i })) }] }, 'a', true);
  const W4 = W.judgePack({ id: 'p', name: 'p', sections: [{ id: 's1', routines: Array.from({ length: 8 }, (_, i) => ({ id: 'r' + i })) }] }, 'b', true);
  const ord = p => p.sections[0].routines.map(r => r.id).join();
  eq('shuffle: steady for a judge, different between judges', [ord(W2) === ord(W3), ord(W2) !== ord(W4), ord(W2).split(',').sort().join() === 'r0,r1,r2,r3,r4,r5,r6,r7'], [true, true, true]);
  eq('codesMatch: worker and page agree', ['01(seat)|01', '01(seat)|01(feet)', '42|42', '42|43', '|'].map(x => { const [a, b] = x.split('|'); return W.codesMatch(a, b) === A.codesMatch(a, b); }).every(Boolean), true);

  // Admin sign-in: the password once, then a signed sign-in that lasts 12 hours
  const sess = (p, token, body) => W.worker.fetch(new Request('https://proxy.test' + p, { method: 'POST', body: JSON.stringify(body || {}),
    headers: { Origin: 'https://www.judgle.com', 'Content-Type': 'application/json', 'X-Admin-Session': token } }), aEnv, {});
  const chk = await (await apost('/assess/admin/check', { name: 'GA Ed' }, 'tuck')).json();
  eq('session: password gives a sign-in for 12 hours, with the name', [chk.ok, chk.name, Math.round((chk.expires - Date.now()) / 36e5), /^\d{13}\.GA%20Ed\.[0-9a-f]{64}$/.test(chk.token)], [true, 'GA Ed', 12, true]);
  eq('session: wrong password gives none', (await apost('/assess/admin/check', { name: 'x' }, 'nope')).status, 401);
  eq('session: the sign-in opens admin', (await sess('/assess/admin/state', chk.token)).status, 200);
  await (await sess('/assess/admin/change', chk.token, { op: 'savePack', by: 'Someone Else', pack: { name: 'Session pack', sections: [] } })).json();
  eq('session: the log names who signed in, not what the page says', JSON.parse(akv.config).log[0].by, 'GA Ed');
  const bad = chk.token.replace(/GA%20Ed/, 'Boss');
  eq('session: a changed sign-in is refused (and says it ended)', [(await sess('/assess/admin/state', bad)).status, (await (await sess('/assess/admin/state', bad)).json()).ended], [401, true]);
  const old = chk.token.split('.'); old[0] = String(Date.now() - 1000);
  eq('session: an expired sign-in is refused', (await sess('/assess/admin/state', old.join('.'))).status, 401);
  aEnv.ASSESS_ADMIN_PASSWORD = 'pike';
  eq('session: changing the admin password signs everyone out', (await sess('/assess/admin/state', chk.token)).status, 401);
  aEnv.ASSESS_ADMIN_PASSWORD = 'tuck';
  eq('session: back again with the old password', (await sess('/assess/admin/state', chk.token)).status, 200);
  const dot = await (await apost('/assess/admin/check', { name: 'J. Smith' }, 'tuck')).json();
  eq('session: a name with a dot works', [(await sess('/assess/admin/state', dot.token)).status, dot.name], [200, 'J. Smith']);
  eq('session: the key is random and kept in KV', /^[0-9a-f]{64}$/.test(akv.sessionKey), true);
  const keep = await (await apost('/assess/admin/check', { name: 'GA Ed', remember: true }, 'tuck')).json();
  eq('session: "Keep me signed in" lasts 30 days', [Math.round((keep.expires - Date.now()) / 864e5), keep.remember, (await sess('/assess/admin/state', keep.token)).status], [30, true, 200]);

  // Editors sign in the same way (AGC Qualification, Athlete Dashboard)
  const ed = await (await post('/qualify/editor', { name: 'Jed', remember: false }, 'jump')).json();
  eq('editor session: password gives a 12-hour sign-in', [ed.ok, ed.name, Math.round((ed.expires - Date.now()) / 36e5)], [true, 'Jed', 12]);
  const epost = (p, body, token) => call(p, { method: 'POST', body: JSON.stringify(body || {}), headers: { Origin: 'https://www.judgle.com', 'Content-Type': 'application/json', 'X-Editor-Session': token } });
  const ed2 = await (await epost('/qualify/decisions', { op: 'notsame', by: 'Not Jed', item: { a: 'x1', b: 'x2' } }, ed.token)).json();
  eq('editor session: makes changes, logged under who signed in', [ed2.notSame.length > 0, ed2.log[0].by], [true, 'Jed']);
  eq('editor session: 30 days when kept', Math.round(((await (await post('/qualify/editor', { name: 'Jed', remember: true }, 'jump')).json()).expires - Date.now()) / 864e5), 30);
  eq('editor session: a changed sign-in is refused', (await epost('/qualify/decisions', { op: 'notsame', item: { a: 'x3', b: 'x4' } }, ed.token.replace('Jed', 'Bob'))).status, 401);
  env.EDITOR_PASSWORD = 'pike';
  eq('editor session: changing the editor password signs editors out', (await epost('/qualify/decisions', { op: 'notsame', item: { a: 'x3', b: 'x4' } }, ed.token)).status, 401);
  env.EDITOR_PASSWORD = 'jump';
  eq('sessions: an editor sign-in does not open admin', (await sess('/assess/admin/state', ed.token)).status, 401);
  eq('sessions: an admin sign-in does not open editing', (await epost('/qualify/decisions', { op: 'notsame', item: { a: 'x5', b: 'x6' } }, chk.token)).status, 401);
  { const shared = {}; const kv = { get: async k => shared[k] || null, put: async (k, v) => { shared[k] = v; }, delete: async k => { delete shared[k]; } };
    const e1 = { EDITOR_PASSWORD: 'same', ASSESS_ADMIN_PASSWORD: 'same', QUALIFY: kv, ASSESS: Object.assign({ list: async () => ({ keys: [], list_complete: true }) }, kv) };
    const go = (p, h) => W.worker.fetch(new Request('https://proxy.test' + p, { method: 'POST', body: '{}', headers: Object.assign({ Origin: 'https://www.judgle.com', 'Content-Type': 'application/json' }, h) }), e1, {});
    const t = (await (await go('/qualify/editor', { 'X-Editor-Password': 'same' })).json()).token;
    eq('sessions: kept apart even with the same password and storage', (await go('/assess/admin/state', { 'X-Admin-Session': t })).status, 401); }
  eq('session: CORS allows both sign-in headers', (await call('/assess/join', { method: 'OPTIONS' })).headers.get('Access-Control-Allow-Headers').includes('X-Editor-Session'), true);
  eq('session: CORS allows the sign-in header', (await call('/assess/join', { method: 'OPTIONS' })).headers.get('Access-Control-Allow-Headers').includes('X-Admin-Session'), true);

  // Lockout: 10 wrong passwords from one address, then 15 minutes refused (even the right one); other addresses unaffected
  const from = (ip, pw) => W.worker.fetch(new Request('https://proxy.test/assess/admin/check', { method: 'POST', body: '{}',
    headers: { Origin: 'https://www.judgle.com', 'Content-Type': 'application/json', 'X-Admin-Password': pw, 'CF-Connecting-IP': ip } }), aEnv, {});
  const ttl = []; const put0 = aEnv.ASSESS.put; aEnv.ASSESS.put = async (k, v, o) => { if (k.startsWith('fail:')) ttl.push(o && o.expirationTtl); return put0(k, v); };
  const tries = []; for (let i = 0; i < 10; i++) tries.push((await from('203.0.113.9', 'guess' + i)).status);
  eq('lockout: 10 wrong passwords are just wrong', tries.every(x => x === 401), true);
  const lk = await from('203.0.113.9', 'tuck');
  eq('lockout: then the address is refused, even with the right password', [lk.status, /15 minutes/.test((await lk.json()).error)], [429, true]);
  eq('lockout: counts expire after 15 minutes', ttl.every(x => x === 900) && ttl.length === 10, true);
  const n = ttl.length; await from('203.0.113.9', 'again');
  eq('lockout: no more saves once locked', ttl.length, n);
  eq('lockout: other addresses still sign in', (await from('198.51.100.7', 'tuck')).status, 200);
  aEnv.ASSESS.put = put0;
  const ep = ip => W.worker.fetch(new Request('https://proxy.test/qualify/editor', { method: 'POST', body: '{}', headers: { Origin: 'https://www.judgle.com', 'X-Editor-Password': 'nope', 'CF-Connecting-IP': ip } }), env, {});
  for (let i = 0; i < 10; i++) await ep('203.0.113.50');
  eq('lockout: editor password too', (await ep('203.0.113.50')).status, 429);

  // One-off cleanup: an editor signing in deletes event copies from older versions (v3 and before held full dates of birth)
  { const kv = {}; let deletes = 0, lists = 0;
    const C = { SLIM_VERSION: src.match(/const SLIM_VERSION = '([^']+)'/)[1], TIDY_MAX: +src.match(/const TIDY_MAX = (\d+)/)[1] };   // consts aren't on the sandbox
    const tkv = { get: async k => (k in kv ? kv[k] : null), put: async (k, v) => { kv[k] = v; }, delete: async k => { deletes++; delete kv[k]; },
      list: async ({ prefix, cursor }) => { lists++; const all = Object.keys(kv).filter(k => k.startsWith(prefix)).sort(); const from = +(cursor || 0);
        return { keys: all.slice(from, from + 3).map(name => ({ name })), list_complete: from + 3 >= all.length, cursor: String(from + 3) }; } };
    const cur = 'event:' + C.SLIM_VERSION + ':';
    ['event:v2:a', 'event:v3:a', 'event:v3:b', 'event:v4:c', cur + 'a', cur + 'b', 'decisions', 'sessionKey'].forEach(k => { kv[k] = '{}'; });
    const tenv = { EDITOR_PASSWORD: 'jump', QUALIFY: tkv }, waits = [];
    const signIn = () => W.worker.fetch(new Request('https://proxy.test/qualify/editor', { method: 'POST', body: '{}', headers: { Origin: 'https://www.judgle.com', 'X-Editor-Password': 'jump' } }), tenv, { waitUntil: p => waits.push(p) });
    eq('cleanup: signing in still works', (await signIn()).status, 200);
    await Promise.all(waits);
    eq('cleanup: older event copies deleted; this version\'s copies and everything else kept', Object.keys(kv).filter(k => k !== 'tidied').sort(), [cur + 'a', cur + 'b', 'decisions', 'sessionKey'].sort());
    eq('cleanup: done once for this version', [kv.tidied, deletes], [C.SLIM_VERSION, 4]);
    const l0 = lists; await signIn(); await Promise.all(waits);
    eq('cleanup: not run again (no list, no deletes)', [lists, deletes], [l0, 4]);
    // A big backlog is done in parts, TIDY_MAX at a time, across sign-ins
    delete kv.tidied; for (let i = 0; i < C.TIDY_MAX + 5; i++) kv['event:v3:x' + String(i).padStart(4, '0')] = '{}';
    deletes = 0; await signIn(); await Promise.all(waits);
    eq('cleanup: at most TIDY_MAX deletes a time, not marked done yet', [deletes, kv.tidied], [C.TIDY_MAX, undefined]);
    await signIn(); await Promise.all(waits);
    eq('cleanup: the rest next time, then marked done', [deletes, kv.tidied, Object.keys(kv).filter(k => /^event:v3:/.test(k)).length], [C.TIDY_MAX + 5, C.SLIM_VERSION, 0]);
    const broken = Object.assign({}, tkv, { list: async () => { throw new Error('KV down'); } });
    eq('cleanup: a KV problem never stops signing in', (await W.worker.fetch(new Request('https://proxy.test/qualify/editor', { method: 'POST', body: '{}', headers: { Origin: 'https://www.judgle.com', 'X-Editor-Password': 'jump' } }), { EDITOR_PASSWORD: 'jump', QUALIFY: Object.assign(broken, { get: async k => (k === 'tidied' ? null : tkv.get(k)) }) }, {})).status, 200); }

  /* ---------------- Judge allocation ---------------- */
  { const kv = {};
    const aenv = { ALLOC_PASSWORD: 'barani', EDITOR_PASSWORD: 'jump', QUALIFY: { get: async k => (k in kv ? kv[k] : null), put: async (k, v) => { kv[k] = v; }, delete: async k => { delete kv[k]; } } };
    const go = (p, body, h, e) => W.worker.fetch(new Request('https://proxy.test' + p, { method: 'POST', body: JSON.stringify(body || {}),
      headers: Object.assign({ Origin: 'https://www.judgle.com', 'Content-Type': 'application/json' }, h || {}) }), e || aenv, {});
    eq('alloc: no password set says so', (await go('/alloc/get', {}, { 'X-Alloc-Password': 'x' }, { QUALIFY: aenv.QUALIFY })).status, 501);
    eq('alloc: nothing without signing in', (await go('/alloc/get')).status, 401);
    eq('alloc: wrong password refused', (await go('/alloc/get', {}, { 'X-Alloc-Password': 'jump' })).status, 401);
    eq('alloc: editor sign-in does not open it', (await go('/alloc/get', {}, { 'X-Alloc-Session': JSON.parse(await (await go('/qualify/editor', {}, { 'X-Editor-Password': 'jump' })).text()).token })).status, 401);
    eq('alloc: other pages refused', (await go('/alloc/get', {}, { 'X-Alloc-Password': 'barani', Origin: 'https://evil.example' })).status, 403);
    eq('alloc: GET refused', (await W.worker.fetch(new Request('https://proxy.test/alloc/get', { headers: { Origin: 'https://www.judgle.com' } }), aenv, {})).status, 404);
    const si = await (await go('/alloc/signin', { name: 'Jed', remember: true }, { 'X-Alloc-Password': 'barani' })).json();
    const S = { 'X-Alloc-Session': si.token };
    eq('alloc: sign-in for 30 days', [si.name, Math.round((si.expires - Date.now()) / 864e5)], ['Jed', 30]);
    eq('alloc: empty to start', await (await go('/alloc/get', {}, S)).json(), { rev: 0, at: '', by: '', revs: {}, parts: {} });
    const s1 = await (await go('/alloc/save', { base: {}, parts: { register: { judges: [{ id: 'a' }] }, alloc: { 'baku|TRP': ['a'] } } }, S)).json();
    eq('alloc: save', [s1.ok, s1.rev, s1.revs], [true, 1, { register: 1, alloc: 1 }]);
    const g = await (await go('/alloc/get', {}, S)).json();
    eq('alloc: read back, with who saved', [g.parts.alloc, g.by, g.rev], [{ 'baku|TRP': ['a'] }, 'Jed', 1]);
    const s2 = await (await go('/alloc/save', { base: { noms: 0 }, parts: { noms: { a: { baku: ['TRP'] } } } }, S)).json();
    eq('alloc: a part nobody else changed saves', [s2.rev, s2.revs.noms, s2.revs.alloc], [2, 2, 1]);
    const c = await go('/alloc/save', { base: { alloc: 0 }, parts: { alloc: {} } }, S);
    const cj = await c.json();
    eq('alloc: stale part refused with the current plan', [c.status, cj.stale, cj.parts.alloc], [409, ['alloc'], { 'baku|TRP': ['a'] }]);
    const sn = await (await go('/alloc/save', { base: { notes: 0 }, parts: { notes: { 'baku|TRP|a': 'Reserve' } } }, S)).json();
    eq('alloc: notes save as their own part', [sn.ok, sn.revs.notes, sn.revs.alloc], [true, 3, 1]);
    eq('alloc: notes read back', (await (await go('/alloc/get', {}, S)).json()).parts.notes, { 'baku|TRP|a': 'Reserve' });
    eq('alloc: history needs the sign-in', (await go('/alloc/log')).status, 401);
    eq('alloc: history empty until a save says what changed', await (await go('/alloc/log', {}, S)).json(), { log: [] });
    await go('/alloc/save', { base: { notes: 3 }, parts: { notes: {} }, log: ['Note removed', 7, ''] }, S);
    await go('/alloc/save', { base: { notes: 0 }, parts: { notes: {} }, log: ['Refused save'] }, S);
    const lg = (await (await go('/alloc/log', {}, S)).json()).log;
    eq('alloc: history keeps who and what, and nothing from a refused save', lg.map(x => [x.by, x.t, !!x.at]), [['Jed', ['Note removed'], true]]);
    eq('alloc: the history is not sent with the plan', JSON.stringify(await (await go('/alloc/get', {}, S)).json()).includes('Note removed'), false);
    eq('alloc: bad part refused', (await go('/alloc/save', { base: {}, parts: { alloc: [] } }, S)).status, 400);
    eq('alloc: unknown parts ignored', (await go('/alloc/save', { base: {}, parts: { other: {} } }, S)).status, 400);
    eq('alloc: too big refused', (await go('/alloc/save', { base: { set: 0 }, parts: { set: { x: 'y'.repeat(500000) } } }, S)).status, 413);
    eq('alloc: CORS allows the sign-in header', (await W.worker.fetch(new Request('https://proxy.test/alloc/get', { method: 'OPTIONS' }), aenv, {})).headers.get('Access-Control-Allow-Headers').includes('X-Alloc-Session'), true);
    aenv.ALLOC_PASSWORD = 'changed';
    eq('alloc: changing the password signs everyone out', (await go('/alloc/get', {}, S)).status, 401);
  }

  /* ---------------- Squad (made-up athletes only) ---------------- */
  { const kv = {}, puts = [];
    const senv = { EDITOR_PASSWORD: 'jump', ALLOC_PASSWORD: 'barani', QUALIFY: { get: async k => (k in kv ? kv[k] : null), put: async (k, v) => { puts.push(k); kv[k] = v; }, delete: async k => { delete kv[k]; } } };
    const go = (p, body, h, e) => W.worker.fetch(new Request('https://proxy.test' + p, { method: 'POST', body: JSON.stringify(body || {}),
      headers: Object.assign({ Origin: 'https://www.judgle.com', 'Content-Type': 'application/json' }, h || {}) }), e || senv, {});
    eq('squad: nothing without signing in, and no password yet says so', await (async () => { const r = await go('/squad/get'); return [r.status, /no selectors' password yet/.test((await r.json()).error)]; })(), [401, true]);
    eq('squad: GET refused (nothing is public)', (await W.worker.fetch(new Request('https://proxy.test/squad/get', { headers: { Origin: 'https://www.judgle.com' } }), senv, {})).status, 404);
    eq('squad: other pages refused', (await go('/squad/get', {}, { 'X-Editor-Password': 'jump', Origin: 'https://evil.example' })).status, 403);
    eq('squad: wrong editor password refused', (await go('/squad/get', {}, { 'X-Editor-Password': 'barani' })).status, 401);
    eq('squad: an allocation sign-in does not open it', (await go('/squad/get', {}, { 'X-Editor-Session': (await (await go('/alloc/signin', {}, { 'X-Alloc-Password': 'barani' })).json()).token })).status, 401);
    const E = { 'X-Editor-Session': (await (await go('/qualify/editor', { name: 'Ed' }, { 'X-Editor-Password': 'jump' })).json()).token };
    eq('squad: an editor opens it, empty to start', await (await go('/squad/get', {}, E)).json(), { rev: 0, at: '', by: '', title: '', athletes: [], canEdit: true, password: { on: false } });
    const s1 = await (await go('/squad/save', { base: 0, title: ' 2027 Squad ', athletes: [{ n: ' Ann  Example ', g: 'F', k: 'ann example|2004', x: 'y' }, { n: 'ann example' }, { n: '' }, { n: 'Bo Sample', g: 'Q', d: 'DMT' }, { n: 'Ann Example', g: 'F', d: 'DMT' }, { n: 'bo sample', d: 'DMT' }] }, E)).json();
    eq('squad: save tidies names and drops repeats within a discipline', [s1.rev, s1.by, s1.title, s1.athletes], [1, 'Ed', '2027 Squad', [{ n: 'Ann Example', g: 'F', d: 'TRP', k: 'ann example|2004' }, { n: 'Bo Sample', g: '', d: 'DMT', k: '' }, { n: 'Ann Example', g: 'F', d: 'DMT', k: '' }]]);
    const st = await go('/squad/save', { base: 0, title: 'Old', athletes: [{ n: 'Cy Other' }] }, E), stj = await st.json();
    eq('squad: a save from an out-of-date page is refused with the squad as it is', [st.status, stj.title, stj.athletes.length], [409, '2027 Squad', 3]);
    eq('squad: an empty list is refused', (await go('/squad/save', { base: 1, athletes: [] }, E)).status, 400);
    eq('squad: too big refused', (await go('/squad/save', { base: 1, athletes: [{ n: 'x'.repeat(70000) }] }, E)).status, 413);
    const p1 = await (await go('/squad/password', { op: 'new' }, E)).json(), code = p1.newPassword;
    eq('squad: a password is made, in three groups of four', [/^[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}-[A-HJ-NP-Z2-9]{4}$/.test(code), p1.password.on, p1.password.by], [true, true, 'Ed']);
    eq('squad: only its hash is kept, and it is not sent again', [JSON.stringify(kv).includes(code) || JSON.stringify(kv).includes(code.replace(/-/g, '')), 'newPassword' in await (await go('/squad/get', {}, E)).json()], [false, false]);
    eq('squad: a wrong selectors password refused', (await go('/squad/signin', {}, { 'X-Squad-Password': 'AAAA-BBBB-CCCC' })).status, 401);
    eq('squad: the editor password is not the selectors password', (await go('/squad/signin', {}, { 'X-Squad-Password': 'jump' })).status, 401);
    const si = await (await go('/squad/signin', { name: 'Sel', remember: true }, { 'X-Squad-Password': code.toLowerCase().replace(/-/g, ' ') })).json(), S = { 'X-Squad-Session': si.token };
    eq('squad: a selector signs in, however it is typed, for 30 days', [si.name, Math.round((si.expires - Date.now()) / 864e5)], ['Sel', 30]);
    eq('squad: a selector sees the squad and nothing about the password', await (await go('/squad/get', {}, S)).json(), { rev: 1, at: s1.at, by: 'Ed', title: '2027 Squad', athletes: s1.athletes, canEdit: false });
    const n = puts.length;
    eq('squad: a selector can change nothing', [(await go('/squad/save', { base: 1, athletes: [{ n: 'Cy Other' }] }, S)).status, (await go('/squad/password', { op: 'new' }, S)).status, (await go('/squad/password', { op: 'off' }, S)).status, puts.length], [403, 403, 403, n]);
    eq('squad: a selector sign-in opens nothing else', [(await go('/judges/get', {}, { 'X-Editor-Session': si.token })).status, (await go('/alloc/get', {}, { 'X-Alloc-Session': si.token })).status, (await go('/qualify/decisions', { op: 'notsame', item: { a: 'a', b: 'b' } }, { 'X-Editor-Session': si.token })).status], [401, 401, 401]);
    eq('squad: an editor sign-in is not a selector sign-in', (await go('/squad/get', {}, { 'X-Squad-Session': E['X-Editor-Session'] })).status, 401);
    eq('squad: unknown paths and changes', [(await go('/squad/other', {}, E)).status, (await go('/squad/password', { op: 'x' }, E)).status], [404, 400]);
    const p2 = (await (await go('/squad/password', { op: 'new' }, E)).json()).newPassword;
    eq('squad: a new password signs selectors out and stops the old one', [p2 !== code, (await go('/squad/get', {}, S)).status, (await go('/squad/signin', {}, { 'X-Squad-Password': code })).status, (await go('/squad/signin', {}, { 'X-Squad-Password': p2 })).status], [true, 401, 401, 200]);
    const off = await (await go('/squad/password', { op: 'off' }, E)).json();
    eq('squad: turned off', [off.password, (await go('/squad/signin', {}, { 'X-Squad-Password': p2 })).status, (await go('/squad/get', {}, E)).status], [{ on: false }, 401, 200]);
    const p3 = (await (await go('/squad/password', { op: 'new' }, E)).json()).newPassword, ip = { 'CF-Connecting-IP': '203.0.113.77' };
    for (let i = 0; i < 10; i++) await go('/squad/signin', {}, Object.assign({ 'X-Squad-Password': 'guess' + i }, ip));
    eq('squad: ten wrong guesses lock that address out, and only that one', [(await go('/squad/signin', {}, Object.assign({ 'X-Squad-Password': p3 }, ip))).status, (await go('/squad/signin', {}, { 'X-Squad-Password': p3 })).status], [429, 200]);
    eq('squad: CORS allows its headers', /X-Squad-Password, X-Squad-Session/.test((await W.worker.fetch(new Request('https://proxy.test/squad/get', { method: 'OPTIONS' }), senv, {})).headers.get('Access-Control-Allow-Headers')), true);
  }

  /* ---------------- Judge history (made-up judges only) ---------------- */
  { const kv = {};
    const jenv = { EDITOR_PASSWORD: 'jump', ALLOC_PASSWORD: 'barani', QUALIFY: { get: async k => (k in kv ? kv[k] : null), put: async (k, v) => { kv[k] = v; }, delete: async k => { delete kv[k]; } } };
    const go = (p, body, h, e) => W.worker.fetch(new Request('https://proxy.test' + p, { method: 'POST', body: JSON.stringify(body || {}),
      headers: Object.assign({ Origin: 'https://www.judgle.com', 'Content-Type': 'application/json' }, h || {}) }), e || jenv, {});
    eq('judges: no password set says so', (await go('/judges/get', {}, { 'X-Editor-Password': 'x' }, { QUALIFY: jenv.QUALIFY })).status, 501);
    eq('judges: nothing without signing in', (await go('/judges/get')).status, 401);
    eq('judges: wrong password refused', (await go('/judges/get', {}, { 'X-Editor-Password': 'barani' })).status, 401);
    eq('judges: allocation sign-in does not open it', (await go('/judges/get', {}, { 'X-Editor-Session': (await (await go('/alloc/signin', {}, { 'X-Alloc-Password': 'barani' })).json()).token })).status, 401);
    eq('judges: other pages refused', (await go('/judges/get', {}, { 'X-Editor-Password': 'jump', Origin: 'https://evil.example' })).status, 403);
    eq('judges: GET refused (nothing is public)', (await W.worker.fetch(new Request('https://proxy.test/judges/get', { headers: { Origin: 'https://www.judgle.com' } }), jenv, {})).status, 404);
    const si = await (await go('/qualify/editor', { name: 'Ed' }, { 'X-Editor-Password': 'jump' })).json();
    const S = { 'X-Editor-Session': si.token };
    eq('judges: the editor sign-in opens it, empty to start', await (await go('/judges/get', {}, S)).json(), { rev: 0, at: '', by: '', events: [], people: [], notSame: [], agcLinks: {}, contacts: {}, log: [], importKey: { on: false } });
    const ev = (k, n, rows) => ({ k: k, lv: 'state', st: 'VIC', n: n, d: '2022-11-13', rows: rows });
    const r1 = await (await go('/judges/change', { op: 'import', file: 'a.xlsx', events: [ev('a', 'Test Q1', [['Zed', 'VIC', 'TRP', 'CJP', 'CJP', 'S1', '2022-11-13'], ['', 'VIC', 'TRP', 'E', '', '', '']]), ev('b', 'Test Q2', [['Ann', 'VIC', 'DMT', 'E', 'E1', 'S1', 'nope']])] }, S)).json();
    eq('judges: import', [r1.rev, r1.by, r1.events.length, r1.events[0].rows.length, r1.events[1].rows[0][6]], [1, 'Ed', 2, 1, '']);
    eq('judges: import logged', r1.log[0].text, 'Imported a.xlsx: 2 events (2 new, 0 replaced), 2 panel spots');
    const r2 = await (await go('/judges/change', { op: 'import', file: 'b.xlsx', events: [ev('a', 'Test Q1', [['Zed', 'VIC', 'TRP', 'CJP', 'CJP', 'S1', ''], ['Zed', 'VIC', 'DMT', 'CJP', 'CJP', 'S2', '']])] }, S)).json();
    eq('judges: same event again replaces it', [r2.events.length, r2.events.find(e => e.k === 'a').rows.length, r2.log[0].text], [2, 2, 'Imported b.xlsx: 1 events (0 new, 1 replaced), 2 panel spots']);
    eq('judges: nothing to import refused', (await go('/judges/change', { op: 'import', events: [{ k: 'x', n: 'X', rows: [] }] }, S)).status, 400);
    const m1 = await (await go('/judges/change', { op: 'merge', name: 'Zed Quill', keys: ['zed|VIC', 'zed quill'] }, S)).json();
    eq('judges: merge', [m1.people.length, m1.people[0].name, m1.people[0].keys], [1, 'Zed Quill', ['zed|VIC', 'zed quill']]);
    const pid = m1.people[0].id;
    const m2 = await (await go('/judges/change', { op: 'merge', name: 'Zed Q', ids: [pid], keys: ['zed|NSW'] }, S)).json();
    eq('judges: merging a merged judge keeps their names', [m2.people.length, m2.people[0].keys.sort()], [1, ['zed quill', 'zed|NSW', 'zed|VIC']]);
    const id2 = m2.people[0].id;
    eq('judges: rename', (await (await go('/judges/change', { op: 'rename', id: id2, name: 'Zed Quill' }, S)).json()).people[0].name, 'Zed Quill');
    eq('judges: merge needs a name', (await go('/judges/change', { op: 'merge', name: ' ', keys: ['a'] }, S)).status, 400);
    eq('judges: split', (await (await go('/judges/change', { op: 'split', id: id2 }, S)).json()).people, []);
    eq('judges: split twice refused', (await go('/judges/change', { op: 'split', id: id2 }, S)).status, 400);
    const ns = await (await go('/judges/change', { op: 'notSame', a: 'zed quill', b: 'zed|QLD', text: 'Zed Quill, Zed (QLD)' }, S)).json();
    eq('judges: not the same, kept sorted, once', [ns.notSame, (await (await go('/judges/change', { op: 'notSame', a: 'zed|QLD', b: 'zed quill' }, S)).json()).notSame, ns.log[0].text],
      [['zed quill||zed|QLD'], ['zed quill||zed|QLD'], 'Not the same judge: Zed Quill, Zed (QLD)']);
    eq('judges: not the same needs two names', (await go('/judges/change', { op: 'notSame', a: 'x', b: 'x' }, S)).status, 400);
    const mm = await (await go('/judges/change', { op: 'mergeMany', merges: [{ name: 'Ann Test', keys: ['ann|VIC', 'ann test'] }, { name: 'Bo Quill', keys: ['bo quill', 'bob quill'] }, { name: '', keys: ['x'] }] }, S)).json();
    eq('judges: several merges in one save (a bad one skipped)', [mm.people.map(p => p.name), mm.log.slice(0, 2).map(l => l.text)], [['Ann Test', 'Bo Quill'], ['Merged 2 names into Bo Quill: bo quill, bob quill', 'Merged 2 names into Ann Test: ann|VIC, ann test']]);
    eq('judges: nothing to merge refused', (await go('/judges/change', { op: 'mergeMany', merges: [] }, S)).status, 400);
    await go('/judges/change', { op: 'split', id: mm.people[0].id }, S); await go('/judges/change', { op: 'split', id: mm.people[1].id }, S);
    const al = await (await go('/judges/change', { op: 'agcLink', id: 'ev-uuid-1', k: 'a', name: 'Test AGC Qualifier' }, S)).json();
    eq('judges: link an AGC event to panels, logged', [al.agcLinks, al.log[0].text], [{ 'ev-uuid-1': 'a' }, 'Linked AGC event Test AGC Qualifier to the panels of Test Q1']);
    eq('judges: link to panels not here refused', (await go('/judges/change', { op: 'agcLink', id: 'ev-uuid-1', k: 'zzz' }, S)).status, 400);
    const ul = await (await go('/judges/change', { op: 'agcLink', id: 'ev-uuid-1', k: '', name: 'Test AGC Qualifier' }, S)).json();
    eq('judges: unlink', [ul.agcLinks, ul.log[0].text], [{}, 'Unlinked AGC event Test AGC Qualifier']);
    const ct = await (await go('/judges/change', { op: 'contact', st: 'vic', name: 'Kim Test', email: 'kim@example.org' }, S)).json();
    eq('judges: a state coordinator, logged by name', [ct.contacts, ct.log[0].text], [{ VIC: { name: 'Kim Test', email: 'kim@example.org' } }, 'Set the VIC judging coordinator: Kim Test']);
    eq('judges: coordinator needs a real email, a name and a state', [(await go('/judges/change', { op: 'contact', st: 'VIC', name: 'K', email: 'nope' }, S)).status,
      (await go('/judges/change', { op: 'contact', st: 'VIC', name: '', email: 'k@x.org' }, S)).status, (await go('/judges/change', { op: 'contact', st: 'XX', name: 'K', email: 'k@x.org' }, S)).status], [400, 400, 400]);
    eq('judges: remove a coordinator', (await (await go('/judges/change', { op: 'contact', st: 'VIC', email: '' }, S)).json()).contacts, {});
    const d1 = await (await go('/judges/change', { op: 'dropEvent', k: 'b' }, S)).json();
    eq('judges: delete an event', [d1.events.map(e => e.k), d1.log[0].text], [['a'], 'Deleted Test Q2 (2022-11-13)']);
    eq('judges: unknown change refused', (await go('/judges/change', { op: 'nope' }, S)).status, 400);
    eq('judges: the history is one KV entry, plus its backup', [Object.keys(kv).filter(k => /^judges/.test(k)).map(k => k.replace(/backup:.*/, 'backup:')).sort(), JSON.parse(kv['judges:data']).rev], [['judges:backup:', 'judges:backups', 'judges:data'], 16]);
    // Claude's import key: made by an editor, only its hash kept, works without a page, turned off by an editor.
    const K = k => ({ Authorization: 'Bearer ' + k, Origin: '' });
    eq('key: none yet refused', (await go('/judges/get', {}, K('jhk_' + 'a'.repeat(64)))).status, 401);
    const nk = await (await go('/judges/importkey', { op: 'new' }, S)).json();
    eq('key: made by an editor, shown once, logged', [/^jhk_[0-9a-f]{64}$/.test(nk.newKey), nk.importKey.on, nk.importKey.by, nk.log[0].text], [true, true, 'Ed', 'Made a new import key for Claude (any older key stops working)']);
    eq('key: only its hash is kept', JSON.stringify(kv).indexOf(nk.newKey.slice(4)) < 0, true);
    eq('key: opens the history without a page', [(await go('/judges/get', {}, K(nk.newKey))).status, (await (await go('/judges/get', {}, { Authorization: 'Bearer ' + nk.newKey })).json()).importKey.on], [200, true]);
    const ki = await (await go('/judges/change', { op: 'import', file: 'email', events: [ev('k', 'Key Cup', [['Ann Test', 'VIC', 'TUM', 'E', 'E1', '', '2026-01-01']])] }, K(nk.newKey))).json();
    eq('key: imports, logged as Claude import', [ki.events.length, ki.by, ki.log[0].by], [2, 'Claude import', 'Claude import']);
    eq('key: a wrong key refused', (await go('/judges/get', {}, K('jhk_' + 'b'.repeat(64)))).status, 401);
    eq('key: cannot make or turn off keys', (await go('/judges/importkey', { op: 'off' }, K(nk.newKey))).status, 403);
    const nk2 = await (await go('/judges/importkey', { op: 'new' }, S)).json();
    eq('key: a new key replaces the old one', [(await go('/judges/get', {}, K(nk.newKey))).status, (await go('/judges/get', {}, K(nk2.newKey))).status], [401, 200]);
    const off = await (await go('/judges/importkey', { op: 'off' }, S)).json();
    eq('key: turned off by an editor', [off.importKey.on, (await go('/judges/get', {}, K(nk2.newKey))).status, off.log[0].text], [false, 401, 'Turned off the import key for Claude']);
    eq('key: needs the editor sign-in to make one', (await go('/judges/importkey', { op: 'new' })).status, 401);
    eq('judges: too big refused', (await go('/judges/change', { op: 'import', events: [ev('c', 'C', [['x'.repeat(4100000)]])] }, S)).status, 413);
    jenv.EDITOR_PASSWORD = 'changed';
    eq('judges: changing the password signs everyone out', (await go('/judges/get', {}, S)).status, 401);
  }

  /* ---------------- Judge history backups: monthly, before the first change of a day, restore (made-up judges only) ---------------- */
  { const kv = {}, puts = [];
    const QUALIFY = { get: async k => (k in kv ? kv[k] : null), put: async (k, v) => { puts.push(k); kv[k] = v; }, delete: async k => { delete kv[k]; } };
    const benv = { EDITOR_PASSWORD: 'jump', ALLOC_PASSWORD: 'barani', QUALIFY };
    const P = { 'X-Editor-Password': 'jump' }, realNow = Date.now;
    const go = async (p, body, h) => { const r = await W.worker.fetch(new Request('https://proxy.test' + p, { method: 'POST', body: JSON.stringify(body || {}),
      headers: Object.assign({ Origin: 'https://www.judgle.com', 'Content-Type': 'application/json' }, h || P) }), benv, {}); return Object.assign(await r.json(), { status: r.status }); };
    const at = iso => { Date.now = () => Date.parse(iso); };
    const cron = iso => W.worker.scheduled({ scheduledTime: Date.parse(iso) }, benv, {});
    const add = k => go('/judges/change', { op: 'import', file: k, events: [{ k, lv: 'state', st: 'VIC', n: 'Cup ' + k, d: '2026-01-01', rows: [['Zed', 'VIC', 'TRP', 'E', 'E1', '', ''], ['Ann', 'VIC', 'TRP', 'DD', 'D1', '', '']] }] });
    const list = async () => (await go('/judges/backups', { op: 'list' })).list;
    const copies = () => Object.keys(kv).filter(k => /^judges:backup:/.test(k)).length;
    const keys = d => d.events.map(e => e.k).join('');
    try {
      await cron('2027-01-01T01:07:00Z');
      eq('backup: an empty history is not backed up', [copies(), (await go('/judges/backups', { op: 'list' })).checked], [0, '']);
      at('2027-01-02T02:00:00Z'); await add('a');
      eq('backup: nothing to keep before the very first import', copies(), 0);
      await cron('2027-01-03T01:07:00Z');
      eq('backup: the month\'s backup is made as soon as there is something to keep', (await list()).map(b => [b.kind, b.at, b.events, b.spots]), [['month', '2027-01-03T01:07:00.000Z', 1, 2]]);
      const before = puts.length; await cron('2027-01-04T01:07:00Z'); await cron('2027-01-31T01:07:00Z');
      eq('backup: one a month, and the other days write nothing', [copies(), puts.length - before], [1, 0]);
      await cron('2027-02-01T01:07:00Z');
      const feb = await go('/judges/backups', { op: 'list' });
      eq('backup: no changes, no new backup, but the check is noted', [feb.list.length, feb.checked], [1, '2027-02-01T01:07:00.000Z']);

      at('2027-02-10T02:00:00Z'); await add('b'); await add('c');
      eq('backup: one before the first change of the day, as it was', [(await list()).map(b => [b.kind, b.events]), keys(JSON.parse(kv['judges:backup:' + (await list())[0].id]))], [[['day', 1], ['month', 1]], 'a']);
      const bad = await go('/judges/change', { op: 'dropEvent', k: 'zzz' });
      at('2027-02-11T02:00:00Z'); await go('/judges/change', { op: 'dropEvent', k: 'zzz' });
      eq('backup: a refused change makes none', [bad.status, copies()], [400, 2]);
      await go('/judges/change', { op: 'contact', st: 'VIC', name: 'Kim Test', email: 'kim@example.org' });
      await go('/judges/change', { op: 'merge', name: 'Zed Quill', keys: ['zed|VIC'] });
      await go('/judges/change', { op: 'dropEvent', k: 'a' });
      const now = await list();
      eq('backup: the next day has its own', now.map(b => [b.kind, b.events]), [['day', 3], ['day', 1], ['month', 1]]);

      const logBefore = (await go('/judges/get')).log.length, revBefore = JSON.parse(kv['judges:data']).rev;
      const r = await go('/judges/backups', { op: 'restore', id: now[0].id });
      eq('restore: events, merges and coordinators are back as they were', [keys(r), r.people, r.contacts], ['abc', [], {}]);
      eq('restore: the change log and save number carry on', [r.log[0].text, r.log.length, r.rev], ['Restored the backup from 2027-02-11: 3 events, 6 panel spots', logBefore + 1, revBefore + 1]);
      eq('restore: saved, and sent back with the import key state', [keys(JSON.parse(kv['judges:data'])), r.importKey], ['abc', { on: false }]);
      eq('restore: what was there is backed up first', [r.backups.list[0].kind, r.backups.list[0].events, r.backups.list.length], ['restore', 2, 4]);
      const undo = await go('/judges/backups', { op: 'restore', id: r.backups.list[0].id });
      eq('restore: can be undone', [keys(undo), undo.people.length, Object.keys(undo.contacts)], ['bc', 1, ['VIC']]);
      await go('/judges/backups', { op: 'restore', id: now[0].id });
      eq('restore: only the last two from before a restore are kept', (await list()).filter(b => b.kind === 'restore').length, 2);
      eq('restore: a backup that is gone says so', [(await go('/judges/backups', { op: 'restore', id: 'nope' })).status, (await go('/judges/backups', { op: 'restore' })).status, (await go('/judges/backups', { op: 'x' })).status], [404, 404, 400]);

      for (let m = 3; m <= 12; m++) { at('2027-' + String(m).padStart(2, '0') + '-15T02:00:00Z'); await add('m' + m); await cron('2027-' + String(m).padStart(2, '0') + '-20T01:07:00Z'); }
      const end = await list(), n = k => end.filter(b => b.kind === k).length;
      eq('backup: keeps 6 monthly and 5 from before changes, newest first', [n('month'), n('day'), end.filter(b => b.kind === 'month').map(b => b.at.slice(5, 7)).join()], [6, 5, '12,11,10,09,08,07']);
      eq('backup: old ones are deleted, none left behind', [copies(), end.every(b => kv['judges:backup:' + b.id])], [end.length, true]);

      delete kv['judges:data']; await cron('2028-01-01T01:07:00Z'); at('2028-01-02T02:00:00Z'); await add('new');
      eq('backup: a wiped history does not push any out', (await list()).length, end.length);
      const back = await go('/judges/backups', { op: 'restore', id: end[0].id });
      eq('restore: brings back a wiped history', [back.status, back.events.length], [200, end[0].events]);

      // Editors only
      const key = (await go('/judges/importkey', { op: 'new' })).newKey;
      eq('backup: the import key cannot list or restore', [(await go('/judges/backups', { op: 'list' }, { Authorization: 'Bearer ' + key })).status, (await go('/judges/backups', { op: 'restore', id: end[0].id }, { Authorization: 'Bearer ' + key })).status], [403, 403]);
      eq('backup: nothing without the editor sign-in', [(await go('/judges/backups', { op: 'list' }, {})).status, (await go('/judges/backups', { op: 'list' }, { 'X-Editor-Password': 'barani' })).status, (await go('/judges/backups', { op: 'list' }, { 'X-Editor-Password': 'jump', Origin: 'https://evil.example' })).status], [401, 401, 403]);
      eq('backup: no storage set up, the daily run does nothing', await W.worker.scheduled({ scheduledTime: 0 }, {}, {}), undefined);
      const toml = fs.readFileSync(path.join(__dirname, '..', 'tools', 'sporttech-proxy', 'wrangler.toml'), 'utf8');
      eq('deploy settings: a daily run, and both stores still listed', [/^\[triggers\]\ncrons = \["\d+ \d+ \* \* \*"\]/m.test(toml), /binding = "QUALIFY"/.test(toml), /binding = "ASSESS"/.test(toml)], [true, true, true]);
    } finally { Date.now = realNow; }
  }

  console.log(pass + ' worker tests passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
