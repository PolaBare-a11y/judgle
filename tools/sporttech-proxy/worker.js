/* Sporttech proxy and AGC Qualification storage for judgle.com.

   1. Read-only Sporttech proxy (Results Integrity, AGC Qualification).
      sporttech.io does not send CORS headers, so a page on www.judgle.com cannot read it directly.
      GET/HEAD requests for public results are forwarded with CORS headers added. Nothing on Sporttech can be changed.

   2. AGC Qualification shared storage (needs the QUALIFY KV binding and the EDITOR_PASSWORD secret):
      GET  /qualify/decisions                 merges, "not the same" pairs, default events and change log (anyone can read)
      POST /qualify/decisions                 one change (editor password in the X-Editor-Password header)
      POST /qualify/editor                    check an editor password
      GET  /qualify/event/<id>                an event cut down to what qualification and the athlete dashboard need. Kept once
                                              the event is finished (3 days after it ends), so it is only downloaded from Sporttech once.
      POST /qualify/event/<id>/refresh        editor: forget the kept copy (e.g. after a late score correction)

   Deploy and setup: see tools/sporttech-proxy/README.md. */

const UPSTREAM = 'https://sporttech.io';

// Pages allowed to use this proxy. Localhost on any port is allowed for testing.
const ALLOWED_ORIGINS = ['https://www.judgle.com', 'https://judgle.com', 'https://polabare-a11y.github.io'];
const LOCAL_ORIGIN = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/;

// Only these upstream paths are forwarded.
const EVENT_LIST = /^\/api\/events\/$/;
const EVENT_API = /^\/events\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/ovs\/api(\/event|\/stages\/\d+)?$/;
const UUID = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const Q_EVENT = new RegExp('^/qualify/event/(' + UUID + ')(/refresh)?$');

const FULL_QUERY = ['event', 'event_competitions', 'competition_stages', 'stage_groups', 'group_performances', 'performance_frames', 'performance_athletes']
  .map(function (x) { return 'fetch_' + x + '=true'; }).join('&');
const SLIM_VERSION = 'v3';                 // change when slimEvent keeps different fields (old copies are then ignored);
                                           // also bump CACHE_V in js/athlete.js (copies kept in the browser)
                                           // v3: team rounds kept too (team finals on the athlete dashboard)
                                           // v2: every round (finals too), HD, execution and rank, for athlete.html
const FINISHED_DAYS = 3;                   // an event's copy is kept this many days after it ends
const LOG_MAX = 500;

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const okOrigin = ALLOWED_ORIGINS.includes(origin) || LOCAL_ORIGIN.test(origin);
    const cors = {
      'Access-Control-Allow-Origin': okOrigin ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'If-None-Match, Content-Type, X-Editor-Password',
      'Access-Control-Expose-Headers': 'ETag, X-Qualify-Source',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin'
    };

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (url.pathname.startsWith('/qualify/')) return qualify(request, env, url, cors, okOrigin);
    if (request.method !== 'GET' && request.method !== 'HEAD') return new Response('Read-only proxy', { status: 405, headers: cors });

    const isList = EVENT_LIST.test(url.pathname);
    if (!isList && !EVENT_API.test(url.pathname)) return new Response('Path not allowed', { status: 403, headers: cors });

    const headers = { 'Accept': 'application/json' };
    const inm = request.headers.get('If-None-Match');
    if (inm) headers['If-None-Match'] = inm;

    const upstream = await fetch(UPSTREAM + url.pathname + url.search, {
      method: request.method,
      headers,
      // The full event list is about 2 MB and changes rarely: cache it at the edge for 10 minutes.
      cf: isList ? { cacheTtl: 600, cacheEverything: true } : { cacheTtl: 0 }
    });

    const out = new Headers(cors);
    for (const h of ['Content-Type', 'ETag', 'Cache-Control']) {
      const v = upstream.headers.get(h);
      if (v) out.set(h, v);
    }
    return new Response(request.method === 'HEAD' ? null : upstream.body, { status: upstream.status, headers: out });
  }
};

/* ---------------- AGC Qualification ---------------- */

function json(data, status, cors, extra) {
  return new Response(JSON.stringify(data), { status: status || 200, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, cors, extra || {}) });
}

async function qualify(request, env, url, cors, okOrigin) {
  if (!env.QUALIFY) return json({ error: 'Shared storage is not set up (no QUALIFY KV binding).' }, 501, cors);
  const path = url.pathname, method = request.method;

  if (path === '/qualify/decisions' && method === 'GET') return json(await readDecisions(env), 200, cors);

  // Everything below changes something: editor password, and only from the allowed pages.
  const writes = method === 'POST';
  if (writes) {
    if (!okOrigin) return json({ error: 'Not allowed from this page.' }, 403, cors);
    if (!env.EDITOR_PASSWORD) return json({ error: 'No editor password set (EDITOR_PASSWORD secret).' }, 501, cors);
    if (!sameText(request.headers.get('X-Editor-Password') || '', env.EDITOR_PASSWORD)) return json({ error: 'Wrong editor password.' }, 401, cors);
  }

  if (path === '/qualify/editor' && writes) return json({ ok: true }, 200, cors);

  if (path === '/qualify/decisions' && writes) {
    let body;
    try { body = await request.json(); } catch (e) { return json({ error: 'Not JSON.' }, 400, cors); }
    const d = await readDecisions(env);
    const err = applyOp(d, body, Date.now());
    if (err) return json({ error: err }, 400, cors);
    await env.QUALIFY.put('decisions', JSON.stringify(d));
    return json(d, 200, cors);
  }

  const m = path.match(Q_EVENT);
  if (m && m[2] && writes) { await env.QUALIFY.delete('event:' + SLIM_VERSION + ':' + m[1]); return json({ ok: true }, 200, cors); }
  if (m && !m[2] && method === 'GET') {
    const key = 'event:' + SLIM_VERSION + ':' + m[1];
    const kept = await env.QUALIFY.get(key);
    if (kept) return new Response(kept, { headers: Object.assign({ 'Content-Type': 'application/json', 'X-Qualify-Source': 'saved' }, cors) });
    const up = await fetch(UPSTREAM + '/events/' + m[1] + '/ovs/api/event?' + FULL_QUERY, { headers: { 'Accept': 'application/json' }, cf: { cacheTtl: 0 } });
    if (!up.ok) return json({ error: 'Sporttech replied ' + up.status }, up.status === 404 ? 404 : 502, cors);
    const slim = JSON.stringify(slimEvent(await up.json()));
    const finished = isFinished(JSON.parse(slim).Event, Date.now());
    if (finished) await env.QUALIFY.put(key, slim);
    return new Response(slim, { headers: Object.assign({ 'Content-Type': 'application/json', 'X-Qualify-Source': finished ? 'saved-now' : 'live' }, cors) });
  }

  return json({ error: 'Not found.' }, 404, cors);
}

// Compare without stopping at the first different character.
function sameText(a, b) {
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

async function readDecisions(env) {
  const raw = await env.QUALIFY.get('decisions');
  const d = raw ? JSON.parse(raw) : null;
  return d && d.merges ? d : { version: 0, merges: [], notSame: [], log: [] };
}

function str(v, max) { return typeof v === 'string' ? v.slice(0, max) : ''; }
function strs(v, max, n) { return Array.isArray(v) ? v.slice(0, n).map(function (x) { return str(x, max); }).filter(Boolean) : []; }
function newId(now) { return now.toString(36) + Math.random().toString(36).slice(2, 8); }
function pairKey(a, b) { return a < b ? a + '||' + b : b + '||' + a; }

// Applies one change to the decisions. Returns an error message, or nothing when it worked.
// body: { op, by, item | id | merges + notSame }
function applyOp(d, body, now) {
  const by = str(body && body.by, 40).trim();
  const log = function (action, text) { d.log.unshift({ at: new Date(now).toISOString(), by: by, action: action, text: text }); d.log.length = Math.min(d.log.length, LOG_MAX); };
  function cleanMerge(x) {
    const m = { key: str(x && x.key, 120), others: strs(x && x.others, 120, 20), label: str(x && x.label, 200), otherLabels: strs(x && x.otherLabels, 200, 20) };
    return m.key && m.others.length ? m : null;
  }
  function cleanPair(x) {
    const p = { a: str(x && x.a, 120), b: str(x && x.b, 120), labelA: str(x && x.labelA, 200), labelB: str(x && x.labelB, 200) };
    return p.a && p.b && p.a !== p.b ? p : null;
  }
  function addMerge(m) {
    const same = d.merges.some(function (x) { return x.key === m.key && m.others.every(function (k) { return x.others.indexOf(k) > -1; }); });
    if (same) return false;
    d.merges.push(Object.assign({ id: newId(now), by: by, at: new Date(now).toISOString() }, m));
    return true;
  }
  function addPair(p) {
    const k = pairKey(p.a, p.b);
    if (d.notSame.some(function (x) { return pairKey(x.a, x.b) === k; })) return false;
    d.notSame.push(Object.assign({ id: newId(now), by: by, at: new Date(now).toISOString() }, p));
    return true;
  }
  const op = body && body.op;
  if (op === 'merge') {
    const m = cleanMerge(body.item); if (!m) return 'Merge needs a key and at least one other record.';
    if (addMerge(m)) log('merge', 'Merged ' + (m.otherLabels.join('; ') || m.others.join('; ')) + ' into ' + (m.label || m.key));
  } else if (op === 'unmerge') {
    const i = d.merges.findIndex(function (x) { return x.id === body.id; }); if (i < 0) return 'That merge is no longer there.';
    const m = d.merges.splice(i, 1)[0];
    log('unmerge', 'Undid merge of ' + (m.otherLabels.join('; ') || m.others.join('; ')) + ' into ' + (m.label || m.key));
  } else if (op === 'notsame') {
    const p = cleanPair(body.item); if (!p) return 'Needs two different records.';
    if (addPair(p)) log('notsame', 'Not the same person: ' + (p.labelA || p.a) + ' and ' + (p.labelB || p.b));
  } else if (op === 'unnotsame') {
    const i = d.notSame.findIndex(function (x) { return x.id === body.id; }); if (i < 0) return 'That pair is no longer there.';
    const p = d.notSame.splice(i, 1)[0];
    log('unnotsame', 'Undid not the same: ' + (p.labelA || p.a) + ' and ' + (p.labelB || p.b));
  } else if (op === 'defaults') {
    // The events (and AGC year) everyone sees when they open the page without a link of their own.
    const evs = (Array.isArray(body.events) ? body.events.slice(0, 60) : []).map(function (e) {
      return { id: str(e && e.id, 36).toLowerCase(), name: str(e && e.name, 200), begin: str(e && e.begin, 10), details: !!(e && e.details) };
    }).filter(function (e) { return new RegExp('^' + UUID + '$').test(e.id); });
    const year = Math.round(+body.agcYear);
    if (!evs.length) return 'Choose at least one event.';
    if (!(year >= 2020 && year <= 2100)) return 'AGC year looks wrong.';
    d.defaults = { events: evs, agcYear: year, by: by, at: new Date(now).toISOString() };
    log('defaults', 'Default events for everyone (AGC ' + year + '): ' + evs.map(function (e) { return (e.name || e.id) + (e.details ? ' (details only)' : ''); }).join('; '));
  } else if (op === 'athleteDefaults') {
    // The events athlete.html loads for everyone (no AGC year; the page has no event picker).
    const evs = (Array.isArray(body.events) ? body.events.slice(0, 150) : []).map(function (e) {
      return { id: str(e && e.id, 36).toLowerCase(), name: str(e && e.name, 200), begin: str(e && e.begin, 10), host: str(e && e.host, 20) };
    }).filter(function (e) { return new RegExp('^' + UUID + '$').test(e.id); });
    if (!evs.length) return 'Choose at least one event.';
    d.athleteDefaults = { events: evs, by: by, at: new Date(now).toISOString() };
    log('athlete-defaults', 'Athlete dashboard events (' + evs.length + '): ' + evs.map(function (e) { return e.name || e.id; }).join('; '));
  } else if (op === 'import') {
    let nm = 0, np = 0;
    (Array.isArray(body.merges) ? body.merges.slice(0, 500) : []).forEach(function (x) { const m = cleanMerge(x); if (m && addMerge(m)) nm++; });
    (Array.isArray(body.notSame) ? body.notSame.slice(0, 500) : []).forEach(function (x) { const p = cleanPair(x); if (p && addPair(p)) np++; });
    if (nm || np) log('import', 'Added ' + nm + ' merge' + (nm === 1 ? '' : 's') + ' and ' + np + ' not-the-same pair' + (np === 1 ? '' : 's') + ' from a device');
  } else return 'Unknown change.';
  d.version = (d.version || 0) + 1;
  return '';
}

// Finished = more than FINISHED_DAYS after the end date (or a week after the start when there is no end date).
function isFinished(ev, now) {
  const end = Date.parse((ev && (ev.EndDate || ev.FinishDate)) || '');
  const start = Date.parse((ev && ev.StartDate) || '');
  const last = !isNaN(end) ? end : !isNaN(start) ? start + 4 * 864e5 : NaN;
  return !isNaN(last) && now > last + FINISHED_DAYS * 864e5;
}

// Cuts a whole Sporttech event down to what AGC qualification (js/qualify-rules.js readEvent) and the athlete dashboard
// (js/athlete-rules.js) read: same shape, every individual round (team rounds dropped), only the fields used.
function slimEvent(M) {
  const pick = function (o, keys) { const r = {}; keys.forEach(function (k) { if (o && o[k] !== undefined) r[k] = o[k]; }); return r; };
  const out = { Event: pick(M.Event, ['Title', 'StartDate', 'EndDate', 'FinishDate', 'UUID', 'ID']), Competitions: {}, Stages: {}, Groups: {}, Performances: {}, Frames: {}, Athletes: {} };
  const comps = M.Competitions || {}, stages = M.Stages || {}, groups = M.Groups || {}, perfs = M.Performances || {}, frames = M.Frames || {}, athletes = M.Athletes || {};
  Object.keys(comps).forEach(function (cid) {
    const c = comps[cid];
    out.Competitions[cid] = pick(c, ['ID', 'Title', 'Discipline', 'Stages', 'SexCategory', 'AgeGroup']);
    (c.Stages || []).forEach(function (sid) {
      const st = stages[sid]; if (!st) return;
      out.Stages[sid] = { ID: st.ID != null ? st.ID : +sid, Kind: st.Kind, Groups: st.Groups || [] };
      (st.Groups || []).forEach(function (gid) {
        const g = groups[gid]; if (!g) return;
        out.Groups[gid] = { Performances: g.Performances || [] };
        (g.Performances || []).forEach(function (pid) {
          const p = perfs[pid]; if (!p) return;
          out.Performances[pid] = { Athletes: p.Athletes || [], Frames: p.Frames || [] };
          (p.Athletes || []).forEach(function (aid) { if (athletes[aid]) out.Athletes[aid] = pick(athletes[aid], ['GivenName', 'Surname', 'Representing', 'DateOfBirth', 'Sex']); });
          (p.Frames || []).forEach(function (fid) { if (frames[fid]) out.Frames[fid] = pick(frames[fid], ['State', 'SubState', 'NElements', 'DifficultyT_G', 'MarkTTT_G', 'TimeTMS_G', 'Displacement_G', 'ETotalT_G', 'Rank_G']); });
        });
      });
    });
  });
  return out;
}
