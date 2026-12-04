/* Tests for tools/sporttech-proxy/worker.js (AGC Qualification storage and event copies).
   Runs the worker in a sandbox with a pretend KV store and a pretend Sporttech. Run: node tests/worker-run.js */
const fs = require('fs'), path = require('path'), vm = require('vm');
const Q = require('../js/qualify-rules.js');
const models = require('./fixtures/qualify-events.json');

const src = fs.readFileSync(path.join(__dirname, '..', 'tools', 'sporttech-proxy', 'worker.js'), 'utf8').replace('export default', 'var worker =');
let upstreamCalls = 0;
const ctx = vm.createContext({
  Response, Headers, URL, JSON, Date, Math, console,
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
  eq('slim event: team rounds kept (team finals)', [so.Stages[2].Groups, !!so.Frames[2]], [[2], true]);
  eq('slim event: smaller', JSON.stringify(W.slimEvent(models[0])).length < JSON.stringify(models[0]).length, true);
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
  eq('defaults: need an event', W.applyOp(d, { op: 'defaults', agcYear: 2027, events: [] }, t), 'Choose at least one event.');
  eq('defaults: need a sensible year', W.applyOp(d, { op: 'defaults', agcYear: 27, events: [{ id: 'aaaaaaaa-0000-4000-8000-000000002026' }] }, t), 'AGC year looks wrong.');
  eq('long names cut short', (W.applyOp(d, { op: 'merge', by: 'x'.repeat(99), item: { key: 'k'.repeat(500), others: ['o'] } }, t), [d.merges[d.merges.length - 1].by.length, d.merges[d.merges.length - 1].key.length]), [40, 120]);

  // Through the worker, with a pretend KV
  const store = {};
  const env = { EDITOR_PASSWORD: 'jump', QUALIFY: { get: async k => store[k] || null, put: async (k, v) => { store[k] = v; }, delete: async k => { delete store[k]; } } };
  const call = (p, o) => W.worker.fetch(new Request('https://proxy.test' + p, Object.assign({ headers: { Origin: 'https://www.judgle.com' } }, o || {})), env, {});
  const post = (p, body, pw) => call(p, { method: 'POST', body: JSON.stringify(body || {}), headers: { Origin: 'https://www.judgle.com', 'Content-Type': 'application/json', 'X-Editor-Password': pw || '' } });
  eq('read decisions: empty to start', await (await call('/qualify/decisions')).json(), { version: 0, merges: [], notSame: [], log: [] });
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

  console.log(pass + ' worker tests passed, ' + fail + ' failed');
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
