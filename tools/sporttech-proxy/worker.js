/* Sporttech proxy and AGC Qualification storage for judgle.com.

   1. Read-only Sporttech proxy (Results Integrity, AGC Qualification).
      sporttech.io does not send CORS headers, so a page on www.judgle.com cannot read it directly.
      GET/HEAD requests for public results are forwarded with CORS headers added. Nothing on Sporttech can be changed.

   2. AGC Qualification shared storage (needs the QUALIFY KV binding and the EDITOR_PASSWORD secret):
      GET  /qualify/decisions                 merges, "not the same" pairs, default events, squad / team counting events
                                              (selectionEvents) and change log (anyone can read)
      POST /qualify/decisions                 one change (editor password in the X-Editor-Password header)
      POST /qualify/editor                    check an editor password
      GET  /qualify/event/<id>                an event cut down to what qualification and the athlete dashboard need. Kept once
                                              the event is finished (3 days after it ends), so it is only downloaded from Sporttech once.
      POST /qualify/event/<id>/refresh        editor: forget the kept copy (e.g. after a late score correction)

   3. Judge assessment (needs the ASSESS KV binding and the ASSESS_ADMIN_PASSWORD secret), for assess.html and
      assess-admin.html. The panel's answers stay here: judges only ever get videos and empty boxes. See "Assessment" below.

   4. Judge allocation (needs the QUALIFY KV binding and the ALLOC_PASSWORD secret), for judge-allocation.html.
      The judge register, nominations and allocations are confidential: they are kept here, never in the public repo,
      and only sent to someone signed in with the allocation password. See "Judge allocation" below.

   5. Judge history (needs the QUALIFY KV binding and the EDITOR_PASSWORD secret), for judge-history.html.
      Who sat on which state, national and national clubs panels. Confidential: kept here (one KV entry, 'judges:data'),
      never in the public repo, and only sent to a signed-in editor. See "Judge history" below.
      Backed up by itself every month, and before the first change of a day (the scheduled run and 'judges:backup...' entries).

   6. Squad (needs the QUALIFY KV binding and the EDITOR_PASSWORD secret), for squad.html, one of the selectors' pages.
      Who is in the national squad. Only sent to a signed-in editor, or to a selector signed in with the selectors' password,
      which an editor makes on the page (no secret to set up). See "Squad" below.

   Sign-ins, the same for editors (AGC Qualification, Athlete Dashboard) and GA admins (Assessment Admin):
   the password is sent once (POST /qualify/editor, POST /assess/admin/check, with { name, remember }) and swapped for a
   signed sign-in (X-Editor-Session / X-Admin-Session) that lasts SESSION_HOURS, or REMEMBER_DAYS when "Keep me signed in"
   was ticked. The password itself is never kept on a device. Changing a password signs everyone using it out.
   After LOCK_FAILS wrong passwords from one address, that address is refused for LOCK_SECS (each password separately).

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
const SLIM_VERSION = 'v5';                 // change when slimEvent keeps different fields (old copies are then ignored);
                                           // also bump CACHE_V in js/athlete-data.js (copies kept in the browser)
                                           // v5: skill-by-skill execution deductions (Deducts_G, as a list of 12) and the CJP penalty (PenaltyT)
                                           // v4: year of birth only (no full dates of birth kept)
                                           // v3: team rounds kept too (team finals on the athlete dashboard)
                                           // v2: every round (finals too), HD, execution and rank, for athlete.html
const FINISHED_DAYS = 3;                   // an event's copy is kept this many days after it ends
const LOG_MAX = 500;
const LOCK_FAILS = 10;                     // wrong passwords from one address before it is locked out...
const LOCK_SECS = 15 * 60;                 // ...for this long after the last wrong one
const SESSION_HOURS = 12;                  // how long a sign-in lasts...
const REMEMBER_DAYS = 30;                  // ...or with "Keep me signed in" ticked

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const origin = request.headers.get('Origin') || '';
    const okOrigin = ALLOWED_ORIGINS.includes(origin) || LOCAL_ORIGIN.test(origin);
    const cors = {
      'Access-Control-Allow-Origin': okOrigin ? origin : ALLOWED_ORIGINS[0],
      'Access-Control-Allow-Methods': 'GET, HEAD, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'If-None-Match, Content-Type, X-Editor-Password, X-Admin-Password, X-Admin-Session, X-Editor-Session, X-Alloc-Password, X-Alloc-Session, X-Squad-Password, X-Squad-Session',
      'Access-Control-Expose-Headers': 'ETag, X-Qualify-Source',
      'Access-Control-Max-Age': '86400',
      'Vary': 'Origin'
    };

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    if (url.pathname.startsWith('/qualify/')) return qualify(request, env, url, cors, okOrigin, ctx);
    if (url.pathname.startsWith('/assess/')) return assess(request, env, url, cors, okOrigin);
    if (url.pathname.startsWith('/alloc/')) return alloc(request, env, url, cors, okOrigin);
    if (url.pathname.startsWith('/judges/')) return judges(request, env, url, cors, okOrigin);
    if (url.pathname.startsWith('/squad/')) return squad(request, env, url, cors, okOrigin);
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
  },
  // Runs once a day (crons in wrangler.toml). Daily, not monthly, so a missed run is caught up the next day.
  async scheduled(controller, env) {
    if (env.QUALIFY) await jhMonthly(env.QUALIFY, controller.scheduledTime || Date.now());
  }
};

/* ---------------- AGC Qualification ---------------- */

function json(data, status, cors, extra) {
  return new Response(JSON.stringify(data), { status: status || 200, headers: Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, cors, extra || {}) });
}

async function qualify(request, env, url, cors, okOrigin, ctx) {
  if (!env.QUALIFY) return json({ error: 'Shared storage is not set up (no QUALIFY KV binding).' }, 501, cors);
  const path = url.pathname, method = request.method;

  if (path === '/qualify/decisions' && method === 'GET') {
    const d = await readDecisions(env);
    if (!d.eventLibrary) d.eventLibrary = libraryFrom(d);       // first time: the three older lists, joined
    return json(d, 200, cors);
  }

  // Everything below changes something: an editor sign-in (or the editor password), and only from the allowed pages.
  const writes = method === 'POST';
  let session = null;
  if (writes) {
    if (!okOrigin) return json({ error: 'Not allowed from this page.' }, 403, cors);
    if (!env.EDITOR_PASSWORD) return json({ error: 'No editor password set (EDITOR_PASSWORD secret).' }, 501, cors);
    const who = await signedIn(request, env.QUALIFY, 'editor', env.EDITOR_PASSWORD, 'X-Editor-Session', 'X-Editor-Password', Date.now(), cors);
    if (who.refused) return who.refused;
    session = who.session;
  }

  if (path === '/qualify/editor' && writes) {
    let body = {};
    try { body = (await request.json()) || {}; } catch (e) { /* no name */ }
    const tidy = dropOldCopies(env.QUALIFY);                 // once per SLIM_VERSION, after the reply is sent
    if (ctx && ctx.waitUntil) ctx.waitUntil(tidy); else await tidy;
    return json(await signInReply(env.QUALIFY, 'editor', env.EDITOR_PASSWORD, session, body, Date.now()), 200, cors);
  }

  if (path === '/qualify/decisions' && writes) {
    let body;
    try { body = await request.json(); } catch (e) { return json({ error: 'Not JSON.' }, 400, cors); }
    if (session && body && typeof body === 'object') body.by = session.name;     // the change log names whoever signed in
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

// 'ok', 'wrong' or 'locked'. Wrong passwords are counted per address (CF-Connecting-IP) in the page's own KV store;
// once locked, nothing more is written, so guessing can't use up the free plan's daily saves.
const LOCKED_TEXT = 'Too many wrong passwords from this connection. Try again in 15 minutes.';
async function checkPassword(kv, who, request, given, secret) {
  const key = 'fail:' + who + ':' + (request.headers.get('CF-Connecting-IP') || 'unknown');
  const fails = +(await kv.get(key)) || 0;
  if (fails >= LOCK_FAILS) return 'locked';
  if (given && sameText(given, secret)) return 'ok';
  if (given) await kv.put(key, String(fails + 1), { expirationTtl: LOCK_SECS });
  return 'wrong';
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

// Events page (events.html): one list of events, each ticked for what it's used for.
const LIB_SETS = ['snrSquad', 'jnrSquad', 'snrTeam', 'jnrTeam'];
function cleanLibEvent(e) {
  if (!e || typeof e !== 'object') return null;
  const id = str(e.id, 36).toLowerCase();
  if (!new RegExp('^' + UUID + '$').test(id)) return null;
  const u = e.uses || {}, uses = { dash: !!u.dash, agc: u.agc === 'details' ? 'details' : u.agc ? 'scores' : '' };
  LIB_SETS.forEach(function (k) { uses[k] = !!u[k]; });
  return { id: id, name: str(e.name, 200), begin: str(e.begin, 10), host: str(e.host, 20), book: !!e.book, uses: uses };
}
// The list before the Events page existed: the dashboard's events, AGC's default events and the squad / team counting
// events, joined into one (shown until an editor first saves the Events page).
function libraryFrom(d) {
  const by = {}, out = [];
  function add(e) {
    const id = String(e && e.id || '').toLowerCase(); if (!id) return null;
    if (!by[id]) { by[id] = { id: id, name: '', begin: '', host: '', book: false, uses: { dash: false, agc: '', snrSquad: false, jnrSquad: false, snrTeam: false, jnrTeam: false } }; out.push(by[id]); }
    const x = by[id];
    if (e.name && !x.name) x.name = e.name; if (e.begin && !x.begin) x.begin = e.begin; if (e.host && !x.host) x.host = e.host;
    return x;
  }
  ((d.athleteDefaults || {}).events || []).forEach(function (e) { const x = add(e); if (x) x.uses.dash = true; });
  ((d.defaults || {}).events || []).forEach(function (e) { const x = add(e); if (x) x.uses.agc = e.details ? 'details' : 'scores'; });
  LIB_SETS.forEach(function (k) { ((d.selectionEvents || {})[k] || { events: [] }).events.forEach(function (id) { const x = add({ id: id }); if (x) x.uses[k] = true; }); });
  out.sort(function (a, b) { return (b.begin || '').localeCompare(a.begin || ''); });
  return { events: out, agcYear: (d.defaults || {}).agcYear || null, by: null, at: null, joined: true };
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
  } else if (op === 'eventLibrary') {
    // events.html: one list of events, each ticked for what it's used for. The older lists the pages read (defaults,
    // athleteDefaults, selectionEvents) are written from it, so every page follows the one list.
    const evs = (Array.isArray(body.events) ? body.events.slice(0, 300) : []).map(cleanLibEvent).filter(Boolean);
    const year = Math.round(+body.agcYear);
    const agc = evs.filter(function (e) { return e.uses.agc; });
    if (agc.length && !(year >= 2020 && year <= 2100)) return 'AGC year looks wrong.';
    if (agc.length > 60) return 'At most 60 AGC events.';
    if (evs.filter(function (e) { return e.uses.dash; }).length > 150) return 'At most 150 dashboard events.';
    d.eventLibrary = { events: evs, agcYear: year >= 2020 && year <= 2100 ? year : null, by: by, at: new Date(now).toISOString() };
    const at = new Date(now).toISOString();
    if (agc.length) d.defaults = { events: agc.map(function (e) { return { id: e.id, name: e.name, begin: e.begin, details: e.uses.agc === 'details' }; }), agcYear: year, by: by, at: at };
    else delete d.defaults;
    const dash = evs.filter(function (e) { return e.uses.dash; });
    if (dash.length) d.athleteDefaults = { events: dash.map(function (e) { return { id: e.id, name: e.name, begin: e.begin, host: e.host }; }), by: by, at: at };
    else delete d.athleteDefaults;
    d.selectionEvents = {};
    LIB_SETS.forEach(function (k) {
      const ids = evs.filter(function (e) { return e.uses[k]; }).map(function (e) { return e.id; });
      if (ids.length) d.selectionEvents[k] = { events: ids, by: by, at: at };
    });
    log('event-library', 'Events page: ' + evs.length + ' event' + (evs.length === 1 ? '' : 's') + ' (dashboard ' + dash.length + ', AGC ' + agc.length +
      LIB_SETS.map(function (k) { const n = (d.selectionEvents[k] || { events: [] }).events.length; return n ? ', ' + k + ' ' + n : ''; }).join('') + ')');
  } else if (op === 'selectionEvents') {
    // Squads and teams (qualify.html): the events that count for one squad or team. No events: back to every
    // international division in the last 12 months.
    const SETS = ['snrSquad', 'jnrSquad', 'snrTeam', 'jnrTeam'];
    if (SETS.indexOf(body.set) < 0) return 'Unknown squad or team.';
    const ids = strs(body.events, 36, 150).map(function (x) { return x.toLowerCase(); }).filter(function (x) { return new RegExp('^' + UUID + '$').test(x); });
    const names = strs(body.names, 200, 150);
    d.selectionEvents = d.selectionEvents || {};
    if (ids.length) d.selectionEvents[body.set] = { events: ids, by: by, at: new Date(now).toISOString() };
    else delete d.selectionEvents[body.set];
    log('selection-events', body.set + ': ' + (ids.length ? ids.length + ' counting event' + (ids.length === 1 ? '' : 's') + (names.length ? ' (' + names.join('; ') + ')' : '') : 'cleared (every international event in 12 months counts)'));
  } else if (op === 'import') {
    let nm = 0, np = 0;
    (Array.isArray(body.merges) ? body.merges.slice(0, 500) : []).forEach(function (x) { const m = cleanMerge(x); if (m && addMerge(m)) nm++; });
    (Array.isArray(body.notSame) ? body.notSame.slice(0, 500) : []).forEach(function (x) { const p = cleanPair(x); if (p && addPair(p)) np++; });
    if (nm || np) log('import', 'Added ' + nm + ' merge' + (nm === 1 ? '' : 's') + ' and ' + np + ' not-the-same pair' + (np === 1 ? '' : 's') + ' from a device');
  } else return 'Unknown change.';
  // A page's own list changed directly (older pages, or a script): the Events page list is joined again from the lists.
  if (op === 'defaults' || op === 'athleteDefaults' || op === 'selectionEvents') delete d.eventLibrary;
  d.version = (d.version || 0) + 1;
  return '';
}

// Event copies from an older SLIM_VERSION are never read again (and v3 and before held full dates of birth): delete them.
// Runs when an editor signs in, until it has seen every key; then 'tidied' notes the version so it doesn't run again
// until SLIM_VERSION changes. At most TIDY_MAX deletes a time, to stay well inside the free plan's daily saves.
const TIDY_MAX = 300;
async function dropOldCopies(kv) {
  try {
    if ((await kv.get('tidied')) === SLIM_VERSION) return 0;
    const keep = 'event:' + SLIM_VERSION + ':';
    // Find them first, then delete (deleting while paging through the list could skip some).
    const old = [];
    let cursor;
    for (;;) {
      const page = await kv.list({ prefix: 'event:', cursor: cursor });
      page.keys.forEach(function (k) { if (!k.name.startsWith(keep)) old.push(k.name); });
      if (old.length > TIDY_MAX || page.list_complete) break;
      cursor = page.cursor;
    }
    const now = old.slice(0, TIDY_MAX);
    for (const name of now) await kv.delete(name);
    if (old.length <= TIDY_MAX) await kv.put('tidied', SLIM_VERSION);
    return now.length;
  } catch (e) { return 0; }           // never in the way of signing in; tried again next time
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
          (p.Athletes || []).forEach(function (aid) { if (athletes[aid]) out.Athletes[aid] = slimAthlete(athletes[aid]); });
          (p.Frames || []).forEach(function (fid) {
            const f = frames[fid]; if (!f) return;
            const o = out.Frames[fid] = pick(f, ['State', 'SubState', 'NElements', 'DifficultyT_G', 'MarkTTT_G', 'TimeTMS_G', 'Displacement_G', 'ETotalT_G', 'Rank_G', 'PenaltyT']);
            // Skill-by-skill execution (skills 1-10, landing, A column), only when something was entered.
            const d = f.Deducts_G;
            if (d && typeof d === 'object') {
              const list = []; for (let i = 0; i < 12; i++) { const v = Array.isArray(d) ? d[i] : d[String(i)]; list.push(typeof v === 'number' ? v : 0); }
              if (list.some(function (v) { return v; })) o.Deducts_G = list;
            }
          });
        });
      });
    });
  });
  return out;
}

// Only what's needed about a person: name, club, gender and the year of birth (never the full date: many are children).
function slimAthlete(a) {
  const out = {};
  ['GivenName', 'Surname', 'Representing', 'Sex'].forEach(function (k) { if (a[k] !== undefined) out[k] = a[k]; });
  const y = String(a.DateOfBirth == null ? '' : a.DateOfBirth).match(/\b(19[3-9]\d|20[0-4]\d)\b/);   // as readYob in js/qualify-rules.js
  if (y) out.YearOfBirth = +y[1];
  return out;
}

/* ---------------- Judge assessment (assess.html, assess-admin.html) ----------------
   KV (ASSESS binding):
     config                       { version, packs, courses, log }: exam packs with the panel's answers, courses, change log
     sub:<courseId>:<judge>       one judge's autosaved answers { name, gaNo, answers, startedAt, savedAt, submittedAt }
     done:<courseId>:<judge>      the same, once submitted. When it's there it is the one that counts, and an autosave never
                                  writes it: KV has no transactions, so a slow autosave can land after the submission, and
                                  under one key it would undo it. Reopening copies it back to sub: and deletes it.
   Submissions from before done: existed are in sub: with submittedAt set, and still count as submitted.
   Judges sign in with a course code plus their name and judge number or email (gaNo). Every request carries them; no password.
   A course can be restricted to a list of judges (restrict, roster [{ name, no, email }]): then the number or email must be on
   the list, the name comes from the list, and the judge's answers are kept under their list entry.
     POST /assess/join    { code, name, gaNo }            the course, its routines (never the panel's answers) and anything saved
     POST /assess/save    { code, name, gaNo, answers }    autosave, until submitted
     POST /assess/submit  { code, name, gaNo, answers }    final; what comes back is set per course (feedback), and only once
                                                           results are released (GA presses Release, or the course closes)
   GA admin (X-Admin-Password header = ASSESS_ADMIN_PASSWORD secret):
     POST /assess/admin/check
     POST /assess/admin/state                               exam packs (with answers), courses, change log
     POST /assess/admin/change  { op, by, ... }             savePack, deletePack, saveCourse, newCode, release, deleteCourse, reopen, deleteJudge
     POST /assess/admin/results { courseId }                every judge, marked against the panel's answers as they are now
                                                            (so a corrected answer re-marks everyone)
   Everything is in tenths: a 0.2 deduction is 2, a DD of 1.6 is 16. */

const A_SKILLS = { TRP: 10, DMT: 2, TUM: 8 };
const A_LANDING = [0, 1, 2, 3, 5, 10];
const A_FEEDBACK = ['none', 'score', 'full'];
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';     // no 0/O or 1/I
const A_ID = /^[a-z0-9]{4,24}$/;
function okId(v) { return typeof v === 'string' && A_ID.test(v); }
const A_DATE = /^\d{4}-\d{2}-\d{2}$/;
const ROSTER_MAX = 1000;
const A_EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;

async function assess(request, env, url, cors, okOrigin) {
  if (!env.ASSESS) return json({ error: 'Assessment storage is not set up (no ASSESS KV binding).' }, 501, cors);
  if (request.method !== 'POST') return json({ error: 'Use POST.' }, 405, cors);
  if (!okOrigin) return json({ error: 'Not allowed from this page.' }, 403, cors);
  let body;
  try { body = await request.json(); } catch (e) { return json({ error: 'Not JSON.' }, 400, cors); }
  body = body && typeof body === 'object' ? body : {};
  const path = url.pathname, now = Date.now();

  if (path.startsWith('/assess/admin/')) {
    if (!env.ASSESS_ADMIN_PASSWORD) return json({ error: 'No admin password set (ASSESS_ADMIN_PASSWORD secret).' }, 501, cors);
    const who = await signedIn(request, env.ASSESS, 'admin', env.ASSESS_ADMIN_PASSWORD, 'X-Admin-Session', 'X-Admin-Password', now, cors);
    if (who.refused) return who.refused;
    const session = who.session;
    if (path === '/assess/admin/check') return json(await signInReply(env.ASSESS, 'admin', env.ASSESS_ADMIN_PASSWORD, session, body, now), 200, cors);
    if (session) body.by = session.name;             // the change log names whoever signed in
    const cfg = await readConfig(env);
    if (path === '/assess/admin/state') return json(cfg, 200, cors);
    if (path === '/assess/admin/change') {
      const err = await applyAssessOp(env, cfg, body, now);
      if (err) return json({ error: err }, 400, cors);
      cfg.version = (cfg.version || 0) + 1;
      await env.ASSESS.put('config', JSON.stringify(cfg));
      return json(cfg, 200, cors);
    }
    if (path === '/assess/admin/results') {
      const course = cfg.courses.find(function (c) { return c.id === body.courseId; });
      if (!course) return json({ error: 'That course is no longer there.' }, 404, cors);
      const pack = cfg.packs.find(function (p) { return p.id === course.packId; });
      if (!pack) return json({ error: 'The course\'s exam pack is no longer there.' }, 404, cors);
      const subs = await listSubs(env, course.id);
      return json({ course: course, pack: pack, judges: resultsTable(pack, course, subs), notStarted: notStarted(course, subs) }, 200, cors);
    }
    return json({ error: 'Not found.' }, 404, cors);
  }

  // Judges
  if (path !== '/assess/join' && path !== '/assess/save' && path !== '/assess/submit') return json({ error: 'Not found.' }, 404, cors);
  const cfg = await readConfig(env);
  const code = normCourseCode(body.code);
  const course = code && cfg.courses.find(function (c) { return c.code === code; });
  if (!course) return json({ error: 'That course code was not found. Check it with your course leader.' }, 404, cors);
  const pack = cfg.packs.find(function (p) { return p.id === course.packId; });
  if (!pack) return json({ error: 'This course has no exam pack yet.' }, 409, cors);
  let name = str(body.name, 80).trim().replace(/\s+/g, ' ');
  const gaNo = str(body.gaNo, 120).trim().replace(/\s+/g, '');
  let jKey, shown = gaNo;
  if (course.restrict) {
    if (!gaNo) return json({ error: 'This course is only open to judges on its list. Enter your judge number or email.' }, 400, cors);
    const entry = rosterFind(course, gaNo);
    if (!entry) return json({ error: 'You\'re not on the list for this course. Check your judge number or email, or contact the course organiser.' }, 403, cors);
    name = entry.name; jKey = rosterKey(entry); shown = entry.no || entry.email;
  } else {
    if (name.length < 2) return json({ error: 'Enter your name.' }, 400, cors);
    jKey = judgeKey(name, gaNo);
  }
  const sub = await readSub(env, course.id, jKey);
  const open = courseOpen(course, now);

  if (path === '/assess/join') {
    if (open !== 'open' && !(sub && sub.submittedAt)) return json({ error: open }, 403, cors);
    return json({
      course: { id: course.id, name: course.name, opens: course.opens, closes: course.closes, feedback: course.feedback, passMark: course.passMark },
      judge: { name: name, gaNo: gaNo },
      pack: judgePack(pack, jKey, course.shuffle),
      saved: sub ? { answers: sub.answers, savedAt: sub.savedAt, submittedAt: sub.submittedAt || null } : null,
      result: sub && sub.submittedAt ? feedbackFor(course, pack, sub, now) : null
    }, 200, cors);
  }

  if (open !== 'open') return json({ error: open }, 403, cors);
  if (sub && sub.submittedAt) return json({ error: 'You have already submitted this assessment.' }, 409, cors);
  const next = { name: name, gaNo: shown, answers: cleanAnswers(pack, body.answers), startedAt: (sub && sub.startedAt) || new Date(now).toISOString(), savedAt: new Date(now).toISOString(), submittedAt: null };
  if (path === '/assess/submit') next.submittedAt = next.savedAt;
  await env.ASSESS.put(path === '/assess/submit' ? doneKey(course.id, jKey) : draftKey(course.id, jKey), JSON.stringify(next));
  if (path === '/assess/save') return json({ ok: true, savedAt: next.savedAt }, 200, cors);
  return json({ ok: true, submittedAt: next.submittedAt, result: feedbackFor(course, pack, next, now) }, 200, cors);
}

/* ---------------- Judge allocation ----------------
   One KV entry, 'alloc:plan' in QUALIFY: { rev, at, by, revs: { part: rev }, parts: { register, alloc, noms, set } }.
   Everything needs the allocation sign-in (X-Alloc-Session) or password (X-Alloc-Password), and only from the allowed pages:
     POST /alloc/signin   { name, remember }   swaps the password for a sign-in
     POST /alloc/get                           the whole plan
     POST /alloc/save     { base: { part: rev }, parts: { part: value } }
                          saves the parts sent. If another device saved one of those parts since this one read it, nothing
                          is saved and the reply is 409 with the plan as it is now, so the page can ask what to keep.
                          log: [lines] says what changed, in plain words, for the history.
     POST /alloc/log                           the history: { log: [{ at, by, t: [lines] }] }, oldest first. Kept in its own
                                               KV entry, 'alloc:log'.
   Parts: register (judges and their 2025-26 events), alloc (who goes where), noms (nominations), set (pick lists, groups),
   notes (a note on each appointment, for the email summary). */
const ALLOC_PARTS = ['register', 'alloc', 'noms', 'set', 'notes'];
const ALLOC_MAX_BYTES = 400000;
const ALLOC_LOG_MAX = 500;          // saves kept in the history
async function readAllocLog(kv) { try { const l = JSON.parse(await kv.get('alloc:log') || '[]'); return Array.isArray(l) ? l : []; } catch (e) { return []; } }
async function readPlan(kv) {
  const raw = await kv.get('alloc:plan');
  const p = raw ? JSON.parse(raw) : null;
  return p && p.parts ? p : { rev: 0, at: '', by: '', revs: {}, parts: {} };
}
async function alloc(request, env, url, cors, okOrigin) {
  if (!env.QUALIFY) return json({ error: 'Shared storage is not set up (no QUALIFY KV binding).' }, 501, cors);
  if (request.method !== 'POST') return json({ error: 'Not found.' }, 404, cors);
  if (!okOrigin) return json({ error: 'Not allowed from this page.' }, 403, cors);
  if (!env.ALLOC_PASSWORD) return json({ error: 'No allocation password set yet (ALLOC_PASSWORD secret).' }, 501, cors);
  const now = Date.now();
  const who = await signedIn(request, env.QUALIFY, 'alloc', env.ALLOC_PASSWORD, 'X-Alloc-Session', 'X-Alloc-Password', now, cors);
  if (who.refused) return who.refused;
  const text = await request.text();
  if (text.length > ALLOC_MAX_BYTES) return json({ error: 'Too much to save at once.' }, 413, cors);
  let body = {};
  try { body = text ? (JSON.parse(text) || {}) : {}; } catch (e) { return json({ error: 'Not JSON.' }, 400, cors); }
  const path = url.pathname;

  if (path === '/alloc/signin') return json(await signInReply(env.QUALIFY, 'alloc', env.ALLOC_PASSWORD, who.session, body, now), 200, cors);
  if (path === '/alloc/get') return json(await readPlan(env.QUALIFY), 200, cors);
  if (path === '/alloc/log') return json({ log: await readAllocLog(env.QUALIFY) }, 200, cors);
  if (path === '/alloc/save') {
    const parts = body.parts && typeof body.parts === 'object' ? body.parts : {};
    const base = body.base && typeof body.base === 'object' ? body.base : {};
    const names = Object.keys(parts).filter(function (k) { return ALLOC_PARTS.indexOf(k) > -1; });
    if (!names.length) return json({ error: 'Nothing to save.' }, 400, cors);
    for (const k of names) if (!parts[k] || typeof parts[k] !== 'object' || Array.isArray(parts[k])) return json({ error: 'Bad ' + k + '.' }, 400, cors);
    const plan = await readPlan(env.QUALIFY);
    const stale = names.filter(function (k) { return (plan.revs[k] || 0) !== (+base[k] || 0); });
    if (stale.length) return json(Object.assign({ error: 'Changed on another device.', stale: stale }, plan), 409, cors);
    plan.rev = (plan.rev || 0) + 1;
    plan.at = new Date(now).toISOString();
    plan.by = str((who.session && who.session.name) || body.by, 40);
    names.forEach(function (k) { plan.parts[k] = parts[k]; plan.revs[k] = plan.rev; });
    await env.QUALIFY.put('alloc:plan', JSON.stringify(plan));
    const lines = (Array.isArray(body.log) ? body.log : []).filter(function (x) { return typeof x === 'string' && x; }).slice(0, 60).map(function (x) { return x.slice(0, 400); });
    // The plan is already saved: trouble with the history must not make the page think it wasn't.
    if (lines.length) try {
      const log = await readAllocLog(env.QUALIFY);
      log.push({ at: plan.at, by: plan.by, t: lines });
      await env.QUALIFY.put('alloc:log', JSON.stringify(log.slice(-ALLOC_LOG_MAX)));
    } catch (e) { console.log('alloc:log', e && e.message); }
    return json({ ok: true, rev: plan.rev, at: plan.at, revs: plan.revs }, 200, cors);
  }
  return json({ error: 'Not found.' }, 404, cors);
}

/* ---------------- Judge history ----------------
   One KV entry, 'judges:data' in QUALIFY:
     { rev, at, by,
       events: [{ k, lv, st, n, d, file, rows: [[name, state, apparatus, role, position, session, date], ...] }],
       people: [{ id, name, keys: [name key, ...] }],      merged judges (a name key is worked out by js/judge-history-rules.js)
       notSame: ['keyA||keyB', ...],                       suggested merges an editor said are different judges
       agcLinks: { Events page event id: event key },      AGC qualifying events linked by hand to their panels
       contacts: { VIC: { name, email }, ..., AUS },       judging coordinators, for emails asking for panels
       log: [{ at, by, text }] }
   Editor sign-in (X-Editor-Session) or the editor password (X-Editor-Password), POST only, only from the allowed pages:
     POST /judges/get                     the whole history
     POST /judges/change { op, ... }      import (events replace any with the same key), dropEvent, merge, mergeMany, split, rename, notSame, agcLink, contact
     POST /judges/importkey { op: new | off }   editor only: make Claude's import key (shown once) or turn it off
     POST /judges/backups { op: list | restore, id }   editor only: the backups, or put one back
   The page signs in through POST /qualify/editor, so one editor sign-in works for both.
   Claude's import key ("Authorization: Bearer jhk_...", from tools/judge-history/import.js, no page) opens get and change.
   'judges:importKey' keeps only its SHA-256.
   Backups, in the same private store:
     'judges:backup:<id>'  the history as it was, the same text as 'judges:data'
     'judges:backups'      { month, checked, day, list: [{ id, kind, at, rev, saved, events, spots }] }, newest first
   kind: 'month' (once a month, unless nothing changed since the last one), 'day' (just before the first change of a day),
   'restore' (just before a backup was put back). JH_KEEP says how many of each are kept. An empty history is never backed
   up, so a wiped one can't push out the good backups. */
const JH_LEVELS = ['state', 'national', 'clubs'];
const JH_REGIONS = ['ACT', 'NSW', 'NT', 'QLD', 'SA', 'TAS', 'VIC', 'WA', 'AUS'];
const JH_MAX_BYTES = 4000000;
const JH_LOG_MAX = 200;
const JH_NOT_SAME_MAX = 3000;
// Claude's import key: made by an editor on the page, sent as "Authorization: Bearer jhk_<64 hex>". Only its SHA-256 is kept.
const JH_KEY = 'judges:importKey', JH_KEY_NAME = 'Claude import';
async function sha256hex(t) { return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)))); }
async function jhKeyRecord(kv) { try { const r = JSON.parse(await kv.get(JH_KEY) || 'null'); return r && r.hash ? r : null; } catch (e) { return null; } }
async function jhKeyOk(request, kv) {
  const m = /^Bearer\s+(jhk_[0-9a-f]{64})\s*$/i.exec(request.headers.get('Authorization') || ''); if (!m) return false;
  const r = await jhKeyRecord(kv);
  return !!r && sameText(await sha256hex(m[1].toLowerCase()), r.hash);
}
async function jhKeyStatus(kv) { const r = await jhKeyRecord(kv); return r ? { on: true, at: r.at, by: r.by } : { on: false }; }
const JH_BACKUPS = 'judges:backups', JH_BACKUP = 'judges:backup:';
const JH_KEEP = { month: 6, day: 5, restore: 2 };
async function readBackups(kv) {
  const x = JSON.parse(await kv.get(JH_BACKUPS) || 'null');
  return Object.assign({ month: '', checked: '', day: '' }, x, { list: x && Array.isArray(x.list) ? x.list : [] });
}
function jhSize(d) { return { rev: d.rev || 0, saved: d.at || '', events: d.events.length, spots: d.events.reduce(function (n, e) { return n + e.rows.length; }, 0) }; }
// Keeps raw (the history's text) as a backup and drops the oldest of its kind. The new backup is written before the list
// names it, and old ones are deleted last, so a failure part-way never loses a backup. size: jhSize of the same history.
async function addBackup(kv, x, kind, raw, size, now) {
  const b = Object.assign({ id: newId(now), kind: kind, at: new Date(now).toISOString() }, size);
  let left = JH_KEEP[kind];
  const all = [b].concat(x.list);
  x.list = all.filter(function (o) { return o.kind !== kind || left-- > 0; });
  await kv.put(JH_BACKUP + b.id, raw);
  await kv.put(JH_BACKUPS, JSON.stringify(x));
  for (const o of all) if (x.list.indexOf(o) < 0) await kv.delete(JH_BACKUP + o.id);
}
async function jhMonthly(kv, now) {
  const x = await readBackups(kv), month = aestDate(now).slice(0, 7);
  if (x.month === month) return;
  const raw = await kv.get('judges:data'), size = jhSize(parseJudges(raw));
  if (!size.events) return;
  const last = x.list.find(function (b) { return b.kind === 'month'; });
  x.month = month; x.checked = new Date(now).toISOString();
  if (last && last.rev === size.rev && last.saved === size.saved) await kv.put(JH_BACKUPS, JSON.stringify(x));
  else await addBackup(kv, x, 'month', raw, size, now);
}
// Before the first change of a day: a bad import or a deleted event then costs at most that day's changes.
async function jhBeforeChange(kv, raw, size, now) {
  if (!size.events) return;
  const x = await readBackups(kv), day = aestDate(now);
  if (x.day === day) return;
  x.day = day;
  await addBackup(kv, x, 'day', raw, size, now);
}
async function readJudges(kv) { return parseJudges(await kv.get('judges:data')); }
function parseJudges(raw) {
  const d = raw ? JSON.parse(raw) : null;
  return d && Array.isArray(d.events) ? Object.assign({ people: [], notSame: [], agcLinks: {}, contacts: {}, log: [] }, d) : { rev: 0, at: '', by: '', events: [], people: [], notSame: [], agcLinks: {}, contacts: {}, log: [] };
}
function cleanJhEvent(e) {
  if (!e || typeof e !== 'object') return null;
  const k = str(e.k, 200).trim(), n = str(e.n, 160).trim();
  if (!k || !n || !Array.isArray(e.rows)) return null;
  const rows = e.rows.slice(0, 3000).map(function (r) {
    if (!Array.isArray(r)) return null;
    const x = [str(r[0], 60).trim(), str(r[1], 12), str(r[2], 20), str(r[3], 10), str(r[4], 20), str(r[5], 120), /^\d{4}(-\d\d-\d\d)?$/.test(r[6]) ? r[6] : ''];
    return x[0] ? x : null;
  }).filter(Boolean);
  if (!rows.length) return null;
  return { k: k, lv: JH_LEVELS.indexOf(e.lv) > -1 ? e.lv : 'state', st: str(e.st, 12), n: n,
    d: /^\d{4}(-\d\d-\d\d)?$/.test(e.d) ? e.d : '', file: str(e.file, 120), rows: rows };
}
function jhOp(d, body, now, by) {
  const log = function (text) { d.log.unshift({ at: new Date(now).toISOString(), by: by, text: text }); d.log.length = Math.min(d.log.length, JH_LOG_MAX); };
  const op = body.op;
  if (op === 'import') {
    const evs = (Array.isArray(body.events) ? body.events.slice(0, 2000) : []).map(cleanJhEvent).filter(Boolean);
    if (!evs.length) return 'Nothing to import.';
    let added = 0, replaced = 0, spots = 0;
    evs.forEach(function (e) {
      const i = d.events.findIndex(function (x) { return x.k === e.k; });
      if (i > -1) { d.events[i] = e; replaced++; } else { d.events.push(e); added++; }
      spots += e.rows.length;
    });
    log('Imported ' + (str(body.file, 120) || 'a file') + ': ' + evs.length + ' events (' + added + ' new, ' + replaced + ' replaced), ' + spots + ' panel spots');
    return null;
  }
  if (op === 'dropEvent') {
    const i = d.events.findIndex(function (x) { return x.k === body.k; });
    if (i < 0) return 'That event is no longer there.';
    log('Deleted ' + d.events[i].n + (d.events[i].d ? ' (' + d.events[i].d + ')' : ''));
    d.events.splice(i, 1);
    return null;
  }
  if (op === 'merge') {
    const name = str(body.name, 60).trim();
    const keys = strs(body.keys, 80, 200), ids = strs(body.ids, 40, 200);
    if (!name) return 'Type the judge\'s name.';
    if (!keys.length && !ids.length) return 'Pick at least one name.';
    const all = keys.slice();
    d.people = d.people.filter(function (p) {
      if (ids.indexOf(p.id) < 0 && !p.keys.some(function (k) { return keys.indexOf(k) > -1; })) return true;
      p.keys.forEach(function (k) { if (all.indexOf(k) < 0) all.push(k); });
      return false;
    });
    d.people.push({ id: newId(now), name: name, keys: all });
    log('Merged ' + all.length + ' name' + (all.length === 1 ? '' : 's') + ' into ' + name + ': ' + all.join(', '));
    return null;
  }
  // Several merges in one save (Merge selected in Suggested merges): { merges: [{ name, keys, ids }] }.
  if (op === 'mergeMany') {
    const list = Array.isArray(body.merges) ? body.merges.slice(0, 300) : [];
    let done = 0;
    list.forEach(function (m) { if (m && typeof m === 'object' && !jhOp(d, { op: 'merge', name: m.name, keys: m.keys, ids: m.ids }, now, by)) done++; });
    return done ? null : 'Nothing to merge.';
  }
  // An AGC qualifying event (Events page id) linked by hand to the panels kept here (event key); k '' unlinks it.
  if (op === 'agcLink') {
    const id = str(body.id, 40).trim(), k = str(body.k, 200), name = str(body.name, 160).trim() || id;
    if (!id) return 'Which event?';
    d.agcLinks = d.agcLinks || {};
    if (k) {
      const e = d.events.find(function (x) { return x.k === k; });
      if (!e) return 'Those panels are no longer here.';
      if (!d.agcLinks[id] && Object.keys(d.agcLinks).length >= 500) return 'Too many links.';
      d.agcLinks[id] = k;
      log('Linked AGC event ' + name + ' to the panels of ' + e.n);
    } else {
      if (!d.agcLinks[id]) return null;
      delete d.agcLinks[id];
      log('Unlinked AGC event ' + name);
    }
    return null;
  }
  // A state's judging coordinator (or 'AUS' for national events), for the "ask for the panels" emails; no email removes it.
  if (op === 'contact') {
    const st = str(body.st, 4).toUpperCase(), name = str(body.name, 60).trim(), email = str(body.email, 120).trim();
    if (JH_REGIONS.indexOf(st) < 0) return 'Which state?';
    d.contacts = d.contacts || {};
    if (!email) { if (d.contacts[st]) { delete d.contacts[st]; log('Removed the ' + st + ' judging coordinator'); } return null; }
    if (!/^[^\s@<>"(),;:]+@[^\s@<>"(),;:]+\.[^\s@<>"(),;:]+$/.test(email)) return 'That email address doesn\'t look right.';
    if (!name) return 'Type their name.';
    d.contacts[st] = { name: name, email: email };
    log('Set the ' + st + ' judging coordinator: ' + name);
    return null;
  }
  if (op === 'split' || op === 'rename') {
    const p = d.people.find(function (x) { return x.id === body.id; });
    if (!p) return 'That judge is no longer there.';
    if (op === 'split') { d.people = d.people.filter(function (x) { return x !== p; }); log('Split ' + p.name + ' back into ' + p.keys.join(', ')); return null; }
    const name = str(body.name, 60).trim(); if (!name) return 'Type the judge\'s name.';
    log('Renamed ' + p.name + ' to ' + name); p.name = name;
    return null;
  }
  if (op === 'notSame') {
    const a = str(body.a, 80), b = str(body.b, 80);
    if (!a || !b || a === b) return 'Pick two names.';
    const k = a < b ? a + '||' + b : b + '||' + a;
    if (d.notSame.indexOf(k) < 0) d.notSame.push(k);
    d.notSame = d.notSame.slice(-JH_NOT_SAME_MAX);
    log('Not the same judge: ' + str(body.text, 120));
    return null;
  }
  return 'Unknown change.';
}
async function judges(request, env, url, cors, okOrigin) {
  if (!env.QUALIFY) return json({ error: 'Shared storage is not set up (no QUALIFY KV binding).' }, 501, cors);
  if (request.method !== 'POST') return json({ error: 'Not found.' }, 404, cors);
  const now = Date.now();
  // Claude imports with the import key ("Authorization: Bearer jhk_..."), from a script rather than a page.
  const byKey = /^Bearer\s/i.test(request.headers.get('Authorization') || '');
  let who;
  if (byKey) {
    if (!(await jhKeyOk(request, env.QUALIFY))) return json({ error: 'That import key is not right, or it has been turned off.' }, 401, cors);
    if (url.pathname === '/judges/importkey') return json({ error: 'Only an editor can change the import key.' }, 403, cors);
    if (url.pathname === '/judges/backups') return json({ error: 'Only an editor can use the backups.' }, 403, cors);
    who = { session: { name: JH_KEY_NAME } };
  } else {
    if (!okOrigin) return json({ error: 'Not allowed from this page.' }, 403, cors);
    if (!env.EDITOR_PASSWORD) return json({ error: 'No editor password set (EDITOR_PASSWORD secret).' }, 501, cors);
    who = await signedIn(request, env.QUALIFY, 'editor', env.EDITOR_PASSWORD, 'X-Editor-Session', 'X-Editor-Password', now, cors);
    if (who.refused) return who.refused;
  }
  const text = await request.text();
  if (text.length > JH_MAX_BYTES) return json({ error: 'Too much to send at once.' }, 413, cors);
  let body = {};
  try { body = text ? (JSON.parse(text) || {}) : {}; } catch (e) { return json({ error: 'Not JSON.' }, 400, cors); }
  const path = url.pathname, by = str((who.session && who.session.name) || body.by, 40);
  const reply = async function (d) { return json(Object.assign({}, d, { importKey: await jhKeyStatus(env.QUALIFY) }), 200, cors); };
  const save = async function (d) {
    d.rev = (d.rev || 0) + 1; d.at = new Date(now).toISOString(); d.by = by;
    await env.QUALIFY.put('judges:data', JSON.stringify(d));
  };
  if (path === '/judges/get') return reply(await readJudges(env.QUALIFY));
  if (path === '/judges/change') {
    const raw = await env.QUALIFY.get('judges:data'), d = parseJudges(raw), size = jhSize(d);
    const err = jhOp(d, body, now, by);
    if (err) return json({ error: err }, 400, cors);
    await jhBeforeChange(env.QUALIFY, raw, size, now);
    await save(d);
    return reply(d);
  }
  if (path === '/judges/backups') {
    const x = await readBackups(env.QUALIFY), shown = function () { return { list: x.list, checked: x.checked }; };
    if (body.op === 'list') return json(shown(), 200, cors);
    if (body.op !== 'restore') return json({ error: 'Unknown change.' }, 400, cors);
    const b = x.list.find(function (o) { return o.id === body.id; }), old = b && await env.QUALIFY.get(JH_BACKUP + b.id);
    if (!old) return json({ error: 'That backup is no longer there.' }, 404, cors);
    const raw = await env.QUALIFY.get('judges:data'), cur = parseJudges(raw), d = parseJudges(old), size = jhSize(cur);
    if (size.events) await addBackup(env.QUALIFY, x, 'restore', raw, size, now);
    // The change log and save number carry on from now: a restore is one more change, not a step back in time.
    d.rev = cur.rev; d.log = cur.log;
    d.log.unshift({ at: new Date(now).toISOString(), by: by, text: 'Restored the backup from ' + aestDate(Date.parse(b.at)) + ': ' + b.events + ' events, ' + b.spots + ' panel spots' });
    d.log.length = Math.min(d.log.length, JH_LOG_MAX);
    await save(d);
    return json(Object.assign({}, d, { importKey: await jhKeyStatus(env.QUALIFY), backups: shown() }), 200, cors);
  }
  // An editor makes a new import key (shown once: only its SHA-256 is kept) or turns it off.
  if (path === '/judges/importkey') {
    const d = await readJudges(env.QUALIFY), log = function (text) { d.log.unshift({ at: new Date(now).toISOString(), by: by, text: text }); d.log.length = Math.min(d.log.length, JH_LOG_MAX); };
    if (body.op === 'new') {
      const b = new Uint8Array(32); crypto.getRandomValues(b);
      const key = 'jhk_' + hex(b);
      await env.QUALIFY.put(JH_KEY, JSON.stringify({ hash: await sha256hex(key), at: new Date(now).toISOString(), by: by }));
      log('Made a new import key for Claude (any older key stops working)');
      await save(d);
      return json(Object.assign({}, d, { importKey: await jhKeyStatus(env.QUALIFY), newKey: key }), 200, cors);
    }
    if (body.op === 'off') {
      await env.QUALIFY.delete(JH_KEY);
      log('Turned off the import key for Claude');
      await save(d);
      return reply(d);
    }
    return json({ error: 'Unknown change.' }, 400, cors);
  }
  return json({ error: 'Not found.' }, 404, cors);
}

/* ---------------- Squad ----------------
   Two KV entries in QUALIFY:
     'squad:data'      { rev, at, by, title, athletes: [{ n: name, g: 'M' | 'F' | '', d: 'TRP' | 'DMT' | 'TUM' (none in older lists: TRP),
                         k: the athlete record picked by hand, or '' }] }
     'squad:password'  { hash, at, by }: the SHA-256 of the selectors' password. The password is made here, 12 random letters and
                       numbers (60 bits), and shown to the editor once.
   POST only, only from the allowed pages:
     POST /squad/signin    { name, remember }        selectors: swaps the password (X-Squad-Password) for a sign-in (X-Squad-Session)
     POST /squad/get                                 the squad. Editors also get canEdit and whether there is a password
     POST /squad/save      { base: rev, title, athletes }   editors. 409 with the squad as it is now if it changed since rev
     POST /squad/password  { op: new | off }         editors: make a new password (shown once, older sign-ins stop) or turn it off
   Editors use their own sign-in (X-Editor-Session, or X-Editor-Password), so one editor sign-in works here too. */
const SQ_DATA = 'squad:data', SQ_PASS = 'squad:password', SQ_MAX = 100, SQ_MAX_BYTES = 60000;
async function readSquad(kv) {
  let d = null; try { d = JSON.parse(await kv.get(SQ_DATA) || 'null'); } catch (e) { /* treated as empty */ }
  return d && Array.isArray(d.athletes) ? d : { rev: 0, at: '', by: '', title: '', athletes: [] };
}
async function squadPass(kv) { try { const r = JSON.parse(await kv.get(SQ_PASS) || 'null'); return r && r.hash ? r : null; } catch (e) { return null; } }
function squadCode(t) { return String(t || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 40); }       // typed with or without the dashes, in any case
function cleanSquad(list) {
  const seen = {};
  return (Array.isArray(list) ? list.slice(0, SQ_MAX) : []).map(function (a) {
    const n = str(a && a.n, 80).trim().replace(/\s+/g, ' '), g = a && (a.g === 'M' || a.g === 'F') ? a.g : '', d = a && (a.d === 'DMT' || a.d === 'TUM') ? a.d : 'TRP', low = d + n.toLowerCase();
    if (!n || seen[low]) return null;
    seen[low] = true;
    return { n: n, g: g, d: d, k: str(a.k, 120) };
  }).filter(Boolean);
}
async function squad(request, env, url, cors, okOrigin) {
  if (!env.QUALIFY) return json({ error: 'Shared storage is not set up (no QUALIFY KV binding).' }, 501, cors);
  if (request.method !== 'POST') return json({ error: 'Not found.' }, 404, cors);
  if (!okOrigin) return json({ error: 'Not allowed from this page.' }, 403, cors);
  const kv = env.QUALIFY, now = Date.now(), path = url.pathname;
  const editor = !!(request.headers.get('X-Editor-Session') || request.headers.get('X-Editor-Password'));
  const pass = await squadPass(kv);
  let session = null;
  if (editor) {
    if (!env.EDITOR_PASSWORD) return json({ error: 'No editor password set (EDITOR_PASSWORD secret).' }, 501, cors);
    const who = await signedIn(request, kv, 'editor', env.EDITOR_PASSWORD, 'X-Editor-Session', 'X-Editor-Password', now, cors);
    if (who.refused) return who.refused;
    session = who.session;
  } else {
    if (!pass) return json({ error: 'There is no selectors\' password yet. Ask the editor to make one.' }, 401, cors);
    const token = request.headers.get('X-Squad-Session') || '', given = squadCode(request.headers.get('X-Squad-Password'));
    session = token ? await readSession(kv, 'selectors', pass.hash, token, now) : null;
    if (!session) {
      if (token && !given) return json({ error: 'Your sign-in has ended. Sign in again.', ended: true }, 401, cors);
      const pw = await checkPassword(kv, 'selectors', request, given ? await sha256hex(given) : '', pass.hash);
      if (pw === 'locked') return json({ error: LOCKED_TEXT }, 429, cors);
      if (pw !== 'ok') return json({ error: 'Wrong selectors\' password.' }, 401, cors);
    }
  }
  const text = await request.text();
  if (text.length > SQ_MAX_BYTES) return json({ error: 'Too much to save at once.' }, 413, cors);
  let body = {};
  try { body = text ? (JSON.parse(text) || {}) : {}; } catch (e) { return json({ error: 'Not JSON.' }, 400, cors); }
  const by = str((session && session.name) || body.by, 40);
  const reply = function (d, p, extra) { return Object.assign({}, d, editor ? { canEdit: true, password: p ? { on: true, at: p.at, by: p.by } : { on: false } } : { canEdit: false }, extra || {}); };

  if (path === '/squad/signin' && !editor) return json(await signInReply(kv, 'selectors', pass.hash, session, body, now), 200, cors);
  if (path === '/squad/get') return json(reply(await readSquad(kv), pass), 200, cors);
  if (path !== '/squad/save' && path !== '/squad/password') return json({ error: 'Not found.' }, 404, cors);
  if (!editor) return json({ error: 'Only an editor can change this.' }, 403, cors);

  const d = await readSquad(kv);
  if (path === '/squad/save') {
    if ((d.rev || 0) !== (+body.base || 0)) return json(reply(d, pass, { error: 'The squad was changed on another device.' }), 409, cors);
    const athletes = cleanSquad(body.athletes);
    if (!athletes.length) return json({ error: 'Add at least one athlete.' }, 400, cors);
    const next = { rev: (d.rev || 0) + 1, at: new Date(now).toISOString(), by: by, title: str(body.title, 80).trim(), athletes: athletes };
    await kv.put(SQ_DATA, JSON.stringify(next));
    return json(reply(next, pass), 200, cors);
  }
  if (body.op === 'off') { await kv.delete(SQ_PASS); return json(reply(d, null), 200, cors); }
  if (body.op !== 'new') return json({ error: 'Unknown change.' }, 400, cors);
  const b = new Uint8Array(12); crypto.getRandomValues(b);
  const code = Array.from(b, function (x) { return CODE_CHARS[x % CODE_CHARS.length]; }).join('');       // 32 characters, so each is as likely
  const made = { hash: await sha256hex(code), at: new Date(now).toISOString(), by: by };
  await kv.put(SQ_PASS, JSON.stringify(made));
  return json(reply(d, made, { newPassword: code.replace(/(.{4})(?=.)/g, '$1-') }), 200, cors);
}

/* ---- Sign-ins (editors and GA admins alike): "<expires>.<name>.<signature>". Signed with a random key kept in that
   page's KV (made at the first sign-in), the role and the current password, so a sign-in only works for its own role,
   stops working when the password is changed, and can't be used to guess the password. ---- */
function hex(bytes) { return Array.from(bytes, function (x) { return x.toString(16).padStart(2, '0'); }).join(''); }
async function sessionSign(kv, role, secret, text, make) {
  let key = await kv.get('sessionKey');
  if (!key && !make) return '';                    // checking a sign-in never makes (or replaces) the key
  if (!key) {
    const b = new Uint8Array(32); crypto.getRandomValues(b);
    key = hex(b);
    await kv.put('sessionKey', key);
  }
  const enc = new TextEncoder();
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(role + '|' + text + '|' + secret))));
}
async function makeSession(kv, role, secret, name, remember, now) {
  const expires = now + (remember ? REMEMBER_DAYS * 24 : SESSION_HOURS) * 3600e3;
  const text = expires + '.' + encodeURIComponent(name).replace(/\./g, '%2E');     // dots separate the parts
  return { token: text + '.' + await sessionSign(kv, role, secret, text, true), name: name, expires: expires, remember: !!remember };
}
async function readSession(kv, role, secret, token, now) {
  const m = /^(\d{13})\.([^.]*)\.([0-9a-f]{64})$/.exec(token);
  if (!m || +m[1] <= now) return null;
  if (!sameText(m[3], await sessionSign(kv, role, secret, m[1] + '.' + m[2]))) return null;
  try { return { name: decodeURIComponent(m[2]), expires: +m[1] }; } catch (e) { return null; }
}
// { session } when the request carries a good sign-in (session) or the right password (session null); else { refused }.
async function signedIn(request, kv, role, secret, sessionHeader, passwordHeader, now, cors) {
  const token = request.headers.get(sessionHeader) || '', given = request.headers.get(passwordHeader) || '';
  const session = token ? await readSession(kv, role, secret, token, now) : null;
  if (session) return { session: session };
  if (token && !given) return { refused: json({ error: 'Your sign-in has ended. Sign in again.', ended: true }, 401, cors) };
  const pw = await checkPassword(kv, role, request, given, secret);
  if (pw === 'locked') return { refused: json({ error: LOCKED_TEXT }, 429, cors) };
  if (pw !== 'ok') return { refused: json({ error: 'Wrong ' + role + ' password.' }, 401, cors) };
  return { session: null };
}
// Signing in: a new sign-in for the name typed (or, already signed in, the same name), for 12 hours or 30 days.
async function signInReply(kv, role, secret, session, body, now) {
  const name = session ? session.name : str(body && body.name, 40).trim();
  return Object.assign({ ok: true }, await makeSession(kv, role, secret, name, !!(body && body.remember), now));
}

async function readConfig(env) {
  const raw = await env.ASSESS.get('config');
  const c = raw ? JSON.parse(raw) : null;
  return c && c.packs ? c : { version: 0, packs: [], courses: [], log: [] };
}

// A judge's autosaved answers and their submission are kept apart (see "Judge assessment" above).
function draftKey(courseId, jKey) { return 'sub:' + courseId + ':' + jKey; }
function doneKey(courseId, jKey) { return 'done:' + courseId + ':' + jKey; }
// One judge's answers: the submission if there is one, otherwise the autosaved answers.
async function readSub(env, courseId, jKey) {
  const both = await Promise.all([env.ASSESS.get(doneKey(courseId, jKey)), env.ASSESS.get(draftKey(courseId, jKey))]);
  const raw = both[0] || both[1];
  return raw ? JSON.parse(raw) : null;
}
async function deleteSub(env, courseId, jKey) {
  await env.ASSESS.delete(doneKey(courseId, jKey));
  await env.ASSESS.delete(draftKey(courseId, jKey));
}
async function listJudgeKeys(env, prefix) {
  const out = [];
  let cursor;
  do {
    const page = await env.ASSESS.list({ prefix: prefix, cursor: cursor });
    page.keys.forEach(function (k) { out.push(k.name.slice(prefix.length)); });
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  return out;
}
// Every judge in a course, once each.
async function listSubs(env, courseId) {
  const done = await listJudgeKeys(env, doneKey(courseId, '')), drafts = await listJudgeKeys(env, draftKey(courseId, ''));
  const submitted = new Set(done), out = [];
  for (const jKey of done.concat(drafts.filter(function (k) { return !submitted.has(k); }))) {
    const v = await env.ASSESS.get(submitted.has(jKey) ? doneKey(courseId, jKey) : draftKey(courseId, jKey));
    if (v) out.push(Object.assign({ key: jKey }, JSON.parse(v)));
  }
  return out;
}

function normCourseCode(s) { return String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20); }
function judgeKey(name, gaNo) { return encodeURIComponent((name.toLowerCase() + '|' + gaNo.toLowerCase()).slice(0, 120)); }
// The list of judges for a restricted course. Numbers and emails are compared without spaces or capitals.
function normWho(s) { return String(s || '').replace(/\s+/g, '').toLowerCase(); }
function rosterFind(course, typed) {
  const t = normWho(typed);
  return t ? (course.roster || []).find(function (e) { return (e.no && normWho(e.no) === t) || (e.email && e.email === t); }) : null;
}
// Kept under the number when there is one, so signing in with either the number or the email finds the same answers.
function rosterKey(e) { return encodeURIComponent('list|' + (e.no ? 'n:' + normWho(e.no) : 'e:' + e.email)); }
function cleanRoster(list) {
  const out = [], seen = {};
  (Array.isArray(list) ? list : []).forEach(function (e) {
    if (!e || typeof e !== 'object' || out.length >= ROSTER_MAX) return;
    const name = str(e.name, 80).trim().replace(/\s+/g, ' '), no = str(e.no, 20).replace(/\s+/g, ''), em = normWho(str(e.email, 120));
    const email = A_EMAIL.test(em) ? em : '';
    if (!name || (!no && !email)) return;
    const ids = [no && 'n:' + normWho(no), email && 'e:' + email].filter(Boolean);
    if (ids.some(function (i) { return seen[i]; })) return;
    ids.forEach(function (i) { seen[i] = true; });
    out.push({ name: name, no: no, email: email });
  });
  return out;
}
function aestDate(now) { return new Date(now).toLocaleDateString('en-CA', { timeZone: 'Australia/Sydney' }); }

// 'open', or why not (shown to the judge).
function courseOpen(c, now) {
  const today = aestDate(now);
  if (c.closed) return 'This course is closed.';
  if (c.opens && today < c.opens) return 'This course opens on ' + c.opens + '.';
  if (c.closes && today > c.closes) return 'This course closed on ' + c.closes + '.';
  return 'open';
}

function newCourseCode(cfg) {
  for (;;) {
    const b = new Uint8Array(8);
    crypto.getRandomValues(b);
    let c = '';
    for (let i = 0; i < 8; i++) c += CODE_CHARS[b[i] % CODE_CHARS.length];
    if (!cfg.courses.some(function (x) { return x.code === c; })) return c;
  }
}

// The same order for a judge every time they open it, different between judges.
function seeded(seed) {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  return function () { h = (h + 0x6D2B79F5) | 0; let t = Math.imul(h ^ (h >>> 15), 1 | h); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// What a judge gets: the routines and videos, in order (judges see "Section A", "Routine 2 of 3": no titles).
// Panel answers only for practice sections (marked on the judge's device).
function judgePack(pack, jKey, shuffle) {
  return {
    id: pack.id, name: pack.name,
    sections: pack.sections.map(function (s) {
      let rs = s.routines.slice();
      if (shuffle && !s.practice) {
        const rnd = seeded(jKey + s.id);
        for (let i = rs.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); const t = rs[i]; rs[i] = rs[j]; rs[j] = t; }
      }
      return {
        id: s.id, type: s.type, disc: s.disc, practice: !!s.practice,
        routines: rs.map(function (r) {
          const o = { id: r.id, video: r.video, skills: r.skills };
          if (s.practice) o.panel = r.panel;
          return o;
        })
      };
    })
  };
}

/* ---- Cleaning what comes in ---- */
function intIn(v, lo, hi) { const n = typeof v === 'number' ? v : NaN; return Number.isInteger(n) && n >= lo && n <= hi ? n : null; }
function cleanVideo(v) {
  if (!v || typeof v !== 'object') return null;
  if (v.provider === 'drive' && typeof v.id === 'string' && /^[\w-]{10,100}$/.test(v.id)) return { provider: 'drive', id: v.id };
  if (v.provider === 'url' && typeof v.id === 'string' && /^https:\/\/[^\s"'<>]{1,500}$/.test(v.id)) return { provider: 'url', id: v.id };
  return null;
}
function arr(v, n, f) { const a = Array.isArray(v) ? v : []; const out = []; for (let i = 0; i < n; i++) out.push(f(a[i])); return out; }

function cleanAnswers(pack, raw) {
  raw = raw && typeof raw === 'object' ? raw : {};
  const out = {};
  pack.sections.forEach(function (s) {
    s.routines.forEach(function (r) {
      const a = raw[r.id];
      if (!a || typeof a !== 'object') return;
      const secs = intIn(a.secs, 0, 86400) || 0;
      if (s.type === 'E') {
        out[r.id] = { e: arr(a.e, r.skills, function (x) { return intIn(x, 0, 5); }),
          land: A_LANDING.indexOf(a.land) > -1 && r.skills === A_SKILLS[s.disc] ? a.land : null, secs: secs };
      } else {
        out[r.id] = { codes: arr(a.codes, r.skills, function (x) { return str(x, 30); }), canon: arr(a.canon, r.skills, function (x) { return str(x, 40); }),
          dd: arr(a.dd, r.skills, function (x) { return intIn(x, 0, 250); }), total: intIn(a.total, 0, 400), secs: secs };
      }
    });
  });
  return out;
}

// Exam pack from the admin page. Blank panel answers are allowed (work in progress); those items aren't marked.
function cleanPack(p, now) {
  if (!p || typeof p !== 'object') return 'No exam pack.';
  const name = str(p.name, 120).trim();
  if (!name) return 'Give the exam pack a name.';
  const sections = (Array.isArray(p.sections) ? p.sections.slice(0, 20) : []).map(function (s) {
    const disc = A_SKILLS[s && s.disc] ? s.disc : 'TRP', type = s && s.type === 'DD' ? 'DD' : 'E', max = A_SKILLS[disc];
    const tol = intIn(s && s.tol, 0, 5); const t = tol === null ? 1 : tol;
    return {
      id: okId(s && s.id) ? s.id : newId(now), type: type, disc: disc, title: str(s && s.title, 120).trim(), tol: t, practice: !!(s && s.practice),
      routines: (Array.isArray(s && s.routines) ? s.routines.slice(0, 40) : []).map(function (r) {
        const skills = intIn(r && r.skills, 1, max) || max, pn = (r && r.panel) || {};
        const out = { id: okId(r && r.id) ? r.id : newId(now), title: str(r && r.title, 120).trim(), video: cleanVideo(r && r.video), skills: skills };
        if (type === 'E') {
          out.panel = { ded: arr(pn.ded, skills, function (x) { return intIn(x, 0, 5); }),
            tol: arr(pn.tol, skills, function (x) { const v = intIn(x, 0, 5); return v === null ? t : v; }),
            land: skills === max && A_LANDING.indexOf(pn.land) > -1 ? pn.land : null,
            landTol: skills === max ? (intIn(pn.landTol, 0, 10) === null ? t : pn.landTol) : null };
        } else {
          out.panel = { codes: arr(pn.codes, skills, function (x) { return str(x, 30).trim(); }), canon: arr(pn.canon, skills, function (x) { return str(x, 40); }),
            dd: arr(pn.dd, skills, function (x) { return intIn(x, 0, 250); }), total: intIn(pn.total, 0, 400) };
        }
        return out;
      })
    };
  });
  return { id: okId(p.id) ? p.id : newId(now), name: name, sections: sections };
}

function cleanCourse(c, cfg) {
  if (!c || typeof c !== 'object') return 'No course.';
  const name = str(c.name, 120).trim();
  if (!name) return 'Give the course a name.';
  if (!cfg.packs.some(function (p) { return p.id === c.packId; })) return 'Choose an exam pack.';
  const opens = A_DATE.test(c.opens) ? c.opens : '', closes = A_DATE.test(c.closes) ? c.closes : '';
  if (opens && closes && closes < opens) return 'The course closes before it opens.';
  if (c.restrict && !cleanRoster(c.roster).length) return 'Add at least one judge to the list, or let anyone with the code sign in.';
  const pm = c.passMark === null || c.passMark === '' || c.passMark === undefined ? null : intIn(+c.passMark, 0, 100);
  return { id: okId(c.id) ? c.id : '', name: name, packId: c.packId, opens: opens, closes: closes, passMark: pm,
    feedback: A_FEEDBACK.indexOf(c.feedback) > -1 ? c.feedback : 'none', shuffle: !!c.shuffle, closed: !!c.closed,
    releaseOnClose: !!c.releaseOnClose, released: false, restrict: !!c.restrict, roster: cleanRoster(c.roster) };
}

async function applyAssessOp(env, cfg, body, now) {
  const by = str(body.by, 40).trim();
  const at = new Date(now).toISOString();
  const log = function (action, text) { cfg.log.unshift({ at: at, by: by, action: action, text: text }); cfg.log.length = Math.min(cfg.log.length, LOG_MAX); };
  const op = body.op;
  if (op === 'savePack') {
    const p = cleanPack(body.pack, now);
    if (typeof p === 'string') return p;
    const i = cfg.packs.findIndex(function (x) { return x.id === p.id; });
    p.updatedAt = at; p.updatedBy = by;
    if (i > -1) cfg.packs[i] = p; else cfg.packs.push(p);
    const used = cfg.courses.filter(function (c) { return c.packId === p.id; }).length;
    log('pack', (i > -1 ? 'Changed' : 'Added') + ' exam pack ' + p.name + ' (' + p.sections.length + ' section' + (p.sections.length === 1 ? '' : 's') + ')' +
      (i > -1 && used ? '; results for ' + used + ' course' + (used === 1 ? '' : 's') + ' re-marked' : ''));
    cfg.lastId = p.id;
  } else if (op === 'deletePack') {
    const i = cfg.packs.findIndex(function (x) { return x.id === body.id; });
    if (i < 0) return 'That exam pack is no longer there.';
    if (cfg.courses.some(function (c) { return c.packId === body.id; })) return 'A course uses this exam pack. Delete the course first.';
    log('pack-delete', 'Deleted exam pack ' + cfg.packs[i].name);
    cfg.packs.splice(i, 1);
  } else if (op === 'saveCourse') {
    const c = cleanCourse(body.course, cfg);
    if (typeof c === 'string') return c;
    const i = cfg.courses.findIndex(function (x) { return x.id === c.id; });
    const pack = cfg.packs.find(function (p) { return p.id === c.packId; });
    // Released results are only changed by the release op. A new course (or a copy) starts with its own code, no judges and
    // results not released.
    if (i > -1) { c.code = cfg.courses[i].code; c.createdAt = cfg.courses[i].createdAt; c.released = !!cfg.courses[i].released; cfg.courses[i] = c; }
    else { c.id = newId(now); c.code = newCourseCode(cfg); c.createdAt = at; cfg.courses.push(c); }
    const from = i < 0 && cfg.courses.find(function (x) { return x.id === body.copyOf; });
    log('course', (i > -1 ? 'Changed' : from ? 'Copied ' + from.name + ' to' : 'Added') + ' course ' + c.name + ' (' + pack.name + (c.closed ? ', closed' : '') +
      (c.restrict ? ', ' + c.roster.length + ' judge' + (c.roster.length === 1 ? '' : 's') + ' on the list' : '') + ')');
    cfg.lastId = c.id;
  } else if (op === 'release') {
    const c = cfg.courses.find(function (x) { return x.id === body.id; });
    if (!c) return 'That course is no longer there.';
    c.released = !!body.released;
    log('release', (c.released ? 'Released results for ' : 'Withdrew results for ') + c.name);
  } else if (op === 'newCode') {
    const c = cfg.courses.find(function (x) { return x.id === body.id; });
    if (!c) return 'That course is no longer there.';
    c.code = newCourseCode(cfg);
    log('code', 'New code for ' + c.name + ' (the old one no longer works)');
  } else if (op === 'deleteCourse') {
    const i = cfg.courses.findIndex(function (x) { return x.id === body.id; });
    if (i < 0) return 'That course is no longer there.';
    const subs = await listSubs(env, body.id);
    for (const s of subs) await deleteSub(env, body.id, s.key);
    log('course-delete', 'Deleted course ' + cfg.courses[i].name + ' and its ' + subs.length + ' judge result' + (subs.length === 1 ? '' : 's'));
    cfg.courses.splice(i, 1);
  } else if (op === 'reopen' || op === 'deleteJudge') {
    const c = cfg.courses.find(function (x) { return x.id === body.courseId; });
    if (!c) return 'That course is no longer there.';
    const jKey = str(body.key, 400);
    const s = await readSub(env, c.id, jKey);
    if (!s) return 'That judge\'s answers are no longer there.';
    if (op === 'reopen') {
      s.submittedAt = null;                          // the submitted answers go back to being autosaved ones, then the submission goes
      await env.ASSESS.put(draftKey(c.id, jKey), JSON.stringify(s));
      await env.ASSESS.delete(doneKey(c.id, jKey));
      log('reopen', 'Let ' + s.name + ' change their answers in ' + c.name);
    } else { await deleteSub(env, c.id, jKey); log('judge-delete', 'Deleted ' + s.name + '\'s answers in ' + c.name); }
  } else return 'Unknown change.';
  return '';
}

/* ---- Marking ---- */
function aBase(disc, skills) {                       // starting score in tenths (as js/judgle-rules.js baseScore)
  if (disc === 'DMT') return skills >= 2 ? 100 : skills === 1 ? 80 : 0;
  if (disc === 'TUM') return skills > 0 ? (skills + 2) * 10 : 0;
  return skills * 10;
}
function codesMatch(panel, judge) {                  // as js/assess-rules.js codesMatch
  if (!panel || !judge) return false;
  return panel === judge || (/\(.*\)$/.test(panel) && !/\(.*\)$/.test(judge) && panel.replace(/\(.*\)$/, '') === judge);
}

// One routine: every marked item, and for execution the E-Score both ways.
function markRoutine(s, r, a) {
  a = a || {};
  const items = [], landing = s.type === 'E' && r.skills === A_SKILLS[s.disc];
  const pn = r.panel || {};
  const add = function (kind, label, panel, judge, tol, show, judgeShow) {
    if (panel === null || panel === undefined || panel === '') return;        // panel left blank: not marked
    const has = judge !== null && judge !== undefined && judge !== '';
    const diff = has && typeof panel === 'number' ? judge - panel : null;
    const hit = kind === 'code' ? codesMatch(pn.canon[show], (a.canon || [])[show]) : has && Math.abs(diff) <= (tol || 0);
    items.push({ kind: kind, label: label, panel: kind === 'code' ? pn.codes[show] : panel, judge: kind === 'code' ? judgeShow : judge, tol: tol, diff: diff, hit: !!hit });
  };
  const out = { id: r.id, title: r.title, items: items, secs: a.secs || 0 };
  if (s.type === 'E') {
    const e = a.e || [];
    for (let i = 0; i < r.skills; i++) add('ded', 'Skill ' + (i + 1), pn.ded[i], e[i], pn.tol[i]);
    if (landing) add('land', 'Landing', pn.land, a.land, pn.landTol);
    const sum = function (d, l) { let t = 0; for (let i = 0; i < r.skills; i++) { if (d[i] === null || d[i] === undefined) return null; t += d[i]; } if (landing) { if (l === null || l === undefined) return null; t += l; } return t; };
    const pd = sum(pn.ded, pn.land), jd = sum(e, a.land), base = aBase(s.disc, r.skills);
    out.ePanel = pd === null ? null : Math.max(0, base - pd);
    out.eJudge = jd === null ? null : Math.max(0, base - jd);
  } else {
    const codes = a.codes || [], dd = a.dd || [];
    for (let i = 0; i < r.skills; i++) {
      if (pn.codes[i]) add('code', 'Skill ' + (i + 1) + ' DD code', pn.codes[i], codes[i] || null, 0, i, codes[i] || null);
      add('dd', 'Skill ' + (i + 1) + ' DD', pn.dd[i], dd[i], 0);
    }
    add('total', 'Total DD', pn.total, a.total, 0);
  }
  out.hits = items.filter(function (x) { return x.hit; }).length;
  out.count = items.length;
  return out;
}

function pct(h, n) { return n ? Math.round(1000 * h / n) / 10 : null; }

// A judge's whole pack. Practice sections are marked but don't count.
function markPack(pack, answers) {
  answers = answers || {};
  let hits = 0, count = 0, blank = 0;
  const diffs = [];
  const sections = pack.sections.map(function (s) {
    const rs = s.routines.map(function (r) { return markRoutine(s, r, answers[r.id]); });
    const h = rs.reduce(function (t, r) { return t + r.hits; }, 0), n = rs.reduce(function (t, r) { return t + r.count; }, 0);
    if (!s.practice) {
      hits += h; count += n;
      rs.forEach(function (r) { r.items.forEach(function (it) {
        if (it.judge === null || it.judge === undefined || it.judge === '') blank++;
        if ((it.kind === 'ded' || it.kind === 'land') && it.diff !== null) diffs.push(it.diff);
      }); });
    }
    return { id: s.id, title: s.title, type: s.type, disc: s.disc, practice: s.practice, hits: h, count: n, pct: pct(h, n), routines: rs };
  });
  const out = { hits: hits, count: count, pct: pct(hits, count), blank: blank, sections: sections, bias: null, mad: null, sd: null, eCount: diffs.length };
  if (diffs.length) {
    const mean = diffs.reduce(function (a, b) { return a + b; }, 0) / diffs.length;
    out.bias = Math.round(mean * 100) / 100;                                                    // tenths: + deducts too much
    out.mad = Math.round(diffs.reduce(function (a, b) { return a + Math.abs(b); }, 0) / diffs.length * 100) / 100;
    out.sd = Math.round(Math.sqrt(diffs.reduce(function (a, b) { return a + (b - mean) * (b - mean); }, 0) / diffs.length) * 100) / 100;
  }
  return out;
}

function passed(course, m) { return course.passMark === null || course.passMark === undefined || m.pct === null ? null : m.pct >= course.passMark; }

// Results reach judges only once released: GA presses Release, or (if set) the course has closed.
// Until then nobody can read an answer from a judge who finished early.
function released(course, now) {
  return !!course.released || (!!course.releaseOnClose && (!!course.closed || (!!course.closes && aestDate(now) > course.closes)));
}

// What a judge sees after submitting, by the course's feedback setting.
function feedbackFor(course, pack, sub, now) {
  if (course.feedback === 'none') return { level: 'none' };
  if (!released(course, now === undefined ? Date.now() : now)) return { level: 'pending', releaseOnClose: !!course.releaseOnClose, closes: course.closes || '' };
  const m = markPack(pack, sub.answers);
  const out = { level: course.feedback, pct: m.pct, hits: m.hits, count: m.count, pass: passed(course, m), passMark: course.passMark,
    sections: m.sections.filter(function (s) { return !s.practice; }).map(function (s) { return { id: s.id, type: s.type, disc: s.disc, pct: s.pct, hits: s.hits, count: s.count }; }) };
  if (course.feedback === 'full') {                  // every answer; titles left out (judges number routines themselves)
    out.sections = m.sections.filter(function (s) { return !s.practice; }).map(function (s) {
      return { id: s.id, type: s.type, disc: s.disc, pct: s.pct, hits: s.hits, count: s.count, routines: s.routines.map(function (r) {
        return { id: r.id, items: r.items, hits: r.hits, count: r.count, ePanel: r.ePanel, eJudge: r.eJudge };
      }) };
    });
    out.bias = m.bias; out.mad = m.mad; out.sd = m.sd;
  }
  return out;
}

// Judges on a restricted course's list who haven't signed in yet.
function notStarted(course, subs) {
  if (!course.restrict) return [];
  const have = {};
  subs.forEach(function (s) { have[s.key] = true; });
  return (course.roster || []).filter(function (e) { return !have[rosterKey(e)]; }).map(function (e) { return { name: e.name, no: e.no, email: e.email }; });
}

// Admin results: every judge marked, placed among those who submitted (best score first, then closest on average).
function resultsTable(pack, course, subs) {
  const onList = {};
  (course.roster || []).forEach(function (e) { onList[rosterKey(e)] = true; });
  const rows = subs.map(function (s) {
    const m = markPack(pack, s.answers);
    return { key: s.key, name: s.name, gaNo: s.gaNo, offList: !!course.restrict && !onList[s.key], startedAt: s.startedAt, savedAt: s.savedAt, submittedAt: s.submittedAt || null,
      pct: m.pct, hits: m.hits, count: m.count, blank: m.blank, pass: passed(course, m), bias: m.bias, mad: m.mad, sd: m.sd, sections: m.sections, place: null };
  });
  const done = rows.filter(function (r) { return r.submittedAt; }).sort(function (a, b) {
    return (b.pct || 0) - (a.pct || 0) || (a.mad === null ? 99 : a.mad) - (b.mad === null ? 99 : b.mad);
  });
  done.forEach(function (r, i) {
    const prev = done[i - 1];
    r.place = prev && prev.pct === r.pct && prev.mad === r.mad ? prev.place : i + 1;
  });
  return rows.sort(function (a, b) { return (a.place || 1e9) - (b.place || 1e9) || a.name.localeCompare(b.name); });
}
